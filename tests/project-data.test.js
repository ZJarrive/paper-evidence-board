import test from "node:test";
import assert from "node:assert/strict";
import { exampleQuestion, examples } from "../examples.js";
import { localAnalysis } from "../report-data.js";
import { createDraft } from "../manuscript-data.js";
import {
  captureEdits,
  changedSources,
  checkpoint,
  importProject,
  maxVersions,
  projectFormat,
  projectSources,
  readProject,
} from "../project-data.js";

const selection = (papers) =>
  papers.map((paper, i) => ({
    id: "S" + (i + 1),
    paper,
    text: paper.quote,
    locator: paper.location,
  }));

function project() {
  const question = exampleQuestion();
  const sources = projectSources(selection(examples()));
  const done = localAnalysis(question, sources);
  const drafts = done.design.ideas.map((idea, i) => ({
    checks:
      i === 0
        ? {
            resources: {
              state: "blocked",
              note: "Only two sessions available",
            },
          }
        : {},
    phases: [i === 0, false, false, false],
    values:
      i === 2
        ? undefined
        : createDraft({ question, idea, gap: done.audit.gaps[i], sources }),
    applied: i === 0 ? { intro: { before: "PRIVATE_ORIGINAL" } } : {},
    advice: { methods: "PRIVATE_ADVICE" },
  }));
  drafts[0].values.weeks = NaN;
  const edits = captureEdits(
    drafts,
    1,
    [true, false, true].map((checked) => ({ checked })),
  );
  return {
    format: projectFormat,
    id: crypto.randomUUID(),
    revision: 1,
    updated: Date.now(),
    demo: true,
    kind: "local",
    language: "zh",
    name: "Trial timeline",
    question,
    sources,
    done,
    edits,
    history: [],
  };
}

const reopen = (record) => readProject(JSON.parse(JSON.stringify(record)));

test("a sample project round trip preserves incomplete and unopened proposals, checks and assisted fields", () => {
  const record = project();
  const restored = reopen(record);
  assert.deepEqual(restored, record);
  const { drafts, reader, current } = restored.edits;
  assert.equal(current, 1);
  assert.deepEqual(reader, [true, false, true]);
  assert.equal(drafts.length, 3);
  assert.equal(drafts[0].values.weeks, null);
  assert.equal(drafts[0].checks.resources.note, "Only two sessions available");
  assert.deepEqual(drafts[0].phases, [true, false, false, false]);
  assert.deepEqual(drafts[0].assisted, ["intro"]);
  assert.equal(drafts[1].values.weeks, 8);
  assert.equal(drafts[2].values, null);
  assert.doesNotMatch(JSON.stringify(record), /PRIVATE_/);
  restored.edits.drafts[0].checks.resources.note = "Edited";
  assert.notDeepEqual(record.edits, restored.edits);
});

test("only selected source windows and bibliographic fields survive backup and import", () => {
  const papers = examples();
  Object.assign(papers[0], {
    link: "https://doi.org/10.1234/Study?token=PRIVATE_TOKEN#PRIVATE_HASH",
    notes: "PRIVATE_NOTES",
    excerpts: [{ quote: "PRIVATE_PASSAGE" }],
    indexKey: "PRIVATE_INDEX",
    tags: "PRIVATE_TAGS",
  });
  papers[1].link = "https://private.example/PRIVATE_LINK";
  const sources = projectSources(selection(papers));
  assert.equal(sources[0].paper.link, "10.1234/study");
  assert.equal(sources[1].paper.link, "");
  assert.equal(sources[0].text, papers[0].quote);
  assert.equal(sources[0].locator, papers[0].location);
  assert.doesNotMatch(JSON.stringify(sources), /PRIVATE_/);
  const raw = checkpoint({ ...project(), sources: structuredClone(sources) });
  raw.provider = "PRIVATE_PROVIDER";
  raw.sources[1].paper.notes = "PRIVATE_NOTE";
  raw.sources[1].paper.link = papers[1].link;
  raw.done.extract.findings[0].extra = "PRIVATE_EXTRA";
  raw.edits.drafts[1].values.notes = "PRIVATE_NOTES";
  raw.history[0].edits.drafts[0].checks.resources.prompt = "PRIVATE_PROMPT";
  const clean = importProject(JSON.stringify(raw), true);
  assert.deepEqual(clean.sources, sources);
  assert.doesNotMatch(JSON.stringify(clean), /PRIVATE_/);
  assert.equal(
    clean.history[0].edits.drafts[0].checks.resources.note,
    "Only two sessions available",
  );
});

test("source drift checks identity, metadata, location and exact selected windows independently of library order", () => {
  const originals = examples();
  originals[0].link = "10.1234/alpha";
  const sources = projectSources(selection(originals));
  const before = structuredClone(sources);
  const updated = structuredClone(originals);
  updated[0].link = "https://doi.org/10.1234/ALPHA?ref=campaign";
  updated[0].notes = "Unrelated edit";
  updated[1].excerpts = [
    { quote: updated[1].quote, location: updated[1].location },
  ];
  updated[1].quote = "Another passage now comes first.";
  assert.deepEqual(changedSources(sources, updated.toReversed()), []);
  for (const key of [
    "id",
    "title",
    "authors",
    "year",
    "link",
    "quote",
    "location",
  ]) {
    const papers = structuredClone(originals);
    papers[0][key] = key === "link" ? "10.1234/new" : "changed";
    assert.deepEqual(changedSources(sources, papers), ["S1"], key);
  }
  assert.deepEqual(changedSources(sources, [originals[1]]), ["S1", "S3"]);
  assert.deepEqual(sources, before);
});

