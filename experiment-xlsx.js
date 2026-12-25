// Only read data XML inside a local XLSX package. Never follow external
// relationships or evaluate formulas. fflate is copied by build.js.
import { unzipSync } from "./fflate.js";
import { limits, tableFrom } from "./experiment-input.js";

const all = (node, tag) => Array.from(node.getElementsByTagNameNS("*", tag));
const textOf = (node) =>
  all(node, "t")
    .map((el) => el.textContent)
    .join("")
    .trim();
function unpack(bytes) {
  let total = 0,
    entries = 0;
  const seen = new Set();
  try {
    return unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (++entries > 1024) throw Error("limit");
        if (
          !/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[\w.-]+\.xml)$/.test(
            name,
          )
        )
          return false;
        if (seen.has(name)) throw Error("xlsx");
        seen.add(name);
        total += originalSize;
        if (!Number.isSafeInteger(total) || total > 16 * 1024 * 1024)
          throw Error("limit");
        return true;
      },
    });
  } catch (e) {
    throw Error(e.message === "limit" ? "limit" : "xlsx");
  }
}
function xml(files, path) {
  const content = files[path];
  if (!content) throw Error("xlsx");
  const str = new TextDecoder("utf-8", { fatal: true }).decode(content);
  if (/<!DOCTYPE|<!ENTITY/i.test(str)) throw Error("xlsx");
  const doc = new DOMParser().parseFromString(str, "application/xml");
  if (all(doc, "parsererror").length) throw Error("xlsx");
  return doc;
}

function dateStyles(files) {
  if (!files["xl/styles.xml"]) return [];
  const doc = xml(files, "xl/styles.xml");
  const dates = new Set();
  for (const format of all(doc, "numFmt")) {
    const code = (format.getAttribute("formatCode") || "").replace(
      /"[^"]*"|\\.|[[][^[]*?\]/g,
      "",
    );
    if (/[ymdhs]/i.test(code))
      dates.add(Number(format.getAttribute("numFmtId")));
  }
  const formats = all(doc, "cellXfs")[0];
  return formats
    ? all(formats, "xf").map((x) => {
        const id = Number(x.getAttribute("numFmtId"));
        return (
          (id >= 14 && id <= 22) ||
          (id >= 27 && id <= 36) ||
          (id >= 45 && id <= 47) ||
          (id >= 50 && id <= 58) ||
          dates.has(id)
        );
      })
    : [];
}

function readSheet(doc, shared, dates) {
  const rows = [];
  let previous = 0,
    count = 0,
    width = 0;
  for (const row of all(doc, "row")) {
    const line = Number(row.getAttribute("r") || previous + 1);
    if (!Number.isSafeInteger(line) || line <= previous || line > 1048576)
      throw Error("xlsx");
    previous = line;
    const cells = [];
    for (const cell of all(row, "c")) {
      if (++count > 200000) throw Error("limit");
      const ref = cell.getAttribute("r");
      if (!/^[A-Z]{1,3}\d+$/.test(ref) || Number(ref.match(/\d+$/)[0]) !== line)
        throw Error("xlsx");
      let col = 0;
      for (const c of ref.match(/^[A-Z]+/)[0])
        col = 26 * col + (c.charCodeAt(0) - 64);
      if (col > limits.cols) throw Error("limit");
      if (col <= cells.length) throw Error("xlsx");
      const type = cell.getAttribute("t") || "n";
      const raw = all(cell, "v")[0]?.textContent?.trim() ?? "";
      let value;
      if (
        all(cell, "f").length ||
        ["d", "e", "b"].includes(type) ||
        (raw && type === "n" && dates[Number(cell.getAttribute("s"))])
      )
        value = null;
      else if (type === "inlineStr") value = textOf(cell);
      else if (type === "s") {
        if (!/^\d+$/.test(raw) || shared[Number(raw)] === undefined)
          throw Error("xlsx");
        value = shared[Number(raw)];
      } else if (type === "str" || type === "n") value = raw;
      else value = null;
      if (value?.length > limits.cell) throw Error("limit");
      cells[col - 1] = value;
    }
    while (cells.length && (cells.at(-1) === "" || cells.at(-1) === undefined))
      cells.pop();
    if (!cells.length) continue;
    if (!width) width = cells.length;
    if (cells.length > width) throw Error("width");
    if (rows.length > limits.rows) throw Error("limit");
    rows.push({
      line,
      cells: Array.from({ length: width }, (_, i) =>
        cells[i] === undefined ? "" : cells[i],
      ),
    });
  }
  return tableFrom(rows);
}
export function workbook(bytes) {
  const files = unpack(bytes);
  const doc = xml(files, "xl/workbook.xml");
  const paths = new Map(
    all(xml(files, "xl/_rels/workbook.xml.rels"), "Relationship")
      .filter(
        (r) =>
          r.getAttribute("Type")?.endsWith("/worksheet") &&
          r.getAttribute("TargetMode") !== "External",
      )
      .map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]),
  );
  const shared = files["xl/sharedStrings.xml"]
    ? all(xml(files, "xl/sharedStrings.xml"), "si").map(textOf)
    : [];
  const dates = dateStyles(files);
  const sheets = [];
  for (const sheet of all(doc, "sheet")) {
    if ((sheet.getAttribute("state") || "visible") !== "visible") continue;
    const target = paths.get(sheet.getAttribute("r:id"));
    if (!target) continue;
    const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
    if (!/^xl\/worksheets\/[\w.-]+\.xml$/.test(path)) throw Error("xlsx");
    sheets.push({
      name: sheet.getAttribute("name"),
      read: () => readSheet(xml(files, path), shared, dates),
    });
  }
  if (!sheets.length) throw Error("xlsx");
  return sheets;
}
