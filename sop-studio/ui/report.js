// Browser port of sopstudio/rules.py + sopstudio/export.py.
//
// The workbench must be able to hand a designer the same five artifacts the
// CLI writes, byte for byte. Otherwise "I made it in the browser" and "I ran
// the CLI" would produce two different documents that claim to describe one
// plan. tests/report_js.mjs checks the equivalence against Python output.
import { compile } from "./expr.js";
import { fingerprint } from "./hash.js";

// ---------------------------------------------------------------- rules.py

export function pick(value, lang) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return String(value[lang] || value.en || value.zh || "");
  }
  return value === null || value === undefined ? "" : String(value);
}

export function planEnv(plan) {
  const env = {};
  for (const [k, v] of Object.entries(plan.values || {})) env[k] = v;
  for (const k of plan.unset || []) env[k] = "n/a";
  for (const k of Object.keys(plan.deferred || {})) env[k] = null;
  return env;
}

function evalWhen(when, env, deferred) {
  const fn = compile(when);
  const out = fn(env, deferred);
  return { violation: !!out.value, missing: out.missing || [] };
}

function check(rule, passed, missing, observed) {
  return {
    id: rule.id,
    stage: rule.stage,
    level: rule.level,
    passed,
    field: rule.field ?? null,
    touched: missing,
    observed: observed === undefined ? null : observed,
    message: rule.message || {},
    why: rule.why || {},
    paper: rule.paper || "",
  };
}

export function runPlan(plan, pattern) {
  const env = planEnv(plan);
  const deferred = Object.keys(plan.deferred || {});
  const out = [];
  for (const rule of pattern.rules) {
    if (rule.stage !== "plan") continue;
    const { violation, missing } = evalWhen(rule.when, env, deferred);
    let observed = null;
    if (missing.length) {
      observed = {};
      for (const k of missing) observed[k] = env[k] === undefined ? null : env[k];
    }
    out.push(check(rule, !violation, missing, observed));
  }
  return out;
}

export function runLog(plan, pattern, counts) {
  const env = planEnv(plan);
  env.counts = counts;
  const deferred = Object.keys(plan.deferred || {});
  const out = [];
  for (const rule of pattern.rules) {
    if (rule.stage !== "log") continue;
    const { violation, missing } = evalWhen(rule.when, env, deferred);
    out.push(check(rule, !violation, missing, { ...counts }));
  }
  return out;
}

export function summarize(checks) {
  let passed = 0, errors = 0, warnings = 0;
  for (const c of checks) {
    if (c.passed) passed += 1;
    else if (c.level === "error") errors += 1;
    else warnings += 1;
  }
  return { total: checks.length, passed, errors, warnings };
}

export function completeness(plan, pattern) {
  let total = 0, filled = 0;
  for (const b of pattern.blocks) {
    for (const f of b.fields) {
      if (!f.required) continue;
      total += 1;
      const k = f.key;
      if (k in (plan.deferred || {})) continue;
      if (k in (plan.values || {}) || (plan.unset || []).includes(k)) filled += 1;
    }
  }
  return { filled, total };
}

// ---------------------------------------------------------------- export.py

export function slug(plan) {
  return plan.pattern.id.toLowerCase().replace(/[^a-z0-9_]+/g, "-").replace(/^-+|-+$/g, "");
}

function cell(value) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (Array.isArray(value)) return value.length ? value.map(String).join(", ") : "—";
  const text = String(value).replace(/\n/g, " ").trim();
  return text || "—";
}

function state(plan, key) {
  if (key in (plan.deferred || {})) return "deferred";
  if ((plan.unset || []).includes(key)) return "unset";
  if (key in (plan.values || {})) return "value";
  return "empty";
}

const PLACEHOLDERS = { string: "", number: 0, boolean: false };