test("opening a backup rechecks quotation membership, coverage, gap references and proposal numbering", () => {
  const record = project();
  for (const breakChain of [
    (r) => (r.sources[0].text = "A different passage entirely."),
    (r) => (r.sources[1].id = "S9"),
    (r) => (r.sources[2].paper.id = r.sources[0].paper.id),
    (r) => r.done.extract.findings.pop(),
    (r) => (r.done.extract.findings[0].quote = r.sources[1].text),
    (r) => (r.done.audit.gaps[0].ids = ["S4"]),
    (r) => (r.done.audit.gaps[0].ids = ["S1", "S1"]),
    (r) => (r.done.design.ideas[0].gap = 2),
    (r) => (r.done.design.ideas[0].hypothesis = "From [S99]"),
    (r) => r.done.design.ideas.pop(),
  ]) {
    const broken = structuredClone(record);
    breakChain(broken);
    assert.throws(
      () => importProject(JSON.stringify(broken), true),
      /invalid/,
      String(breakChain),
    );
  }
});

test("restoring a checkpoint also saves the displaced working state and leaves the report unchanged", () => {
  const record = project();
  const initial = structuredClone(record.edits);
  const later = reopen(checkpoint(record));
  later.edits.current = 0;
  later.edits.drafts[0].values.weeks = 12;
  later.edits.drafts[0].checks.resources.note = "Revised timing";
  later.edits.drafts[1].phases[2] = true;
  later.edits.reader[0] = false;
  const restored = reopen(checkpoint(later, 0));
  assert.deepEqual(restored.edits, initial);
  assert.deepEqual(restored.history[0].edits, later.edits);
  assert.deepEqual(restored.done, record.done);
  assert.deepEqual(restored.sources, record.sources);
  assert.deepEqual(reopen(checkpoint(restored, 0)).edits, later.edits);
  for (const index of [-1, "0", 0.5, restored.history.length])
    assert.throws(() => checkpoint(restored, index), /invalid/);
});

test("history is newest first, drops its oldest edit and validates every retained version", () => {
  let record = project();
  for (let i = 0; i < maxVersions + 2; i++) {
    record.edits.drafts[0].values.title = "Edit " + i;
    record = reopen(checkpoint(record));
  }
  assert.deepEqual(
    record.history.map((v) => v.edits.drafts[0].values.title),
    Array.from(
      { length: maxVersions },
      (_, i) => "Edit " + (maxVersions + 1 - i),
    ),
  );
  const extra = { ...record, history: [...record.history, record.history[0]] };
  assert.throws(() => readProject(extra), /invalid/);
  record.history.at(-1).edits.drafts[1].phases[2] = "not a flag";
  assert.throws(() => readProject(record), /invalid/);
});

test("same-scope imports always have new identities and never move projects between libraries", () => {
  for (const demo of [true, false]) {
    const raw = checkpoint({ ...project(), demo });
    const json = JSON.stringify(raw);
    assert.throws(() => importProject(json, !demo), /scope/);
    const copy = importProject(json, demo);
    assert.notEqual(copy.id, raw.id);
    assert.notEqual(copy.id, importProject(json, demo).id);
    assert.deepEqual({ ...copy, id: raw.id }, raw);
  }
  assert.throws(() => importProject("{", true));
});

test("invalid metadata, malformed draft values and damaged snapshots cannot reopen", () => {
  const record = reopen(checkpoint(project()));
  for (const corrupt of [
    (r) => (r.format = "unknown"),
    (r) => (r.demo = "true"),
    (r) => (r.id = "../project"),
    (r) => (r.revision = 0),
    (r) => (r.updated = Number.MAX_SAFE_INTEGER),
    (r) => (r.history[0].time = -1),
    (r) => (r.kind = "other"),
    (r) => (r.language = "fr"),
    (r) => (r.question = " "),
    (r) => (r.sources[0].text = "x".repeat(761)),
    (r) => (r.edits.current = r.edits.drafts.length),
    (r) => (r.edits.reader[1] = 1),
    (r) => r.edits.drafts.pop(),
    (r) => (r.edits.drafts[0].checks.resources.state = "approved"),
    (r) => (r.edits.drafts[0].checks.resources.note = "x".repeat(401)),
    (r) => (r.edits.drafts[0].values.weeks = "8"),
    (r) => (r.edits.drafts[0].values.methods = {}),
    (r) => (r.edits.drafts[0].assisted = ["intro", "intro"]),
    (r) => (r.edits.drafts[0].assisted = ["title"]),
    (r) => (r.edits.drafts[2].assisted = ["intro"]),
  ]) {
    const broken = structuredClone(record);
    corrupt(broken);
    assert.throws(() => readProject(broken), /invalid/, String(corrupt));
  }
});
