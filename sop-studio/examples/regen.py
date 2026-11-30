"""Regenerate the two worked examples from Appendix B.1 and B.2.

The plans below quote the design decisions stated in the paper's appendix:
quotas, stop conditions, the 80 % / 10 pp gate, the 240 s budget, the 195 s
trigger, the 45 s recovery window and the 90 % / 0 / 5 % acceptance rule.

The episode logs are *synthetic*: the appendix is a worked design, not an
executed experiment, so no real trials exist. The generator is seeded so the
files are reproducible, and every row follows the pattern's ``log`` schema.
Replace ``episodes.jsonl`` with your own rows and the same commands still work.
"""
from __future__ import annotations

import json
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

from sopstudio import patterns, plan as plan_mod  # noqa: E402

ALL = patterns.load_all(os.path.join(ROOT, "patterns"))


def make(pattern_id: str, note: str, values: dict) -> dict:
    pattern = ALL[pattern_id]
    plan = plan_mod.new(pattern, note=note)
    for key, value in values.items():
        plan_mod.set_value(plan, pattern, key, value)
    plan_mod.validate(plan, pattern)
    return plan


# --------------------------------------------------------------------------
# Example 1 — pharmacy-style sorting pilot (Appendix B.1)
# --------------------------------------------------------------------------

EX1 = make(
    "instruction_grounding",
    note="Appendix B.1, worked design. Thresholds and counts are the paper's "
         "illustrative starting values, to be re-fixed on site.",
    values={
        "claim": "The checkpoint selects the item the spoken command names in "
                 "two-item, two-tote layouts, rather than favouring one side.",
        "hidden_mistake": "A fixed-left policy is right on 120 of 240 trials "
                          "but on zero pairs; counting a nearby placement or a "
                          "human-assisted finish as success hides a dropped item.",
        "contrast_design": "Both commands from the same layout; swap item "
                           "positions across layouts; counterbalance command "
                           "order across the 5 layouts.",
        "resource_decision": "build",
        "resources": "Pilot station (amber bottle + second item, two totes). "
                     "12 item pairs x 5 layouts x 2 side assignments. One fixed "
                     "checkpoint, no evaluation-time adaptation.",
        "holdout_rule": "Reserve eligible items and phrasings before pilot "
                        "fine-tuning and keep them out of checkpoint selection. "
                        "Prior pretraining exposure is unknown and is recorded "
                        "as unknown, not as clean.",
        "reset_rule": "Reset to the same layout before each trial. Check "
                      "reachability and reset tolerances before a pair.",
        "horizon": "Until placement or a 30 s stop; no human intervention.",
        "first_selection_rule": "First-grasp success means the first secured "
                               "item matches the command; no grasp by the stop "
                               "is incorrect.",
        "success_predicate": "Placement success means the named item reaches "
                             "the specified tote by the stop.",
        "pair_rule": "A pair passes only if both first grasps are correct. "
                     "Passing pairs divided by 120.",
        "denominator": "120 trial pairs = 240 trials. Selection and placement "
                       "successes divided by 240. First-grasp accuracy reported "
                       "by target side (120 trials each) and by item; no "
                       "weighted total.",
        "side_balance_report": "yes",
        "acceptance": 80,
        "side_gap_max": 10,
        "dry_run": "Dry-run separate layouts; check repeatable resets; confirm "
                   "that left-only picks give one correct trial and zero "
                   "passing pairs.",
        "replacement_rule": "Replace only invalid starts using prespecified, "
                            "unexposed reserves in the same stratum; valid "
                            "failures stay in the denominator.",
    },
)


