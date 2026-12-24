import { readDocument, indexedIds } from "./index-store.js";
import { createSearch, diverse } from "./retrieval.js";
import { maxWindows, vectorHits } from "./ranking.js";
let encode;
self.onmessage = async ({
  data: { question, papers, demo, mode = "keyword" },
}) => {
  try {
    const parts = [];
    const search = createSearch(
      question,
      mode === "keyword"
        ? null
        : (p) => {
            if (parts.length <= maxWindows) parts.push(p);
          },
    );
    let unavailable = false;
    const ids = new Set(
      demo
        ? []
        : await indexedIds().catch(() => {
            unavailable = true;
            return [];
          }),
    );
    for (const paper of papers) {
      let doc;
      if (ids.has(paper.indexKey)) {
        try {
          const stored = await readDocument(paper.indexKey);
          if (stored?.cardDoi === paper.doi) doc = stored;
        } catch {
          unavailable = true;
        }
      }
      search.add(paper, doc);
    }
    const lexical = search.lexical();
    const result = search.result(10, lexical);
    const large = parts.length > maxWindows;
    if (large && (mode !== "hybrid" || !lexical.length)) {
      result.fallback = "size";
    } else if (parts.length) {
      try {
        if (!encode) {
          self.postMessage({ loading: true });
          encode = await (await import("./embedding.js")).encoder();
        }
        const candidates = large ? diverse(lexical, maxWindows) : parts;
        result.hits = await vectorHits(
          mode,
          question,
          candidates,
          mode === "hybrid" ? (large ? candidates : lexical) : [],
          encode,
          (current, total) => self.postMessage({ current, total }),
        );
        if (large) result.reranked = candidates.length;
        result.empty = false;
      } catch {
        encode = null;
        result.fallback = "model";
      }
    }
    self.postMessage({ ...result, unavailable });
  } catch {
    self.postMessage({ error: true });
  }
};
