import { diverse } from "./retrieval.js";

// Match the two lists on the exact source window, never on text alone.
const key = (p) =>
  JSON.stringify([p.paperId, p.indexed, p.sourceIndex, p.location, p.text]);
export function fuse(lexical, semantic) {
  const rows = new Map();
  for (const [label, list] of [
    ["keywordRank", lexical],
    ["vectorRank", semantic],
  ]) {
    list.forEach((item, i) => {
      const k = key(item);
      const prior = rows.get(k);
      const row = {
        ...item,
        ...prior,
        [label]: i + 1,
        score: (prior?.score || 0) + 1 / (60 + i + 1),
      };
      rows.set(k, row);
    });
  }
  return [...rows.values()].sort((a, b) => b.score - a.score);
}
export function similarity(a, b) {
  if (a.length !== b.length) throw Error("dimensions");
  return a.reduce((total, value, i) => total + value * b[i], 0);
}
export const maxWindows = 160;
export async function vectorHits(
  mode,
  question,
  parts,
  lexical,
  encode,
  progress,
) {
  const queries = await encode(question, true);
  const semantic = [];
  for (const [index, part] of parts.entries()) {
    const vectors = await encode(part.text);
    let cosine = -1;
    for (const q of queries)
      for (const v of vectors) cosine = Math.max(cosine, similarity(q, v));
    if (cosine >= 0.5)
      semantic.push({ ...part, matched: [], cosine, score: cosine });
    if (index % 4 === 0 || index === parts.length - 1)
      progress(index + 1, parts.length);
  }
  semantic.sort((a, b) => b.score - a.score);
  return diverse(mode === "hybrid" ? fuse(lexical, semantic) : semantic);
}
