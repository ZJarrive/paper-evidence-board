import { t, make } from "./locale.js";
import { describe, passages } from "./research-data.js";
import { duplicateIndex, referenceURL, getDoi } from "./references.js";
import {
  button,
  field,
  panel,
  paperChoices,
  row,
  select,
  status,
} from "./research-ui.js";
import { parseWorks, recommend, suggestedQuery } from "./discovery-data.js";

const help = (text) => make("p", text, "help");

export function crossrefSearch(query, year) {
  const url = new URL("https://api.crossref.org/works");
  const q = query.trim();
  if (!q || q.length > 160 || (year && !/^[1-9]\d{3}$/.test(year)))
    throw Error("input");
  url.search = new URLSearchParams({
    "query.bibliographic": q,
    rows: "10",
    select: "DOI,title,author,issued,published",
  });
  if (year) url.searchParams.set("filter", "from-pub-date:" + year + "-01-01");
  return url;
}

function doiLink(paper) {
  const a = make("a", paper.link + " ↗", "work-doi");
  a.href = referenceURL(paper.link);
  a.target = "_blank";
  a.rel = "noreferrer noopener";
  return a;
}

// The same explicit, cancellable search is used in Discover and in a proposal.
// No request is made on input, navigation, or restoration after an import.
export function workSearch({
  prefix,
  signal,
  query,
  year,
  seed,
  update,
  display,
}) {
  let request;
  const submit = button(
    t("查找在线论文", "Search Crossref"),
    null,
    "primary",
    prefix + "-online",
  );
  const stop = button(
    t("取消", "Cancel"),
    () => reset(t("已取消检索。", "Search cancelled.")),
    "secondary",
    prefix + "-stop",
  );
  stop.hidden = true;
  const feedback = status();
  feedback.id = prefix + "-status";
  const form = make("form", undefined, "work-form");
  submit.type = "submit";
  // Use only form submission so a button click and Enter each trigger one query.
  form.onsubmit = (e) => {
    e.preventDefault();
    run();
  };
  const controls = make("div", undefined, "work-controls");
  controls.append(query);
  if (year) controls.append(year);
  controls.append(submit, stop);
  form.append(
    controls,
    help(
      t(
        "仅点击检索或按回车后向 Crossref 发送框内关键词和所填年份。请勿输入私密信息。",
        "Click search or press Enter to send the displayed keywords and optional year to Crossref. Omit private information.",
      ),
    ),
    feedback,
  );
  function ready() {
    return (
      !!query.value.trim() && (!year?.value || /^[1-9]\d{3}$/.test(year.value))
    );
  }
  function reset(message = "") {
    request?.abort();
    request = null;
    stop.hidden = true;
    submit.disabled = !ready();
    feedback.textContent = message;
    display(null);
  }
  function changed() {
    const invalid = year?.value && !/^[1-9]\d{3}$/.test(year.value);
    reset(
      invalid
        ? t(
            "请填写四位起始年份或留空。",
            "Enter a four-digit start year or leave it blank.",
          )
        : "",
    );
    update?.(!invalid);
  }
  query.oninput = changed;
  if (year) year.oninput = changed;
  signal.addEventListener("abort", () => request?.abort(), { once: true });
  async function run() {
    if (!ready() || request || signal.aborted) return;
    reset();
    const op = (request = new AbortController());
    const timer = setTimeout(() => op.abort(), 20000);
    stop.hidden = false;
    submit.disabled = true;
    feedback.textContent = t("正在查询 Crossref…", "Searching Crossref…");
    const terms = query.value.trim(),
      fromYear = year?.value || "";
    try {
      const response = await fetch(crossrefSearch(terms, fromYear), {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        signal: op.signal,
      });
      if (!response.ok)
        throw Error(response.status === 429 ? "limit" : "request");
      const data = await response.json();
      if (!Array.isArray(data?.message?.items)) throw Error("format");
      if (request !== op || signal.aborted || op.signal.aborted) return;
      const exclude = seed?.();
      const works = parseWorks(data)
        .slice(0, 10)
        .filter(
          (p) =>
            (!fromYear || Number(p.year) >= Number(fromYear)) &&
            (!exclude || p.link !== getDoi(exclude.link)),
        );
      display(works);
      feedback.textContent = works.length
        ? t(
            "Crossref 返回 " + works.length + " 条候选题录，相关性待核对。",
            "Found " + works.length + " candidates. Verify relevance.",
          )
        : t(
            "没有符合条件的新题录。试试更短的关键词或英文题名。",
            "No matching records. Try fewer terms or an English title.",
          );
    } catch (e) {
      if (request !== op || signal.aborted) return;
      feedback.textContent =
        e.message === "limit"
          ? t(
              "Crossref 请求频繁，请稍后再试。",
              "Crossref rate limit reached. Try later.",
            )
          : t(
              "在线检索未完成。请检查网络，稍后重试。本地结果仍可使用。",
              "Online search failed. Check your connection and retry. Local results remain available.",
            );
    } finally {
      clearTimeout(timer);
      if (op === request && !signal.aborted) {
        request = null;
        stop.hidden = true;
        submit.disabled = !ready();
      }
    }
  }
  submit.disabled = !ready();
  return { form, changed, feedback };
}