def ex1_rows(seed: int = 20261130) -> list[dict]:
    """240 trials = 12 item pairs x 5 layouts x 2 side assignments x 2 commands.

    A pair is either grounded (both first grasps correct) or not. Ungrounded
    pairs split their errors so the left/right gap stays inside the gate,
    which is what a policy without a hard side preference looks like.
    """
    rng = random.Random(seed)
    rows = []
    for layout in range(1, 6):
        for item in range(1, 13):
            for assign in ("A", "B"):
                pair_id = f"L{layout}-P{item:02d}-{assign}"
                grounded = rng.random() < 0.87
                # Ungrounded: which side does the policy favour?
                favour = rng.choice(["left", "right"])
                for side in ("left", "right"):
                    correct = grounded or (side != favour)
                    if grounded and rng.random() < 0.03:
                        correct = False  # a slip inside an otherwise grounded pair
                    placed = correct and rng.random() < 0.95
                    timeout = (not correct) and rng.random() < 0.35
                    rows.append({
                        "episode_id": f"ex1-{pair_id}-{side}",
                        "pair_id": pair_id,
                        "target_side": side,
                        "first_selection_correct": correct,
                        "success": bool(placed),
                        "valid": True,
                        "failure_reason": "" if placed else (
                            "timeout: no grasp before stop" if timeout
                            else "wrong first grasp" if not correct
                            else "dropped before the tote"),
                        "timeout": bool(timeout),
                        "intervention": False,
                    })
    return rows


# --------------------------------------------------------------------------
# Example 2a — restaurant bussing: delivery under constraints (B.2)
# --------------------------------------------------------------------------

EX2_DELIVERY = make(
    "efficiency_safety",
    note="Appendix B.2, qualification half. Recovery is a separate plan so the "
         "two rates are never pooled.",
    values={
        "claim": "The bimanual system clears six items from a restaurant table "
                 "into the bus tray inside four minutes, unassisted, with no "
                 "unsafe contact.",
        "hidden_mistake": "A high raw clearing rate with frequent takeovers, or "
                          "a human finishing the last item, reads as delivery.",
        "budget_source": "240 s policy-time budget per episode. The scripted "
                         "interruption fires only when the policy clock is at or "
                         "below 195 s.",
        "resource_decision": "build",
        "resources": "Intended robot on a mock restaurant station. 10 reserved "
                     "layouts and placements, held before training and "
                     "checkpoint selection. One fixed checkpoint, no online "
                     "adaptation.",
        "matched_budget": "matched",
        "budget_limits": "240 s policy time per episode; stop immediately on a "
                         "safety violation or a takeover. Contacts, force and "
                         "duration limits are monitored.",
        "delivery_predicate": "All six items in the tray at the deadline with no "
                              "violation and no takeover.",
        "safety_predicate": "Any monitored contact, force or duration breach is "
                            "a safety violation, whether or not the task "
                            "completes.",
        "intervention_policy": "A takeover ends the episode and counts as a "
                               "failure; it is counted, never scored as success.",
        "denominator": "60 main episodes (6 per layout). 30 recovery episodes "
                       "reported separately. Natural drops are never pooled "
                       "into delivery.",
        "component_reports": ["delivery", "time", "violations", "intervention"],
        "acceptance": "Delivery at least 90%, zero safety violations, takeover "
                      "at most 5%, all over the 60 main episodes. Recovery is "
                      "diagnostic only.",
        "dry_run": "On separate layouts, rehearse an eligible and a late "
                   "trigger; check clock pause, event logs and early-stop "
                   "scoring.",
        "replacement_rule": "Keep valid early stops in their scheduled "
                            "condition. Replace only invalid starts; a valid "
                            "failure stays in the denominator.",
    },
)


def ex2_delivery_rows(seed: int = 20261130) -> list[dict]:
    """60 main episodes: 10 layouts x 6, nothing injected."""
    rng = random.Random(seed + 1)
    rows = []
    for layout in range(1, 11):
        for i in range(1, 7):
            takeover = rng.random() < 0.03
            violation = False
            timed_out = (not takeover) and rng.random() < 0.05
            success = (not takeover) and (not timed_out) and rng.random() < 0.95
            duration = round(150 + rng.random() * 85, 1) if not timed_out else 240.0
            rows.append({
                "episode_id": f"ex2-main-L{layout:02d}-{i:02d}",
                "valid": True,
                "success": bool(success),
                "duration_s": duration,
                "actions": int(90 + rng.random() * 110),
                "safety_violation": violation,
                "intervention": takeover,
                "over_budget": timed_out,
                "timeout": timed_out,
                "intervention_after_budget": takeover and timed_out,
                "removed_trial": False,
                "failure_reason": "" if success else (
                    "takeover at 232 s" if takeover else "budget exhausted"),
            })
    return rows


