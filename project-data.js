import { getDoi } from "./references.js";
import { stages, checkStage } from "./analysis-protocol.js";
import { factors } from "./feasibility.js";
import { suggestionFields } from "./writing-protocol.js";
import { choicesFor } from "./review-data.js";
import { readSummary } from "./experiment-stats.js";

export const projectFormat = "paper-evidence-board/project@1";
export const maxVersions = 5;
const draftFields = ["sample", ...suggestionFields];
const assert = (ok) => {
  if (!ok) throw Error("invalid");
};
const positive = (n) => Number.isSafeInteger(n) && n > 0;
const stamp = (n) => positive(n) && n <= 8640000000000000;
function string(value, limit, required = false) {
  assert(
    typeof value === "string" &&
      value.length <= limit &&
      (!required || value.trim()),
  );
  return value;
}
function flags(values, count) {
  assert(
    Array.isArray(values) &&
      values.length === count &&
      values.every((v) => typeof v === "boolean"),
  );
  return [...values];
}
function doi(link) {
  return getDoi((link || "").split(/[?#]/)[0]);
}

// Keep only the selected windows and bibliographic fields. A project is
// independent of changes to the library, the PDF index and model settings.
export function projectSources(selected) {
  return selected.map(({ id, text, locator, paper }) => ({
    id,
    text,
    locator,
    paper: {
      id: paper.id,
      title: paper.title,
      authors: paper.authors || "",
      year: paper.year || "",
      link: doi(paper.link),
    },
  }));
}

export function changedSources(sources, papers) {
  return sources
    .filter(({ paper, text, locator }) => {
      const current = papers.find((p) => p.id === paper.id);
      return (
        !current ||
        current.title !== paper.title ||
        doi(current.link) !== paper.link ||
        (current.authors || "") !== paper.authors ||
        (current.year || "") !== paper.year ||
        !choicesFor(current).some(
          (c) => c.text === text && c.locator === locator,
        )
      );
    })
    .map((s) => s.id);
}

function readSources(values) {
  assert(Array.isArray(values) && values.length > 0 && values.length <= 5);
  const ids = new Set();
  return values.map(({ id, text, locator, paper }, i) => {
    assert(id === "S" + (i + 1) && paper && !ids.has(paper.id));
    ids.add(paper.id);
    return {
      id,
      text: string(text, 760, true),
      locator: string(locator, 4000),
      paper: {
        id: string(paper.id, 512, true),
        title: string(paper.title, 4000, true),
        authors: string(paper.authors, 8000),
        year: string(paper.year, 120),
        link: doi(string(paper.link, 1024)),
      },
    };
  });
}

function readDraft(raw) {
  const experiment =
    raw.experiment === undefined
      ? {}
      : { experiment: readSummary(raw.experiment) };
  const checks = {};
  assert(
    raw.checks && typeof raw.checks === "object" && !Array.isArray(raw.checks),
  );
  for (const key of factors) {
    if (!Object.hasOwn(raw.checks, key)) continue;
    const { state, note } = raw.checks[key];
    assert(["unknown", "ready", "blocked"].includes(state));
    checks[key] = { state, note: string(note, 400) };
  }
  const phases = flags(raw.phases, 4);
  const { values, assisted } = raw;
  assert(
    Array.isArray(assisted) &&
      assisted.length <= suggestionFields.length &&
      assisted.every((key) => suggestionFields.includes(key)) &&
      new Set(assisted).size === assisted.length,
  );
  if (values === null) {
    assert(!assisted.length);
    return { checks, phases, values: null, assisted: [], ...experiment };
  }
  const { weeks, title } = values;
  // An unfinished number is still an edit. The exporter enforces 4–52.
  assert(weeks === null || Number.isFinite(weeks));
  const copy = { weeks, title: string(title, 600) };
  for (const key of draftFields) copy[key] = string(values[key], 4000);
  return {
    checks,
    phases,
    values: copy,
    assisted: [...assisted],
    ...experiment,
  };
}

export function captureEdits(drafts, current, checklist) {
  return {
    current,
    reader: checklist.map((c) => c.checked),
    drafts: drafts.map(({ checks, phases, values, applied, experiment }) => ({
      ...(experiment ? { experiment: readSummary(experiment) } : {}),
      checks: structuredClone(checks),
      phases: [...phases],
      values: values
        ? {
            ...values,
            weeks: Number.isFinite(values.weeks) ? values.weeks : null,
          }
        : null,
      assisted: Object.keys(applied || {}),
    })),
  };
}

function readEdits(raw, count) {
  assert(
    Number.isInteger(raw.current) && raw.current >= 0 && raw.current < count,
  );
  assert(Array.isArray(raw.drafts) && raw.drafts.length === count);
  return {
    current: raw.current,
    reader: flags(raw.reader, 3),
    drafts: raw.drafts.map(readDraft),
  };
}

export function readProject(raw) {
  try {
    assert(
      raw.format === projectFormat &&
        typeof raw.demo === "boolean" &&
        positive(raw.revision) &&
        stamp(raw.updated),
    );
    assert(
      typeof raw.id === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
          raw.id,
        ),
    );
    const { id, demo, revision, updated, kind, language } = raw;
    assert(["local", "direct", "manual"].includes(kind));
    const name = string(raw.name, 160);
    const question = string(raw.question, 500, true);
    const sources = readSources(raw.sources);
    const done = {};
    for (const stage of stages) {
      done[stage] = checkStage(
        { stage, question, sources, language, ...done },
        raw.done[stage],
      );
    }
    const count = done.design.ideas.length;
    assert(Array.isArray(raw.history) && raw.history.length <= maxVersions);
    const history = raw.history.map(({ time, edits }) => {
      assert(stamp(time));
      return { time, edits: readEdits(edits, count) };
    });
    return {
      format: projectFormat,
      id,
      demo,
      revision,
      updated,
      kind,
      language,
      name,
      question,
      sources,
      done,
      edits: readEdits(raw.edits, count),
      history,
    };
  } catch {
    throw Error("invalid");
  }
}

export function checkpoint(record, index) {
  const restore = index !== undefined;
  if (restore) assert(Number.isInteger(index) && !!record.history[index]);
  return {
    ...record,
    history: [
      { time: Date.now(), edits: structuredClone(record.edits) },
      ...record.history,
    ].slice(0, maxVersions),
    edits: restore
      ? structuredClone(record.history[index].edits)
      : record.edits,
  };
}

export function importProject(text, demo) {
  const saved = readProject(JSON.parse(text));
  if (saved.demo !== demo) throw Error("scope");
  return { ...saved, id: crypto.randomUUID() };
}
