import { t, language, el, make, initLocale } from "./locale.js";
import { initAssistant } from "./assistant.js";
import { initReader } from "./reader.js";
import { initZotero } from "./zotero.js";
import {
  dimensions,
  passages,
  normalizeReferences,
  pruneReferences,
  changedDoi,
} from "./research-data.js";
import { indexedIds, removeDocument } from "./index-store.js";
import { initResearch } from "./research.js";
import {
  getDoi,
  referenceURL,
  crossrefFields,
  duplicateIndex,
  findDuplicate,
  previewBibtex,
} from "./references.js";
const KEY = "paper-evidence-board-v1";

const states = ["待阅读", "阅读中", "已读完"];
let papers = [];
let filter = "all";
let editing = null;
let extra = [];
function stateLabel(state) {
  return t(state, ["To read", "Reading", "Finished"][states.indexOf(state)]);
}
const text = (value) => String(value ?? "");
const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) + Math.random().toString(36).slice(2);
function normalize(record) {
  if (
    !record ||
    typeof record !== "object" ||
    typeof record.title !== "string" ||
    !record.title.trim()
  )
    throw new Error(t("每张文献卡必须有标题。", "Each paper needs a title."));
  const year = text(record.year).trim();
  const id = text(record.id) || uid();
  return {
    id,
    references: normalizeReferences(record.references, id),
    ...Object.fromEntries(dimensions.map(([key]) => [key, text(record[key])])),
    title: text(record.title).trim(),
    authors: text(record.authors),
    year,
    link: text(record.link),
    status: states.includes(record.status) ? record.status : states[0],
    tags: text(record.tags),
    quote: text(record.quote),
    location: text(record.location),
    notes: text(record.notes),
    excerpts: Array.isArray(record.excerpts)
      ? record.excerpts
          .filter(
            (item) => typeof item?.quote === "string" && item.quote.trim(),
          )
          .map(({ quote, location }) => ({ quote, location: text(location) }))
      : [],
    zoteroId: text(record.zoteroId),
    csl: record.csl && typeof record.csl === "object" ? record.csl : undefined,
    updated: Number(record.updated) || Date.now(),
  };
}
function notify(message) {
  el(el("library").hidden ? "research-notice" : "status").textContent = message;
}
let lastRead;
function commit(next, message) {
  // A restored card can have the same public ID as a deleted card. Never let
  // it reclaim a previous local index, even if navigation interrupted cleanup.
  const prior = new Map(papers.map((p) => [p.id, p]));
  next = pruneReferences(next, Date.now()).map((p) => {
    const current = prior.get(p.id);
    if (current === p) return p;
    const indexKey =
      current && getDoi(current.link) === getDoi(p.link)
        ? current.indexKey
        : uid();
    return { ...p, indexKey };
  });
  try {
    if (localStorage.getItem(KEY) !== lastRead) {
      throw new Error(
        t(
          "文献库已在其他页面更新，请刷新后再试。",
          "Another tab updated your library. Copy your draft before reloading.",
        ),
      );
    }
    const serialized = JSON.stringify(next);
    localStorage.setItem(KEY, serialized);
    lastRead = serialized;
  } catch (error) {
    const warning =
      error.name === "Error"
        ? error.message
        : t(
            "保存失败，请检查浏览器存储空间。",
            "Could not save. Check available browser storage.",
          );
    if (el("editor").open) el("form-error").textContent = warning;
    else if (el("zotero").open) el("z-status").textContent = warning;
    else if (el("bib-dialog").open) el("bib-status").textContent = warning;
    else notify(warning);
    return false;
  }
  const activeKeys = new Set(next.map((p) => p.indexKey));
  for (const p of papers) {
    if (!activeKeys.has(p.indexKey))
      removeDocument(p.indexKey).catch(() =>
        notify(
          t(
            "索引清理失败，请在检索问答中检查。",
            "Index cleanup failed. Review local PDF indexes.",
          ),
        ),
      );
  }
  papers = next;
  filter = "all";
  el("search").value = "";
  render();
  notify(message);
  return true;
}

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    const stored = JSON.parse(raw ?? "[]");
    if (!Array.isArray(stored)) throw new Error();
    papers = pruneReferences(
      stored.map((row) => {
        const p = normalize(row);
        // Older local libraries have no index key until the next card write.
        p.indexKey = text(row.indexKey) || "legacy:" + p.id;
        return p;
      }),
    );
    lastRead = raw;
    if (raw !== null)
      cleanDetachedIndexes().catch(() => {
        /* IndexedDB is optional. */
      });
  } catch {
    notify(
      t(
        "本地文献库读取失败。请先检查浏览器存储，原数据已保留。",
        "Could not read the local library. Check browser storage. Original data kept.",
      ),
    );
  }
}
async function cleanDetachedIndexes() {
  const keys = await indexedIds();
  if (localStorage.getItem(KEY) !== lastRead) return;
  const active = new Set(papers.map((p) => p.indexKey));
  await Promise.all(keys.filter((key) => !active.has(key)).map(removeDocument));
}
function action(label, callback, cls = "") {
  const b = make("button", label, cls);
  b.type = "button";
  b.addEventListener("click", callback);
  return b;
}
function card(paper) {
  const article = make("article", undefined, "card");
  const badge = make("span", stateLabel(paper.status), "badge");
  badge.dataset.state = paper.status;
  article.append(
    badge,
    make("h3", paper.title),
    make(
      "p",
      [paper.authors, paper.year].filter(Boolean).join(" · ") ||
        t("作者和年份待补充", "Author and year pending"),
      "meta",
    ),
  );
  if (paper.tags.trim()) {
    const tags = make("div", undefined, "tags");
    paper.tags
      .split(/[,，、]/)
      .map((x) => x.trim())
      .filter(Boolean)
      .forEach((tag) => tags.append(make("span", tag, "tag")));
    article.append(tags);
  }
  for (const passage of passages(paper)) {
    const quote = make("blockquote", passage.quote);
    if (passage.location)
      quote.append(
        make("p", t("位置　", "Source · ") + passage.location, "meta"),
      );
    article.append(quote);
  }
  const fields = dimensions.filter(([key]) => paper[key].trim());
  if (fields.length) {
    const study = make("details", undefined, "study-fields");
    study.append(
      make("summary", t("研究要点", "Research fields") + " · " + fields.length),
    );
    for (const [key, zh, en] of fields)
      study.append(make("b", t(zh, en)), make("p", paper[key]));
    article.append(study);
  }
  if (paper.notes) article.append(make("p", paper.notes, "note"));
  const url = referenceURL(paper.link);
  if (url) {
    const a = make("a", t("打开原文 ↗", "Open source ↗"));
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    article.append(a);
  }
  const buttons = make("div", undefined, "card-actions");
  buttons.append(
    action(t("编辑", "Edit"), () => openEditor(paper)),
    ...(passages(paper).length
      ? [
          action(t("AI 阅读", "Ask AI"), () => {
            openEditor(paper);
            el("ai-open").click();
          }),
        ]
      : []),
    action(
      t("删除", "Delete"),
      () => {
        if (
          confirm(
            t(
              "删除这张文献卡及相关引用和 PDF 索引？已保存的科研项目仍保留所选摘录。",
              "Delete this paper, its citation links and PDF index? Saved projects keep their selected excerpts.",
            ),
          )
        ) {
          commit(
            papers.filter((item) => item.id !== paper.id),
            t("已删除文献卡。", "Paper deleted."),
          );
        }
      },
      "danger",
    ),
  );
  article.append(buttons);
  return article;
}
function render() {
  const counts = states.map((s) => papers.filter((p) => p.status === s).length);
  el("total").textContent = el("nav-all").textContent = papers.length;
  el("nav-wait").textContent = counts[0];
  el("reading").textContent = el("nav-reading").textContent = counts[1];
  el("done").textContent = el("nav-done").textContent = counts[2];
  el("evidence").textContent = papers.filter((p) => passages(p).length).length;
  const query = el("search").value.trim().toLowerCase();
  const visible = papers.filter(
    (p) =>
      (filter === "all" || p.status === filter) &&
      [
        p.title,
        p.authors,
        p.year,
        p.link,
        p.tags,
        p.quote,
        p.location,
        p.notes,
        ...dimensions.map(([key]) => p[key]),
        ...p.excerpts.flatMap((e) => [e.quote, e.location]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
  const order = el("sort").value;
  visible.sort((a, b) =>
    order === "year"
      ? Number(b.year) - Number(a.year) || b.updated - a.updated
      : order === "title"
        ? a.title.localeCompare(b.title, language)
        : b.updated - a.updated,
  );
  document.querySelectorAll(".nav").forEach((b) => {
    b.classList.toggle("active", b.dataset.filter === filter);
    b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
  });
  el("view-title").textContent =
    filter === "all" ? t("全部文献", "All papers") : stateLabel(filter);
  el("count").textContent =
    visible.length + t(" 条记录", visible.length === 1 ? " paper" : " papers");
  el("cards").replaceChildren(...visible.map(card));
  el("empty").hidden = visible.length > 0;
  el("empty-title").textContent = papers.length
    ? t("未找到匹配文献", "No matches")
    : t("还没有文献卡", "Your library is empty");
  el("empty-text").textContent = papers.length
    ? t("调整搜索词或切换阅读状态。", "Try another search or reading status.")
    : t(
        "选择一篇自己的论文，或用两页示例试试摘录和 AI 阅读。",
        "Start with your own PDF or try the two-page sample.",
      );
  el("try-pdf").hidden = el("demo").hidden = papers.length > 0;
  el("markdown").disabled = papers.length === 0;
  research.refresh();
}
function openEditor(paper = null) {
  editing = paper?.id || null;
  extra = paper ? [...paper.excerpts] : [];
  renderExtra();
  const form = el("form");
  form.reset();
  el("study-details").open = false;
  el("duplicate").hidden = true;
  el("lookup-status").textContent = t(
    "点击补全时将 DOI 发给 Crossref，填入空白字段。",
    "Look up sends only the DOI to Crossref and fills empty fields.",
  );
  if (paper)
    for (const field of [
      "title",
      "authors",
      "year",
      "link",
      "status",
      "tags",
      "quote",
      "location",
      "notes",
      ...dimensions.map(([key]) => key),
    ])
      form.elements.namedItem(field).value = paper[field];
  el("form-title").textContent = paper
    ? t("编辑文献卡", "Edit paper")
    : t("新建文献卡", "New paper");
  el("form-error").textContent = "";
  el("editor").showModal();
  el("editor").scrollTop = 0;
  if (paper) form.elements.title.focus();
  else form.elements.link.focus();
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function cleanLine(value) {
  return value.replace(/\r?\n/g, " ");
}
document.querySelectorAll(".nav").forEach((b) =>
  b.addEventListener("click", () => {
    filter = b.dataset.filter;
    research.close();
    render();
  }),
);
el("add").addEventListener("click", () => openEditor());
el("close").addEventListener("click", () => el("editor").close());
el("cancel").addEventListener("click", () => el("editor").close());
el("search").addEventListener("input", render);
el("sort").addEventListener("change", render);

function resetDuplicateWarning() {
  el("form-error").textContent = "";
  el("duplicate").hidden = true;
  el("allow-duplicate").checked = false;
}
const form = el("form");
for (const name of ["title", "year", "link"]) {
  form.elements
    .namedItem(name)
    .addEventListener("input", resetDuplicateWarning);
}

let pendingLookup;
function cancelLookup() {
  pendingLookup?.abort();
  pendingLookup = null;
  el("lookup").disabled = false;
}
el("editor").addEventListener("close", cancelLookup);
el("link").addEventListener("input", () => {
  cancelLookup();
  el("lookup-status").textContent = t(
    "点击补全时将 DOI 发给 Crossref，填入空白字段。",
    "Look up sends only the DOI to Crossref and fills empty fields.",
  );
});
el("lookup").addEventListener("click", async () => {
  const doi = getDoi(el("link").value);
  const status = el("lookup-status");
  if (!doi) {
    status.textContent = t(
      "请输入 DOI 或 doi.org 链接。",
      "Enter a DOI or a doi.org URL.",
    );
    return;
  }
  const request = new AbortController();
  pendingLookup = request;
  el("lookup").disabled = true;
  status.textContent = t("正在从 Crossref 查询…", "Checking Crossref…");
  const timeout = setTimeout(() => request.abort(), 12000);
  try {
    const response = await fetch(
      "https://api.crossref.org/works/" + encodeURIComponent(doi),
      { signal: request.signal, referrerPolicy: "no-referrer" },
    );
    if (!response.ok) throw new Error();
    const json = await response.json();
    if (request !== pendingLookup || !el("editor").open) return;
    if (getDoi(json.message.DOI) !== doi) throw new Error();
    const values = crossrefFields(json.message);
    let filled = 0;
    for (const [field, value] of Object.entries(values)) {
      const input = form.elements.namedItem(field);
      if (value && !input.value.trim()) {
        input.value = value;
        filled++;
      }
    }
    resetDuplicateWarning();
    status.textContent = filled
      ? t(
          "已补全 " + filled + " 个字段，请核对后保存。",
          "Filled " + filled + " field(s). Check before saving.",
        )
      : t("未发现可补全的空白字段。", "No empty fields to fill.");
  } catch {
    if (pendingLookup === request)
      status.textContent = t(
        "未能从 Crossref 获取信息，请检查 DOI 或手动录入。",
        "Crossref unavailable. Check the DOI or enter details manually.",
      );
  } finally {
    clearTimeout(timeout);
    if (pendingLookup === request) cancelLookup();
  }
});
el("form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (!data.title.trim()) {
    el("form-error").textContent = t(
      "请输入论文标题。",
      "Enter a paper title.",
    );
    return;
  }
  if (data.link.trim() && !referenceURL(data.link)) {
    el("form-error").textContent = t(
      "请输入有效的 DOI 或 http(s) 网页链接。",
      "Enter a valid DOI or HTTP(S) URL.",
    );
    return;
  }
  const paper = normalize({
    ...(editing ? papers.find((item) => item.id === editing) : {}),
    ...data,
    excerpts: extra,
    id: editing || uid(),
    updated: Date.now(),
  });
  const duplicate = findDuplicate(
    paper,
    papers.filter((item) => item.id !== editing),
  );
  if (duplicate && !el("allow-duplicate").checked) {
    el("form-error").textContent = t(
      "与已有文献《" + duplicate.title + "》可能重复。",
      "Possible duplicate of “" + duplicate.title + "”.",
    );
    el("duplicate").hidden = false;
    el("allow-duplicate").focus();
    return;
  }
  const next = editing
    ? papers.map((item) => (item.id === editing ? paper : item))
    : [...papers, paper];
  if (commit(next, t("文献卡已保存。", "Paper saved."))) el("editor").close();
});

el("demo").addEventListener("click", () => {
  const demo = normalize({
    title: t(
      "示例：从研究问题到可检验假设",
      "Example · From a research question to a hypothesis",
    ),
    authors: t("示例作者", "Example author"),
    year: "2025",
    status: "阅读中",
    tags: t("研究方法,待核对", "Methods,Needs review"),
    quote: t(
      "这里可以记录论文中支持判断的原文。",
      "Capture the passage that supports your claim here.",
    ),
    location: t("示例页码 4", "Example page 4"),
    notes: t(
      "示例卡片，仅演示文献整理流程。",
      "Sample card for trying out the library.",
    ),
  });
  commit([...papers, demo], t("已添加示例卡片。", "Sample added."));
});

el("backup").addEventListener("click", () =>
  download(
    "paper-evidence-board.json",
    JSON.stringify(
      { version: 1, papers: papers.map(({ indexKey, ...card }) => card) },
      null,
      2,
    ),
    "application/json",
  ),
);
el("import").addEventListener("change", async (event) => {
  try {
    const file = event.target.files[0];
    if (!file) return;
    const data = JSON.parse(await file.text());
    if (data.version !== 1 || !Array.isArray(data.papers))
      throw new Error(t("不支持的备份格式。", "Unsupported backup format."));
    const incoming = data.papers.map(normalize);
    const merged = new Map(papers.map((p) => [p.id, p]));
    let changed = 0;
    for (const paper of incoming) {
      const prior = merged.get(paper.id);
      if (!prior || prior.updated < paper.updated) {
        merged.set(paper.id, paper);
        changed++;
      }
    }
    commit(
      [...merged.values()],
      t(
        "已新增或更新 " + changed + " 张文献卡。",
        "Added or updated " + changed + " paper(s).",
      ),
    );
  } catch (error) {
    notify(t("导入失败：", "Import failed. ") + error.message);
  } finally {
    event.target.value = "";
  }
});

let preview = [];
function clearPreview() {
  preview = [];
  el("bib-preview").replaceChildren();
  el("bib-save").disabled = true;
  el("bib-status").textContent = "";
}
el("bib-open").addEventListener("click", () => {
  clearPreview();
  el("bib-text").value = "";
  el("bib-file").value = "";
  el("bib-dialog").showModal();
});
el("bib-close").addEventListener("click", () => el("bib-dialog").close());
el("bib-text").addEventListener("input", clearPreview);
el("bib-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  clearPreview();
  try {
    const content = await file.text();
    if (event.target.files[0] !== file) return;
    el("bib-text").value = content;
    previewEntries();
  } catch {
    el("bib-status").textContent = t(
      "文件读取失败，可粘贴条目后预览。",
      "Could not read the file. Try pasting the entries.",
    );
  }
});
function previewEntries() {
  const rows = previewBibtex(el("bib-text").value, papers);
  preview = rows.filter((row) => row.paper).map((row) => row.paper);
  el("bib-preview").replaceChildren(
    ...rows.map((row) => {
      const label = row.title || t("未识别条目", "Unrecognized entry");
      return make(
        "li",
        row.reason ? label + " · " + row.reason : label,
        row.reason ? "skipped" : "",
      );
    }),
  );
  el("bib-status").textContent = rows.length
    ? t(
        "可导入 " +
          preview.length +
          " 条，跳过 " +
          (rows.length - preview.length) +
          " 条。",
        "Ready to import " +
          preview.length +
          ". Skipped " +
          (rows.length - preview.length) +
          ".",
      )
    : t(
        "未找到 BibTeX 条目，请检查内容。",
        "No BibTeX entries found. Check the input.",
      );
  el("bib-save").disabled = !preview.length;
}
el("bib-check").addEventListener("click", previewEntries);
el("bib-save").addEventListener("click", () => {
  if (
    preview.length &&
    commit(
      [...papers, ...preview.map(normalize)],
      t(
        "已导入 " + preview.length + " 张文献卡。",
        "Imported " + preview.length + " paper(s).",
      ),
    )
  ) {
    el("bib-dialog").close();
    clearPreview();
  }
});
el("markdown").addEventListener("click", () => {
  const lines = [t("# 文献阅读记录", "# Reading notes"), ""];
  const cards = new Map(papers.map((p) => [p.id, p]));
  for (const p of papers) {
    lines.push(
      "## " + cleanLine(p.title),
      "",
      t("- 作者：", "- Authors · ") + cleanLine(p.authors),
      t("- 年份：", "- Year · ") + p.year,
      t("- 阅读状态　", "- Status · ") + stateLabel(p.status),
      t("- DOI / 链接：", "- DOI / URL · ") + p.link,
      t("- 标签：", "- Tags · ") + p.tags,
      "",
    );
    for (const [key, zh, en] of dimensions)
      if (p[key]) lines.push("### " + t(zh, en), "", p[key], "");
    for (const passage of passages(p))
      lines.push(
        passage.quote
          .split(/\r?\n/)
          .map((line) => "> " + line)
          .join("\n"),
        "",
        t("出处　", "Source · ") + cleanLine(passage.location),
        "",
      );
    if (p.notes)
      lines.push("### " + t("读后笔记", "Reading notes"), "", p.notes, "");
    if (p.references.length) {
      lines.push("### " + t("引用记录", "References"), "");
      for (const ref of p.references)
        lines.push(
          "- " +
            [
              cards.get(ref.id).title,
              ref.location,
              ref.origin === "crossref" ? "Crossref" : t("手动记录", "Manual"),
              changedDoi(p, cards.get(ref.id), ref)
                ? t("DOI 有变，待重新核对", "DOI changed. Verify again.")
                : "",
            ]
              .filter(Boolean)
              .map(cleanLine)
              .join(" · "),
        );
      lines.push("");
    }
  }
  download(
    t("文献阅读记录.md", "reading-notes.md"),
    lines.join("\n"),
    "text/markdown;charset=utf-8",
  );
});

function renderExtra() {
  const section = el("extra-quotes");
  section.hidden = !extra.length;
  section.replaceChildren(
    ...extra.map((passage, i) => {
      const item = make("div", undefined, "extra");
      const remove = action(
        t("移除此摘录", "Remove passage"),
        () => {
          extra.splice(i, 1);
          renderExtra();
        },
        "text-action",
      );
      item.append(
        make("small", passage.location),
        make("blockquote", passage.quote),
        remove,
      );
      return item;
    }),
  );
}
initReader((fields, source, editingCard) => {
  if (!editingCard) {
    openEditor();
    form.elements.status.value = "阅读中";
  }
  if (!editingCard || (!editing && !form.elements.title.value.trim())) {
    for (const [name, val] of Object.entries(fields)) {
      if (!form.elements.namedItem(name).value.trim())
        form.elements.namedItem(name).value = val;
    }
  }
  if (
    !form.elements.quote.value.trim() &&
    !form.elements.location.value.trim()
  ) {
    form.elements.quote.value = source.quote;
    form.elements.location.value = source.location;
  } else if (
    !(
      form.elements.quote.value === source.quote &&
      form.elements.location.value === source.location
    ) &&
    !extra.some(
      (p) => p.location === source.location && p.quote === source.quote,
    )
  ) {
    extra.push(source);
  }
  renderExtra();
  resetDuplicateWarning();
  el("lookup-status").textContent = t(
    "请核对题名、作者和 DOI。点击补全时只向 Crossref 发送 DOI。",
    "Check title, authors and DOI. Look up sends only the DOI to Crossref.",
  );
  el("ai-open").focus();
});
initAssistant(
  () =>
    passages({
      quote: form.elements.quote.value,
      location: form.elements.location.value,
      excerpts: extra,
    }),
  (note) => {
    const field = form.elements.notes;
    field.value = [field.value, note].filter(Boolean).join("\n\n");
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
    field.scrollTop = field.scrollHeight;
  },
);
initZotero(
  () => papers,
  (rows) =>
    commit(
      [...papers, ...rows.map(normalize)],
      t(
        "已从 Zotero 导入 " + rows.length + " 条题录。",
        "Imported " + rows.length + " Zotero record(s).",
      ),
    ),
  download,
);
const research = initResearch({
  papers: () => papers,
  addWorks(records) {
    const index = duplicateIndex(papers);
    const additions = [];
    for (const { title, authors, year, link } of records) {
      const card = normalize({ title, authors, year, link });
      if (!getDoi(card.link) || index.find(card)) continue;
      index.add(card);
      additions.push(card);
    }
    if (!additions.length) return false;
    return commit(
      [...papers, ...additions],
      t(
        "已添加 " + additions.length + " 篇待阅读文献。请核对题录并补充原文。",
        "Added " +
          additions.length +
          " to your reading list. Verify the metadata and add passages.",
      ),
    );
  },
  commit,
  download,
  edit: openEditor,
});
initLocale(() => {
  notify("");
  render();
});
read();
render();
