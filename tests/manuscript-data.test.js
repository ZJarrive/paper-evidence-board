import test from "node:test";
import assert from "node:assert/strict";
import { examples, exampleQuestion } from "../examples.js";
import { localAnalysis } from "../report-data.js";
import { createDraft, schedule, manuscript } from "../manuscript-data.js";

function proposal(index = 0) {
  const question = exampleQuestion();
  const sources = examples().map((paper, i) => ({
    id: "S" + (i + 1),
    text: paper.quote,
    paper,
    locator: paper.location,
  }));
  const { extract, audit, design } = localAnalysis(question, sources);
  return {
    question,
    idea: design.ideas[index],
    gap: audit.gaps[index],
    sources: sources.map((s, i) => ({
      ...s,
      quote: extract.findings[i].quote,
    })),
  };
}
const allItems = (doc) => doc.sections.flatMap((section) => section.items);

test("draft starts from the chosen question and proposal and does not invent samples or results", () => {
  const input = proposal();
  const before = structuredClone(input);
  const draft = createDraft(input);
  assert.equal(draft.weeks, 8);
  assert.deepEqual(
    Object.keys(draft).sort(),
    [
      "title",
      "weeks",
      "sample",
      "comparison",
      "outcome",
      "analysis",
      "intro",
      "methods",
    ].sort(),
  );
  for (const key of Object.keys(draft).filter((k) => k !== "weeks")) {
    assert.ok(typeof draft[key] === "string" && draft[key].length);
  }
  assert.match(draft.sample, /授权/);
  assert.match(draft.sample, /待补充/);
  assert.ok(draft.intro.includes(input.question));
  assert.ok(draft.methods.includes(input.idea.test));
  assert.doesNotMatch(JSON.stringify(draft), /40 人|结果表明|显著提高/);
  const next = createDraft(proposal(1));
  assert.notEqual(next.title, draft.title);
  assert.notEqual(next.methods, draft.methods);
  assert.deepEqual(input, before);
});

test("each supported duration is covered exactly once across four nonempty phases", () => {
  for (let weeks = 4; weeks <= 52; weeks++) {
    const rows = schedule(weeks);
    assert.equal(rows.length, 4);
    let current = 1;
    for (const { period, title, task } of rows) {
      assert.ok(title && task);
      const [start, end = start] = period.match(/\d+/g).map(Number);
      assert.equal(start, current);
      assert.ok(end >= start);
      current = end + 1;
    }
    assert.equal(current, weeks + 1);
  }
  const input = proposal();
  for (const weeks of [3, 53, 4.5, "8", NaN, Infinity, null]) {
    assert.throws(() => schedule(weeks), /weeks/);
    assert.throws(
      () => manuscript(input, {}, { ...createDraft(input), weeks }),
      /weeks/,
    );
  }
});

test("manuscript includes the planned experiment, progress, open issues and writing prompts without private checks", () => {
  const input = proposal();
  const draft = createDraft(input);
  draft.intro = "待修改的引言";
  draft.comparison = "预先定义对照任务";
  draft.weeks = 13;
  const checks = { resources: { state: "blocked", note: "PRIVATE_BUDGET" } };
  const before = structuredClone({ input, checks, draft });
  const doc = manuscript(input, checks, draft, true);
  const text = JSON.stringify(doc);
  assert.equal(doc.title, draft.title);
  assert.match(doc.status, /阻碍/);
  assert.match(text, /虚构/);
  assert.doesNotMatch(text, /PRIVATE_BUDGET/);
  assert.doesNotMatch(
    JSON.stringify(manuscript(input, checks, draft, false)),
    /虚构/,
  );
  for (const value of [
    input.question,
    input.gap.issue,
    input.idea.hypothesis,
    input.idea.criterion,
    draft.sample,
    draft.comparison,
    draft.outcome,
    draft.analysis,
    draft.intro,
    draft.methods,
    ...schedule(13).map((r) => r.period),
  ]) {
    assert.ok(text.includes(value), value);
  }
  const items = allItems(doc);
  for (const { label, text, refs } of items) {
    assert.ok(label && text && Array.isArray(refs));
    for (const id of refs) assert.ok(doc.sources.some((s) => s.id === id));
  }
  assert.deepEqual(items.find((item) => item.text === draft.intro).refs, []);
  for (const part of ["结果", "讨论"]) {
    assert.match(items.find((item) => item.label.includes(part)).text, /待填/);
  }
  assert.deepEqual({ input, checks, draft }, before);
});

