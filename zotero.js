import { el, make, t } from "./locale.js";
import { duplicateIndex, getDoi, referenceURL } from "./references.js";
import { local } from "./assistant.js";

const clean = (s) => (typeof s === "string" ? s.trim() : "");
const types = {
  journalArticle: "article-journal",
  book: "book",
  bookSection: "chapter",
  conferencePaper: "paper-conference",
  blogPost: "post-weblog",
  webpage: "webpage",
  preprint: "article",
  thesis: "thesis",
  report: "report",
  newspaperArticle: "article-newspaper",
  magazineArticle: "article-magazine",
};
const nameOf = (person) =>
  clean(person?.literal) ||
  [clean(person?.given), clean(person?.family)].filter(Boolean).join(" ");
function authorsOf(row, web) {
  const list = web ? row.creators : row.author;
  if (!Array.isArray(list)) return [];
  return list
    .filter((p) => p && (!web || p.creatorType === "author"))
    .map((p) => {
      const literal = clean(web ? p.name : p.literal);
      return literal
        ? { literal }
        : {
            given: clean(web ? p.firstName : p.given),
            family: clean(web ? p.lastName : p.family),
          };
    })
    .filter(nameOf);
}

export function zoteroPaper(item, source) {
  const web = source !== "file",
    data = web ? item?.data : item;
  if (
    !clean(data?.title) ||
    (web && ["note", "attachment", "annotation"].includes(data.itemType))
  )
    return null;
  const author = authorsOf(data, web);
  const date = web ? data.date : data.issued?.["date-parts"]?.[0]?.[0];
  const year = String(date ?? "").match(/\b[12]\d{3}\b/)?.[0] || "";
  const doi = getDoi(clean(data.DOI)),
    url = clean(web ? data.url : data.URL);
  const csl = {
    type: (web ? types[data.itemType] : clean(data.type)) || "article",
    author,
  };
  for (const [key, field] of Object.entries({
    "container-title": "publicationTitle",
    page: "pages",
    volume: "volume",
    issue: "issue",
    publisher: "publisher",
    ISBN: "ISBN",
    ISSN: "ISSN",
  })) {
    const value = clean(data[web ? field : key]);
    if (value) csl[key] = value;
  }
  if (referenceURL(url)) csl.URL = url;
  const key = clean(item.key);
  const zoteroId =
    web && /^[A-Z0-9]{8}$/.test(key) ? source + "/items/" + key : "";
  const tags =
    web && Array.isArray(data.tags)
      ? data.tags
          .map((x) => clean(x?.tag))
          .filter(Boolean)
          .join(", ")
      : clean(data.keyword);
  return {
    title: clean(data.title),
    authors: author.map(nameOf).join("; "),
    year,
    link: doi || csl.URL || "",
    tags,
    zoteroId,
    csl,
  };
}
export function citationFor(p) {
  const csl = p.csl || {};
  const author =
    Array.isArray(csl.author) && csl.author.map(nameOf).join("; ") === p.authors
      ? csl.author
      : p.authors
          .split(/[;；]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((literal) => ({ literal }));
  const record = {
    id: p.id,
    type: clean(csl.type) || "article",
    title: p.title,
    author,
  };
  for (const key of [
    "container-title",
    "page",
    "volume",
    "issue",
    "publisher",
    "ISBN",
    "ISSN",
  ]) {
    if (clean(csl[key])) record[key] = clean(csl[key]);
  }
  if (p.tags) record.keyword = p.tags;
  if (/^\d{4}$/.test(p.year))
    record.issued = { "date-parts": [[Number(p.year)]] };
  const doi = getDoi(p.link);
  if (doi) {
    record.DOI = doi;
    if (clean(csl.URL) && referenceURL(csl.URL)) record.URL = csl.URL;
  } else if (referenceURL(p.link)) record.URL = p.link;
  return record;
}

export function initZotero(getLibrary, importPapers, download) {
  const modal = el("zotero"),
    source = el("z-source"),
    library = el("z-id"),
    status = el("z-status"),
    all = el("z-all"),
    save = el("z-save"),
    file = el("z-file");
  let entries = [],
    selected = [],
    known,
    offset = 0,
    request;
  el("z-local").hidden = !local;
  function clear() {
    request?.abort();
    request = null;
    known = duplicateIndex(getLibrary());
    offset = 0;
    entries = [];
    selected = [];
    all.checked = false;
    el("z-preview").replaceChildren();
    save.disabled = true;
    el("z-bulk").hidden = el("z-more").hidden = true;
    status.textContent = "";
    el("z-load").disabled = false;
    file.hidden = source.value !== "file";
    el("z-network").hidden = !file.hidden;
    el("z-id-field").hidden = source.value === "desktop";
  }
  function changed() {
    selected = entries.filter((e) => e.box.checked).map((e) => e.paper);
    all.checked = entries.length > 0 && selected.length === entries.length;
    all.indeterminate = selected.length > 0 && selected.length < entries.length;
    save.disabled = !selected.length || !!request;
    save.textContent =
      t("导入所选", "Import selected") +
      (selected.length ? " (" + selected.length + ")" : "");
  }
  function add(rows, from) {
    const list = el("z-preview");
    const fragment = document.createDocumentFragment();
    for (const raw of rows) {
      const p = zoteroPaper(raw, from);
      const li = make("li");
      if (!p || known.find(p)) {
        li.className = "skipped";
        li.textContent = p
          ? p.title +
            " · " +
            t("可能重复，已跳过", "Possible duplicate, skipped")
          : t(
              "非题录或缺少标题，已跳过",
              "Not a reference or missing title, skipped",
            );
      } else {
        known.add(p);
        const label = make("label"),
          box = make("input"),
          desc = make("span", p.title);
        box.type = "checkbox";
        box.checked = true;
        box.onchange = changed;
        desc.append(
          make(
            "small",
            [p.authors, p.year, p.link].filter(Boolean).join(" · "),
          ),
        );
        label.append(box, desc);
        li.append(label);
        entries.push({ paper: p, box });
      }
      fragment.append(li);
    }
    list.append(fragment);
    offset += rows.length;
    el("z-bulk").hidden = !entries.length;
    el("z-more").hidden = from === "file" || rows.length < 25;
    status.textContent = t(
      "已读取 " + offset + " 条，可导入 " + entries.length + " 条。",
      "Read " + offset + " records. " + entries.length + " ready to import.",
    );
  }
  el("zotero-open").onclick = () => {
    clear();
    file.value = "";
    changed();
    el("z-export").disabled = !getLibrary().length;
    modal.showModal();
  };
  el("z-close").onclick = () => modal.close();
  modal.onclose = clear;
  source.onchange = () => {
    clear();
    file.value = "";
    changed();
  };
  library.oninput = () => {
    clear();
    changed();
  };
  all.onchange = () => {
    for (const { box } of entries) box.checked = all.checked;
    changed();
  };
  file.onchange = async () => {
    const item = file.files[0];
    if (!item) return;
    clear();
    changed();
    const op = (request = new AbortController());
    try {
      if (item.size > 10 * 1024 * 1024) throw new Error();
      const json = JSON.parse((await item.text()).replace(/^\uFEFF/, ""));
      if (request !== op) return;
      if (!Array.isArray(json) || json.length > 5000) throw new Error();
      add(json, "file");
    } catch {
      if (request === op)
        status.textContent = t(
          "请选择 CSL JSON 数组，最多 5000 条、10 MB。",
          "Choose a CSL JSON array, up to 5,000 entries and 10 MB.",
        );
    } finally {
      if (request === op) {
        request = null;
        changed();
      }
    }
  };
  async function fetchPage() {
    const desktop = source.value === "desktop",
      id = library.value.trim();
    if (
      !desktop &&
      (!["users", "groups"].includes(source.value) ||
        !/^[1-9]\d{0,11}$/.test(id))
    ) {
      status.textContent = t(
        "请输入 Zotero 的数字 ID。",
        "Enter a numeric Zotero library ID.",
      );
      return;
    }
    if (request || (desktop && !local)) return;
    const from = desktop ? "desktop" : source.value + "/" + id;
    const op = (request = new AbortController());
    el("z-load").disabled = true;
    el("z-more").disabled = true;
    changed();
    status.textContent = t("正在读取题录…", "Reading references…");
    try {
      const url = desktop
        ? "/api/zotero"
        : "https://api.zotero.org/" +
          from +
          "/items/top?v=3&format=json&limit=25&start=" +
          offset;
      const response = await fetch(url, {
        signal: AbortSignal.any([op.signal, AbortSignal.timeout(16000)]),
        redirect: "error",
        referrerPolicy: "no-referrer",
        credentials: "omit",
        ...(desktop
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ start: offset }),
            }
          : {}),
      });
      if (!response.ok) throw new Error(String(response.status));
      const rows = await response.json();
      if (!Array.isArray(rows)) throw new Error();
      if (op === request) add(rows, from);
    } catch (e) {
      if (op !== request) return;
      status.textContent = desktop
        ? t(
            "请启动 Zotero 并在高级设置中启用本机 API，或导入 CSL JSON。",
            "Open Zotero and enable its local API in Advanced settings, or use CSL JSON.",
          )
        : e.message === "429"
          ? t("请求过于频繁，稍后再试。", "Too many requests. Try later.")
          : t(
              "无法读取。请核对数字 ID 和公开权限，私有文献库请用 CSL JSON。",
              "Check the numeric ID and public access, or use a CSL JSON export.",
            );
    } finally {
      if (request === op) {
        request = null;
        el("z-load").disabled = el("z-more").disabled = false;
        changed();
      }
    }
  }
  el("z-load").onclick = () => {
    clear();
    fetchPage();
  };
  el("z-more").onclick = fetchPage;
  save.onclick = () => {
    if (selected.length && importPapers(selected)) modal.close();
  };
  el("z-export").onclick = () =>
    download(
      "papers-csl.json",
      JSON.stringify(getLibrary().map(citationFor), null, 2),
      "application/json",
    );
}
