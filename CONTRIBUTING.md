# 参与研读札记 / Contributing

在 [Issues](https://github.com/ZJarrive/paper-evidence-board/issues/new/choose) 报告问题时，附上浏览器、操作系统和最小复现步骤。遇到导入错误时可提供一条公开或虚构的 BibTeX 样例。请隐去私人笔记和未公开的研究材料。

从 `main` 新建分支，按 [README](README.md) 运行测试。改动导入解析器时，在 `tests/references.test.js` 补充原始条目和预期结果。修改页面流程时，在 `tests/library.spec.js` 中覆盖用户操作、失败后重试和既有 v1 备份的兼容性。Crossref 的自动化测试使用模拟响应，真实 DOI 可按 README 的示例手动验证。

Pull requests should describe the issue, expected behavior and test results. Include a small public or fictional sample for import reports. Keep personal notes and unpublished research out of issues and fixtures.

Branch from `main` and follow the [test instructions](README.md). Add parser examples to `tests/references.test.js` and workflow regressions to `tests/library.spec.js`. Preserve v1 backups. Mock Crossref in CI and use the sample DOI to check the live lookup manually.

## 阅读器和模型 / Reader and model checks

使用仓库里的虚构样本复现。如果要提交截图，请先移除个人题录、笔记和密钥。修改 PDF、AI 或 Zotero 时，请更新 [模块测试](tests/reading.test.js)和[浏览器测试](tests/reading.spec.js)，并验证中文及英文的窄屏显示。测试无需真实 API 密钥。请保留引文不匹配的阻断逻辑，以及读者确认后才保存的流程。

Use the fictional sample for screenshots. Do not submit personal libraries, private notes, or API keys. For PDF, AI or Zotero changes, extend the [unit tests](tests/reading.test.js) and [browser tests](tests/reading.spec.js). Check both languages on narrow screens. Mock provider traffic. Keep citation checks and explicit save actions intact.

## 跨论文工作流 / Research workflows

用[虚构样例](https://zjarrive.github.io/paper-evidence-board/?demo=1)描述检索问题、期望命中的来源及实际结果。复核时注意组别、时间、单位、缺失的信息。不要上传个人文献库。修改检索、引用或对比时，请扩展 [核心测试](tests/research.test.js)和[浏览器测试](tests/research.spec.js)。保留无模型路径，测试不得使用付费接口。

Report retrieval issues with a fictional query and the expected and actual sources. For changes to comparison, indexing, citations or synthesis, extend the research tests with edge cases such as a quotation attached to the wrong ID. Check pages at 390, 1280 and 1672 pixels wide. Run tests without live model keys.

向量检索、综述和主题图谱的回归测试见 [workspace.test.js](tests/workspace.test.js) 与 [workspace.spec.js](tests/workspace.spec.js)。首次从源码运行需要访问 Hugging Face 获取固定版本模型。请用三篇虚构论文检查「一周后正确率」能否找到第 7 天的原文，记录检索方式、预期结果、实际来源和设备环境。请勿将模拟结果当作用户反馈。

When changing vector ranking or reviews, update the workspace tests. The initial build downloads pinned assets from Hugging Face. Verify the actual browser encoder and the offline keyword fallback. Keep production keys and personal libraries out of tests.

## 论文阅读报告 / Reading reports

打开[虚构报告](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report)，按默认选择复现。点 S3，确认概念迁移摘录没有给出测验间隔。查看 G1，核对回查步骤和验证方案是否对应。导出前勾选一项读者核对记录，检查 Markdown 和打印版 HTML 的出处、勾选项和待核对状态。反馈时说明所用模式、出错步骤、相关编号、预期与实际结果。请勿提交私人提示词、模型对话或真实报告。

修改报告时，扩展[规则与接口测试](tests/report.test.js)和[浏览器测试](tests/report.spec.js)。用模拟响应覆盖引文错配、来源编号无效、方案与缺口编号不符、停止和手动继续。检查失败后不得自动发起下一次请求。更换摘录后，当前页面应清除旧结果，已保存的项目仍可从列表打开。

Use the [fictional report](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report) to reproduce issues. Inspect S3 for the missing delay and follow G1 to its proposed study. Compare citations and reader checks in both exports. Report the mode, step, relevant IDs, expected behavior and actual result. Keep private prompts and reports out of issues.

Extend the report unit and browser tests using mocked replies. Cover mismatched quotations, unknown IDs, incorrect proposal links, stopping and explicit resumption. Confirm that failures prevent further requests and that changing evidence clears the active result while saved projects remain accessible.

## 文献发现与可行性 / Discovery and feasibility

用[文献发现](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=discover)的起点文献复现推荐问题。修改[排序](tests/discovery.test.js)或[检索流程](tests/discovery.spec.js)时，模拟 Crossref 响应，检查库内推荐不联网、切换检索词后丢弃旧结果、样例隔离和勾选去重。请用公开检索词反馈问题。

用[方案 G1](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&plan=1)复核[判定规则](tests/feasibility.test.js)。检查仅记 DOI 时相关工作仍待核对，存在阻碍时优先处理阻碍。模拟单次模型复核，验证引文与所选方案对应，模型建议不改写读者状态。不要提交私人核对说明。

Reproduce ranking issues with a sample starting paper and public keywords. Mock Crossref. Test local recommendations without network access, stale responses, demo isolation, duplicate handling and selective import. Use G1 to check that a DOI alone leaves prior work open and blocked items take priority. Mock the optional model review and verify that cited advice leaves the reader’s statuses unchanged.

## 研究计划与写作 / Study plans and writing

使用[虚构方案](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1)验证切换方案、修改周数、引文跳转和导出。修改写作建议时，模拟错误引文与跨摘录数字，确认草稿和核对说明不会发送。[浏览器测试](tests/manuscript.spec.js)和[格式测试](tests/manuscript-export.test.js)需覆盖采用、恢复及特殊字符。修改模板后，用页面重新导出 G1 的 [Markdown](docs/study-plan.md) 和 [LaTeX](docs/study-plan.tex)，检查中英文编译与链接。

Use the fictional proposal to test scheduling, switching drafts, inline references and exports. Mock writing responses and verify quote mismatches, number hints, privacy and undo. When changing the template, regenerate both G1 examples through the UI. Check compilation and links in both languages.

## 科研项目 / Research projects

打开[虚构写作样例](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1)，在 G1 和 G2 填写不同的草稿与可行性说明，勾选不同阶段和一项读者核对记录。刷新后从[科研项目](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=projects)继续写作，确认进度按方案保留。验证保存第 6 个版本会淘汰最早的版本，恢复前会留存当前进度。项目操作不应触发模型请求。

修改项目功能时，扩展[数据校验](tests/project-data.test.js)、[浏览器存储](tests/project-store.test.js)和[页面流程](tests/projects.spec.js)测试。覆盖来源变动、文献删除、容量不足、损坏记录和跨标签页冲突。检查项目备份按库隔离，导入创建副本，文献库 JSON 不含项目。请勿上传真实项目文件。

Edit two proposals in the [fictional draft](https://zjarrive.github.io/paper-evidence-board/?demo=1&view=report&write=1). Check that each draft, phase selection and feasibility note survives a reload. Verify reader checks, the five-version limit and preservation of current progress on restore. Project operations should make no model calls.

Extend the project data, storage and browser tests for missing or changed sources, quota errors, damaged records and conflicting edits in separate tabs. Verify that imports create copies in the matching library, sample and personal projects stay separate and library backups exclude projects. Keep real project files out of issues and fixtures.

## 实验分析 / Experimental analysis

修改统计逻辑时，在 `tests/experiment.test.js` 加入可独立复算的参考值，注明样本、方向和参考方法。用 `tests/experiment.spec.js` 核对多工作表、排除行、单位、图表、项目备份和导出。仅使用虚构数据。确认导入文件不会触发外部请求，原始记录不写入项目。

Document independent reference values for the direction, sample size, interval and two-sided test. Cover malformed inputs and missing observations, spreadsheet switching, chart exports, restoring settings, and project isolation. Use fictional records. Check that raw rows stay out of requests and backups.

## 版本发布 / Releases

GitHub Pages 以 GitHub Actions 为发布源。主分支通过测试后只上传 `dist/`。新增网页依赖时更新 [build.js](build.js) 的文件列表和相应许可证。

Use GitHub Actions as the Pages source. Main branch checks publish only `dist/`. Include new public assets and their licenses in [build.js](build.js).

发布前保持 `package.json` 版本、更新记录和标签一致。在干净的构建后运行 `python3 package_release.py`（仅用 Python 标准库）。解压生成的 ZIP，使用 Node.js 24 运行 `node server.js` 检查样例。标签检查通过后，工作流会自动附上预构建 ZIP。

Keep the package version, tag and changelog in sync. After a clean build, run `python3 package_release.py` and try the extracted archive using `node server.js` without installing dependencies. The tag workflow attaches that release’s prebuilt ZIP.

维护者更新 package 版本及锁文件，在 [CHANGELOG.md](CHANGELOG.md) 添加对应小节，例如 `## v0.1.0`。主分支检查通过后，为该提交推送 `vX.Y.Z` 标签。标签上的测试通过后，GitHub Actions 使用对应小节发布版本。

Update the package version and lockfile, add a matching changelog section, and tag the tested commit with `vX.Y.Z`. The release job runs only after tag checks pass.
