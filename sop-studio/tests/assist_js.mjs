// The coach layer's contract: what it may send, what it may accept back, and
// what it may never touch. Run with: node tests/assist_js.mjs
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { assistRequest, assistFields, parseAssist, assistTrace, assistTraceOf, assistEndpoint } from "../ui/assist.js";
import { sopBrief } from "../ui/sop.js";
import { runPlan } from "../ui/report.js";
import { fingerprint } from "../ui/hash.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const patterns = readdirSync(join(root, "patterns")).filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(root, "patterns", f), "utf8")));
const pat = patterns[0];
const fieldsOf = (p) => p.blocks.flatMap((b) => b.fields);
const stepOf = (p, key) => p.blocks.find((b) => b.fields.some((f) => f.key === key)).step;

let pass = 0;
const fails = [];
function ok(name, cond, detail = "") {
  if (cond) pass += 1;
  else fails.push(name + (detail ? ` — ${detail}` : ""));
}

const blank = () => ({
  kind: "sopstudio/plan", plan_version: 1,
  pattern: { id: pat.id, version: pat.version },
  note: "", values: {}, unset: [], deferred: {}, locked: null, history: [],
});

// A decided plan: one value per step, so scope tests have something to bite on.
function decided(p) {
  const plan = blank();
  plan.pattern = { id: p.id, version: p.version };
  for (const f of fieldsOf(p)) {
    if (f.widget === "select") plan.values[f.key] = f.options[0].value;
    else if (f.widget === "multi") plan.values[f.key] = [f.options[0].value];
    else if (f.widget === "number") plan.values[f.key] = 1;
    else plan.values[f.key] = `value of ${f.key}`;
  }
  return plan;
}

const first = fieldsOf(pat)[0];
const firstStep = stepOf(pat, first.key);
const lastStep = Math.max(...pat.blocks.map((b) => b.step));
const laterField = fieldsOf(pat).find((f) => stepOf(pat, f.key) > firstStep);
const textField = fieldsOf(pat).find((f) => f.widget === "textarea" || f.widget === "text");
const selectField = fieldsOf(pat).find((f) => f.widget === "select");

// ---------------------------------------------------------------- scope

{
  const plan = blank();
  const keys = assistFields(pat, plan, firstStep, "step").map((f) => f.key);
  ok("step scope stays inside the step", keys.every((k) => stepOf(pat, k) === firstStep));
  ok("undecided earlier fields are not sent", keys.length === pat.blocks
    .filter((b) => b.step === firstStep).flatMap((b) => b.fields).length);
}
{
  const plan = decided(pat);
  const keys = assistFields(pat, plan, lastStep, "step").map((f) => f.key);
  ok("decided earlier fields become context", keys.includes(first.key));
  ok("no field is sent twice", new Set(keys).size === keys.length);
  const all = assistFields(pat, plan, lastStep, "redteam").map((f) => f.key);
  ok("red team sees the whole plan", all.length === fieldsOf(pat).length);
}

// ------------------------------------------------------------- privacy

{
  const plan = decided(pat);
  // A log the workbench happens to hold must never travel with the request.
  plan.log = { rows: [{ episode_id: "SECRET-EPISODE-ROW", success: true }] };
  const req = assistRequest({ pattern: pat, plan, stepNo: lastStep, lang: "en", mode: "redteam" });
  const wire = JSON.stringify(req);
  ok("episode rows are never sent", !wire.includes("SECRET-EPISODE-ROW"));
  ok("only pattern field keys are sent",
    req.sent.every((k) => fieldsOf(pat).some((f) => f.key === k)));
  ok("the log schema is sent as names",
    Object.keys(pat.log.episode_fields).every((k) => req.user.includes(k)));
  ok("metric ids come from the pattern",
    pat.metrics.every((m) => req.user.includes(m.id)));
  ok("plan rules come from the pattern",
    pat.rules.filter((r) => r.stage === "plan").every((r) => req.user.includes(r.id)));
}
{
  const zh = assistRequest({ pattern: pat, plan: blank(), stepNo: firstStep, lang: "zh", mode: "step" });
  const en = assistRequest({ pattern: pat, plan: blank(), stepNo: firstStep, lang: "en", mode: "step" });
  ok("reply language follows the UI", zh.system.includes("Chinese") && en.system.includes("English"));
  ok("the coach is told it is not the judge", en.system.includes("never pass or fail"));
}
{
  // No pattern id, field key or metric name may be hardcoded in the coach.
  // Only distinctive identifiers are checked: a key like "claim" is also an
  // ordinary English word the prompt is allowed to use.
  const src = readFileSync(join(root, "ui", "assist.js"), "utf8");
  const names = new Set();
  for (const p of patterns) {
    names.add(p.id);
    for (const f of fieldsOf(p)) names.add(f.key);
    for (const m of p.metrics) names.add(m.id);
    for (const r of p.rules) names.add(r.id);
  }
  const leaked = [...names].filter((n) => /[_.]/.test(n) && src.includes(n));
  ok("assist.js hardcodes no pattern names", leaked.length === 0, leaked.join(", "));
}

