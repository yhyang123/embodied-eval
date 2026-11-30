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
Only the current step is on screen. Its header shows "Step n of 5", an **Inputs** card (what the earlier steps already decided — click a row to go back to it) and an **Outputs** card (the fields this step must produce, with their state), followed by the decision cards (every field carries a "why we ask this" note and its paper reference).
`Back` / `Next` in the bottom bar move one step at a time; step 5 adds a per-step review, then Export and Lock. The right column keeps four tabs (Checks / Artifacts / Verify log / Pattern). Drafts — including the step you are on — are saved automatically in the browser's local storage.

**One-click Chinese/English switch**: the `EN / 中文` button in the top-right switches the entire interface — pattern names, decision cards, check messages, tabs,
the bottom progress bar and the page title all follow, and the choice is stored locally so it persists across sessions. Exported artifacts use `--lang zh|en`;
the Artifacts tab follows the current interface language. This documentation also exists in both languages — use the link at the top to switch.

## Five artifacts

`export` writes five files in one go; the UI's "Artifacts" tab offers the same five:

| File | Audience |
|---|---|
| `<pattern>.plan.json` | The plan itself: re-importable, diffable, version-controllable |
| `EVAL_PLAN.md` | The design document for review: decision table, metric definitions, open risks, execution notes |
| `log_schema.json` | The field contract for the run operator: which fields each episode must have, how counts are computed |
| `episodes.example.jsonl` | A two-line skeleton sample; fill it in the same shape and `verify` can read it |
| `checks.json` | Rule results, usable in CI and diffable against the previous version |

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

- **Thresholds, trial counts, and budgets are never pre-filled.** The "reference" hint on a card (`default_hint`) is only the range of values used in the paper, not a default — fill it in and you are running someone else's experiment, not yours.
- **Empty / not applicable / deferred are three different things.** Empty = not yet decided; not applicable (unset) = decided that "this condition does not exist here", requires a reason, and counts as decided;
  deferred = a known risk that remains undecided, requires a reason, **blocks locking**, and is exported into the document as a risk list.
- **Locking is refused while required fields are undecided.** Locking is not saving; it means "I stand behind this plan."
- **Lock = content sha256 + read-only.** The hash covers only the decision content, not the lock record itself.
  To change anything you must save as v2: the old hash stays in `history`, and the reason for the change must be stated. In the UI, a "Save as v2 draft" button appears after locking.
- **Rules express violation conditions.** `when` being true = violation, `passed = not when`. Plan rules read decisions; log rules read counts.
- **The field contract is checked before metrics.** `verify` first validates the log against the field declarations in `log_schema.json`: missing required fields, type mismatches,
  and out-of-range enum values are each reported individually (field / problem / expected type / count / line numbers). If the contract is violated the exit code is 1,
  because any numbers computed at that point cannot be interpreted under this plan's definitions. Log-rule passes and contract passes are two separate things, reported separately.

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
        "placeholder": {"zh": "…", "en": "…"}, "paper": "Section 4.3"}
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
python3 -m unittest discover -s tests -v   # 33 tests: expression semantics, state machine, locking, rules, metrics, field contract, export, version compatibility
node tests/metrics_js.mjs                  # 26 tests: browser metrics / counts / field contract == Python (incl. 4 deliberately broken logs)
node tests/canonical_js.mjs                # 18 tests: canonicalization and sha256 == Python
node tests/report_js.mjs                   # 18 tests: the five artifacts == Python (bilingual zh/en)
```

The browser has no `crypto.subtle` (unavailable under `file://`), so `ui/hash.js` ships its own SHA-256;
`ui/expr.js`, `ui/compute.js`, and `ui/report.js` are line-by-line ports of the corresponding Python modules.
The three equivalence test suites guarantee that "a plan made in the browser" and "a plan made with the CLI" are the same thing.

## Layout

```
sopstudio/   Engine: expr / patterns / plan / rules / metrics / logs / export / cli / build
patterns/    8 capability patterns (declarative JSON; extensions touch only this directory)
ui/          Workbench source (vanilla ES modules, no build chain)
examples/    Three synthetic example sets + pre-generated artifacts
tests/       Python unit tests + three Python↔JS equivalence suites
dist/        Build output: the offline single-file workbench
```