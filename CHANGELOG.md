# 更新记录 / Changelog

## v0.9.0

- [试用实验分析](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=lab)或[导入自己的表格](https://zjarrive.github.io/paper-evidence-board/?view=lab)。支持 UTF-8 CSV、TSV 和 Excel XLSX，按原始行号核对缺失值、无效数字和其他组。
- 比较独立两组或同一批对象的前后测，查看描述统计、平均差值、95% 置信区间与双侧 p 值。可下载 SVG、PNG 和 [Markdown 报告](https://github.com/ZJarrive/paper-evidence-board/blob/v0.9.0/docs/experiment.md)。
- 核对后将结果草稿写入指定方案。替换前自动保存版本。原始表格只在当前页面处理，复算时请重新导入源文件。统计分析无需 API 密钥。
- [Try the 24 fictional observations](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=lab). Inspect exclusions, compare independent groups with Welch’s test or analyze paired measurements. Download interval plots and a Markdown report. Attach a summary to a proposal and reimport the original file to check reproducibility.
- Extract the prebuilt ZIP and run `node server.js` with Node.js 24. See the [English guide](https://github.com/ZJarrive/paper-evidence-board/tree/v0.9.0#english).

## v0.8.0

- 在[计划与写作](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1)中编辑 G1，首次修改自动保存到当前浏览器。到[科研项目](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=projects)继续写作。每份完整报告保留原文和题录、读者核对标记，以及各方案的草稿、四阶段进度和可行性核对说明。
- 支持保存和恢复最近 5 个版本。恢复前会先保存当前进度。修改问题或更换摘录后可另建报告，原项目仍可打开。文献库有变化时请按提示回查原文。
- 项目与文献库分别备份。每个项目导出一份 JSON，在对应的样例库或个人库导入为副本。文件含摘录、草稿、核对说明和版本，请妥善保管。保存和恢复不会调用模型。
- [Edit a study plan](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1) and resume it from [Projects](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=projects). The first edit starts browser autosave. Track four phases per proposal, save up to five versions and restore all drafts and checks without additional model calls. Back up each project separately from the library. Imports create independent copies.
- Extract the prebuilt ZIP and run `node server.js` with Node.js 24. See the [English guide](https://github.com/ZJarrive/paper-evidence-board/tree/v0.8.0#english).

## v0.7.0

- [试写研究计划](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1)。从阅读报告选择方案，生成 4–52 周的四阶段进度，编辑样本与授权、对照条件、主要指标、分析方法、引言和方法。每个方案单独保留本页草稿。
- 用 `[S1]` 等编号回查原文。导出带可行性状态和出处的 Markdown 或 LaTeX。请在离开报告或刷新前导出。结果和讨论留待取得数据后填写。
- 写作建议支持手动粘贴与本机直连。每次直连发送一次可能收费的请求，包含问题、所选方案与缺口、对应引文和编号、语言及指令。手写内容与核对说明留在本机。核对引文、数字和适用条件后逐项采用。
- [Plan a pilot and draft an introduction and methods](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1). Export Markdown or XeLaTeX with linked excerpts before leaving the report. Verify quotations and numbers before accepting suggestions. Each optional direct writing request may incur charges. Edits and checklist notes stay local.
- Extract the prebuilt ZIP and run `node server.js` with Node.js 24. See the [English guide](https://github.com/ZJarrive/paper-evidence-board/tree/v0.7.0#english).

## v0.6.0

- [文献发现](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=discover)按题名、标签和引用关系在库内推荐论文。主动检索时才会向 Crossref 发送检索词和所填年份，最多取 10 条候选题录。样例仅浏览，个人库勾选后可导入。
- [选题可行性](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&plan=1)可按方案记录数据授权、方法判据、时间资源与相关工作。可检索并记入 DOI，补充差异说明，单独导出 Markdown。
- 可选「模型复核」每次额外发送一次请求，可能收费。问题、方案、缺口、相关引文及编号、四项状态与说明会随指令发送给模型服务商。请先去除隐私信息，由读者判断是否开展试验。
- Discover related work locally or request up to ten Crossref records. Record feasibility checks for a proposal and export Markdown. Optional model review sends the proposal, evidence and checklist notes in one additional potentially billable call. The reader decides whether to proceed.
- Extract the prebuilt ZIP and run `node server.js` with Node.js 24. See the [English guide](https://github.com/ZJarrive/paper-evidence-board/tree/v0.6.0#english).

## v0.5.0

- 用[三篇虚构论文](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report)试读报告。点 S1、S2 核对测量时间，沿 G1 从研究缺口查到验证方案。每份报告可选 1–5 篇文献，每篇一段，也可从检索或综述带入所选原文。
- 本机规则分析无需密钥。也可分步粘贴模型回答，或在配置了模型的本机版点击模型分析。同一模型按三个角色顺序处理，完整一轮最多 3 次请求，可能收费。后续请求包含前序分析。校验失败时停止，保留通过校验的步骤。
- 三步完成后，可导出带原文出处与读者核对记录的 Markdown 和打印版 HTML。缺口限于所选摘录，需核对全文和相关工作后再判断创新性。
- [Try a reading report](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report) to trace evidence, review open questions and design follow-up studies. Export Markdown or printable HTML. Local rules need no key. Optional direct analysis uses up to three potentially billable requests per run and includes prior steps. Check interpretations against the full papers.
- Extract the prebuilt ZIP and run `node server.js` with Node.js 24. See the [English guide](https://github.com/ZJarrive/paper-evidence-board/tree/v0.5.0#english).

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