// -------------------------------------------------------------- parsing

const reply = (items) => JSON.stringify({ items });
const item = (over = {}) => Object.assign(
  { field: textField.key, kind: "note", text: "make it observable", suggestion: null, must_ack: false }, over);

{
  const out = parseAssist(reply([item()]), pat, { mode: "step", stepNo: firstStep });
  ok("a well-formed reply parses", out.error === null && out.items.length === 1);
  ok("the item knows its step", out.items[0].step === stepOf(pat, textField.key));
  ok("nothing is adopted or acknowledged by default",
    out.items[0].adopted === null && out.items[0].ack === null);
}
{
  const fenced = "```json\n" + reply([item()]) + "\n```";
  ok("fenced JSON is accepted", parseAssist(fenced, pat).items.length === 1);
  ok("a bare array is accepted", parseAssist(JSON.stringify([item()]), pat).items.length === 1);
}
{
  ok("empty reply is reported", parseAssist("   ", pat).error === "empty");
  ok("broken JSON is reported", parseAssist("{not json", pat).error === "bad_json");
  ok("a reply without items is reported", parseAssist('{"verdict":"pass"}', pat).error === "bad_shape");
}
{
  const out = parseAssist(reply([
    item({ field: "a_field_the_pattern_does_not_have" }),
    item({ field: selectField.key, suggestion: "rewrite my select" }),
    item({ kind: "weird", text: "  " }),
    item({ kind: "issue", must_ack: true, text: "denominator drops failures" }),
  ]), pat);
  ok("unknown fields are dropped", out.items.every((i) => i.field !== "a_field_the_pattern_does_not_have"));
  ok("no suggestion for a non-text widget",
    out.items.filter((i) => i.field === selectField.key).every((i) => i.suggestion === null));
  ok("empty text is dropped", out.items.every((i) => i.text.length > 0));
  const issue = out.items.find((i) => i.kind === "issue");
  ok("issues keep must_ack", issue && issue.mustAck === true);
  ok("unknown kinds fall back to note", out.items.every((i) => ["note", "issue"].includes(i.kind)));
}
{
  const many = Array.from({ length: 20 }, (_, i) => item({ text: `remark ${i}` }));
  ok("at most eight remarks", parseAssist(reply(many), pat).items.length === 8);
  const twice = parseAssist(reply([item(), item()]), pat);
  ok("duplicates collapse", twice.items.length === 1);
  const long = parseAssist(reply([item({ text: "x".repeat(5000), suggestion: "y".repeat(5000) })]), pat);
  ok("long text is clipped", long.items[0].text.length <= 600 && long.items[0].suggestion.length <= 2000);
  ok("a model cannot invent a verdict field",
    !("passed" in parseAssist(reply([item()]), pat).items[0]));
}

// --------------------------------------------------------------- trace

