import { t, language, make } from "./locale.js";
import { button, field, panel, row, select, status } from "./research-ui.js";
import { post } from "./assistant.js";
import { createDraft, manuscript, schedule } from "./manuscript-data.js";
import { manuscriptFile, inlineCitations } from "./manuscript-export.js";
import { resultsText } from "./experiment-report.js";
import {
  writingRequest,
  writingPrompt,
  checkWriting,
  suggestionFields,
  numbersToReview,
} from "./writing-protocol.js";

const help = (text) => make("p", text, "help");
function labelFor(key) {
  return {
    title: t("计划标题", "Study title"),
    weeks: t("周期（周）", "Weeks"),
    sample: t("样本与授权", "Sample and permissions"),
    comparison: t("对照条件", "Comparison"),
    outcome: t("主要指标", "Primary outcome"),
    analysis: t("分析方法", "Analysis"),
    intro: t("引言", "Introduction"),
    methods: t("方法", "Methods"),
  }[key];
}

function preview(doc, jump) {
  const view = make("article", undefined, "write-paper");
  view.append(make("h3", doc.title), help(doc.notice));
  for (const section of doc.sections) {
    view.append(make("h4", section.title));
    for (const item of section.items) {
      const line = make("p");
      if (item.label) line.append(make("b", item.label));
      const remaining = new Set(item.refs);
      for (const part of inlineCitations(item.text, doc.sources)) {
        if (part.id) remaining.delete(part.id);
        line.append(
          typeof part === "string"
            ? document.createTextNode(part)
            : button(part.id, () => jump(part.id), "jump-review"),
        );
      }
      for (const id of remaining)
        line.append(button(id, () => jump(id), "jump-review"));
      view.append(line);
    }
  }
  if (doc.sources.length) view.append(make("h4", t("原文出处", "Sources")));
  for (const s of doc.sources) {
    const title = make("p");
    title.append(
      button(s.id, () => jump(s.id), "jump-review"),
      document.createTextNode(" " + s.citation),
    );
    view.append(title, make("p", s.quote, "review-quote"));
  }
  return view;
}

