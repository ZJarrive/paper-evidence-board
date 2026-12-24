import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { analysisPrompt, checkStage, stages } from "../analysis-protocol.js";
import { localAnalysis, requestFor, runAnalysis } from "../report-data.js";
import { sections, reportFile } from "../report-export.js";
import { examples, exampleQuestion } from "../examples.js";
import { appServer } from "../server.js";

const sources = examples().map((p, i) => ({
  paper: { ...p, notes: "DO_NOT_INCLUDE", method: "PRIVATE_METHOD" },
  text: p.quote,
  id: "S" + (i + 1),
  locator: p.location,
}));
const question = exampleQuestion();
const result = localAnalysis(question, sources);
const first = requestFor(question, sources, {});
const { extract, audit, design } = result;
const second = requestFor(question, sources, { extract });
const third = requestFor(question, sources, { extract, audit });

test("an interpretation mentioning significance gets a separate reader check in the view and both exports", () => {
  const done = structuredClone(result);
  done.extract.findings[0].summary = "存在显著差异。";
  const args = {
    question,
    demo: true,
    sources,
    done,
    method: "manual",
    checks: [],
  };
  const original = JSON.stringify(done);
  assert.equal(
    sections(done, sources)[0].rows[0].lines.at(-1)[0],
    "统计核对提示",
  );
  for (const format of ["md", "html"]) {
    const file = reportFile(args, format);
    assert.match(file, /模型解读/);
    assert.match(file, /仅凭组均值无法判断显著性/);
  }
  assert.equal(JSON.stringify(done), original);
});

test("participant counts, dates and model numbers are not test scale denominators", () => {
  const plain = [
    "8 out of 10 participants tried CNN-19 in 2020.",
    "12 out of 20 participants used that method in 2021.",
  ];
  const sample = plain.map((text, i) => ({ ...sources[i], text }));
  const out = localAnalysis(question, sample);
  assert.equal(out.audit.gaps.length, 1);
  assert.match(out.audit.gaps[0].issue, /适用范围/);
  const scored = localAnalysis(
    question,
    sample.map((s, i) => ({
      ...s,
      text: "Mean scores were 4 out of " + (i + 5) + " points.",
    })),
  );
  assert.match(scored.audit.gaps[0].issue, /满分/);
});

test("bracketed citations cannot add an unrelated source to a valid result", () => {
  const speculative = structuredClone(extract);
  speculative.findings[0].summary = "Unverified claim [S99]";
  assert.throws(() => checkStage(first, speculative), /reference/);
  const misattributed = structuredClone(audit);
  Object.assign(misattributed.gaps[0], { ids: ["S1"], why: "[S1, S2]" });
  assert.throws(() => checkStage(second, misattributed), /reference/);
  const extension = structuredClone(design);
  extension.ideas[0].criterion = "Conflicting result 【S6】";
  assert.throws(() => checkStage(third, extension), /reference/);
});

test("report bibliography keeps DOI identifiers and omits private links and query strings", () => {
  const copy = structuredClone(sources);
  copy[0].paper.link = "https://doi.org/10.1234/abc?token=private";
  copy[1].paper.link = "https://private.example/share/invite";
  const data = {
    question,
    demo: false,
    sources: copy,
    done: result,
    method: "local",
    checks: [],
  };
  for (const format of ["md", "html"]) {
    const file = reportFile(data, format);
    assert.match(file, /10\.1234\/abc/);
    assert.doesNotMatch(file, /private|token|invite/i);
  }
});

test("local review pairs each gap with a testable proposal grounded in the selected sources", () => {
  assert.equal(extract.findings.length, 3);
  assert.deepEqual(
    extract.findings.map((f) => f.quote),
    sources.map((s) => s.text),
  );
  const issues = audit.gaps.map((g) => g.issue);
  assert.match(issues[0], /第 7 天.*第 30 天.*待回查/);
  assert.match(issues[1], /满分/);
  assert.match(issues[2], /不确定性/);
  const blocks = sections(result, sources);
  assert.deepEqual(
    blocks[2].rows.map((r) => r.refs),
    audit.gaps.map((g) => g.ids),
  );
  assert.deepEqual(
    design.ideas.map((a) => a.gap),
    [1, 2, 3],
  );
  const limited = localAnalysis(question, [
    { ...sources[0], text: "The interval was 8 to 12 (95% CI)." },
  ]);
  assert.equal(limited.audit.gaps.length, 1);
  assert.match(limited.audit.gaps[0].issue, /适用范围/);
  assert.doesNotMatch(JSON.stringify(result), /DO_NOT_INCLUDE|PRIVATE_METHOD/);
});

test("analysis projects only question, IDs, passages and checked prior fields", () => {
  const projected = analysisPrompt({
    ...third,
    private: "DO_NOT_INCLUDE",
    sources,
    extract: { ...extract, comment: "DO_NOT_INCLUDE" },
  });
  assert.doesNotMatch(
    projected,
    /DO_NOT_INCLUDE|PRIVATE_METHOD|教学组|p\. 4|一周后的词汇/,
  );
  const promptData = JSON.parse(projected.split("\n").at(-1));
  assert.deepEqual(promptData, {
    question,
    sources: first.sources,
    extract,
    audit,
  });
  assert.deepEqual(Object.keys(first.sources[0]), ["id", "text"]);
  for (const change of [
    { stage: "unknown" },
    { language: "de" },
    { question: " " },
    { sources: [] },
    { sources: [sources[0], sources[0]] },
    { sources: [{ id: "S1", text: "x".repeat(761) }] },
  ]) {
    assert.throws(() => analysisPrompt({ ...first, ...change }), /invalid/);
  }
});