{
  const it = parseAssist(reply([item({ kind: "issue", text: "watch the denominator" })]), pat).items[0];
  const ack = assistTrace(it, "ack", { model: "m1", at: "2026-01-01T00:00:00+00:00", reason: " kept on purpose " });
  ok("ack records the reason", ack.reason === "kept on purpose" && ack.action === "ack");
  ok("ack carries no value", !("value" in ack));
  const adopt = assistTrace(it, "adopt", { model: "m1", at: "t", value: "new wording" });
  ok("adopt is marked assisted", adopt.origin === "assisted" && adopt.value === "new wording");
  ok("trace entries name the model", ack.model === "m1" && adopt.model === "m1");
}
{
  ok("a plan without a trace reads as empty", assistTraceOf(blank()).length === 0);
  ok("a malformed trace reads as empty", assistTraceOf({ assist: { trace: "no" } }).length === 0);
}

// ------------------------------------------------- the judge is untouched

{
  const plan = decided(pat);
  const before = fingerprint(plan);
  plan.assist = { trace: [
    assistTrace(item(), "ack", { model: "m1", at: "t", reason: "considered" }),
    assistTrace(item(), "adopt", { model: "m1", at: "t", value: "wording" }),
  ] };
  ok("the trace never enters the fingerprint", fingerprint(plan) === before);
  const adopted = decided(pat);
  adopted.values[textField.key] = "a different wording";
  ok("adopting text does change the fingerprint", fingerprint(adopted) !== before);
}

// ------------------------------------------------- the coach knows the SOP

{
  const en = sopBrief("en", 3, "step");
  const zh = sopBrief("zh", 3, "step");
  ok("the briefing carries all five steps",
    ["Capability question", "Benchmark, assets", "Trial definition", "Metrics and acceptance", "Review and lock"]
      .every((s) => en.includes(s)));
  ok("the briefing is bilingual", zh.includes("能力问题与对照") && zh.includes("复核与锁定"));
  ok("the hard semantics travel with it",
    en.includes("never pre-filled") && en.includes("denominator keeps valid failures") &&
    zh.includes("永不预填") && zh.includes("分母保留有效失败"));
  ok("the coach is told how to coach", en.includes("How to coach") && en.includes("empty list is a good answer"));
  ok("the current step gets its focus", en.includes("Step 3 · Trial definition and log contract"));
  ok("the focus follows the step number", sopBrief("en", 1, "step").includes("Step 1 · Capability question"));
  ok("an out-of-range step still gets a focus", sopBrief("en", 99, "step").includes("Step 99"));
  const red = sopBrief("en", 3, "redteam");
  ok("red team walks the whole method", red.includes("Whole-plan red team") && !red.includes("Step 3 ·"));
  ok("the briefing is method knowledge, not pattern knowledge",
    assistRequest({ pattern: pat, plan: blank(), stepNo: 3, lang: "en" }).system ===
    assistRequest({ pattern: patterns[1], plan: blank(), stepNo: 3, lang: "en" }).system);
  const src = readFileSync(join(root, "ui", "sop.js"), "utf8");
  const names = new Set();
  for (const p of patterns) {
    names.add(p.id);
    for (const f of fieldsOf(p)) names.add(f.key);
    for (const m of p.metrics) names.add(m.id);
    for (const r of p.rules) names.add(r.id);
  }
  const leaked = [...names].filter((n) => /[_.]/.test(n) && src.includes(n));
  ok("sop.js hardcodes no pattern names", leaked.length === 0, leaked.join(", "));
}

// ------------------------------------------------------- custom endpoints

{
  ok("a full endpoint is left alone",
    assistEndpoint("https://api.openai.com/v1/chat/completions") === "https://api.openai.com/v1/chat/completions");
  ok("a base URL is completed", assistEndpoint("http://127.0.0.1:8000/v1") === "http://127.0.0.1:8000/v1/chat/completions");
  ok("trailing slashes and spaces are tolerated",
    assistEndpoint("  https://gateway.example.com/v1/  ") === "https://gateway.example.com/v1/chat/completions");
  ok("a bare host is completed", assistEndpoint("https://gateway.example.com") === "https://gateway.example.com/chat/completions");
  ok("an empty endpoint stays empty", assistEndpoint("   ") === "");
}

// ------------------------------------------------------- single field