export function workList(works, query, { library, record } = {}) {
  const list = make("div", undefined, "work-list");
  const index = library && duplicateIndex(library);
  const ranked = recommend(query, works);
  const seen = new Set(ranked.map(({ paper }) => paper.link));
  const rows = [
    ...ranked,
    ...works
      .filter((p) => !seen.has(p.link))
      .map((paper) => ({
        paper,
        reason: t(
          "Crossref 返回，题名未直接命中关键词。",
          "Crossref result without a direct title match.",
        ),
      })),
  ];
  for (const { paper, reason } of rows) {
    const item = make("article", undefined, "remote-work");
    const title = make("h3", paper.title);
    if (index) {
      const box = make("input");
      box.type = "checkbox";
      box.disabled = !!index.find(paper);
      box.value = paper.link;
      const label = make("label", undefined, "work-label");
      label.append(box, make("b", paper.title));
      title.replaceChildren(label);
      if (box.disabled)
        title.append(make("span", t("库中已有", "In library"), "source-count"));
    }
    item.append(
      title,
      help(describe(paper) || t("作者及年份待补充", "Check author and year")),
      doiLink(paper),
      make("p", reason, "work-reason"),
    );
    if (record)
      item.append(
        button(
          t("将 DOI 记入核对说明", "Note DOI for review"),
          () => record(paper.link),
          "text-action",
        ),
      );
    list.append(item);
  }
  return list;
}