export function logSchema(plan, pattern, lang = "en") {
  const spec = pattern.log;
  const fields = {};
  for (const [key, f] of Object.entries(spec.episode_fields)) {
    const entry = { type: f.type, required: !!f.required, desc: pick(f.desc, lang) };
    if (f.values) entry.values = [...f.values];
    fields[key] = entry;
  }
  const counts = {};
  for (const [name, c] of Object.entries(spec.counts)) {
    const entry = { expr: c.expr, scope: c.scope ?? "episode" };
    if (c.by) entry.by = c.by;
    entry.desc = pick(c.desc, lang);
    counts[name] = entry;
  }
  const metrics = pattern.metrics.map((m) => {
    const entry = {
      id: m.id,
      label: pick(m.label, lang),
      kind: m.kind,
      unit: m.unit ?? "",
      where: m.where ?? "",
    };
    for (const opt of ["denom", "field", "group", "left", "right"]) {
      if (opt in m) entry[opt] = m[opt];
    }
    return entry;
  });
  return {
    kind: "sopstudio/log_schema",
    pattern: plan.pattern.id,
    pattern_version: plan.pattern.version,
    file: "episodes.jsonl",
    format: "one JSON object per line, UTF-8, no trailing commas",
    required_fields: Object.keys(fields).filter((k) => fields[k].required).sort(),
    episode_fields: fields,
    counts,
    metrics,
  };
}

export function exampleRows(plan, pattern) {
  const fields = pattern.log.episode_fields;
  const base = {};
  for (const [key, f] of Object.entries(fields)) {
    if (f.type === "enum") base[key] = (f.values || ["<enum>"])[0];
    else if (f.type === "boolean") base[key] = false;
    else base[key] = f.type in PLACEHOLDERS ? PLACEHOLDERS[f.type] : "";
  }
  const ok = { ...base };
  for (const [key, value] of Object.entries(ok)) {
    if (value === false && (key.endsWith("_correct") || key.endsWith("_completed") ||
        ["success", "recovered", "delivered"].includes(key))) {
      ok[key] = true;
    }
    if (["pair_id", "group_id", "chain_id"].includes(key)) {
      ok[key] = `${key.replace(/_id$/, "")}-1`;
    }
  }
  ok.episode_id = "ep-0001";
  ok.valid = true;
  ok.success = true;
  ok.failure_reason = "";
  if ("attempt" in ok) ok.attempt = 1;

  const bad = { ...base };
  bad.episode_id = "ep-0002";
  bad.valid = true;
  bad.success = false;
  bad.failure_reason = "<why it failed>";
  if ("attempt" in bad) bad.attempt = 1;

  for (const [key, spec] of Object.entries(fields)) {
    if (spec.type === "enum" && spec.values && spec.values.length > 1 &&
        key.endsWith("_side")) {
      ok[key] = spec.values[0];
      bad[key] = spec.values[1];
    }
  }
  return [ok, bad];
}

const T = {
  en: {
    title: "Evaluation plan", pattern: "Pattern", status: "Status",
    locked: "locked", draft: "draft — not locked", hash: "Plan hash",
    fingerprint: "sha256 of the locked content",
    claim: "What this evaluation must support", blocks: "Decisions",
    field: "Field", value: "Value", note: "Note", empty: "Not decided",
    na: "Not applicable", deferred: "Deferred",
    metrics: "Metrics", metric: "Metric", kind: "Kind", scope: "Scope",
    unit: "Unit", logrules: "Log checks", rule: "Rule", expected: "Expected",
    risks: "Open risks", risk: "Field", why_open: "Why it is still open",
    none: "None.", next: "How to run this", missing: "Blocking issues",
    paper: "Paper", checks: "checks", passed: "passed",
  },
  zh: {
    title: "评测设计方案", pattern: "能力模式", status: "状态",
    locked: "已锁定", draft: "草稿 — 未锁定", hash: "计划哈希",
    fingerprint: "锁定内容的 sha256",
    claim: "这次评测要支持的结论", blocks: "决策",
    field: "字段", value: "取值", note: "说明", empty: "尚未决定",
    na: "不适用", deferred: "暂缓",
    metrics: "指标", metric: "指标", kind: "类型", scope: "口径",
    unit: "单位", logrules: "日志检查", rule: "规则", expected: "期望",
    risks: "未决风险", risk: "字段", why_open: "为何仍未决",
    none: "无。", next: "如何执行", missing: "阻塞问题",
    paper: "论文", checks: "项检查", passed: "通过",
  },
};