{
  const plan = blank();
  const keys = assistFields(pat, plan, firstStep, "field", first.key).map((f) => f.key);
  ok("field scope always includes the asked field", keys.includes(first.key));
  ok("field scope stays inside the step", keys.every((k) => stepOf(pat, k) === firstStep));
  ok("undecided neighbours are not sent", keys.length === 1);
}
{
  const plan = decided(pat);
  const stepKeys = fieldsOf(pat).filter((f) => stepOf(pat, f.key) === firstStep).map((f) => f.key);
  const keys = assistFields(pat, plan, firstStep, "field", first.key).map((f) => f.key);
  ok("decided neighbours become context", stepKeys.every((k) => keys.includes(k)));
  ok("other steps stay out of a field call", keys.every((k) => stepOf(pat, k) === firstStep));
  const req = assistRequest({ pattern: pat, plan, stepNo: firstStep, lang: "en", mode: "field", fieldKey: first.key });
  ok("request carries the field key", req.fieldKey === first.key && req.user.includes(`one field (${first.key})`));
  ok("field task is single-field", req.user.includes("Comment only on the field in scope"));
  ok("field brief focuses the step", req.system.includes("Single-field check"));
  const zhReq = assistRequest({ pattern: pat, plan, stepNo: firstStep, lang: "zh", mode: "field", fieldKey: first.key });
  ok("field brief follows the language", zhReq.system.includes("单字段检查"));
  plan.log = { rows: [{ episode_id: "SECRET-FIELD-ROW" }] };
  const wire = JSON.stringify(assistRequest({ pattern: pat, plan, stepNo: firstStep, mode: "field", fieldKey: first.key }));
  ok("field call never sends episodes", !wire.includes("SECRET-FIELD-ROW"));
}
{
  const reply = JSON.stringify({ items: [
    { field: first.key, kind: "issue", text: "about the asked field", must_ack: true },
    { field: laterField.key, kind: "issue", text: "about another field" },
  ] });
  const out = parseAssist(reply, pat, { mode: "field", stepNo: firstStep, fieldKey: first.key });
  ok("field parse keeps only the asked field", out.items.length === 1 && out.items[0].field === first.key);
  const step = parseAssist(reply, pat, { mode: "step", stepNo: firstStep });
  ok("step parse is unchanged", step.items.length === 2);
}
{
  // The auto step-check is opt-in: default off, only an explicit saved true
  // turns it on, and navigation always happens before the coach runs.
  const src = readFileSync(join(root, "ui", "app.js"), "utf8");
  ok("auto validation defaults to off", /auto:\s*false/.test(src));
  ok("auto validation only loads an explicit true", src.includes("a.auto = saved.auto === true"));
  ok("next navigates before the coach runs",
    /goto\(S\.stepIndex \+ 1\);\s*\n\s*if \(auto\) runAssist\("step", null, \{ silent: true, stepNo: from \}\);/.test(src));
}

// ------------------------------------------------- confirmation, not forced rewrites

{
  const reply = JSON.stringify({ items: [
    { field: first.key, kind: "confirm", text: "the claim is falsifiable and scoped",
      suggestion: "should be dropped", must_ack: true },
  ] });
  const out = parseAssist(reply, pat, { mode: "field", stepNo: firstStep, fieldKey: first.key });
  ok("confirm kind is kept", out.items.length === 1 && out.items[0].kind === "confirm");
  ok("confirm carries no rewrite or ack", out.items[0].suggestion === null && out.items[0].mustAck === false);
  const req = assistRequest({ pattern: pat, plan: blank(), stepNo: firstStep, mode: "field", fieldKey: first.key });
  ok("contract offers confirm", req.system.includes('"confirm"'));
  ok("a sound field gets a confirmation", req.system.includes("one confirm item instead of silence"));
  ok("problems pair with reference suggestions", req.system.includes("pair the remark with a concrete reference suggestion"));
}

// ------------------------------------------------- tolerant reply parsing

