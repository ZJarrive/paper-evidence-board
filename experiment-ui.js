import { t, language, make } from "./locale.js";
import { panel, button, select, row, status } from "./research-ui.js";
import { analyze, groupNames, readSummary, infer } from "./experiment-stats.js";
import { loadTable } from "./experiment-input.js";
import {
  modeName,
  origin,
  omission,
  reasonLabel,
  usedRows,
  dropped,
  fmt,
  pText,
  names,
  requirements,
  blocked,
  resultsText,
  analysisFile,
} from "./experiment-report.js";
import { figure, exportChart } from "./experiment-chart.js";
import { projectTitle, storeFor, storageMessage } from "./projects.js";
import { checkpoint, projectFormat, projectSources } from "./project-data.js";
import { examples, exampleQuestion } from "./examples.js";
import { localAnalysis } from "./report-data.js";

const help = (s) => make("p", s, "help");
const setId = (el, id) => {
  el.id = id;
  return el;
};
function labeled(text, control) {
  const label = make("label");
  label.htmlFor = control.id;
  label.append(make("span", text), control);
  return label;
}
function issue(e) {
  const message = {
    encoding: t(
      "请把原表另存为 UTF-8 CSV 或 XLSX。",
      "Save the table as UTF-8 CSV or XLSX.",
    ),
    empty: t(
      "需要一行表头和至少一行观测。",
      "Include a header and at least one observation.",
    ),
    headers: t(
      "首行需要不重复的列名，每列 1–80 字符。",
      "Use unique column names of 1–80 characters in the first row.",
    ),
    width: t(
      "各行与表头列数不符，请检查分隔符和空列。",
      "Row widths differ from the header. Check delimiters and empty columns.",
    ),
    limit: t(
      "文件或工作表过大。请精简到 4 MB、1 万行、64 列以内。",
      "Too large. Reduce to 4 MB, 10,000 rows and 64 columns or less.",
    ),
    csv: t(
      "CSV 引号未正确闭合，请检查原始文件。",
      "Check quotation marks in the CSV.",
    ),
    format: t(
      "支持 .csv、.tsv 和 .xlsx。旧版 .xls 请另存为 .xlsx。",
      "Use .csv, .tsv or .xlsx. Convert older .xls workbooks to .xlsx.",
    ),
    xlsx: t(
      "无法读取工作簿。请使用未加密的标准 XLSX。",
      "Cannot read this workbook. Use an unencrypted XLSX file.",
    ),
    computed: t(
      "所选列含公式、日期、布尔值或错误单元格。请核对原表并粘贴为普通值。",
      "Selected columns contain a formula, date, boolean or error. Verify the sheet and paste plain values first.",
    ),
    columns: t("请选择不同的列。", "Choose two distinct columns."),
    groups: t(
      "需要两个不同的组，请核对分组列。",
      "Choose two distinct groups. Check the grouping column.",
    ),
    manyGroups: t(
      "分组超过 100 种，请核对所选列。",
      "More than 100 groups. Check the grouping column.",
    ),
    noValues: t(
      "没有足够的有效数值。请检查列、空值和小数点格式。",
      "No valid numbers for one or more conditions. Check the columns and decimal format.",
    ),
    label: t(
      "请用简短、不含网址或引文编号的列名和组名。",
      "Use short column and group names without URLs or reference tags.",
    ),
  };
  return (
    message[e.message] ||
    t(
      "数据未通过核对，请检查文件和数值范围。",
      "Check the file and numerical range.",
    )
  );
}
function gridTable(headers, rows, id) {
  const area = make("div", undefined, "lab-table");
  area.tabIndex = 0;
  const table = setId(make("table"), id);
  const head = table.createTHead().insertRow();
  for (const name of headers) head.append(make("th", name));
  const body = table.createTBody();
  for (const cells of rows) {
    const row = body.insertRow();
    for (const value of cells) row.append(make("td", value));
  }
  area.append(table);
  return area;
}
function preview(table, excluded) {
  const details = setId(make("details"), "lab-inspect");
  details.append(
    make(
      "summary",
      t("核对原始行与排除原因", "Inspect source rows and exclusions"),
    ),
  );
  const reasons = new Map(
    excluded.map(({ line, reason }) => [line, reasonLabel(reason)]),
  );
  let page = 0;
  const content = make("div");
  const filter = setId(make("input"), "lab-excluded");
  filter.type = "checkbox";
  filter.disabled = !excluded.length;
  const prev = button(t("上一页", "Previous"), () => {
    page--;
    draw();
  });
  const next = button(t("下一页", "Next"), () => {
    page++;
    draw();
  });
  const counter = make("b");
  const show = labeled(t("只看排除行", "Excluded only"), filter);
  show.className = "lab-check";
  filter.onchange = () => {
    page = 0;
    draw();
  };
  details.append(row(show, prev, counter, next), content);
  function draw() {
    const rows = filter.checked
      ? table.rows.filter((r) => reasons.has(r.line))
      : table.rows;
    const pages = Math.ceil(rows.length / 10);
    counter.textContent = page + 1 + " / " + pages;
    prev.disabled = !page;
    next.disabled = page >= pages - 1;
    content.replaceChildren(
      gridTable(
        [t("行", "Row"), t("状态", "Status"), ...table.headers],
        rows
          .slice(page * 10, page * 10 + 10)
          .map(({ line, cells }) => [
            String(line),
            reasons.get(line) || t("纳入", "Included"),
            ...cells,
          ]),
        "lab-rows",
      ),
    );
  }
  details.ontoggle = () => {
    if (details.open) draw();
  };
  return details;
}
function demoProject() {
  const question = exampleQuestion();
  const sources = projectSources(
    examples().map((paper, i) => ({
      paper,
      id: "S" + (i + 1),
      text: paper.quote,
      locator: paper.location,
    })),
  );
  const done = localAnalysis(question, sources);
  return {
    format: projectFormat,
    id: crypto.randomUUID(),
    demo: true,
    kind: "local",
    language,
    question,
    sources,
    done,
    name: t("延迟回忆 · 实验示例", "Delayed recall · Example"),
    history: [],
    edits: {
      current: 0,
      reader: [false, false, false],
      drafts: done.design.ideas.map(() => ({
        phases: [false, false, false, false],
        checks: {},
        values: null,
        assisted: [],
      })),
    },
  };
}
function destination(s, { demo, projectId, navigate }) {
  const dest = panel(make("h2", t("写入研究方案", "Add to a proposal")));
  const store = storeFor(demo);
  const feedback = status();
  let records;
  try {
    records = store.list().records;
  } catch (e) {
    dest.append(help(storageMessage(e)));
    return dest;
  }
  if (!records.length && !demo) {
    dest.append(
      help(
        t(
          "先在「阅读报告 → 计划与写作」保存项目，再从对应方案进入实验分析。当前可下载报告与图。",
          "Save a project in Report → Plan & write first, then open the analysis from that proposal. You can download this report and figure now.",
        ),
      ),
    );
    return dest;
  }
  const options = records.map((r) => [r.id, projectTitle(r)]);
  if (demo)
    options.unshift([
      "new",
      t("新建虚构样例项目", "Create a fictional sample project"),
    ]);
  options.unshift(["", t("选择项目", "Select project")]);
  const project = select(
    t("目标项目", "Target project"),
    "lab-project",
    options,
    projectId || (demo ? "new" : ""),
  );
  const proposal = select(t("研究方案", "Proposal"), "lab-proposal", []);
  let record;
  const check = setId(make("input"), "lab-confirm");
  check.type = "checkbox";
  const review = labeled(
    t(
      "已核对比较方向、样本与排除行，摘要对应所选方案。",
      "I checked the direction, sample, exclusions and proposal.",
    ),
    check,
  );
  review.className = "lab-check";
  const save = button(
    t("写入结果草稿", "Add results draft"),
    () => {
      if (!record || !check.checked) return;
      const index = Number(proposal.value);
      const replacing = !!record.edits.drafts[index].experiment;
      if (
        replacing &&
        !confirm(
          t(
            "替换该方案的结果？会先保存当前版本，最多保留 5 个。",
            "Replace this result? Current progress will be saved as a version first. Up to five versions are retained.",
          ),
        )
      )
        return;
      const next = structuredClone(replacing ? checkpoint(record) : record);
      next.edits.current = index;
      next.edits.drafts[index].experiment = s;
      try {
        const saved = store.put(next, record.revision || 0);
        navigate("report", demo, saved.id);
      } catch (e) {
        feedback.textContent =
          storageMessage(e) +
          t("请先下载分析报告。", " Download your report first.");
      }
    },
    "primary",
    "lab-attach",
  );
  const reset = () => {
    check.checked = false;
    save.disabled = true;
    feedback.textContent = "";
  };
  check.onchange = () => (save.disabled = !record || !check.checked);
  proposal.onchange = reset;
  project.onchange = () => {
    reset();
    record =
      project.value === "new"
        ? demoProject()
        : records.find((r) => r.id === project.value);
    proposal.replaceChildren();
    if (record) {
      for (const [i, idea] of record.done.design.ideas.entries())
        proposal.add(
          new Option("G" + idea.gap + " · " + idea.change, String(i)),
        );
      proposal.value = String(record.edits.current);
    }
    proposal.disabled = check.disabled = !record;
  };
  project.onchange();
  dest.append(
    row(project, proposal),
    help(
      t(
        "仅写入统计摘要、列名、组名、工作表名及文件指纹。原始行不写入项目。请保存源文件以便复算。",
        "Only summaries, column and group labels, sheet name and file fingerprint are saved. Keep the original file to reproduce the analysis.",
      ),
    ),
    review,
    row(save, feedback),
  );
  return dest;
}

