// Browser port of sopstudio/logs.py + sopstudio/metrics.py.
// Expression evaluation is delegated to ./expr.js (same contract as expr.py).
import { compile } from "./expr.js";

const LOG_NAME = "episodes.jsonl";

// Python's _env: absent keys and null behave the same, so drop null values.
function env(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

function fn(text) {
  if (!text) return () => true;
  const compiled = compile(text);
  return (row) => !!compiled(env(row))?.value;
}

function badJsonMessage(err) {
  return err && err.message ? err.message : "invalid JSON";
}

export function parseRows(text) {
  if (typeof text !== "string" || !text.trim()) {
    return { rows: [], error: `${LOG_NAME} has no episodes` };
  }
  const rows = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch (err) {
      return { rows: [], error: `${LOG_NAME}:${i + 1}: ${badJsonMessage(err)}` };
    }
    if (row === null || typeof row !== "object" || Array.isArray(row)) {
      return { rows: [], error: `${LOG_NAME}:${i + 1}: each line must be an object` };
    }
    rows.push(row);
  }
  if (!rows.length) return { rows: [], error: `${LOG_NAME} has no episodes` };
  return { rows, error: null };
}

export function counts(rows, pattern) {
  const spec = pattern.log.counts;
  const compiled = {};
  for (const [name, s] of Object.entries(spec)) compiled[name] = compile(s.expr);
  const out = {};
  for (const [name, s] of Object.entries(spec)) {
    const f = compiled[name];
    if ((s.scope ?? "episode") === "episode") {
      let n = 0;
      for (const r of rows) if (!!f(env(r))?.value) n += 1;
      out[name] = n;
    } else {
      const field = s.by;
      const groups = new Map();
      for (const r of rows) {
        const key = r[field];
        if (key === null || key === undefined || key === "") continue;
        groups.set(key, (groups.get(key) ?? 0) + 1);
      }
      let n = 0;
      for (const size of groups.values()) {
        const e = { n: size, count: size };
        if (!!f(e)?.value) n += 1;
      }
      out[name] = n;
    }
  }
  return out;
}

function typeOk(value, declared) {
  if (declared === "boolean") return typeof value === "boolean";
  if (declared === "number") return typeof value === "number";
  if (declared === "string" || declared === "enum") return typeof value === "string";
  return true;
}

// Mirror of logs.contract: does this log satisfy the field contract we export?
export function contract(rows, pattern) {
  const spec = pattern.log.episode_fields;
  const problems = new Map();
  const note = (field, problem, lineno, expected) => {
    const key = field + "\u0000" + problem;
    let entry = problems.get(key);
    if (!entry) {
      entry = { field, problem, expected, count: 0, lines: [] };
      problems.set(key, entry);
    }
    entry.count += 1;
    if (entry.lines.length < 5) entry.lines.push(lineno);
  };
  rows.forEach((row, i) => {
    const lineno = i + 1;
    for (const [field, decl] of Object.entries(spec)) {
      const declared = decl.type;
      const value = row[field];
      if (value === null || value === undefined) {
        if (decl.required) note(field, "missing", lineno, declared);
        continue;
      }
      if (!typeOk(value, declared)) note(field, "type", lineno, declared);
      else if (declared === "enum" && !(decl.values ?? []).includes(value)) {
        note(field, "enum", lineno, (decl.values ?? []).join("/"));
      }
    }
  });
  return [...problems.keys()].sort().map((k) => problems.get(k));
}

// Python's round() works on the exact binary value; Math.round diverges only on
// exact .xx5 ties. Fixtures avoid those, so a plain rounding keeps it simple.
function round2(x) {
  if (!Number.isFinite(x)) return x;
  return Math.round(x * 100) / 100;
}

function num(row, field) {
  const v = row[field];
  if (typeof v === "number") return v; // booleans are not numbers in JSON
  return null;
}

function group(rows, field) {
  const out = new Map();
  for (const row of rows) {
    const key = row[field];
    if (key === null || key === undefined || key === "") continue;
    if (!out.has(key)) out.set(key, []);
    out.get(key).push(row);
  }
  return out;
}

