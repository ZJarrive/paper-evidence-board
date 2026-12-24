# 研读札记 · Paper Evidence Board

[![CI](https://github.com/ZJarrive/paper-evidence-board/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ZJarrive/paper-evidence-board/actions/workflows/ci.yml) · [在线使用 / Live demo](https://zjarrive.github.io/paper-evidence-board/) · [反馈 / Issues](https://github.com/ZJarrive/paper-evidence-board/issues/new/choose) · [版本记录 / Releases](https://github.com/ZJarrive/paper-evidence-board/releases) · [English](#english)

把论文里的每一条判断连回原句和页码。直接在浏览器中打开 PDF，收集多段摘录，比较模型回答和原文，再决定哪些内容进入笔记。无需注册。点击 **English** 切换界面。

![示例 PDF 第 2 页的原始版面与摘录](docs/reader-zh.png)

## 用两页示例试读

1. 打开[在线版](https://zjarrive.github.io/paper-evidence-board/)，选择 **阅读 PDF → 试读示例 PDF**。这是一份虚构教学材料，页面中的分数只用于练习。
2. 搜索 `mean difference` 跳转到第 2 页。选中包含两组分数的整段文字，点 **使用选中原文**，再切换 **查看原版面** 核对图表。
3. 点 **加入文献卡草稿**，检查题名、DOI 和页码。继续点击 **从 PDF 摘录** 可以在保存前加入更多证据。
4. 点 **AI 辅助阅读**，提出问题，例如「两组差几分？这个结果能支持一个月后的结论吗？」复核草稿后点 **追加到读后笔记**，最后 **保存文献卡**。

每次摘录须来自同一页的一段连续文字，最多 6,000 个字符。原文件仅在当前阅读会话内使用，保存后保留摘录、文件名和 PDF 顺序页码。文件大小上限为 50 MB。加密 PDF 请先解锁，纯扫描件请先做 OCR。分栏、公式和页眉可能干扰文字顺序，请对照原版面。PDF 页码可能与印刷页码不同。

## 有出处的 AI 草稿

- **在线版**支持复制提示词。在自己选择的 AI 工具中提交，再把 JSON 回答粘回来，点击 **核对引文**。网页不会自动发送摘录，也无需填写 API 密钥。
- **本机版**配置模型后可直接提问。点发送时，仅把选中摘录、问题、回答语言和固定指令发给界面注明的模型服务。不会携带 PDF 文件、其他文献或已有笔记。模型服务可能收费，请仅提交有权分享的材料。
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
- 只有点击「补全信息」才向 [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) 查询 DOI。查询只补空白字段，网络不可用或 Crossref 缺少记录时可手动录入。
- 卡片保存在当前浏览器的本地存储中。换浏览器或清理数据前请下载 JSON 备份。恢复时按记录编号合并，保留更新时间较晚的记录。Markdown 用于阅读和写作。

## 本地运行与测试 / Run and test

使用 Node.js 24，在仓库根目录运行以下命令。打开 [http://127.0.0.1:4180/](http://127.0.0.1:4180/)。在线版和本机版的浏览器存储相互独立，可通过 JSON 备份迁移。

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

![Comparing the original PDF with a passage from page 2](docs/reader-en.png)

1. Choose **Read PDF → Try sample PDF**. Search for `mean difference`. The sample is a fictional exercise. Select the paragraph, click **Use selection**, and compare the numbers in **Show layout**.
2. Choose **Add to paper draft**. Check the title and source before saving. Use **Clip from PDF** again to add passages from other pages. PDF files stay on the device. The library keeps the selected text, filename and page reference. Scans need OCR first.
3. In **Ask AI about a passage**, copy the prompt to your preferred AI tool and paste the JSON reply back. The citation must match a continuous passage after whitespace normalization. Check the reasoning yourself before appending the draft. Only **Save paper** commits changes.
4. **Zotero** reads public user or group libraries, previews CSL JSON files and exports citation metadata. The local server can also read the Zotero desktop API. All imports are reviewed before saving. No writes are sent to Zotero.
5. **Look up** sends only the DOI to Crossref when requested. Import BibTeX via a UTF-8 file or pasted text. Matching uses DOI first, then title and year when a DOI is missing.

Run `npm ci` and `npm start` with Node.js 24. For optional direct model requests, set `DEEPSEEK_API_KEY` or both `OPENAI_API_KEY` and `OPENAI_MODEL` in the server environment first. When you click send, the selected text and question go to the configured provider with language and response instructions. Provider charges may apply. Use `PAPER_AI=off` for manual review only. Never include API keys in the frontend.

Records are specific to this browser and site. Use full JSON backups before switching sites, browsers or clearing data. Restoring a backup merges by record ID and keeps the most recently updated version. CSL JSON is for references and Markdown is for writing.

[使用反馈 / Feedback](https://github.com/ZJarrive/paper-evidence-board/issues/new/choose) · [贡献指南 / Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
