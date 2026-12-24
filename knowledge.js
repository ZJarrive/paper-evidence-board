import { t, language, make } from "./locale.js";
import { getDoi } from "./references.js";
import { tagsOf, passages } from "./research-data.js";
import { button, field, panel, row, select, status } from "./research-ui.js";
import { indexPanel } from "./index-panel.js";
import { synthesis } from "./synthesis.js";
import { exampleQuestion } from "./examples.js";
import { compact } from "./evidence.js";
import { readDocument } from "./index-store.js";
import { maxWindows } from "./ranking.js";

function markMatches(text, matched) {
  const node = make("p", undefined, "hit-text");
  if (!matched.length) {
    node.textContent = text;
    return node;
  }
  const patterns = matched.sort((a, b) => b.length - a.length);
  // Tokens are strictly letters and numbers. Keep the original source in the DOM.
  const regex = new RegExp("(?=(" + patterns.join("|") + "))", "giu");
  // Merge overlapping bigrams so a phrase stays highlighted through its final character.
  const ranges = [];
  for (const match of text.matchAll(regex)) {
    const last = ranges.at(-1);
    const end = match.index + match[1].length;
    if (last && last.end >= match.index) last.end = Math.max(last.end, end);
    else ranges.push({ start: match.index, end });
  }
  let offset = 0;
  for (const { start, end } of ranges) {
    node.append(
      text.slice(offset, start),
      make("mark", text.slice(start, end)),
    );
    offset = end;
  }
  node.append(text.slice(offset));
  return node;
}
async function openContext(hit, paper, trigger) {
  const dialog = make("dialog", undefined, "source-context");
  dialog.setAttribute("aria-label", paper.title);
  const close = button(t("关闭", "Close"), () => dialog.close());
  const text = make("div", t("正在读取…", "Reading…"), "page-text");
  dialog.append(
    row(make("h2", paper.title), close),
    make("p", hit.location || t("位置待补充", "Location pending"), "help"),
    text,
  );
  trigger.closest(".hit").append(dialog);
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  try {
    const raw = hit.indexed
      ? (await readDocument(paper.indexKey))?.pages[hit.sourceIndex]
      : passages(paper)[hit.sourceIndex]?.quote;
    const source = compact(raw || "");
    const pos = source.indexOf(hit.text);
    if (pos < 0) throw new Error();
    const match = make("mark", hit.text);
    text.replaceChildren(
      source.slice(0, pos),
      match,
      source.slice(pos + hit.text.length),
    );
    text.scrollTop = match.offsetTop - text.clientHeight / 3;
  } catch {
    text.textContent = t(
      "无法定位原文，请重新检索并核对索引。",
      "Could not locate this passage. Check your index and search again.",
    );
  }
}

function hitCard(hit, paper, index) {
  const check = make("input");
  check.type = "checkbox";
  check.checked = index < 3;
  check.setAttribute("aria-label", hit.id + " · " + paper.title);
  const element = make("article", undefined, "hit");
  const label = make("label");
  element.id = "hit-" + hit.id;
  const locator = hit.location || t("位置待补充", "Location pending");
  const title = row(
    check,
    make("span", hit.id, "source-id"),
    make("b", paper.title),
  );
  const location = make(
    "span",
    (hit.indexed ? "PDF" : t("摘录", "Excerpt")) + " · " + locator,
    "hit-location",
  );
  const passage = markMatches(hit.text, hit.matched);
  const rank = [];
  if (hit.keywordRank) rank.push(t("关键词 #", "Keyword #") + hit.keywordRank);
  if (hit.cosine !== undefined)
    rank.push(t("余弦相似度 ", "Cosine ") + hit.cosine.toFixed(3));
  if (rank.length) location.textContent += " · " + rank.join(" · ");
  label.append(title, location, passage);
  element.append(label);
  if (
    hit.indexed ||
    compact(passages(paper)[hit.sourceIndex].quote).length > hit.text.length
  ) {
    element.append(
      button(
        hit.indexed
          ? t("查看整页文本", "View page text")
          : t("查看完整摘录", "View full excerpt"),
        (e) => openContext(hit, paper, e.currentTarget),
        "text-action context-open",
      ),
    );
  }
  const focusQuote = (quote) => {
    const pos = hit.text.indexOf(quote);
    if (pos < 0) return;
    const exact = make("mark", quote, "quote-match");
    passage.replaceChildren(
      hit.text.slice(0, pos),
      exact,
      hit.text.slice(pos + quote.length),
    );
    exact.scrollIntoView({ block: "center" });
    check.focus({ preventScroll: true });
  };
  const resetQuote = () => {
    if (passage.querySelector(".quote-match"))
      passage.replaceChildren(...markMatches(hit.text, hit.matched).childNodes);
  };
  return { ...hit, paper, check, element, locator, focusQuote, resetQuote };
}