export function markdown(plan, pattern, checks = null, lang = "en") {
  const t = T[lang] || T.en;
  const p = (v) => pick(v, lang);
  const out = [];
  const pid = plan.pattern.id;
  const ver = plan.pattern.version;

  out.push(`# ${t.title} — ${p(pattern.title)}`);
  out.push("");
  out.push(`- ${t.pattern}: \`${pid}\` @ \`${ver}\``);
  if (plan.locked) {
    out.push(`- ${t.status}: **${t.locked}** (${plan.locked.at}, ${plan.locked.reason})`);
    out.push(`- ${t.hash}: \`${plan.locked.hash.slice(0, 16)}…\` (${t.fingerprint})`);
  } else {
    const done = completeness(plan, pattern);
    out.push(`- ${t.status}: ${t.draft} (${done.filled}/${done.total})`);
  }
  out.push("");
  out.push(`> ${p(pattern.summary)}`);
  out.push("");

  const claim = (plan.values || {}).claim;
  if (claim) {
    out.push(`## ${t.claim}`);
    out.push("");
    out.push(String(claim));
    out.push("");
  }

  out.push(`## ${t.blocks}`);
  out.push("");
  for (const block of pattern.blocks) {
    out.push(`### ${block.step}. ${p(block.title)}`);
    out.push("");
    out.push(`| ${t.field} | ${t.value} | ${t.note} |`);
    out.push("|---|---|---|");
    for (const f of block.fields) {
      const key = f.key;
      const st = state(plan, key);
      let value, note;
      if (st === "value") {
        value = cell(plan.values[key]);
        note = p(f.why);
      } else if (st === "unset") {
        value = `*${t.na}*`;
        note = (plan.unset_reasons || {})[key] || "";
      } else if (st === "deferred") {
        value = `*${t.deferred}*`;
        note = plan.deferred[key];
      } else {
        value = `*${t.empty}*`;
        note = "";
      }
      out.push(`| ${p(f.label)} | ${value} | ${note} |`);
    }
    out.push("");
  }

  out.push(`## ${t.metrics}`);
  out.push("");
  out.push(`| ${t.metric} | ${t.kind} | ${t.scope} | ${t.unit} |`);
  out.push("|---|---|---|---|");
  for (const m of pattern.metrics) {
    let scope = m.where || "—";
    if (m.denom) scope = `${scope} / ${m.denom}`;
    out.push(`| ${p(m.label)} | \`${m.kind}\` | \`${scope}\` | ${m.unit || "—"} |`);
  }
  out.push("");

  const logRules = pattern.rules.filter((r) => r.stage === "log");
  if (logRules.length) {
    out.push(`## ${t.logrules}`);
    out.push("");
    out.push(`| ${t.rule} | ${t.expected} | ${t.paper} |`);
    out.push("|---|---|---|");
    for (const r of logRules) {
      out.push(`| \`${r.id}\` | ${p(r.message)} | ${r.paper || "—"} |`);
    }
    out.push("");
  }

  const deferred = plan.deferred || {};
  if (Object.keys(deferred).length) {
    out.push(`## ${t.risks}`);
    out.push("");
    for (const key of Object.keys(deferred).sort()) {
      out.push(`- **${key}** — ${deferred[key]}`);
    }
    out.push("");
  }

  if (checks !== null) {
    const s = summarize(checks);
    out.push(`## ${t.missing}`);
    out.push("");
    if (s.errors === 0 && s.warnings === 0) {
      out.push(t.none);
    } else {
      for (const c of checks) {
        if (c.passed) continue;
        const tag = c.level === "error" ? "error" : "warn";
        out.push(`- \`[${tag}]\` **${c.id}** ${p(c.message)}`);
      }
    }
    out.push("");
    out.push(`${s.passed}/${s.total} ${t.checks} ${t.passed}.`);
    out.push("");
  }

  out.push(`## ${t.next}`);
  out.push("");
  out.push("```bash");
  out.push("# 1. write episodes.jsonl against log_schema.json, one row per trial");
  out.push(`python3 -m sopstudio verify ${slug(plan)}.plan.json episodes.jsonl`);
  out.push("```");
  out.push("");
  return out.join("\n");
}

export function checksJson(plan, pattern, checks = null) {
  const run = checks === null ? runPlan(plan, pattern) : checks;
  return {
    kind: "sopstudio/checks",
    pattern: plan.pattern.id,
    pattern_version: plan.pattern.version,
    locked: !!plan.locked,
    plan_hash: plan.locked ? plan.locked.hash : null,
    fingerprint: fingerprint(plan),
    summary: summarize(run),
    checks: run.map((c) => ({ ...c })),
  };
}

// JSON with Python's json.dumps(indent=2, ensure_ascii=False) shape.
export function pyJson(value, indent = 2) {
  return JSON.stringify(value, null, indent);
}