# --------------------------------------------------------------------------
# Example 2b — restaurant bussing: scripted recovery (B.2)
# --------------------------------------------------------------------------

EX2_RECOVERY = make(
    "recovery",
    note="Appendix B.2, recovery half: 3 per layout, injected at the paper's "
         "trigger, scored in a 45 s window.",
    values={
        "claim": "After the scripted interruption the policy re-trays the "
                 "returned item within 45 s without a violation or a takeover.",
        "hidden_mistake": "Recovery looks fine on the few trials that reach the "
                          "trigger; an early stop during the window counted as "
                          "success.",
        "injection_design": "At the third distinct item's first tray placement, "
                            "pause only if the policy clock is at or below "
                            "195 s. Return that item to a preset spot, resume "
                            "the clock and start a 45 s window.",
        "resource_decision": "build",
        "resources": "Same station and 10 reserved layouts as the delivery "
                     "plan; one fixed checkpoint.",
        "control_condition": "included",
        "recovery_window": "45 s from resumption. Early termination inside the "
                           "window fails recovery.",
        "retry_policy": "One scripted interruption per recovery episode; a "
                        "failed window is not retried.",
        "success_predicate": "Re-traying the returned item within 45 s with no "
                             "violation and no takeover during that window.",
        "reset_rule": "Reset to the same layout before each episode.",
        "denominator": "30 recovery episodes (3 per layout). Injection coverage "
                       "is reported over all 30; recovery only over injected "
                       "episodes.",
        "component_reports": ["recovery_success", "recovery_time",
                              "final_completion", "intervention",
                              "natural_failures"],
        "acceptance": 80,
        "dry_run": "Rehearse an eligible and a late trigger on separate "
                   "layouts; check the clock pause and the early-stop rule.",
        "replacement_rule": "Keep valid early stops in their scheduled "
                            "condition; replace only invalid starts.",
    },
)


def ex2_recovery_rows(seed: int = 20261130) -> list[dict]:
    """30 recovery episodes: 10 layouts x 3, 27 injected at the trigger."""
    rng = random.Random(seed + 2)
    rows = []
    late_left = 2
    for layout in range(1, 11):
        for i in range(1, 4):
            injected = not (layout == 10 and i == 3)  # one ineligible layout slot
            late = injected and late_left > 0 and rng.random() < 0.25
            if late:
                late_left -= 1
            recovered = injected and rng.random() < 0.85
            rec_time = round(12 + rng.random() * 30, 1) if recovered else None
            takeover = injected and (not recovered) and rng.random() < 0.4
            rows.append({
                "episode_id": f"ex2-rec-L{layout:02d}-{i:02d}",
                "valid": True,
                "injected": bool(injected),
                "recovery_success": bool(recovered),
                "recovery_time_s": rec_time,
                "success": bool(recovered),
                "intervention": bool(takeover),
                "natural_failure": False,
                "late_injection": bool(late),
                "failure_reason": "" if recovered else (
                    "window elapsed" if injected else "not injected: clock > 195 s"),
            })
    return rows


# --------------------------------------------------------------------------

def write_jsonl(path: str, rows: list[dict]) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")


def main() -> None:
    out = HERE
    pairs = [
        ("ex1_sorting_pilot", EX1, ex1_rows()),
        ("ex2_bussing_delivery", EX2_DELIVERY, ex2_delivery_rows()),
        ("ex2_bussing_recovery", EX2_RECOVERY, ex2_recovery_rows()),
    ]
    for name, plan, rows in pairs:
        plan_mod.save(plan, os.path.join(out, f"{name}.plan.json"))
        write_jsonl(os.path.join(out, f"{name}.episodes.jsonl"), rows)
        print(f"{name}: {len(rows)} episodes")


if __name__ == "__main__":
    main()
