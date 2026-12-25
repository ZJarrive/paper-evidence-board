import { t, make } from "./locale.js";
import { button, field, panel, row, status } from "./research-ui.js";
import { projectStore } from "./project-store.js";
import { readProject, importProject, changedSources } from "./project-data.js";

export const storeFor = (demo) => projectStore(demo, readProject);
export const projectTitle = (record) => record.name.trim() || record.question;
export function dateLabel(time) {
  return new Date(time).toLocaleString(t("zh-CN", "en-GB"), {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}
export function backupProject(download, record) {
  const clean = readProject(record);
  download(
    "research-project-" + clean.id.slice(0, 8) + ".json",
    JSON.stringify(clean, null, 2),
    "application/json;charset=utf-8",
  );
}

export function storageMessage(error) {
  switch (error.message) {
    case "scope":
      return t(
        "样例和个人项目分开保存，请先切换文献库。",
        "Switch libraries before importing this project. Sample and personal projects are separate.",
      );
    case "quota":
      return t(
        "浏览器存储空间不足。请先导出项目备份。",
        "Browser storage is full. Export a project backup first.",
      );
    case "storage":
      return t(
        "无法访问浏览器存储。请检查站点权限。",
        "Browser storage is unavailable. Check site permissions.",
      );
    case "conflict":
      return t(
        "其他页面已更新或删除此项目。",
        "Another tab updated or deleted this project.",
      );
    case "large":
      return t("项目备份超过 4 MB。", "Project backup exceeds 4 MB.");
    default:
      return t(
        "项目格式或原文核对未通过。",
        "Invalid project data or mismatched evidence.",
      );
  }
}
export function evidenceWarning(ids) {
  return ids.length
    ? ids.join("、") +
        t(
          " 与当前文献库未匹配。保留保存时的原文，请重新核对。",
          " could not be matched in your library. Check the saved excerpts again.",
        )
    : "";
}

export function projects({
  body,
  demo,
  papers,
  download,
  navigate,
  signal,
  projectIssue,
}) {
  const store = storeFor(demo);
  const newProject = () => navigate("report");
  const search = field(
    t("搜索项目", "Search projects"),
    "project-search",
    t("按项目名、研究问题或论文题名查找", "Search names, questions or papers"),
    300,
    "input",
  );
  search.type = "search";
  const picker = make("input");
  picker.type = "file";
  picker.id = "project-import";
  picker.accept = ".json,application/json";
  picker.hidden = true;
  const restore = button(
    t("导入项目 JSON", "Import project JSON"),
    () => picker.click(),
    "secondary",
  );
  const count = make("b", "", "project-count");
  const feedback = status();
  feedback.id = "project-feedback";
  const hint = make(
    "p",
    t(
      "项目仅保存在当前浏览器。项目 JSON 包含所选摘录、核对说明、草稿和版本，请妥善保管。文献库备份单独导出。",
      "Projects live in this browser. Keep project JSON private. It includes selected passages, check notes, drafts and versions. Library backups are separate.",
    ),
    "help",
  );
  const list = make("div", undefined, "project-list");
  const actions = row(
    search,
    restore,
    button(t("新建项目", "New project"), newProject, "primary", "project-new"),
  );
  const summary = row(count, hint);
  body.append(panel(actions, summary, picker, feedback), list);
  let records = [];
  function message(text, error = false) {
    feedback.textContent = text;
    feedback.classList.toggle("project-alert", error);
  }
  function refresh() {
    try {
      const data = store.list();
      records = data.records;
      draw();
      if (data.damaged)
        message(
          t(
            "有项目无法读取，已保留原始记录。",
            "Unreadable projects were skipped and left intact.",
          ),
          true,
        );
    } catch (e) {
      message(storageMessage(e), true);
    }
  }
  function draw() {
    const term = search.value.trim().toLowerCase();
    const shown = records.filter((p) =>
      [p.name, p.question, ...p.sources.map((s) => s.paper.title)].some((s) =>
        s.toLowerCase().includes(term),
      ),
    );
    list.replaceChildren();
    count.textContent = shown.length + t(" 个项目", " projects");
    if (!shown.length) {
      list.append(
        panel(
          make(
            "h2",
            term
              ? t("没有匹配的项目", "No matches")
              : t("从一份阅读报告开始", "Start with a reading report"),
          ),
          make(
            "p",
            term
              ? t("试试更短的关键词。", "Try a shorter search.")
              : t(
                  "打开报告，选择「计划与写作」。第一次编辑会自动保存项目，也可以导入已有项目。",
                  "Choose Plan & write in a report. Your first edit saves the project. You can also import a saved project.",
                ),
            "help",
          ),
        ),
      );
      return;
    }
    for (const rec of shown) {
      const { edits, sources } = rec;
      const finished = edits.drafts.reduce(
        (n, d) => n + d.phases.filter(Boolean).length,
        0,
      );
      const total = edits.drafts.length * 4;
      const header = row(
        make("h2", projectTitle(rec)),
        make(
          "span",
          rec.language === "zh" ? "中文" : "English",
          "source-count",
        ),
      );
      const card = panel(header);
      card.classList.add("project-card");
      if (rec.question !== projectTitle(rec))
        card.append(make("p", rec.question, "help"));
      const meter = make("progress");
      meter.max = total;
      meter.value = finished;
      meter.setAttribute("aria-label", t("已完成阶段", "Completed phases"));
      const info = row(
        make("b", t("已完成阶段 ", "Phases ") + finished + " / " + total),
        meter,
      );
      const scope = make(
        "p",
        [
          sources.length + t(" 篇文献", " papers"),
          edits.drafts.length + t(" 个方案", " proposals"),
          rec.history.length + t(" 个版本", " versions"),
          dateLabel(rec.updated),
        ].join(" · "),
        "help",
      );
      card.append(info, scope);
      const warning = evidenceWarning(
        rec.demo ? [] : changedSources(rec.sources, papers),
      );
      if (warning) card.append(make("p", warning, "project-caution"));
      const open = button(
        t("继续写作", "Resume"),
        () => navigate("report", demo, rec.id),
        "primary project-open",
      );
      const backup = button(
        t("备份 JSON", "Back up JSON"),
        () => {
          try {
            const current = store.get(rec.id);
            if (!current || current.revision !== rec.revision)
              throw Error("conflict");
            backupProject(download, current);
          } catch (e) {
            refresh();
            message(storageMessage(e), true);
          }
        },
        "secondary project-export",
      );
      const remove = button(
        t("删除", "Delete"),
        () => {
          if (
            !confirm(
              t(
                "删除此项目、全部方案草稿和版本？文献库不受影响。",
                "Delete this project, all drafts and versions? Your library stays intact.",
              ) +
                "\n" +
                projectTitle(rec),
            )
          )
            return;
          try {
            store.remove(rec.id, rec.revision);
            message(t("已删除项目。", "Project deleted."));
          } catch (e) {
            message(storageMessage(e), true);
          }
          refresh();
        },
        "text-action project-delete",
      );
      card.append(row(open, backup, remove));
      list.append(card);
    }
  }
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    try {
      if (file.size > 4 * 1024 * 1024) throw Error("large");
      const text = await file.text();
      if (signal.aborted) return;
      const copy = importProject(text, demo);
      const suffix = t("（导入副本）", " (imported copy)");
      copy.name = projectTitle(copy).slice(0, 160 - suffix.length) + suffix;
      store.put(copy, 0);
      search.value = "";
      message(
        t(
          "已导入独立副本，请核对来源及原有进度。",
          "Imported as a separate copy. Check its sources and recorded progress.",
        ),
      );
      refresh();
    } catch (e) {
      message(storageMessage(e), true);
    } finally {
      picker.value = "";
    }
  };
  search.oninput = draw;
  window.addEventListener("storage", refresh, { signal });
  refresh();
  if (projectIssue) message(projectIssue, true);
}