// A draft belongs to a particular checked report and proposal. It stays in
// that report's memory, including when the proposal picker changes.
export function writingView({
  body,
  draft,
  project,
  demo,
  download,
  jump,
  signal,
  choices,
  current,
  choose,
  back,
}) {
  const { input, checks } = draft;
  const values = (draft.values ??= createDraft(input));
  const applied = (draft.applied ??= {});
  const controls = {};
  const picker = select(
    t("写作方案", "Proposal to draft"),
    "write-idea",
    choices,
    current,
  );
  picker.onchange = () => choose(picker.value);
  const title = make("h2", t("研究计划与写作", "Study plan and writing"));
  title.tabIndex = -1;
  const header = row(
    title,
    picker,
    button(t("核对可行性 ↑", "Review feasibility ↑"), back, "text-action"),
  );
  const timing = make("div", undefined, "write-timing");
  const box = make("section", undefined, "write-area");
  box.id = "writing";
  const statusLine = status();
  statusLine.id = "write-status";
  const label = make("span", "", "source-count");
  const display = make("div", undefined, "write-scroll");
  display.id = "write-preview";
  display.tabIndex = 0;
  display.setAttribute("role", "region");
  display.setAttribute("aria-label", t("文稿预览", "Preview"));
  const md = button("Markdown ↓", () => save("md"), "secondary", "write-md");
  const tex = button("LaTeX ↓", () => save("tex"), "primary", "write-tex");
  const fields = (keys) => {
    const area = make("div", undefined, "write-fields");
    for (const key of keys) {
      const short = key === "title" || key === "weeks";
      const node = field(
        labelFor(key),
        "write-" + key,
        "",
        short ? 600 : 4000,
        short ? "input" : "textarea",
      );
      if (key === "weeks") {
        node.type = "number";
        node.min = 4;
        node.max = 52;
        node.step = 1;
      }
      if (!short) node.rows = key === "intro" || key === "methods" ? 5 : 3;
      node.value = Number.isNaN(values[key]) ? "" : (values[key] ?? "");
      controls[key] = node;
      const caption = make("label");
      caption.htmlFor = node.id;
      caption.append(make("span", labelFor(key)), node);
      node.oninput = () => {
        values[key] = key === "weeks" ? node.valueAsNumber : node.value;
        // Keep the disclosure, but never undo across a manual edit.
        if (applied[key]?.before !== undefined) {
          applied[key] = { edited: true };
          advice.show();
        }
        refresh();
        project.change();
      };
      area.append(caption);
    }
    return area;
  };
  const general = fields(["title", "weeks"]);
  general.classList.add("write-general");
  const instructions = help(
    t(
      "可调整为 4–52 周。每个方案单独记录进度。项目备份含摘录与核对说明，请妥善保管。",
      "Choose 4–52 weeks. Progress is per proposal. Keep backups private. They include passages and checklist notes.",
    ),
  );
  const setup = panel(header, general, timing, instructions);
  const experiment = fields(["sample", "comparison", "outcome", "analysis"]);
  const paragraphs = fields(["intro", "methods"]);
  const advice = writingAdvice({ draft, signal, jump, apply, undo });
  const editor = panel(
    make("h2", t("实验设计", "Experimental design")),
    experiment,
    make("h2", t("论文草稿", "Manuscript draft")),
    help(
      t(
        "用 [S1] 等编号引用可定位的原文。使用结果草稿前，请核对数据与研究设计。",
        "Cite located excerpts with IDs such as [S1]. Verify data and study design before using results.",
      ),
    ),
    paragraphs,
  );
  const proof = panel(
    row(make("h2", t("文稿预览", "Preview")), label),
    display,
  );
  proof.classList.add("write-proof");
  const grid = make("div", undefined, "write-grid");
  grid.append(editor, proof);
  const tools = row(make("b", t("导出研究计划", "Export study plan")), md, tex);
  tools.classList.add("write-tools");
  const bar = panel(
    tools,
    statusLine,
    help(
      t(
        "LaTeX 使用 XeLaTeX 编译。中文需 xeCJK 和可用中文字体。导出不含私人笔记、核对说明和网页链接。",
        "Compile with XeLaTeX. Chinese needs xeCJK and a CJK font. Exports omit private annotations, checklist notes and web links.",
      ),
    ),
  );
  const resultPanel = panel();
  resultPanel.id = "write-results";
  function showResults() {
    const actions = row(
      make("h2", t("实验结果", "Experimental results")),
      button(
        t("分析数据", "Analyze data"),
        project.openLab,
        "secondary",
        "write-lab",
      ),
    );
    resultPanel.replaceChildren(actions);
    if (!draft.experiment) {
      resultPanel.append(
        help(
          t(
            "导入 CSV 或 Excel 计算统计量。进入分析页时会保存当前项目。",
            "Import CSV or Excel to compute statistics. Opening the analysis saves this project.",
          ),
        ),
      );
      return;
    }
    const remove = button(
      t("移除摘要", "Remove summary"),
      () => {
        if (
          !confirm(
            t(
              "移除当前方案的统计摘要？已保存的版本不受影响。",
              "Remove this proposal’s summary? Saved versions will remain.",
            ),
          )
        )
          return;
        delete draft.experiment;
        project.change();
        showResults();
        refresh();
      },
      "text-action",
      "write-remove-result",
    );
    actions.append(remove);
    resultPanel.append(
      make(
        "b",
        t(
          "待核对 · 只保存摘要，请保留原始文件",
          "Verify · Only the summary was saved. Keep the original file.",
        ),
        "project-caution",
      ),
      make("p", resultsText(draft.experiment)),
      help("SHA-256 · " + draft.experiment.hash),
    );
  }
  showResults();
  box.append(project.element, setup, bar, resultPanel, advice.element, grid);
  body.append(box);
  let doc;
  function apply(key, value) {
    applied[key] = { before: controls[key].value, wasAssisted: !!applied[key] };
    controls[key].value = values[key] = value;
    refresh();
    project.change();
  }
  function undo(key) {
    controls[key].value = values[key] = applied[key].before;
    if (applied[key].wasAssisted) applied[key] = { edited: true };
    else delete applied[key];
    refresh();
    project.change();
  }
  function refresh() {
    if (signal.aborted) return;
    timing.replaceChildren();
    statusLine.textContent = "";
    try {
      const phases = schedule(values.weeks);
      for (const [index, phase] of phases.entries()) {
        const tile = make("div", undefined, "write-phase");
        const label = make("label");
        const tick = make("input", undefined, "phase-done");
        tick.type = "checkbox";
        tick.checked = draft.phases[index];
        tick.setAttribute(
          "aria-label",
          phase.title + t("已完成", " completed"),
        );
        tick.onchange = () => {
          draft.phases[index] = tick.checked;
          updatePhase();
          project.change();
          if (doc) updatePreview();
        };
        const text = make("span");
        function updatePhase() {
          tile.dataset.complete = String(tick.checked);
          text.textContent = tick.checked
            ? t("已完成", "Complete")
            : t("标记完成", "Mark complete");
        }
        updatePhase();
        label.append(tick, text);
        tile.append(
          make("span", phase.period),
          make("b", phase.title),
          help(phase.task),
          label,
        );
        timing.append(tile);
      }
      updatePreview();
    } catch (e) {
      doc = null;
      display.replaceChildren();
      label.hidden = true;
      statusLine.textContent =
        e.message === "weeks"
          ? t(
              "请输入 4–52 之间的整数周数。",
              "Enter a whole number from 4 to 52.",
            )
          : e.message === "reference"
            ? t(
                "草稿含未选中或缺少定位的来源编号，请核对方括号中的 S 编号。",
                "Check bracketed source IDs. A reference is missing or has no location.",
              )
            : t(
                "原文或草稿未通过核对，请检查所选摘录。",
                "Check the selected passages and draft.",
              );
    }
    md.disabled = tex.disabled = !doc;
  }
  function updatePreview() {
    doc = manuscript(
      input,
      checks,
      values,
      demo,
      draft.phases,
      draft.experiment,
    );
    const assisted = Object.keys(applied);
    if (assisted.length) {
      doc.notice +=
        " " +
        t(
          "以下字段使用过模型建议，需核对其推断。",
          "Verify the model-assisted fields. ",
        ) +
        assisted.map(labelFor).join(t("、", ", "));
    }
    label.textContent = doc.status;
    label.hidden = false;
    display.replaceChildren(preview(doc, jump));
  }
  function save(format) {
    if (!doc) return;
    download(
      "study-plan-G" + input.idea.gap + "." + format,
      manuscriptFile(doc, format),
      format === "md"
        ? "text/markdown;charset=utf-8"
        : "application/x-tex;charset=utf-8",
    );
  }
  signal.addEventListener("abort", () => box.remove(), { once: true });
  refresh();
  return {
    refresh,
    configure: advice.configure,
    focus() {
      title.focus({ preventScroll: true });
      box.scrollIntoView({ block: "start" });
    },
  };
}

