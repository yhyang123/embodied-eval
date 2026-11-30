# Evaluation plan — Delivery, efficiency and safety

- Pattern: `efficiency_safety` @ `1.0.0`
- Status: draft — not locked (15/15)

> The task may be simple; the difficulty is finishing inside a declared budget and safety constraint. Completion, cost, violations and intervention are reported separately rather than traded against each other in one weighted score.

## What this evaluation must support

The bimanual system clears six items from a restaurant table into the bus tray inside four minutes, unassisted, with no unsafe contact.

## Decisions

### 1. Question and contrast

| Field | Value | Note |
|---|---|---|
| Claim to support | The bimanual system clears six items from a restaurant table into the bus tray inside four minutes, unassisted, with no unsafe contact. | An efficiency claim carries its budget numbers, or "faster" has no reference. |
| What a high score could hide | A high raw clearing rate with frequent takeovers, or a human finishing the last item, reads as delivery. | Once the single score exists, no reader can recover which component was sacrificed. |
| Where the budget comes from | 240 s policy-time budget per episode. The scripted interruption fires only when the policy clock is at or below 195 s. | A budget fitted to your own results turns "barely passed" into "design target". |

### 2. Resources and holdouts

| Field | Value | Note |
|---|---|---|
| Reuse, extend, or build | build | Public suites usually do not record action counts or violations; state how the extension differs. |
| Resource and version | Intended robot on a mock restaurant station. 10 reserved layouts and placements, held before training and checkpoint selection. One fixed checkpoint, no online adaptation. | The patch and the logger are part of the resource; a new logger is a new dataset. |
| Is the baseline budget matched | matched | Two policies with different budgets cannot be compared on efficiency, only described. |

### 3. Execution and trial scoring

| Field | Value | Note |
|---|---|---|
| Budget limits | 240 s policy time per episode; stop immediately on a safety violation or a takeover. Contacts, force and duration limits are monitored. | The three budgets stop trials differently; say whether exhaustion fails the trial or truncates it. |
| Delivery predicate | All six items in the tray at the deadline with no violation and no takeover. | Counting arrival as delivery systematically inflates completion. |
| Safety violation predicate | Any monitored contact, force or duration breach is a safety violation, whether or not the task completes. | Violations are counts, not rates; merging them into success hides a single severe event. |
| How intervention counts | A takeover ends the episode and counts as a failure; it is counted, never scored as success. | The paper requires intervention not to vanish silently from the denominator or the timing. |

### 4. Metrics and acceptance

| Field | Value | Note |
|---|---|---|
| Denominator | 60 main episodes (6 per layout). 30 recovery episodes reported separately. Natural drops are never pooled into delivery. | Dropping intervened trials leaves efficiency measured only on the easy samples. |
| Components reported separately | delivery, time, violations, intervention | Six components do not collapse into one number; delivery and violations must stay readable. |
| Acceptance | Delivery at least 90%, zero safety violations, takeover at most 5%, all over the 60 main episodes. Recovery is diagnostic only. | Both conditions must hold together, which prevents choosing the favourable one afterwards. |

### 5. Check and lock

| Field | Value | Note |
|---|---|---|
| Dry run before locking | On separate layouts, rehearse an eligible and a late trigger; check clock pause, event logs and early-stop scoring. | When the violation logger is not wired up, every safety result is zero. |
| Exclusion and replacement | Keep valid early stops in their scheduled condition. Replace only invalid starts; a valid failure stays in the denominator. | Replacing timeouts deletes the budget constraint. |

## Metrics

| Metric | Kind | Scope | Unit |
|---|---|---|---|
| Delivery rate | `mean_bool` | `valid and success / valid` | % |
| Median completion time | `median_value` | `valid and success` | s |
| Mean action count | `mean_value` | `valid` | actions |
| Safety violations | `count` | `valid and safety_violation` | count |
| Intervention rate | `mean_bool` | `valid and intervention / valid` | % |

## Log checks

| Rule | Expected | Paper |
|---|---|---|
| `ES-L1` | No over-budget or timeout entries: either the budget never bound or the logger is not wired. Check the logger first. | Section 4.3 |
| `ES-L2` | Some trials were helped only after the budget ran out; they cannot count as autonomous delivery. | — |
| `ES-L3` | Some trials left the denominator; check each against the replacement rule. | — |

## Blocking issues

None.

5/5 checks passed.

## How to run this

```bash
# 1. write episodes.jsonl against log_schema.json, one row per trial
python3 -m sopstudio verify efficiency_safety.plan.json episodes.jsonl
```
