import test from "node:test";
import assert from "node:assert/strict";
import { examples, exampleQuestion } from "../examples.js";
import { localAnalysis } from "../report-data.js";
import { assess, factors, feasibilityMarkdown } from "../feasibility.js";

function sample() {
  const question = exampleQuestion();
  const sources = examples().map((paper, i) => ({
    id: "S" + (i + 1),
    paper,
    text: paper.quote,
    locator: paper.location,
  }));
  const { extract, audit, design } = localAnalysis(question, sources);
  return {
    question,
    gap: audit.gaps[0],
    idea: design.ideas[0],
    sources: sources.map((s) => ({
      ...s,
      quote: extract.findings.find((f) => f.id === s.id).quote,
    })),
  };
}

function documented() {
  return {
    data: { state: "ready", note: "获准使用匿名测验记录" },
    method: { state: "ready", note: "预先定义主要指标和对照" },
    resources: { state: "ready", note: "场地预约两次" },
    prior: { state: "ready", note: "已查阅同类任务的随访设计" },
  };
}

test("new ideas start unresolved and every prompt relates to the chosen evidence or design", () => {
  const input = sample();
  const result = assess(input);
  assert.equal(result.state, "unknown");
  assert.deepEqual(
    result.rows.map((r) => r.key),
    factors,
  );
  assert.ok(
    result.rows.every((r) => r.state === "unknown" && r.action && !r.note),
  );
  const [data, method, resources, prior] = result.rows;
  for (const id of input.gap.ids) assert.ok(data.prompt.includes(id));
  assert.ok(method.prompt.includes(input.idea.hypothesis));
  assert.ok(resources.prompt.includes(input.idea.test));
  assert.ok(prior.prompt.includes(input.gap.issue));
});

test("a blocked factor takes priority over missing evidence and supplies a specific next step", () => {
  const input = sample();
  const checks = { resources: { state: "blocked", note: "缺少场地" } };
  const result = assess(input, checks);
  assert.equal(result.state, "blocked");
  assert.ok(result.summary.includes(result.rows[2].action));
  assert.match(result.summary, /缩小试验范围/);
  assert.equal(
    assess(input, { ...checks, data: { state: "blocked" } }).state,
    "blocked",
  );
  assert.match(feasibilityMarkdown(input, checks), /缺少场地/);
});

test("claiming readiness without grounds never promotes an idea to a pilot", () => {
  const input = sample();
  for (const note of [
    "  \n ",
    undefined,
    "待核对",
    "未检索",
    "尚未核对",
    "未获授权",
    "not checked",
    "pending",
    "ok",
    "https://private.example/basis",
    "✔",
    {},
  ]) {
    const checks = documented();
    checks.method.note = note;
    const result = assess(input, checks);
    assert.equal(result.state, "unknown");
    assert.equal(result.rows[1].needsNote, true);
    assert.equal(result.rows[1].state, "unknown");
  }
  assert.equal(
    assess(input, {
      ...documented(),
      prior: { state: "confirmed", note: "reviewed" },
    }).state,
    "unknown",
  );
});

test("a list of DOIs identifies related papers but does not document a comparison", () => {
  const input = sample();
  const checks = documented();
  for (const note of [
    "10.1234/test",
    "10.1234/test\n10.5555/sample",
    "DOI: 10.1234/read，doi：10.5678/result",
    "10.1234/read\n未确认",
    "10.1234/test\nhttps://doi.org/10.5555/sample",
  ]) {
    checks.prior.note = note;
    const result = assess(input, checks);
    assert.equal(result.state, "unknown");
    assert.ok(result.rows[3].needsNote);
    assert.match(result.rows[3].action, /具体差异/);
  }
  checks.prior.note =
    "10.1234/test\n该论文只测第 7 天，本方案增加第 30 天的随访。";
  assert.equal(assess(input, checks).state, "ready");
});

test("documented conditions allow only a pilot and changing a single condition reverses it", () => {
  const input = sample();
  const checks = documented();
  const before = structuredClone({ input, checks });
  const result = assess(input, checks);
  assert.equal(result.state, "ready");
  assert.match(result.label, /小规模/);
  assert.match(result.limitation, /创新性/);
  assert.ok(result.rows.every((r) => r.state === "ready" && !r.needsNote));
  assert.deepEqual({ input, checks }, before);
  delete checks.prior;
  assert.equal(assess(input, checks).state, "unknown");
});

test("missing, duplicate or mismatched evidence and pending locations keep data unresolved", () => {
  const input = sample();
  const checks = documented();
  const [one, ...rest] = input.sources;
  for (const sources of [
    rest,
    [one, one, ...rest],
    [{ ...one, quote: "Unverified result" }, ...rest],
    [{ ...one, locator: "位置待补充" }, ...rest],
    [{ ...one, locator: "Location pending" }, ...rest],
  ]) {
    const actual = assess({ ...input, sources }, checks);
    assert.equal(actual.state, "unknown");
    assert.equal(actual.rows[0].state, "unknown");
  }
  assert.doesNotMatch(
    feasibilityMarkdown(
      { ...input, sources: [{ ...one, quote: "Unverified result" }, ...rest] },
      checks,
    ),
    /Unverified/,
  );
});

test("export includes the selected gap, design and reader actions without exposing unrelated material or URLs", () => {
  const input = sample();
  input.gap.ids = ["S2"];
  input.sources[0].quote = input.sources[0].text = "PRIVATE_UNUSED";
  input.sources[1].paper.notes = "PRIVATE_NOTE";
  input.sources[1].paper.link = "https://PRIVATE_LINK/";
  input.sources[1].locator += " https://example.test/file?token=PRIVATE_TOKEN";
  input.question =
    "Title\n# heading <script>alert()</script> ![img](https://PRIVATE_URL/) ";
  const checks = documented();
  checks.prior.note += " [site](https://example.com/PRIVATE_CHECK)";
  checks.extra = { state: "ready", note: "PRIVATE_EXTRA" };
  const md = feasibilityMarkdown(input, checks, true);
  assert.match(md, /虚构教学样例/);
  for (const field of [
    input.idea.change,
    input.idea.test,
    input.idea.criterion,
    input.gap.issue,
    input.gap.check,
    input.sources[1].quote,
    input.sources[1].paper.title,
    "p. 6",
    "G1",
    "S2",
    checks.data.note,
    assess(input, checks).rows[0].action,
  ]) {
    assert.ok(md.includes(field), field);
  }
  assert.doesNotMatch(md, /PRIVATE_|<script|!\[img\]|\n# heading|https?:\/\//);
  assert.doesNotMatch(feasibilityMarkdown(input, checks), /虚构教学样例/);
});
