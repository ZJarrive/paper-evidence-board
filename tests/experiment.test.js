import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCSV, loadTable, limits } from "../experiment-input.js";
import { analyze, infer, readSummary } from "../experiment-stats.js";
const close = (actual, reference) =>
  assert.ok(Math.abs(actual - reference) < 1e-8, actual + " vs " + reference);
const demo = () => parseCSV(readFileSync("recall-sample.csv", "utf8"));
const welch = { method: "welch", x: 0, y: 3, a: "重读", b: "检索练习" };

test("file type and fingerprint follow content, example remains labeled after a rename", async () => {
  const bytes = readFileSync("recall-sample.csv");
  const example = await loadTable(new File([bytes], "renamed.csv"));
  assert.equal(example.source, "example");
  const tsv = await loadTable(new File(["a\tb\n1\t2"], "data.tsv"));
  assert.equal(tsv.source, "tsv");
  assert.equal(tsv.sheets[0].read().rows[0].cells[1], "2");
  const other = await loadTable(new File(["a,b\n1,2"], "recall-sample.csv"));
  assert.equal(other.source, "csv");
  assert.notEqual(other.hash, example.hash);
  await assert.rejects(loadTable({ size: limits.bytes + 1 }), /limit/);
  await assert.rejects(
    loadTable(new File([new Uint8Array([0xff, 0xfe])], "bad.csv")),
    /encoding/,
  );
});

// Reference values from SciPy 1.17.1, ttest_ind(b, a, equal_var=False).
test("the 24-row teaching example compares change scores B minus A with Welch intervals", () => {
  const { summary, excluded } = analyze(demo(), welch);
  assert.deepEqual(excluded, []);
  const [a, b] = summary.stats;
  assert.equal(a.n, 12);
  assert.equal(b.n, 12);
  close(a.mean, 1 / 3);
  close(a.sd, 1.0730867399773196);
  close(b.mean, -7 / 6);
  const result = infer(summary);
  close(result.diff, -1.5);
  close(result.t, -4.024922359499621);
  close(result.df, 19.200807847663015);
  close(result.p, 0.0007109484416624795);
  close(result.low, -2.279472240139427);
  close(result.high, -0.7205277598605729);
});

test("pairing is by row and discards incomplete pairs together", () => {
  const opts = { method: "paired", x: 1, y: 2 };
  const table = demo();
  table.rows.push(
    { line: 26, cells: ["X", "1", "NA"] },
    { line: 27, cells: ["X", "bad", "32"] },
  );
  const { summary, excluded } = analyze(table, opts);
  assert.deepEqual(excluded, [
    { line: 26, reason: "missing" },
    { line: 27, reason: "invalid" },
  ]);
  assert.equal(summary.stats[1].n, 24);
  const r = infer(summary);
  close(r.diff, -5 / 12);
  close(r.t, -1.7350709507649773);
  close(r.df, 23);
  close(r.p, 0.09611073295775198);
  close(r.low, -0.9134421274211189);
  close(r.high, 0.08010879408778543);
  const flip = infer(analyze(table, { ...opts, x: 2, y: 1 }).summary);
  close(flip.diff, -r.diff);
  close(flip.p, r.p);
  close(flip.low, -r.high);
});
test("Welch uses unequal counts, filters other groups and reports all excluded observations", () => {
  const table = parseCSV(
    "g,x\nA,4\nA,6\nA,9\nA,8\nA,6\nB,3\nB,12\nB,5\nB,12\nB,11\nB,9\nB,8\nC,4\nA,\nB,2kg",
  );
  const { summary } = analyze(table, {
    method: "welch",
    x: 0,
    y: 1,
    a: "A",
    b: "B",
  });
  const r = infer(summary);
  close(r.t, 1.2430919142617025);
  close(r.df, 9.616547954151878);
  close(r.p, 0.24328740683191924);
  close(r.high, 5.5242425652130365);
  assert.deepEqual(summary.omitted, { missing: 1, invalid: 1, other: 1 });
});
test("missing, malformed numbers and formulas are not zeros", () => {
  const { summary } = analyze(
    parseCSV('x\n0\nn/a\n-3.0\n1.5e1\n.3\n0x0F\nInfinity\n10%\n=3+5\n"1,200"'),
    { method: "describe", y: 0 },
  );
  assert.deepEqual(summary.omitted, { missing: 1, invalid: 5, other: 0 });
  const s = summary.stats[0];
  assert.equal(s.n, 4);
  close(s.mean, 3.075);
  close(s.median, 0.15);
  close(s.min, -3);
  close(s.max, 15);
  assert.equal(infer(summary), null);
});
test("no invented inference from one pair, constant or numerically constant changes", () => {
  const opts = { method: "paired", x: 0, y: 1 };
  for (const [text, reason] of [
    ["1,2", "short"],
    ["1,2\n2,3", "constant"],
    ["0.1,0.2\n0.2,0.3\n0.3,0.4", "constant"],
  ]) {
    const r = infer(analyze(parseCSV("a,b\n" + text), opts).summary);
    assert.equal(r.reason, reason);
    assert.equal(r.p, undefined);
  }
  assert.throws(() => analyze(parseCSV("a,b\nno,NA"), opts), /noValues/);
  assert.throws(() => analyze(demo(), { ...opts, y: 0 }), /columns/);
  assert.throws(() => analyze(demo(), { ...welch, b: welch.a }), /groups/);
  const wide = parseCSV(
    "group,score\nA,1000000000000000\nA,1000000000000001\nB,1000000000000002\nB,1000000000000003",
  );
  assert.equal(
    infer(
      analyze(wide, { method: "welch", x: 0, y: 1, a: "A", b: "B" }).summary,
    ).reason,
    "constant",
  );
});
test("CSV supports a BOM, escaped quotes, multiline fields, TSV, semicolons and source lines", () => {
  const { rows } = parseCSV(
    '\uFEFFGroup,score\r\n"Group ""a"",\nlab",2\n\nB,4\r\n',
  );
  assert.deepEqual(rows, [
    { line: 2, cells: ['Group "a",\nlab', "2"] },
    { line: 5, cells: ["B", "4"] },
  ]);
  for (const delimiter of ["\t", ";"])
    assert.equal(
      parseCSV("x" + delimiter + "y\n1" + delimiter + "2").headers.length,
      2,
    );
  for (const bad of [
    "a,a\n1,2",
    "x,y\n1",
    "x,y\n1,2,3",
    'a,b\n"open,2',
    "x\n",
    "a,\nx,2",
  ])
    assert.throws(() => parseCSV(bad));
});
test("saved results contain sufficient statistics and no arbitrary extra data", () => {
  const summary = {
    ...analyze(demo(), welch).summary,
    hash: "d".repeat(64),
    source: "example",
    sheet: "",
  };
  const restored = readSummary({
    ...summary,
    p: 0,
    rows: ["PRIVATE"],
    svg: "PRIVATE",
    text: "PRIVATE",
  });
  assert.deepEqual(restored, summary);
  assert.deepEqual(infer(restored), infer(summary));
  for (const changes of [
    { source: "unknown" },
    { hash: "?" },
    { fields: ["x", "x"] },
    { groups: [] },
    { stats: [] },
    { omitted: { invalid: -1, missing: 0, other: 0 } },
  ])
    assert.throws(() => readSummary({ ...summary, ...changes }));
});