test("an evidence reader must cover each ID once and match a continuous original quote", () => {
  const [one, two, three] = extract.findings;
  for (const findings of [
    [one, two],
    [one, one, three],
    [one, two, { ...three, id: "S4" }],
  ])
    assert.throws(() => checkStage(first, { findings }), /coverage/);
  for (const quote of [
    two.quote,
    one.quote.slice(0, 4),
    one.quote.slice(0, 8) + one.quote.slice(-8),
  ])
    assert.throws(
      () => checkStage(first, { findings: [{ ...one, quote }, two, three] }),
      /unmatched/,
    );
  assert.deepEqual(
    checkStage(
      first,
      "\x60\x60\x60json\n" + JSON.stringify(extract) + "\n\x60\x60\x60",
    ),
    extract,
  );
  assert.throws(() => checkStage(first, "rejected"), /invalid/);
  assert.throws(() => checkStage(second, { supported: false }), /insufficient/);
  assert.throws(
    () =>
      analysisPrompt({
        ...second,
        sources: [
          { ...sources[0], text: "different evidence" },
          ...sources.slice(1),
        ],
      }),
    /unmatched/,
  );
});

test("reviewer references and one-to-one design links are checked again on every request", () => {
  for (const ids of [["S9"], ["S2", "S2"]]) {
    const invalid = { gaps: [{ ...audit.gaps[0], ids }] };
    assert.throws(() => checkStage(second, invalid), /reference/);
    assert.throws(
      () => analysisPrompt({ ...third, audit: invalid }),
      /reference/,
    );
  }
  for (const ideas of [
    design.ideas.slice(0, 2),
    design.ideas.toReversed(),
    [design.ideas[0], design.ideas[0], design.ideas[2]],
  ])
    assert.throws(() => checkStage(third, { ideas }), /link/);
  assert.throws(
    () =>
      checkStage(third, {
        ideas: design.ideas.map((a) => ({ ...a, criterion: "" })),
      }),
    /invalid/,
  );
});

test("a failed step stops the chain and explicit resumption sends only remaining steps", async () => {
  const calls = [],
    done = {};
  const signal = new AbortController().signal;
  const publish = (key, value) => {
    done[key] = value;
  };
  const simulate = async (input) => {
    calls.push(input.stage);
    if (calls.length === 2)
      return { gaps: [{ ...audit.gaps[0], ids: ["S9"] }] };
    return result[input.stage];
  };
  await assert.rejects(
    runAnalysis(question, sources, done, signal, simulate, publish),
    /reference/,
  );
  assert.deepEqual(calls, ["extract", "audit"]);
  assert.deepEqual(done, { extract });
  await runAnalysis(question, sources, done, signal, simulate, publish);
  assert.deepEqual(calls, ["extract", "audit", "audit", "design"]);
  assert.deepEqual(done, result);
  const op = new AbortController();
  let count = 0;
  await assert.rejects(
    runAnalysis(
      question,
      sources,
      {},
      op.signal,
      async () => {
        count++;
        op.abort();
        return extract;
      },
      () => assert.fail("published after abort"),
    ),
    { name: "AbortError" },
  );
  assert.equal(count, 1);
});

test("exports are bounded to the selected quotations, escape markup and record human checks", () => {
  const args = {
    question: "<script>bad()</script>\n![x](danger)",
    demo: true,
    sources,
    done: result,
    method: "local",
    checks: [
      { checked: true, label: "verified" },
      { checked: false, label: "next" },
    ],
  };
  for (const format of ["md", "html"]) {
    const file = reportFile(args, format);
    assert.match(file, /虚构教学样例.*待人工核对/);
    assert.match(file, /☑ verified/);
    assert.match(file, /☐ next/);
    assert.match(file, /反驳条件/);
    assert.doesNotMatch(file, /<script|DO_NOT_INCLUDE|PRIVATE_METHOD/);
    if (format === "md") assert.doesNotMatch(file, /!\[x\]/);
    for (const source of sources) assert.ok(file.includes(source.text));
  }
  const html = reportFile(args, "html");
  assert.match(html, /default-src 'none'/);
  assert.match(html, /href="#S3"/);
  assert.match(html, /id="S3"/);
  assert.throws(
    () => reportFile({ ...args, done: { extract, audit } }, "html"),
    /incomplete/,
  );
});

test("loopback endpoint rejects invalid history before transport and rejects invented quotations on receipt", async (t) => {
  const calls = [];
  const server = appServer(
    { DEEPSEEK_API_KEY: "test-only" },
    async (url, opts) => {
      calls.push(JSON.parse(opts.body));
      const reply = result[stages[calls.length - 1]] || {
        findings: extract.findings.map((f) => ({
          ...f,
          quote: "invented content",
        })),
      };
      return Response.json({
        choices: [{ message: { content: JSON.stringify(reply) } }],
      });
    },
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const send = (data, site = origin) =>
    fetch(origin + "/api/analyze", {
      method: "POST",
      headers: { origin: site, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  assert.equal((await send(first, "http://invalid.test")).status, 403);
  assert.equal(
    (await send({ ...third, extract: { findings: [] } })).status,
    400,
  );
  assert.equal(calls.length, 0);
  for (const data of [first, second, third]) {
    const r = await send({ ...data, sources });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { result: result[data.stage] });
    assert.equal(calls.at(-1).messages[0].content, analysisPrompt(data));
  }
  const invalid = await send(first);
  assert.equal(invalid.status, 422);
  assert.deepEqual(await invalid.json(), { error: "unmatched" });
  assert.equal(calls.length, 4);
});
