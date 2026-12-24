import { t } from "./locale.js";
// The identifier is case-insensitive. Strip URL query fragments only for resolver links.
export function getDoi(input) {
  let value = input.trim().replace(/^doi:\s*/i, "");
  if (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(value)) {
    try {
      value = decodeURIComponent(new URL(value).pathname.slice(1));
    } catch {
      return "";
    }
  }
  return /^10\.\d{4,9}\/\S+$/i.test(value) ? value.toLowerCase() : "";
}

export function referenceURL(input) {
  const doi = getDoi(input);
  if (doi)
    return (
      "https://doi.org/" + doi.split("/").map(encodeURIComponent).join("/")
    );
  try {
    const url = new URL(input.trim());
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function crossrefFields(message) {
  const authors = (message.author || [])
    .map(
      (author) =>
        author.name || [author.given, author.family].filter(Boolean).join(" "),
    )
    .filter(Boolean);
  const date =
    message.published || message.issued || message["published-online"];
  const year = date?.["date-parts"]?.[0]?.[0];
  return {
    title: String(message.title?.[0] || "").trim(),
    authors: authors.join(", "),
    year: /^\d{4}$/.test(year) ? String(year) : "",
  };
}

function titleKey(paper) {
  if (!paper.year) return "";
  return (
    paper.title.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ") +
    "\n" +
    paper.year
  );
}

// Distinct DOIs can describe different papers with the same title and year.
export function duplicateIndex(library) {
  const byDoi = new Map();
  const byZotero = new Map();
  const byTitle = new Map();
  const withoutDoi = new Map();
  function add(paper) {
    if (paper.zoteroId) byZotero.set(paper.zoteroId, paper);
    const doi = getDoi(paper.link);
    const key = titleKey(paper);
    if (doi) byDoi.set(doi, paper);
    if (key) byTitle.set(key, paper);
    if (key && !doi) withoutDoi.set(key, paper);
  }
  function find(paper) {
    if (paper.zoteroId && byZotero.has(paper.zoteroId))
      return byZotero.get(paper.zoteroId);
    const doi = getDoi(paper.link);
    const key = titleKey(paper);
    return doi ? (byDoi.get(doi) ?? withoutDoi.get(key)) : byTitle.get(key);
  }
  library.forEach(add);
  return { add, find };
}

export function findDuplicate(paper, library) {
  return duplicateIndex(library).find(paper);
}

function splitTopLevel(source, delimiter) {
  let depth = 0;
  let quoted = false;
  let start = 0;
  const parts = [];
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "\\") {
      i++;
      continue;
    }
    if (char === "{") depth++;
    if (char === "}") depth--;
    if (depth === 0 && char === '"') quoted = !quoted;
    if (char === delimiter && depth === 0 && !quoted) {
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  if (depth !== 0 || quoted)
    throw new Error(t("括号或引号未闭合", "Unclosed brace or quote"));
  parts.push(source.slice(start));
  return parts;
}

function bibText(value) {
  const parts = splitTopLevel(value, "#").map((raw) => {
    const part = raw.trim();
    if (/^\d+$/.test(part)) return part;
    if (
      (part.startsWith('"') && part.endsWith('"')) ||
      (part.startsWith("{") && part.endsWith("}"))
    ) {
      return part.slice(1, -1);
    }
    throw new Error(
      t(
        "暂不支持未展开的 BibTeX 字符串宏",
        "Expand BibTeX macros before importing",
      ),
    );
  });
  return parts
    .join("")
    .replace(/(?<!\\)[{}]/g, "")
    .replace(/\\([&%#_{}])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function readEntry(content) {
  const [key, ...fields] = splitTopLevel(content, ",");
  if (!key.trim()) throw new Error(t("缺少引用键", "Missing citation key"));
  const metadata = {};
  for (const raw of fields) {
    if (!raw.trim()) continue;
    const equals = raw.indexOf("=");
    if (equals < 1) throw new Error(t("字段格式不完整", "Incomplete field"));
    const name = raw.slice(0, equals).trim().toLowerCase();
    if (["title", "year", "author", "doi", "url", "keywords"].includes(name)) {
      metadata[name] = bibText(raw.slice(equals + 1));
    }
  }
  if (!metadata.title) throw new Error(t("缺少标题", "Missing title"));
  const doi = getDoi(metadata.doi || "");
  if (metadata.doi && !doi) throw new Error(t("DOI 格式有误", "Invalid DOI"));
  const link = doi || metadata.url || "";
  if (link && !referenceURL(link))
    throw new Error(t("链接格式有误", "Invalid link"));
  return {
    title: metadata.title,
    authors: (metadata.author || "").replace(/\s+and\s+/gi, "；"),
    year: /^\d{4}$/.test(metadata.year) ? metadata.year : "",
    link,
    tags: metadata.keywords || "",
  };
}

function entryEnd(source, offset, opening) {
  let depth = 0;
  let quoted = false;
  for (let i = offset; i < source.length; i++) {
    const char = source[i];
    if (char === "\\") {
      i++;
      continue;
    }
    if (char === '"' && depth === 0) quoted = !quoted;
    if (char === "{") depth++;
    if (!quoted && depth === 0 && char === (opening === "{" ? "}" : ")"))
      return i;
    if (char === "}") depth--;
  }
  return -1;
}

export function previewBibtex(text, library) {
  const source = text.replace(/^\s*%.*$/gm, "");
  const pattern = /@([a-z]+)\s*([{(])/gi;
  const rows = [];
  const known = duplicateIndex(library);
  let match;
  while ((match = pattern.exec(source))) {
    const end = entryEnd(source, pattern.lastIndex, match[2]);
    if (end === -1) {
      rows.push({
        reason: t(
          "条目未闭合，请检查后重新导入剩余内容",
          "Unclosed entry. Correct it before importing the remaining entries.",
        ),
      });
      break;
    }
    const content = source.slice(pattern.lastIndex, end);
    pattern.lastIndex = end + 1;
    if (/^(comment|string|preamble)$/i.test(match[1])) continue;
    try {
      const paper = readEntry(content);
      const duplicate = known.find(paper);
      if (duplicate) {
        rows.push({
          title: paper.title,
          reason: t("可能重复，已跳过", "Possible duplicate, skipped"),
        });
      } else {
        rows.push({ title: paper.title, paper });
        known.add(paper);
      }
    } catch (error) {
      rows.push({
        title: content.split(",", 1)[0].trim(),
        reason: error.message,
      });
    }
  }
  return rows;
}
