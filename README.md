# 研读札记 | Paper Evidence Board

[在线演示](https://zjarrive.github.io/paper-evidence-board/)

一个轻量、可离线处理研究笔记的文献证据卡片工具。使用浏览器记录论文名称、作者、年份、DOI、阅读进度、原文摘录及页码，支持搜索、筛选、排序与导出。

## 功能

- 文献卡片新增、编辑和删除。
- 原文摘录和出处关联，可直接打开 DOI 或网页。
- 阅读进度统计，按状态、标题、年份、关键词查看。
- JSON 备份与按记录编号合并导入，Markdown 导出。
- 数据在当前浏览器的本地存储中保存；支持响应式布局。

## 运行

使用任意静态服务器，从项目目录启动。例如 Python 3 可执行：

```sh
python -m http.server 8080
```

打开 http://localhost:8080 。也可以使用 GitHub Pages 发布仓库根目录。本项目使用原生 HTML、CSS、JavaScript，无需构建。

## 数据说明

示例卡片仅用于演示。个人资料保存在本地浏览器，导出 JSON 可以备份和迁移；Markdown 便于进一步写作。

