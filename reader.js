import { t, el } from "./locale.js";
import { compact, maxPassage } from "./evidence.js";
import { getDoi } from "./references.js";

export function paperFields(info, firstPage, name) {
  const title = info?.Title?.trim() || name.replace(/\.pdf$/i, "");
  const candidate = firstPage.match(
    /(?:\bdoi\s*:?\s*|https?:\/\/(?:dx\.)?doi\.org\/)(10\.\d{4,9}\/[^\s<>]+)/i,
  );
  return {
    title,
    authors: info?.Author?.trim() || "",
    link: getDoi((candidate?.[1] || "").replace(/[.,;]+$/, "")),
  };
}
export function extractLines(items) {
  let result = "";
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    result += item.str;
    if (item.hasEOL) result += "\n";
  }
  return result.replace(/[ \t]+\n/g, "\n").trim();
}
const base = new URL("./pdfjs/", import.meta.url);
async function engine() {
  const pdf = await import("./pdfjs/build/pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "build/pdf.worker.min.mjs",
    base,
  ).href;
  pdf.GlobalWorkerOptions.rendererSrc = new URL(
    "build/pdf.renderer.min.mjs",
    base,
  ).href;
  return pdf;
}

function loadDocument(pdf, bytes) {
  return pdf.getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: new URL("cmaps/", base).href,
    cMapPacked: true,
    standardFontDataUrl: new URL("standard_fonts/", base).href,
    wasmUrl: new URL("wasm/", base).href,
    iccUrl: new URL("iccs/", base).href,
    enableXfa: false,
    maxImageSize: 25000000,
  });
}

export async function extractDocument(file, signal, progress) {
  if (file.size > 50 * 1024 * 1024) throw new Error("size");
  const pdf = await engine();
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = loadDocument(pdf, bytes);
  const abort = () => task.destroy().catch(() => {});
  signal.addEventListener("abort", abort, { once: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > 500) throw new Error("size");
    const pages = [];
    let size = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      signal.throwIfAborted();
      const page = await doc.getPage(n);
      const text = extractLines((await page.getTextContent()).items);
      page.cleanup();
      size += text.length;
      if (size > 1500000) throw new Error("size");
      pages.push(text);
      progress(n, doc.numPages);
    }
    if (!size) throw new Error("ocr");
    const meta = await doc.getMetadata().catch(() => null);
    return {
      name: file.name,
      pages,
      doi: paperFields(meta?.info, pages[0], file.name).link,
    };
  } finally {
    signal.removeEventListener("abort", abort);
    if (!signal.aborted) await task.destroy();
  }
}

