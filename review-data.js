import { t } from "./locale.js";
import { terms, windows } from "./retrieval.js";
import { passages, describe } from "./research-data.js";
import { compact } from "./evidence.js";

export function choicesFor(paper, carried) {
  const result = [];
  const seen = new Set();
  function add(text, locator) {
    const key = JSON.stringify([text, locator]);
    if (text.length >= 6 && !seen.has(key)) {
      seen.add(key);
      result.push({ text, locator });
    }
  }
  if (carried) add(carried.text, carried.locator);
  for (const p of passages(paper))
    for (const text of windows(p.quote))
      add(text, p.location || t("位置待补充", "Location pending"));
  return result;
}

function sentences(text) {
  const lines = compact(text)
    .split(/(?<=[。！？])|(?<=[.!?])\s+/u)
    .filter((line) => line.trim().length >= 6 && line.trim().length <= 480);
  return lines.length
    ? lines.map((s) => s.trim())
    : [
        text
          .slice(0, 480)
          .replace(/[\uD800-\uDBFF]$/, "")
          .trim(),
      ];
}

// Extract only complete source sentences where possible. Metadata, notes and
// manually recorded findings never contribute to the source sentence score.
export function localReview(topic, sources) {
  const q = new Set(terms(topic));
  const df = new Map();
  for (const source of sources)
    for (const token of new Set(terms(source.text)))
      df.set(token, (df.get(token) || 0) + 1);

  const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
  const words = Array.from(segmenter.segment(topic), (s) =>
    s.segment.toLowerCase(),
  );
  const shared = [...new Set(words)].filter(
    (word) =>
      word.length >= 2 &&
      terms(word).length &&
      !/\d/.test(word) &&
      sources.filter((s) => s.text.toLowerCase().includes(word)).length >= 2,
  );
  const scored = sources.map((source) => {
    const best = sentences(source.text)
      .map((quote) => {
        const words = new Set(terms(quote));
        let score = 0;
        for (const w of words)
          score += (q.has(w) ? 3 : 0) + (df.get(w) > 1 ? 1 : 0);
        return { quote, score: score / Math.sqrt(words.size || 1) };
      })
      .sort((a, b) => b.score - a.score)[0];
    return { source, quote: best.quote };
  });

  const delays = sources.map((s) => [
    s.id,
    s.text.match(/第\s*\d+\s*天|\bday\s+\d+\b/i)?.[0],
  ]);
  const timing =
    delays.filter(([, day]) => day).length >= 2
      ? t("时间标注为 ", "Time markers: ") +
        delays
          .map(([id, day]) => id + " " + (day || t("需回查", "check source")))
          .join(t("、", ", ")) +
        t("。", ". ")
      : "";
  const coverage =
    timing +
    (shared.length
      ? t("多篇原文共同涉及", "Several passages share the topic terms ") +
        shared
          .slice(0, 3)
          .map((word) => "“" + word + "”")
          .join(t("、", ", ")) +
        t(
          "。以下按出处列出相关原句。",
          ". Selected sentences follow by source.",
        )
      : t(
          "所选摘录未命中共同的主题词，需核对各研究的可比性。",
          "The passages have no shared query terms. Check whether comparisons are justified.",
        ));
  return {
    claims: scored.map(({ source, quote }) => ({
      text:
        t(
          "《" + source.paper.title + "》记载，",
          "“" + source.paper.title + "” reports ",
        ) +
        "“" +
        quote +
        "”",
      citations: [{ id: source.id, quote }],
    })),
    coverage,
    limitation: t(
      "本机摘要每篇只选一处原文。请对照研究对象、测量时间和计分单位，核实哪些结果可以直接比较。",
      "This extractive summary uses one quotation per paper. Check populations, timing and measurement units before comparing outcomes.",
    ),
  };
}
export const cite = (s) =>
  [s.paper.title, describe(s.paper), s.locator, s.paper.link]
    .filter(Boolean)
    .join(" · ");
function safe(s) {
  return String(s)
    .replace(/\s+/g, " ")
    .replace(/([\\\x60*_{}[\]()<>#!|])/g, "\\$1");
}
export function reviewMarkdown(topic, sources, result, label, demo) {
  const lines = [
    "# " + safe(topic),
    "",
    "> " +
      (demo ? t("虚构样例 · ", "Fictional sample · ") : "") +
      label +
      " · " +
      t("待人工核对", "Pending human review"),
    "",
  ];
  if (result.coverage) lines.push(safe(result.coverage), "");
  for (const c of result.claims)
    lines.push(
      safe(c.text) +
        " " +
        [...new Set(c.citations.map((ref) => "[" + ref.id + "]"))].join(" "),
      "",
    );
  lines.push(
    "## " + t("局限与待核对", "Limitations and open questions"),
    "",
    safe(result.limitation),
    "",
    "## " + t("来源与引文", "Sources and quotations"),
    "",
  );
  for (const source of sources) {
    lines.push("- [" + source.id + "] " + safe(cite(source)));
    const quotes = result.claims.flatMap((c) =>
      c.citations.filter((ref) => ref.id === source.id).map((ref) => ref.quote),
    );
    for (const quote of new Set(quotes))
      lines.push("  - “" + safe(quote) + "”");
  }
  return lines.join("\n") + "\n";
}
