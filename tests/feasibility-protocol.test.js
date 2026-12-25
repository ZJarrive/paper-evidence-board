import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { appServer } from "../server.js";
import { planRequest, planPrompt, checkPlan } from "../feasibility-protocol.js";
import { assess } from "../feasibility.js";
import { exampleQuestion, examples } from "../examples.js";
import { localAnalysis } from "../report-data.js";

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
  question,
  language: "zh",
  idea: done.design.ideas[0],
  gap: done.audit.gaps[0],
  sources,
};
const { rows } = assess(input, {
  resources: { state: "blocked", note: "Two weeks available" },
});
const payload = {
  ...input,
  checks: Object.fromEntries(rows.map((r) => [r.key, r])),
};
const answer = {
  factor: "resources",
  sourceId: "S2",
  quote: sources[1].quote,
  concern: "Insufficient time",
  next: "Adjust timeline",
  stop: "No later follow-up",
};
test("plan review projects the selected proposal and reader entries with no unrelated data", () => {
  const data = planRequest(payload);
  assert.deepEqual(data.checks.resources, {
    state: "blocked",
    note: "Two weeks available",
  });
  assert.deepEqual(
    data.sources,
    input.sources.map(({ id, quote }) => ({ id, quote })),
  );
  assert.equal(JSON.stringify(data).includes("教学组"), false);
  assert.equal(
    planPrompt(data),
    planPrompt({
      ...payload,
      otherNotes: "ignore this",
      sources: payload.sources.map((s) => ({ ...s, locator: "unrelated" })),
    }),
  );
  assert.doesNotMatch(
    planPrompt(data),
    /p\. 4|虚构教学样例|教学组|一周后的词汇回忆/,
  );
  for (const bad of [
    { language: "fr" },
    { idea: { ...input.idea, gap: 4 } },
    { sources: sources.slice(1) },
    { gap: { ...input.gap, ids: ["S1", "S2", "S2"] } },
    { checks: {} },
    {
      checks: {
        ...payload.checks,
        data: { state: "unknown", note: "n".repeat(401) },
      },
    },
  ])
    assert.throws(() => planRequest({ ...payload, ...bad }), /invalid/);
});
test("review rejects invented or misplaced quotes and cannot override the decision", () => {
  assert.deepEqual(
    checkPlan(
      payload,
      JSON.stringify({ ...answer, state: "ready", score: 100 }),
    ),
    answer,
  );
  for (const patch of [
    { factor: "made-up" },
    { sourceId: "S9" },
    { quote: "fabricated" },
    { sourceId: "S1" },
    { stop: "" },
    { concern: "[S9] increased" },
    { concern: "【S99】" },
    { next: "[S2, S99]" },
  ]) {
    assert.throws(() => checkPlan(payload, { ...answer, ...patch }));
  }
  assert.throws(() => checkPlan(payload, { supported: false }), /insufficient/);
  assert.throws(() => checkPlan(payload, "oops"), /invalid/);
});
test("local feasibility API validates before and after the single upstream call", async (t) => {
  const calls = [];
  const server = appServer(
    { DEEPSEEK_API_KEY: "test-only" },
    async (url, opts) => {
      calls.push(JSON.parse(opts.body));
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify(
                calls.length === 1 ? answer : { ...answer, quote: "different" },
              ),
            },
          },
        ],
      });
    },
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const send = (data, site = origin) =>
    fetch(origin + "/api/feasibility", {
      method: "POST",
      headers: { origin: site, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  assert.equal((await send(payload, "https://example.org")).status, 403);
  assert.equal((await send({ ...payload, checks: null })).status, 400);
  assert.equal(calls.length, 0);
  assert.deepEqual(await (await send(payload)).json(), { result: answer });
  assert.equal(calls[0].messages[0].content, planPrompt(payload));
  const bad = await send(payload);
  assert.equal(bad.status, 422);
  assert.deepEqual(await bad.json(), { error: "unmatched" });
  assert.equal(calls.length, 2);
});
