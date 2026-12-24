import { make, t, language } from "./locale.js";
import { post, local } from "./assistant.js";
import {
  button,
  field,
  panel,
  row,
  select,
  status,
  blank,
} from "./research-ui.js";
import { exampleQuestion } from "./examples.js";
import {
  choicesFor,
  localReview,
  cite,
  reviewMarkdown,
} from "./review-data.js";
import { checkReview, synthesisPrompt } from "./evidence.js";

export function review({
  body,
  signal,
  demo,
  state,
  papers,
  navigate,
  download,
}) {
  const carried = state.fromSearch;
  delete state.fromSearch;
  const cards = papers
    .map((paper) => {
      const from = carried?.sources.find((s) => s.paperId === paper.id);
      return { paper, from, choices: choicesFor(paper, from) };
    })
    .filter((c) => c.choices.length);
  if (cards.length < 2) {
    body.append(
      blank(
        t("还需要更多原文", "More evidence needed"),
        t(
          "请给至少两篇文献各添加一段不少于 6 个字符的摘录，或从检索结果选择不同论文的原文。",
          "Save a passage of at least six characters in two papers, or select passages from different papers in search.",
        ),
        button(
          t("去检索原文", "Search for sources"),
          () => navigate("search"),
          "primary",
        ),
      ),
    );
    return;
  }
  const title = field(
    t("综述主题", "Review topic"),
    "review-topic",
    t("输入综述主题或研究问题", "Enter the review topic or question"),
    500,
  );
  title.value =
    carried?.question ||
    (demo
      ? exampleQuestion()
      : t(
          "所选文献的研究发现与局限",
          "Findings and limits of the selected studies",
        ));
  const count = make("span", "", "source-count");
  const list = make("div", undefined, "review-list");
  const sourcePanel = panel(
    row(make("h2", t("原文证据", "Passages")), count),
    make(
      "p",
      t(
        "每篇选一段。多段摘录可在标题下切换。",
        "One passage per paper. Switch passages where available.",
      ),
      "help",
    ),
    list,
  );
  const draft = make("div", undefined, "review-draft");
  const feedback = status();
  feedback.id = "review-status";
  const localButton = button(
    t("生成摘录综述", "Extractive review"),
    () => show("local"),
    "primary",
    "review-local",
  );
  const send = button("", sendReview, "secondary", "review-send");
  const analyze = button(
    t("生成阅读报告", "Build report"),
    () => {
      state.reportSelection = {
        question: title.value.trim(),
        sources: selected.map(({ paper, text, locator }) => ({
          paperId: paper.id,
          text,
          locator,
        })),
      };
      navigate("report");
    },
    "secondary",
    "review-report",
  );
  send.hidden = true;
  const provider = make(
    "p",
    t(
      "本机按主题抽取原句。需要综合分析时，可复制提示词交给自选模型。",
      "Local mode selects relevant sentences. Use the manual prompt for a model synthesis.",
    ),
    "help",
  );
  const prompt = field(
    t("综述提示词", "Review prompt"),
    "review-prompt",
    "",
    24000,
    "textarea",
  );
  prompt.rows = 4;
  prompt.readOnly = true;
  const paste = field(
    t("模型返回的 JSON", "Model JSON"),
    "review-json",
    t("粘贴模型返回的 JSON", "Paste the model response"),
    12000,
    "textarea",
  );
  paste.rows = 4;
  const copy = button(
    t("复制提示词", "Copy prompt"),
    async () => {
      try {
        await navigator.clipboard.writeText(prompt.value);
        feedback.textContent = t("提示词已复制。", "Prompt copied.");
      } catch {
        prompt.select();
        feedback.textContent = t("请手动复制。", "Copy the selected text.");
      }
    },
    "secondary",
    "review-copy",
  );
  const check = button(
    t("核对并生成综述", "Check and assemble"),
    () => show("manual", paste.value),
    "primary",
    "review-check",
  );
  const manual = make("details");
  manual.append(
    make("summary", t("使用其他模型生成综述", "Use another model")),
    prompt,
    copy,
    paste,
    check,
  );
  const toolbar = panel(
    row(title, localButton, send, analyze),
    provider,
    manual,
    feedback,
  );
  const layout = make("div", undefined, "review-layout");
  const output = panel(draft);
  output.classList.add("review-output");
  layout.append(sourcePanel, output);
  body.append(toolbar, layout);
  let selected = [],
    request;
  const input = () => ({
    purpose: "review",
    language,
    question: title.value.trim(),
    sources: selected.map(({ id, text }) => ({ id, text })),
  });
  const comparable = (state.selection || []).filter((id) =>
    cards.some((c) => c.paper.id === id),
  );
  for (const [i, card] of cards.entries()) {
    const { paper, choices, from } = card;

    const checkBox = make("input");
    checkBox.type = "checkbox";
    checkBox.checked = carried
      ? !!from
      : comparable.length >= 2
        ? comparable.includes(paper.id)
        : i < 3;
    const code = make("span", "", "source-id");
    const label = make("label", undefined, "review-label");
    label.append(checkBox, code, make("b", paper.title));
    const choose = select(
      t("选择摘录 ", "Select passage ") + paper.title,
      "review-choice-" + i,
      choices.map((c, index) => [
        String(index),
        index + 1 + " · " + c.locator + " · " + c.text.slice(0, 28),
      ]),
    );
    choose.hidden = choices.length < 2;
    const location = make("span", choices[0].locator, "hit-location");
    const text = make("p", choices[0].text, "review-quote");
    const entry = make("div", undefined, "review-entry");
    entry.append(label, choose, location, text);
    list.append(entry);
    Object.assign(card, { checkBox, code, choose, text, location, entry });
    checkBox.onchange = choose.onchange = update;
  }
  function cancel() {
    request?.abort();
    request = null;
    feedback.textContent = "";
    for (const c of cards) c.text.textContent = c.choices[c.choose.value].text;
  }
  function update(keepPaste = false) {
    cancel();
    if (keepPaste !== true) paste.value = "";
    selected = [];
    for (const c of cards) {
      const choice = c.choices[c.choose.value];
      c.location.textContent = choice.locator;
      c.code.hidden = !c.checkBox.checked;
      if (c.checkBox.checked) {
        const id = "S" + (selected.length + 1);
        c.code.textContent = id;
        selected.push({ ...choice, id, paper: c.paper, card: c });
      }
    }
    count.textContent = selected.length + " / 5";
    for (const c of cards)
      c.checkBox.disabled = selected.length >= 5 && !c.checkBox.checked;
    const invalid = selected.length < 2 || !title.value.trim();
    analyze.disabled = !selected.length || !title.value.trim();
    send.disabled =
      localButton.disabled =
      copy.disabled =
      check.disabled =
        invalid;
    prompt.value = invalid ? "" : synthesisPrompt(input());
    draft.replaceChildren(
      make("h2", t("综述草稿", "Review draft")),
      make(
        "p",
        invalid
          ? t(
              "请填写主题并至少选择两篇论文。",
              "Enter a topic and choose at least two papers.",
            )
          : t(
              "核对原文后，生成摘录综述或核对模型草稿。",
              "Review the passages, then generate an extractive review or check model output.",
            ),
        "help",
      ),
    );
  }
  function jump(ref) {
    const source = selected.find((s) => s.id === ref.id);
    const c = source.card,
      pos = source.text.indexOf(ref.quote);
    const mark = make("mark", ref.quote);
    c.text.replaceChildren(
      source.text.slice(0, pos),
      mark,
      source.text.slice(pos + ref.quote.length),
    );
    c.checkBox.focus({ preventScroll: true });
    mark.scrollIntoView({ block: "center" });
  }
  function show(kind, raw) {
    cancel();
    send.disabled = false;
    check.disabled = false;
    let result;
    draft.replaceChildren();
    try {
      result =
        kind === "local"
          ? localReview(title.value.trim(), selected)
          : checkReview(raw, selected);
    } catch (err) {
      const messages = {
        unmatched: t(
          "有引文与来源不符，整份综述已拦截。",
          "A quotation does not match its source. Review rejected.",
        ),
        coverage: t(
          "存在未引用的所选论文，请补齐出处。",
          "At least one selected paper is missing from the citations.",
        ),
        comparison: t(
          "需要至少两段，且有一段需同时引用并比较两篇论文。",
          "Provide two or more paragraphs and compare at least two sources in one paragraph.",
        ),
        insufficient: t(
          "证据不足，请更换摘录。",
          "Insufficient evidence. Change the passages.",
        ),
      };
      feedback.textContent =
        messages[err.message] ||
        t("请按提示词要求提供 JSON。", "Check the JSON format in the prompt.");
      return;
    }
    const label =
      kind === "local"
        ? t("本机摘录", "Extractive")
        : t("模型综述", "Model synthesis");
    const save = button(
      t("导出 Markdown", "Export Markdown"),
      () =>
        download(
          "literature-review.md",
          reviewMarkdown(title.value.trim(), selected, result, label, demo),
          "text/markdown",
        ),
      "secondary",
      "review-export",
    );
    draft.append(
      row(
        make("b", label + " · " + t("待人工核对", "Review needed"), "review"),
        save,
      ),
      make("h2", title.value.trim()),
      make(
        "p",
        t(
          "引文只能证明原句存在。请复核时间、单位与推断。",
          "Quotes show where the words occur. Check time points, units and reasoning.",
        ),
        "help",
      ),
    );
    if (result.coverage) draft.append(make("p", result.coverage));
    for (const claim of result.claims) {
      const p = make("p", claim.text, "review-paragraph");
      for (const ref of claim.citations) {
        const jumpButton = button(ref.id, () => jump(ref), "jump-review");
        jumpButton.title = ref.quote;
        p.append(jumpButton);
      }
      draft.append(p);
    }
    draft.append(
      make("h3", t("局限与待核对", "Limitations")),
      make("p", result.limitation),
      make("h3", t("来源与引文", "Sources and quotations")),
    );
    for (const s of selected) {
      const refs = make("details");
      refs.append(make("summary", s.id + " · " + cite(s)));
      for (const quote of new Set(
        result.claims.flatMap((c) =>
          c.citations.filter((r) => r.id === s.id).map((r) => r.quote),
        ),
      ))
        refs.append(make("p", quote, "review-quote"));
      draft.append(refs);
    }
    if (matchMedia("(max-width: 850px)").matches)
      output.scrollIntoView({ block: "start" });
  }
  async function sendReview() {
    cancel();
    draft.replaceChildren();
    const current = (request = new AbortController());
    send.disabled = check.disabled = true;
    feedback.textContent = t(
      "正在生成综述并核对出处…",
      "Writing and checking the review…",
    );
    try {
      const result = await post("synthesize", input(), current.signal);
      if (current === request) show("model", result.reply);
    } catch {
      if (current !== request) return;
      update();
      feedback.textContent = t(
        "模型服务未完成请求，可使用本机摘录。",
        "The model request failed. Local extraction is still available.",
      );
    }
  }
  signal.addEventListener("abort", cancel, { once: true });
  title.oninput = update;
  paste.oninput = () => update(true);
  update();
  if (demo && !carried) show("local");
  if (local)
    post("options", {}, signal)
      .then((options) => {
        if (!options.provider || signal.aborted) return;
        send.hidden = false;
        send.textContent = t("发送给 ", "Send to ") + options.provider;
        provider.textContent =
          t(
            "本机摘录不联网。点击发送会把主题、勾选的原文与综述要求提交给 ",
            "Local extraction is offline. Send shares the topic, checked text and instructions with ",
          ) +
          options.provider +
          " · " +
          options.model +
          t("，可能产生费用。", ". Charges may apply.");
      })
      .catch(() => {});
}
