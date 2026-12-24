import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { appServer } from "../server.js";
import { examples, exampleQuestion } from "../examples.js";
import { terms, windows, retrieve } from "../retrieval.js";
import {
  comparisonMarkdown,
  normalizeReferences,
  pruneReferences,
  referenceCandidates,
  citationEdges,
} from "../research-data.js";
import {
  validSynthesis,
  synthesisPrompt,
  checkSynthesis,
} from "../evidence.js";

test("queries mix Chinese and English and only match source text", () => {
  const papers = [
    {
      id: "a",
      title: "Graph networks",
      quote: "CNN模型学习了视觉模式。",
      notes: "Graph networks",
      method: "Graph networks",
      excerpts: [{ quote: "Additional visual evidence.", location: "p. 6" }],
    },
  ];
  assert.deepEqual(terms("CNN模型"), ["cnn", "模型"]);
  assert.equal(retrieve("graph networks", papers).hits.length, 0);
  assert.equal(retrieve("visual", papers).hits[0].location, "p. 6");
  assert.equal(retrieve("视觉", papers).hits[0].paperId, "a");
  assert.equal(retrieve("what is", papers).empty, true);
  assert.equal(retrieve("unseen", papers).empty, false);
  assert.equal(retrieve(exampleQuestion(), examples()).hits.length, 3);
});

test("page windows stay contiguous and return the best match per paper before repeats", () => {
  const long =
    "a".repeat(728) +
    " retrieval practice " +
    "学".repeat(800) +
    "😀".repeat(418);
  for (const w of windows(long)) {
    assert.ok(w.length <= 760 && long.includes(w));
    assert.ok(!w.includes("�") && w.isWellFormed());
  }
  const cards = [
    {
      id: "A",
      quote: "retrieval",
      location: "p. 1",
      excerpts: [
        { quote: "retrieval", location: "p. 1" },
        { quote: "retrieval retrieval", location: "p. 2" },
      ],
    },
    { id: "B", quote: "" },
  ];
  const docs = new Map([["B", { name: "notes.pdf", pages: ["", long] }]]);
  const { hits } = retrieve("retrieval practice", cards, docs);
  assert.equal(new Set(hits.slice(0, 2).map((h) => h.paperId)).size, 2);
  assert.equal(hits.filter((h) => h.paperId === "A").length, 2);
  assert.equal(hits.find((h) => h.indexed).location, "notes.pdf · PDF p. 2");
  assert.equal(hits[0].id, "S1");
  assert.equal(retrieve("retrieval", cards, docs, 1).hits.length, 1);
});

test("Markdown preserves evidence, location, limits and table boundaries", () => {
  const [p, q] = examples();
  const md = comparisonMarkdown([
    { ...p, title: "a|b", notes: "<x>\nsecond line" },
    q,
  ]);
  assert.match(md, /a&#124;b/);
  assert.match(md, /&lt;x&gt;<br>second/);
  assert.ok(
    md.includes(p.quote) &&
      md.includes(p.location) &&
      md.includes(q.limitation),
  );
  assert.ok(md.split("\n").every((line) => line.split("|").length === 5));
});

test("DOI suggestions require exact source, matching target, no self-loop or duplicate", () => {
  const a = { id: "a", link: "10.1234/One", references: [] },
    b = { id: "b", link: "https://doi.org/10.1234/Two" };
  const msg = {
    DOI: a.link,
    reference: [
      { DOI: a.link },
      { DOI: "10.1234/two", key: "ref-2" },
      { DOI: "10.1234/two", key: "ref-2" },
      { DOI: "10.1234/missing" },
      {},
    ],
  };
  assert.throws(
    () => referenceCandidates(a, [a, b], { ...msg, DOI: "10.1234/other" }),
    /mismatch/,
  );
  const candidates = referenceCandidates(a, [a, b], msg);
  assert.equal(candidates.length, 1);
  const ref = candidates[0].ref;
  a.references = normalizeReferences([ref, ref, null, { id: "a" }], "a");
  assert.equal(a.references.length, 1);
  assert.deepEqual(referenceCandidates(a, [a, b], msg), []);
  assert.equal(citationEdges([a, b])[0].stale, false);
  assert.equal(
    citationEdges([a, { ...b, link: "10.1234/new" }])[0].stale,
    true,
  );
  const [clean] = pruneReferences([a], 123);
  assert.deepEqual(clean.references, []);
  assert.equal(clean.updated, 123);
});

const sources = [
  { id: "S1", text: "On day 7, scores were 7 points." },
  { id: "S2", text: "At one month they were lower." },
];
const data = { language: "en", question: "What happened?", sources };
const citation = { id: "S1", quote: "On day 7,\n scores" };
const claim = { text: "A result", citations: [citation] };
const json = (claims) =>
  JSON.stringify({ supported: true, claims, limitation: "Short follow-up." });
test("rejects the entire answer for a missing, misattributed, or fabricated quote", () => {
  assert.equal(
    checkSynthesis(json([claim]), sources).claims[0].citations[0].quote,
    "On day 7, scores",
  );
  for (const ref of [
    { ...citation, id: "S2" },
    { ...citation, id: "S3" },
    { id: "S1", quote: "9 points." },
    { id: "S1", quote: "day" },
  ]) {
    assert.throws(
      () =>
        checkSynthesis(
          json([claim, { ...claim, citations: [citation, ref] }]),
          sources,
        ),
      /unmatched/,
    );
  }
  assert.throws(
    () => checkSynthesis(json([claim, { ...claim, citations: [] }]), sources),
    /invalid/,
  );
  assert.throws(
    () => checkSynthesis('{"supported":false}', sources),
    /insufficient/,
  );
});

test("synthesis enforces request size, unique source IDs and a strict field list", () => {
  assert.ok(validSynthesis(data));
  for (const list of [
    [],
    [null],
    [...sources, ...sources],
    Array.from({ length: 6 }, (_, i) => ({
      id: "S" + (i + 1),
      text: "some evidence",
    })),
    [{ id: "S1", text: "z".repeat(761) }],
    [{ id: "S11", text: "new" }],
  ]) {
    assert.equal(validSynthesis({ ...data, sources: list }), false);
  }
  assert.doesNotMatch(
    synthesisPrompt({
      ...data,
      sources: [{ ...sources[0], title: "hidden", notes: "hidden" }],
    }),
    /hidden/,
  );
});

test("local API forwards only selected evidence and rejects invalid requests before inference", async (t) => {
  let calls = 0,
    body;
  const server = appServer({ DEEPSEEK_API_KEY: "fake" }, (url, options) => {
    assert.equal(url, "https://api.deepseek.com/chat/completions");
    calls++;
    body = JSON.parse(options.body);
    return Response.json({
      choices: [{ message: { content: json([claim]) } }],
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const post = (payload) =>
    fetch(origin + "/api/synthesize", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  assert.equal((await post({ ...data, sources: [] })).status, 400);
  assert.equal(calls, 0);
  const response = await post({
    ...data,
    notes: "private",
    sources: sources.map((s) => ({ ...s, location: "private" })),
  });
  assert.equal(response.status, 200);
  assert.equal(calls, 1);
  assert.doesNotMatch(JSON.stringify(body), /private/);
  assert.equal(body.messages[0].content, synthesisPrompt(data));
  assert.equal(
    checkSynthesis((await response.json()).reply, sources).claims.length,
    1,
  );
});
