import { language, t } from "./locale.js";
import { getDoi } from "./references.js";
import { describe } from "./research-data.js";
import { stageLabel } from "./report-data.js";

export const scopeNote = () =>
  t(
    "已核对引文与来源编号，解读仍需人工复核。缺口仅针对所选摘录，创新方案须查阅全文和相关工作后再验证。",
    "Quotation matches and source IDs are checked. Verify interpretations separately. Gaps apply only to these excerpts. Check full texts and prior work before testing proposals.",
  );
export function sections(done, sources) {
  const parts = [];
  if (done.extract)
    parts.push({
      stage: "extract",
      title: stageLabel("extract"),
      rows: done.extract.findings.map((f) => {
        const source = sources.find((s) => s.id === f.id);
        return {
          title: source.paper.title,
          refs: [f.id],
          lines: [
            ...(f.summary !== f.quote
              ? [[t("模型解读", "Model interpretation"), f.summary]]
              : []),
            [t("贡献线索", "Possible contribution"), f.contribution],
          ],
          quote: f.quote,
          locator: source.locator,
        };
      }),
    });
  if (done.audit)
    parts.push({
      stage: "audit",
      title: stageLabel("audit"),
      rows: done.audit.gaps.map((g, i) => ({
        title: "G" + (i + 1) + " · " + g.issue,
        refs: g.ids,
        lines: [
          [t("影响", "Why it matters"), g.why],
          [t("回查步骤", "What to verify"), g.check],
        ],
      })),
    });
  if (done.design)
    parts.push({
      stage: "design",
      title: stageLabel("design"),
      rows: done.design.ideas.map((a) => ({
        title: "G" + a.gap + " · " + a.change,
        refs: done.audit.gaps[a.gap - 1].ids,
        lines: [
          [t("待验证假设", "Hypothesis"), a.hypothesis],
          [t("验证设计", "Study design"), a.test],
          [t("反驳条件", "What would weaken it"), a.criterion],
        ],
      })),
    });
  // A matching quotation cannot establish the statistical interpretation.
  // Keep this reader reminder separate from both quotes and model requests.
  for (const part of parts) {
    for (const row of part.rows) {
      const text = [
        row.title,
        row.quote,
        ...row.lines.map(([, value]) => value),
      ].join(" ");
      if (
        /显著|[pP]\s*值|\bsignifican(?:ce|t|tly)\b|\bp[- ]?value\b/i.test(text)
      )
        row.lines.push([
          t("统计核对提示", "Statistical check"),
          t(
            "仅凭组均值无法判断显著性。请核对样本量、变异程度和检验方法。差异不显著也不能证明两组等效。",
            "Group means alone cannot establish significance. Check sample size, variation and the test used. A nonsignificant difference does not establish equivalence.",
          ),
        ]);
    }
  }
  return parts;
}
const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const md = (value) =>
  esc(String(value).replace(/\s+/gu, " ")).replace(
    /([\\\x60*_{}[\]()#+!|~])/g,
    "\\$1",
  );

export function reportFile(
  { question, demo, sources, done, method, checks },
  format,
) {
  if (!done.design || !done.audit || !done.extract) throw Error("incomplete");
  const heading = t("论文阅读报告", "Reading report");
  const status = [
    demo ? t("虚构教学样例", "Fictional sample") : "",
    method,
    checks.length && checks.every((c) => c.checked)
      ? t("读者已勾选全部核对项", "Reader marked all checks")
      : t("待人工核对", "Review needed"),
  ]
    .filter(Boolean)
    .join(" · ");
  // A stored URL may be a private sharing link. Only export a DOI.
  const bibliography = sources.map(({ id, paper, locator }) =>
    [
      id,
      paper.title,
      describe(paper),
      locator,
      getDoi((paper.link || "").split(/[?#]/)[0]),
    ]
      .filter(Boolean)
      .join(" · "),
  );
  const refsTitle = t("原文出处", "Sources");
  const checkTitle = t("读者核对记录", "Reader checklist");
  const blocks = sections(done, sources);
  const checklist = checks.map((c) => (c.checked ? "☑ " : "☐ ") + c.label);
  if (format === "md") {
    const out = [
      "# " + heading + " · " + md(question),
      "",
      "> " + md(status),
      "",
      md(scopeNote()),
      "",
    ];
    for (const b of blocks) {
      out.push("## " + b.title, "");
      for (const r of b.rows) {
        out.push(
          "### " +
            md(r.title) +
            "  " +
            r.refs.map((id) => "[" + id + "]").join(" "),
          "",
        );
        if (r.quote) out.push("> " + md(r.quote), "", md(r.locator), "");
        for (const [label, value] of r.lines)
          out.push("- **" + label + "**  " + md(value));
        out.push("");
      }
    }
    out.push(
      "## " + refsTitle,
      "",
      ...bibliography.map((v) => "- " + md(v)),
      "",
      "## " + checkTitle,
      "",
      ...checklist.map((v) => "- " + md(v)),
      "",
    );
    return out.join("\n");
  }
  if (format !== "html") throw Error("format");
  const paper = blocks
    .map(
      (b) =>
        "<section><h2>" +
        b.title +
        "</h2>" +
        b.rows
          .map(
            (r) =>
              "<article><h3>" +
              esc(r.title) +
              " " +
              r.refs
                .map((id) => '<a href="#' + esc(id) + '">' + esc(id) + "</a>")
                .join(" ") +
              "</h3>" +
              (r.quote
                ? "<blockquote>" +
                  esc(r.quote) +
                  "<small>" +
                  esc(r.locator) +
                  "</small></blockquote>"
                : "") +
              r.lines
                .map(
                  ([label, value]) =>
                    "<p><b>" + label + "</b> " + esc(value) + "</p>",
                )
                .join("") +
              "</article>",
          )
          .join("") +
        "</section>",
    )
    .join("");
  return (
    '<!doctype html><html lang="' +
    (language === "zh" ? "zh-CN" : "en") +
    '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>' +
    heading +
    " · " +
    esc(question) +
    "</title>" +
    "<style>@page{size:A4;margin:17mm}body{font:16px/1.7 system-ui,sans-serif;color:#183d3e;max-width:820px;margin:40px auto;padding:0 5%;overflow-wrap:anywhere}header{border-top:5px solid #20665c;padding-top:18px}h1{font-size:1.7em;line-height:1.4}h2{font-size:1.25em;border-bottom:1px solid #9ab6ae;padding-bottom:8px;margin-top:28px}h3{font-size:1.06em;margin:10px 0}h2,h3{break-after:avoid}b{color:#226a60;margin-right:6px}p{margin:6px 0}article{break-inside:avoid;margin-bottom:20px}blockquote{background:#eef5f1;padding:12px 18px;border-left:3px solid #6aa398;margin:12px 0}small{display:block;color:#496565}a{font-size:.85em;color:#236e64}em{color:#7e5216;font-style:normal}footer{border-top:1px solid #c4d6ce;margin-top:26px;padding-top:12px;font-size:12px}@media print{body{font-size:10.5pt;padding:0;margin:0}a{text-decoration:none}}</style>" +
    "<body><header><b>PAPER EVIDENCE BOARD  /  " +
    heading +
    "</b><h1>" +
    esc(question) +
    "</h1><em>" +
    esc(status) +
    "</em><p>" +
    esc(scopeNote()) +
    "</p></header>" +
    paper +
    "<h2>" +
    refsTitle +
    "</h2>" +
    bibliography
      .map(
        (entry, i) =>
          '<p id="' + esc(sources[i].id) + '">' + esc(entry) + "</p>",
      )
      .join("") +
    "<h2>" +
    checkTitle +
    "</h2>" +
    checklist.map((entry) => "<p>" + esc(entry) + "</p>").join("") +
    "<footer>研读札记 · Paper Evidence Board</footer></body></html>"
  );
}
