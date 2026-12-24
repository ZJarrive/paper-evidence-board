import { make, t } from "./locale.js";
import { getDoi } from "./references.js";
import { extractDocument } from "./reader.js";
import {
  indexedIds,
  removeDocument,
  storeDocument,
  readDocument,
} from "./index-store.js";
import { button, select, paperChoices, row, status } from "./research-ui.js";

export function indexPanel(papers, signal, invalidate) {
  const details = make("details", undefined, "index-panel");
  const summary = make("summary", t("管理本机 PDF 索引", "Local PDF indexes"));
  const picker = select(
    t("关联文献", "Link to paper"),
    "index-paper",
    paperChoices(papers),
  );
  const file = make("input");
  file.type = "file";
  file.id = "index-file";
  file.accept = ".pdf,application/pdf";
  file.hidden = true;
  const choose = button(
    t("选择 PDF 建立索引", "Index PDF"),
    () => file.click(),
    "secondary",
    "index-choose",
  );
  const remove = button(
    t("移除索引", "Clear index"),
    () => change(null),
    "text-action",
    "index-remove",
  );
  const feedback = status(),
    meta = status();
  feedback.id = "index-status";
  let keys = new Set();
  function busy(value) {
    picker.disabled = choose.disabled = remove.disabled = value;
  }
  async function describeIndex() {
    const id = picker.value;
    const key = papers.find((p) => p.id === id)?.indexKey;
    meta.textContent = "";
    remove.hidden = !keys.has(key);
    if (remove.hidden) return;
    try {
      const doc = await readDocument(key);
      if (doc && id === picker.value)
        meta.textContent =
          doc.name +
          " · " +
          doc.pages.length +
          t(
            " 页 · 重新选择会替换此索引",
            " pages · Choosing another file replaces this index",
          );
    } catch {
      meta.textContent = t(
        "无法访问本机索引。",
        "Cannot read the local index.",
      );
    }
  }
  async function update() {
    busy(true);
    try {
      keys = new Set(await indexedIds());
      const count = papers.filter((p) => keys.has(p.indexKey)).length;
      summary.textContent =
        t("管理本机 PDF 索引", "Local PDF indexes") +
        " · " +
        count +
        " / " +
        papers.length;
      await describeIndex();
      busy(false);
    } catch {
      feedback.textContent = t(
        "本机存储不可用，仍可检索摘录。",
        "Storage unavailable. You can still search saved excerpts.",
      );
    }
  }
  async function change(pdf) {
    const paper = papers.find((p) => p.id === picker.value);
    if (!paper || signal.aborted || picker.disabled) return;
    const id = paper.indexKey;
    busy(true);
    feedback.textContent = t("处理中…", "Working…");
    try {
      if (pdf) {
        const result = await extractDocument(pdf, signal, (n, total) => {
          feedback.textContent =
            t("正在提取第 ", "Reading page ") + n + " / " + total;
        });
        signal.throwIfAborted();
        const doi = getDoi(paper.link);
        if (doi && result.doi && doi !== result.doi)
          throw new Error("mismatch");
        await storeDocument({ ...result, id, cardDoi: doi });
        feedback.textContent = t(
          "索引已保存，请核对文献和文件是否对应。",
          "Index saved. Check that the file matches the card.",
        );
      } else {
        await removeDocument(id);
        feedback.textContent = t("本机索引已清除。", "Local index cleared.");
      }
      if (!signal.aborted) invalidate();
    } catch (e) {
      if (signal.aborted) return;
      const msg = {
        size: t(
          "文件过大，限 50 MB、500 页和 150 万字。",
          "Limit: 50 MB, 500 pages and 1.5 million characters.",
        ),
        ocr: t(
          "没有可提取的文本，请先进行 OCR。",
          "No selectable text. Run OCR first.",
        ),
        mismatch: t(
          "PDF 首页 DOI 与文献卡不符，未更新。",
          "The first-page DOI differs from the card. Index unchanged.",
        ),
      };
      feedback.textContent = Object.hasOwn(msg, e.message)
        ? msg[e.message]
        : t(
            "操作失败，请检查文件或浏览器空间。",
            "Check the PDF and browser storage.",
          );
    } finally {
      file.value = "";
      if (!signal.aborted) await update();
    }
  }
  picker.onchange = () => {
    feedback.textContent = "";
    describeIndex();
  };
  file.onchange = () => {
    if (file.files[0]) change(file.files[0]);
  };
  details.append(
    summary,
    make(
      "p",
      t(
        "选择已有文献卡和对应 PDF。仅在本机保存各页文本，不上传文件，也不写入 JSON 备份。扫描件请先进行 OCR。",
        "Choose a card and its PDF. Page text stays in this browser, outside JSON backups. Files are never uploaded. Scans require OCR.",
      ),
      "help",
    ),
    row(picker, file, choose, remove),
    meta,
    feedback,
  );
  update();
  return details;
}
