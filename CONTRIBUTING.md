# 参与研读札记 / Contributing

在 [Issues](https://github.com/ZJarrive/paper-evidence-board/issues/new/choose) 报告问题时，附上浏览器、操作系统和最小复现步骤。遇到导入错误时可提供一条公开或虚构的 BibTeX 样例。请隐去私人笔记和未公开的研究材料。

从 `main` 新建分支，按 [README](README.md) 运行测试。改动导入解析器时，在 `tests/references.test.js` 补充原始条目和预期结果。修改页面流程时，在 `tests/library.spec.js` 中覆盖用户操作、失败后重试和既有 v1 备份的兼容性。Crossref 的自动化测试使用模拟响应，真实 DOI 可按 README 的示例手动验证。

Pull requests should describe the issue, expected behavior and test results. Include a small public or fictional sample for import reports. Keep personal notes and unpublished research out of issues and fixtures.

Branch from `main` and follow the [test instructions](README.md). Add parser examples to `tests/references.test.js` and workflow regressions to `tests/library.spec.js`. Preserve v1 backups. Mock Crossref in CI and use the sample DOI to check the live lookup manually.

## 版本发布 / Releases

维护者更新 package 版本及锁文件，在 [CHANGELOG.md](CHANGELOG.md) 添加对应小节，例如 `## v0.1.0`。主分支检查通过后，为该提交推送 `vX.Y.Z` 标签。标签上的测试通过后，GitHub Actions 使用对应小节发布版本。

Update the package version and lockfile, add a matching changelog section, and tag the tested commit with `vX.Y.Z`. The release job runs only after tag checks pass.
