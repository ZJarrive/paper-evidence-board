# 研读札记 · Paper Evidence Board {{tag}}

## 本机运行

解压全部文件，在含有 `server.js` 的文件夹中打开终端。使用 Node.js 24 执行以下命令。此发行包已经包含 PDF.js 和网页资源，无需安装 npm 依赖。

```sh
node server.js
```

用浏览器打开 [本机文献库](http://127.0.0.1:4180/)，在终端按 Ctrl+C 可停止服务。请保留 dist 文件夹。点击「阅读 PDF → 试读示例 PDF」，搜索 `mean difference`，核对第 2 页两组得分，摘录后可追加到文献卡。扫描件需先做 OCR。

在[三篇虚构样例](http://127.0.0.1:4180/?demo=1)中试用检索问答、论文对比与引用图谱。点击「查看核对示例」仅展示预写练习。点击来源编号可回到原文。引文匹配后仍需检查时间、单位和推断。

打开[文献发现](http://127.0.0.1:4180/?demo=1&view=discover)，选择起点文献，查看本机按题名、标签和引用关系给出的推荐。点「试用检索词」填入 `retrieval practice memory`。确认关键词和可选的起始年份后，点「查找在线论文」或按回车，向 Crossref 提交这些字段，最多获取 10 条候选题录。样例库中在线题录仅供浏览，个人库可勾选后点「加入待读清单」。

进入[文献综述](http://127.0.0.1:4180/?demo=1&view=review)查看摘录与来源，或用[主题图谱](http://127.0.0.1:4180/?demo=1&view=topics)对照文献。向量模型已包含在发行包里，语义检索不需要 API 密钥。

打开[论文阅读报告](http://127.0.0.1:4180/?demo=1&view=report)。在「证据与贡献」点 S1、S2 对照第 7 天和第 30 天的原文。在「研究缺口」看 G1 需要回查哪些测量条件，再到「创新方案」看 G1 的验证设计与反驳条件。缺口只针对所选摘录，请核对全文并检索相关工作。用自己的文献时选 1–5 篇，每篇一段。更新读者核对记录后，可导出 Markdown 或打印版 HTML。

默认报告在本机按规则生成，不向模型发送内容。也可展开「分步使用其他模型」，自行提交每一步的提示词，再粘贴 JSON 回答进行核对。仅向可信服务提供有权分享的材料。

在[选题可行性](http://127.0.0.1:4180/?demo=1&view=report&plan=1)选择 G1，填写数据与授权、方法与判据、时间与资源、相关工作四项核对说明。可在面板内查找在线论文并记入 DOI，还需补充具体差异。可单独导出可行性 Markdown。

配置模型后，点「模型复核」会额外发起一次可能收费的请求。服务商将收到问题、所选方案与缺口、对应引文及编号、四项核对状态与说明和固定指令。请勿填写私密信息。模型提供风险提示、引文和下一步建议，由读者判断可行性。

打开[计划与写作](http://127.0.0.1:4180/?demo=1&view=report&write=1)，设置 4–52 周的进度，编辑实验设计、引言和方法。用 `[S1]` 回查原文。从「实验结果」导入表格，核对数据后再写讨论。可导出 Markdown 或 LaTeX。中文 LaTeX 请用 XeLaTeX 编译，需 xeCJK 和中文字体。

写作建议可粘贴 JSON 手动核对。配置模型后，也可点击发送一次可能收费的请求。模型收到问题、所选方案与缺口、对应引文和编号、语言及固定指令。核对说明与手写草稿留在本机。请核对引文、数字与适用条件后逐项采用。导出中保留模型辅助标记。

### 实验分析

[打开 24 行虚构样例](http://127.0.0.1:4180/?demo=1&view=lab)，或在自己的方案点「分析数据」。支持首行有列名的 UTF-8 CSV、TSV 和未加密 XLSX，最多 4 MB、1 万行、64 列。Excel 只列出可见工作表，读取底层数值，含隐藏行和筛选掉的行。选定列中的公式、日期、布尔和错误单元格需先核对并转换。

查看描述统计，选两组独立观测做 Welch 检验，或将同一对象的两次测量放在同一行做配对检验。核对排除行、单位和 B 减 A 的方向。可下载 SVG、PNG 和 Markdown。样例中两组变化值相差 −1.50 分，95% 置信区间为 [−2.28, −0.72]。结果草稿标记为待核对。

分析在本页完成，不调用模型。换页或刷新后需重新导入。确认写入后，项目保留统计摘要、设置、列名、组名、工作表名与文件指纹。替换前保存旧版本。请另存原文件，重新从方案进入并导入同一文件可复算。XLSX 解压组件的许可见 `dist/fflate-LICENSE.txt`。

### 科研项目与备份

1. 首次编辑后，项目自动保存在当前站点的浏览器存储中。看到「已保存在此浏览器」后，可刷新或到[科研项目](http://127.0.0.1:4180/?demo=1&view=projects)点「继续写作」。每个项目保留完整报告、所选摘录、题录要点和读者核对标记。各方案分别记录草稿、四阶段进度、可行性状态与说明。
2. 点「保存版本」记录当前进度。选定版本点「恢复」会先保存当前进度，再恢复全部方案。共保留最近 5 个版本。保存和恢复不调用模型。修改问题或换摘录后请生成新报告，原项目仍在列表里。删除文献卡不会删除项目，来源无法匹配时请回查原文。
3. 每个项目单独点「备份 JSON」。文件含所选摘录、核对说明、草稿和版本，请妥善保管。样例库与个人库分开，在对应库点「导入项目 JSON」会创建副本。保存失败时请先备份当前项目。若其他页面已修改项目，可点「另存副本」。

本机版和在线版使用各自的浏览器存储。迁移时请分别导出和导入文献库及项目 JSON。文献库备份含研究要点和引用记录，不含项目。项目文件不含整库数据或 API 密钥。两类备份均不含 PDF 和全文索引，请在「检索问答」中重新关联 PDF。

**可选模型**　若要直接调用模型，在启动前为本机进程配置 `DEEPSEEK_API_KEY`，或配置 `OPENAI_API_KEY` 与支持 JSON Chat Completions 的 `OPENAI_MODEL`。模型提示词包含问题、所选摘录和任务要求，阅读报告还包含来源编号与前序分析。点击「模型分析」后，同一模型分三步处理，完整一轮最多 3 次请求，可能收费。失败或停止时保留已通过检查的步骤，手动继续可能另计费。密钥只放在本机进程环境，不要写入文件。设置 `PAPER_AI=off` 可关闭直接调用。请勿将本机服务转发到公网。

## Local use

Extract the entire folder. With Node.js 24 installed, run `node server.js` in the extracted folder and open [your local library](http://127.0.0.1:4180/). The site and PDF.js are prebuilt. No npm install is needed. Use Ctrl+C to stop the server. Try the [three fictional papers](http://127.0.0.1:4180/?demo=1) to compare studies, review a worked example and explore a citation map. Verify conclusions manually.

The bundled Chinese BGE encoder, topic network and extractive reviews work without API keys. Model and runtime notices are in `dist/model/notices/` and `dist/model/tokenizers-license.txt`.

In [Discover](http://127.0.0.1:4180/?demo=1&view=discover), choose a starting paper for local title, tag and citation matches. **Try keywords** fills in `retrieval practice memory`. **Search Crossref** or Enter sends the displayed query and optional start year for up to ten records. You can browse online records in the demo. In your own library, select records and click **Save to library**.

Try the [reading report](http://127.0.0.1:4180/?demo=1&view=report). Follow S1 and S2 to check timing, then follow G1 from **Open questions** to **Proposals**. Verify the full papers and prior work. Choose one passage each from 1–5 papers, update the reader checklist and export Markdown or printable HTML. Local rules run without model calls. You can also copy prompts and check each JSON reply manually.

Check [proposal G1](http://127.0.0.1:4180/?demo=1&view=report&plan=1) for data access, methods, resources and prior work. Search Crossref within the panel, record a DOI and explain how the studies differ. Export feasibility notes separately as Markdown.

Optional model review sends the question, proposal, gap, corresponding quotes and IDs, four statuses and notes, and fixed instructions in one extra potentially billable request. Omit private details. Review the cited risks and suggested next steps before deciding whether to proceed.

Open [Plan & write](http://127.0.0.1:4180/?demo=1&view=report&write=1). Set a 4–52 week schedule and draft the experiment, introduction and methods. Type `[S1]` to cite an excerpt. Export Markdown or LaTeX for sharing. Compile Chinese with XeLaTeX, xeCJK and a CJK font.

Check a pasted JSON response or send one potentially billable request for writing suggestions. The provider receives the question, proposal, gap, relevant quotes and IDs, language and instructions. Checklist notes and edits stay local. Verify numbers and context before accepting suggestions. Exports identify model-assisted fields.

### Analyze experimental data

[Try the fictional study](http://127.0.0.1:4180/?demo=1&view=lab) or [open an empty analysis](http://127.0.0.1:4180/?view=lab). Choose a UTF-8 CSV, TSV or unencrypted XLSX file with unique headers, up to 4 MB, 10,000 observations and 64 columns. Visible worksheets include hidden and filtered rows. Verify underlying units and replace formulas, dates, booleans and errors in selected columns with checked values.

Inspect excluded rows. Summarize one column, compare independent groups with Welch’s t-test or pair measurements by row. Both comparisons use B minus A, 95% confidence intervals and two-sided p-values without multiplicity adjustment. In the [example](dist/recall-sample.csv), comparing changes between groups gives −1.50 points (95% CI [−2.28, −0.72]). The paired analysis across all participants answers a different question and estimates an average change of −0.42 points.

Export the chart as SVG or PNG and download a Markdown report. From **Plan & write**, choose **Analyze data**, verify the proposal and add the result to the draft. It appears in Markdown and LaTeX with a reminder to check the analysis. Replacing a result saves the prior version. Analysis runs locally without model calls. Navigation clears raw rows. Project backups retain summaries, settings, labels, worksheet name and a SHA-256 fingerprint. Reopen from that proposal and reimport the same file to reproduce the analysis.

### Research projects and backups

1. After your first edit, look for **Saved in this browser**. Reload or choose **Resume** in [Projects](http://127.0.0.1:4180/?demo=1&view=projects). The project keeps the report, selected passages, citation details and reader checks. Each proposal has its own draft, four phases, feasibility statuses and notes.
2. Use **Save version** before major edits. **Restore** saves current progress first, then restores all proposals. The last five versions are kept. Saving and restoring make no model calls. After changing the question or excerpts, generate a new report. Old projects remain available even after deleting a paper. Check the original if a saved passage no longer matches.
3. Choose **Back up JSON** for each project. Keep these files private. They include excerpts, check notes, drafts and versions. **Import project JSON** creates a copy in the matching sample or personal library. Back up the open project if a save fails. Use **Save a copy** after conflicting edits in another tab.

Data stays in this browser for the current site. Export separate library and project backups to move between the live site and the local app. Library backups exclude projects. Project files exclude the full library and API keys. Neither backup includes PDFs or indexes. Reconnect your PDFs after import.

Direct AI is optional. Before startup set `DEEPSEEK_API_KEY` or both `OPENAI_API_KEY` and `OPENAI_MODEL` in the process environment. **AI analysis** runs up to three potentially billable requests to the same model per report run. Prompts include your question, selected passages and IDs, task instructions and checked earlier steps. Share only authorized material. Resuming a stopped run may cost extra. Set `PAPER_AI=off` to disable direct requests. Do not expose the local server to the internet.

[使用说明 / Documentation](https://github.com/ZJarrive/paper-evidence-board/tree/{{tag}}#readme) · [反馈 / Feedback](https://github.com/ZJarrive/paper-evidence-board/issues/new/choose)

Project code is licensed under MIT. The prebuilt PDF.js components and accompanying license notices are in `dist/pdfjs/`.
