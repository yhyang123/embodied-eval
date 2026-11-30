# Evaluation plan — Failure recovery

- Pattern: `recovery` @ `1.0.0`
- Status: draft — not locked (15/15)

> After a pre-defined fault, can the policy return to the task and finish inside a recovery window? Only trials that actually received the injection count; naturally occurring failures are reported as a separate observation.

## What this evaluation must support

After the scripted interruption the policy re-trays the returned item within 45 s without a violation or a takeover.

## Decisions

### 1. Question and contrast

| Field | Value | Note |
|---|---|---|
| Claim to support | After the scripted interruption the policy re-trays the returned item within 45 s without a violation or a takeover. | A recovery claim needs the fault type, the window and final completion; drop one and it degrades into "did not crash". |
| What a high score could hide | Recovery looks fine on the few trials that reach the trigger; an early stop during the window counted as success. | Selection bias means the weaker policy only meets easy failures and can end up with the higher recovery rate. |
| Fault injection design | At the third distinct item's first tray placement, pause only if the policy clock is at or below 195 s. Return that item to a preset spot, resume the clock and start a 45 s window. | The injection must be repeatable and equally hard, or recovery difficulty varies by trial. |

### 2. Resources and holdouts

| Field | Value | Note |
|---|---|---|
| Reuse, extend, or build | build | Public suites rarely ship standardized injections; extend and state the difference from the original. |
| Resource and version | Same station and 10 reserved layouts as the delivery plan; one fixed checkpoint. | The injection script is part of the resource; changing it changes the test. |
| No-fault control | included | Without a control you cannot see the cost of recovery; a low rate may just be a hard task. |

### 3. Execution and trial scoring

| Field | Value | Note |
|---|---|---|
| Recovery window | 45 s from resumption. Early termination inside the window fails recovery. | When the window starts changes the recovery rate; put it in the plan. |
| Retries and human intervention | One scripted interruption per recovery episode; a failed window is not retried. | The paper requires intervention to be separated from recovery, or "recovered" includes a human. |
| Recovery predicate | Re-traying the returned item within 45 s with no violation and no takeover during that window. | "Back on task" and "delivered" are different events; merging them inflates the score. |
| Reset rule | Reset to the same layout before each episode. | Shared state lets a later trial inherit an earlier interruption. |

### 4. Metrics and acceptance

| Field | Value | Note |
|---|---|---|
| Denominator | 30 recovery episodes (3 per layout). Injection coverage is reported over all 30; recovery only over injected episodes. | This is the paper's strongest requirement: the denominator must be trials that had the opportunity. |
| Components reported separately | recovery_success, recovery_time, final_completion, intervention, natural_failures | The five mean different things; any merge hides which link failed. |
| Recovery-success threshold | 80 | Keep it below the no-fault rate, or you are demanding lossless recovery. |

### 5. Check and lock

| Field | Value | Note |
|---|---|---|
| Dry run before locking | Rehearse an eligible and a late trigger on separate layouts; check the clock pause and the early-stop rule. | Computing recovery on trials where the injection never fired is the quietest kind of error. |
| Exclusion and replacement | Keep valid early stops in their scheduled condition; replace only invalid starts. | Replacing recovery failures deletes exactly the hardest cases. |

## Metrics

| Metric | Kind | Scope | Unit |
|---|---|---|---|
| Recovery success | `mean_bool` | `valid and injected and recovery_success / valid and injected` | % |
| Median recovery time | `median_value` | `valid and injected` | s |
| Final completion | `mean_bool` | `valid and injected and success / valid and injected` | % |
| Intervention among injected trials | `mean_bool` | `valid and injected and intervention / valid and injected` | % |

## Log checks

| Rule | Expected | Paper |
|---|---|---|
| `RC-L1` | No injected trials in the log; recovery has no denominator. | Table 10 row 6 |
| `RC-L2` | The log has natural failures but the plan does not report them separately; they must not merge with injected recovery. | Appendix B.2 |
| `RC-L3` | Some injections happened after the declared step; recovery difficulty changed. | — |

## Blocking issues

None.

6/6 checks passed.

## How to run this

```bash
# 1. write episodes.jsonl against log_schema.json, one row per trial
python3 -m sopstudio verify recovery.plan.json episodes.jsonl
```
