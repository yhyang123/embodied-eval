[中文](README.md) | **English**

# SOP Studio

One of the tools in the paper companion repository — see the [project README](../README.md) for the paper's
three outputs and where this tool fits. SOP Studio implements the five-step SOP of §4.3.

Turn the design question "was this capability actually measured?" into an evaluation plan that is **lockable, recomputable, and verifiable**.

This is the engineering companion to the paper. The paper provides the evaluation design method (the five-step SOP, capability patterns, the log contract); **no real-robot experiments were executed**.
This repository turns that method into a usable tool and ships three **synthetic** example sets that demonstrate how to read the results.

## What it does — and what it does not do

It does three things, and only these three:

1. **Fill in decisions** — following the five-step SOP, break a capability question down into fields that must be answered, and answer each one or explicitly mark it not applicable / deferred.
2. **Produce the plan and the contract** — generate a reviewable design document, the log field contract the run operator must obey, the metric definitions, and the rule-check results.
3. **Verify a real log** — read back `episodes.jsonl`, first validate it against the field contract, then compute metrics and run log checks exactly per the definitions fixed in the plan.

**It does not do**: model inference, robot control, training, data collection, or LLM-based plan generation.
The tool neither runs your experiments nor draws your conclusions; it guarantees that "the definitions you stated" and "the numbers you computed" are the same thing.

## Up and running in 30 seconds

All you need is Python 3.10+, with **no third-party dependencies**.

```bash
cd sop-studio

# Visual workbench (recommended): build an offline single-file page, open it with a double-click
python3 -m sopstudio build
open dist/sop-studio.html          # macOS; on other systems just double-click the file

# Command line
python3 -m sopstudio patterns      # see which capability patterns exist
```

`dist/sop-studio.html` inlines all 8 capability patterns and the entire engine into one file — **works offline, no build chain, no backend**.
Metrics, documents, and hashes computed in the browser are byte-for-byte identical to the CLI (see "Tests and equivalence" below).

