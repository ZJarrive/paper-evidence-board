import { t } from "./locale.js";
import { infer } from "./experiment-stats.js";

export const modeName = (mode) =>
  ({
    describe: t("描述统计", "Descriptive statistics"),
    paired: t("配对 t 检验", "Paired t-test"),
    welch: t("Welch 独立样本 t 检验", "Welch two-sample t-test"),
  })[mode];

export function fmt(x, places = 2) {
  if (x === null || x === undefined) return "—";
  if (x !== 0 && (Math.abs(x) < 10 ** -places || Math.abs(x) >= 1e6))
    return x.toExponential(2);
  return x.toFixed(places);
}
export const pText = (p) => (p < 0.0001 ? "p < 0.0001" : "p = " + p.toFixed(4));
export const names = (s) => (s.method === "welch" ? s.groups : s.fields);
export const usedRows = (s) =>
  s.stats[0].n + (s.method === "welch" ? s.stats[1].n : 0);
export const dropped = (s) =>
  Object.values(s.omitted).reduce((sum, n) => sum + n, 0);
export const origin = (s) =>
  s.source === "example"
    ? t("虚构教学数据", "Fictional teaching data")
    : s.source.toUpperCase() + (s.sheet ? " · " + s.sheet : "");
export const reasonLabel = (key) =>
  ({
    missing: t("缺失值", "Missing"),
    invalid: t("无效数字", "Invalid number"),
    other: t("其他组", "Other groups"),
  })[key];
export function omission(s) {
  return (
    t("纳入 ", "Included ") +
    usedRows(s) +
    t(" 行，排除 ", " rows, excluded ") +
    dropped(s) +
    t(" 行", " rows") +
    (dropped(s)
      ? " (" +
        Object.entries(s.omitted)
          .filter(([, n]) => n)
          .map(([k, n]) => reasonLabel(k) + " " + n)
          .join(t("、", ", ")) +
        ")"
      : "")
  );
}
export function requirements(s) {
  if (s.method === "describe")
    return t(
      "描述所选数值列的样本分布。标准差使用 n − 1 作分母。",
      "Describes the selected measurements. Sample SD uses n − 1.",
    );
  return s.method === "paired"
    ? t(
        "每行须是同一对象的两次测量，各对相互独立。小样本时请检查差值分布和异常值。",
        "Each row must represent one matched pair. Pairs must be independent. Check differences for outliers and approximate normality in small samples.",
      )
    : t(
        "两组由不同对象组成，每行是独立观测。小样本时请检查各组分布和异常值。",
        "Use distinct groups of independent observations. Check for outliers and approximate normality within small groups.",
      );
}
export function blocked(reason) {
  return reason === "short"
    ? t(
        "有效观测不足。每组至少两条记录，配对设计至少需要两对。",
        "Need at least two observations per group or two complete pairs.",
      )
    : t(
        "标准误为零或差异接近数值精度，无法可靠计算检验。",
        "Zero standard error or negligible variation prevents a reliable test.",
      );
}
export function description(s) {
  if (s.method === "welch")
    return (
      t("按「", "Group by “") +
      s.fields[0] +
      t("」分组，比较「", "”, compare “") +
      s.fields[1] +
      t("」。", "”.")
    );
  if (s.method === "paired")
    return t(
      "按行配对，比较两次测量。",
      "Compare two measurements matched by row.",
    );
  return t("描述所选指标。", "Summarize the selected measure.");
}

// Generate the same paragraph for the table, the report and project exports.
export function resultsText(s) {
  const r = infer(s),
    labels = names(s);
  const sentences = [
    origin(s) + " · " + modeName(s.method) + t("。", ". "),
    description(s),
    omission(s) + t("。", ". "),
  ];
  s.stats.forEach((row, i) => {
    const prefix =
      (labels.length === 1 ? "" : i === 0 ? "A · " : "B · ") + labels[i];
    sentences.push(
      prefix +
        t("的均值为 ", " had a mean of ") +
        fmt(row.mean) +
        " (n = " +
        row.n +
        (row.sd === null ? "" : ", SD = " + fmt(row.sd)) +
        ")" +
        t("。", ". "),
    );
    if (!r)
      sentences.push(
        t("中位数为 ", "Median ") +
          fmt(row.median) +
          t("，范围为 ", ", range ") +
          fmt(row.min) +
          t(" 至 ", " to ") +
          fmt(row.max) +
          t("。", ". "),
      );
  });
  if (r) {
    sentences.push(
      t("平均差值（B − A）为 ", "Mean difference (B − A) ") + fmt(r.diff),
    );
    if (r.reason) sentences.push(t("。", ". ") + blocked(r.reason));
    else
      sentences.push(
        ", 95% CI [" +
          fmt(r.low) +
          ", " +
          fmt(r.high) +
          "], t(" +
          fmt(r.df) +
          ") = " +
          fmt(r.t) +
          ", " +
          pText(r.p) +
          t("（双侧）。", " (two-sided)."),
      );
  }
  return sentences
    .join(t("", " "))
    .replace(/ +/g, " ")
    .replace(/ +([.,])(?= )/g, "$1")
    .trim();
}

const md = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/([\\\x60*_{}[\]()#+!|~$^])/g, "\\$1");
export function analysisFile(s) {
  const out = [
    "# " + t("实验数据分析 · 待核对", "Experimental analysis · Verify"),
    "",
    md(resultsText(s)),
    "",
    t("## 描述统计", "## Descriptive statistics"),
    "",
    t(
      "| 条件 | n | 均值 | 样本标准差 | 中位数 | 最小值 | 最大值 |",
      "| Condition | n | Mean | Sample SD | Median | Minimum | Maximum |",
    ),
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];
  s.stats.forEach((row, i) =>
    out.push(
      "| " +
        [
          md(names(s)[i]),
          row.n,
          ...[row.mean, row.sd, row.median, row.min, row.max].map((n) =>
            fmt(n),
          ),
        ].join(" | ") +
        " |",
    ),
  );
  out.push(
    "",
    t("## 复算信息", "## Reproduction notes"),
    "",
    md(requirements(s)),
    "",
    t("输入列 · ", "Input columns · ") + s.fields.map(md).join(" / "),
    "",
    t("文件 SHA-256 · ", "File SHA-256 · ") + s.hash,
    "",
    t(
      "请回查行号与纳入条件，核实研究设计。区间与检验均未做多重比较校正。",
      "Review rows, inclusion criteria and study design. Intervals and tests have no multiplicity adjustment.",
    ),
    "",
  );
  return out.join("\n");
}
