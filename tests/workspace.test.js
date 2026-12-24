import { test } from "node:test";
import assert from "node:assert/strict";
import { examples, exampleQuestion } from "../examples.js";
import { checkReview, synthesisPrompt } from "../evidence.js";
import { choicesFor, localReview, reviewMarkdown } from "../review-data.js";
import { topicIndex, topicRows } from "../topics.js";
import { fuse, vectorHits } from "../ranking.js";

const part = (id, text) => ({
  paperId: id,
  sourceIndex: 0,
  location: "p. 2",
  text,
  matched: [],
});
test("rank fusion merges the same window and keeps coincident wording on different cards separate", () => {
  const a = part("one", "Equal wording"),
    b = part("two", "Equal wording");
  const c = part("three", "Something different");
  const ranked = fuse(
    [{ ...a, matched: ["wording"] }, b],
    [c, { ...a, cosine: 0.68 }],
  );
  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].paperId, "one");
  assert.equal(ranked[0].keywordRank, 1);
  assert.equal(ranked[0].vectorRank, 2);
  assert.equal(ranked[0].cosine, 0.68);
  assert.deepEqual(ranked[0].matched, ["wording"]);
  assert.equal(ranked[0].score, 1 / 61 + 1 / 62);
});
test("vector-only retrieval can surface later windows and excludes low similarity", async () => {
  const enc = async (s) =>
    ({
      query: [[1, 0]],
      near: [
        [0, 1],
        [1, 0],
      ],
      far: [[0, 1]],
    })[s];
  const hits = await vectorHits(
    "semantic",
    "query",
    [part("b", "far"), part("a", "near")],
    [],
    enc,
    () => {},
  );
  assert.deepEqual(
    hits.map((h) => h.paperId),
    ["a"],
  );
  assert.equal(hits[0].cosine, 1);
});
const sources = examples().map((paper, i) => ({
  id: "S" + (i + 1),
  paper,
  text: paper.quote,
  locator: paper.location,
}));
test("local review excludes notes, preserves quotes and never invents an unreported delay", () => {
  const draft = localReview(exampleQuestion(), sources);
  assert.match(draft.coverage, /S1 第 7 天.*S2 第 30 天.*S3 需回查/);
  const md = reviewMarkdown(exampleQuestion(), sources, draft, "local", true);
  for (const s of sources) {
    assert.ok(md.includes(s.text) && md.includes(s.locator));
    assert.ok(!md.includes(s.paper.method));
  }
  assert.match(md, /待人工核对/);
  assert.match(md, /虚构样例/);
});
test("a review request excludes private fields and requires two sources", () => {
  const request = {
    language: "zh",
    question: "What changed?",
    purpose: "review",
    sources,
  };
  const prompt = synthesisPrompt(request);
  const raw = JSON.parse(prompt.split("\n").at(-1));
  assert.deepEqual(
    raw.sources,
    sources.map(({ id, text }) => ({ id, text })),
  );
  assert.match(prompt, /literature review/);
  assert.throws(
    () => synthesisPrompt({ ...request, sources: [sources[0]] }),
    /invalid/,
  );
});
test("every selected source must be cited, with a comparison and exact source matches", () => {
  const claim = (...refs) => ({
    text: "Discussion",
    citations: refs.map((i) => ({ id: sources[i].id, quote: sources[i].text })),
  });
  const result = (...claims) =>
    JSON.stringify({ supported: true, claims, limitation: "Unknown timing." });
  assert.equal(
    checkReview(result(claim(0, 1), claim(2)), sources).claims.length,
    2,
  );
  assert.throws(
    () => checkReview(result(claim(0, 1), claim(0)), sources),
    /coverage/,
  );
  assert.throws(
    () => checkReview(result(claim(0), claim(1), claim(2)), sources),
    /comparison/,
  );
  const changed = claim(0, 1);
  changed.citations[1].quote = sources[2].text;
  assert.throws(
    () => checkReview(result(changed, claim(2)), sources),
    /unmatched/,
  );
});
test("review choices never include annotations or duplicate the carried passage", () => {
  const paper = {
    ...examples()[0],
    notes: "private",
    excerpts: [{ quote: "another exact passage", location: "p. 4" }],
  };
  const options = choicesFor(paper, {
    text: paper.quote,
    locator: paper.location,
  });
  assert.equal(options.length, 2);
  assert.ok(!JSON.stringify(options).includes("private"));
});
test("topic edges represent tag co-occurrence, independent of citations", () => {
  const cards = examples();
  cards[0].tags += ",记忆";
  assert.equal(topicIndex(cards).get("记忆").length, 3);
  const { matches, shared } = topicRows(cards, "词汇");
  assert.equal(matches.length, 2);
  assert.equal(shared.get("记忆").length, 2);
  assert.equal(shared.has("迁移"), false);
  assert.equal(shared.has("词汇"), false);
});
