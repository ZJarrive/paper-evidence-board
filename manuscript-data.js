import { t } from "./locale.js";
import { compact } from "./evidence.js";
import { assess } from "./feasibility.js";
import { getDoi } from "./references.js";
import { resultsText } from "./experiment-report.js";

const links =
  /(?:https?:\/\/|file:\/\/|ftp:\/\/|\/\/|www\.)[^\s<>"'，。；！？]+/giu;
const pending = () => t("待补充", "To complete");
const text = (value) => (typeof value === "string" ? compact(value) : "");
const omitLinks = (value) =>
  text(value).replace(links, t("（链接已省略）", "(link omitted)"));
const bracketed = /[\[【［]([^\]】］\n]+)[\]】］]/gu;

// Keep editorial text unlinked. A typed source marker is allowed only if
// its ID resolves to an excerpt with a location in this proposal.
function edited(value, ids) {
  if (typeof value !== "string") throw Error("invalid");
  const clean = omitLinks(value);
  for (const [, group] of clean.normalize("NFKC").matchAll(bracketed)) {
    for (const id of group.toUpperCase().match(/\bS\d+\b/g) || [])
      if (!ids.includes(id)) throw Error("reference");
  }
  return clean || pending();
}

function sourceList({ gap, sources }) {
  const ids = gap?.ids;
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 5 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => typeof id !== "string" || !/^S(?:[1-9]|10)$/.test(id))
  )
    throw Error("reference");
  if (!Array.isArray(sources)) throw Error("unmatched");
  const cited = [];
  for (const id of ids) {
    const matches = sources.filter((s) => s?.id === id);
    const s = matches[0];
    const quote = text(s?.quote);
    if (
      matches.length !== 1 ||
      quote.length < 6 ||
      quote.length > 480 ||
      !text(s.text).includes(quote)
    )
      throw Error("unmatched");
    const locator = text(s.locator).replace(links, "").trim();
    const title = text(s.paper?.title).replace(links, "").trim();
    if (
      !title ||
      !locator ||
      /^(?:位置待补充|Location pending)$/i.test(locator)
    )
      continue;
    const doi = getDoi(text(s.paper.link).split(/[?#]/)[0]);
    const citation = [
      title,
      omitLinks(s.paper.authors),
      text(s.paper.year),
      doi,
      locator,
    ]
      .filter(Boolean)
      .join(" · ");
    cited.push({ id, citation: omitLinks(citation), quote: omitLinks(quote) });
  }
  return cited;
}

// These are prospective templates, not measurements recovered from a paper.
function experiment(change, test) {
  if (
    /共同测量时间|匹配时间点|matched time points|condition-by-time/i.test(
      change + " " + test,
    )
  )
    return {
      comparison: t(
        "拟在各组使用相同的任务和测量时点。待补充具体组别、分配方式和随访间隔。",
        "Use the same tasks and timing across groups. Specify groups, allocation and follow-up intervals.",
      ),
      outcome: t(
        "拟跟踪各时点的组间差值及其变化。待补充主要评分指标、单位和基准时点。",
        "Track how group contrasts change over time. Specify the primary score, unit and baseline visit.",
      ),
    };
  if (
    /校准量尺|共同题目|anchor items|calibrat.*scale/i.test(change + " " + test)
  )
    return {
      comparison: t(
        "拟比较各任务在量尺校准前后的差异。待补充共同题目与任务顺序安排。",
        "Compare tasks before and after calibration. Specify anchor items and task order.",
      ),
      outcome: t(
        "拟按任务分别报告统一量尺下的差值。待补充量尺、计分规则与校准误差的处理方法。",
        "Report task-level differences on a common scale. Specify the scale, scoring and handling of calibration error.",
      ),
    };
  if (
    /独立重复|independent replication|replicate independently/i.test(
      change + " " + test,
    )
  )
    return {
      comparison: t(
        "拟将独立重复的估计值与原研究进行对照。待补充原估计的出处与重复条件。",
        "Compare an independent estimate with the original. Specify the original source and replication conditions.",
      ),
      outcome: t(
        "拟报告重复估计与原估计的差值及其区间。待补充主要指标和允许偏差的依据。",
        "Report the difference between estimates and its interval. Specify the measure and justify the tolerance.",
      ),
    };
  return {
    comparison: t(
      "待补充基线、对照条件、分组方式和保持不变的因素。",
      "To complete — baseline, comparator, allocation and factors held constant.",
    ),
    outcome: t(
      "待补充主要指标、单位和测量时点，说明如何检验假设。",
      "To complete — primary outcome, units, measurement timing and how the outcome tests the hypothesis.",
    ),
  };
}

export function createDraft({ question, idea, gap }) {
  const change = omitLinks(idea.change);
  const test = omitLinks(idea.test);
  const why = omitLinks(gap.why);
  const topic = omitLinks(question);
  const hypothesis = omitLinks(idea.hypothesis);
  const title =
    t("研究计划 · ", "Study plan · ") + change.replace(/[。.]+$/u, "");
  const sample = t(
    "待补充研究对象、纳入与排除条件、样本量依据、数据来源及授权范围。",
    "To complete — study population, eligibility, sample size rationale, data source and permissions.",
  );
  const { comparison, outcome } = experiment(change, test);
  const analysis =
    test +
    t(
      "待补充估计方法、不确定性报告和缺失数据处理。",
      " Specify the estimator, uncertainty reporting and treatment of missing data.",
    );
  const intro = t(
    "本研究关注“" +
      topic +
      "”这一问题。" +
      why +
      "为此，我们拟检验假设“" +
      hypothesis.replace(/。$/u, "") +
      "”。",
    "We ask “" +
      topic +
      "” The selected passages warrant caution. " +
      why +
      " We propose to test the following hypothesis. " +
      hypothesis,
  );
  const methods = t(
    "取得数据授权并确认纳入条件后，我们计划开展以下验证。" +
      test +
      "试验前将明确判据。" +
      omitLinks(idea.criterion),
    "After confirming access and eligibility, we plan the following test. " +
      test +
      " We will define the decision criterion in advance. " +
      omitLinks(idea.criterion),
  );
  return {
    title,
    weeks: 8,
    sample,
    comparison,
    outcome,
    analysis,
    intro,
    methods,
  };
}

export function schedule(weeks) {
  if (!Number.isInteger(weeks) || weeks < 4 || weeks > 52) throw Error("weeks");
  const phases = [
    [
      t("核查依据", "Verify evidence"),
      t(
        "核对原文、相关工作和授权范围，列出尚未解决的阻碍。",
        "Review the sources, prior work, permissions and unresolved blockers.",
      ),
    ],
    [
      t("确定方案", "Finalize the protocol"),
      t(
        "明确样本、对照、指标、分析步骤和停止条件。",
        "Specify the sample, comparison, outcomes, analysis and stopping rules.",
      ),
    ],
    [
      t("小规模试验", "Run a pilot"),
      t(
        "条件具备后再试做，记录偏差、缺失与实际消耗。",
        "Proceed only once prerequisites are met. Log deviations, missing observations and costs.",
      ),
    ],
    [
      t("复核与写作", "Review and write"),
      t(
        "对照预定判据复核数据，报告局限及仍未解决的问题。",
        "Check data against predefined criteria and report limitations and open questions.",
      ),
    ],
  ];
  return phases.map(([title, task], i) => {
    const start = Math.floor((i * weeks) / phases.length) + 1;
    const end = Math.floor(((i + 1) * weeks) / phases.length);
    const period =
      start === end
        ? t("第 " + start + " 周", "Week " + start)
        : t("第 " + start + "–" + end + " 周", "Weeks " + start + "–" + end);
    return { period, title, task };
  });
}

export function manuscript(
  input,
  checks,
  draft,
  demo = false,
  completed = [],
  experiment,
) {
  const { question, idea, gap } = input;
  if (![1, 2, 3].includes(idea.gap)) throw Error("invalid");
  const phases = schedule(draft.weeks);
  const sources = sourceList(input);
  const ids = sources.map((s) => s.id);
  const missing = ids.length !== gap.ids.length;
  const result = assess(
    { ...input, sources: input.sources.filter((s) => ids.includes(s.id)) },
    checks,
  );
  const notice = [
    demo ? t("虚构教学样例。", "Fictional teaching sample.") : "",
    input.unmatched?.length
      ? input.unmatched.join(", ") +
        t(
          " 为项目快照，未匹配当前文献库，请回查原文。",
          " from a saved snapshot. Verify against the original as the current library did not match.",
        )
      : "",
    t(
      "本稿为研究计划。缺口仅针对所选摘录，写作草稿和研究假设均待核实。",
      "Study plan only. Gaps refer to the selected excerpts. Verify the writing and hypotheses.",
    ),
    missing
      ? t(
          "部分题录或位置待核对，已省略对应引文。",
          "Some references or locations need review. Those quotations are omitted.",
        )
      : "",
  ]
    .filter(Boolean)
    .join(t("", " "));
  const item = (label, value, refs = []) => ({
    label,
    text: omitLinks(value) || pending(),
    refs,
  });
  const field = (label, key) => item(label, edited(draft[key], ids));
  const sections = [
    {
      title: t("研究问题与缺口", "Question and gap") + " · G" + idea.gap,
      items: [
        item(t("研究问题", "Question"), question),
        item(t("摘录中的缺口", "Gap in the excerpts"), gap.issue, ids),
        item(t("影响", "Why it matters"), gap.why),
        item(t("回查步骤", "What to verify"), gap.check),
      ],
    },
    {
      title: t("研究设想", "Proposed study"),
      items: [
        item(t("拟议改进", "Proposed change"), idea.change),
        item(t("待验证假设", "Hypothesis"), idea.hypothesis),
        item(t("反驳条件", "What would weaken it"), idea.criterion),
      ],
    },
    {
      title: t("实验设计", "Experimental design"),
      items: [
        field(t("样本与授权", "Sample and permissions"), "sample"),
        field(t("对照条件", "Comparison"), "comparison"),
        field(t("主要指标", "Primary outcome"), "outcome"),
        field(t("分析方法", "Analysis"), "analysis"),
      ],
    },
    {
      title: t("可行性与下一步", "Feasibility and next steps"),
      items: [
        ...(result.state === "ready"
          ? [item(result.label, result.summary)]
          : []),
        ...result.rows.map((row) =>
          item(row.label + " · " + row.stateLabel, row.action),
        ),
      ],
    },
    {
      title: t("进度安排", "Schedule"),
      items: phases.map((p, i) =>
        item(
          p.period +
            " · " +
            p.title +
            (completed[i] ? t(" · 自报完成", " · Marked complete") : ""),
          p.task,
        ),
      ),
    },
    {
      title: t("论文草稿 · 待核对", "Manuscript draft · Verify"),
      items: [
        field(t("引言", "Introduction"), "intro"),
        field(t("方法", "Methods"), "methods"),
        item(
          experiment
            ? t("结果草稿 · 待核对", "Results draft · Verify")
            : t("结果", "Results"),
          experiment
            ? resultsText(experiment) +
                " " +
                t(
                  "请按原始表格核对设计、纳入行与单位。",
                  "Verify the design, included rows and units against the original table.",
                ) +
                " SHA-256 " +
                experiment.hash
            : t(
                "待填写。仅在取得并核实数据后报告实际分析样本、估计值和不确定性。",
                "To complete after verification. Report the analyzed sample, estimates and uncertainty.",
              ),
        ),
        item(
          t("讨论", "Discussion"),
          t(
            "待填写。根据实际结果核对假设，讨论替代解释、局限和适用范围。",
            "To complete after analysis. Revisit the hypothesis and discuss alternative explanations, limitations and scope.",
          ),
        ),
      ],
    },
  ];
  return {
    title: edited(draft.title, ids),
    status: result.label,
    notice,
    sections,
    sources,
  };
}
