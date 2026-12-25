import { t } from "./locale.js";

// IDs are used in link targets. They must never be constructed from prose.
function validate(doc) {
  const ids = new Set();
  for (const { id } of doc.sources) {
    if (typeof id !== "string" || !/^S(?:[1-9]|10)$/.test(id) || ids.has(id))
      throw Error("source");
    ids.add(id);
  }
  for (const { items } of doc.sections) {
    for (const { refs = [] } of items) {
      if (!Array.isArray(refs) || refs.some((id) => !ids.has(id)))
        throw Error("reference");
    }
  }
}

// Recognize just bare source markers, never user-supplied link targets or
// images. The preview can render these tokens directly as text and buttons.
export function inlineCitations(value, sources) {
  const known = new Set(sources.map((s) => s.id));
  const parts = [];
  let start = 0;
  const marker = /(?<![\\!\[])\[(S(?:[1-9]|10))\](?![(\]])/g;
  for (const match of value.matchAll(marker)) {
    const id = match[1];
    if (!known.has(id)) continue;
    if (match.index > start) parts.push(value.slice(start, match.index));
    parts.push({ id });
    start = match.index + match[0].length;
  }
  if (start < value.length) parts.push(value.slice(start));
  return parts;
}

function itemText({ text, refs = [] }, sources, escape, link) {
  const remaining = new Set(refs);
  const body = inlineCitations(plain(text, true).trim(), sources)
    .map((part) => {
      if (typeof part === "string") return escape(part, true);
      remaining.delete(part.id);
      return link(part.id);
    })
    .join("");
  return [body, ...Array.from(remaining, link)].filter(Boolean).join(" ");
}

function plain(value, fragment = false) {
  if (typeof value !== "string") throw Error("text");
  const safe = value
    .toWellFormed()
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ");
  return fragment ? safe : safe.replace(/\s+/gu, " ").trim();
}

function markdownText(value, fragment) {
  return plain(value, fragment)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/([\\\x60*_{}[\]()#+!|~$^])/g, "\\$1")
    .replace(/^([-=:])/, "\\$1")
    .replace(/^(\d+)\.(?=\s|$)/, "$1\\.")
    .replace(/:(?=\/\/)/g, "&#58;")
    .replaceAll("@", "&#64;");
}

const sourcesTitle = () => t("原文出处", "Sources");
const noSources = () =>
  t("待补充原文与位置。", "Passages and locations pending.");

function markdown(doc) {
  const md = markdownText;
  const link = (id) => "[" + id + "](#" + id.toLowerCase() + ")";
  const out = [
    "# " + md(doc.title),
    "",
    "> " + md(doc.status),
    "",
    md(doc.notice),
    "",
  ];
  for (const group of doc.sections) {
    out.push("## " + md(group.title), "");
    for (const item of group.items) {
      const { label } = item;
      const heading = label ? "**" + md(label) + "**" : "";
      const body = itemText(item, doc.sources, md, link);
      out.push([heading, body].filter(Boolean).join(" "), "");
    }
  }
  out.push("## " + sourcesTitle(), "");
  if (!doc.sources.length) out.push(noSources(), "");
  for (const { id, citation, quote } of doc.sources)
    out.push("### " + id, "", md(citation), "", "> " + md(quote), "");
  return out.join("\n");
}

const escapes = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "#": "\\#",
  "%": "\\%",
  _: "\\_",
  "^": "\\textasciicircum{}",
  "~": "\\textasciitilde{}",
  "<": "\\textless{}",
  ">": "\\textgreater{}",
  "|": "\\textbar{}",
};
const cjk =
  /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff01-\uffef]/u;

function texText(value, fragment) {
  // Insert discretionary breaks before escaping so no macro can be split.
  // XeCJK supplies line breaking for Chinese. In particular, never emit
  // consecutive raw carets, which TeX can rewrite before tokenization.
  return plain(value, fragment).replace(/\S+/gu, (word) => {
    let width = 0;
    let result = "";
    for (const char of word) {
      if (cjk.test(char)) width = 0;
      else if (width === 20 && !/\p{M}/u.test(char)) {
        result += "\\allowbreak{}";
        width = 0;
      }
      result += escapes[char] ?? char;
      if (!/\p{M}/u.test(char)) width++;
    }
    return result;
  });
}

const chineseFonts = String.raw`\usepackage{xeCJK}
\IfFontExistsTF{Microsoft YaHei}
  {\setCJKmainfont{Microsoft YaHei}}
  {\IfFontExistsTF{SimSun}
    {\setCJKmainfont[AutoFakeBold=2]{SimSun}}
    {\IfFontExistsTF{Noto Serif CJK SC}
      {\setCJKmainfont{Noto Serif CJK SC}}
      {\IfFontExistsTF{Noto Sans CJK SC}
        {\setCJKmainfont{Noto Sans CJK SC}}
        {\setCJKmainfont[BoldFont=FandolSong-Bold.otf]{FandolSong-Regular.otf}}}}}`;

function latex(doc) {
  const tex = texText;
  const link = (id) =>
    "\\hyperlink{source-" + id + "}{\\textcolor{accent}{[" + id + "]}}";
  const out = [
    "\\begin{document}",
    "\\noindent{\\color{accent}\\rule{\\linewidth}{1.5pt}}\\par",
    "{\\LARGE\\bfseries " + tex(doc.title) + "\\par}",
    "{\\color{review}\\bfseries " + tex(doc.status) + "\\par}",
    "{\\small " + tex(doc.notice) + "\\par}",
  ];
  function section(title) {
    out.push("", "\\section*{\\color{accent}" + tex(title) + "}");
  }
  for (const group of doc.sections) {
    section(group.title);
    for (const item of group.items) {
      const { label } = item;
      const heading = label
        ? "\\textcolor{accent}{\\textbf{" + tex(label) + "}}\\enspace "
        : "";
      out.push(heading + itemText(item, doc.sources, tex, link) + "\\par");
    }
  }
  section(sourcesTitle());
  if (!doc.sources.length) out.push(noSources() + "\\par");
  for (const { id, citation, quote } of doc.sources) {
    out.push(
      "\\hypertarget{source-" +
        id +
        "}{\\textbf{[" +
        id +
        "]}}\\enspace " +
        tex(citation) +
        "\\par\\nopagebreak",
      "{\\small\\leftskip=1.5em " + tex(quote) + "\\par}",
    );
  }
  out.push("\\end{document}", "");
  const body = out.join("\n");
  const hasCjk = cjk.test(body);
  return [
    "% !TeX program = xelatex",
    "\\documentclass[11pt,a4paper]{article}",
    "\\usepackage[margin=24mm]{geometry}",
    "\\usepackage{fontspec}",
    hasCjk ? chineseFonts : "",
    "\\usepackage{xcolor}",
    "\\usepackage[unicode,hidelinks,bookmarks=false]{hyperref}",
    "\\definecolor{accent}{HTML}{185E54}",
    "\\definecolor{review}{HTML}{845312}",
    "\\setlength{\\parindent}{0pt}",
    "\\setlength{\\parskip}{" + (hasCjk ? "0.55em" : "0.4em") + "}",
    "\\setlength{\\emergencystretch}{3em}",
    hasCjk ? "\\linespread{1.2}" : "\\linespread{1.06}",
    "\\raggedbottom",
    body,
  ].join("\n");
}

export function manuscriptFile(doc, format) {
  if (format !== "md" && format !== "tex") throw Error("format");
  validate(doc);
  return format === "tex" ? latex(doc) : markdown(doc);
}
