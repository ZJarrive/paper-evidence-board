import { t, language, make } from "./locale.js";
import { button, field, panel, row, select, status } from "./research-ui.js";
import {
  captureEdits,
  checkpoint,
  projectFormat,
  projectSources,
} from "./project-data.js";
import {
  storeFor,
  evidenceWarning,
  storageMessage,
  backupProject,
} from "./projects.js";

export function projectEditor({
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
}) {
  const store = storeFor(demo);
  const events = new AbortController();
  const { signal } = events;
  let record = saved;
  let failed = false;
  const sourceInfo = saved?.sources ?? projectSources(selected);
  const name = field(
    t("项目名称", "Project name"),
    "project-name",
    t("输入项目名称", "Name this project"),
    160,
    "input",
  );
  name.value = saved?.name ?? question.slice(0, 160);
  const caption = make("label", t("项目名称", "Project name"));
  caption.htmlFor = name.id;
  const state = status();
  state.id = "project-save-state";
  const versions = select(
    t("已保存版本", "Saved versions"),
    "project-version",
    [],
  );
  const save = button(
    t("保存版本", "Save version"),
    () => commit("checkpoint"),
    "secondary",
    "project-checkpoint",
  );
  const restore = button(
    t("恢复", "Restore"),
    () => {
      if (
        confirm(
          t(
            "恢复所选版本的全部草稿与核对记录？当前进度会先存为一个版本，最多保留最近 5 个。",
            "Restore all drafts and checks from this version? Current progress will be saved first. Only the last five versions are kept.",
          ),
        )
      )
        commit("restore");
    },
    "secondary",
    "project-restore",
  );
  const copy = button(
    t("另存副本", "Save a copy"),
    () => commit("copy"),
    "secondary",
    "project-save-copy",
  );
  const retry = button(
    t("重试保存", "Retry save"),
    () => commit(),
    "text-action",
    "project-retry",
  );
  const backup = button(
    t("备份 JSON", "Back up JSON"),
    () => {
      try {
        backupProject(download, {
          ...current(),
          revision: record?.revision || 1,
          updated: Date.now(),
        });
      } catch {
        state.textContent = t(
          "项目备份失败。请先复制草稿，或导出 Markdown。",
          "Backup failed. Copy your draft or export Markdown.",
        );
      }
    },
    "text-action",
    "project-backup",
  );
  backup.title = t(
    "含摘录、核对说明、草稿和各版本。",
    "Includes excerpts, checklist notes, drafts and versions.",
  );
  const head = row(caption, name, state);
  head.classList.add("project-heading");
  const actions = row(save, versions, restore, backup, copy, retry);
  actions.classList.add("project-actions");
  const element = panel(head, actions);
  element.id = "project-tools";
  const warning = evidenceWarning(unmatched);
  if (warning) element.append(make("p", warning, "project-caution"));

  function versionOptions() {
    versions.replaceChildren();
    const entries = record?.history || [];
    if (!entries.length)
      versions.add(new Option(t("暂无版本", "No versions"), ""));
    for (const [i, v] of entries.entries())
      versions.add(
        new Option(
          i +
            1 +
            " · " +
            new Date(v.time).toLocaleString(t("zh-CN", "en-GB"), {
              month: "numeric",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hour12: false,
            }) +
            " · G" +
            (1 + v.edits.current),
          String(i),
        ),
      );
    versions.disabled = restore.disabled = !entries.length;
  }
  function indicate(key, text) {
    failed = key === "conflict" || key === "error";
    state.dataset.state = key;
    state.textContent = text;
    copy.hidden = key !== "conflict";
    retry.hidden = key !== "error";
  }
  function current() {
    return {
      format: projectFormat,
      id: record?.id ?? crypto.randomUUID(),
      language: record?.language ?? language,
      kind,
      question,
      demo,
      name: name.value,
      sources: sourceInfo,
      done,
      history: record?.history || [],
      edits: captureEdits(drafts, Number(picker.value), checklist),
    };
  }
  function commit(action = "edit") {
    if (signal.aborted) return;
    try {
      let next = current();
      if (action === "checkpoint" || action === "restore")
        next = checkpoint(
          next,
          action === "restore" ? Number(versions.value) : undefined,
        );
      if (action === "copy") {
        next.id = crypto.randomUUID();
        const suffix = t("（副本）", " (copy)");
        next.name =
          (name.value.trim() || question).slice(0, 160 - suffix.length) +
          suffix;
      }
      record = store.put(next, action === "copy" ? 0 : (record?.revision ?? 0));
      if (action === "copy") name.value = record.name;
      bindProject(record.id);
      if (action !== "edit") versionOptions();
      indicate(
        "saved",
        action === "checkpoint"
          ? t("版本已保存 · 最多 5 个", "Version saved · Last 5 kept")
          : t("已保存在此浏览器", "Saved in this browser"),
      );
      if (action === "restore") navigate("report", demo, record.id);
    } catch (e) {
      indicate(
        e.message === "conflict" ? "conflict" : "error",
        t("未保存。", "Unsaved. ") + storageMessage(e),
      );
    }
  }
  name.oninput = () => commit();
  versionOptions();
  if (record) indicate("saved", t("已保存在此浏览器", "Saved in this browser"));
  else
    indicate(
      "idle",
      t("首次编辑自动保存到此浏览器", "First edit saves in this browser"),
    );
  function warn(event) {
    if (!failed) return;
    event.preventDefault();
    event.returnValue = true;
  }
  window.addEventListener("beforeunload", warn, { signal });
  function canReset() {
    return (
      !failed ||
      confirm(
        t(
          "有修改未保存。放弃本次修改并继续？",
          "Some changes are unsaved. Discard them and continue?",
        ),
      )
    );
  }
  // Also protect navigation that does not unload the single-page app.
  document.addEventListener(
    "click",
    (e) => {
      if (
        !failed ||
        !e.target.closest(
          ".nav,[data-mode],#lang,#switch-library,#report-local,#report-send,#report-validate,#project-fresh",
        )
      )
        return;
      if (!canReset()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    { capture: true, signal },
  );
  return {
    element,
    openLab() {
      commit();
      if (!failed && record) navigate("lab", demo, record.id);
    },
    canReset,
    change: () => commit(),
    switchDraft: () => {
      if (record && !failed) commit();
    },
    destroy: () => events.abort(),
  };
}
