import { el, t, make } from "./locale.js";
import {
  comparisonRows,
  comparisonMarkdown,
  dimensions,
} from "./research-data.js";
import { examples } from "./examples.js";
import {
  button,
  select,
  paperChoices,
  row,
  blank,
  note,
} from "./research-ui.js";
import { knowledge } from "./knowledge.js";
import { citations } from "./citations.js";
import { review } from "./review.js";
import { topics } from "./topics.js";
import { report } from "./report.js";
import { discover } from "./discovery.js";
import { projects, storeFor, storageMessage } from "./projects.js";
import { experiments } from "./experiment-ui.js";

const views = {
  lab: [
    "EXPERIMENTAL DATA",
    ["实验数据分析", "Experimental data"],
    [
      "检查数据，比较测量结果，把可复算的统计摘要写入研究方案。",
      "Inspect your data, compare measurements and add results to a proposal.",
    ],
  ],
  projects: [
    "RESEARCH PROJECTS",
    ["科研项目", "Research projects"],
    [
      "继续编辑研究计划，跟踪各方案进度，或从备份恢复项目。",
      "Resume a plan, track progress across proposals or restore a backup.",
    ],
  ],
  discover: [
    "LITERATURE DISCOVERY",
    ["文献发现", "Discover papers"],
    [
      "从一篇文献出发，查找相关工作。核对题录后加入待读清单。",
      "Find related work from a starting paper and save selected records to read.",
    ],
  ],
  report: [
    "READING REPORT",
    ["论文阅读报告", "Reading report"],
    [
      "从原文提取贡献线索，核查证据缺口，设计下一步研究。",
      "Inspect the evidence, identify gaps and design a follow-up study.",
    ],
  ],
  review: [
    "LITERATURE REVIEW",
    ["文献综述", "Literature review"],
    [
      "选择 2–5 篇文献，生成带逐段出处的综述草稿。",
      "Select 2–5 papers for a draft with traceable passages.",
    ],
  ],
  topics: [
    "TOPIC NETWORK",
    ["主题图谱", "Topic network"],
    [
      "沿着标签查找共同主题。连线表示同一篇文献上的标签，引用关系单独显示。",
      "Explore shared tags. Links reflect the tags on each paper. Citations have a separate view.",
    ],
  ],
  search: [
    "EVIDENCE SEARCH",
    ["论文知识库", "Search & ask"],
    [
      "检索原文和已索引的 PDF，选择证据后再提问。",
      "Search excerpts and indexed PDFs, then choose evidence for your question.",
    ],
  ],
  compare: [
    "PAPER COMPARISON",
    ["跨论文对比", "Compare papers"],
    [
      "选择 2–4 篇文献，逐项对照研究设计、发现和原文。",
      "Compare study design, findings and evidence across 2–4 papers.",
    ],
  ],
  map: [
    "CITATION MAP",
    ["引用图谱", "Citation map"],
    [
      "箭头从引用方指向被引文献。点击相邻论文切换中心。",
      "Arrows point to the paper being cited. Select a neighbor to re-center.",
    ],
  ],
};

