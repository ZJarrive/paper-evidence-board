import { t } from "./locale.js";
import { compact } from "./evidence.js";
import { getDoi } from "./references.js";

export const factors = Object.freeze(["data", "method", "resources", "prior"]);
const plain = (s) => (typeof s === "string" ? compact(s) : "");
const urls = /(?:[a-z][a-z\d+.-]*:\/\/|\/\/|www\.)[^\s<>"'，。；！？]+/giu;

// Only carry forward evidence referenced by this one gap. Ambiguous IDs
// cannot be resolved by taking whichever record happened to come first.
function linkedEvidence({ gap, sources }) {
  const ids = Array.isArray(gap?.ids) ? gap.ids : [];
  const evidence = [];
  for (const id of new Set(ids)) {
    if (typeof id !== "string" || !/^S(?:[1-9]|10)$/.test(id)) continue;
    const matches = sources?.filter((s) => s?.id === id);
    if (matches?.length !== 1) continue;
    const { quote, locator, text } = matches[0];
    const excerpt = plain(quote);
    if (
      !excerpt ||
      (typeof text === "string" && !plain(text).includes(excerpt))
    )
      continue;
    evidence.push({ id, quote: excerpt, locator: plain(locator) });
  }
  const located =
    evidence.length > 0 &&
    evidence.length === ids.length &&
    evidence.every(
      ({ locator }) =>
        locator && !/^(?:位置待补充|Location pending)$/i.test(locator),
    );
  return { evidence, located };
}

function prompts({ idea, gap }, refs) {
  return {
    data: {
      label: t("数据与授权", "Data and access"),
      prompt: t(
        "对照 " + refs + "，能取得哪些所需数据？授权范围是什么？",
        "Using " + refs + ", which data can you obtain and under what terms?",
      ),
      unknown: t(
        "列出所需字段、来源和使用许可。",
        "List required fields, sources and permissions.",
      ),
      blocked: t(
        "先申请访问权限，或用获准的数据重设问题。",
        "Request access or adapt the question to an approved dataset.",
      ),
      ready: t(
        "抽查一份记录，核实字段、单位和缺失情况。",
        "Inspect one record for fields, units and missing values.",
      ),
    },
    method: {
      label: t("方法与判据", "Method and criteria"),
      prompt:
        t(
          "如何测量并检验以下假设？",
          "How will you measure and test this hypothesis? ",
        ) + plain(idea.hypothesis),
      unknown: t(
        "写明对照、主要指标和反驳条件。",
        "Specify a comparator, primary outcome and falsifying result.",
      ),
      blocked: t(
        "先替换无法测量的指标，再重写检验步骤。",
        "Replace unmeasurable outcomes and revise the test.",
      ),
      ready: t(
        "用一组样例试算指标，检查能否区分预期与反例。",
        "Check that an example and a counterexample produce distinguishable outcomes.",
      ),
    },
    resources: {
      label: t("时间与资源", "Time and resources"),
      prompt:
        t(
          "现有时间、人力和设备能支撑这项验证吗？",
          "Can your schedule, team and equipment support this test? ",
        ) + plain(idea.test),
      unknown: t(
        "估算每次试验的时间、成本和可重复次数。",
        "Estimate time, cost per run and possible repetitions.",
      ),
      blocked: t(
        "缩小试验范围，保留核心对照并重新估算成本。",
        "Reduce scope, keep the core comparison and re-estimate cost.",
      ),
      ready: t(
        "安排一次试运行，记录实际耗时和支出。",
        "Schedule a dry run and log actual time and cost.",
      ),
    },
    prior: {
      label: t("相关工作", "Prior work"),
      prompt:
        t(
          "哪些已有工作处理了这个问题？",
          "Which prior studies cover this issue? ",
        ) + plain(gap.issue),
      unknown: t(
        "记录检索词、最相近的论文和具体差异。",
        "Record search terms, the closest study and specific differences.",
      ),
      blocked: t(
        "若已有相同方案，改为复现或明确新增的检验条件。",
        "If this has been done, plan a replication or specify a new condition.",
      ),
      ready: t(
        "对照最相近论文的全文，复核差异和适用范围。",
        "Check differences and scope against the closest full text.",
      ),
    },
  };
}

function hasBasis(note, key) {
  let value = note.replace(urls, "").trim();
  // A list of retrieved records alone says nothing about their differences.
  if (key === "prior") {
    value = value
      .replace(/(?:doi\s*[:：]?\s*)?10\.\d{4,9}\/[^\s，。；、！？]+/giu, "")
      .replace(/^[\s,，、。;；:：·-]+|[\s,，、。;；:：·-]+$/gu, "");
  }
  return (
    /[\p{L}\p{N}]/u.test(value) &&
    !/^(?:无|有|是|已核对|已就绪|待核对|待补充|未知|暂无|(?:尚|仍)?未(?:核对|检索|确认|获授权|获许可|完成|验证|检查|填写)|ok|yes|no|ready|unknown|none|pending|not (?:checked|yet|confirmed|verified|authorized|available)|n\/?a|tbd)[.。!！]*$/i.test(
      value,
    )
  );
}

export function assess(input, checks = {}) {
  const { evidence, located } = linkedEvidence(input);
  const refs =
    evidence.map((s) => s.id).join(" / ") || t("所选原文", "the passages");
  const promptsByKey = prompts(input, refs);
  const stateNames = {
    unknown: t("待核对", "Needs review"),
    ready: t("已记录依据", "Basis recorded"),
    blocked: t("存在阻碍", "Blocked"),
  };
  const rows = factors.map((key) => {
    const { label, prompt, ...actions } = promptsByKey[key];
    const choice = checks?.[key];
    const note = plain(choice?.note);
    const needsNote = choice?.state === "ready" && !hasBasis(note, key);
    const stale = key === "data" && input.unmatched?.length;
    const missingSource = key === "data" && (!located || stale);
    let state = "unknown";
    if (choice?.state === "blocked") state = "blocked";
    else if (choice?.state === "ready" && !needsNote && !missingSource)
      state = "ready";
    let action = actions[state];
    if (state === "unknown" && stale)
      action =
        input.unmatched.join(", ") +
        t(
          " 与当前文献库未匹配。请对照项目快照核对原文和位置。",
          " do not match the current library. Verify the saved passages and locations.",
        );
    else if (state === "unknown" && missingSource)
      action = t(
        "补齐对应原句和出处位置，再重新生成报告。",
        "Supply the cited passage and location, then rebuild the report.",
      );
    else if (needsNote)
      action =
        t("请补充具体依据。", "Record a specific basis. ") + actions.unknown;
    return {
      key,
      label,
      prompt,
      state,
      stateLabel: stateNames[state],
      note,
      needsNote,
      action,
    };
  });
  const first =
    rows.find((r) => r.state === "blocked") ??
    rows.find((r) => r.state === "unknown");
  const state = first?.state ?? "ready";
  const label =
    state === "ready"
      ? t("可小规模试验", "Ready for a pilot")
      : stateNames[state];
  const summary = first
    ? first.label + " · " + first.action
    : t(
        "先按验证设计试做一次，记录结果和停止条件，再决定是否扩大。",
        "Run a pilot and document outcomes and stopping criteria before scaling up.",
      );
  const limitation = t(
    "判断仅依据所选摘录和读者填写的核对记录。需核实授权、全文与相关工作，仍不能据此认定创新性。",
    "This assessment uses selected excerpts and reader entries. Verify permissions, full texts and related studies before judging originality.",
  );
  return { state, label, summary, rows, evidence, limitation };
}

// Flatten untrusted lines and remove links before escaping Markdown syntax.
function md(value) {
  return plain(value)
    .replace(urls, t("（链接已省略）", "(link omitted)"))
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/([\\\x60*_{}[\]()#+!|~])/g, "\\$1");
}

export function feasibilityMarkdown(input, checks, demo = false, review) {
  const { question, gap, idea } = input;
  const { label, summary, rows, evidence, limitation } = assess(input, checks);
  const id =
    Number.isSafeInteger(idea.gap) && idea.gap > 0 ? "G" + idea.gap : "G?";
  const out = [
    "# " + t("选题可行性核对", "Feasibility review") + " · " + id,
    "",
    "> " + (demo ? t("虚构教学样例 · ", "Fictional sample · ") : "") + label,
    "",
    summary,
    "",
    limitation,
    "",
    "## " + t("研究问题", "Research question"),
    "",
    md(question),
    "",
    "## " + id + " · " + md(gap.issue),
    "",
  ];
  function item(key, value) {
    out.push("- **" + key + "**  " + md(value));
  }
  item(t("影响", "Why it matters"), gap.why);
  item(t("回查步骤", "What to verify"), gap.check);
  item(t("候选方案", "Proposal"), idea.change);
  item(t("待验证假设", "Hypothesis"), idea.hypothesis);
  item(t("验证设计", "Test"), idea.test);
  item(t("反驳条件", "What would weaken it"), idea.criterion);
  out.push(
    "",
    "## " + t("对应引文与位置", "Linked quotations and locations"),
    "",
  );
  if (!evidence.length) out.push(t("待补充原文。", "Source text pending."), "");
  for (const s of evidence) {
    const paper = input.sources.find((source) => source.id === s.id)?.paper;
    const citation = [
      paper?.title,
      paper?.authors,
      paper?.year,
      getDoi((paper?.link || "").split(/[?#]/)[0]),
      s.locator || t("位置待补充", "Location pending"),
    ].filter(Boolean);
    out.push(
      "### " + s.id + " · " + md(citation.join(" · ")),
      "",
      "> " + md(s.quote),
      "",
    );
  }
  out.push("## " + t("读者核对记录", "Reader checks"), "");
  for (const row of rows) {
    out.push("### " + row.label + " · " + row.stateLabel, "");
    item(t("核对依据", "Basis"), row.note || t("未填写", "Not recorded"));
    item(t("下一步", "Next step"), row.action);
    out.push("");
  }
  if (review) {
    const source = evidence.find((s) => s.id === review.sourceId);
    const factor = rows.find((r) => r.key === review.factor);
    if (
      factor &&
      source &&
      review.quote &&
      source.quote.includes(review.quote)
    ) {
      out.push(
        "## " +
          t("模型意见 · 待核对", "AI advice · Verify") +
          " · " +
          md(review.provider),
        "",
      );
      item(factor.label, review.concern);
      out.push("", "> " + source.id + " · " + md(review.quote), "");
      item(t("建议行动", "Action"), review.next);
      item(t("暂停条件", "Pause if"), review.stop);
      out.push("");
    }
  }
  return out.join("\n");
}
