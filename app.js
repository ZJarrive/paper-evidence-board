import {
  getDoi,
  referenceURL,
  crossrefFields,
  findDuplicate,
  previewBibtex,
} from "./references.js";
const KEY = "paper-evidence-board-v1";
const el = (id) => document.getElementById(id);
const states = ["待阅读", "阅读中", "已读完"];
let papers = [];
let filter = "all";
let editing = null;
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
    throw new Error("每张文献卡必须有标题。");
  const year = text(record.year).trim();
  return {
    id: text(record.id) || uid(),
    title: text(record.title).trim(),
    authors: text(record.authors),
    year,
    link: text(record.link),
    status: states.includes(record.status) ? record.status : states[0],
    tags: text(record.tags),
    quote: text(record.quote),
    location: text(record.location),
    notes: text(record.notes),
    updated: Number(record.updated) || Date.now(),
  };
}
function notify(message) {
  el("status").textContent = message;
}
let lastRead;
function commit(next, message) {
  try {
    if (localStorage.getItem(KEY) !== lastRead) {
      throw new Error("文献库已在其他页面更新，请刷新后再试。");
    }
    const serialized = JSON.stringify(next);
    localStorage.setItem(KEY, serialized);
    lastRead = serialized;
  } catch (error) {
    const warning =
      error.name === "Error"
        ? error.message
        : "保存失败，请检查浏览器存储空间。";
    if (el("editor").open) el("form-error").textContent = warning;
    else if (el("bib-dialog").open) el("bib-status").textContent = warning;
    else notify(warning);
    return false;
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
    papers = stored.map(normalize);
    lastRead = raw;
  } catch {
    notify("本地文献库读取失败。请先检查浏览器存储，原数据已保留。");
  }
}
function make(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function action(label, callback, cls = "") {
  const b = make("button", label, cls);
  b.type = "button";
  b.addEventListener("click", callback);
  return b;
}
function card(paper) {
  const article = make("article", undefined, "card");
  const badge = make("span", paper.status, "badge");
  badge.dataset.state = paper.status;
  article.append(
    badge,
    make("h3", paper.title),
    make(
      "p",
      [paper.authors, paper.year].filter(Boolean).join(" · ") ||
        "作者和年份待补充",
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
  if (paper.quote) {
    const quote = make("blockquote", paper.quote);
    if (paper.location)
      quote.append(make("p", "位置：" + paper.location, "meta"));
    article.append(quote);
  }
  if (paper.notes) article.append(make("p", paper.notes, "note"));
  const url = referenceURL(paper.link);
  if (url) {
    const a = make("a", "打开原文 ↗");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    article.append(a);
  }
  const buttons = make("div", undefined, "card-actions");
  buttons.append(
    action("编辑", () => openEditor(paper)),
    action(
      "删除",
      () => {
        if (confirm("删除这张文献卡？")) {
          commit(
            papers.filter((item) => item.id !== paper.id),
            "已删除文献卡。",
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
  el("evidence").textContent = papers.filter((p) => p.quote.trim()).length;
  const query = el("search").value.trim().toLowerCase();
  const visible = papers.filter(
    (p) =>
      (filter === "all" || p.status === filter) &&
      [p.title, p.authors, p.year, p.link, p.tags, p.quote, p.notes]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
  const order = el("sort").value;
  visible.sort((a, b) =>
    order === "year"
      ? Number(b.year) - Number(a.year) || b.updated - a.updated
      : order === "title"
        ? a.title.localeCompare(b.title, "zh-CN")
        : b.updated - a.updated,
  );
  document.querySelectorAll(".nav").forEach((b) => {
    b.classList.toggle("active", b.dataset.filter === filter);
    b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
  });
  el("view-title").textContent = filter === "all" ? "全部文献" : filter;
  el("count").textContent = visible.length + " 条记录";
  el("cards").replaceChildren(...visible.map(card));
  el("empty").hidden = visible.length > 0;
  el("empty-title").textContent = papers.length
    ? "未找到匹配文献"
    : "还没有文献卡";
  el("empty-text").textContent = papers.length
    ? "调整搜索词或切换阅读状态。"
    : "先添加一篇正在阅读的论文，或加载一份示例。";
  el("demo").hidden = papers.length > 0;
  el("markdown").disabled = papers.length === 0;
}
function openEditor(paper = null) {
  editing = paper?.id || null;
  const form = el("form");
  form.reset();
  el("duplicate").hidden = true;
  el("lookup-status").textContent =
    "点击补全时将 DOI 发给 Crossref，填入空白字段。";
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
    ])
      form.elements.namedItem(field).value = paper[field];
  el("form-title").textContent = paper ? "编辑文献卡" : "新建文献卡";
  el("form-error").textContent = "";
  el("editor").showModal();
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
  el("lookup-status").textContent =
    "点击补全时将 DOI 发给 Crossref，填入空白字段。";
});
el("lookup").addEventListener("click", async () => {
  const doi = getDoi(el("link").value);
  const status = el("lookup-status");
  if (!doi) {
    status.textContent = "请输入 DOI 或 doi.org 链接。";
    return;
  }
  const request = new AbortController();
  pendingLookup = request;
  el("lookup").disabled = true;
  status.textContent = "正在从 Crossref 查询…";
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
      ? "已补全 " + filled + " 个字段，请核对后保存。"
      : "未发现可补全的空白字段。";
  } catch {
    if (pendingLookup === request)
      status.textContent = "未能从 Crossref 获取信息，请检查 DOI 或手动录入。";
  } finally {
    clearTimeout(timeout);
    if (pendingLookup === request) cancelLookup();
  }
});
el("form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (!data.title.trim()) {
    el("form-error").textContent = "请输入论文标题。";
    return;
  }
  if (data.link.trim() && !referenceURL(data.link)) {
    el("form-error").textContent = "请输入有效的 DOI 或 http(s) 网页链接。";
    return;
  }
  const paper = normalize({
    ...data,
    id: editing || uid(),
    updated: Date.now(),
  });
  const duplicate = findDuplicate(
    paper,
    papers.filter((item) => item.id !== editing),
  );
  if (duplicate && !el("allow-duplicate").checked) {
    el("form-error").textContent =
      "与已有文献《" + duplicate.title + "》可能重复。";
    el("duplicate").hidden = false;
    el("allow-duplicate").focus();
    return;
  }
  const next = editing
    ? papers.map((item) => (item.id === editing ? paper : item))
    : [...papers, paper];
  if (commit(next, "文献卡已保存。")) el("editor").close();
});

el("demo").addEventListener("click", () => {
  const demo = normalize({
    title: "示例：从研究问题到可检验假设",
    authors: "示例作者",
    year: "2025",
    status: "阅读中",
    tags: "研究方法,待核对",
    quote: "这里可以记录论文中支持判断的原文。",
    location: "示例页码 4",
    notes: "示例卡片，仅演示文献整理流程。",
  });
  commit([...papers, demo], "已添加示例卡片。");
});

el("backup").addEventListener("click", () =>
  download(
    "paper-evidence-board.json",
    JSON.stringify({ version: 1, papers }, null, 2),
    "application/json",
  ),
);
el("import").addEventListener("change", async (event) => {
  try {
    const file = event.target.files[0];
    if (!file) return;
    const data = JSON.parse(await file.text());
    if (data.version !== 1 || !Array.isArray(data.papers))
      throw new Error("不支持的备份格式。");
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
    commit([...merged.values()], "已新增或更新 " + changed + " 张文献卡。");
  } catch (error) {
    notify("导入失败：" + error.message);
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
    el("bib-status").textContent = "文件读取失败，可粘贴条目后预览。";
  }
});
function previewEntries() {
  const rows = previewBibtex(el("bib-text").value, papers);
  preview = rows.filter((row) => row.paper).map((row) => row.paper);
  el("bib-preview").replaceChildren(
    ...rows.map((row) => {
      const label = row.title || "未识别条目";
      return make(
        "li",
        row.reason ? label + " · " + row.reason : label,
        row.reason ? "skipped" : "",
      );
    }),
  );
  el("bib-status").textContent = rows.length
    ? "可导入 " +
      preview.length +
      " 条，跳过 " +
      (rows.length - preview.length) +
      " 条。"
    : "未找到 BibTeX 条目，请检查内容。";
  el("bib-save").disabled = !preview.length;
}
el("bib-check").addEventListener("click", previewEntries);
el("bib-save").addEventListener("click", () => {
  if (
    preview.length &&
    commit(
      [...papers, ...preview.map(normalize)],
      "已导入 " + preview.length + " 张文献卡。",
    )
  ) {
    el("bib-dialog").close();
    clearPreview();
  }
});
el("markdown").addEventListener("click", () => {
  const lines = ["# 文献阅读记录", ""];
  for (const p of papers) {
    lines.push(
      "## " + cleanLine(p.title),
      "",
      "- 作者：" + cleanLine(p.authors),
      "- 年份：" + p.year,
      "- 阅读状态：" + p.status,
      "- DOI / 链接：" + p.link,
      "- 标签：" + p.tags,
      "",
    );
    if (p.quote)
      lines.push(
        p.quote
          .split(/\r?\n/)
          .map((line) => "> " + line)
          .join("\n"),
        "",
        "出处：" + p.location,
        "",
      );
    if (p.notes) lines.push(p.notes, "");
  }
  download("文献阅读记录.md", lines.join("\n"), "text/markdown;charset=utf-8");
});
read();
render();
