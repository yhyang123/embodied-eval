// The coach: an optional language model that helps the designer write the
// plan. It is deliberately not part of the engine.
//
// The engine (expr/compute/report/hash) is the judge: it decides what blocks a
// lock and what goes into the sha256. The coach only influences what a human
// chooses to type. Nothing here can unlock a plan, change a metric, or enter
// the fingerprint; a suggestion becomes plan content only when the designer
// clicks "adopt", and an objection is recorded only when they write a reason.
//
// This file is pure: no DOM, no fetch, no storage. It builds the request from
// the pattern JSON (no field key, rule id or metric name is hardcoded here) and
// validates whatever comes back. tests/assist_js.mjs covers both directions.
import { pick } from "./report.js";
import { sopBrief } from "./sop.js";

const MAX_ITEMS = 8;
const MAX_TEXT = 600;
const MAX_SUGGESTION = 2000;

function fieldMap(pattern) {
  const out = new Map();
  for (const b of pattern.blocks) for (const f of b.fields) out.set(f.key, f);
  return out;
}

function stateOf(plan, key) {
  if (key in (plan.deferred || {})) return "deferred";
  if ((plan.unset || []).includes(key)) return "unset";
  if (key in (plan.values || {})) return "value";
  return "empty";
}

// Only text the designer wrote in the form. Episode logs never reach a model:
// they are the measured evidence, they can be large, and they are none of the
// coach's business.
function valueText(plan, f, lang) {
  const st = stateOf(plan, f.key);
  if (st === "unset") return `n/a — ${(plan.unset_reasons || {})[f.key] || ""}`;
  if (st === "deferred") return `deferred — ${plan.deferred[f.key]}`;
  if (st === "empty") return "";
  const v = plan.values[f.key];
  if (Array.isArray(v)) {
    return v.map((x) => {
      const opt = (f.options || []).find((o) => o.value === x);
      return opt ? `${x} (${pick(opt.label, lang)})` : String(x);
    }).join(", ");
  }
  if (f.widget === "select") {
    const opt = (f.options || []).find((o) => o.value === v);
    return opt ? `${v} (${pick(opt.label, lang)})` : String(v);
  }
  return String(v);
}

function fieldLine(plan, f, lang) {
  const parts = [
    `- key: ${f.key}`,
    `  label: ${pick(f.label, lang)}`,
    `  widget: ${f.widget}${f.required ? " (required)" : " (optional)"}`,
    `  why: ${pick(f.why, lang)}`,
  ];
  if (f.paper) parts.push(`  paper: ${f.paper}`);
  if (f.help) parts.push(`  fill-in guidance: ${pick(f.help, lang)}`);
  if (f.default_hint) parts.push(`  convention: ${pick(f.default_hint, lang)}`);
  if (f.options) {
    parts.push(`  options: ${f.options.map((o) => o.value).join(", ")}`);
  }
  const value = valueText(plan, f, lang);
  parts.push(`  current: ${value || "(not decided)"}`);
  return parts.join("\n");
}

// Which fields the coach is allowed to see for this call.
export function assistFields(pattern, plan, stepNo, mode, fieldKey) {
  const fields = [];
  if (mode === "field") {
    // One decision in focus: the field itself (even undecided) plus whatever
    // the same step has already decided, so local conflicts stay visible.
    const home = pattern.blocks.find((b) => b.fields.some((f) => f.key === fieldKey));
    if (!home) return fields;
    for (const b of pattern.blocks) {
      if (b.step !== home.step) continue;
      for (const f of b.fields) {
        if (f.key === fieldKey || stateOf(plan, f.key) !== "empty") fields.push(f);
      }
    }
    return fields;
  }
  for (const b of pattern.blocks) {
    if (mode === "redteam") {
      fields.push(...b.fields);
    } else if (b.step === stepNo) {
      fields.push(...b.fields);
    } else if (b.step < stepNo) {
      // Earlier decisions are context, but only the ones actually made.
      fields.push(...b.fields.filter((f) => ["value", "unset"].includes(stateOf(plan, f.key))));
    }
  }
  return fields;
}

function schemaBrief(pattern, lang) {
  const lines = ["Log fields the runner must emit (episode_fields):"];
  for (const [k, f] of Object.entries(pattern.log.episode_fields)) {
    lines.push(`- ${k}: ${f.type}${f.required ? ", required" : ""} — ${pick(f.desc, lang)}`);
  }
  lines.push("Counts computed from those fields:");
  for (const [k, c] of Object.entries(pattern.log.counts)) {
    lines.push(`- ${k} = ${c.expr}`);
  }
  lines.push("Metrics computed from those counts:");
  for (const m of pattern.metrics) {
    lines.push(`- ${m.id}: ${m.kind} where ${m.where || "-"}${m.denom ? " / " + m.denom : ""}`);
  }
  return lines.join("\n");
}

