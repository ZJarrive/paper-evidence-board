# 更新记录 / Changelog

## v0.4.0

- [混合检索](https://zjarrive.github.io/paper-evidence-board/?demo=1)结合关键词和本机 BGE 向量。试搜「一周后正确率」，定位写着「第 7 天」的原文。初次向量检索加载约 39 MB，默认关键词无需加载模型。
- [文献综述](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=review)支持 2–5 篇文献、本机原句抽取、可选模型综合分析、逐段核对与 Markdown 导出。引文命中后请自行复核结论。
- [主题图谱](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=topics)支持从主题查看文献、原文和相关标签，区分标签共现与引用关系。
- Download the prebuilt ZIP, extract it and run `node server.js` with Node.js 24. It includes the local search model and PDF reader. See the [English guide](https://github.com/ZJarrive/paper-evidence-board/tree/v0.4.0#english). Back up your cards as v1 JSON before switching browsers or sites.

## v0.3.0

- [打开三篇虚构论文](https://zjarrive.github.io/paper-evidence-board/?demo=1)，在本机检索原文、查看预写练习并跳转到每条引文。可选 PDF 页文本索引，个人笔记和草稿不参与检索。
- [论文对比](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=compare)支持 2–4 篇文献与 Markdown 导出。[引用图谱](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=map)支持手动标注与逐条确认 Crossref 匹配。
- 跨论文问答每次可选 1–5 段证据。逐条核对引文后仍需人工检查推断和局限。在线版支持手动核对，本机版可选直接调用模型。
- 继续支持 v1 JSON 备份。研究要点和引用关系可迁移，PDF 文件和本机索引需自行保留或重建。下载下方预构建 ZIP，用 Node.js 24 运行 `node server.js`。
- Compare papers, explore citation links, and ask questions with passage-level citations. The fictional demo requires no API key. The portable ZIP includes the site and PDF.js. See the [English guide](https://github.com/ZJarrive/paper-evidence-board/tree/v0.3.0#english) for setup.

## v0.2.0

- 用[两页示例](https://zjarrive.github.io/paper-evidence-board/sample.pdf)练习跨页查找、原版面核对和多段摘录。PDF 在浏览器里解析。
- AI 辅助阅读会核对原文引句，草稿由读者决定是否追加。在线版支持复制提示词和粘贴结果，本机版可选用 DeepSeek 或 OpenAI。
- 增加 Zotero 公开库与本机只读导入、CSL JSON 题录交换、中英文界面切换。兼容 v1 备份。
- Read PDFs locally, compare passages with the original layout and check AI citations. Import references from Zotero and switch between Chinese and English.
- [在线体验 / Live demo](https://zjarrive.github.io/paper-evidence-board/) · [配置与说明 / Setup](https://github.com/ZJarrive/paper-evidence-board#readme)

## v0.1.0

- 支持导入 BibTeX 文件或粘贴条目，预览重复项和格式问题后再保存。
- 支持通过 DOI 从 Crossref 补全空白字段。重复文献和本地保存失败会在保存前提示。
- Import BibTeX with duplicate detection, request Crossref metadata by DOI, and keep existing notes intact.
- [在线演示 / Live demo](https://zjarrive.github.io/paper-evidence-board/)
