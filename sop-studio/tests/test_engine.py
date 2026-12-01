"""Engine tests: expression semantics, plan state machine, rules, metrics, export.

Run from the repository root:  python3 -m unittest discover -s tests -v
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sopstudio import expr, export, logs, metrics, patterns, plan as P, rules  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATTERNS = os.path.join(ROOT, "patterns")
EXAMPLES = os.path.join(ROOT, "examples")


def pat(name="basic_completion"):
    return patterns.load(os.path.join(PATTERNS, f"{name}.json"))


def decided(pattern):
    """A plan with every required field answered, so a lock is reachable."""
    p = P.new(pattern)
    for f in patterns.all_fields(pattern):
        if not f["required"]:
            continue
        w = f["widget"]
        if w == "number":
            value = 90
        elif w == "multi":
            value = [f["options"][0]["value"]]
        elif w == "select":
            value = f["options"][0]["value"]
        else:
            value = "decided for the test"
        P.set_value(p, pattern, f["key"], value)
    return p


class TestExpr(unittest.TestCase):
    def test_unset_sentinel_reads_as_no_value(self):
        self.assertEqual(expr.evaluate("unset(x)", {"x": "n/a"}), (True, []))
        self.assertEqual(expr.evaluate("set(x)", {"x": "n/a"}), (False, []))
        self.assertEqual(expr.evaluate("unset(x)", {"x": 3}), (False, []))
        self.assertEqual(expr.evaluate("set(x)", {"x": 3}), (True, []))

    def test_deferred_is_a_known_gap_not_an_accidental_one(self):
        value, missing = expr.evaluate("acceptance >= 90", {"acceptance": None}, ["acceptance"])
        self.assertFalse(value)
        self.assertEqual(missing, [])
        self.assertEqual(expr.evaluate("deferred(acceptance)", {}, ["acceptance"])[0], True)

    def test_absent_key_is_reported_missing(self):
        _, missing = expr.evaluate("threshold > 1", {})
        self.assertEqual(missing, ["threshold"])

    def test_boolean_and_membership(self):
        env = {"reports": ["safety", "intervention"], "n": 3}
        self.assertEqual(expr.evaluate('"safety" in reports and n >= 3', env)[0], True)
        self.assertEqual(expr.evaluate('not ("safety" in reports)', env)[0], False)

    def test_count_reads_the_counts_table(self):
        env = {"counts": {"valid": 10, "bad": 0}}
        self.assertEqual(expr.evaluate("count(bad) > 0", env)[0], False)
        self.assertEqual(expr.evaluate("count(valid) == 10", env)[0], True)

    def test_unknown_function_is_rejected(self):
        with self.assertRaises(expr.ExprError):
            expr.parse("frobnicate(1)")


class TestPlanState(unittest.TestCase):
    def setUp(self):
        self.pattern = pat()
        self.plan = P.new(self.pattern)
        self.key = patterns.all_fields(self.pattern)[0]["key"]

    def test_value_unset_deferred_are_mutually_exclusive(self):
        P.set_value(self.plan, self.pattern, self.key, "x")
        P.mark_unset(self.plan, self.pattern, self.key, "no such condition here")
        self.assertNotIn(self.key, self.plan["values"])
        self.assertIn(self.key, self.plan["unset"])
        P.mark_deferred(self.plan, self.pattern, self.key, "waiting on the lab")
        self.assertNotIn(self.key, self.plan["unset"])
        self.assertEqual(self.plan["deferred"][self.key], "waiting on the lab")
        P.set_value(self.plan, self.pattern, self.key, "y")
        self.assertNotIn(self.key, self.plan["deferred"])

    def test_blank_value_clears(self):
        P.set_value(self.plan, self.pattern, self.key, "x")
        P.set_value(self.plan, self.pattern, self.key, "   ")
        self.assertNotIn(self.key, self.plan["values"])

    def test_reasons_are_required(self):
        with self.assertRaises(P.PlanError):
            P.mark_unset(self.plan, self.pattern, self.key, "  ")
        with self.assertRaises(P.PlanError):
            P.mark_deferred(self.plan, self.pattern, self.key, "")

    def test_unset_counts_as_decided_deferred_does_not(self):
        p = decided(self.pattern)
        before = P.completeness(p, self.pattern)
        self.assertEqual(before["filled"], before["total"])
        P.mark_unset(p, self.pattern, self.key, "not applicable")
        self.assertEqual(P.completeness(p, self.pattern), before)
        P.mark_deferred(p, self.pattern, self.key, "still open")
        after = P.completeness(p, self.pattern)
        self.assertEqual(after["filled"], before["total"] - 1)

    def test_orphan_field_is_a_problem(self):
        p = decided(self.pattern)
        p["values"]["field_that_never_existed"] = 1
        problems = {x["problem"] for x in P.validate(p, self.pattern)}
        self.assertIn("orphan", problems)

    def test_unknown_field_is_refused(self):
        with self.assertRaises(P.PlanError):
            P.set_value(self.plan, self.pattern, "not_a_field", 1)


class TestLock(unittest.TestCase):
    def setUp(self):
        self.pattern = pat()
        self.key = patterns.all_fields(self.pattern)[0]["key"]

    def test_lock_refuses_undecided_required(self):
        with self.assertRaises(P.PlanError):
            P.lock(P.new(self.pattern), self.pattern)

    def test_lock_refuses_deferred(self):
        p = decided(self.pattern)
        P.mark_deferred(p, self.pattern, self.key, "open risk")
        with self.assertRaises(P.PlanError):
            P.lock(p, self.pattern)

    def test_hash_covers_content_not_the_lock_record(self):
        p = decided(self.pattern)
        before = P.fingerprint(p)
        P.lock(p, self.pattern, "first")
        self.assertEqual(p["locked"]["hash"], before)
        self.assertEqual(P.fingerprint(p), before)
        self.assertEqual(p["history"][-1]["event"], "lock")

    def test_locked_plan_is_read_only(self):
        p = decided(self.pattern)
        P.lock(p, self.pattern)
        with self.assertRaises(P.PlanError):
            P.set_value(p, self.pattern, self.key, "sneaky")

    def test_content_change_changes_the_hash(self):
        p = decided(self.pattern)
        before = P.fingerprint(p)
        P.set_value(p, self.pattern, self.key, "different")
        self.assertNotEqual(P.fingerprint(p), before)

    def test_migrate_keeps_the_old_hash_and_drops_orphans(self):
        p = decided(self.pattern)
        P.lock(p, self.pattern, "v1")
        old = p["locked"]["hash"]
        p["values"]["gone_field"] = 1
        nxt = P.migrate(p, self.pattern, "the pattern changed")
        self.assertIsNone(nxt["locked"])
        self.assertNotIn("gone_field", nxt["values"])
        self.assertEqual(nxt["history"][-1]["hash"], old)
        with self.assertRaises(P.PlanError):
            P.migrate(p, self.pattern, " ")


class TestRules(unittest.TestCase):
    def test_when_is_the_violation_condition(self):
        pattern = pat()
        p = P.new(pattern)
        before = {c["id"]: c["passed"] for c in rules.run_plan(p, pattern)}
        # BC-01 fires once the success predicate is explicitly marked n/a.
        P.mark_unset(p, pattern, "success_predicate", "no binary outcome here")
        after = {c["id"]: c["passed"] for c in rules.run_plan(p, pattern)}
        self.assertFalse(before["BC-01"])
        self.assertFalse(after["BC-01"])
        self.assertTrue(rules.plan_env(p)["success_predicate"] == "n/a")

    def test_a_decided_predicate_satisfies_the_rule(self):
        pattern = pat()
        p = P.new(pattern)
        P.set_value(p, pattern, "success_predicate", "the target object is in the bin")
        checks = {c["id"]: c["passed"] for c in rules.run_plan(p, pattern)}
        self.assertTrue(checks["BC-01"])

    def test_summarize_splits_errors_and_warnings(self):
        pattern = pat()
        s = rules.summarize(rules.run_plan(P.new(pattern), pattern))
        self.assertEqual(s["total"], s["passed"] + s["errors"] + s["warnings"])


class TestExamples(unittest.TestCase):
    """The shipped synthetic logs must keep producing the documented numbers."""

    CASES = {
        "ex1_sorting_pilot": (
            "instruction_grounding", 240,
            {"selection_accuracy": 93.33, "paired_correctness": 86.67,
             "full_success": 87.92, "side_gap": 1.67},
            {"IG-05": True, "IG-06": True, "IG-07": True},
        ),
        "ex2_bussing_delivery": (
            "efficiency_safety", 60,
            {"delivery_rate": 81.67, "median_time": 194.0, "mean_actions": 148.45,
             "safety_violations": 0, "intervention_rate": 5.0},
            {"ES-L1": True, "ES-L2": True, "ES-L3": True},
        ),
        "ex2_bussing_recovery": (
            "recovery", 30,
            {"recovery_success": 86.21, "recovery_time": 25.7,
             "final_completion": 86.21, "intervention_in_injected": 3.45},
            {"RC-L1": True, "RC-L2": True, "RC-L3": False},
        ),
    }

    def test_examples(self):
        for name, (pid, n, want_metrics, want_checks) in self.CASES.items():
            with self.subTest(example=name):
                p = P.load(os.path.join(EXAMPLES, f"{name}.plan.json"))
                pattern = patterns.load(os.path.join(PATTERNS, f"{pid}.json"))
                self.assertEqual(p["pattern"]["id"], pid)
                rows = logs.read(os.path.join(EXAMPLES, f"{name}.episodes.jsonl"))
                self.assertEqual(len(rows), n)
                got = {m["id"]: m["value"] for m in metrics.compute_all(pattern, rows)}
                for k, v in want_metrics.items():
                    self.assertEqual(got[k], v, k)
                checks = {c["id"]: c["passed"]
                          for c in rules.run_log(p, pattern, logs.counts(rows, pattern))}
                self.assertEqual(checks, want_checks)


class TestPatterns(unittest.TestCase):
    def test_every_shipped_pattern_validates(self):
        loaded = patterns.load_all(PATTERNS)
        self.assertGreaterEqual(len(loaded), 8)
        for pid, pattern in loaded.items():
            self.assertEqual(pid, pattern["id"])
            self.assertTrue(pattern["rules"])
            self.assertTrue(pattern["metrics"])

    def test_minor_addition_stays_compatible(self):
        pattern = pat()
        p = decided(pattern)
        P.lock(p, pattern)
        newer = json.loads(json.dumps(pattern))
        newer["version"] = "1.1.0"
        newer["blocks"][0]["fields"].append({
            "key": "extra_optional", "widget": "text", "required": False,
            "label": {"zh": "附加", "en": "Extra"},
        })
        d = patterns.differences(p, newer)
        self.assertTrue(d["compatible"])
        self.assertIn("extra_optional", d["added"])

    def test_new_required_field_breaks_compatibility(self):
        pattern = pat()
        p = decided(pattern)
        P.lock(p, pattern)
        newer = json.loads(json.dumps(pattern))
        newer["version"] = "2.0.0"
        newer["blocks"][0]["fields"].append({
            "key": "extra_required", "widget": "text", "required": True,
            "label": {"zh": "附加", "en": "Extra"},
        })
        d = patterns.differences(p, newer)
        self.assertFalse(d["compatible"])
        self.assertIn("extra_required", d["added_required"])


class TestExport(unittest.TestCase):
    def test_five_artifacts_and_their_shape(self):
        pattern = pat()
        p = decided(pattern)
        P.lock(p, pattern, "for the export test")
        with tempfile.TemporaryDirectory() as out:
            paths = export.all_artifacts(p, pattern, out, lang="zh")
            names = sorted(os.path.basename(x) for x in paths)
            self.assertEqual(names, sorted([
                f"{export.slug(p)}.plan.json", "EVAL_PLAN.md", "log_schema.json",
                "episodes.example.jsonl", "checks.json",
            ]))
            with open(os.path.join(out, "log_schema.json"), encoding="utf-8") as fh:
                schema = json.load(fh)
            self.assertEqual(schema["kind"], "sopstudio/log_schema")
            self.assertEqual(schema["file"], "episodes.jsonl")
            self.assertTrue(schema["required_fields"])
            with open(os.path.join(out, "episodes.example.jsonl"), encoding="utf-8") as fh:
                rows = [json.loads(line) for line in fh if line.strip()]
            self.assertEqual(len(rows), 2)
            for k in schema["required_fields"]:
                self.assertIn(k, rows[0])
            with open(os.path.join(out, "EVAL_PLAN.md"), encoding="utf-8") as fh:
                doc = fh.read()
            self.assertIn("已锁定", doc)
            self.assertIn(p["locked"]["hash"][:16], doc)
            with open(os.path.join(out, "checks.json"), encoding="utf-8") as fh:
                checks = json.load(fh)
            self.assertIn("summary", checks)

    def test_log_schema_is_language_aware(self):
        pattern = pat()
        p = P.new(pattern)
        zh = export.log_schema(p, pattern, "zh")
        en = export.log_schema(p, pattern, "en")
        self.assertEqual(list(zh["episode_fields"]), list(en["episode_fields"]))
        self.assertNotEqual(zh["metrics"][0]["label"], en["metrics"][0]["label"])


class TestCoachTrace(unittest.TestCase):
    """The optional model coach leaves a trace in the plan. It is a guest:
    it must not move the hash, the lock gate, or the deterministic artifacts."""

    def trace(self):
        return {"trace": [{
            "at": "2026-01-01T00:00:00+00:00", "model": "some-model",
            "action": "ack", "field": "claim", "kind": "issue",
            "remark": "the contrast is missing", "reason": "kept on purpose",
        }]}

    def test_trace_never_enters_the_fingerprint(self):
        pattern = pat()
        p = decided(pattern)
        before = P.fingerprint(p)
        p["assist"] = self.trace()
        self.assertEqual(P.fingerprint(p), before)
        P.lock(p, pattern, "with a coach trace")
        self.assertEqual(p["locked"]["hash"], before)

    def test_a_coach_trace_cannot_unlock_a_plan(self):
        pattern = pat()
        p = P.new(pattern)
        p["assist"] = self.trace()
        with self.assertRaises(P.PlanError):
            P.lock(p, pattern)

    def test_only_plan_json_carries_the_trace(self):
        pattern = pat()
        plain = decided(pattern)
        P.lock(plain, pattern, "same content")
        coached = json.loads(json.dumps(plain))
        coached["assist"] = self.trace()
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            export.all_artifacts(plain, pattern, a, lang="en")
            export.all_artifacts(coached, pattern, b, lang="en")
            for name in ("EVAL_PLAN.md", "log_schema.json", "checks.json",
                         "episodes.example.jsonl"):
                with open(os.path.join(a, name), encoding="utf-8") as fh:
                    left = fh.read()
                with open(os.path.join(b, name), encoding="utf-8") as fh:
                    right = fh.read()
                self.assertEqual(left, right, name)
            with open(os.path.join(b, f"{export.slug(coached)}.plan.json"),
                      encoding="utf-8") as fh:
                self.assertIn("assist", json.load(fh))


class TestEveryPatternRoundTrips(unittest.TestCase):
    """The extensibility claim: a pattern is data, so every shipped one must
    survive decide -> lock -> export -> read back its own example log."""

    def test_all_patterns_export_and_verify(self):
        for pid, pattern in patterns.load_all(PATTERNS).items():
            with self.subTest(pattern=pid):
                p = decided(pattern)
                P.lock(p, pattern, "roundtrip")
                with tempfile.TemporaryDirectory() as out:
                    export.all_artifacts(p, pattern, out, lang="zh")
                    rows = logs.read(os.path.join(out, "episodes.example.jsonl"))
                    self.assertEqual(len(rows), 2)
                    table = logs.counts(rows, pattern)
                    computed = metrics.compute_all(pattern, rows)
                    self.assertEqual(
                        sorted(m["id"] for m in computed),
                        sorted(m["id"] for m in pattern["metrics"]),
                    )
                    checks = rules.run_log(p, pattern, table)
                    self.assertEqual(
                        len(checks),
                        sum(1 for r in pattern["rules"] if r["stage"] == "log"),
                    )

    def test_a_fully_decided_plan_has_no_plan_errors(self):
        for pid, pattern in patterns.load_all(PATTERNS).items():
            with self.subTest(pattern=pid):
                p = decided(pattern)
                self.assertEqual(rules.summarize(rules.run_plan(p, pattern))["errors"], 0)
                c = P.completeness(p, pattern)
                self.assertEqual(c["filled"], c["total"])


class TestLogContract(unittest.TestCase):
    """A log that breaks the exported field contract must be reported, not
    silently measured."""

    def test_shipped_examples_satisfy_their_own_contract(self):
        for name in ("ex1_sorting_pilot", "ex2_bussing_delivery", "ex2_bussing_recovery"):
            with self.subTest(example=name):
                with open(os.path.join(EXAMPLES, f"{name}.plan.json"), encoding="utf-8") as fh:
                    pid = json.load(fh)["pattern"]["id"]
                rows = logs.read(os.path.join(EXAMPLES, f"{name}.episodes.jsonl"))
                self.assertEqual(logs.contract(rows, pat(pid)), [])

    def test_missing_wrong_type_and_out_of_enum_are_all_reported(self):
        pattern = pat("efficiency_safety")
        rows = logs.Rows([
            {"episode_id": "a", "success": True, "valid": True},
            {"episode_id": 7, "success": "yes", "valid": True},
            {"success": False, "valid": True},
        ])
        found = {(b["field"], b["problem"]): b for b in logs.contract(rows, pattern)}
        self.assertIn(("episode_id", "missing"), found)
        self.assertIn(("episode_id", "type"), found)
        self.assertIn(("success", "type"), found)
        self.assertEqual(found[("episode_id", "missing")]["lines"], [3])
        self.assertEqual(found[("episode_id", "type")]["expected"], "string")

    def test_optional_absent_field_is_not_a_violation(self):
        pattern = pat("efficiency_safety")
        optional = [k for k, v in pattern["log"]["episode_fields"].items()
                    if not v.get("required")]
        self.assertTrue(optional, "pattern should declare at least one optional field")
        rows = logs.read(os.path.join(EXAMPLES, "ex2_bussing_delivery.episodes.jsonl"))
        stripped = logs.Rows([{k: v for k, v in r.items() if k not in optional} for r in rows])
        self.assertEqual(logs.contract(stripped, pattern), [])

    def test_boolean_is_not_a_number(self):
        pattern = pat("efficiency_safety")
        numbers = [k for k, v in pattern["log"]["episode_fields"].items()
                   if v["type"] == "number"]
        self.assertTrue(numbers)
        rows = logs.read(os.path.join(EXAMPLES, "ex2_bussing_delivery.episodes.jsonl"))
        broken = logs.Rows([dict(r, **{numbers[0]: True}) for r in rows])
        problems = {(b["field"], b["problem"]) for b in logs.contract(broken, pattern)}
        self.assertIn((numbers[0], "type"), problems)


if __name__ == "__main__":
    unittest.main()