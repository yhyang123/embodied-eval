# Evaluation plan — Short single-goal completion

- Pattern: `basic_completion` @ `1.0.0`
- Status: **locked** (2026-12-01T08:28:04+00:00, First scored screen of checkpoint v3; the 80% bar was agreed with the deployment team before any scored run.)
- Plan hash: `3a808ab52e235f60…` (sha256 of the locked content)

> Under one clear goal and a fixed horizon, can the policy complete a single operation? A usability screen, not a capability diagnosis.

## What this evaluation must support

Policy checkpoint v3 (2026-11-20) can complete a single pick-and-place on the 10 LIBERO-Goal pick-and-place tasks: the target object ends inside the target container within the fixed horizon.

## Decisions

### 1. Question and contrast

| Field | Value | Note |
|---|---|---|
| Claim the evaluation must support | Policy checkpoint v3 (2026-11-20) can complete a single pick-and-place on the 10 LIBERO-Goal pick-and-place tasks: the target object ends inside the target container within the fixed horizon. | Without a claim there is no criterion for the task set or the metric, and the bar drifts after the fact. |
| What a high score could hide | Counting grasp-only, placement next to (not inside) the container, or a human-assisted finish as success; lucky easy starts inflating the rate. | This decides how strict the success predicate must be. If you cannot name the shortcut, the predicate is probably too loose. |

### 2. Resources and holdouts

| Field | Value | Note |
|---|---|---|
| Reuse, extend, or build | reuse | Reuse only when tasks, settings and outputs all suffice. If one observation is missing, extend or build instead of explaining it away later. |
| Resource and version | LIBERO @ commit 4f2a9c1, libero_goal split, 10-task pick-and-place subset (task list v1) | When the version floats, the same task names are not the same test at two points in time. |
| Holdout policy | none | Makes the holdout an explicit decision instead of a blank default. |
| Holdout declaration | *Not applicable* | Usability screen; the holdout policy is none, so nothing is reserved. |

### 3. Execution and trial scoring

| Field | Value | Note |
|---|---|---|
| Reset rule | Every episode resets independently to the task's official initial-state distribution; object poses stay within the published bounds. No state carries across episodes. | In a chain, "reaching step k" is not an independent trial. This capability needs independent resets or the rate is contaminated by chain structure. |
| Horizon and stop condition | 300 control steps or 60 s wall clock, whichever comes first; at the limit the trial ends and is judged on goal state. | Without a horizon the rate tracks patience, not capability. |
| Success predicate | The target object's center is inside the target container's volume and stays there for the last 10 consecutive steps; judged from logged object and container poses, no human review. | The predicate must be a checkable goal state, not "looks done". |
| Human intervention rule | forbidden | A task finished by a human is not an autonomous success. Declare the rule before the run. |

### 4. Metrics and acceptance

| Field | Value | Note |
|---|---|---|
| Denominator | All 100 scheduled episodes (10 tasks x 10 seeds) that passed the declared validity check; valid failures stay in. | Valid failures stay in the denominator; only invalid starts may be replaced. |
| Components reported separately | failure_reason, timeout, safety, intervention | Folding safety and intervention into a total makes human-completed runs look successful. |
| Acceptance threshold | 80 | The threshold must predate the run; setting it afterwards is fitting the bar to the result. |

### 5. Check and lock

| Field | Value | Note |
|---|---|---|
| Dry run before locking | Unscored rehearsal on 5 separate LIBERO-Goal scenes: 5 episodes exercising reset, log fields and scoring end to end; these runs stay out of the scored statistics. | A dry run is the cheap moment to find out the log does not contain the field you planned to count. |
| Exclusion and replacement rule | Replace only pre-declared invalid starts (object outside the published pose bounds, logger failure); replacements are logged. Valid failures are never replaced; anything else stays in the denominator. | Locking the replacement rule stops results that look wrong from changing the denominator. |

## Metrics

| Metric | Kind | Scope | Unit |
|---|---|---|---|
| Success rate | `mean_bool` | `valid and success / valid` | % |
| Intervention rate | `mean_bool` | `valid and intervention / valid` | % |
| Safety violations | `count` | `valid and safety_violation` | count |
| Timeout rate | `mean_bool` | `valid and timeout / valid` | % |

## Log checks

| Rule | Expected | Paper |
|---|---|---|
| `BC-L1` | No valid episodes in the log; no rate can be computed. | Section 3.5 |
| `BC-L2` | The log has interventions while the plan forbids them: those trials are not autonomous successes. | — |
| `BC-L3` | The log carries chain_id, but this pattern requires independent resets; reached steps in a chain are not independent trials. | Section 3.2 |

## Blocking issues

None.

6/6 checks passed.

## How to run this

```bash
# 1. write episodes.jsonl against log_schema.json, one row per trial
python3 -m sopstudio verify basic_completion.plan.json episodes.jsonl
```