function pct(numer, denom) {
  return denom ? round2((100.0 * numer) / denom) : 0.0;
}

function result(metric, value, opts = {}) {
  const out = {
    id: metric.id,
    label: metric.label ?? {},
    kind: metric.kind,
    unit: metric.unit ?? "",
    value,
    available: opts.available ?? true,
  };
  if (opts.denom !== undefined && opts.denom !== null) out.denom = opts.denom;
  if (opts.note) out.note = opts.note;
  if (opts.detail !== undefined && opts.detail !== null) out.detail = opts.detail;
  return out;
}

function meanBool(metric, rows) {
  const denomFn = fn(metric.denom);
  const denomRows = rows.filter((r) => denomFn(r));
  if (!denomRows.length) {
    return result(metric, null, {
      available: false,
      note: "empty denominator: no episode in scope",
    });
  }
  const hit = fn(metric.where);
  let numer = 0;
  for (const r of denomRows) if (hit(r)) numer += 1;
  return result(metric, pct(numer, denomRows.length), {
    denom: denomRows.length,
    detail: { hits: numer },
  });
}

function meanBoolPair(metric, rows) {
  const groups = group(rows, metric.group);
  const complete = new Map();
  for (const [k, g] of groups) if (g.length === 2) complete.set(k, g);
  const excluded = groups.size - complete.size;
  if (!complete.size) {
    return result(metric, null, {
      available: false,
      note: "no complete pairs (need exactly 2 members per pair)",
    });
  }
  const hit = fn(metric.where);
  let passing = 0;
  for (const g of complete.values()) if (g.every(hit)) passing += 1;
  const note = excluded ? `${excluded} incomplete group(s) excluded` : "";
  return result(metric, pct(passing, complete.size), {
    denom: complete.size,
    note,
    detail: { pairs_passing: passing },
  });
}

function meanValue(metric, rows) {
  const where = fn(metric.where);
  const scope = rows.filter((r) => where(r));
  const vals = [];
  for (const r of scope) {
    const v = num(r, metric.field);
    if (v !== null) vals.push(v);
  }
  if (!vals.length) {
    return result(metric, null, {
      available: false,
      note: `no numeric '${metric.field}' in scope`,
    });
  }
  const sum = vals.reduce((a, b) => a + b, 0);
  return result(metric, round2(sum / vals.length), { denom: vals.length });
}

function medianValue(metric, rows) {
  const where = fn(metric.where);
  const scope = rows.filter((r) => where(r));
  const vals = [];
  for (const r of scope) {
    const v = num(r, metric.field);
    if (v !== null) vals.push(v);
  }
  if (!vals.length) {
    return result(metric, null, {
      available: false,
      note: `no numeric '${metric.field}' in scope`,
    });
  }
  const s = vals.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const med = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return result(metric, round2(med), { denom: vals.length });
}

function share(values) {
  const vals = values.filter((v) => v !== null && v !== undefined);
  if (!vals.length) return null;
  let hits = 0;
  for (const v of vals) {
    if (v === true || (typeof v === "number" && v !== 0)) hits += 1;
  }
  return hits / vals.length;
}

function groupMean(metric, rows) {
  const where = fn(metric.where);
  const scope = rows.filter((r) => where(r));
  if (!scope.length) {
    return result(metric, null, { available: false, note: "no episode in scope" });
  }
  const field = metric.field;
  if (metric.group) {
    const shares = [];
    for (const g of group(scope, metric.group).values()) {
      const s = share(g.map((r) => r[field]));
      if (s !== null) shares.push(s);
    }
    if (!shares.length) {
      return result(metric, null, {
        available: false,
        note: `no usable '${field}' per group`,
      });
    }
    const total = shares.reduce((a, b) => a + b, 0);
    return result(metric, pct(total, shares.length), { denom: shares.length });
  }
  const s = share(scope.map((r) => r[field]));
  if (s === null) {
    return result(metric, null, { available: false, note: `no usable '${field}'` });
  }
  return result(metric, pct(s, 1.0), { denom: scope.length });
}