export function initResearch(api) {
  for (const [key, zh, en] of dimensions) {
    const label = make("label");
    const title = make("span", zh);
    title.dataset.en = en;
    const area = make("textarea");
    area.name = key;
    area.rows = 2;
    label.append(title, area);
    el("study-details").append(label);
  }
  const params = new URLSearchParams(location.search);
  let demo = params.get("demo") === "1";
  let projectId = location.hash.match(/^#project=([a-f0-9-]{36})$/)?.[1];
  let mode =
    params.get("view") === "lab"
      ? "lab"
      : projectId
        ? "report"
        : demo
          ? Object.hasOwn(views, params.get("view"))
            ? params.get("view")
            : "search"
          : params.get("view") === "projects"
            ? "projects"
            : null;
  const body = el("research-body");
  const choices = document.querySelectorAll("[data-mode]");
  let controller;
  const states = [{}, {}];
  let session = {};
  function bindProject(id) {
    if (projectId === id) return;
    projectId = id;
    const url = new URL(location.href);
    url.hash = id ? "project=" + id : "";
    history.replaceState(null, "", url);
  }
  function navigate(view, sample = demo, id) {
    session = {};
    mode = view;
    demo = sample;
    bindProject(id);
    const url = new URL(location.href);
    url.searchParams.delete("plan");
    url.searchParams.delete("write");
    if (sample) {
      url.searchParams.set("demo", "1");
      url.searchParams.set("view", view);
    } else {
      url.searchParams.delete("demo");
      if (view === "projects" || view === "lab")
        url.searchParams.set("view", view);
      else url.searchParams.delete("view");
    }
    if (url.href !== location.href) history.replaceState(null, "", url);
    refresh();
    window.scrollTo(0, 0);
  }
  function refresh() {
    controller?.abort();
    let saved, projectIssue;
    if (projectId && mode === "report") {
      try {
        saved = storeFor(demo).get(projectId);
        if (!saved) throw Error("missing");
      } catch (e) {
        projectIssue =
          e.message === "missing"
            ? t(
                "此浏览器中未找到该项目。请导入项目备份。",
                "Project not found in this browser. Import its backup.",
              )
            : storageMessage(e);
        mode = "projects";
        bindProject();
      }
    }
    body.replaceChildren();
    el("research-notice").textContent = "";
    el("library").hidden = !!mode;
    el("research").hidden = !mode;
    el("demo-caption").hidden = !demo;
    el("local-caption").hidden =
      el("backup").hidden =
      el("import").parentElement.hidden =
        demo;
    for (const b of choices) {
      const active = (mode === "topics" ? "map" : mode) === b.dataset.mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    }
    if (!mode) return;
    for (const b of document.querySelectorAll(".nav")) {
      b.classList.remove("active");
      b.setAttribute("aria-pressed", "false");
    }
    controller = new AbortController();
    const papers = demo ? examples() : api.papers();
    const [kicker, title, caption] = views[mode];
    el("research-kicker").textContent = kicker;
    if (demo) el("research-kicker").append(note("sample-badge"));
    el("research-title").textContent = t(...title);
    el("research-caption").textContent = t(...caption);
    el("switch-library").textContent = demo
      ? t("切换到我的文献", "Use my papers")
      : t("试用三篇样例", "Try sample papers");
    if (
      !papers.length &&
      !saved &&
      !["discover", "projects", "lab"].includes(mode)
    ) {
      body.append(
        blank(
          t("先添加一篇文献", "Add a paper to begin"),
          t(
            "可从文献库阅读 PDF、导入题录，或先试用虚构样例。",
            "Read a PDF or import references in the library, or try the fictional sample.",
          ),
          button(
            t("前往文献库", "Go to library"),
            () => el("nav-all").click(),
            "primary",
          ),
        ),
      );
      return;
    }
    const context = {
      ...api,
      body,
      papers,
      demo,
      state: states[Number(demo)],
      signal: controller.signal,
      refresh,
      navigate,
      bindProject,
      saved,
      projectIssue,
      projectId,
      session,
    };
    if (mode === "map" || mode === "topics") {
      const group = row();
      group.classList.add("graph-views");
      for (const [key, label] of [
        ["map", t("引用关系", "Citations")],
        ["topics", t("主题关联", "Topics")],
      ]) {
        const option = button(
          label,
          () => navigate(key),
          key === mode ? "primary" : "secondary",
          "show-" + key,
        );
        option.setAttribute("aria-pressed", String(key === mode));
        group.append(option);
      }
      body.append(group);
    }
    ({
      lab: experiments,
      discover,
      projects,
      search: knowledge,
      map: citations,
      compare,
      review,
      topics,
      report,
    })[mode](context);
  }
  for (const b of choices)
    b.addEventListener("click", () => {
      if (
        ["report", "discover", "lab"].includes(mode) &&
        b.dataset.mode === mode
      )
        return;
      navigate(b.dataset.mode);
    });
  el("switch-library").addEventListener("click", () => navigate(mode, !demo));
  el("research-demo").addEventListener("click", () => navigate("search", true));
  return { refresh, close: () => navigate(null, false) };
}

function compare({ state, papers, body, demo, edit, refresh, download }) {
  state.selection ??= papers.slice(0, demo ? 3 : 2).map((p) => p.id);
  const active = state.selection
    .map((id) => papers.find((p) => p.id === id))
    .filter(Boolean);
  state.selection = active.map((p) => p.id);
  const others = papers.filter((p) => !state.selection.includes(p.id));
  const picker = select(t("添加对比文献", "Choose a paper"), "compare-add", [
    [
      "",
      active.length === 4
        ? t("已选满 4 篇", "4 papers selected")
        : others.length
          ? t("＋ 添加文献", "＋ Add a paper")
          : t("已选全部文献", "All papers selected"),
    ],
    ...paperChoices(others),
  ]);
  picker.disabled = !others.length || active.length === 4;
  picker.onchange = () => {
    if (picker.value) {
      state.selection.push(picker.value);
      refresh();
    }
  };
  const save = button(
    t("导出对比表", "Export table") + " ↓",
    () => {
      download(
        "paper-comparison.md",
        (demo ? t("> 虚构教学样例\n\n", "> Fictional sample\n\n") : "") +
          comparisonMarkdown(active) +
          "\n",
        "text/markdown",
      );
    },
    "primary",
    "compare-export",
  );
  save.disabled = active.length < 2;
  const toolbar = row(make("b", active.length + " / 4"), picker, save);
  toolbar.classList.add("compare-toolbar");
  body.append(toolbar);
  if (papers.length < 2)
    body.append(
      make(
        "p",
        t(
          "请先在文献库中添加第二篇文献。",
          "Add a second paper to your library to compare.",
        ),
        "help",
      ),
    );
  if (!active.length) return;
  const container = make("div", undefined, "comparison");
  container.tabIndex = 0;
  container.setAttribute("role", "region");
  container.setAttribute(
    "aria-label",
    t("论文对比表，可左右滚动", "Paper comparison. Scroll horizontally."),
  );
  const table = make("table");
  const head = table.createTHead().insertRow();
  head.append(make("th", t("对比项", "Field")));
  for (const p of active) {
    const th = make("th");
    th.scope = "col";
    const remove = button(
      t("移除", "Remove"),
      () => {
        state.selection = state.selection.filter((id) => id !== p.id);
        refresh();
      },
      "text-action",
    );
    remove.setAttribute("aria-label", t("移除 ", "Remove ") + p.title);
    const actions = row();
    if (!demo)
      actions.append(
        button(
          t("编辑要点", "Edit fields"),
          () => {
            edit(p);
            el("study-details").open = true;
            el("form").elements.objective.focus();
          },
          "text-action",
        ),
      );
    actions.append(remove);
    th.append(make("b", p.title), actions);
    head.append(th);
  }
  const rows = table.createTBody();
  for (const [label, ...values] of comparisonRows(active)) {
    const tr = rows.insertRow();
    const th = make("th", label);
    th.scope = "row";
    tr.append(th);
    for (const value of values)
      tr.append(
        make(
          "td",
          value || t("未记录", "Not recorded"),
          value ? "" : "missing",
        ),
      );
  }
  container.append(table);
  body.append(container);
}
