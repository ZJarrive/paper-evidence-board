import { getDoi } from "./references.js";
import { t } from "./locale.js";

export const dimensions = [
  ["objective", "研究问题", "Question"],
  ["method", "研究方法", "Method"],
  ["finding", "主要结果", "Findings"],
  ["limitation", "局限与待核对", "Limits and open questions"],
];
export function passages(paper) {
  return [
    { quote: paper.quote, location: paper.location },
    ...(paper.excerpts || []),
  ].filter((p) => p.quote?.trim());
}
export function tagsOf(paper) {
  return [
    ...new Set(
      (paper.tags || "")
        .split(/[,，、;；]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}
export const describe = (p) => [p.authors, p.year].filter(Boolean).join(" · ");
export function comparisonRows(papers) {
  const rows = [
    [t("作者与年份", "Authors & year"), (p) => describe(p)],
    ...dimensions.map(([field, zh, en]) => [t(zh, en), (p) => p[field]]),
    [
      t("原文证据", "Source passages"),
      (p) =>
        passages(p)
          .map(
            (e) =>
              e.quote +
              "\n— " +
              (e.location || t("位置待补充", "Location pending")),
          )
          .join("\n\n"),
    ],
    [t("个人笔记", "Personal notes"), (p) => p.notes],
    [t("标签", "Tags"), (p) => tagsOf(p).join(" · ")],
    [t("原文链接", "DOI / URL"), (p) => p.link],
  ];
  return rows.map(([label, get]) => [
    label,
    ...papers.map((p) => get(p) || ""),
  ]);
}
export function comparisonMarkdown(papers) {
  const cell = (value) =>
    (value || t("未记录", "Not recorded"))
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll("\\", "&#92;")
      .replaceAll("|", "&#124;")
      .replace(/\r?\n/g, "<br>");
  const header = [t("对比项", "Field"), ...papers.map((p) => p.title)];
  return [header, header.map(() => "---"), ...comparisonRows(papers)]
    .map((row) => "| " + row.map(cell).join(" | ") + " |")
    .join("\n");
}

// An edge belongs to the citing card. Discard invalid and repeated IDs on restore.
export function normalizeReferences(raw, own) {
  const ids = new Set([own]);
  if (!Array.isArray(raw)) return [];
  const valid = [];
  for (const item of raw) {
    if (!item || typeof item.id !== "string" || !item.id || ids.has(item.id))
      continue;
    ids.add(item.id);
    const location =
      typeof item.location === "string" ? item.location.slice(0, 300) : "";
    const cross =
      item.origin === "crossref" &&
      typeof item.from === "string" &&
      typeof item.to === "string" &&
      getDoi(item.from) &&
      getDoi(item.to);
    valid.push(
      cross
        ? {
            id: item.id,
            origin: "crossref",
            from: getDoi(item.from),
            to: getDoi(item.to),
            location,
          }
        : { id: item.id, origin: "manual", location },
    );
  }
  return valid;
}
export function pruneReferences(papers, timestamp) {
  const ids = new Set(papers.map((p) => p.id));
  return papers.map((p) => {
    const refs = (p.references || []).filter(
      (r) => ids.has(r.id) && r.id !== p.id,
    );
    return refs.length === p.references?.length
      ? p
      : { ...p, references: refs, updated: timestamp ?? p.updated };
  });
}
export function changedDoi(source, target, ref) {
  return (
    ref.origin === "crossref" &&
    (getDoi(source.link) !== ref.from || getDoi(target.link) !== ref.to)
  );
}
export function citationEdges(papers) {
  const cards = new Map(papers.map((p) => [p.id, p]));
  const edges = [];
  for (const source of papers) {
    for (const ref of source.references || []) {
      const target = cards.get(ref.id);
      if (!target || target.id === source.id) continue;
      const stale = changedDoi(source, target, ref);
      edges.push({ source, target, ref, stale });
    }
  }
  return edges;
}
export function referenceCandidates(source, papers, message) {
  const from = getDoi(source.link);
  if (!from || getDoi(String(message?.DOI || "")) !== from)
    throw new Error("mismatch");
  const references = new Map();
  for (const r of Array.isArray(message.reference) ? message.reference : []) {
    const doi = getDoi(String(r?.DOI || ""));
    if (doi && doi !== from)
      references.set(doi, String(r.key || "").slice(0, 200));
  }
  return papers.flatMap((p) => {
    const to = getDoi(p.link);
    if (
      p.id === source.id ||
      !references.has(to) ||
      source.references?.some((r) => r.id === p.id)
    )
      return [];
    return [
      {
        paper: p,
        ref: {
          id: p.id,
          origin: "crossref",
          from,
          to,
          location: references.get(to),
        },
      },
    ];
  });
}
