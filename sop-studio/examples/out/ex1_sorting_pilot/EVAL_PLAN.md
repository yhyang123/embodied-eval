# Evaluation plan — Instruction grounding

- Pattern: `instruction_grounding` @ `1.0.0`
- Status: draft — not locked (17/17)

> Does the policy select the object the language names, rather than a position or a fixed preference? The core device is a paired contrast that changes only the named object.

## What this evaluation must support

The checkpoint selects the item the spoken command names in two-item, two-tote layouts, rather than favouring one side.

## Decisions

### 1. Question and contrast

| Field | Value | Note |
|---|---|---|
| Claim to support | The checkpoint selects the item the spoken command names in two-item, two-tote layouts, rather than favouring one side. | A narrow claim ("in the tested scenes") makes the scope of a pass explicit. |
| What a high score could hide | A fixed-left policy is right on 120 of 240 trials but on zero pairs; counting a nearby placement or a human-assisted finish as success hides a dropped item. | This is the reason the pattern exists. If it is fuzzy, the paired metric gets treated as decoration. |
| Contrast design | Both commands from the same layout; swap item positions across layouts; counterbalance command order across the 5 layouts. | Changing only the named object separates understanding from side or object preference. |

### 2. Resources and holdouts

| Field | Value | Note |
|---|---|---|
| Reuse, extend, or build | build | Most public suites return only final success. If first-grasp is not observable, you must extend or build. |
| Resource and version | Pilot station (amber bottle + second item, two totes). 12 item pairs x 5 layouts x 2 side assignments. One fixed checkpoint, no evaluation-time adaptation. | An extended result is reported separately unless equivalence is established. |
| Holdouts | Reserve eligible items and phrasings before pilot fine-tuning and keep them out of checkpoint selection. Prior pretraining exposure is unknown and is recorded as unknown, not as clean. | The paper requires unverifiable exposure be recorded as unknown rather than claimed as a clean split. |

### 3. Execution and trial scoring

| Field | Value | Note |
|---|---|---|
| Reset rule | Reset to the same layout before each trial. Check reachability and reset tolerances before a pair. | Layout drift makes the pair meaningless. |
| Horizon and stop condition | Until placement or a 30 s stop; no human intervention. | The stop point defines the window in which the first grasp is observed. |
| First-selection rule | First-grasp success means the first secured item matches the command; no grasp by the stop is incorrect. | It must be the first grasp; otherwise a corrected run hides the wrong initial choice. |
| Full-task success predicate | Placement success means the named item reaches the specified tote by the stop. | Full success is separate and never merged into selection. |

### 4. Metrics and acceptance

| Field | Value | Note |
|---|---|---|
| Pair rule | A pair passes only if both first grasps are correct. Passing pairs divided by 120. | Pairing is the cut that separates understanding from side bias; per-trial accuracy cannot. |
| Denominator | 120 trial pairs = 240 trials. Selection and placement successes divided by 240. First-grasp accuracy reported by target side (120 trials each) and by item; no weighted total. | The two denominators differ; mixing them inflates the paired rate. |
| Report by target side | yes | A fixed-side policy only becomes visible when sides are reported apart. |
| Paired-correctness threshold | 80 | The threshold must predate the run; the paper's 80% is only a starting example. |
| Maximum left/right first-grasp gap | 10 | Paired correctness alone is not enough; a small unbalanced sample can still hide a strong side bias. |

### 5. Check and lock

| Field | Value | Note |
|---|---|---|
| Dry run before locking | Dry-run separate layouts; check repeatable resets; confirm that left-only picks give one correct trial and zero passing pairs. | It is the only way to verify before the scored run that the metric actually detects side bias. |
| Exclusion and replacement | Replace only invalid starts using prespecified, unexposed reserves in the same stratum; valid failures stay in the denominator. | Replacing one trial in a pair breaks the pairing; replace whole pairs. |

## Metrics

| Metric | Kind | Scope | Unit |
|---|---|---|---|
| First-selection accuracy | `mean_bool` | `valid and first_selection_correct / valid` | % |
| Paired correctness | `mean_bool_pair` | `valid and first_selection_correct / pairs` | % |
| Full-task success | `mean_bool` | `valid and success / valid` | % |
| Left/right first-grasp gap | `group_gap` | `valid and first_selection_correct / valid` | pp |

## Log checks

| Rule | Expected | Paper |
|---|---|---|
| `IG-05` | The log has no pair_id; paired correctness cannot be recomputed. | Section 4.3 (change the logging, not the definition) |
| `IG-06` | Incomplete pairs exist (group size is not 2); those pairs cannot pass. | — |
| `IG-07` | Some trials lack target_side, so the left/right gap is incomplete. | — |

## Blocking issues

None.

4/4 checks passed.

## How to run this

```bash
# 1. write episodes.jsonl against log_schema.json, one row per trial
python3 -m sopstudio verify instruction_grounding.plan.json episodes.jsonl
```
