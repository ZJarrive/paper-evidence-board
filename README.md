# 研读札记 · Paper Evidence Board

[![CI](https://github.com/ZJarrive/paper-evidence-board/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ZJarrive/paper-evidence-board/actions/workflows/ci.yml) · [在线使用 / Live demo](https://zjarrive.github.io/paper-evidence-board/) · [反馈 / Issues](https://github.com/ZJarrive/paper-evidence-board/issues/new/choose) · [版本记录 / Releases](https://github.com/ZJarrive/paper-evidence-board/releases) · [English](#english)

把一篇论文的原文摘录、页码、阅读笔记和出处放在同一张卡片里。可以按阅读状态筛选，按作者、标题、标签或正文搜索，再把全部文献导出为 Markdown。

## 试读一篇论文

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

使用 Python 3 从仓库根目录启动静态服务，打开 [本地页面](http://127.0.0.1:8080/)。运行应用无需打包。

```sh
python -m http.server 8080 --bind 127.0.0.1
```

测试使用 Node.js 24 和 Python 3。Playwright 会在 4181 端口启动临时服务器。

```sh
npm ci
npx playwright install chromium
npm test
```

## English

Organize source quotes, page references and personal notes in a searchable reading library. The interface is in Chinese. Follow the example above or start a local static server with Python 3. Development tests require Node.js 24, Python 3 and Playwright Chromium.

- Choose **新建文献卡** to add a reference. **补全信息** sends the DOI to Crossref on request and fills blank fields. You can always enter metadata manually.
- Choose **导入 BibTeX** to preview UTF-8 files or pasted entries. The importer compares DOI values first, falling back to title and year when a DOI is missing. Review skipped entries, especially records with unexpanded macros or complex LaTeX.
- Your library lives in browser storage. Export a JSON backup before changing browsers or clearing data. Imports keep the newer version of each record ID. Export Markdown for writing.

[贡献指南 / Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
