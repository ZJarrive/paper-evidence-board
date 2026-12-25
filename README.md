# 研读札记 · Paper Evidence Board

[![CI](https://github.com/ZJarrive/paper-evidence-board/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ZJarrive/paper-evidence-board/actions/workflows/ci.yml) · [在线使用 / Live demo](https://zjarrive.github.io/paper-evidence-board/) · [反馈 / Issues](https://github.com/ZJarrive/paper-evidence-board/issues/new/choose) · [版本记录 / Releases](https://github.com/ZJarrive/paper-evidence-board/releases) · [English](#english)

把论文里的每一条判断连回原句和页码。直接在浏览器中打开 PDF，收集多段摘录，比较模型回答和原文，再决定哪些内容进入笔记。无需注册。点击 **English** 切换界面。

[试用三篇虚构论文](https://zjarrive.github.io/paper-evidence-board/?demo=1) · [查看对比表](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=compare) · [探索引用图谱](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=map) · [下载本机版 v0.9.0](https://github.com/ZJarrive/paper-evidence-board/releases/download/v0.9.0/paper-evidence-board-v0.9.0.zip)

## 从实验表格到结果草稿

[用 24 条虚构记录试算](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=lab) · [导入自己的数据](https://zjarrive.github.io/paper-evidence-board/?view=lab) · [样例 CSV](recall-sample.csv) · [结果报告](docs/experiment.md) · [区间图](docs/experiment.svg)

![实验分析页展示两组分数变化、均值差和 95% 置信区间](docs/experiment.png)

1. 在侧栏打开 **实验分析**，或从 **计划与写作 → 实验结果 → 分析数据** 进入当前方案。导入 UTF-8 CSV、TSV 或未加密的 Excel `.xlsx`，首行使用不重复的列名。文件上限 4 MB、1 万条观测、64 列。旧版 `.xls` 请先另存为 `.xlsx`。
2. 选择工作表、分析方法和列。**描述统计** 给出样本量、均值、样本标准差、中位数和范围。**Welch 独立样本 t 检验** 比较不同对象构成的两组。**配对 t 检验** 要求同一对象的两次测量在同一行。两种检验都按 **B 减 A** 计算，报告 95% 置信区间和双侧 p 值。[NIST 检验说明](https://www.itl.nist.gov/div898/handbook/eda/section3/eda353.htm)
3. 展开 **核对原始行与排除原因**，按行号检查缺失、无效数字和其他组。空白行跳过，缺失项不补零。确认适用条件、单位和异常值。样本不足或标准误为零时不输出 p 值。未做多重比较校正，分组差异本身不能说明因果。
4. 下载 SVG、PNG 或 Markdown。核对项目、方案和方向后点 **写入结果草稿**。项目预览、Markdown 和 LaTeX 都会标记 **待核对**。替换前自动保存旧版本。讨论部分留给作者填写。

**样例中的两个问题。** 每组 12 人，每人各测两次，变化值等于第 30 天减第 7 天。比较两组变化值时，检索练习组减重读组为 −1.50 分，95% 置信区间为 [−2.28, −0.72]，p = 0.0007。改选配对检验会合并两组，估计全部 24 人的平均变化，结果为 −0.42 分，p = 0.0961。后者无法回答两组的变化是否不同。所有记录均为虚构教学数据。

**Excel 与复算。** 仅显示可见工作表，隐藏行与筛选掉的行仍参与计算。数值采用底层存储值，例如百分数 35% 读作 0.35。所选列含公式、日期、布尔值或错误单元格时，请先核实并转换成普通数值。工作簿另有解压体积和单元格数量限制，遇到限制可精简表格或导出 CSV。XLSX 解压使用 [fflate](https://github.com/101arrowz/fflate)（MIT）。

计算在浏览器内完成，无需模型。换页或刷新会清除原表。确认写入后，项目和版本保存统计摘要、分析设置、列名、组名、工作表名和文件 SHA-256。分享前请检查这些内容是否敏感。保留原文件，从方案重新进入分析并导入相同文件，系统会恢复选列并对照复算结果。

## 保存科研项目，接着上次的进度写

1. 打开[虚构论文的写作样例](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1)。在 **计划与写作** 中修改 G1 的引言，勾选已完成的阶段。首次编辑会自动保存项目。看到 **已保存在此浏览器** 后，刷新页面即可继续。
2. 到[科研项目](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=projects)按项目名、研究问题或论文题名查找，点 **继续写作**。一份完整报告对应一个项目，包含读者核对标记和全部方案。样例中的 G1、G2、G3 各有独立草稿、四个阶段的进度、可行性状态与核对说明。
3. 改动实验设计前点 **保存版本**。选中旧版本点 **恢复**，会同时恢复该项目所有方案的草稿、进度和核对记录。恢复前系统会先把当前进度存为一个版本。共保留最近 5 个版本，自动保存日常编辑不占版本名额。

![科研项目列表中的方案、进度与版本](docs/projects.png)

项目在当前站点和浏览器的 `localStorage` 中保存，样例与个人项目分开。保存、重开和恢复版本都不会调用模型。项目保留生成报告时选中的原文片段和题录要点。删除文献卡不会删除项目。若题录或原文与当前库无法匹配，请按提示回查原论文。

**换设备前分别备份文献库和项目。** 在科研项目中逐个点 **备份 JSON**。每个文件含所选摘录、报告、核对说明、草稿和版本，请妥善保管。项目文件不含 PDF、整库数据或 API 密钥。在目标站点切换到对应的样例库或个人库，点 **导入项目 JSON**，得到独立副本。单个导入文件上限为 4 MB。文献库 JSON 不含科研项目。

如显示 **未保存**，先在当前报告中点 **备份 JSON**，再检查站点存储权限和可用空间。若其他标签页已修改或删除项目，可点 **另存副本** 保留本页编辑。

## 从研究缺口到实验计划

[打开 G1 写作样例](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1) · [阅读 Markdown](docs/study-plan.md) · [查看 LaTeX 源文件](docs/study-plan.tex)

第 7 天和第 30 天的分数来自两篇论文。能据此判断同一批学习者的成绩如何变化吗？点击预览里的 **S1**、**S2** 回查原文。先核对随访对象、任务和评分条件，再决定如何设计后续实验。

1. 在阅读报告中点击 **计划与写作 ↓**。每个方案都有独立草稿。默认安排 8 周，输入 4–52 之间的整数可重新分配四个阶段。
2. 填写样本和授权范围，明确对照、主要指标与分析方法。编辑引言和方法时可用 `[S1]` 指向原文。找不到编号或位置时请先核对。取得数据后可从 **实验结果** 进入分析，核实结果再写讨论。
3. 需要排版或分享时导出 Markdown 或 LaTeX。两种格式均保留可行性状态、原文及定位，省略核对说明。请用 XeLaTeX 编译 `.tex` 文件。中文需要 xeCJK 和微软雅黑、宋体、Noto CJK 或 Fandol 字体。

![虚构样例的四阶段研究计划、实验设计与文稿预览](docs/writing.png)

**可选写作建议**　展开「获取实验设计与写作建议」可复制提示词，粘贴模型返回的 JSON 进行核对。配置好模型的本机版也可直接发送。每次点击会发起一次可能收费的请求，仅发送问题、所选方案与缺口、对应引文及编号、语言和固定指令。手写草稿和可行性核对说明留在本机。

系统检查所引文字能否在对应摘录中找到，提示建议中未出现在该引文里的阿拉伯数字。数字相同也需核对单位、样本与上下文。每项建议需手动采用，采用后可恢复原文。继续手写修改会关闭该项恢复按钮，避免覆盖新内容。导出时标注使用过模型建议的字段。

## 找到相关工作，核对选题可行性

[文献发现](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=discover) · [试评方案 G1](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&plan=1) · [查看可行性记录样例](docs/feasibility.md)

1. 选择起点文献，看看库内推荐的理由。题名、标签命中和直接引用关系都在浏览器中匹配。点 **试用检索词** 填入 `retrieval practice memory`，可自行修改并填写起始年份。
2. 点 **查找在线论文** 或按回车才会向 Crossref 发送框内检索词和所填年份，最多返回 10 条候选题录。请勿输入私密信息。样例模式下，在线题录仅供浏览。使用个人库时，勾选所需条目并点 **加入待读清单**，保存题名、作者、年份和 DOI。引用前请查阅原文。
3. 完成阅读报告后，在 **选题可行性** 里选择 G1 等方案，逐项记录数据与授权、方法与判据、时间与资源、相关工作的核对依据。可在面板中检索 Crossref，点 **将 DOI 记入核对说明**，再补充与现有研究的具体差异。仅有 DOI 时仍待核对。四项依据齐备后可先做小规模试验。要单独查看核对说明和下一步行动，可导出可行性 Markdown。

配置了模型的本机版可点 **模型复核**，每次额外发起一次可能收费的请求。服务商会收到研究问题、所选方案及缺口、相关引文及编号、四项状态与说明和固定指令。请先移除隐私信息。模型结合引文提示风险、下一步行动和暂停条件，可行性由读者判断。

![按起点文献查看相关工作和推荐依据](docs/discover.png)

## 论文阅读报告

[打开三篇虚构论文的阅读报告](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report) · [查看导出的 Markdown](docs/reading-report.md) · [反馈阅读体验](https://github.com/ZJarrive/paper-evidence-board/issues/new?template=feedback.yml)

第 7 天检索练习组平均多答对 2 题，第 30 天两组得分相同。能据此断定练习的优势随时间消失吗？打开样例，跟着本机报告核对这条推断。

1. **证据与贡献**　点 S1、S2 回看两篇论文的原句。再点 S3，第 8 页的摘录报告了概念迁移成绩，未说明测验间隔。
2. **研究缺口**　查看 G1 的回查步骤。要解释分差变化，先核实两次测验是否追踪同一批人。再检查任务、满分和不确定性。摘录中的缺失信息需要回查全文。
3. **创新方案**　找到对应的 G1，查看如何在同一批样本上安排多次测量，以及什么结果会削弱假设。方案是否有新意，还需检索相关工作。

用自己的文献时，选择 1–5 篇，每篇一段。也可以从检索结果点 **分析并生成阅读报告**，或从综述点 **生成阅读报告**，沿用问题和所选原文。三步完成后，展开 **读者核对记录**，按实际进度勾选，下载带出处和核对状态的 Markdown 或打印版 HTML。修改问题或更换摘录后请生成新报告，已保存的旧项目仍可在 **科研项目** 中打开。

| 分析方式 | 数据与费用 |
| --- | --- |
| 本机规则分析 | 默认在浏览器中选取原句，按时间、满分和不确定性等文字标记提示回查方向。无需密钥，不发送摘录。规则可能漏掉其他写法。 |
| 分步使用其他模型 | 在线版和本机版均可复制本步提示词，自行提交给可信服务，将 JSON 回答粘回后点击 **核对本步**。 |
| 模型分析 | 配置模型的本机版可用。点击后由同一模型依次提取证据、审查缺口、提出方案，完整一轮最多 3 次请求，可能收费。失败或停止后保留已通过检查的步骤，需手动继续，重新请求可能另计费。 |

两种模型方式的提示词都含问题、所选原文及编号、语言和任务要求，后续步骤还包含已通过检查的前序分析。仅提交有权分享的内容。程序检查逐篇引文匹配、来源编号和方案与缺口的对应关系。即使全部通过，仍须自行判断推断是否成立。

![阅读报告中的原文证据与三步分析](docs/report.png)

## 从检索到综述

[试用本机向量检索](https://zjarrive.github.io/paper-evidence-board/?demo=1) · [查看综述](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=review) · [探索主题图谱](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=topics)

1. 在样例库点击 **试搜「一周后正确率」**。第 4 页原文写的是「第 7 天」和「平均答对 8 题」。切换关键词和混合检索，对照这两种表述的召回结果。相似度用于排序，无法判定事实真伪。
2. 打开 **文献综述**，或在检索结果中勾选来自不同论文的 2–5 段原文后点 **用所选原文写综述**。本机模式会根据主题词和多篇文献共享的词选取原句。选中 S1、S2 等编号即可定位出处。时间提示只识别「第 N 天」和英文「day N」，请检查上下文。
3. 需要分析共识与差异时，展开 **使用其他模型生成综述**，或在配置了模型的本机版点击发送。只发送主题、所选片段及编号、语言和固定指令。系统检查每段引文、全部来源覆盖和跨篇引用。未通过检查的模型草稿不可导出。核实研究条件、数字与推断后再使用 Markdown 草稿。
4. 打开 **知识图谱 → 主题关联**，选择「记忆」、点击论文查看摘录，或选择「词汇」查看共同标注的两篇论文。点击 **对比该主题论文** 进入对比表。标签连线仅表示同卡共现。直接引用需在引用关系页确认。

![本机抽取的综述草稿、出处与待核对时间](docs/review-zh.png)

### 检索方式与边界

| 方式 | 检索范围 |
| --- | --- |
| 关键词 | 默认 BM25。无需加载向量模型，适合术语和编号。 |
| 语义 | 在浏览器内用中文 BGE 模型提取 512 维向量。对不超过 160 段原文计算余弦相似度，保留分值至少 0.50 的候选。超过范围会提示并退回关键词，可用标签缩小范围。 |
| 混合 | 采用倒数排名融合（RRF，常数 60）。小文献库分别检索关键词和语义。超过 160 段时，从关键词命中中优先选取不同文献的最多 160 段，再做混合排序。 |

选择向量检索后，首次使用从本站加载约 39 MB 的模型、分词器和运行库。本机 ZIP 已包含这些资源。计算在 Web Worker 中完成，查询和原文不发给模型托管站点。向量只在当前检索工作区暂存。浏览器缺少相关 WebAssembly 支持或资源加载失败时会显示降级提示。模型主要适合中文，英文和跨语言查询建议同时尝试关键词。

## 用三篇论文核对一个问题

打开[样例库](https://zjarrive.github.io/paper-evidence-board/?demo=1)，看一看检索练习和重读的成绩差异。样例均为虚构，不写入个人文献库，也不自动调用付费模型。

1. **检索问答** 会先列出三段原文。选 **查看核对示例** 阅读预写的练习答案。点击来源编号，跳回高亮的原句。修改问题、标签或所选片段会清空旧回答。
2. **论文对比** 可以并排查看 2–4 篇文献，区分研究问题、方法、发现、局限、原文和个人笔记，导出 Markdown 表格。使用个人文献时可点 **编辑要点** 补充缺项。
3. **知识图谱 → 引用关系** 以一篇论文为中心，箭头指向被引文献。点击相邻论文切换视角。个人文献库中可手动标注编号或页码，也可通过 Crossref 查找 DOI 匹配，逐条确认后保存。

**核对练习**　前两篇词汇测验分别在第 7 天和第 30 天进行。第三篇只给出概念迁移测验的分数，满分也不同。一次模型联调将三篇概括成三个不同时间点。三处引文都能找到，第三个时间点却没有出处。检查结论和局限时，逐项回看时间、分母、任务和人群。

<details>
<summary>在自己的文献库使用检索增强问答（RAG）</summary>

- **证据范围**　先保存带页码的原文摘录。若要检索全文，进入 **检索问答 → 管理本机 PDF 索引**，选择文献卡及对应 PDF。每张卡可关联一份文件。仅缓存各页文本和索引信息到浏览器 IndexedDB，支持移除或替换。若能提取首页 DOI，系统会检查是否与卡片 DOI 冲突。请自行复核文件对应关系。
- **本机检索**　可按标签缩小范围。后台线程用中文相邻双字和英文词做 BM25 关键词检索，按页或摘录切分成至多 760 个字符的片段。优先展示不同论文的命中，最多显示 10 段。没有匹配时尝试原文中的术语。笔记、结构化要点和模型草稿不参与检索。手动录入的摘录仍需自行核对出处。
- **提问与核对**　勾选 1–5 段。在线版可复制提示词，粘贴模型 JSON 后核对。本机版可直接发送。每条结论至少需要一处与所选编号和文字一致的引文。缺失、错配或证据不足会拦截整份草稿。草稿可导出为含出处的 Markdown，保留待核对标记。
- **备份**　文献卡、研究要点和引用记录随文献库 v1 JSON 一同备份。科研项目需逐个备份。PDF 文件和全文索引不随备份迁移。删除文献卡或更换 DOI 会清除其全文索引。单份索引上限为 50 MB、500 页、150 万个字符。浏览器可用空间也会限制保存。

</details>

![横向对照研究设计、发现、局限和出处](docs/research-table.png)

![示例 PDF 第 2 页的原始版面与摘录](docs/reader-zh.png)

## 用两页示例试读

1. 打开[在线版](https://zjarrive.github.io/paper-evidence-board/)，选择 **阅读 PDF → 试读示例 PDF**。这是一份虚构教学材料，页面中的分数只用于练习。
2. 搜索 `mean difference` 跳转到第 2 页。选中包含两组分数的整段文字，点 **使用选中原文**，再切换 **查看原版面** 核对图表。
3. 点 **加入文献卡草稿**，检查题名、DOI 和页码。继续点击 **从 PDF 摘录** 可以在保存前加入更多证据。
4. 点 **AI 辅助阅读**，提出问题，例如「两组差几分？这个结果能支持一个月后的结论吗？」复核草稿后点 **追加到读后笔记**，最后 **保存文献卡**。

每次摘录须来自同一页的一段连续文字，最多 6,000 个字符。普通阅读时原文件仅在当前会话内使用，保存后保留摘录、文件名和 PDF 顺序页码。文件大小上限为 50 MB。加密 PDF 请先解锁，纯扫描件请先做 OCR。分栏、公式和页眉可能干扰文字顺序，请对照原版面。PDF 页码可能与印刷页码不同。

## 有出处的 AI 草稿

- **在线版**支持复制提示词。在自己选择的 AI 工具中提交，再把 JSON 回答粘回来，点击 **核对引文**。网页不会自动发送摘录，也无需填写 API 密钥。
- **本机版**配置模型后可直接提问。单段问答发送选中摘录、问题、回答语言和固定指令。阅读报告还会发送来源编号和前序分析。不会携带 PDF 文件、其他文献或已有笔记。模型服务可能收费，请仅提交有权分享的材料。
- 系统核对引文是否为摘录中的连续片段，比较时合并空白字符。引文缺失、文字不符或模型判断证据不足时，无法追加草稿。匹配成功只说明这段文字存在。回答是否准确、结论是否成立仍需读者判断。追加后保留「待核对」标记。

<details>
<summary>不用调用模型，练习核对引文</summary>

用示例 PDF 的完整第 2 页建立草稿，打开「AI 辅助阅读 → 使用其他 AI 工具」，将以下示例粘入 JSON 框。再把引文中的 8 改为 9，观察校验如何提示。

```json
{
  "supported": true,
  "answer": "两组一周后测验的平均分相差 2 分。",
  "quote": "The retrieval group averaged 8 out of 10. The rereading group averaged 6 out of 10.",
  "limitation": "数据没有覆盖一个月后的表现。"
}
```
</details>

## 与 Zotero 交换题录

| 来源 | 用法 |
| --- | --- |
| 私人文献库 | 在 Zotero 导出 CSL JSON，选择 **Zotero → CSL JSON 文件**。单次最多 5,000 条、10 MB。 |
| 公开个人库或群组库 | 输入库的数字 ID，每次读取 25 条。可用 [Zotero API 文档](https://www.zotero.org/support/dev/web_api/v3/basics) 里的个人库 `475425` 试读。 |
| 本机桌面端 | 使用下方本机版，在 Zotero 高级设置中启用[本机 API](https://www.zotero.org/support/dev/web_api/v3/local_api)，再选 **本机 Zotero 桌面端**。 |
| 导出 | **导出 CSL JSON** 用于交换题录，保留部分期刊、卷期、页码和作者信息。个人摘录及读后笔记使用 JSON 备份或 Markdown 导出。 |

读取后先预览、勾选再确认。相同 Zotero 库和条目编号、相同 DOI 或缺少 DOI 时相同标题与年份的文献会标记为重复。此功能只读，不回写 Zotero，不下载附件，也不自动同步。

## BibTeX 与 Crossref

1. 点击「新建文献卡」，输入 `10.1038/nature14539`，点击「补全信息」。核对题名、作者和年份，保存文献卡。
2. 选「编辑」添加原文摘录，标注页码或段落，在笔记里写下自己的理解。
3. 点击「导入 BibTeX」，把下面的条目粘进去，点击「预览条目」。第一条与刚才的卡片具有相同 DOI，会提示跳过。确认导入后可以继续补充第二篇的笔记。

```bibtex
@article{lecun2015,
  title = {Deep learning},
  author = {LeCun, Yann and Bengio, Yoshua and Hinton, Geoffrey},
  year = {2015},
  doi = {10.1038/nature14539}
}
@inproceedings{vaswani2017,
  title = {Attention Is All You Need},
  year = {2017},
  url = {https://arxiv.org/abs/1706.03762}
}
```

## 导入规则与数据保存

- 支持 UTF-8 BibTeX 文件与粘贴文本。提取标题、作者、年份、DOI、URL 和关键词。常用的花括号、双引号、数字和嵌套标题均可解析。含有未展开的字符串宏、缺少标题或格式异常的条目请在预览中检查，复杂 LaTeX 命令可能保留原样。
- 两条记录都有 DOI 时比较规范化后的 DOI。否则以规范化标题和相同的非空年份检查重复。批量导入跳过可能重复的条目，手动建立卡片时可以选择单独保存。
- 点击「补全信息」或「查找 Crossref 引用」会向 [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) 查询当前 DOI。补全只填空白字段。可用 `10.1038/nature14539` 和 `10.1038/323533a0` 建立两张卡，选择前者为中心文献，查找后者。元数据可能不完整，没有匹配时可以手动记录。已关联文献的 DOI 发生变化时，图谱会提示复核。
- 卡片保存在当前浏览器的本地存储中。换浏览器或清理数据前请下载文献库 JSON 和每个项目的 JSON。导入文献库时按记录编号合并，保留更新时间较晚的记录。导入科研项目时创建副本。Markdown 用于阅读和写作。

## 本地运行与测试 / Run and test

从源码首次构建会下载固定版本的 [BGE 中文小模型](https://huggingface.co/BAAI/bge-small-zh-v1.5)的 [ONNX 转换文件](https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781)。构建脚本校验 SHA-256 后缓存到 `.model-cache/`。运行依赖和声明见[第三方组件](third-party/README.md)。如无法下载模型，可直接使用预构建 ZIP。

使用 Node.js 24。下载上方的预构建 ZIP 后，解压并在含有 `server.js` 的目录运行 `node server.js`。如需从源码运行，在仓库根目录执行以下命令。打开 [http://127.0.0.1:4180/](http://127.0.0.1:4180/)。在线版和本机版的浏览器存储相互独立，迁移时请分别导入文献库和项目备份。

```sh
npm ci
npm start
```

**可选模型设置**　启动前在本机进程环境中设置以下任意一组变量。不要把密钥写进源代码、静态网页、截图、问题报告或仓库。使用本机版不要求配置模型。

| 服务 | 环境变量 |
| --- | --- |
| [DeepSeek](https://api-docs.deepseek.com/guides/json_mode/) | `DEEPSEEK_API_KEY`，可选 `DEEPSEEK_MODEL`，默认 `deepseek-flash` |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) | `OPENAI_API_KEY` 和 `OPENAI_MODEL`，选择支持 Chat Completions 和 JSON 输出的模型 |
| 关闭直接提问 | `PAPER_AI=off` |

若同时配置，优先使用 DeepSeek。切换配置后重新启动服务。服务只监听 `127.0.0.1`，请勿转发到公网。

```sh
npx playwright install chromium
npm test
npm run build
```

测试使用虚构样本和模拟 API 响应。构建结果在 `dist/`，包含本地托管的 [PDF.js](https://github.com/mozilla/pdf.js) 组件及其许可。GitHub Pages 仅发布构建目录，直接模型请求和本机 Zotero 读取依赖本地服务。

## English

Open the [live library](https://zjarrive.github.io/paper-evidence-board/) and choose **English**. Your existing cards, quotations and reading states stay intact.

### Analyze experimental data

[Try the fictional study](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=lab) or [open an empty analysis](https://zjarrive.github.io/paper-evidence-board/?view=lab). Choose a UTF-8 CSV, TSV or unencrypted XLSX file with unique headers, up to 4 MB, 10,000 observations and 64 columns. Visible worksheets include hidden and filtered rows. Verify underlying units and replace formulas, dates, booleans and errors in selected columns with checked values.

Inspect excluded rows. Summarize one column, compare independent groups with Welch’s t-test or pair measurements by row. Both comparisons use B minus A, 95% confidence intervals and two-sided p-values without multiplicity adjustment. In the [example](recall-sample.csv), comparing changes between groups gives −1.50 points (95% CI [−2.28, −0.72]). The paired analysis across all participants answers a different question and estimates an average change of −0.42 points.

Export the chart as SVG or PNG and download a Markdown report. From **Plan & write**, choose **Analyze data**, verify the proposal and add the result to the draft. It appears in Markdown and LaTeX with a reminder to check the analysis. Replacing a result saves the prior version. Analysis runs locally without model calls. Navigation clears raw rows. Project backups retain summaries, settings, labels, worksheet name and a SHA-256 fingerprint. Reopen from that proposal and reimport the same file to reproduce the analysis.

### Save and resume research projects

1. Open [Plan & write](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1) in the fictional report. Edit the G1 introduction and mark a phase complete. The first edit starts autosave. Once you see **Saved in this browser**, reload to continue.
2. In [Projects](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=projects), search by project name, question or paper title and choose **Resume**. One project keeps the complete report, reader checklist and all proposals. Each proposal has its own draft, four phase checkboxes, feasibility statuses and notes.
3. Choose **Save version** before a major change. **Restore** saves your current progress first, then restores the selected version’s drafts, progress and checks across all proposals. Projects keep the last five versions. Routine autosaves do not count toward this limit.

Projects use browser `localStorage` for the current site. Sample and personal projects stay separate. Saving, reopening and restoring do not call a model. A project retains the selected passages and citation details even if a card is deleted. Recheck the original paper when a saved source no longer matches the library.

**Back up the library and each project separately.** On each project choose **Back up JSON**. Keep these files private. Each contains excerpts, the report, check notes, drafts and versions. It excludes PDF files, the full library and API keys. Choose **Import project JSON** in the corresponding sample or personal library to create a separate copy. The import limit is 4 MB per file.

If saving fails, download a project backup from the open report before leaving. If another tab changed or deleted the project, use **Save a copy** to keep your edits.

### Plan an experiment and draft a paper

[Open the fictional G1 draft](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1) and switch to English if needed. Set the duration to 4–52 weeks. Fill in the sample, permissions, comparison, outcome and analysis. Cite located excerpts with `[S1]` in the introduction or methods. Use **Analyze data** for a results draft and verify it before writing the discussion. Export [Markdown](docs/study-plan.md) or [LaTeX](docs/study-plan.tex) for sharing. Both formats include feasibility status and source locations and omit the checklist notes. Use XeLaTeX with xeCJK and a CJK font for Chinese.

Check a pasted JSON response or request suggestions from your configured local server. Each click sends one potentially billable request with the question, proposal, gap, linked quotations and IDs, language and instructions. Checklist notes and draft edits stay local. Verify the quoted passage and any flagged numbers in context. Accept or undo suggestions individually. Editing an accepted field manually disables undo for that field. Exports identify model-assisted fields.

### Find related papers and assess a proposal

Open [Discover](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=discover). Pick a starting paper to see local matches by title, tag and citation links. **Try keywords** fills in `retrieval practice memory`. Edit the terms and optionally set a start year. Only **Search Crossref** or Enter sends those fields to Crossref for up to ten records. You can browse online records in the demo. In your own library, check the records you want and click **Save to library**. Read the original papers before citing them.

In the [G1 feasibility check](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&plan=1), document data access, methods and criteria, time and resources, and prior work. Search Crossref in the panel and record a DOI alongside the specific differences you found. A DOI alone leaves the check open. Export the [separate Markdown record](docs/feasibility.md) to review notes and next steps.

On a configured local server, **AI review** makes one additional potentially billable call. The provider receives the question, selected proposal and gap, related quotations and IDs, all four statuses and notes, and fixed instructions. Omit sensitive information. Check the cited risk, next step and stopping condition before deciding whether to proceed.

### Reading reports

Open the [fictional reading report](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report). Under **Evidence**, follow S1 and S2 to compare day 7 and day 30. S3 gives no delay. In **Open questions**, check G1 before concluding that the difference faded over time. Were the same learners followed? In **Proposals**, find G1 again to see a matched follow-up study and a result that would weaken the hypothesis.

Select one passage per paper from 1–5 papers, or carry a selection over from search or a review. The default report runs locally using sentence selection and simple text patterns. A missing detail in an excerpt calls for checking the full text. A proposal still needs a prior-work search. Update the **Reader checklist** and export Markdown or printable HTML. If you change the question or passages, generate a new report. You can reopen the previous saved project from **Projects**.

For optional AI analysis, copy each prompt and check the JSON reply, or use **AI analysis** on a configured local server. One run makes up to three potentially billable requests to the same model. Prompts include the question, selected passages and IDs, task and language instructions, and any checked earlier steps. Share only material you have permission to send. A failed step halts the run. Resuming may incur further charges. Checks cover quotations, source IDs and links between proposals and open questions. Review the interpretation yourself.

### Search, reviews and graphs

Try **[Literature review](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=review)** to select one passage per paper from 2–5 papers. Local extraction picks sentences by query relevance and overlap. Use a manual prompt or a configured provider for synthesis. Each paragraph must cite exact text, every selected source must be covered, and at least one paragraph must cite multiple papers. Check timing, units, and reasoning yourself before using the Markdown draft.

Open **[Graphs → Topics](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=topics)** to follow shared tags, inspect the evidence and compare related papers. Co-occurrence is independent of citations.

![Following a shared topic to papers and related tags](docs/topics-en.png)

**Search modes** include default BM25, on-device BGE semantic search and reciprocal rank fusion. The first vector search loads about 39 MB from the app’s host. The model is optimized for Chinese. Semantic ranking uses a cosine floor of 0.50. Above 160 passages, semantic-only mode falls back to keywords and hybrid mode reranks up to 160 keyword candidates. Filter by tag to narrow the search. No remote inference is needed for search.

[Open the fictional three-paper workspace](https://zjarrive.github.io/paper-evidence-board/?demo=1) or [download the v0.9.0 ZIP](https://github.com/ZJarrive/paper-evidence-board/releases/download/v0.9.0/paper-evidence-board-v0.9.0.zip). With Node.js 24, extract the ZIP, run `node server.js`, and open [the local app](http://127.0.0.1:4180/).

- **Search & ask** ranks excerpts and optional PDF page text in a Web Worker. Notes and drafts stay outside retrieval. Confirm 1–5 passages and check a model response, or try **See a worked example** with no model call. Select a source ID to locate the exact quotation. The third sample reports a transfer score without a delay interval. Check any claims about timing even if every quotation matches.
- **Compare** puts 2–4 papers side by side with separate rows for methods, findings, limitations, quotations and notes. Export the table in Markdown.
- **Graphs → Citations** displays a paper’s direct incoming and outgoing links. Record a link manually or request Crossref metadata for the focus DOI, review local matches and confirm them individually. The graph marks changed DOI pairs for review.
- **Local PDF indexes** retain text in this browser only, up to 50 MB, 500 pages and 1.5 million characters per PDF. Rebuild them after restoring JSON backups. Changing a DOI or deleting a card clears its index.

![Sample citation map showing the focus paper and its direct neighbors](docs/map-en.png)

![Comparing the original PDF with a passage from page 2](docs/reader-en.png)

1. Choose **Read PDF → Try sample PDF**. Search for `mean difference`. The sample is a fictional exercise. Select the paragraph, click **Use selection**, and compare the numbers in **Show layout**.
2. Choose **Add to paper draft**. Check the title and source before saving. Use **Clip from PDF** again to add passages from other pages. PDF files stay on the device. The library keeps the selected text, filename and page reference. Scans need OCR first.
3. In **Ask AI about a passage**, copy the prompt to your preferred AI tool and paste the JSON reply back. The citation must match a continuous passage after whitespace normalization. Check the reasoning yourself before appending the draft. Only **Save paper** commits changes.
4. **Zotero** reads public user or group libraries, previews CSL JSON files and exports citation metadata. The local server can also read the Zotero desktop API. All imports are reviewed before saving. No writes are sent to Zotero.
5. **Look up** sends only the DOI to Crossref when requested. Import BibTeX via a UTF-8 file or pasted text. Matching uses DOI first, then title and year when a DOI is missing.

Run `npm ci` and `npm start` with Node.js 24. For optional direct model requests, set `DEEPSEEK_API_KEY` or both `OPENAI_API_KEY` and `OPENAI_MODEL` in the server environment first. When you click send, the selected text and question go to the configured provider with language and response instructions. Reading reports also send source IDs and earlier analysis. Provider charges may apply. Use `PAPER_AI=off` to disable direct model calls. Never include API keys in the frontend.

Records are specific to this browser and site. Export separate library and project JSON files before switching sites, changing browsers or clearing data. A library backup excludes research projects. Restoring it merges cards by record ID and keeps the most recently updated version. Project imports create independent copies. CSL JSON is for references and Markdown is for writing.

[使用反馈 / Feedback](https://github.com/ZJarrive/paper-evidence-board/issues/new/choose) · [贡献指南 / Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
