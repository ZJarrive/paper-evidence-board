import { t, language } from "./locale.js";
import { localReview } from "./review-data.js";
import { stages, checkStage, cleanAnalysis } from "./analysis-protocol.js";

export const stageLabel = (key) =>
  ({
    extract: t("证据与贡献", "Evidence"),
    audit: t("研究缺口", "Open questions"),
    design: t("创新方案", "Proposals"),
  })[key];

export function requestFor(question, sources, done) {
  return cleanAnalysis({
    question,
    language,
    sources,
    stage: stages.find((k) => !done[k]),
    extract: done.extract,
    audit: done.audit,
  });
}

// Each request receives only validated earlier stages. A failed step never
// triggers a new model request. Resuming explicitly starts at the first gap.
export async function runAnalysis(
  question,
  sources,
  done,
  signal,
  transport,
  publish,
) {
  const completed = { ...done };
  for (const stage of stages) {
    if (completed[stage]) continue;
    signal.throwIfAborted();
    const input = requestFor(question, sources, completed);
    const reply = await transport(input, signal);
    signal.throwIfAborted();
    completed[stage] = checkStage(input, reply);
    publish(stage, completed[stage]);
  }
  return completed;
}

function numericResult(text) {
  return /\d(?:\.\d+)?\s*(?:分(?!钟)|题|[%％]|points?\b)|(?:均值|得分|平均|准确率|答对|\b(?:scores?|accuracy|mean|median)\b)[^\d。.!?]{0,24}\d/i.test(
    text,
  );
}

function scoreLimit({ quote }) {
  const explicit = quote.match(/满分(?:为)?\s*(\d+(?:\.\d+)?)/);
  if (explicit) return explicit[1];
  // "8 out of 10 participants" is a count, not a grading scale.
  if (!/\b(?:score[ds]?|points?|marks?)\b/i.test(quote)) return;
  return quote.match(
    /\bout of\s+(\d+(?:\.\d+)?)\b(?!\s+(?:participants|patients|students|people|subjects|cases|trials|respondents|users)\b)/i,
  )?.[1];
}

function contribution(text) {
  if (
    /首次|提出|新方法|创新|\b(?:propose|introduce|novel|first (?:method|study|approach))\b/i.test(
      text,
    )
  )
    return t(
      "原句含潜在创新表述。请与最近的同类方法对照，核查具体改进。",
      "A novelty cue appears here. Compare the stated change with the closest prior work.",
    );
  if (
    /重读|对照组|比较|相比|相较|versus|compared|baseline|rereading|control group/i.test(
      text,
    )
  )
    return t(
      "可从对照结果入手，核查指标定义与比较条件。",
      "Check the comparison and how each outcome was measured.",
    );
  if (numericResult(text))
    return t(
      "可提取定量线索，需核查数值的单位与适用条件。",
      "A numerical detail is available. Verify its unit and scope.",
    );
  return t(
    "需回查论文的研究问题、方法和贡献声明。",
    "Check the paper’s question, method and stated contribution.",
  );
}

