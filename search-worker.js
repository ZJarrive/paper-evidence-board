import { readDocument, indexedIds } from "./index-store.js";
import { createSearch } from "./retrieval.js";

self.onmessage = async ({ data: { question, papers, demo } }) => {
  try {
    const search = createSearch(question);
    let unavailable = false;
    const ids = new Set(
      demo
        ? []
        : await indexedIds().catch(() => {
            unavailable = true;
            return [];
          }),
    );
    // Scan a single PDF at a time. Preserve excerpt search even if an index is unreadable.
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
    self.postMessage({ ...search.result(), unavailable });
  } catch {
    self.postMessage({ error: true });
  }
};