function rulesBrief(pattern, lang) {
  const rules = pattern.rules.filter((r) => r.stage === "plan");
  if (!rules.length) return "";
  return ["Deterministic plan rules already checked by the engine (do not restate them):"]
    .concat(rules.map((r) => `- ${r.id} [${r.level}] ${pick(r.message, lang)}`))
    .join("\n");
}

const TASK = {
  field: "The designer asks about one field they just filled or are about to decide. \
Judge whether its current text satisfies this step's aim and the log contract; if it is \
undecided, name the decision that is missing. If it already satisfies the requirement, \
return one kind=confirm item saying what is satisfied and do not force a rewrite. \
Comment only on the field in scope.",
  step: "Review the current step's fields. For each field that is undecided, vague, \
or inconsistent with the earlier decisions or with the log schema, say what is wrong \
and how to write it better.",
  redteam: "The designer is about to lock this plan. Attack it: find the weakest \
places where a favourable number could still be produced without the claimed capability, \
and where two fields disagree about the same quantity.",
  recommend: "The designer asks for candidate decisions for this step, not a review. \
For each field in scope that is undecided or too vague to lock, propose one concrete \
candidate grounded in the earlier steps' decisions and this pattern's own examples. \
In the text, say why the candidate fits the claim and what the designer must still \
confirm. Skip fields that are already well decided.",
};

// Build the whole request. Everything pattern-specific is read from the JSON,
// so a new capability pattern needs no change here.
export function assistRequest({ pattern, plan, stepNo, lang = "en", mode = "step", fieldKey = null }) {
  const fields = assistFields(pattern, plan, stepNo, mode, fieldKey);
  const reply = lang === "zh" ? "Chinese" : "English";
  const system = [
    // The method first: a coach that has not read the SOP can only polish
    // wording. sopBrief carries the five steps, the hard semantics and the
    // coaching moves, in the interface language.
    sopBrief(lang, stepNo, mode),
    "",
    "A deterministic rule engine is the judge: it alone decides what blocks locking and",
    "what enters the plan's sha256. You never pass or fail a plan, you never invent rules,",
    "and you must not claim that something is verified. You help the designer write text",
    "that the engine and a human reviewer can check.",
    "Ground every remark in the pattern's own fields, rules, log schema and metrics.",
    "A success predicate must be a checkable goal state expressed in fields the log",
    "actually carries; a denominator must keep valid failures; components that would",
    "otherwise hide behind a total must be reported separately.",
    `Write "text" and "suggestion" in ${reply}. Keep "field" and "kind" in English.`,
    'Reply with JSON only: {"items":[{"field":"<field key>","kind":"note"|"issue"|"confirm",',
    '"text":"<what is wrong or worth watching, one or two sentences>",',
    '"suggestion":"<replacement text for that field, or null>",',
    '"must_ack":true|false}]}',
    "Use kind=note for advice, kind=issue for a conflict the designer should answer.",
    "Use kind=confirm when a field already meets its requirement: say briefly what is",
    "satisfied, give no suggestion, and never invent a problem just to have something to",
    "say. In single-field scope a sound field must get one confirm item instead of silence.",
    "Set must_ack=true only when ignoring the issue would change what the number means.",
    "When you flag a free-text field, pair the remark with a concrete reference suggestion.",
    mode === "recommend"
      ? "This is a recommendation call. Offer one candidate per undecided or weak field in \
this step. Ground resource candidates in the pattern's examples or well-known public \
suites, mark them as candidates, and leave the version as an explicit placeholder for \
the designer to pin. For select fields the suggestion must be exactly one listed option \
value. Never invent thresholds, trial counts or budgets. At most 8 items; if every field \
is already well decided, return an empty items array."
      : "Offer suggestions only for free-text fields, and only when you can write a better \
version without inventing facts about the deployment. Never fill in thresholds, \
counts or resource names the designer has not given. At most 8 items; if a step or \
whole-plan scope is already sound, return an empty items array.",
    mode === "field" ? "Every item must name the single field in scope; remarks about other fields are discarded." : "",
  ].join("\n");

  const user = [
    `Pattern: ${pattern.id} @ ${pattern.version} — ${pick(pattern.title, lang)}`,
    pick(pattern.summary, lang),
    `When to use: ${pick(pattern.when_to_use, lang)}`,
    `Paper anchor: ${pattern.anchor}`,
    "",
    `Task: ${TASK[mode] || TASK.step}`,
    mode === "redteam" ? "Scope: the whole plan."
      : mode === "field" ? `Scope: one field (${fieldKey}) in step ${stepNo}.`
      : `Scope: step ${stepNo}.`,
    "",
    schemaBrief(pattern, lang),
    "",
    rulesBrief(pattern, lang),
    "",
    "Fields:",
    fields.map((f) => fieldLine(plan, f, lang)).join("\n"),
  ].join("\n");

  return { system, user, sent: fields.map((f) => f.key), mode, stepNo, fieldKey: mode === "field" ? fieldKey : null };
}