{
  const good = { items: [{ field: first.key, kind: "note", text: "watch the scope" }] };
  const payload = JSON.stringify(good);
  ok("prose around a fence is tolerated",
    parseAssist(`Here is my review:\n\`\`\`json\n${payload}\n\`\`\`\nHope it helps.`, pat).items.length === 1);
  ok("prose around bare JSON is tolerated",
    parseAssist(`Sure! ${payload} Let me know if you need more.`, pat).items.length === 1);
  ok("trailing commas are tolerated",
    parseAssist('{"items":[{"field":"' + first.key + '","kind":"note","text":"watch",},],}', pat).items.length === 1);
  ok("double-encoded JSON is unwrapped", parseAssist(JSON.stringify(payload), pat).items.length === 1);
  const nested = JSON.stringify({ items: [{ field: first.key, kind: "issue", text: payload }] });
  ok("a payload nested in one text is unwrapped", parseAssist(nested, pat).items.length === 1);
  ok("garbage still fails cleanly", parseAssist("no json here at all", pat).error === "bad_json");
}

// ------------------------------------------------- two-column remark layout

{
  const src = readFileSync(join(root, "ui", "app.js"), "utf8");
  const css = readFileSync(join(root, "ui", "styles.css"), "utf8");
  ok("a remark with a rewrite renders verdict and reference side by side",
    src.includes("assist-cols") && src.includes("assist-col ref") && src.includes("assist-col verdict"));
  ok("coach reference text grows with its content", !css.includes("max-height: 160px"));
}

// ------------------------------------------------- recommendation mode

{
  const plan = decided(pat);
  const stepKeys = assistFields(pat, plan, firstStep, "step").map((f) => f.key);
  const recoKeys = assistFields(pat, plan, firstStep, "recommend").map((f) => f.key);
  ok("recommend scope equals step scope", JSON.stringify(recoKeys) === JSON.stringify(stepKeys));
  const req = assistRequest({ pattern: pat, plan, stepNo: firstStep, lang: "en", mode: "recommend" });
  ok("recommend task asks for candidates", req.user.includes("candidate decisions"));
  ok("recommend relaxes the free-text-only rule", req.system.includes("recommendation call"));
  ok("select candidates must name a listed option", req.system.includes("exactly one listed option value"));
  ok("recommend still never invents numbers", req.system.includes("Never invent thresholds, trial counts or budgets"));
  ok("the SOP brief carries the recommendation move", req.system.includes("Recommendation call"));
  const zhReq = assistRequest({ pattern: pat, plan, stepNo: firstStep, lang: "zh", mode: "recommend" });
  ok("the recommendation brief follows the language", zhReq.system.includes("推荐请求"));
}
{
  const step2 = stepOf(pat, selectField.key);
  const step2Text = fieldsOf(pat).find((f) => (f.widget === "text" || f.widget === "textarea") && stepOf(pat, f.key) === step2);
  const numField = fieldsOf(pat).find((f) => f.widget === "number");
  const items = [
    { field: selectField.key, kind: "note", text: "candidate decision", suggestion: selectField.options[0].value },
    { field: first.key, kind: "note", text: "another step", suggestion: "x" },
  ];
  if (step2Text) items.push({ field: step2Text.key, kind: "note", text: "candidate text", suggestion: "Suite X @ <pin the commit>" });
  const good = parseAssist(JSON.stringify({ items }), pat, { mode: "recommend", stepNo: step2 });
  ok("recommend keeps a listed select option",
    good.items.find((i) => i.field === selectField.key)?.suggestion === selectField.options[0].value);
  ok("recommend drops items outside the step", good.items.every((i) => i.step === step2));
  if (step2Text) ok("recommend keeps free-text candidates",
    good.items.find((i) => i.field === step2Text.key)?.suggestion === "Suite X @ <pin the commit>");
  const bad = parseAssist(JSON.stringify({ items: [
    { field: selectField.key, kind: "note", text: "bad", suggestion: "not_an_option" },
  ] }), pat, { mode: "recommend", stepNo: step2 });
  ok("an invented option loses its suggestion", bad.items.length === 1 && bad.items[0].suggestion === null);
  const stepParse = parseAssist(JSON.stringify({ items: [
    { field: selectField.key, kind: "note", text: "x", suggestion: selectField.options[0].value },
  ] }), pat, { mode: "step", stepNo: step2 });
  ok("step review still cannot write a select", stepParse.items[0].suggestion === null);
  const num = parseAssist(JSON.stringify({ items: [
    { field: numField.key, kind: "note", text: "x", suggestion: "0.9" },
  ] }), pat, { mode: "recommend", stepNo: stepOf(pat, numField.key) });
  ok("recommend never fills a number", num.items[0].suggestion === null);
}

