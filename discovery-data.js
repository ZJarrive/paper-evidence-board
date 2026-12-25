import { t } from "./locale.js";
import { getDoi, crossrefFields } from "./references.js";
import { citationEdges, tagsOf } from "./research-data.js";
import { terms } from "./retrieval.js";

const clean = (value) =>
  typeof value === "string"
    ? value
        .replace(/<\/?[A-Za-z][^<>]{0,120}>/g, "")
        .replace(/\s+/gu, " ")
        .trim()
    : "";

// Project just the fields that can become a library card. Abstracts, source
// URLs, citation counts and provider-specific scores stay out of the card.
export function parseWorks(json) {
  const items = json?.message?.items;
  if (!Array.isArray(items)) return [];
  const papers = [];
  const seen = new Set();
  for (const item of items) {
    if (!Array.isArray(item?.title) || typeof item.DOI !== "string") continue;
    const title = clean(item.title[0]);
    const link = getDoi(item.DOI);
    if (
      !title ||
      title.length > 2000 ||
      !link ||
      link.length > 2048 ||
      !link.isWellFormed() ||
      /[\p{Cc}\p{Cf}]|\/\.{1,2}(?:\/|$)/u.test(link) ||
      seen.has(link)
    )
      continue;
    const author = Array.isArray(item.author)
      ? item.author.map((a) => ({
          name: clean(a?.name),
          family: clean(a?.family),
          given: clean(a?.given),
        }))
      : [];
    const { authors } = crossrefFields({ author });
    const year = [item.published, item.issued, item["published-online"]]
      .map((date) => date?.["date-parts"]?.[0]?.[0])
      .find(
        (value) =>
          (typeof value === "number" || typeof value === "string") &&
          /^[1-9]\d{3}$/.test(value),
      );
    papers.push({ title, authors, year: year ? String(year) : "", link });
    seen.add(link);
  }
  return papers;
}

// Keep Chinese phrases intact in the editable query. Their overlapping
// bigrams are useful for local ranking but make a poor external search string.
export function suggestedQuery(paper) {
  const words = new Map();
  const text = [...tagsOf(paper), paper.title || ""].join(" ");
  for (const part of text.normalize("NFKC").match(/[\p{L}\p{N}]+/gu) || []) {
    const key = part.toLowerCase();
    if (!terms(part).length || words.has(key)) continue;
    words.set(key, part);
    if (words.size === 12) break;
  }
  return [...words.values()]
    .join(" ")
    .slice(0, 160)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trim();
}

const titleTerms = (paper) => terms(paper.title || "");
const tagTerms = (paper) => tagsOf(paper).flatMap(terms);
function relations(seed, papers) {
  const edges = new Map();
  if (!seed) return edges;
  for (const { source, target, stale } of citationEdges(papers)) {
    if (stale) continue;
    if (source.id === seed.id)
      edges.set(target.id, t("被起点文献引用", "Cited by the seed paper"));
    if (target.id === seed.id)
      edges.set(source.id, t("引用起点文献", "Cites the seed paper"));
  }
  return edges;
}

const preview = (words) =>
  words.slice(0, 4).join(t("、", ", ")) + (words.length > 4 ? "…" : "");

export function recommend(query, papers, { seedId = "", fromYear = 0 } = {}) {
  const seed = seedId && papers.find((p) => p.id === seedId);
  const requested = new Set(terms(query));
  const related = seed ? [...titleTerms(seed), ...tagTerms(seed)] : [];
  const wanted = new Set([...requested, ...related]);
  const edges = relations(seed, papers);
  const ranked = [];
  for (const paper of papers) {
    if (paper === seed) continue;
    if (
      fromYear > 0 &&
      (!/^[1-9]\d{3}$/.test(paper.year) || +paper.year < fromYear)
    )
      continue;
    const hits = (tokens) => [...new Set(tokens.filter((w) => wanted.has(w)))];
    const title = hits(titleTerms(paper));
    const tags = hits(tagTerms(paper));
    const matched = [...new Set([...title, ...tags])];
    const relation = edges.get(paper.id);
    if (!matched.length && !relation) continue;
    const reasons = [];
    if (relation) reasons.push(relation);
    if (title.length)
      reasons.push(t("题名命中 ", "Title matches ") + preview(title));
    if (tags.length)
      reasons.push(t("标签命中 ", "Tag matches ") + preview(tags));
    ranked.push({
      paper,
      matched,
      reason: reasons.join(" · "),
      queryHits: matched.filter((w) => requested.has(w)).length,
      linked: !!relation,
    });
  }
  // Prioritize explicit search words, then direct links, then overlap with
  // the seed. Keep the provider/library order for ties.
  return ranked.sort(
    (a, b) =>
      b.queryHits - a.queryHits ||
      Number(b.linked) - Number(a.linked) ||
      b.matched.length - a.matched.length,
  );
}
