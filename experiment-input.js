export const limits = {
  bytes: 4 * 1024 * 1024,
  rows: 10000,
  cols: 64,
  cell: 4096,
};
export function tableFrom(rows) {
  const nonempty = rows.filter((row) =>
    row.cells.some((s) => s !== "" && s !== undefined),
  );
  if (nonempty.length < 2) throw Error("empty");
  const [head, ...data] = nonempty;
  const width = head.cells.length;
  const headers = Array.from(head.cells, (s) => s?.trim());
  if (
    !width ||
    headers.some((h) => !h || h.length > 80 || /[\r\n]/.test(h)) ||
    new Set(headers).size !== width
  )
    throw Error("headers");
  if (data.length > limits.rows || width > limits.cols) throw Error("limit");
  if (data.some((row) => row.cells.length !== width)) throw Error("width");
  return { headers, rows: data };
}

// Preserve physical line numbers, including newlines inside quoted cells.
export function parseCSV(text, delimiter) {
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (text.includes("\0")) throw Error("encoding");
  if (!delimiter) {
    const first = text.split("\n", 1)[0].replace(/"(?:[^"]|"")*"/g, "");
    delimiter = first.includes("\t")
      ? "\t"
      : first.includes(";") && !first.includes(",")
        ? ";"
        : ",";
  }
  let line = 1,
    start = 1,
    quoted = false,
    closed = false,
    value = "",
    cells = [];
  const rows = [];
  for (let i = 0; i <= text.length; i++) {
    const ch = i === text.length ? "\n" : text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        if (ch === "\n") line++;
        value += ch;
      }
    } else if (ch === delimiter || ch === "\n") {
      cells.push(value.trim());
      if (cells.length > limits.cols) throw Error("limit");
      closed = false;
      value = "";
      if (ch === "\n") {
        if (cells.some(Boolean)) rows.push({ line: start, cells });
        if (rows.length > limits.rows + 1) throw Error("limit");
        cells = [];
        start = ++line;
      }
    } else if (ch === '"' && !value && !closed) quoted = true;
    else if (closed || ch === '"') throw Error("csv");
    else value += ch;
    if (value.length > limits.cell) throw Error("limit");
  }
  if (quoted) throw Error("csv");
  return tableFrom(rows);
}

export async function loadTable(file) {
  if (file.size > limits.bytes) throw Error("limit");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let sheets,
    source = "xlsx";
  if (/\.xlsx$/i.test(file.name)) {
    const { workbook } = await import("./experiment-xlsx.js");
    sheets = workbook(bytes);
  } else if (/\.(csv|tsv)$/i.test(file.name)) {
    let content;
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw Error("encoding");
    }
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(content.trim().replaceAll("\r", "")),
    );
    const normalized = Array.from(new Uint8Array(digest), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const tsv = /\.tsv$/i.test(file.name);
    source =
      normalized ===
      "49edcd53a87b2f52bd92fecd7529938287c883b6fa56f0e3bbc32932cdb261f1"
        ? "example"
        : tsv
          ? "tsv"
          : "csv";
    const table = parseCSV(content, tsv ? "\t" : undefined);
    sheets = [{ name: "", read: () => table }];
  } else throw Error("format");
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
  return { sheets, hash, source };
}