// ------------------------------------------------- fill-in help popovers

{
  const missing = [];
  for (const p of patterns) for (const f of fieldsOf(p)) {
    const h = f.help;
    if (!(h && typeof h.zh === "string" && h.zh.trim() && typeof h.en === "string" && h.en.trim()))
      missing.push(`${p.id}/${f.key}`);
  }
  ok("every pattern field carries bilingual help", missing.length === 0, missing.join(", "));
  const src = readFileSync(join(root, "ui", "app.js"), "utf8");
  ok("every field title gets a help button", src.includes('data-help="${esc(key)}"') && src.includes("help-btn"));
  ok("the popover is assembled from pattern metadata", src.includes("p(f.help || f.why)") && src.includes("data-helppanel"));
  ok("recommend is reachable from the coach bar", src.includes('data-mode="recommend"'));
  ok("step 5 shows the assembled plan document", src.includes('id="fullPlan"') && src.includes("markdown(S.plan, pattern(), S.checks, S.lang)"));
  const req = assistRequest({ pattern: pat, plan: blank(), stepNo: firstStep, mode: "recommend" });
  ok("fill-in guidance travels with the field", req.user.includes("fill-in guidance:"));
}

// ------------------------------------------------- equal io columns, collapsible side

{
  const css = readFileSync(join(root, "ui", "styles.css"), "utf8");
  const html = readFileSync(join(root, "ui", "index.html"), "utf8");
  const src = readFileSync(join(root, "ui", "app.js"), "utf8");
  ok("io columns cannot be widened by content",
    css.includes(".io-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)"));
  ok("the side panel has a toggle button", html.includes('id="sideBtn"'));
  ok("a seam handle folds the panel on desktop", html.includes('id="sideHandle"') &&
    css.includes(".workbench.no-side .side-handle { right: 0; }"));
  ok("the topbar toggle is mobile-only", css.includes("@media (min-width: 1181px) { #sideBtn { display: none; } }"));
  ok("collapsing frees the column", css.includes(".workbench.no-side { grid-template-columns: minmax(0, 1fr); }"));
  ok("the collapsed panel is hidden on desktop", css.includes(".side.collapsed { display: none; }"));
  ok("the mobile drawer is never display-hidden", css.includes(".side.collapsed { display: flex; }"));
  ok("showing a tab re-opens the panel",
    /S\.sideOpen = true;\s*\n\s*document\.querySelector\("\.side"\)\.classList\.add\("open"\);\s*\n\s*applySide\(\);/.test(src));
}

// ------------------------- open resources, closed holdout policy