function auditRules(findings) {
  const ids = findings.map((f) => f.id);
  const pairs = [];
  function add(refs, issue, why, check, change, hypothesis, test, criterion) {
    pairs.push({
      gap: { ids: refs, issue, why, check },
      idea: { gap: pairs.length + 1, change, hypothesis, test, criterion },
    });
  }
  const delays = findings.map(
    (f) => f.quote.match(/第\s*\d+\s*天|\bday\s+\d+\b/i)?.[0],
  );
  const days = new Set(delays.filter(Boolean).map((s) => s.match(/\d+/)[0]));
  if (days.size > 1 || (days.size && delays.includes(undefined))) {
    const markers = delays
      .map((d, i) => ids[i] + " " + (d || t("待回查", "not located")))
      .join(t("、", ", "));
    add(
      ids,
      t("测量时间需要对齐。", "Check whether measurement times align. ") +
        markers,
      t(
        "不同时间的组间差值无法单独说明变化趋势。",
        "Differences at distinct time points alone do not establish a trend.",
      ),
      t(
        "查阅各篇方法和随访表，核对测量间隔、同一批受试者及失访情况。",
        "Check intervals, cohort overlap and attrition in the methods and follow-up tables.",
      ),
      t(
        "在同一批样本上设置多个共同测量时间。",
        "Track the same cohort at matched time points.",
      ),
      t(
        "条件之间的差距会随测量间隔变化。",
        "The difference between conditions changes with delay.",
      ),
      t(
        "固定任务、评分方式与分组，预先指定时间点，估计分组与时间的交互效应。",
        "Keep tasks and scoring fixed, predefine time points and estimate a condition-by-time interaction.",
      ),
      t(
        "若交互效应的区间完全落入预设的等效范围，时间差异假设会被削弱。",
        "An interaction interval inside a prespecified equivalence range would weaken this prediction.",
      ),
    );
  }
  const scales = findings.map(scoreLimit);
  if (new Set(scales.filter(Boolean)).size > 1) {
    add(
      ids.filter((_, i) => scales[i]),
      t("不同摘录的满分不一致。", "Scoring scales differ across passages."),
      t(
        "直接合并原始分数会混淆任务难度、量尺和测量目标。",
        "Pooling raw scores can obscure differences in task, scale and target.",
      ),
      t(
        "核查量表、任务材料与评分细则，确认测量目标能否对应。",
        "Inspect the tasks, scoring rubric and constructs for comparability.",
      ),
      t(
        "用共同题目校准量尺，分开报告不同任务。",
        "Use shared anchor items and report each task separately.",
      ),
      t(
        "不同任务上的组间差异在统一量尺后仍有区别。",
        "Group contrasts still differ by task after calibration.",
      ),
      t(
        "在同一批样本中平衡任务顺序，使用共同题目校准后，逐项估计差异。",
        "Counterbalance task order within a cohort, calibrate on shared items and estimate each contrast.",
      ),
      t(
        "若校准后差异落入预设的等效范围，任务差异假设会被削弱。",
        "Equivalent calibrated contrasts would weaken the task-specific explanation.",
      ),
    );
  }
  const missing = findings
    .filter(
      (f) =>
        numericResult(f.quote) &&
        !/置信区间|标准差|误差|区间估计|confidence interval|\b(?:SD|CI|SE)\b|±/i.test(
          f.quote,
        ),
    )
    .map((f) => f.id);
  if (missing.length) {
    add(
      missing,
      t(
        "所选引文未识别出常用的不确定性标记。",
        "Common uncertainty markers were not detected in these quotes.",
      ),
      t(
        "仅凭数值难以判断差异是否稳定。",
        "Values alone cannot show how stable the difference is.",
      ),
      t(
        "回查样本量、重复次数、离散程度与置信区间。",
        "Check sample sizes, repetitions, dispersion and confidence intervals.",
      ),
      t(
        "增加独立重复与不确定性估计。",
        "Add independent replication and uncertainty estimates.",
      ),
      t(
        "在独立样本中，主要指标的估计值仍处于预设容差内。",
        "An independent estimate will fall within a prespecified tolerance.",
      ),
      t(
        "先定义主要指标和容差，再按原方案独立重复，报告估计值及区间。",
        "Define the primary measure and tolerance, replicate independently and report interval estimates.",
      ),
      t(
        "独立估计明显超出容差时，需重新评估可重复性。",
        "A replication estimate clearly outside tolerance would challenge reproducibility.",
      ),
    );
  }
  if (!pairs.length) {
    add(
      ids,
      t(
        "结论的适用范围还有哪些边界？",
        "What are the limits of the reported conclusions?",
      ),
      t(
        "当前摘录不足以确认结论在其他条件下仍成立。",
        "These passages alone cannot establish transfer to new conditions.",
      ),
      t(
        "对照全文的研究对象、纳入标准和局限部分。",
        "Check populations, inclusion criteria and limitations in the full text.",
      ),
      t(
        "将原有结论放到新的条件下验证。",
        "Test the claim in a second setting.",
      ),
      t(
        "只改变一个关键条件，主要结论仍可复现。",
        "The main finding will hold when a single key condition changes.",
      ),
      t(
        "保留原条件作为对照，预先约定评价标准，在新条件下重复观察。",
        "Keep the original setting as a control and compare observations using predefined criteria.",
      ),
      t(
        "若在新条件下观察到稳定反例，应缩小结论的适用范围。",
        "Consistent counterexamples would narrow the scope of the claim.",
      ),
    );
  }
  return pairs;
}

export function localAnalysis(question, sources) {
  const draft = localReview(question, sources);
  const findings = draft.claims.map((c) => {
    const { id, quote } = c.citations[0];
    return { id, quote, summary: quote, contribution: contribution(quote) };
  });
  const pairs = auditRules(findings);
  const raw = {
    extract: { findings },
    audit: { gaps: pairs.map((p) => p.gap) },
    design: { ideas: pairs.map((p) => p.idea) },
  };
  const done = {};
  for (const stage of stages)
    done[stage] = checkStage(requestFor(question, sources, done), raw[stage]);
  return done;
}