function tryParse(s) {
  try { return JSON.parse(s); } catch (err) { return undefined; }
}

// Models wrap JSON in prose, fences anywhere in the reply, trailing commas,
// or even double-encode the whole payload. Recover the payload instead of
// failing on the first stray character.
function extractJson(text) {
  const s = String(text || "").trim();
  if (!s) return { data: null, error: "empty" };
  const candidates = [s];
  for (const m of s.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)) candidates.push(m[1].trim());
  const start = s.search(/[{[]/);
  if (start >= 0) {
    const end = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
    if (end > start) candidates.push(s.slice(start, end + 1));
    if (start > 0) candidates.push(s.slice(start));
  }
  for (const c of candidates) {
    let data = tryParse(c);
    if (data === undefined && /,\s*[}\]]/.test(c)) data = tryParse(c.replace(/,\s*([}\]])/g, "$1"));
    if (typeof data === "string") data = tryParse(data);
    if (data && typeof data === "object") return { data, error: null };
  }
  return { data: null, error: "bad_json" };
}

function clip(s, n) {
  const v = String(s).trim();
  return v.length > n ? v.slice(0, n) : v;
}

// Validate a reply. Anything the pattern does not know about is dropped rather
// than rendered: a model must not be able to introduce a field, a rule or a
// metric by naming it.
export function parseAssist(text, pattern, { mode = "step", stepNo = 1, fieldKey = null } = {}) {
  const { data, error } = extractJson(text);
  if (error) return { items: [], error };
  let list = Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : null;
  if (!list && data && typeof data.items === "string") {
    const inner = tryParse(data.items);
    if (Array.isArray(inner)) list = inner;
  }
  if (!list) return { items: [], error: "bad_shape" };
  // Some models nest the whole payload inside a single item's text; unwrap it
  // so the designer sees proper remarks instead of one raw-JSON blob.
  if (list.length === 1 && list[0] && typeof list[0].text === "string") {
    const inner = tryParse(list[0].text.trim());
    const innerList = inner && Array.isArray(inner.items) ? inner.items : Array.isArray(inner) ? inner : null;
    if (innerList && innerList.length) list = innerList;
  }
  const known = fieldMap(pattern);
  const items = [];
  const seen = new Set();
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    if (mode === "field" && entry.field !== fieldKey) continue;
    const f = known.get(entry.field);
    if (!f) continue;
    const homeStep = pattern.blocks.find((b) => b.fields.some((x) => x.key === f.key)).step;
    // Recommendations are adoptable writes, so they must stay inside the step
    // the designer is looking at.
    if (mode === "recommend" && homeStep !== stepNo) continue;
    const body = typeof entry.text === "string" ? clip(entry.text, MAX_TEXT) : "";
    if (!body) continue;
    const kind = entry.kind === "issue" ? "issue" : entry.kind === "confirm" ? "confirm" : "note";
    const canWrite = f.widget === "text" || f.widget === "textarea"
      || (mode === "recommend" && f.widget === "select");
    let suggestion = kind !== "confirm" && canWrite && typeof entry.suggestion === "string" && entry.suggestion.trim()
      ? clip(entry.suggestion, MAX_SUGGESTION) : null;
    // A select recommendation is only adoptable when it names a real option.
    if (suggestion && f.widget === "select" && !(f.options || []).some((o) => o.value === suggestion)) suggestion = null;
    const dedupe = `${f.key}|${body}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    items.push({
      id: `A${items.length + 1}`,
      field: f.key,
      step: pattern.blocks.find((b) => b.fields.some((x) => x.key === f.key)).step,
      kind,
      text: body,
      suggestion,
      mustAck: kind === "issue" && entry.must_ack === true,
      mode, stepNo,
      ack: null,
      adopted: null,
    });
    if (items.length >= MAX_ITEMS) break;
  }
  return { items, error: null };
}

// The only thing the coach leaves behind in the plan: what the designer did
// about a remark. It lives outside values/unset/deferred, so the canonical form
// and therefore the fingerprint never see it.
export function assistTrace(item, action, { model, at, reason = "", value = null }) {
  const entry = {
    at, model, action,
    field: item.field,
    kind: item.kind,
    remark: item.text,
  };
  if (action === "ack") entry.reason = String(reason).trim();
  if (action === "adopt") { entry.origin = "assisted"; entry.value = value; }
  return entry;
}

export function assistTraceOf(plan) {
  return (plan.assist && Array.isArray(plan.assist.trace)) ? plan.assist.trace : [];
}

// Any OpenAI-compatible endpoint will do: a self-hosted gateway, a third-party
// provider, a local server. People paste a base URL, so accept one and complete
// the path rather than failing on a 404 at the first review.
export function assistEndpoint(url) {
  const s = String(url || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  return /\/chat\/completions$/.test(s) ? s : `${s}/chat/completions`;
}