function report(s, context) {
  const { download } = context;
  const r = infer(s);
  const summary = make("div", undefined, "lab-metrics");
  const tile = (label, value, detail) => {
    const div = make("div");
    div.append(make("span", label), make("strong", value), help(detail));
    summary.append(div);
  };
  tile(
    s.method === "paired"
      ? t("完整配对", "Pairs")
      : t("纳入观测", "Observations"),
    String(usedRows(s)),
    t("排除 ", "Excluded ") + dropped(s) + t(" 行", " rows"),
  );
  if (r) {
    tile(
      t("平均差值 · B − A", "Difference · B − A"),
      fmt(r.diff),
      r.reason
        ? t("无法计算区间", "CI unavailable")
        : "95% CI [" + fmt(r.low) + ", " + fmt(r.high) + "]",
    );
    tile(
      t("双侧检验", "Two-sided test"),
      r.reason ? "—" : pText(r.p),
      r.reason
        ? t("仅描述", "Descriptive only")
        : "t(" + fmt(r.df) + ") = " + fmt(r.t),
    );
  } else {
    const [a] = s.stats;
    tile(t("均值", "Mean"), fmt(a.mean), "SD = " + fmt(a.sd));
    tile(t("中位数", "Median"), fmt(a.median), fmt(a.min) + " – " + fmt(a.max));
  }
  const msg = status();
  const chart = figure(s);
  const exportImage = async (type) => {
    try {
      await exportChart(chart, type, download);
    } catch {
      msg.textContent = t(
        "图像导出失败，请尝试 SVG。",
        "Unable to export the image. Try SVG.",
      );
    }
  };
  const chartBox = make("div", undefined, "lab-chart");
  chartBox.append(chart, figure(s, true));
  const intro = row(
    make("h2", modeName(s.method)),
    make(
      "span",
      origin(s),
      s.source === "example" ? "sample-label" : "source-count",
    ),
  );
  const visual = panel(intro, summary);
  visual.id = "lab-results";
  if (r?.reason) visual.append(make("p", blocked(r.reason), "project-caution"));
  visual.append(
    chartBox,
    row(
      button("SVG ↓", () => exportImage("svg"), "secondary", "lab-svg"),
      button("PNG ↓", () => exportImage("png"), "secondary", "lab-png"),
      button(
        t("下载报告 .md", "Download .md"),
        () =>
          download(
            "experiment.md",
            analysisFile(s),
            "text/markdown;charset=utf-8",
          ),
        "primary",
        "lab-md",
      ),
    ),
    msg,
  );
  const headers = [
    t("条件", "Condition"),
    "n",
    t("均值", "Mean"),
    t("样本标准差", "SD"),
    t("中位数", "Median"),
    t("最小值", "Min"),
    t("最大值", "Max"),
  ];
  const table = gridTable(
    headers,
    s.stats.map((v, i) => [
      (r ? (i ? "B · " : "A · ") : "") + names(s)[i],
      v.n,
      ...[v.mean, v.sd, v.median, v.min, v.max].map((x) => fmt(x)),
    ]),
    "lab-stats",
  );
  const text = resultsText(s);
  const prose = make("p", text);
  prose.id = "lab-text";
  const copied = status();
  const copy = button(
    t("复制段落", "Copy paragraph"),
    async () => {
      try {
        await navigator.clipboard.writeText(text);
        copied.textContent = t("已复制。", "Copied.");
      } catch {
        const range = document.createRange();
        range.selectNodeContents(prose);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        copied.textContent = t(
          "请手动复制所选内容。",
          "Copy the selected text manually.",
        );
      }
    },
    "text-action",
    "lab-copy",
  );
  const notes = panel(
    row(make("h2", t("结果草稿 · 待核对", "Results draft · Verify")), copy),
    prose,
    copied,
    help(
      t(
        "仅按选定列计算。请核对单位、研究设计及多重比较，不从差异推断因果。",
        "Computed from the selected columns. Check units, design and multiple comparisons before interpreting differences.",
      ),
    ),
  );
  return [
    visual,
    panel(make("h2", t("描述统计", "Descriptive statistics")), table),
    notes,
    destination(s, context),
  ];
}