The workbench is a guided walk through the five steps, not a form dump. A horizontal five-step flow bar stays pinned at the top of the page: each node carries the step's inputs and outputs, its decided/required count, and a state mark (current / done / partly decided / blocked); click any node to jump there.
Only the current step is on screen. Its header shows "Step n of 5", an **Inputs** card (what the earlier steps already decided — click a row to go back to it) and an **Outputs** card (the fields this step must produce, with their state), followed by the decision cards (the "why we ask this" note, the reference range and the paper anchor live in each card's "?" help popover; the card face keeps only the input).
`Back` / `Next` in the bottom bar move one step at a time; step 5 adds a per-step review, then Export and Lock. The right column keeps three tabs (Checks / Artifacts / Verify log); an Assist tab appears only after the coach is configured. Drafts — including the step you are on — are saved automatically in the browser's local storage.

**One-click Chinese/English switch**: the `EN / 中文` button in the top-right switches the entire interface — pattern names, decision cards, check messages, tabs,
the bottom progress bar and the page title all follow, and the choice is stored locally so it persists across sessions. Exported artifacts use `--lang zh|en`;
the Artifacts tab follows the current interface language. This documentation also exists in both languages — use the link at the top to switch.

> **Strongly recommended: configure the LLM coach before you start filling things in.** It checks, field by field, whether your wording is rigorous (machine-checkable predicates, clean denominators, pre-declared acceptance lines) and can red-team the whole plan before locking — noticeably less rework. The coach only shapes what you write; it never judges and never enters the hash. Setup: [Optional: the model coach](#optional-the-model-coach-recommended-never-required). Everything works without it.

## Demo: one example through all five steps

A usability screen of "pick-and-place policy checkpoint v3 on the 10 LIBERO-Goal pick-and-place tasks" (`basic_completion` pattern),
walked from the capability question all the way to locking and export. The animations are screen recordings at roughly 2–2.5× speed, page content only; the original webm files and the artifacts exported in this run live in [`demo/`](demo/).

**Step 1 · Question and contrast** — write the claim the evaluation must support, and the mistake a high score could hide; the "?" help shows what to fill in, with an example.

![Step 1 · Question and contrast](demo/step1-question.gif)

**Step 2 · Resources and holdouts** — one-click fill of LIBERO from the public catalog, then pin the version by hand; a field that does not apply is explicitly marked n/a with a reason.

![Step 2 · Resources and holdouts](demo/step2-resources.gif)

**Step 3 · Execution and trial scoring** — independent resets, a fixed horizon, a machine-checkable success predicate, human intervention forbidden.

![Step 3 · Execution and trial scoring](demo/step3-execution.gif)

**Step 4 · Metrics and acceptance** — the denominator keeps valid failures, four components reported separately, the 80% bar fixed before any run.

![Step 4 · Metrics and acceptance](demo/step4-metrics.gif)

**Step 5 · Review and lock** — per-step review, then lock (sha256 recorded), export the five artifacts, feed the log back through the Verify tab to close the loop, and read the generated EVAL_PLAN.md.

![Step 5 · Review and lock](demo/step5-lock-export.gif)

### How to use the generated plan

- **EVAL_PLAN.md is the review document**: before any scored run, circulate it to collaborators / reviewers and confirm the decision table and the acceptance line row by row. Once locked it carries a sha256 — attach it to reports or papers as evidence that the criteria were not changed after the fact. In the studio, a "Download Markdown" button sits next to the plan preview in step 5.
- **Commit plan.json to version control**: it is the single re-importable source of truth. Any change goes through "Save as v2" with a written reason; the old hash stays in history, so two versions can be diffed at review time.
- **Hand log_schema.json + episodes.example.jsonl to whoever runs the trials**: scripts or humans collect logs against the field contract, one row per trial. The example rows are skeletons and must be replaced with real records.
- **Close the loop with verify after the run**: `python3 -m sopstudio verify xxx.plan.json episodes.jsonl`, or drop the log into the studio's Verify log tab — it checks the field contract first, then computes metrics and runs log checks against the plan's own definitions.
- **Wire checks.json into CI / diffs**: the rule outcomes are machine-readable and can gate a merge or a release.
- **Judge against the pre-declared bar**: compare the computed metrics with the acceptance line fixed in step 4. Denominator, success predicate and acceptance line are never adjusted after the fact; changing them means a v2 and a fresh review.

> **Tip: configure the model coach for better results.** Filling in the five steps is easy; writing them rigorously is not — is the success predicate machine-checkable, does the denominator quietly drop valid failures, was the acceptance line fixed before any run? While filling a field, click the "Coach" button beside it to have the model challenge the wording; use "Validate this step" when leaving a step, and run the red-team check before locking. It noticeably cuts rework. The coach only shapes what you write — the rule engine remains the only judge; setup is in [Optional: the model coach](#optional-the-model-coach-recommended-never-required).

## Five artifacts

`export` writes five files in one go; the UI's "Artifacts" tab offers the same five:

| File | Audience |
|---|---|
| `<pattern>.plan.json` | The plan itself: re-importable, diffable, version-controllable |
| `EVAL_PLAN.md` | The design document for review: decision table, metric definitions, open risks, execution notes |
| `log_schema.json` | The field contract for the run operator: which fields each episode must have, how counts are computed |
| `episodes.example.jsonl` | A two-line skeleton sample; fill it in the same shape and `verify` can read it |
| `checks.json` | Rule results, usable in CI and diffable against the previous version |

## Resource catalog and "My resources"

The "Resources and pinned versions" field in step 2 is a **declaration, not data**: what a suite provides as published, what this capability still lacks, and which commit you pin — all of it must be written by you.
So you don't have to look it up from scratch every time, two read-only reference layers sit beside the resources input:

- **Public resource catalog**: shipped with each capability pattern (`resource_catalog` in the pattern JSON), listing common suites with their version, "provides as-is" and "still missing here".
  "Fill name" only writes the name skeleton into the input — **you still pin the version yourself**, and the reuse / extend / build decision is likewise yours; the catalog never enters the plan or its hash.
- **My resources**: register what you already have (name required, version / commit / tag, a one-line note), edit or delete entries, and **any plan** can fill the name in with one click.
  Kept only in this browser's localStorage — never in plan.json, never in the sha256, and never sent to the coach.

Both layers only save you the looking-up and typing; they never decide for you. When a field is marked n/a / deferred, or the plan is locked, the fill buttons are disabled.
When you extend the tool with a new capability pattern, you can ship your own public catalog with it (see [Extending: adding or modifying a capability pattern](#extending-adding-or-modifying-a-capability-pattern)).

## Three examples, three ways to read them

The example logs are **synthetic data**, meant to demonstrate how the tool reads results; they do not represent any real-robot performance.
The numbers in the evaluation designs (budgets, trial counts, acceptance thresholds) come from Appendix B.1 / B.2 of the paper.

```bash
python3 -m sopstudio verify examples/ex1_sorting_pilot.plan.json \
    examples/ex1_sorting_pilot.episodes.jsonl --lang en
```

### Example 1 · Pass (`ex1_sorting_pilot`, instruction grounding)

240 episodes. `selection_accuracy 93.33%`, `paired_correctness 86.67%`, `full_success 87.92%`,
left–right gap `side_gap 1.67pp`, log checks 3/3 passed.

**How to read it**: paired correctness is the definition that captures "did it understand the instruction"; single-side success rates get inflated by position preference.
Read the two numbers together — only a small gap shows the capability is not just leaning on a favored side.

### Example 2 · Below target (`ex2_bussing_delivery`, efficiency & safety)

60 main episodes. `delivery_rate 81.67%`, `median_time 194.00s`, `mean_actions 148.45`,
`safety_violations 0`, `intervention_rate 5.00%`, log checks **3/3 passed**.

**How to read it**: all log checks passing ≠ acceptance passing. The acceptance thresholds written in the plan are "delivery rate ≥ 90%, zero safety violations, interventions ≤ 5%".
The tool reports the numbers; a human compares them against the thresholds: safety and interventions meet the bar, but delivery rate 81.67% < 90%, so **the verdict is below target**.
`median_time` has n=49, not 60 — it takes the median only over episodes that succeeded without timing out; the denominator is written in the metric definition, so do not divide it by 60.

### Example 3 · With warnings (`ex2_bussing_recovery`, perturbation recovery)

30 recovery episodes, of which 29 actually had a perturbation injected and 2 were injected too late.
`recovery_success 86.21%`, `recovery_time 25.70s`, `final_completion 86.21%`,
`intervention_in_injected 3.45%`, log checks **2/3**, with an `RC-L3` warning.

**How to read it**: a warning is not a failure. `RC-L3` says "2 injections were too late, leaving an insufficient recovery window",
so the recovery-rate denominator is 29, not 30. Recovery results are **diagnostic**; they must not be folded into the delivery rate as successes.

The complete artifacts for all three examples are already generated under `examples/out/<name>/`; open `EVAL_PLAN.md` directly to compare.
The examples are generated by `python3 examples/regen.py` (fixed random seed, reproducible). Replace `episodes.jsonl` with your own real log and
every command above works unchanged — that is the single step from the examples to your own experiments.

## Semantics that admit no ambiguity

- **Thresholds, trial counts, and budgets are never pre-filled.** The "reference" hint in a card's help popover (`default_hint`) is only the range of values used in the paper, not a default — fill it in and you are running someone else's experiment, not yours.
- **Empty / not applicable / deferred are three different things.** Empty = not yet decided; not applicable (unset) = decided that "this condition does not exist here", requires a reason, and counts as decided;
  deferred = a known risk that remains undecided, requires a reason, **blocks locking**, and is exported into the document as a risk list.
- **Locking is refused while required fields are undecided.** Locking is not saving; it means "I stand behind this plan."
- **Lock = content sha256 + read-only.** The hash covers only the decision content, not the lock record itself.
  To change anything you must save as v2: the old hash stays in `history`, and the reason for the change must be stated. In the UI, a "Save as v2 draft" button appears after locking.
- **Rules express violation conditions.** `when` being true = violation, `passed = not when`. Plan rules read decisions; log rules read counts.
- **The field contract is checked before metrics.** `verify` first validates the log against the field declarations in `log_schema.json`: missing required fields, type mismatches,
  and out-of-range enum values are each reported individually (field / problem / expected type / count / line numbers). If the contract is violated the exit code is 1,
  because any numbers computed at that point cannot be interpreted under this plan's definitions. Log-rule passes and contract passes are two separate things, reported separately.

**Every input carries its own help.** A small "?" sits at the top-right of each decision card's title;
clicking it shows what to fill in, an example, the options, the reference, why the decision exists and
the paper anchor — assembled entirely from the pattern JSON's `help` / `placeholder` / `options` /
`why` / `paper` metadata. No coach configuration needed.

## Optional: the model coach (recommended, never required)

The SOP is a framework; people will not always follow it exactly. The workbench ships an **optional**
coach layer: with your own model key it adds reminders, checks and candidate rewrites across the five
steps, so a designer can still land on the outcome the paper expects.

**Recommended, not required — and quiet about it.** While it is unconfigured there is no banner
and no badge, just a plain "Assist" button in the top bar.
The configuration entry is that button: endpoint, model, API key, plus a "Test connection" button.
Any OpenAI-compatible endpoint works — the official API, a third party, your own gateway or a local
server; a base URL ending at `/v1` is enough, `/chat/completions` is appended. Everything in the
workbench works without it.

**The split is hard: the engine is the judge, the model is the coach.**
The judge is the deterministic rule engine — it alone decides whether a plan can lock, and only decision
content enters the sha256. The coach only influences what a human writes. A model saying "looks fine"
never unlocks anything, and model output never enters the fingerprint.

Three permission levels, each demanding more of the user:

| Level | Surface | What lands in the plan |
| --- | --- | --- |
| `note` | one read-only hint under the field card | nothing |
| `issue` | a conflict listed in place or in the coach panel, with "Considered — write a reason" | the reason goes into `assist.trace` in `plan.json`; it **never blocks the lock** |
| `suggestion` | candidate replacement text | written only after clicking "Adopt"; the trace records `origin=assisted`, model name and time |

A remark that carries a reference rewrite reads in two halves: the verdict on the left, the
reference and its "Adopt" button on the right. Both columns share one height that follows the
content, and they stack back into a single column in narrow panels. Remarks without a reference
(including "sound" confirmations) stay single-column.

**How to use it: manual by default — fill a field, ask, confirm.**

- **Field level**: every decision card has a small "Coach" button in its top-right corner (always visible
  while the plan is unlocked; if the coach is not set up yet, clicking it opens the settings first). After filling an input or making a selection, click it: the
  coach sees only that field plus what the same step has already decided, and its remarks appear right
  under the card with the same three permission levels. Empty fields work too — the coach names the
  missing decision. Problems come paired with a concrete reference suggestion; an input that already
  meets the requirement gets an explicit "sound" confirmation instead of a forced rewrite.
  A field call replaces only that field's own earlier remarks, never the step review.
- **Step level**: "Validate this step's output" hands the whole step to the coach — complete, consistent,
  ready for the next step; results are listed in the coach panel.
- **Recommendations (all five steps)**: "Recommend this step" asks the coach for candidate decisions for
  the step's undecided or vague fields, grounded in the SOP principles, the earlier steps' decisions and
  the pattern's own examples. Step 2 benefits most: it can recommend reuse / extend / build, candidate
  resources and a holdout rule. These fields are **declarations, not data**: "Resources and pinned
  versions" is the reproducibility anchor (suite name + pinned commit / task-list version, hashed with
  the plan); "reuse as published" reuses a published suite's tasks, scenes, initial-state distribution
  and decision criteria; the holdout is a rule (what must not be tuned on, and when it freezes).
  Resource candidates are marked as candidates with the version left for you to pin; a select candidate
  must be one of the listed options; thresholds, trial counts and budgets are still never filled in.
  Every candidate says why it fits and what you still must confirm; it enters the plan only when you
  click Adopt, traced as `origin=assisted`, still outside the gate and the fingerprint.
- **Automatic (opt-in)**: settings carry an **off-by-default** "Validate automatically when leaving a step"
  toggle. When on, clicking Next validates the step you just left — but navigation happens first, results
  arrive later, and the coach never blocks or reverts it.
- Step 5 keeps the whole-plan red team before locking.

Four places it intervenes: step 1's claim / contrast / the mistake to keep visible; step 3's success
predicate, checked against fields the log actually carries; step 4's denominator versus the replacement
rule and the separately reported components; step 5's red team before locking.
Every prompt is derived from the pattern JSON (fields, `why`, `paper`, rules, log fields, metric
definitions), so a new capability pattern needs no change to the coach.

**The model reads the method before it reads the form.** A model that only sees fields will just polish
wording, so every system prompt opens with an SOP briefing (`ui/sop.js`): what each of the five steps is
for, the drift to watch for at each one (an unfalsifiable claim, a missing contrast, a predicate no logged
field can decide, a denominator dropping valid failures, components hidden behind a total, an acceptance
line copied from a convention), the eight semantics that admit no ambiguity, and how to coach (name one
field, prefer the smallest question, return nothing when the step is sound, never say "passes"). The
briefing follows the interface language and the current step, and can be read verbatim under the Assist
tab. It is method knowledge, not pattern knowledge: no capability, field or metric name appears in it.

Boundaries:

- **Off by default, recommended.** Set the endpoint (OpenAI-compatible chat completions), model and key under
  "Assist" in the top bar. The key lives in this browser's localStorage and **never in `plan.json`**.
- **Only form text** plus the pattern's field / rule / metric names are sent. **Episode logs are never sent.**
- With no key, no network, or a failing endpoint, the rest of the workbench behaves exactly as before.
- Replies are parsed against a JSON contract, tolerantly: prose around the JSON, code fences,
  trailing commas, double-encoded payloads and a whole payload nested in one remark's text are all
  recovered. Fields the pattern does not know are dropped; rewrites for non-text widgets are dropped in
  review / red-team calls, while recommendation calls additionally accept a listed select option; at
  most eight remarks. If a reply still cannot be parsed, the error line offers "Show the model's
  raw reply" so you can see exactly what the model returned.
- The five artifacts keep their content: `EVAL_PLAN.md`, `log_schema.json`, `episodes.example.jsonl`
  and `checks.json` are byte-identical; only `plan.json` gains an `assist.trace` key, which the
  fingerprint ignores.
- Once the plan is locked, the coach is read-only.

## Extending: adding or modifying a capability pattern

**Adding a capability = adding one `patterns/<id>.json`. No pattern name, field key, or metric name is hardcoded anywhere in the engine or the UI.**

```json
{
  "kind": "sopstudio/pattern",
  "id": "my_capability",
  "version": "1.0.0",
  "status": "stable",
  "title":   {"zh": "…", "en": "…"},
  "summary": {"zh": "…", "en": "…"},
  "anchor": "Table 10 row 2; Section 4.1; Appendix B.1",
  "blocks": [
    {"id": "scope", "step": 1, "title": {"zh": "问题与对照", "en": "…"},
     "fields": [
       {"key": "claim", "widget": "textarea", "required": true,
        "label": {"zh": "…", "en": "…"}, "why": {"zh": "为什么问这个", "en": "…"},
        "placeholder": {"zh": "…", "en": "…"}, "help": {"zh": "该填什么", "en": "…"}, "paper": "Section 4.3"}
     ]}
  ],
  "rules": [
    {"id": "MC-01", "stage": "plan", "level": "error", "field": "claim",
     "when": "unset(claim)",
     "message": {"zh": "…", "en": "…"}, "why": {"zh": "…", "en": "…"}, "paper": "Section 4.3"}
  ],
  "metrics": [
    {"id": "success", "kind": "mean_bool", "field": "success",
     "where": "valid", "denom": "valid", "unit": "%",
     "label": {"zh": "…", "en": "…"}}
  ],
  "log": {
    "episode_fields": {"episode_id": {"type": "string", "required": true,
                                      "desc": {"zh": "…", "en": "…"}}},
    "counts": {"valid": {"expr": "valid", "scope": "episode",
                         "desc": {"zh": "…", "en": "…"}}}
  }
}
```

- `widget`: `text` / `textarea` / `number` (may carry a `unit`) / `select` / `multi` (the latter two take `options: [{value,label}]`).
- `stage`: `plan` reads the decision environment (undecided fields read as `"n/a"`, deferred reads as `null`); `log` reads `counts`.
- Expressions support `and / or / not / in / == != > >= < <= + - * /`, `set(x)`, `unset(x)`, `deferred(x)`, `count(name)`.
  Unknown fields are recorded in `touched` and shown in the checks as "this rule has not been satisfied yet", rather than silently passing.
- `kind` options: `mean_bool`, `mean_bool_pair`, `mean_value`, `median_value`, `group_mean`, `group_gap`,
  `chain_all`, `value_counts`, `count`, `paired_gap`, `difference` (the last one uses `left` / `right` to reference two metrics already declared in the same pattern,
  resolved in declaration order; if either input is unavailable the result is "unavailable", not 0). The definitions (`where` / `denom` / `group`) live in the pattern, not in the code.

**Version rules** (computed by `patterns.differences`, reported by `diff`):

- Adding an **optional** field or changing copy → minor (`1.0.0 → 1.1.0`); old plans remain compatible.
- Adding a **required** field, removing a field, or changing a rule → major (`→ 2.0.0`); old plans need migration:
  `plan.migrate()` produces a v2 draft, keeps the old hash and the reason, and drops fields that no longer exist.
- A locked plan is validated against the version it pinned; the top of the UI flags "plan locked at an older version".

After making changes, run the tests once, then `python3 -m sopstudio build` to rebuild the page — the new pattern shows up in the UI automatically.
The tests include one hard constraint: `TestEveryPatternRoundTrips` walks **every** pattern under `patterns/` through
"fill all required fields → no plan errors → lock → export the five artifacts → read back its own example log → compute all metrics".
If a new pattern lacks rules or metrics, or its field declarations do not match its example log, this test fails outright.

## CLI reference

```bash
python3 -m sopstudio patterns                       # list capability patterns
python3 -m sopstudio init basic_completion -o my.plan.json --note "first pilot round"
python3 -m sopstudio set my.plan.json claim "…"     # --json accepts numbers/arrays
python3 -m sopstudio unset my.plan.json field --reason "this condition does not exist here"
python3 -m sopstudio defer my.plan.json field --reason "waiting for lab scheduling"
python3 -m sopstudio check my.plan.json             # completeness + rule checks
python3 -m sopstudio lock  my.plan.json --reason "review passed"
python3 -m sopstudio export my.plan.json --out out/ --lang en
python3 -m sopstudio verify my.plan.json episodes.jsonl --lang en   # --json for machine consumption
python3 -m sopstudio diff old.plan.json new.plan.json
python3 -m sopstudio build                          # rebuild the offline single-file UI
```

`verify` returns exit code 1 when the **field contract is violated** or any log check is at error level (warnings do not affect the exit code), so it can be wired straight into CI;
`lock` errors out and refuses if required fields are undecided or anything is still deferred.

## Tests and equivalence

```bash
python3 -m unittest discover -s tests -v   # 36 tests: expression semantics, state machine, locking, rules, metrics, field contract, export, version compatibility, coach trace leaves hash and gate alone
node tests/metrics_js.mjs                  # 26 tests: browser metrics / counts / field contract == Python (incl. 4 deliberately broken logs)
node tests/canonical_js.mjs                # 18 tests: canonicalization and sha256 == Python
node tests/report_js.mjs                   # 18 tests: the five artifacts == Python (bilingual zh/en)
node tests/assist_js.mjs                   # 128 tests: what the coach may send (incl. single-field and recommendation scopes), the SOP briefing, custom endpoints, accept and record, sound-field confirmation, tolerant reply parsing, the off-by-default auto check, bilingual per-field help, the assembled plan shown in step 5, equal-width io columns and the collapsible side panel, resource suggestions and the holdout-policy linkage, the resource reference catalog and the "my resources" registry (bilingual catalog, never in requests/docs/fingerprint, separate storage), and that the fingerprint never moves
```

The browser has no `crypto.subtle` (unavailable under `file://`), so `ui/hash.js` ships its own SHA-256;
`ui/expr.js`, `ui/compute.js`, and `ui/report.js` are line-by-line ports of the corresponding Python modules.
The three equivalence test suites guarantee that "a plan made in the browser" and "a plan made with the CLI" are the same thing.

## Layout

```
sopstudio/   Engine: expr / patterns / plan / rules / metrics / logs / export / cli / build
patterns/    8 capability patterns (declarative JSON; extensions touch only this directory)
ui/          Workbench source (vanilla ES modules, no build chain; sop.js is the method briefing, assist.js the optional coach)
examples/    Three synthetic example sets + pre-generated artifacts
demo/        Per-step screen recordings (webm), sped-up GIFs, and the artifacts of one full walkthrough
tests/       Python unit tests + three Python↔JS equivalence suites + the coach contract suite
dist/        Build output: the offline single-file workbench
```