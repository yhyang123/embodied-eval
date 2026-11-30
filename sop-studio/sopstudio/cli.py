"""Command line entry point: ``python3 -m sopstudio <command>``.

Every command is deliberately small and prints something a person can act on.
The UI does the same work through the same Python modules (or, in the browser,
through the mirrored JavaScript), so nothing here is CLI-only behaviour.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any

from . import export, logs, metrics, patterns, plan as plan_mod, rules

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DEFAULT_PATTERNS = os.path.join(ROOT, "patterns")


def _patterns_dir(args: argparse.Namespace) -> str:
    return getattr(args, "patterns", None) or DEFAULT_PATTERNS


def _load_pattern(args: argparse.Namespace, pattern_id: str) -> dict[str, Any]:
    allp = patterns.load_all(_patterns_dir(args))
    if pattern_id not in allp:
        raise SystemExit(f"unknown pattern {pattern_id!r}; available: "
                         + ", ".join(sorted(allp)))
    return allp[pattern_id]


def _plan_from(args: argparse.Namespace) -> tuple[dict[str, Any], dict[str, Any]]:
    plan = plan_mod.load(args.plan)
    pattern = _load_pattern(args, plan["pattern"]["id"])
    return plan, pattern


def _print_checks(checks: list[dict[str, Any]], lang: str = "en") -> None:
    s = rules.summarize(checks)
    for c in checks:
        if c["passed"]:
            continue
        tag = "error" if c["level"] == "error" else "warn"
        print(f"  [{tag}] {c['id']}: {rules.text(c['message'], lang)}")
        if c.get("why"):
            print(f"          why: {rules.text(c['why'], lang)}")
        if c.get("paper"):
            print(f"          see: {c['paper']}")
    print(f"  {s['passed']}/{s['total']} checks passed "
          f"({s['errors']} error, {s['warnings']} warn)")


# --------------------------------------------------------------------------


def _format_metric(m: dict[str, Any]) -> str:
    """One line per metric, formatted by kind so a dict never hits ``.2f``."""
    if not m["available"]:
        return f"{m['id']:<22} {'n/a':>10}   {m.get('note') or 'not computable'}"
    unit = m.get("unit") or ""
    # Symbols (%, s, pp) attach to the number; word units (count, actions) need a space.
    if unit.isalpha() and len(unit) > 2:
        unit = " " + unit
    value = m["value"]
    if isinstance(value, dict):
        body = "  ".join(f"{k}={v}" for k, v in value.items())
        return f"{m['id']:<22} {body}"
    if isinstance(value, float):
        text = f"{value:.2f}{unit}"
    else:
        text = f"{value}{unit}"
    denom = m.get("denom")
    tail = f"  n={denom}" if denom is not None else ""
    note = f"  ({m['note']})" if m.get("note") else ""
    return f"{m['id']:<22} {text:>10}{tail}{note}"


def cmd_patterns(args: argparse.Namespace) -> int:
    allp = patterns.load_all(_patterns_dir(args))
    for pid in sorted(allp):
        p = allp[pid]
        fields = patterns.all_fields(p)
        print(f"{pid:<22} {p['version']:<8} {len(fields):>2} fields  "
              f"{len(p['metrics'])} metrics  {p['title']['en']}")
    return 0


def cmd_init(args: argparse.Namespace) -> int:
    pattern = _load_pattern(args, args.pattern)
    plan = plan_mod.new(pattern, note=args.note or "")
    out = args.out or f"{export.slug(plan)}.plan.json"
    plan_mod.save(plan, out)
    print(f"wrote {out}")
    print(f"pattern {pattern['id']} @ {pattern['version']}, "
          f"{len(patterns.all_fields(pattern))} fields "
          f"({plan_mod.completeness(plan, pattern)['total']} required)")
    print("fill it with: python3 -m sopstudio set <plan> <field> <value>")
    return 0


def cmd_set(args: argparse.Namespace) -> int:
    plan, pattern = _plan_from(args)
    plan_mod.assert_unlocked(plan)
    value: Any = args.value
    if args.json:
        value = json.loads(args.value)
    elif value in ("true", "false"):
        value = value == "true"
    else:
        try:
            value = int(value)
        except ValueError:
            try:
                value = float(value)
            except ValueError:
                pass
    plan_mod.set_value(plan, pattern, args.field, value)
    plan_mod.save(plan, args.plan)
    problems = [p for p in plan_mod.validate(plan, pattern)
                if p["key"] == args.field]
    done = plan_mod.completeness(plan, pattern)
    print(f"{args.field} = {value!r}  ({done['filled']}/{done['total']} required decided)")
    for p in problems:
        print(f"  note: {p['problem']}")
    return 0


def cmd_unset(args: argparse.Namespace) -> int:
    plan, pattern = _plan_from(args)
    plan_mod.assert_unlocked(plan)
    plan_mod.mark_unset(plan, pattern, args.field, args.reason)
    plan_mod.save(plan, args.plan)
    print(f"{args.field} marked unset: {args.reason}")
    return 0


def cmd_defer(args: argparse.Namespace) -> int:
    plan, pattern = _plan_from(args)
    plan_mod.assert_unlocked(plan)
    plan_mod.mark_deferred(plan, pattern, args.field, args.reason)
    plan_mod.save(plan, args.plan)
    print(f"{args.field} deferred: {args.reason}")
    return 0


def cmd_check(args: argparse.Namespace) -> int:
    plan, pattern = _plan_from(args)
    print(f"{plan['pattern']['id']} @ {plan['pattern']['version']} "
          f"({'locked' if plan.get('locked') else 'draft'})")
    _print_checks(rules.run_plan(plan, pattern), args.lang)
    problems = plan_mod.validate(plan, pattern)
    if problems:
        print("  undecided:")
        for p in problems:
            print(f"    - {p['key']} ({p['problem']})")
    done = plan_mod.completeness(plan, pattern)
    print(f"  completeness: {done['filled']}/{done['total']}")
    if args.export:
        paths = export.all_artifacts(plan, pattern, args.export,
                                     lang=args.lang)
        print("  wrote:")
        for p in paths:
            print(f"    {p}")
    return 0


def cmd_lock(args: argparse.Namespace) -> int:
    plan, pattern = _plan_from(args)
    try:
        plan_mod.lock(plan, pattern, args.reason or "")
    except plan_mod.PlanError as exc:
        print(f"{exc}", file=sys.stderr)
        _print_checks(rules.run_plan(plan, pattern), args.lang)
        return 2
    plan_mod.save(plan, args.plan)
    print(f"locked {args.plan} at {plan['locked']['at']}")
    print(f"hash {plan['locked']['hash']}")
    if args.export:
        for p in export.all_artifacts(plan, pattern, args.export, lang=args.lang):
            print(f"  wrote {p}")
    return 0


def cmd_export(args: argparse.Namespace) -> int:
    plan, pattern = _plan_from(args)
    for p in export.all_artifacts(plan, pattern, args.out, lang=args.lang):
        print(f"wrote {p}")
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    plan, pattern = _plan_from(args)
    rows = logs.read(args.log)
    counts = logs.counts(rows, pattern)
    broken = logs.contract(rows, pattern)
    ok = True
    print(f"{len(rows)} episodes, pattern {pattern['id']} @ {pattern['version']}")
    if broken:
        print("\ncontract violations (log_schema.json is not satisfied)")
        for b in broken:
            lines = ",".join(str(n) for n in b["lines"])
            more = "…" if b["count"] > len(b["lines"]) else ""
            print(f"  {b['field']:<22} {b['problem']:<8} expected {b['expected']}"
                  f"  x{b['count']} (line {lines}{more})")
    print("\ncounts")
    for k, v in counts.items():
        print(f"  {k:<22} {v}")

    print("\nmetrics")
    results = metrics.compute_all(pattern, rows)
    for m in results:
        print(f"  {_format_metric(m)}")

    print("\nlog checks")
    checks = rules.run_log(plan, pattern, counts)
    _print_checks(checks, args.lang)
    s = rules.summarize(checks)
    ok = s["errors"] == 0 and not broken
    if args.json:
        body = {"counts": counts, "metrics": results, "contract": broken,
                "checks": [dict(c) for c in checks], "summary": s}
        print(json.dumps(body, ensure_ascii=False, indent=2))
    return 0 if ok else 1


def cmd_diff(args: argparse.Namespace) -> int:
    old = plan_mod.load(args.old)
    new = plan_mod.load(args.new)
    pattern = _load_pattern(args, new["pattern"]["id"])
    d = patterns.differences(new, pattern)
    print(f"pinned {d['pinned_version']} -> current {d['current_version']}"
          f" ({'compatible' if d['compatible'] else 'needs migration'})")
    if old.get("locked"):
        print(f"old hash {old['locked']['hash'][:16]}…")
    print("values changed:")
    changed = 0
    for key in sorted(set(old["values"]) | set(new["values"])):
        a, b = old["values"].get(key), new["values"].get(key)
        if a != b:
            changed += 1
            print(f"  {key}: {a!r} -> {b!r}")
    if not changed:
        print("  none")
    for key in sorted(set(old["deferred"]) | set(new["deferred"])):
        if old["deferred"].get(key) != new["deferred"].get(key):
            print(f"  deferred {key}: {old['deferred'].get(key)!r} -> "
                  f"{new['deferred'].get(key)!r}")
    for key in sorted(set(old.get("unset", [])) ^ set(new.get("unset", []))):
        side = "added" if key in new.get("unset", []) else "removed"
        print(f"  unset {side}: {key}")
    if d["added"] or d["removed"] or d["rules_added"] or d["rules_removed"]:
        print("pattern drift:")
        for k, v in d.items():
            if isinstance(v, list) and v:
                print(f"  {k}: {', '.join(v)}")
    return 0


def cmd_build(args: argparse.Namespace) -> int:
    from . import build
    out = build.build(_patterns_dir(args), args.out)
    print(f"wrote {out}")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        prog="sopstudio",
        description="Fill a capability pattern into a locked evaluation plan, "
                    "then verify the episodes that come back from it.",
    )
    ap.add_argument("--patterns", help="pattern directory (default: ./patterns)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("patterns", help="list patterns")
    p.set_defaults(func=cmd_patterns)

    p = sub.add_parser("init", help="create an empty plan from a pattern")
    p.add_argument("pattern")
    p.add_argument("-o", "--out")
    p.add_argument("--note")
    p.set_defaults(func=cmd_init)

    p = sub.add_parser("set", help="set one field")
    p.add_argument("plan")
    p.add_argument("field")
    p.add_argument("value")
    p.add_argument("--json", action="store_true", help="parse value as JSON (lists, numbers)")
    p.set_defaults(func=cmd_set)

    p = sub.add_parser("unset", help="field does not apply (reason required)")
    p.add_argument("plan")
    p.add_argument("field")
    p.add_argument("--reason", required=True)
    p.set_defaults(func=cmd_unset)

    p = sub.add_parser("defer", help="leave a known risk open (reason required)")
    p.add_argument("plan")
    p.add_argument("field")
    p.add_argument("--reason", required=True)
    p.set_defaults(func=cmd_defer)

    p = sub.add_parser("check", help="run plan checks and report completeness")
    p.add_argument("plan")
    p.add_argument("--export", metavar="DIR", help="also write the five artifacts")
    p.add_argument("--lang", default="en", choices=["en", "zh"])
    p.set_defaults(func=cmd_check)

    p = sub.add_parser("lock", help="freeze the plan")
    p.add_argument("plan")
    p.add_argument("--reason")
    p.add_argument("--export", metavar="DIR")
    p.add_argument("--lang", default="en", choices=["en", "zh"])
    p.set_defaults(func=cmd_lock)

    p = sub.add_parser("export", help="write plan, EVAL_PLAN.md, log_schema.json, examples, checks")
    p.add_argument("plan")
    p.add_argument("--out", required=True)
    p.add_argument("--lang", default="en", choices=["en", "zh"])
    p.set_defaults(func=cmd_export)

    p = sub.add_parser("verify", help="read episodes.jsonl and compute metrics")
    p.add_argument("plan")
    p.add_argument("log")
    p.add_argument("--json", action="store_true")
    p.add_argument("--lang", default="en", choices=["en", "zh"])
    p.set_defaults(func=cmd_verify)

    p = sub.add_parser("diff", help="compare two plans and report pattern drift")
    p.add_argument("old")
    p.add_argument("new")
    p.set_defaults(func=cmd_diff)

    p = sub.add_parser("build", help="build the offline single-file UI")
    p.add_argument("-o", "--out", default=os.path.join(ROOT, "dist", "sop-studio.html"))
    p.set_defaults(func=cmd_build)

    args = ap.parse_args(argv)
    try:
        return args.func(args)
    except ValueError as exc:  # PlanError / PatternError / LogError / ExprError
        print(f"error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