function writingAdvice({ draft, signal, jump, apply, undo }) {
  const element = make("details", undefined, "write-advice");
  element.id = "write-help";
  const summary = make(
    "summary",
    t(
      "获取实验设计与写作建议",
      "Get experimental design and writing suggestions",
    ),
  );
  const request = writingRequest({ ...draft.input, language });
  const feedback = status();
  feedback.id = "write-feedback";
  let provider = "",
    pending;
  const description = help("");
  const direct = button("", run, "secondary", "write-send");
  const cancel = button(
    t("停止", "Stop"),
    () => {
      pending?.abort();
      pending = null;
      busy(false);
      feedback.textContent = t("已停止。", "Stopped.");
    },
    "secondary",
    "write-stop",
  );
  const manual = make("details");
  manual.id = "write-manual";
  const prompt = field(
    t("写作提示词", "Writing prompt"),
    "write-prompt",
    "",
    36000,
    "textarea",
  );
  prompt.readOnly = true;
  prompt.rows = 5;
  prompt.value = writingPrompt(request);
  const paste = field(
    t("模型返回内容", "Model response"),
    "write-paste",
    t("粘贴 JSON 回答", "Paste JSON response"),
    12000,
    "textarea",
  );
  paste.rows = 4;
  const check = button(
    t("核对建议", "Check suggestions"),
    () => receive(paste.value),
    "secondary",
    "write-validate",
  );
  manual.append(
    make("summary", t("手动使用提示词", "Use a prompt manually")),
    prompt,
    button(
      t("复制提示词", "Copy prompt"),
      async () => {
        try {
          await navigator.clipboard.writeText(prompt.value);
          feedback.textContent = t("已复制。", "Copied.");
        } catch {
          prompt.select();
          feedback.textContent = t(
            "请手动复制。",
            "Please copy the selection.",
          );
        }
      },
      "text-action",
    ),
    paste,
    check,
  );
  const results = make("div", undefined, "write-suggestions");
  results.id = "write-suggestions";
  function configure(value) {
    provider = value;
    direct.hidden = !provider;
    direct.textContent = t("模型建议 · 1 次请求", "AI suggestions · 1 call");
    description.textContent =
      (value
        ? t(
            "点击后向 " + value + " 发送一次请求，可能收费。",
            "One click sends a potentially billable request to " + value + ". ",
          )
        : "") +
      t(
        "提示词只含研究问题、该方案和缺口、对应引文与编号、固定指令。不含手写草稿和核对说明。",
        "Prompts contain the question, selected proposal, gap, linked excerpts with IDs and fixed instructions. Your edits and checklist notes stay local.",
      );
  }
  function busy(state) {
    direct.disabled = check.disabled = state;
    cancel.hidden = !state;
  }
  function receive(raw) {
    try {
      draft.advice = checkWriting(request, raw);
      feedback.textContent = t(
        "引文已匹配。样本是否相同、测量条件和推断仍需回查。采用后会替换相应字段。",
        "Quote matched. Verify sample overlap, measurement conditions and inferences before replacing each field.",
      );
    } catch {
      draft.advice = null;
      feedback.textContent = t(
        "建议格式不符、证据不足或引文未匹配。草稿未改动。",
        "Invalid suggestions or unsupported quotation. Your draft is unchanged.",
      );
    }
    show();
  }
  async function run() {
    if (!provider || signal.aborted || pending) return;
    const op = (pending = new AbortController());
    draft.advice = null;
    show();
    busy(true);
    feedback.textContent = t("正在生成建议…", "Requesting suggestions…");
    try {
      const { result } = await post("writing", request, op.signal);
      if (op === pending && !signal.aborted) receive(result);
    } catch (e) {
      if (op !== pending || signal.aborted) return;
      feedback.textContent = [
        "unmatched",
        "reference",
        "insufficient",
        "invalid",
      ].includes(e.message)
        ? t(
            "建议未通过核对，草稿未改动。",
            "Suggestions failed verification. Your draft is unchanged.",
          )
        : t("请求未完成，未自动重试。", "Request failed. No retry was made.");
    } finally {
      if (op === pending) {
        pending = null;
        busy(false);
      }
    }
  }
  function show() {
    const reply = draft.advice;
    results.replaceChildren();
    if (reply)
      results.append(
        row(
          button(reply.sourceId, () => jump(reply.sourceId), "jump-review"),
          make("b", t("建议依据 · 待核对", "Basis · Verify")),
        ),
        make("p", reply.quote, "review-quote"),
      );
    for (const key of suggestionFields) {
      const previous = draft.applied[key]?.before !== undefined;
      if (!reply && !previous) continue;
      const item = make("div", undefined, "write-suggestion");
      const tools = row(make("b", labelFor(key)));
      if (previous)
        tools.append(
          button(
            t("恢复采用前内容", "Restore previous text"),
            () => {
              undo(key);
              show();
            },
            "text-action",
            "undo-" + key,
          ),
        );
      else if (reply)
        tools.append(
          button(
            t("采用此项", "Use suggestion"),
            () => {
              apply(key, reply[key]);
              show();
            },
            "text-action",
            "apply-" + key,
          ),
        );
      item.append(tools);
      if (reply) {
        item.append(make("p", reply[key]));
        const gaps = numbersToReview(reply[key], reply.quote, request.sources);
        if (gaps.length) {
          const note = make("div", undefined, "write-review");
          note.append(
            make(
              "b",
              t(
                "以下数字未出现在上方引文中，请核对其含义和单位。",
                "These numbers are absent from the quotation above. Check their meaning and units.",
              ),
            ),
          );
          for (const { number, ids } of gaps) {
            const hint = ids.length
              ? t("含相同数字的摘录", "Same number in")
              : t("所选摘录中未找到", "Absent from selected excerpts");
            note.append(
              row(
                make("span", number + " · " + hint),
                ...ids.map((id) => button(id, () => jump(id), "jump-review")),
              ),
            );
          }
          item.append(note);
        }
      }
      results.append(item);
    }
  }
  signal.addEventListener("abort", () => pending?.abort(), { once: true });
  busy(false);
  configure("");
  show();
  element.append(
    summary,
    description,
    row(direct, cancel),
    manual,
    feedback,
    results,
  );
  return { element, configure, show };
}
