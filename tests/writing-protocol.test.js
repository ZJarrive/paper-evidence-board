import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { appServer } from "../server.js";
import { exampleQuestion, examples } from "../examples.js";
import { localAnalysis } from "../report-data.js";
import {
  writingPrompt,
  checkWriting,
  writingRequest,
  numbersToReview,
} from "../writing-protocol.js";
const question = exampleQuestion();
const sources = examples().map((paper, i) => ({
  paper,
  id: "S" + (i + 1),
  text: paper.quote,
  quote: paper.quote,
  locator: paper.location,
}));
const done = localAnalysis(question, sources);
const input = {
  language: "zh",
  question,
  idea: done.design.ideas[0],
  gap: done.audit.gaps[0],
  sources,
};
const reply = {
  sourceId: "S1",
  quote: sources[0].quote,
  comparison: "Match groups",
  outcome: "Use a common score",
  analysis: "Check effect estimates",
  intro: "The interval calls for study.",
  methods: "We plan to compare groups.",
};
test("review hints match whole numbers and decimals without treating them as verified claims", () => {
  const refs = [
    { id: "S1", quote: "7 days, 10 items" },
    { id: "S2", quote: "30 days, 3.4 points" },
  ];
  assert.deepEqual(
    numbersToReview(
      "7 days, ３０ days, 30 days, 3.4 points, 3 trials and 1 week",
      refs[0].quote,
      refs,
    ),
    [
      { number: "30", ids: ["S2"] },
      { number: "3.4", ids: ["S2"] },
      { number: "3", ids: [] },
      { number: "1", ids: [] },
    ],
  );
});
test("writing suggestions use only one gap and verified excerpts, never drafts or check notes", () => {
  const raw = {
    ...input,
    checks: { data: { state: "ready", note: "PRIVATE" } },
    draft: { intro: "PRIVATE" },
    idea: { ...input.idea, extra: "PRIVATE" },
    sources: sources.map((s) => ({
      ...s,
      notes: "PRIVATE",
      text: s.text + " PRIVATE",
    })),
  };
  const data = writingRequest(raw);
  assert.deepEqual(Object.keys(data).sort(), [
    "gap",
    "idea",
    "language",
    "question",
    "sources",
  ]);
  assert.deepEqual(
    data.sources,
    sources.map(({ id, quote }) => ({ id, quote })),
  );
  const prompt = writingPrompt(raw);
  assert.doesNotMatch(prompt, /PRIVATE|教学组|p\. 4|一周后的词汇回忆/);
  assert.equal(prompt, writingPrompt(data));
  for (const invalid of [
    { language: "de" },
    { question: " " },
    { sources: [...sources, sources[0]] },
    { sources: sources.slice(1) },
    { idea: { ...input.idea, gap: 8 } },
    { gap: { ...input.gap, ids: ["S1", "S1", "S1"] } },
  ])
    assert.throws(() => writingRequest({ ...raw, ...invalid }));
});
test("writing advice needs a real source and cannot supply a results section or cite other IDs", () => {
  assert.deepEqual(
    checkWriting(
      input,
      JSON.stringify({ ...reply, results: "discard", extra: "discard" }),
    ),
    reply,
  );
  for (const bad of [
    { sourceId: "S8" },
    { sourceId: "S2" },
    { quote: "invented sentence" },
    { quote: "abc" },
    { intro: "【S1，S9】" },
    { analysis: " " },
    { methods: "a".repeat(481) },
  ])
    assert.throws(() => checkWriting(input, { ...reply, ...bad }));
  assert.throws(
    () => checkWriting(input, { supported: false }),
    /insufficient/,
  );
  assert.throws(() => checkWriting(input, "invalid"));
});
test("writing endpoint checks origin and proposal before transport, then verifies quotes", async (t) => {
  const calls = [];
  const server = appServer({ DEEPSEEK_API_KEY: "fake" }, async (url, opts) => {
    calls.push(JSON.parse(opts.body));
    const result = calls.length === 1 ? reply : { ...reply, quote: "made up" };
    return Response.json({
      choices: [{ message: { content: JSON.stringify(result) } }],
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const send = (data, site = origin) =>
    fetch(origin + "/api/writing", {
      method: "POST",
      headers: { origin: site, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  assert.equal((await send(input, "https://example.org")).status, 403);
  assert.equal((await send({ ...input, sources: [] })).status, 400);
  assert.equal(calls.length, 0);
  const response = await send({
    ...input,
    checks: { private: true },
    draft: "PRIVATE",
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { result: reply });
  assert.equal(calls[0].messages[0].content, writingPrompt(input));
  assert.equal((await send(input)).status, 422);
  assert.equal(calls.length, 2);
});