export function initReader(onClip) {
  const dialog = el("reader"),
    text = el("pdf-text"),
    clip = el("clip"),
    page = el("pdf-page"),
    message = el("pdf-message"),
    image = el("page-image");
  let current,
    fromEditor = false;
  function release() {
    const prior = current;
    current = null;
    prior?.render?.cancel();
    prior?.task?.destroy().catch(() => {});
    image.replaceChildren();
    text.value = clip.value = el("pdf-file").value = el("pdf-find").value = "";
    el("pdf-body").hidden = true;
    el("pdf-status").textContent = message.textContent = "";
  }
  function open(editing, sample = false) {
    if (!editing) release();
    fromEditor = editing;
    dialog.showModal();
    dialog.scrollTop = 0;
    if (sample) load();
  }
  el("pdf-open").onclick = () => open(false);
  el("try-pdf").onclick = () => open(false, true);
  el("pdf-more").onclick = () => open(true);
  el("pdf-close").onclick = () => dialog.close();
  // Reuse the in-memory document for additional excerpts in this editor only.
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    if (!el("editor").open || !current?.page) release();
    else {
      operation(current);
      validate();
    }
  });
  el("editor").addEventListener("close", () => {
    if (!el("editor").open) release();
  });
  el("pdf-sample").onclick = () => load();
  el("pdf-file").onchange = (event) => {
    if (event.target.files[0]) load(event.target.files[0]);
  };
  function operation(s) {
    s.render?.cancel();
    s.render = null;
    s.id++;
    const id = s.id;
    return () => s === current && id === s.id;
  }
  async function pageText(s, n) {
    if (s.cache.has(n)) return s.cache.get(n);
    const p = await s.doc.getPage(n);
    const content = await p.getTextContent();
    const value = extractLines(content.items);
    if (s.cache.size >= 24) s.cache.delete(s.cache.keys().next().value);
    s.cache.set(n, value);
    p.cleanup();
    return value;
  }
  async function load(file) {
    release();
    const status = el("pdf-status");
    if (file && file.size > 50 * 1024 * 1024) {
      status.textContent = t(
        "文件超过 50 MB，请拆分后重试。",
        "File exceeds 50 MB. Split it and try again.",
      );
      return;
    }
    const s = (current = {
      name: file?.name || "sample.pdf",
      id: 0,
      cache: new Map(),
    });
    status.textContent = t("正在本机解析…", "Reading locally…");
    try {
      const pdf = await engine();
      const bytes = file
        ? await file.arrayBuffer()
        : await (
            await fetch(new URL("sample.pdf", import.meta.url))
          ).arrayBuffer();
      if (s !== current) return;
      if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes("%PDF-"))
        throw new Error("not a PDF");
      s.task = loadDocument(pdf, bytes);
      s.doc = await s.task.promise;
      if (s !== current) return;
      const [first, meta] = await Promise.all([
        pageText(s, 1),
        s.doc.getMetadata().catch(() => null),
      ]);
      if (s !== current) return;
      s.fields = paperFields(meta?.info, first, s.name);
      page.max = s.doc.numPages;
      el("pdf-count").textContent = "/ " + s.doc.numPages;
      status.textContent = s.name + " · " + s.fields.title;
      el("pdf-body").hidden = false;
      await display(s, 1);
    } catch (error) {
      if (s !== current) return;
      release();
      status.textContent =
        error.name === "PasswordException"
          ? t(
              "请先解锁加密文件，再选择可读取的副本。",
              "Unlock this PDF and choose an unencrypted copy.",
            )
          : t(
              "无法读取 PDF。请检查文件或更换支持新版 PDF.js 的浏览器。",
              "Cannot open the PDF. Check the file or use a browser supporting the latest PDF.js.",
            );
    }
  }
  function validate() {
    const match = clip.value.trim();
    const ok =
      match &&
      match.length <= maxPassage &&
      compact(text.value).includes(compact(match));
    el("pdf-use").disabled = !ok;
    el("clip-status").textContent =
      match.length > maxPassage
        ? t(
            "请选择不超过 6000 个字符的片段。",
            "Select at most 6,000 characters.",
          )
        : match && !ok
          ? t(
              "本页没有完全匹配的原文，请保留一段连续文字。",
              "Keep one continuous passage from this page.",
            )
          : t(
              "第 " + current.page + " 页 · " + match.length + " 个字符",
              "Page " + current.page + " · " + match.length + " characters",
            );
  }
  clip.oninput = validate;
  el("clip-selection").onclick = () => {
    const selected = text.value
      .slice(text.selectionStart, text.selectionEnd)
      .trim();
    if (!selected) {
      message.textContent = t(
        "请先在左侧或上方的文字中选中原文。",
        "Select some source text first.",
      );
      return;
    }
    message.textContent = "";
    clip.value = selected;
    validate();
  };
  function sourceView(showImage) {
    text.hidden = showImage;
    image.hidden = !showImage;
    el("clip-selection").disabled = showImage || !text.value;
    el("pdf-view").textContent = showImage
      ? t("查看文字", "Show text")
      : t("查看原版面", "Show layout");
  }
  async function display(s, n, hit) {
    const active = operation(s);
    message.textContent = t("读取页面…", "Reading page…");
    el("pdf-use").disabled = true;
    try {
      const content = await pageText(s, n);
      if (!active()) return;
      s.page = n;
      page.value = n;
      text.value = content;
      text.setSelectionRange(0, 0);
      text.scrollTop = 0;
      sourceView(false);
      image.replaceChildren();
      el("pdf-prev").disabled = n === 1;
      el("pdf-next").disabled = n === s.doc.numPages;
      clip.value = content.length <= maxPassage ? content : "";
      message.textContent = !content
        ? t(
            "本页没有可提取文字。扫描件需要先做 OCR，可切换到原版面查看。",
            "No text on this page. Scans require OCR. Try the layout view.",
          )
        : content.length > maxPassage
          ? t(
              "本页较长，请选取需要的段落。",
              "Select a shorter passage on this long page.",
            )
          : "";
      validate();
      if (hit) {
        text.focus();
        text.setSelectionRange(hit.start, hit.end);
        message.textContent = t(
          "已定位匹配文字，可选取周围段落。",
          "Match selected. Extend it to include surrounding text.",
        );
      }
    } catch {
      if (active()) {
        if (!s.page) throw new Error("page");
        page.value = s.page;
        message.textContent = t(
          "读取失败，仍显示上一页内容。",
          "Page unavailable. Still showing the previous page.",
        );
        validate();
      }
    }
  }
  el("pdf-prev").onclick = () => display(current, current.page - 1);
  el("pdf-next").onclick = () => display(current, current.page + 1);
  page.onchange = () => {
    const n = page.valueAsNumber;
    if (
      Number.isInteger(n) &&
      n >= 1 &&
      n <= current.doc.numPages &&
      n !== current.page
    )
      display(current, n);
    else page.value = current.page;
  };
  page.onkeydown = (e) => {
    if (e.key === "Enter") page.blur();
  };
  el("pdf-view").onclick = async () => {
    const s = current,
      active = operation(s);
    if (!image.hidden) {
      sourceView(false);
      return;
    }
    message.textContent = t("还原版面…", "Rendering…");
    try {
      const p = await s.doc.getPage(s.page);
      if (!active()) return;
      const unit = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({
        scale: Math.min(2, 1900 / Math.max(unit.width, unit.height)),
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      s.render = p.render({ canvas, viewport });
      await s.render.promise;
      if (!active()) return;
      s.render = null;
      image.replaceChildren(canvas);
      sourceView(true);
      message.textContent = "";
    } catch {
      if (active())
        message.textContent = t(
          "无法还原版面，请核对原文件。",
          "Could not render the page. Check the original file.",
        );
    }
  };
  async function find() {
    const query = el("pdf-find").value.trim().toLowerCase();
    if (!query) return;
    const s = current,
      active = operation(s),
      start = s.page,
      offset = text.selectionEnd;
    try {
      for (let i = 0; i <= s.doc.numPages; i++) {
        const n = ((start - 1 + i) % s.doc.numPages) + 1;
        message.textContent = t(
          "正在搜索第 " + n + " 页…",
          "Searching page " + n + "…",
        );
        const content = await pageText(s, n);
        if (!active()) return;
        const pos = content.toLowerCase().indexOf(query, i === 0 ? offset : 0);
        if (pos !== -1) {
          if (n === s.page) {
            sourceView(false);
            text.focus();
            text.setSelectionRange(pos, pos + query.length);
            message.textContent = t("已定位匹配文字。", "Match selected.");
          } else await display(s, n, { start: pos, end: pos + query.length });
          return;
        }
      }
      message.textContent = t(
        "未找到匹配文字。",
        "No match in extractable text.",
      );
    } catch {
      if (active())
        message.textContent = t(
          "搜索中断，请换一页重试。",
          "Search interrupted. Try a different page.",
        );
    }
  }
  el("pdf-search").onclick = find;
  el("pdf-find").onkeydown = (e) => {
    if (e.key === "Enter") find();
  };
  el("pdf-use").onclick = () => {
    validate();
    if (el("pdf-use").disabled) return;
    const source = {
      quote: clip.value.trim(),
      location: current.name + " · PDF p. " + current.page,
    };
    const fields = current.fields;
    dialog.close();
    onClip(fields, source, fromEditor);
  };
}
