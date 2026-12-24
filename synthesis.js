import { t, language, make } from "./locale.js";
import { post, local } from "./assistant.js";
import { synthesisPrompt, checkSynthesis } from "./evidence.js";
import { button, field, row, status, panel } from "./research-ui.js";
import { exampleQuestion } from "./examples.js";

function problem(code) {
  switch (code) {
    case "insufficient":
      return t(
        "证据不足，请换用其他片段。",
        "Insufficient evidence. Select other passages.",
      );
    case "unmatched":
      return t(
        "引用与所选原文不符，已拦截整份回答。",
        "A citation did not match its source. The whole answer was rejected.",
      );
    case "service":
      return t(
        "模型服务不可用。可改用手动核对。",
        "Model unavailable. You can still check responses manually.",
      );
    case "busy":
      return t("服务繁忙，请稍后再试。", "Service busy. Try later.");
    default:
      return t(
        "格式不符。请按提示词要求提供 JSON 和逐条引用。",
        "Expected JSON with a citation for each claim. Check the prompt.",
      );
  }
}
function draftMarkdown(question, result, sources, demo) {
  const safe = (s) =>
    s.replace(/[\r\n]+/g, " ").replace(/([\\\x60*_{}[\]()<>#+!|])/g, "\\$1");
  const lines = [
    "# " + safe(question),
    "",
    "> " +
      (demo ? t("虚构样例 · ", "Fictional sample · ") : "") +
      t(
        "待人工核对。只检查了引文是否匹配。",
        "Pending human review. Only quote matches checked.",
      ),
    "",
  ];
  for (const claim of result.claims) {
    lines.push("- " + safe(claim.text));
    for (const ref of claim.citations) {
      const source = sources.find((s) => s.id === ref.id);
      lines.push(
        "  - " +
          ref.id +
          " · " +
          safe(source.paper.title) +
          " · " +
          safe(source.locator) +
          " — “" +
          safe(ref.quote) +
          "”",
      );
    }
  }
  lines.push(
    "",
    t("证据局限", "Limitations") + " · " + safe(result.limitation),
    "",
  );
  return lines.join("\n");
}
export function synthesis(
  { signal, download, demo, navigate, state },
  question,
  hits,
) {
  const count = make("span", "", "source-count");
  const title = row(make("h2", t("证据问答", "Ask with evidence")), count);
  const message = status();
  message.id = "synthesis-status";
  const manual = make("details");
  const prompt = field(
    t("提示词", "Prompt"),
    "synthesis-prompt",
    "",
    24000,
    "textarea",
  );
  prompt.readOnly = true;
  prompt.rows = 5;
  const paste = field(
    t("模型返回的 JSON", "Model JSON"),
    "synthesis-paste",
    t("在这里粘贴模型返回的 JSON…", "Paste the model’s JSON response…"),
    12000,
    "textarea",
  );
  paste.rows = 4;
  const copy = button(
    t("复制提示词", "Copy prompt"),
    async () => {
      try {
        await navigator.clipboard.writeText(prompt.value);
        message.textContent = t("已复制提示词。", "Prompt copied.");
      } catch {
        prompt.select();
        message.textContent = t(
          "请手动复制已选中的提示词。",
          "Copy the selected prompt manually.",
        );
      }
    },
    "secondary",
    "synthesis-copy",
  );
  const verify = button(
    t("核对引用", "Check quotes"),
    () => display(paste.value),
    "primary",
    "synthesis-check",
  );
  const send = button("", null, "primary", "synthesis-send");
  send.hidden = true;
  const info = make(
    "p",
    t(
      "可复制提示词到自己选择的模型，再粘贴回答核对引用。外发前请检查所选原文。",
      "Copy a prompt into your chosen model, then paste its response to check quotes. Review selected text before sharing.",
    ),
    "help",
  );
  const example = button(
    t("查看核对示例", "See a worked example"),
    () => {
      const claims = selected.map((hit) => ({
        text: hit.paper.finding,
        citations: [{ id: hit.id, quote: hit.text }],
      }));
      display(
        JSON.stringify({
          supported: true,
          claims,
          limitation: t(
            "两次词汇测验间隔不同，迁移题与词汇题也不能直接合并。",
            "The vocabulary tests used different delays, and the transfer task is not directly comparable.",
          ),
        }),
        true,
      );
    },
    "secondary",
    "synthesis-example",
  );
  const output = make("div", "", "synthesis-result");
  output.id = "synthesis-result";
  const writeReview = button(
    t("用所选原文写综述", "Review selected papers"),
    () => {
      state.fromSearch = {
        question,
        sources: selected.map(({ paper, text, locator }) => ({
          paperId: paper.id,
          text,
          locator,
        })),
      };
      navigate("review");
    },
    "secondary",
    "to-review",
  );
  const toReport = button(
    t("分析并生成阅读报告", "Analyze for report"),
    () => {
      state.reportSelection = {
        question,
        sources: selected.map(({ paper, text, locator }) => ({
          paperId: paper.id,
          text,
          locator,
        })),
      };
      navigate("report");
    },
    "secondary",
    "search-report",
  );
  const reportHint = make("p", "", "help");
  reportHint.id = "report-selection-hint";
  toReport.setAttribute("aria-describedby", reportHint.id);
  const box = panel(
    title,
    info,
    send,
    example,
    writeReview,
    toReport,
    reportHint,
    manual,
    message,
    output,
  );
  box.classList.add("answer-box");
  manual.append(
    make("summary", t("手动提问与核对", "Manual prompt and verification")),
    prompt,
    copy,
    paste,
    verify,
  );
  let selected = [],
    request;
  const input = () => ({
    question,
    language,
    sources: selected.map(({ id, text }) => ({ id, text })),
  });
  function reset() {
    for (const hit of hits) hit.resetQuote();
    request?.abort();
    request = null;
    output.replaceChildren();
    message.textContent = "";
    send.disabled =
      verify.disabled =
      copy.disabled =
      example.disabled =
        !selected.length;
  }
  function update() {
    selected = hits.filter((h) => h.check.checked);
    const duplicate =
      new Set(selected.map((h) => h.paper.id)).size !== selected.length;
    toReport.disabled =
      !selected.length || duplicate || selected.some((h) => h.text.length < 6);
    reportHint.hidden = !selected.length || !toReport.disabled;
    reportHint.textContent = t(
      "阅读报告每篇只选一段，每段至少 6 个字符。",
      "For a report select one passage per paper, at least six characters each.",
    );
    writeReview.hidden = selected.length < 2 || duplicate;
    for (const h of hits)
      h.check.disabled = !h.check.checked && selected.length >= 5;
    count.textContent = t("已选 ", "Selected ") + selected.length + " / 5";
    reset();
    example.hidden =
      !demo || question !== exampleQuestion() || selected.length !== 3;
    paste.value = "";
    prompt.value = selected.length ? synthesisPrompt(input()) : "";
    if (!selected.length)
      message.textContent = t(
        "至少选择一段原文。",
        "Choose at least one passage.",
      );
  }
  function display(raw, teaching = false) {
    reset();
    try {
      const result = checkSynthesis(raw, selected);
      output.append(
        make(
          "strong",
          (teaching ? t("预写示例 · ", "Worked example · ") : "") +
            t("待人工核对", "Review needed"),
          "review",
        ),
        make(
          "p",
          t(
            "仅核对了引文文字。请核实出处、时间点、单位和局限说明。",
            "Only quoted text was checked. Verify attribution, time points, units and limitations.",
          ),
          "help",
        ),
      );
      for (const claim of result.claims) {
        const section = make("div", undefined, "claim");
        section.append(make("b", claim.text));
        for (const { id, quote } of claim.citations) {
          const source = selected.find((h) => h.id === id);
          const jump = button(
            id + " · " + source.locator,
            () => {
              for (const hit of hits) hit.resetQuote();
              source.focusQuote(quote);
            },
            "text-action jump-source",
          );
          jump.title = source.paper.title;
          section.append(jump, make("blockquote", quote));
        }
        output.append(section);
      }
      output.append(
        make("p", t("局限 · ", "Limits · ") + result.limitation, "help"),
        button(
          t("导出待核对草稿", "Export draft"),
          () =>
            download(
              "evidence-draft.md",
              draftMarkdown(question, result, selected, demo),
              "text/markdown",
            ),
          "secondary",
          "synthesis-export",
        ),
      );
      if (matchMedia("(max-width: 850px)").matches)
        output.scrollIntoView({ block: "start" });
    } catch (e) {
      message.textContent = problem(e.message);
    }
  }
  paste.addEventListener("input", reset);
  signal.addEventListener("abort", () => request?.abort(), { once: true });
  if (local)
    post("options", {}, signal)
      .then(({ provider, model }) => {
        if (!provider || signal.aborted) return;
        info.textContent =
          provider +
          " · " +
          model +
          t(
            "。点击发送后，模型只会收到问题与勾选的原文片段，可能产生费用。",
            " receives the question and checked passages only when you send. API charges may apply.",
          );
        send.textContent = t("发送给 ", "Send to ") + provider;
        send.hidden = false;
      })
      .catch(() => {});
  send.onclick = async () => {
    reset();
    const active = (request = new AbortController());
    send.disabled = verify.disabled = example.disabled = true;
    message.textContent = t(
      "正在生成并核对引用…",
      "Generating and checking citations…",
    );
    try {
      const { reply } = await post("synthesize", input(), active.signal);
      if (request === active) display(reply);
    } catch (e) {
      if (request === active) {
        reset();
        message.textContent = problem(e.message);
      }
    }
  };
  for (const h of hits) h.check.onchange = update;
  update();
  return box;
}
