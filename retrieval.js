import { compact } from "./evidence.js";
import { passages } from "./research-data.js";
const stopWords = new Set(
  "a an in to of the and or is are at with for what which where when why how from on by was were did do does between than that this for these those paper study about compare effect effects result results evidence research 什么 如何 是否 哪些 研究 结果 影响 证据 论文 之间 对比 比较".split(
    " ",
  ),
);

// Use adjacent Chinese characters rather than relying on a browser-specific dictionary.
export function terms(text) {
  const result = [];
  const parts =
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(
        /\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{Letter}\p{Number}])+/gu,
      ) || [];
  for (const part of parts) {
    if (/^\p{Script=Han}/u.test(part)) {
      const chars = Array.from(part);
      for (let i = 1; i < chars.length; i++) {
        const pair = chars[i - 1] + chars[i];
        if (!/[的与]/.test(pair) && !stopWords.has(pair)) result.push(pair);
      }
    } else if ((part.length > 1 || /^\d$/.test(part)) && !stopWords.has(part))
      result.push(part);
  }
  return result;
}
export function* windows(text) {
  const value = compact(text);
  let start = 0;
  while (start < value.length) {
    let end = Math.min(value.length, start + 760);
    if (end < value.length) {
      const cut = value.slice(start + 480, end).search(/[。！？]|[.!?]\s/u);
      if (cut !== -1) end = start + 481 + cut;
      if (/[\uD800-\uDBFF]/.test(value[end - 1])) end--;
    }
    const chunk = value.slice(start, end).trim();
    if (chunk) yield chunk;
    if (end === value.length) break;
    start = end - 80;
    if (/[\uDC00-\uDFFF]/.test(value[start])) start++;
  }
}
function* sourceChunks(paper, doc) {
  const seen = new Set();

  function* add(quote, location, indexed, sourceIndex) {
    for (const text of windows(quote)) {
      const key = location + "\n" + text;
      if (seen.has(key)) continue;
      seen.add(key);
      yield { paperId: paper.id, text, location, indexed, sourceIndex };
    }
  }
  for (const [i, e] of passages(paper).entries())
    yield* add(e.quote, e.location || "", false, i);
  if (doc)
    for (const [i, page] of doc.pages.entries())
      yield* add(page, doc.name + " · PDF p. " + (i + 1), true, i);
}

// BM25 for the query vocabulary only. No title/notes can create a match.
export function createSearch(question, collect) {
  const query = new Set(terms(question));
  const df = new Map(),
    matches = [];
  let count = 0,
    total = 0;
  function add(paper, document) {
    if (!query.size && !collect) return;
    for (const part of sourceChunks(paper, document)) {
      collect?.(part);
      const words = terms(part.text);
      if (!words.length) continue;
      count++;
      total += words.length;
      const frequencies = new Map();
      for (const word of words)
        if (query.has(word))
          frequencies.set(word, (frequencies.get(word) || 0) + 1);
      if (!frequencies.size) continue;
      for (const token of frequencies.keys())
        df.set(token, (df.get(token) || 0) + 1);
      matches.push({ part, frequencies, length: words.length });
    }
  }
  function lexical() {
    if (!count) return [];
    const average = total / count;
    const scored = matches
      .map(({ part, frequencies, length }) => {
        let score = 0;
        for (const [token, frequency] of frequencies) {
          const n = df.get(token);
          const idf = Math.log(1 + (count - n + 0.5) / (n + 0.5));
          score +=
            (idf * frequency * 2.2) /
            (frequency + 1.2 * (0.25 + (0.75 * length) / average));
        }
        return { ...part, score, matched: [...frequencies.keys()] };
      })
      .sort((a, b) => b.score - a.score);
    return scored;
  }
  function result(limit = 10, ranked = lexical()) {
    return { hits: diverse(ranked, limit), count, empty: !query.size };
  }
  return { add, result, lexical };
}
export function diverse(scored, limit = 10) {
  // Surface the best passage per paper first, then the remaining matches.
  const seen = new Set(),
    first = [],
    rest = [];
  for (const item of scored) {
    (seen.has(item.paperId) ? rest : first).push(item);
    seen.add(item.paperId);
  }
  const hits = first
    .concat(rest)
    .slice(0, limit)
    .map((hit, i) => ({ ...hit, id: "S" + (i + 1) }));
  return hits;
}
export function retrieve(question, papers, documents = new Map(), limit = 10) {
  const search = createSearch(question);
  for (const p of papers) search.add(p, documents.get(p.id));
  return search.result(limit);
}
