// Student's two-sided tail is I_x(df/2, 1/2), x=df/(df+t²).
// Incomplete beta continued fraction and symmetry, NIST DLMF §8.17.
function logGamma(x) {
  let adjust = 0;
  while (x < 12) {
    adjust -= Math.log(x);
    x++;
  }
  const u = 1 / (x * x);
  const correction =
    (1 / 12 + u * (-1 / 360 + u * (1 / 1260 + u * (-1 / 1680 + u / 1188)))) / x;
  return (
    adjust +
    (x - 0.5) * Math.log(x) -
    x +
    Math.log(2 * Math.PI) / 2 +
    correction
  );
}
function fraction(a, b, x) {
  const safe = (v) => (Math.abs(v) < 1e-280 ? 1e-280 : v);
  let c = 1,
    d = 1 / safe(1 - ((a + b) * x) / (a + 1)),
    result = d;
  function step(n) {
    d = 1 / safe(1 + n * d);
    c = safe(1 + n / c);
    result *= d * c;
    return d * c;
  }
  for (let m = 1; m <= 300; m++) {
    const k = a + 2 * m;
    step((m * (b - m) * x) / ((k - 1) * k));
    const ratio = step((-(a + m) * (a + b + m) * x) / (k * (k + 1)));
    if (Math.abs(1 - ratio) < 2e-14) return result;
  }
  throw Error("range");
}
function probability(t, df) {
  const a = df / 2,
    b = 0.5;
  const r = (t * t) / df;
  if (r === 0) return 1;
  if (!Number.isFinite(r)) return 0;
  const x = 1 / (1 + r),
    y = r / (1 + r);
  const scale = Math.exp(
    logGamma(a + b) -
      logGamma(a) -
      logGamma(b) -
      a * Math.log1p(r) +
      b * Math.log(y),
  );
  const p =
    x < (a + 1) / (a + b + 2)
      ? (scale * fraction(a, b, x)) / a
      : 1 - (scale * fraction(b, a, y)) / b;
  if (!Number.isFinite(p)) throw Error("range");
  return Math.min(1, Math.max(0, p));
}
function margin(se, df) {
  // At df >= 1 the 97.5th percentile is at most 12.707.
  let low = 0,
    high = 13;
  for (let i = 0; i < 50; i++) {
    const mid = (low + high) / 2;
    if (probability(mid, df) > 0.05) low = mid;
    else high = mid;
  }
  return ((low + high) * se) / 2;
}
export function meanInterval({ mean, sd, n }) {
  if (n < 2 || !sd) return null;
  const width = margin(sd / Math.sqrt(n), n - 1);
  return [mean - width, mean + width];
}
function describe(values) {
  if (!values.length) throw Error("noValues");
  const n = values.length;
  const base = values[0];
  const mean = base + values.reduce((sum, v) => sum + (v - base), 0) / n;
  const sd =
    n === 1
      ? null
      : Math.sqrt(
          values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (n - 1),
        );
  const sorted = values.toSorted((a, b) => a - b);
  const median =
    (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2;
  return { n, mean, sd, median, min: sorted[0], max: sorted[n - 1] };
}
export function infer(summary) {
  const [a, b] = summary.stats;
  if (!b) return null;
  const diff =
    summary.method === "paired" ? summary.delta.mean : b.mean - a.mean;
  if (a.n < 2 || b.n < 2) return { diff, reason: "short" };
  let se, df;
  if (summary.method === "paired") {
    // Decimal subtraction can make a constant change look slightly variable.
    const scale = Math.max(
      Math.abs(a.min),
      Math.abs(a.max),
      Math.abs(b.min),
      Math.abs(b.max),
    );
    if (summary.delta.sd <= 8 * Number.EPSILON * scale)
      return { diff, reason: "constant" };
    se = summary.delta.sd / Math.sqrt(a.n);
    df = a.n - 1;
  } else {
    const v1 = a.sd ** 2 / a.n,
      v2 = b.sd ** 2 / b.n;
    se = Math.sqrt(v1 + v2);
    if (se <= 8 * Number.EPSILON * Math.max(Math.abs(a.mean), Math.abs(b.mean)))
      return { diff, reason: "constant" };
    const w1 = v1 / (v1 + v2);
    df = 1 / ((w1 * w1) / (a.n - 1) + (1 - w1) ** 2 / (b.n - 1));
  }
  const t = diff / se;
  const half = margin(se, df);
  return {
    diff,
    t,
    df,
    p: probability(t, df),
    low: diff - half,
    high: diff + half,
  };
}

const missing = (v) => !v || /^(NA|N\/A|NaN|null)$/i.test(v);
function number(value) {
  if (
    typeof value !== "string" ||
    !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)
  )
    return NaN;
  const n = Number(value);
  if (n === 0 && !/[1-9]/.test(value.split(/e/i)[0])) return 0;
  return Math.abs(n) >= 1e-50 && Math.abs(n) <= 1e50 ? n : NaN;
}
export function groupNames(table, x) {
  const seen = new Set();
  for (const { cells } of table.rows) {
    const value = cells[x];
    if (value !== null && !missing(value)) seen.add(value);
    if (seen.size > 100) throw Error("manyGroups");
  }
  return [...seen];
}