export function experiments(context) {
  const { body, signal, demo, session, navigate, projectId } = context;
  // A saved draft gives us the mapping only. Recompute from a freshly
  // selected file and compare the resulting summary, including exclusions.
  let previous;
  if (projectId) {
    try {
      const edits = storeFor(demo).get(projectId)?.edits;
      previous = edits?.drafts[edits.current].experiment;
    } catch {
      // The destination picker reports storage errors. Analysis still works.
    }
  }
  const replay = setId(help(""), "lab-replay");
  const area = make("div", undefined, "lab-layout");
  const controls = make("div", undefined, "lab-side");
  const output = make("div", undefined, "lab-report");
  const resultStatus = setId(status(), "lab-status");
  const file = setId(make("input"), "lab-file");
  file.type = "file";
  file.accept = ".csv,.tsv,.xlsx";
  file.hidden = true;
  const pick = button(
    t("导入数据", "Import data"),
    () => file.click(),
    "primary",
    "lab-import",
  );
  const example = button(
    t("载入虚构样例", "Try fictional data"),
    () => {
      if (!demo) {
        navigate("lab", true);
        return;
      }
      start();
    },
    "secondary",
    "lab-example",
  );
  const source = make("b", undefined, "lab-name");
  const csv = make("a", t("下载样例 CSV", "Sample CSV"));
  csv.href = new URL("recall-sample.csv", import.meta.url).href;
  csv.download = "recall-sample.csv";
  const sheet = select(t("工作表", "Sheet"), "lab-sheet", []);
  const sheetLabel = labeled(t("工作表", "Sheet"), sheet);
  const setup = panel(
    make("h2", t("实验数据", "Data source")),
    row(pick, example),
    file,
    source,
    sheetLabel,
    help(
      t(
        "UTF-8 CSV / TSV 或 .xlsx，最多 4 MB、1 万行、64 列。首行为列名。",
        "UTF-8 CSV / TSV or .xlsx. Up to 4 MB, 10,000 rows and 64 columns, with headers.",
      ),
    ),
    row(
      csv,
      button(
        t("清空", "Clear"),
        () => {
          serial++;
          reset();
          empty();
        },
        "text-action",
        "lab-clear",
      ),
    ),
    resultStatus,
  );
  const privacy = help(
    t(
      "仅在本页计算。换页或刷新会清空原始表格。Excel 使用可见工作表，包含筛选及隐藏的行，请先核对。",
      "Local to this page. Leaving or reloading clears raw data. All rows on a visible sheet are included, even filtered or hidden rows.",
    ),
  );
  setup.append(privacy);
  if (previous) setup.append(replay);
  if (projectId)
    setup.append(
      button(
        t("返回方案", "Back to proposal"),
        () => navigate("report", demo, projectId),
        "text-action",
        "lab-back",
      ),
    );
  const config = panel();
  const inspection = make("div", undefined, "lab-audit");
  controls.append(setup, config, inspection);
  area.append(controls, output);
  body.append(area);
  let serial = 0;
  function empty() {
    output.replaceChildren(
      panel(
        make("h2", t("选择数据文件开始", "Choose a file to begin")),
        help(
          t(
            "独立两组请准备分组列与数值列。前后测请将同一对象的两次测量放在同一行。",
            "For independent groups, include a group and an outcome column. For paired measurements, put both values on one row per subject.",
          ),
        ),
        gridTable(
          [
            t("组别", "Group"),
            t("第 7 天", "Day 7"),
            t("第 30 天", "Day 30"),
            t("变化值", "Change"),
          ],
          [
            [t("重读", "Rereading"), 5, 5, 0],
            [t("检索练习", "Retrieval"), 8, 6, -2],
          ],
          "lab-format",
        ),
        help(
          t(
            "上表为虚构格式示例。载入完整样例可比较两组在第 7 天至第 30 天的分数变化。",
            "Fictional format example. Try the full example to compare score changes from day 7 to day 30.",
          ),
        ),
      ),
    );
  }
  function reset() {
    source.textContent = "";
    replay.textContent = t(
      "重新导入上次的文件，可恢复列选择并复算该方案。",
      "Reimport the same file to restore columns and recompute this proposal’s results.",
    );
    sheetLabel.hidden = config.hidden = true;
    sheet.replaceChildren();
    config.replaceChildren();
    inspection.replaceChildren();
    output.replaceChildren();
    resultStatus.textContent = "";
    delete session.data;
    delete session.options;
    delete session.sheet;
    delete session.name;
  }
  function problem(e) {
    output.replaceChildren();
    inspection.replaceChildren();
    resultStatus.textContent = issue(e);
  }
  function render() {
    const table = session.data.sheets[session.sheet].read();
    const columns = table.headers.map((h, i) => [String(i), h]);
    const single = columns.length === 1;
    const sameFile = previous?.hash === session.data.hash;
    const matched =
      sameFile &&
      previous.sheet === session.data.sheets[session.sheet].name &&
      previous.fields.every((name) => table.headers.includes(name));
    const initial =
      session.options ||
      (matched
        ? {
            method: previous.method,
            x:
              previous.fields.length === 1
                ? 0
                : table.headers.indexOf(previous.fields[0]),
            y: table.headers.indexOf(previous.fields.at(-1)),
            a: previous.groups[0],
            b: previous.groups[1],
          }
        : {
            method: session.data.source === "example" ? "welch" : "describe",
            x: 0,
            y: session.data.source === "example" ? 3 : single ? 0 : 1,
          });
    const method = select(
      t("分析方法", "Method"),
      "lab-method",
      ["describe", "welch", "paired"].map((k) => [k, modeName(k)]),
      initial.method,
    );
    const x = select(
      t("第一列", "First column"),
      "lab-first",
      columns,
      initial.x,
    );
    const y = select(
      t("指标列", "Outcome column"),
      "lab-value",
      columns,
      initial.y,
    );
    const a = select("A", "lab-a", []),
      b = select("B", "lab-b", []);
    const first = labeled("", x),
      second = labeled("", y);
    const groups = make("div", undefined, "lab-groups");
    groups.append(
      labeled(t("组 A", "Group A"), a),
      labeled(t("组 B", "Group B"), b),
    );
    const info = help("");
    const notice = setId(status(), "lab-warning");
    config.hidden = false;
    config.replaceChildren(
      make("h2", t("分析设置", "Analysis settings")),
      labeled(t("分析方法", "Method"), method),
      first,
      second,
      groups,
      info,
      notice,
    );
    function update(refreshGroups = false) {
      const paired = method.value === "paired",
        welch = method.value === "welch";
      first.hidden = !welch && !paired;
      groups.hidden = !welch;
      first.firstChild.textContent = paired
        ? t("测量 A", "Measurement A")
        : t("分组列", "Group column");
      second.firstChild.textContent = paired
        ? t("测量 B", "Measurement B")
        : t("指标列", "Outcome");
      info.textContent = requirements({ method: method.value });
      if (previous)
        replay.textContent = sameFile
          ? t(
              "文件指纹相同，请核对工作表、列和比较方向。",
              "File matches. Verify the sheet, columns and direction.",
            )
          : t(
              "与该方案上次使用的文件指纹不同，请核对数据版本。",
              "The file fingerprint differs from the previous analysis. Check the data version.",
            );
      notice.textContent = "";
      resultStatus.textContent = "";
      output.replaceChildren();
      inspection.replaceChildren();
      try {
        if (refreshGroups && welch) {
          const values = groupNames(table, Number(x.value));
          for (const node of [a, b]) {
            node.replaceChildren(...values.map((v) => new Option(v, v)));
          }
          a.value = values.includes(initial.a) ? initial.a : values[0] || "";
          b.value = values.includes(initial.b)
            ? initial.b
            : values.find((v) => v !== a.value) || "";
        }
        const opts = {
          method: method.value,
          x: Number(x.value),
          y: Number(y.value),
          a: a.value,
          b: b.value,
        };
        session.options = opts;
        const { summary, excluded } = analyze(table, opts);
        const s = readSummary({
          ...summary,
          hash: session.data.hash,
          source: session.data.source,
          sheet: session.data.sheets[session.sheet].name,
        });
        if (matched && JSON.stringify(previous) === JSON.stringify(s))
          replay.textContent = t(
            "文件指纹、分析设置与复算摘要均与上次一致。",
            "File, analysis settings and recomputed summary match the saved result.",
          );
        const audit = panel(
          make("b", omission(s), excluded.length ? "project-caution" : ""),
          preview(table, excluded),
          help("SHA-256 · " + s.hash),
        );
        inspection.append(audit);
        output.append(...report(s, context));
      } catch (e) {
        notice.textContent = issue(e);
        output.replaceChildren(
          panel(
            make("h2", t("请检查数据", "Check the table")),
            help(issue(e)),
            gridTable(
              [t("行", "Row"), ...table.headers],
              table.rows
                .slice(0, 5)
                .map((r) => [
                  r.line,
                  ...r.cells.map((v) => (v === null ? "⚠" : v)),
                ]),
              "lab-preview",
            ),
          ),
        );
      }
    }
    method.onchange = () => {
      if (method.value === "paired" && session.data.source === "example") {
        x.value = "1";
        y.value = "2";
      } else if (
        method.value === "welch" &&
        session.data.source === "example"
      ) {
        x.value = "0";
        y.value = "3";
      }
      update(true);
    };
    x.onchange = () => update(true);
    y.onchange = a.onchange = b.onchange = () => update();
    update(true);
  }
  function changeSheet() {
    resultStatus.textContent = "";
    replay.textContent = "";
    config.hidden = true;
    config.replaceChildren();
    output.replaceChildren();
    inspection.replaceChildren();
    session.sheet = Number(sheet.value);
    try {
      render();
    } catch (e) {
      problem(e);
    }
  }
  sheet.onchange = () => {
    delete session.options;
    changeSheet();
  };
  function show() {
    source.textContent =
      session.name || t("虚构样例 · 24 行", "Fictional sample · 24 rows");
    sheetLabel.hidden = session.data.source !== "xlsx";
    sheet.replaceChildren(
      ...session.data.sheets.map((s, i) => new Option(s.name, String(i))),
    );
    sheet.value = String(session.sheet || 0);
    changeSheet();
  }
  async function start(selected) {
    const job = ++serial;
    reset();
    resultStatus.textContent = t("正在读取…", "Reading…");
    try {
      if (!selected) {
        const res = await fetch(csv.href, { signal });
        if (!res.ok) throw Error("sample");
        selected = new File([await res.arrayBuffer()], "recall-sample.csv");
      }
      const data = await loadTable(selected);
      if (signal.aborted || job !== serial) return;
      session.data = data;
      if (previous?.hash === data.hash)
        session.sheet = Math.max(
          0,
          data.sheets.findIndex((s) => s.name === previous.sheet),
        );
      session.name = data.source === "example" ? "" : selected.name;
      show();
    } catch (e) {
      if (!signal.aborted && job === serial) problem(e);
    }
  }
  file.onchange = () => {
    const selected = file.files[0];
    file.value = "";
    if (selected) start(selected);
  };
  if (session.data) show();
  else {
    reset();
    if (demo && (!previous || previous.source === "example")) start();
    else empty();
  }
}