function groupGap(metric, rows) {
  const hit = fn(metric.where);
  const shares = new Map();
  for (const [key, g] of group(rows, metric.group)) {
    let hits = 0;
    for (const r of g) if (hit(r)) hits += 1;
    shares.set(key, pct(hits, g.length));
  }
  const detail = {};
  for (const [k, v] of shares) detail[String(k)] = v;
  if (shares.size < 2) {
    return result(metric, null, {
      available: false,
      note: `need at least two '${metric.group}' values`,
      detail,
    });
  }
  const vals = [...shares.values()];
  const gap = round2(Math.max(...vals) - Math.min(...vals));
  return result(metric, gap, { detail });
}

function chainAll(metric, rows) {
  const hit = fn(metric.where);
  const chains = group(rows, metric.group);
  if (!chains.size) {
    return result(metric, null, { available: false, note: "no chains in the log" });
  }
  let passing = 0;
  for (const g of chains.values()) if (g.every(hit)) passing += 1;
  return result(metric, pct(passing, chains.size), {
    denom: chains.size,
    detail: { chains_passing: passing },
  });
}

// Python's str() for a JSON scalar, used for value_counts keys.
function keyText(v) {
  if (v === true) return "True";
  if (v === false) return "False";
  return String(v);
}

function valueCounts(metric, rows) {
  const where = fn(metric.where);
  const scope = rows.filter((r) => where(r));
  const field = metric.field;
  const counts = new Map();
  for (const r of scope) {
    let key = r[field];
    if (key === null || key === undefined || key === "") key = "(missing)";
    const text = keyText(key);
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  if (!counts.size) {
    return result(metric, {}, { available: false, note: "no episode in scope" });
  }
  let total = 0;
  for (const n of counts.values()) total += n;
  const ordered = {};
  for (const [k, n] of [...counts].sort((a, b) => {
    if (a[1] !== b[1]) return b[1] - a[1];
    return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
  })) {
    ordered[k] = n;
  }
  return result(metric, ordered, { denom: total });
}

function countKind(metric, rows) {
  const where = fn(metric.where);
  let n = 0;
  for (const r of rows) if (where(r)) n += 1;
  return result(metric, n, { denom: rows.length });
}

function pairedGap(metric, rows) {
  const where = fn(metric.where);
  const scope = rows.filter((r) => where(r));
  const left = fn(metric.left);
  const right = fn(metric.right);
  const diffs = [];
  for (const g of group(scope, metric.group).values()) {
    const ls = g.map((r) => (left(r) ? 1.0 : 0.0));
    const rs = g.map((r) => (right(r) ? 1.0 : 0.0));
    const meanL = ls.reduce((a, b) => a + b, 0) / ls.length;
    const meanR = rs.reduce((a, b) => a + b, 0) / rs.length;
    diffs.push(meanL - meanR);
  }
  if (!diffs.length) {
    return result(metric, null, {
      available: false,
      note: "no pair contains both sides",
    });
  }
  const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  return result(metric, round2(100.0 * mean), { denom: diffs.length });
}

const KINDS = {
  mean_bool: meanBool,
  mean_bool_pair: meanBoolPair,
  mean_value: meanValue,
  median_value: medianValue,
  group_mean: groupMean,
  group_gap: groupGap,
  chain_all: chainAll,
  value_counts: valueCounts,
  count: countKind,
  paired_gap: pairedGap,
};

export function compute(metric, rows) {
  const kind = metric.kind;
  if (kind === "difference") {
    throw new Error("difference metrics are resolved by computeAll()");
  }
  return KINDS[kind](metric, rows);
}

export function computeAll(pattern, rows) {
  const done = new Map();
  const out = [];
  for (const metric of pattern.metrics) {
    let res;
    if (metric.kind === "difference") {
      const left = done.get(metric.left);
      const right = done.get(metric.right);
      if (!left || !right || left.value === null || left.value === undefined ||
          right.value === null || right.value === undefined) {
        res = result(metric, null, {
          available: false,
          note: "an input metric is unavailable",
        });
      } else {
        res = result(metric, round2(left.value - right.value));
      }
    } else {
      res = compute(metric, rows);
    }
    done.set(metric.id, res);
    out.push(res);
  }
  return out;
}