// Column x = grouping variable or first paired measurement. y = outcome.
// Only complete rows contribute. Exclusion details stay in volatile memory.
export function analyze({ headers, rows }, { method, x, y, a, b }) {
  const paired = method === "paired",
    welch = method === "welch";
  if (
    !["paired", "welch", "describe"].includes(method) ||
    !headers[y] ||
    ((paired || welch) && (!headers[x] || x === y))
  )
    throw Error("columns");
  if (welch && (!a || !b || a === b)) throw Error("groups");
  const A = [],
    B = [],
    diffs = [],
    excluded = [];
  const omitted = { missing: 0, invalid: 0, other: 0 };
  function skip(line, reason) {
    omitted[reason]++;
    excluded.push({ line, reason });
  }
  for (const { line, cells } of rows) {
    const left = method === "describe" ? undefined : cells[x],
      right = cells[y];
    if (left === null || right === null) throw Error("computed");
    if ((method !== "describe" && missing(left)) || missing(right)) {
      skip(line, "missing");
      continue;
    }
    if (welch && left !== a && left !== b) {
      skip(line, "other");
      continue;
    }
    const v = number(right),
      u = paired ? number(left) : 0;
    if (!Number.isFinite(v) || !Number.isFinite(u)) {
      skip(line, "invalid");
      continue;
    }
    if (paired) {
      A.push(u);
      B.push(v);
      diffs.push(v - u);
    } else if (welch && left === b) B.push(v);
    else A.push(v);
  }
  const fields =
    method === "describe" ? [headers[y]] : [headers[x], headers[y]];
  const groups = welch ? [a, b] : [];
  const stats =
    method === "describe" ? [describe(A)] : [describe(A), describe(B)];
  const summary = { method, fields, groups, stats, omitted };
  if (paired) {
    const { mean, sd } = describe(diffs);
    summary.delta = { mean, sd };
  }
  return { summary, excluded };
}

const label = (s) => {
  if (
    typeof s !== "string" ||
    !s.trim() ||
    s.length > 80 ||
    /[\p{Cc}\p{Cf}]|:\/\/|www\.|[\[【［]\s*S\d/iu.test(s)
  )
    throw Error("label");
  return s;
};
const valid = (n, limit = 3e50) => Number.isFinite(n) && Math.abs(n) <= limit;
const count = (n) => Number.isInteger(n) && n >= 0 && n <= 10000;
function validateSD(sd, n) {
  if (n === 1 ? sd !== null : !valid(sd) || sd < 0) throw Error("invalid");
}
// Rebuild the test, chart and prose from whitelisted sufficient statistics.
// Never trust a saved p-value, arbitrary SVG or a supplied results paragraph.
export function readSummary(raw) {
  const { method, source, hash } = raw;
  if (
    !["describe", "welch", "paired"].includes(method) ||
    !["example", "csv", "tsv", "xlsx"].includes(source) ||
    typeof hash !== "string" ||
    !/^[a-f0-9]{64}$/.test(hash)
  )
    throw Error("invalid");
  const nFields = method === "describe" ? 1 : 2;
  function labels(list, length) {
    if (
      !Array.isArray(list) ||
      list.length !== length ||
      new Set(list).size !== length
    )
      throw Error("invalid");
    return list.map(label);
  }
  const fields = labels(raw.fields, nFields),
    groups = labels(raw.groups, method === "welch" ? 2 : 0);
  const sheet = source === "xlsx" ? label(raw.sheet) : "";
  if (!Array.isArray(raw.stats) || raw.stats.length !== nFields)
    throw Error("invalid");
  const stats = raw.stats.map(({ n, mean, median, min, max, sd }) => {
    if (
      !count(n) ||
      !n ||
      ![mean, median, min, max].every((v) => valid(v, 1e50)) ||
      min > median ||
      median > max ||
      min > mean ||
      mean > max
    )
      throw Error("invalid");
    validateSD(sd, n);
    if (
      (min === max && (sd || median !== mean)) ||
      (min !== max && (!sd || n < 2 || sd > max - min))
    )
      throw Error("invalid");
    return { n, mean, median, min, max, sd };
  });
  const { invalid, missing, other } = raw.omitted;
  const used = method === "welch" ? stats[0].n + stats[1].n : stats[0].n;
  if (
    ![invalid, missing, other, used + invalid + missing + other].every(count) ||
    (method !== "welch" && other)
  )
    throw Error("invalid");
  const result = {
    source,
    hash,
    sheet,
    method,
    fields,
    groups,
    stats,
    omitted: { missing, invalid, other },
  };
  if (method === "paired") {
    const [a, b] = stats;
    const { mean, sd } = raw.delta;
    validateSD(sd, a.n);
    const tolerance =
      1e-10 * Math.max(Math.abs(a.mean), Math.abs(b.mean), a.sd, b.sd);
    if (
      a.n !== b.n ||
      !valid(mean) ||
      Math.abs(b.mean - a.mean - mean) > tolerance ||
      sd > a.sd + b.sd + tolerance ||
      sd < Math.abs(b.sd - a.sd) - tolerance
    )
      throw Error("invalid");
    result.delta = { mean, sd };
  }
  return result;
}