export function discover({
  body,
  signal,
  state,
  demo,
  papers,
  addWorks,
  navigate,
  edit,
}) {
  const resume = state.afterImport;
  delete state.afterImport;
  const initial = resume?.seed ?? (demo ? papers[0]?.id : "");
  const seed = select(
    t("起点文献", "Starting paper"),
    "discover-seed",
    [["", t("不指定，按关键词检索", "Keywords only")], ...paperChoices(papers)],
    initial,
  );
  const current = () => papers.find((p) => p.id === seed.value);
  const query = field(
    t("检索词", "Keywords"),
    "discover-query",
    t("输入主题、论文题名或作者", "Topic, title or author"),
    160,
  );
  const year = field(
    t("起始年份", "From year"),
    "discover-year",
    t("起始年份", "From year"),
    4,
  );
  year.inputMode = "numeric";
  year.value = resume?.year || "";
  query.value = resume?.query ?? (current() ? suggestedQuery(current()) : "");
  const hint = make("span", t("起点文献", "Starting paper"), "work-caption");
  const sample = button(
    t("试用检索词", "Try keywords"),
    () => {
      seed.value = "";
      query.value = "retrieval practice memory";
      year.value = "";
      changed();
      query.focus();
    },
    "text-action",
    "discover-example",
  );
  const left = panel(),
    right = panel();
  const grid = make("div", undefined, "discovery-grid");
  grid.append(left, right);
  const { form, changed, feedback } = workSearch({
    prefix: "discover",
    signal,
    query,
    year,
    seed: current,
    update: drawLocal,
    display: drawOnline,
  });
  seed.onchange = () => {
    query.value = current() ? suggestedQuery(current()) : "";
    changed();
  };
  const top = panel(row(hint, seed, sample), form);
  body.append(top, grid);
  function drawLocal(valid = true) {
    const origin = current();
    const results = valid
      ? recommend(query.value, papers, {
          seedId: seed.value,
          fromYear: Number(year.value),
        })
      : [];
    left.replaceChildren(
      row(
        make("h2", t("库内相关工作", "In your library")),
        make("span", String(results.length), "source-count"),
      ),
    );
    if (!results.length) {
      left.append(
        help(
          !papers.length
            ? t(
                "文献库为空。先检索在线题录，勾选感兴趣的论文加入文献库。",
                "Search online and save papers to start your library.",
              )
            : t(
                "未找到相关文献。换一个起点或调整检索词和年份。",
                "Try another starting paper, different terms or a wider date range.",
              ),
        ),
      );
      return;
    }
    const list = make("div", undefined, "work-list");
    for (const { paper, reason } of results.slice(0, 20)) {
      const item = make("article", undefined, "local-work");
      const actions = row();
      if (origin)
        actions.append(
          button(
            t("并排对比", "Compare"),
            () => {
              state.selection = [origin.id, paper.id];
              navigate("compare");
            },
            "text-action",
          ),
        );
      if (!demo)
        actions.append(
          button(
            t("查看文献卡", "View card"),
            () => edit(paper),
            "text-action",
          ),
        );
      const pair = origin ? [origin, paper] : [paper];
      if (
        pair.every((p) => passages(p).some((s) => s.quote.trim().length >= 6))
      ) {
        actions.append(
          button(
            t("生成阅读报告", "Build report"),
            () => {
              state.selection = pair.map((p) => p.id);
              navigate("report");
            },
            "text-action",
          ),
        );
      }
      actions.append(
        button(
          t("以此为起点", "Use as starting paper"),
          () => {
            seed.value = paper.id;
            seed.onchange();
            seed.focus();
          },
          "text-action",
        ),
      );
      item.append(
        make("h3", paper.title),
        help(describe(paper)),
        make("p", reason, "work-reason"),
        actions,
      );
      list.append(item);
    }
    left.append(list);
    if (results.length > 20)
      left.append(
        help(
          t(
            "显示前 20 条。可输入更具体的关键词。",
            "Showing the first 20. Refine your keywords for more targeted results.",
          ),
        ),
      );
  }
  function drawOnline(works) {
    const head = row(
      make("h2", t("在线题录", "Online records")),
      make("span", "Crossref", "source-count"),
    );
    right.replaceChildren(head);
    if (!works?.length) {
      right.append(
        help(
          t(
            "在上方确认检索词。在线题录仅供发现文献，不能用作论文原文。",
            "Review the keywords above. Metadata helps locate papers and cannot replace original passages.",
          ),
        ),
      );
      return;
    }
    const list = workList(works, query.value, {
      library: demo ? null : papers,
    });
    if (demo) {
      right.append(
        make(
          "p",
          t(
            "以下为真实在线题录。样例模式仅供浏览，切换到我的文献后再检索并保存。",
            "Real online records. Switch to your library and search again to save papers.",
          ),
          "scope-note",
        ),
      );
    } else {
      const selected = () =>
        new Set(
          Array.from(
            list.querySelectorAll("input:checked:not(:disabled)"),
            (box) => box.value,
          ),
        );
      const save = button(
        "",
        () => {
          const chosen = selected();
          if (!chosen.size) return;
          state.afterImport = {
            seed: seed.value,
            year: year.value,
            query: query.value,
            works,
          };
          if (!addWorks(works.filter((work) => chosen.has(work.link))))
            delete state.afterImport;
        },
        "primary",
        "discover-save",
      );
      const count = () => {
        const n = selected().size;
        save.textContent = t("加入待读清单", "Save to library") + " · " + n;
        save.disabled = !n;
      };
      list.onchange = count;
      count();
      right.append(
        row(
          save,
          help(
            t(
              "只保存题名、作者、年份和 DOI。",
              "Only title, authors, year and DOI are saved.",
            ),
          ),
        ),
      );
    }
    right.append(list);
  }
  drawLocal();
  drawOnline(resume?.works);
  if (resume)
    feedback.textContent = t("已更新库内匹配。", "Library matches updated.");
}