{
  const badRes = [], badPol = [], badRule = [], badLink = [];
  for (const p of patterns) {
    const fs = fieldsOf(p);
    const res = fs.find((f) => f.key === "resources");
    const pol = fs.find((f) => f.key === "holdout_policy");
    const dec = fs.find((f) => f.key === "holdout_rule");
    if (!(res && res.widget === "text" && Array.isArray(res.suggestions) &&
          res.suggestions.length >= 2 && res.suggestions.every((s) => typeof s === "string" && s.trim())))
      badRes.push(p.id);
    if (!(pol && pol.widget === "select" && pol.required === true &&
          pol.options[0].value === "none" && pol.options.length >= 2 &&
          pol.options.every((o) => o.label.zh && o.label.en)))
      badPol.push(p.id);
    if (!(dec && dec.widget === "textarea" && dec.required === false))
      badRule.push(p.id);
    const link = p.rules.find((r) => r.stage === "plan" && r.field === "holdout_rule" && r.level === "error");
    if (!(link && link.when.includes('holdout_policy != "none"') && link.when.includes("unset(holdout_rule)")))
      badLink.push(p.id);
  }
  ok("resources stay open text with suggestions", badRes.length === 0, badRes.join(", "));
  ok("the holdout policy is a closed bilingual select", badPol.length === 0, badPol.join(", "));
  ok("the declaration is optional free text", badRule.length === 0, badRule.join(", "));
  ok("every pattern links policy to declaration", badLink.length === 0, badLink.join(", "));
}
{
  const plan = blank();
  const pol = fieldsOf(pat).find((f) => f.key === "holdout_policy");
  const fires = () => runPlan(plan, pat).some((c) => c.field === "holdout_rule" && c.level === "error" && !c.passed);
  ok("an undecided policy does not fire the linkage", !fires());
  plan.values.holdout_policy = "none";
  ok("policy none never demands a declaration", !fires());
  plan.values.holdout_policy = pol.options[1].value;
  ok("a non-none policy demands the declaration", fires());
  plan.values.holdout_rule = "reserve the listed items before any tuning";
  ok("a written declaration clears the linkage", !fires());
}
{
  const src = readFileSync(join(root, "ui", "app.js"), "utf8");
  ok("suggestions render as a datalist on free text",
    src.includes('list="dl-${esc(key)}"') && src.includes("<datalist"));
  ok("the help popover marks suggestions as non-whitelist", src.includes('t("help_suggestions")'));
  ok("suggestions never reach the plan document",
    !readFileSync(join(root, "ui", "report.js"), "utf8").includes("suggestions"));
}

// ------------------------- resource reference layers (catalog + registry)

{
  const bi = (v) => v && typeof v.zh === "string" && v.zh.trim() &&
    typeof v.en === "string" && v.en.trim();
  const bad = [];
  for (const p of patterns) {
    const cat = p.resource_catalog;
    if (!(cat && fieldsOf(p).some((f) => f.key === cat.field) && bi(cat.note) &&
          Array.isArray(cat.entries) && cat.entries.length >= 3 && cat.entries.length <= 5 &&
          cat.entries.every((e) => bi(e.name) && bi(e.version) && bi(e.provides) && bi(e.gap) && bi(e.fill))))
      bad.push(p.id);
  }
  ok("every pattern carries a bilingual resource catalog", bad.length === 0, bad.join(", "));
}
{
  const cat = pat.resource_catalog;
  const req = assistRequest({ pattern: pat, plan: blank(), stepNo: stepOf(pat, cat.field), lang: "en", mode: "step" });
  const wire = JSON.stringify(req);
  ok("the catalog never travels with a coach request",
    !wire.includes("resource_catalog") &&
    cat.entries.every((e) => !wire.includes(e.provides.en) && !wire.includes(e.gap.en)));
  ok("the catalog never reaches the plan document",
    !readFileSync(join(root, "ui", "report.js"), "utf8").includes("resource_catalog"));
}
{
  const src = readFileSync(join(root, "ui", "app.js"), "utf8");
  const named = ["LIBERO", "CALVIN", "RoboCasa", "RoboTwin", "SIMPLER"].filter((n) => src.includes(n));
  ok("app.js hardcodes no catalog content", named.length === 0, named.join(", "));
  ok("the registry lives under its own storage key",
    src.includes('const RES_STORE = "sopstudio.resources.v1"'));
  ok("the draft store still holds only lang, step and plan",
    src.includes("JSON.stringify({ lang: S.lang, step: S.stepIndex, plan: S.plan })"));
  ok("filling is blocked on a locked or unset/deferred field",
    src.includes('locked() || ["unset", "deferred"].includes(stateOf(cat.field))'));
  ok("catalog fill goes through setValue like typing",
    src.includes("setValue(cat.field, p(cat.entries[Number(catBtn.dataset.cat)].fill))"));
  ok("registry fill composes name and version",
    src.includes("setValue(cat.field, it.version ? `${it.name} @ ${it.version}` : it.name)"));
}

if (fails.length) {
  console.error(`FAIL: ${fails.length}/${pass + fails.length}`);
  for (const f of fails) console.error("  " + f);
  process.exit(1);
}
console.log(`ok: ${pass}/${pass} coach-layer assertions pass`);