export function knowledge(ctx) {
  const { demo, papers, body, state, signal } = ctx;
  const question = field(
    t("检索问题", "Question"),
    "query",
    t(
      "输入问题或关键词，例如  注意力机制",
      "Question or keywords, e.g. self-attention",
    ),
    500,
  );
  question.autocomplete = "off";
  question.required = true;
  question.value = demo ? exampleQuestion() : state.question || "";
  const labels = [...new Set(papers.flatMap(tagsOf))].sort((a, b) =>
    a.localeCompare(b, language),
  );
  const filter = select(t("按标签检索", "Filter by tag"), "query-tag", [
    ["", t("所有标签", "All tags")],
    ...labels.map((tag) => [tag, tag]),
  ]);
  if (!demo && labels.includes(state.tag)) filter.value = state.tag;
  const submit = button(
    t("检索原文", "Search"),
    null,
    "primary",
    "query-submit",
  );
  submit.type = "submit";
  const form = make("form", undefined, "query-form");
  form.append(question, filter, submit);
  const description = make(
    "p",
    papers.length +
      t(" 篇文献 · ", " papers · ") +
      papers.reduce((sum, p) => sum + passages(p).length, 0) +
      t(
        " 段摘录 · 本机检索，不含个人笔记",
        " excerpts · Local search excludes notes",
      ),
    "help",
  );
  const box = panel(form, description);
  const strategy = select(
    t("检索方式", "Search method"),
    "query-mode",
    [
      ["keyword", t("关键词 · BM25", "Keyword · BM25")],
      ["hybrid", t("混合检索", "Hybrid")],
      ["semantic", t("语义检索", "Semantic")],
    ],
    state.strategy || "keyword",
  );
  const info = make("span", "", "help");
  function describe() {
    info.textContent =
      strategy.value === "keyword"
        ? t(
            "按字词匹配，可切换到混合或语义检索。",
            "Match keywords or switch to hybrid or semantic search.",
          )
        : t(
            "BGE 中文模型 · 首次加载约 39 MB，本机计算。相似度仅用于查找原文。",
            "Chinese-optimized BGE · ~39 MB on first use. Local similarity is a search hint.",
          );
  }
  describe();
  const toolbar = row(strategy, info);
  toolbar.classList.add("strategy");
  if (demo && language === "zh")
    toolbar.append(
      button(
        "试搜「一周后正确率」",
        () => {
          question.value = "一周后正确率";
          strategy.value = "hybrid";
          strategy.onchange();
          run();
        },
        "text-action",
        "semantic-example",
      ),
    );
  box.insertBefore(toolbar, description);
  box.classList.add("query-panel");
  const message = status();
  message.id = "query-status";
  const results = make("div", undefined, "search-results");
  body.append(box, message, results);
  let worker, session;
  function clear(reset = false) {
    if (reset || submit.disabled) {
      worker?.terminate();
      worker = null;
    }
    session?.abort();
    results.replaceChildren();
    message.textContent = "";
    submit.disabled = false;
  }
  if (!demo) box.append(indexPanel(papers, signal, () => clear(true)));
  strategy.onchange = () => {
    state.strategy = strategy.value;
    describe();
    clear(strategy.value === "keyword");
  };
  function run() {
    clear();
    const query = question.value.trim();
    if (!query) {
      question.focus();
      return;
    }
    const cards = papers.filter(
      (p) => !filter.value || tagsOf(p).includes(filter.value),
    );
    const sources = cards.map(
      ({ id, indexKey, quote, location, excerpts, link }) => ({
        id,
        indexKey,
        quote,
        location,
        excerpts,
        doi: getDoi(link),
      }),
    );
    message.textContent = t("正在本机检索…", "Searching locally…");
    submit.disabled = true;
    session = new AbortController();
    const options = { ...ctx, signal: session.signal };
    const error = () => {
      if (options.signal.aborted) return;
      clear();
      message.textContent = t(
        "本机检索不可用，请刷新页面再试。",
        "Local search unavailable. Reload and try again.",
      );
    };
    try {
      worker ??= new Worker(new URL("./search-worker.js", import.meta.url), {
        type: "module",
      });
      worker.onerror = error;
      worker.onmessage = ({ data }) => {
        if (options.signal.aborted) return;
        if (data.loading) {
          message.textContent = t(
            "正在加载本机向量模型…",
            "Loading the local encoder…",
          );
          return;
        }
        if (data.current) {
          message.textContent =
            t("正在计算语义向量 ", "Encoding passages ") +
            data.current +
            " / " +
            data.total;
          return;
        }
        submit.disabled = false;
        if (data.error) return error();
        const fallback =
          data.fallback === "size"
            ? t(
                "超过 " +
                  maxWindows +
                  " 个片段，已使用关键词。可按标签缩小范围。",
                "Over " +
                  maxWindows +
                  " passages. Using keywords. Narrow by tag. ",
              )
            : data.fallback
              ? t(
                  "向量模型不可用，已使用关键词。",
                  "Encoder unavailable. Using keywords. ",
                )
              : "";
        const warning =
          fallback +
          (data.reranked
            ? t(
                "库内片段超过 " +
                  maxWindows +
                  "，已对 " +
                  data.reranked +
                  " 个关键词候选做混合排序。",
                "Large collection. Hybrid ranking used " +
                  data.reranked +
                  " keyword candidates. ",
              )
            : "") +
          (data.unavailable
            ? t("本机 PDF 索引不可用。", "PDF indexes unavailable. ")
            : "");
        if (!data.hits.length) {
          message.textContent =
            warning +
            (data.empty
              ? t("请使用更具体的关键词。", "Try more specific keywords.")
              : t(
                  "没有匹配的原文。请调整关键词、添加摘录或建立 PDF 索引。",
                  "No matching evidence. Try other words, add excerpts or index a PDF.",
                ));
          return;
        }
        const byId = new Map(cards.map((p) => [p.id, p]));
        const hits = data.hits.map((h, i) =>
          hitCard(h, byId.get(h.paperId), i),
        );
        const total = new Set(hits.map((h) => h.paperId)).size;
        message.textContent =
          warning +
          t("显示 ", "Showing ") +
          hits.length +
          t(" 段原文 · 来自 ", " passages from ") +
          total +
          t(" 篇文献", " papers");
        const list = make("div", undefined, "hits");
        list.append(...hits.map((h) => h.element));
        results.append(list, synthesis(options, query, hits));
      };
      worker.postMessage({
        question: query,
        papers: sources,
        demo,
        mode: strategy.value,
      });
    } catch {
      error();
    }
  }
  question.oninput = () => {
    state.question = question.value;
    clear();
  };
  filter.onchange = () => {
    state.tag = filter.value;
    clear();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    run();
  };
  signal.addEventListener("abort", clear, { once: true });
  if (demo) run();
}
