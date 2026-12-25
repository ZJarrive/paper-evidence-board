import { t, language, make } from "./locale.js";
import { button, field, panel, row, select, status } from "./research-ui.js";
import { workList, workSearch } from "./discovery.js";
import { assess, feasibilityMarkdown } from "./feasibility.js";
import { planRequest, checkPlan } from "./feasibility-protocol.js";
import { post } from "./assistant.js";
import { writingView } from "./writing.js";
import { projectEditor } from "./project-editor.js";

const help = (s) => make("p", s, "help");

// Each proposal has its own checklist, phase progress and draft.
export function feasibilityView({
  body,
  demo,
  done,
  selected,
  question,
  download,
  jump,
  unmatched,
  saved,
  bindProject,
  navigate,
  kind,
  checklist,
}) {
  const drafts = done.design.ideas.map((idea, index) => {
    const gap = done.audit.gaps[idea.gap - 1];
    const sources = gap.ids.map((id) => {
      const { locator, text, paper } = selected.find((s) => s.id === id);
      return {
        id,
        paper,
        locator,
        text,
        quote: done.extract.findings.find((f) => f.id === id).quote,
      };
    });
    const prior = saved?.edits.drafts[index];
    return {
      input: {
        question,
        idea,
        gap,
        sources,
        unmatched: gap.ids.filter((id) => unmatched.includes(id)),
      },
      checks: structuredClone(prior?.checks || {}),
      values: prior?.values ? { ...prior.values } : null,
      phases: prior ? [...prior.phases] : Array(4).fill(false),
      experiment: prior?.experiment,
      applied: Object.fromEntries(
        (prior?.assisted || []).map((key) => [key, { edited: true }]),
      ),
    };
  });
  const picker = select(
    t("待核对的方案", "Proposal to review"),
    "plan-idea",
    drafts.map(({ input: { idea } }, i) => [
      String(i),
      "G" + idea.gap + " · " + idea.change,
    ]),
  );
  if (saved) picker.value = String(saved.edits.current);
  const project = projectEditor({
    saved,
    demo,
    question,
    selected,
    done,
    kind,
    checklist,
    drafts,
    picker,
    unmatched,
    download,
    bindProject,
    navigate,
  });
  const headline = make("h2", t("选题可行性", "Feasibility review"));
  const top = row(
    headline,
    picker,
    button(
      t("计划与写作 ↓", "Plan & write ↓"),
      write,
      "secondary",
      "write-open",
    ),
  );
  const content = make("div", undefined, "plan-content");
  const box = panel(top, project.element, content);
  box.id = "plan";
  box.hidden = true;
  body.append(box);
  let controller,
    writing,
    provider = "",
    send,
    disclosure;
  function configure(value) {
    provider = value;
    writing?.configure(value);
    if (!send) return;
    send.hidden = disclosure.hidden = !value;
    disclosure.textContent =
      t("点击模型复核会向 ", "One potentially billable call to ") +
      provider +
      t(
        " 发送研究问题、当前方案与缺口、对应引文及编号、四项状态和核对说明。可能收费，请勿填写敏感信息。",
        " sends your question, proposal, gap, linked quotes and IDs, checklist states and notes. Omit sensitive details.",
      );
  }
  function open() {
    box.hidden = false;
    if (!controller) render();
    picker.focus({ preventScroll: true });
    box.scrollIntoView({ block: "start" });
  }
  function attachWriting() {
    const draft = drafts[Number(picker.value)];
    writing = writingView({
      body,
      draft,
      project,
      demo,
      download,
      jump,
      signal: controller.signal,
      choices: Array.from(picker.options, (o) => [o.value, o.textContent]),
      current: picker.value,
      choose(value) {
        picker.value = value;
        render();
        project.switchDraft();
        writing.focus();
      },
      back: open,
    });
    writing.configure(provider);
  }
  function write() {
    box.hidden = false;
    if (!controller) render();
    if (!writing) attachWriting();
    writing.focus();
  }
  function destroy() {
    project.destroy();
    controller?.abort();
    box.remove();
  }
  function render() {
    const editing = !!writing;
    controller?.abort();
    writing = null;
    controller = new AbortController();
    const { signal } = controller;
    const draft = drafts[Number(picker.value)];
    const { input, checks } = draft;
    const { idea, gap } = input;
    const refs = row();
    for (const s of input.sources) {
      const b = button(
        s.id + " · " + s.locator,
        () => jump(s.id),
        "jump-review",
      );
      b.title = s.paper.title + " · " + s.quote;
      b.setAttribute(
        "aria-label",
        s.id + " · " + s.paper.title + " · " + s.locator,
      );
      refs.append(b);
    }
    const scope = make("div", undefined, "plan-scope");
    scope.append(
      make("h3", "G" + idea.gap + " · " + idea.change),
      make("p", gap.issue),
      help(t("反驳条件 · ", "What would weaken it · ") + idea.criterion),
      refs,
    );
    const summary = make("div", undefined, "plan-summary");
    summary.id = "plan-summary";
    summary.setAttribute("role", "status");
    const grid = make("div", undefined, "factor-grid");
    const controls = {};
    const initial = assess(input, checks);
    for (const { key, label, prompt } of initial.rows) {
      const choice = select(
        label,
        "plan-" + key,
        [
          ["unknown", t("待核对", "Needs review")],
          ["blocked", t("存在阻碍", "Blocked")],
          ["ready", t("已核对", "Checked")],
        ],
        checks[key]?.state || "unknown",
      );
      const note = field(
        label + t("核对说明", " – basis"),
        "basis-" + key,
        t("填写具体依据或限制", "Record supporting details or constraints"),
        400,
        "textarea",
      );
      note.rows = 2;
      note.value = checks[key]?.note || "";
      const action = help("");
      const card = make("article", undefined, "factor-card");
      card.append(
        row(make("h3", label), choice),
        make("p", prompt),
        note,
        action,
      );
      controls[key] = { card, choice, note, action };
      choice.onchange = note.oninput = () => {
        checks[key] = { state: choice.value, note: note.value };
        draft.review = null;
        stopReview();
        refresh();
        project.change();
      };
      grid.append(card);
    }
    const related = make("details");
    related.id = "plan-related";
    const query = field(
      t("相关工作检索词", "Prior work keywords"),
      "prior-query",
      t("请核对检索词", "Review keywords"),
      160,
    );
    query.value = draft.query ?? (demo ? "retrieval practice memory" : "");
    const candidates = make("div");
    const search = workSearch({
      prefix: "prior",
      signal,
      query,
      update: () => {
        draft.query = query.value;
      },
      display: (works) => {
        candidates.replaceChildren();
        if (!works?.length) return;
        candidates.append(
          help(
            t(
              "查看原文再写明具体差异。仅记录 DOI 不会通过核对。",
              "Read the paper and record the difference. A DOI alone is insufficient.",
            ),
          ),
          workList(works, query.value, {
            record: (doi) => {
              const { note } = controls.prior;
              if (!note.value.split(/\s+/).includes(doi)) {
                const value = [note.value.trim(), doi]
                  .filter(Boolean)
                  .join("\n");
                if (value.length > note.maxLength) {
                  search.feedback.textContent = t(
                    "核对说明空间不足，请先精简。",
                    "Shorten your notes before adding a DOI.",
                  );
                  return;
                }
                note.value = value;
                note.oninput();
              }
              note.focus();
            },
          }),
        );
      },
    });
    related.append(
      make(
        "summary",
        t("查找相关工作 · Crossref", "Find prior work · Crossref"),
      ),
      search.form,
      candidates,
    );
    const feedback = status();
    feedback.id = "plan-feedback";
    const aiResult = make("div");
    aiResult.id = "plan-review";
    let pending;
    function stopReview() {
      pending?.abort();
      pending = null;
      send.disabled = false;
      cancel.hidden = true;
      feedback.textContent = "";
    }
    signal.addEventListener("abort", stopReview, { once: true });
    async function review() {
      if (pending || signal.aborted || !provider) return;
      const op = (pending = new AbortController());
      draft.review = null;
      refresh();
      send.disabled = true;
      cancel.hidden = false;
      feedback.textContent = t(
        "模型正在复核当前方案…",
        "Reviewing this proposal…",
      );
      try {
        const result = assess(input, checks);
        const data = planRequest({
          ...input,
          language,
          sources: result.evidence,
          checks: Object.fromEntries(result.rows.map((r) => [r.key, r])),
        });
        const { result: reply } = await post("feasibility", data, op.signal);
        if (op !== pending || signal.aborted) return;
        draft.review = { ...checkPlan(data, reply), provider };
        feedback.textContent = t(
          "核对引文后再采纳建议。模型不会修改读者判断。",
          "Check the quotation and advice. Your checklist remains unchanged.",
        );
        refresh();
      } catch (error) {
        if (op !== pending || signal.aborted) return;
        feedback.textContent = [
          "reference",
          "invalid",
          "unmatched",
          "insufficient",
        ].includes(error.message)
          ? t(
              "证据不足或返回内容未通过核对，未采纳建议。",
              "Insufficient or unverifiable evidence. Advice discarded.",
            )
          : t(
              "模型复核未完成，未自动重试。",
              "Review failed. No automatic retry.",
            );
      } finally {
        if (op === pending) {
          pending = null;
          send.disabled = false;
          cancel.hidden = true;
        }
      }
    }
    send = button(
      t("模型复核 · 1 次请求", "AI review · 1 call"),
      review,
      "secondary",
      "plan-send",
    );
    disclosure = help("");
    configure(provider);
    const cancel = button(
      t("停止复核", "Stop review"),
      () => {
        stopReview();
        feedback.textContent = t("已停止。", "Stopped.");
      },
      "secondary",
      "plan-stop",
    );
    cancel.hidden = true;
    const save = button(
      t("导出可行性 Markdown ↓", "Export feasibility Markdown ↓"),
      () => {
        download(
          "feasibility-G" + idea.gap + ".md",
          feasibilityMarkdown(input, checks, demo, draft.review),
          "text/markdown;charset=utf-8",
        );
      },
      "primary",
      "plan-export",
    );
    function refresh() {
      writing?.refresh();
      const result = assess(input, checks);
      summary.dataset.state = result.state;
      summary.replaceChildren(
        make("b", result.label),
        make("span", result.summary),
      );
      for (const r of result.rows) {
        controls[r.key].card.dataset.state = r.state;
        controls[r.key].action.textContent = r.stateLabel + " · " + r.action;
      }
      aiResult.replaceChildren();
      const reply = draft.review;
      if (!reply) return;
      const label = result.rows.find((r) => r.key === reply.factor).label;
      const cited = input.sources.find((s) => s.id === reply.sourceId);
      aiResult.append(
        make("h3", t("模型意见 · 待核对 · ", "AI advice · Verify · ") + label),
        make("p", reply.concern),
        row(
          button(
            cited.id + " · " + cited.locator,
            () => jump(cited.id),
            "jump-review",
          ),
          help(cited.paper.title),
        ),
        make(
          "blockquote",
          reply.sourceId + " · " + reply.quote,
          "review-quote",
        ),
        make("p", t("建议行动 · ", "Action · ") + reply.next),
        make("p", t("暂停条件 · ", "Pause if · ") + reply.stop),
      );
    }
    content.replaceChildren(
      scope,
      summary,
      grid,
      related,
      help(initial.limitation),
      disclosure,
      row(save, send, cancel),
      feedback,
      aiResult,
    );
    refresh();
    if (editing) attachWriting();
  }
  picker.onchange = () => {
    render();
    project.switchDraft();
  };
  function saveChecks() {
    box.hidden = false;
    if (!controller) render();
    project.change();
  }
  return {
    open,
    write,
    configure,
    destroy,
    saveChecks,
    canReset: project.canReset,
  };
}
