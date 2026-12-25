import { make, t } from "./locale.js";
import { post, local } from "./assistant.js";
import {
  blank,
  button,
  field,
  panel,
  row,
  select,
  status,
} from "./research-ui.js";
import { exampleQuestion } from "./examples.js";
import { choicesFor } from "./review-data.js";
import { analysisPrompt, checkStage, stages } from "./analysis-protocol.js";
import {
  localAnalysis,
  runAnalysis,
  requestFor,
  stageLabel,
} from "./report-data.js";
import { reportFile, sections, scopeNote } from "./report-export.js";
import { feasibilityView } from "./feasibility-ui.js";
import { changedSources, projectSources } from "./project-data.js";
import { evidenceWarning } from "./projects.js";

function explanation(error) {
  const messages = {
    unmatched: t(
      "引文与对应原文不符。",
      "A quotation does not match the cited source.",
    ),
    coverage: t(
      "必须逐篇提取，每篇只能有一条发现。",
      "Each paper needs exactly one finding.",
    ),
    reference: t(
      "来源编号重复或与本项证据不符。",
      "A source ID is duplicated or unrelated to this entry.",
    ),
    link: t(
      "每个缺口都需要一个编号对应的方案。",
      "Each gap needs a proposal with the correct number.",
    ),
    insufficient: t("所选原文证据不足。", "Insufficient evidence."),
    busy: t("服务繁忙。", "Provider busy."),
    service: t("模型请求失败。", "Request failed."),
  };
  return (
    messages[error.message] ||
    t(
      "返回内容不符合本步所需的 JSON 格式。",
      "The response did not match the expected JSON format.",
    )
  );
}
function checklist() {
  return [
    t(
      "已对照原文、页码和测量条件",
      "Checked quotations, locations and measurement conditions",
    ),
    t(
      "已回查全文，区分缺失信息与研究局限",
      "Checked full texts to distinguish absent details from limitations",
    ),
    t("已检索相关工作并核对创新性", "Checked prior work for originality"),
  ].map((label) => ({ label, checked: false }));
}
export function report({
  body,
  demo,
  state,
  papers,
  signal,
  navigate,
  download,
  saved,
  bindProject,
}) {
  const fromSnapshot = !!saved;
  const carried = saved
    ? {
        question: saved.question,
        sources: saved.sources.map((s) => ({ ...s, paperId: s.paper.id })),
      }
    : state.reportSelection;
  delete state.reportSelection;
  const cards = (saved ? saved.sources.map((s) => s.paper) : papers)
    .map((paper) => {
      const from = carried?.sources.find((s) => s.paperId === paper.id);
      return { paper, from, choices: choicesFor(paper, from) };
    })
    .filter((c) => c.choices.length);
  if (!cards.length) {
    body.append(
      blank(
        t("还没有可分析的原文", "No excerpts to analyze"),
        t(
          "在文献卡中保存至少 6 个字符的原文，或从检索结果选择 PDF 片段。",
          "Save at least six characters of source text or select a PDF passage from search.",
        ),
        button(
          t("前往检索", "Search papers"),
          () => navigate("search"),
          "primary",
        ),
      ),
    );
    return;
  }
  const topic = field(
    t("研究问题", "Research question"),
    "analysis-question",
    t("输入研究问题", "Enter a research question"),
    500,
  );
  topic.value =
    carried?.question ||
    (demo
      ? exampleQuestion()
      : t(
          "研究发现、证据局限与可验证的研究方向",
          "Findings, limits and testable next steps",
        ));
  const count = make("span", "", "source-count");
  const list = make("div", undefined, "review-list");
  const left = panel(
    row(make("h2", t("原文证据", "Sources")), count),
    make(
      "p",
      t("选择 1–5 篇，每篇一段。", "Choose 1–5 papers, one passage each."),
      "help",
    ),
    list,
  );
  const right = panel();
  right.id = "report-output";
  const layout = make("div", undefined, "review-layout report-layout");
  layout.append(left, right);
  const localRun = button(
    t("生成本机报告", "Build local report"),
    generateLocal,
    "primary",
    "report-local",
  );
  const direct = button("", runModel, "secondary", "report-send");
  direct.hidden = true;
  const stop = button(
    t("停止分析", "Stop"),
    () => {
      abort();
      feedback.textContent = t(
        "已停止，保留已核对的步骤。",
        "Stopped. Checked steps are retained.",
      );
      draw();
    },
    "secondary",
    "report-stop",
  );
  stop.hidden = true;
  const info = make(
    "p",
    t(
      "本机按原句和规则分析。也可展开分步提示词，在自选模型中完成三个角色的分析。",
      "Local mode uses sentences and rules. For AI analysis, use the three prompts with a model of your choice.",
    ),
    "help",
  );
  const manual = make("details");
  manual.id = "report-manual";
  const manualPanel = make("div", undefined, "report-manual-body");
  manual.append(
    make("summary", t("分步使用其他模型", "Use another model step by step")),
    manualPanel,
  );
  const feedback = status();
  feedback.id = "analysis-status";
  const toolbar = panel(
    row(topic, localRun, direct, stop),
    info,
    make(
      "p",
      t(
        "离开页面、切换语言或修改输入会清空报告，请先导出。",
        "Export before leaving, switching languages or editing inputs. These actions clear the report.",
      ),
      "help",
    ),
    manual,
    feedback,
  );
  body.append(toolbar, layout);
  if (saved)
    toolbar.prepend(
      row(
        make("b", t("项目原文快照", "Saved project excerpts")),
        make(
          "span",
          t(
            "更换问题、证据或重新分析后，编辑会创建新项目。",
            "Changing the question, evidence or analysis starts a separate project on edit.",
          ),
          "help",
        ),
        button(
          t("从文献库新建", "New from library"),
          () => navigate("report"),
          "text-action",
          "project-fresh",
        ),
      ),
    );
  let plan;
  let priorQuestion,
    priorChoices,
    unmatched = [];
  let selected = [],
    done = {},
    kind = "",
    provider = "",
    active = 0,
    controller,
    checks = checklist();
  const comparable = (state.selection || []).filter((id) =>
    cards.some((c) => c.paper.id === id),
  );
  for (const [i, c] of cards.entries()) {
    const input = make("input");
    input.type = "checkbox";
    input.checked = carried
      ? !!c.from
      : comparable.length
        ? comparable.includes(c.paper.id)
        : i < 3;
    const code = make("span", "", "source-id");
    const label = make("label", undefined, "review-label");
    label.append(input, code, make("b", c.paper.title));
    const chooser = select(
      t("摘录 · ", "Passage · ") + c.paper.title,
      "report-choice-" + i,
      c.choices.map((s, index) => [
        String(index),
        index + 1 + " · " + s.locator + " · " + s.text.slice(0, 32),
      ]),
    );
    chooser.hidden = c.choices.length < 2;
    const location = make("span", "", "hit-location");
    const quote = make("p", "", "review-quote");
    const entry = make("div", undefined, "review-entry");
    entry.append(label, chooser, location, quote);
    list.append(entry);
    Object.assign(c, { input, code, chooser, location, quote });
    input.onchange = chooser.onchange = reset;
  }
  const pending = () => stages.findIndex((key) => !done[key]);
  const ready = () => selected.length && topic.value.trim();
  const method = () =>
    kind === "local"
      ? t("本机规则分析", "Local rule analysis")
      : kind === "manual"
        ? t("手动模型分析", "Manual AI analysis")
        : saved
          ? t("模型分析 · 已存档", "Saved AI analysis")
          : provider;
  function abort() {
    controller?.abort();
    controller = null;
  }
  function clearReport() {
    if (plan) {
      bindProject();
      saved = null;
    }
    plan?.destroy();
    plan = null;
    done = {};
    kind = "";
    active = 0;
    checks = checklist();
    feedback.textContent = "";
    for (const s of selected) s.card.quote.textContent = s.text;
  }
  function reset() {
    if (plan && !plan.canReset()) {
      topic.value = priorQuestion;
      cards.forEach((c, i) => {
        c.input.checked = priorChoices[i].checked;
        c.chooser.value = priorChoices[i].value;
      });
      return;
    }
    abort();
    clearReport();
    selected = [];
    for (const c of cards) {
      const choice = c.choices[c.chooser.value];
      c.location.textContent = choice.locator;
      c.quote.textContent = choice.text;
      c.code.hidden = !c.input.checked;
      if (c.input.checked) {
        const id = "S" + (selected.length + 1);
        c.code.textContent = id;
        selected.push({ ...choice, id, paper: c.paper, card: c });
      }
    }
    for (const c of cards)
      c.input.disabled = !c.input.checked && selected.length >= 5;
    count.textContent = selected.length + " / 5";
    priorQuestion = topic.value;
    priorChoices = cards.map((c) => ({
      checked: c.input.checked,
      value: c.chooser.value,
    }));
    unmatched =
      fromSnapshot && !demo
        ? changedSources(projectSources(selected), papers)
        : [];
    manual.open = false;
    draw();
  }
  function jump(id) {
    const s = selected.find((p) => p.id === id);
    const quote = done.extract.findings.find((f) => f.id === id).quote;
    const pos = s.text.indexOf(quote);
    for (const item of selected) item.card.quote.textContent = item.text;
    const mark = make("mark", quote);
    s.card.quote.replaceChildren(
      s.text.slice(0, pos),
      mark,
      s.text.slice(pos + quote.length),
    );
    s.card.input.focus({ preventScroll: true });
    mark.scrollIntoView({ block: "center" });
  }
  function generateLocal() {
    abort();
    clearReport();
    kind = "local";
    manual.open = false;
    done = localAnalysis(topic.value.trim(), selected);
    draw();
  }
  function apply(key, value) {
    done[key] = value;
    active = stages.indexOf(key);
    feedback.textContent = "";
    draw();
  }
  function manualStep() {
    const previous = manualPanel.querySelector("#report-paste")?.value;
    const before = manualPanel.querySelector("#report-prompt")?.value;
    manualPanel.replaceChildren();
    if (!manual.open || !ready() || controller) return;
    const resume = kind === "manual" && !done.design;
    const prior = resume ? done : {};
    const request = requestFor(topic.value.trim(), selected, prior);
    const prompt = field(
      t("提示词", "Prompt"),
      "report-prompt",
      "",
      60000,
      "textarea",
    );
    prompt.rows = 4;
    prompt.readOnly = true;
    prompt.value = analysisPrompt(request);
    const copy = button(
      t("复制本步提示词", "Copy prompt"),
      async () => {
        try {
          await navigator.clipboard.writeText(prompt.value);
          feedback.textContent = t("提示词已复制。", "Prompt copied.");
        } catch {
          prompt.select();
          feedback.textContent = t("请手动复制。", "Copy the selected prompt.");
        }
      },
      "secondary",
      "report-copy",
    );
    const paste = field(
      t("模型返回内容", "Response"),
      "report-paste",
      t("粘贴这一步的 JSON 回答", "Paste JSON for this step"),
      12000,
      "textarea",
    );
    paste.rows = 4;
    if (before === prompt.value && previous) paste.value = previous;
    const validate = button(
      t("核对本步", "Check step"),
      () => {
        try {
          const result = checkStage(request, paste.value);
          if (!resume) {
            clearReport();
            kind = "manual";
          }
          if (request.stage === "design") manual.open = false;
          apply(request.stage, result);
        } catch (e) {
          feedback.textContent = explanation(e);
        }
      },
      "primary",
      "report-validate",
    );
    manualPanel.append(
      make(
        "p",
        t(
          "复制提示词会包含问题、所选原文及已核对的前序分析。仅向可信服务提交。核对通过后将替换当前结果。",
          "Prompts include your question, passages and checked prior steps. Share only with trusted services. A valid reply replaces the current result.",
        ),
        "help",
      ),
      row(
        make(
          "b",
          stageLabel(request.stage) +
            " · " +
            (stages.indexOf(request.stage) + 1) +
            " / 3",
        ),
        copy,
      ),
      prompt,
      paste,
      validate,
    );
  }
  async function runModel() {
    if (!provider || controller || !ready()) return;
    if (kind !== "direct" || done.design) {
      clearReport();
      kind = "direct";
    }
    const op = (controller = new AbortController());
    manual.open = false;
    draw();
    try {
      await runAnalysis(
        topic.value.trim(),
        selected,
        done,
        op.signal,
        async (input, signal) => {
          feedback.textContent =
            stageLabel(input.stage) + t("处理中…", " in progress…");
          return (await post("analyze", input, signal)).result;
        },
        apply,
      );
      if (controller !== op) return;
      feedback.textContent = t(
        "三个角色均已完成。请复核引文和推断。",
        "All three steps complete. Verify the sources and reasoning.",
      );
    } catch (e) {
      if (controller !== op) return;
      feedback.textContent =
        stageLabel(stages[pending()]) +
        t("已停止。", " stopped. ") +
        explanation(e);
    } finally {
      if (controller === op) {
        controller = null;
        draw();
      }
    }
  }
  function save(format) {
    const data = {
      question: topic.value.trim(),
      demo,
      sources: selected,
      done,
      method: [method(), evidenceWarning(unmatched)]
        .filter(Boolean)
        .join(" · "),
      checks,
    };
    download(
      "reading-report." + format,
      reportFile(data, format),
      format === "html"
        ? "text/html;charset=utf-8"
        : "text/markdown;charset=utf-8",
    );
  }
  function draw() {
    const busy = !!controller;
    const step = pending();
    const resume = kind === "direct" && step > 0;
    localRun.disabled = direct.disabled = busy || !ready();
    stop.hidden = !busy;
    direct.textContent =
      (resume ? t("继续分析", "Resume") : t("模型分析", "AI analysis")) +
      " · " +
      (resume ? 3 - step : 3) +
      t(" 次请求", " calls");
    manual.hidden = busy || !ready();
    manualStep();
    const head = row(make("h2", t("分析过程", "Analysis")));
    if (done.design) {
      plan ??= feasibilityView({
        body,
        demo,
        unmatched,
        saved,
        bindProject,
        navigate,
        kind,
        checklist: checks,
        done,
        selected,
        question: topic.value.trim(),
        download,
        jump,
      });
      plan.configure(provider);
      head.append(
        button(
          t("选题可行性 ↓", "Feasibility ↓"),
          plan.open,
          "secondary",
          "plan-open",
        ),
        button(
          t("计划与写作 ↓", "Plan & write ↓"),
          plan.write,
          "secondary",
          "report-write",
        ),
      );
    }
    if (kind) head.append(make("span", method(), "source-count"));
    const steps = make("div", undefined, "report-steps");
    for (const [i, key] of stages.entries()) {
      const stateText = done[key]
        ? t("已完成", "Complete")
        : busy && i === step
          ? t("分析中", "Running")
          : t("待分析", "Pending");
      const tab = button(
        "",
        () => {
          active = i;
          draw();
          right
            .querySelector('[aria-pressed="true"]')
            .focus({ preventScroll: true });
        },
        "report-step",
      );
      tab.setAttribute("aria-pressed", String(i === active && !!done[key]));
      tab.disabled = !done[key];
      tab.append(
        make("b", "0" + (i + 1) + "  " + stageLabel(key)),
        make("span", stateText),
      );
      steps.append(tab);
    }
    right.replaceChildren(head, steps);
    if (!done.extract) {
      right.append(
        make(
          "p",
          !ready()
            ? t(
                "填写研究问题并至少选择一篇。",
                "Enter a question and select a paper.",
              )
            : busy
              ? t(
                  "正在核对引文与所选来源。",
                  "Checking quotations against your selection.",
                )
              : t(
                  "点击生成本机报告，以所选摘录为依据检查测量条件与可验证的改进方向。",
                  "Build a local report to inspect measurements and outline testable improvements.",
                ),
          "help",
        ),
      );
      return;
    }
    right.append(make("p", scopeNote(), "scope-note"));
    if (unmatched.length)
      right.append(make("p", evidenceWarning(unmatched), "project-caution"));
    const block = sections(done, selected)[active];
    for (const r of block.rows) {
      const entry = make("article", undefined, "report-item");
      const title = row(make("h3", r.title));
      const refs = make("div", undefined, "report-refs");
      for (const id of r.refs) {
        const s = selected.find((x) => x.id === id);
        const ref = button(id, () => jump(id), "jump-review report-ref");
        ref.title = s.paper.title + " · " + s.locator;
        ref.setAttribute("aria-label", id + " · " + s.paper.title);
        refs.append(ref);
      }
      title.append(refs);
      entry.append(title);
      if (r.quote)
        entry.append(
          make("p", r.quote, "review-quote"),
          make("span", r.locator, "help"),
        );
      for (const [label, text] of r.lines) {
        const line = make("p");
        line.append(make("b", label), document.createTextNode(text));
        entry.append(line);
      }
      right.append(entry);
    }
    if (!done.design) return;
    const footer = make("div", undefined, "report-foot");
    const todo = make("details");
    todo.append(make("summary", t("读者核对记录", "Reader checklist")));
    const progress = make("span", undefined, "review");
    function updateCount() {
      const n = checks.filter((task) => task.checked).length;
      progress.textContent =
        (n === checks.length
          ? t("已勾选全部核对项", "All checks marked")
          : t("待人工核对", "Review needed")) +
        " · " +
        n +
        " / " +
        checks.length;
    }
    updateCount();
    for (const task of checks) {
      const tick = make("input");
      tick.type = "checkbox";
      tick.checked = task.checked;
      tick.onchange = () => {
        task.checked = tick.checked;
        updateCount();
        plan?.saveChecks();
      };
      const label = make("label");
      label.append(tick, document.createTextNode(task.label));
      todo.append(label);
    }
    footer.append(
      todo,
      row(
        progress,
        button("Markdown ↓", () => save("md"), "secondary", "report-md"),
        button(
          t("打印版 HTML ↓", "Print HTML ↓"),
          () => save("html"),
          "primary",
          "report-html",
        ),
      ),
    );
    right.append(footer);
  }
  signal.addEventListener(
    "abort",
    () => {
      abort();
      plan?.destroy();
    },
    { once: true },
  );
  topic.oninput = reset;
  manual.ontoggle = manualStep;
  reset();
  if (saved) {
    done = saved.done;
    kind = saved.kind;
    checks.forEach((c, i) => (c.checked = saved.edits.reader[i]));
    draw();
  } else if (ready()) generateLocal();
  const params = new URLSearchParams(location.search);
  if (
    saved ||
    (demo && (params.get("plan") === "1" || params.get("write") === "1"))
  ) {
    requestAnimationFrame(() => {
      if (!signal.aborted) {
        if (saved || params.get("write") === "1") plan?.write();
        else plan?.open();
      }
    });
  }
  if (local)
    post("options", {}, signal)
      .then((opts) => {
        if (signal.aborted || !opts.provider) return;
        provider = opts.provider + " · " + opts.model;
        plan?.configure(provider);
        info.textContent =
          t(
            "本机报告不发送数据。模型分析会向 ",
            "Local reports stay offline. AI analysis sends to ",
          ) +
          provider +
          t(
            " 依次发送问题、所选原文和此前分析，最多 3 次，可能收费。",
            " the question, selected passages and earlier analysis in up to 3 paid requests.",
          );
        direct.hidden = false;
      })
      .catch(() => {});
}