test("only sources for the selected gap can appear in the export and sharing links are redacted", () => {
  const input = proposal();
  input.gap.ids = ["S2"];
  input.gap.issue = "测量条件待核查";
  input.sources[0].paper.title = "PRIVATE_PAPER";
  input.sources[0].text = input.sources[0].quote = "PRIVATE_TEXT";
  const source = input.sources[1];
  source.paper.notes = "PRIVATE_ANNOTATION";
  source.paper.link = "https://doi.org/10.1234/study?token=PRIVATE_URL";
  source.locator += " https://private.example/download?token=PRIVATE_SIGNATURE";
  const draft = createDraft(input);
  draft.methods += " https://private.example/pdf?key=PRIVATE_KEY";
  const doc = manuscript(input, {}, draft);
  assert.deepEqual(
    doc.sources.map((s) => s.id),
    ["S2"],
  );
  assert.equal(doc.sources[0].quote, source.quote);
  for (const detail of [
    source.paper.title,
    source.paper.year,
    "p. 6",
    "10.1234/study",
  ]) {
    assert.ok(doc.sources[0].citation.includes(detail));
  }
  assert.doesNotMatch(JSON.stringify(doc), /PRIVATE_|https?:\/\//);
  assert.ok(allItems(doc).some((item) => item.refs.includes("S2")));
});

test("unknown bracketed citations are rejected in editable fields, including mixed lists", () => {
  const input = proposal();
  input.gap.ids = ["S1"];
  input.gap.issue = "需要回查";
  const draft = createDraft(input);
  for (const key of [
    "title",
    "methods",
    "intro",
    "outcome",
    "comparison",
    "analysis",
    "sample",
  ]) {
    for (const bad of [
      "[S99]",
      "[S2]",
      "【S1、S9】",
      "[s1, s02]",
      "[S1; S8]",
    ]) {
      assert.throws(
        () => manuscript(input, {}, { ...draft, [key]: "unsupported " + bad }),
        /reference/,
      );
    }
  }
  const doc = manuscript(
    input,
    {},
    { ...draft, intro: "用户写作 [S1]", analysis: "  " },
  );
  assert.match(JSON.stringify(doc), /用户写作 \[S1\]/);
  assert.throws(
    () => manuscript(input, {}, { ...draft, methods: {} }),
    /invalid/,
  );
});

test("ambiguous, missing or fabricated quotations never become manuscript sources", () => {
  const input = proposal();
  const draft = createDraft(input);
  const [one, ...others] = input.sources;
  for (const sources of [
    others,
    [one, one, ...others],
    [{ ...one, text: undefined }, ...others],
    [{ ...one, quote: "totally fabricated" }, ...others],
    [{ ...one, quote: one.quote.slice(0, 4) }, ...others],
  ]) {
    assert.throws(
      () => manuscript({ ...input, sources }, {}, draft),
      /unmatched/,
    );
  }
  const gap = { ...input.gap, ids: ["S1", "S1"] };
  assert.throws(() => manuscript({ ...input, gap }, {}, draft), /reference/);
});

test("a missing location keeps the draft available but prevents a citation or a ready status", () => {
  const input = proposal();
  const checks = Object.fromEntries(
    ["data", "method", "resources", "prior"].map((key) => [
      key,
      { state: "ready", note: "具体记录已保存" },
    ]),
  );
  for (const locator of [
    "",
    "位置待补充",
    "Location pending",
    "https://private.test/hidden",
  ]) {
    input.sources[0].locator = locator;
    const draft = createDraft(input);
    const doc = manuscript(input, checks, draft);
    assert.match(doc.status, /待核对/);
    assert.match(doc.notice, /位置|定位/);
    assert.ok(!doc.sources.some((s) => s.id === "S1"));
    assert.ok(!allItems(doc).some((item) => item.refs.includes("S1")));
    assert.throws(
      () => manuscript(input, checks, { ...draft, methods: "方法 [S1]" }),
      /reference/,
    );
  }
});
