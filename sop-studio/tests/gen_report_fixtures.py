"""Generate expected artifacts from the Python implementation.

The browser cannot import Python, so ui/report.js is a port. A port is only
useful if it is exact: the workbench promises "what you preview is what
``sopstudio export`` writes". This script records the Python output for a set
of plans and languages into tests/report_fixtures.json; tests/report_js.mjs
replays the same calls through the JS port and compares strings.

Cases are chosen to cover every branch of the exporter:
  * a value, an unset field with a reason, a deferred field with a risk,
  * an unlocked plan and a locked one,
  * en and zh.

Run from the repository root:
    python3 tests/gen_report_fixtures.py
"""
from __future__ import annotations

import copy
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

from sopstudio import export, patterns, plan as plan_mod  # noqa: E402

EXAMPLES = [
    "ex1_sorting_pilot",
    "ex2_bussing_delivery",
    "ex2_bussing_recovery",
]


def _pattern_for(pdir: dict, plan: dict) -> dict:
    return pdir[plan["pattern"]["id"]]


def _with_states(plan: dict, pattern: dict) -> dict:
    """A copy that exercises the unset / deferred branches of the document."""
    out = copy.deepcopy(plan)
    optional = [f["key"] for f in patterns.all_fields(pattern) if not f["required"]]
    if optional:
        out["unset"] = sorted(optional[:1])
        out.setdefault("unset_reasons", {})[optional[0]] = "not applicable in this pilot"
    if len(optional) > 1:
        out["deferred"] = {optional[1]: "awaiting vendor confirmation"}
    return out


def _locked(plan: dict) -> dict:
    out = copy.deepcopy(plan)
    stamp = "2026-01-01T00:00:00+00:00"
    out["locked"] = {
        "at": stamp,
        "hash": plan_mod.fingerprint(out),
        "reason": "reviewed by two engineers",
        "pattern_version": out["pattern"]["version"],
    }
    out.setdefault("history", []).append(
        {"at": stamp, "event": "lock", "hash": out["locked"]["hash"],
         "reason": out["locked"]["reason"]})
    return out


def main() -> None:
    pdir = patterns.load_all(os.path.join(ROOT, "patterns"))
    cases = []
    for name in EXAMPLES:
        plan = plan_mod.load(os.path.join(ROOT, "examples", f"{name}.plan.json"))
        pattern = _pattern_for(pdir, plan)
        variants = [("plain", plan), ("states", _with_states(plan, pattern)),
                    ("locked", _locked(plan))]
        for vname, variant in variants:
            if variant is plan:
                variant = copy.deepcopy(plan)
            for lang in ("en", "zh"):
                cases.append({
                    "name": f"{name}/{vname}/{lang}",
                    "plan": variant,
                    "pattern": pattern,
                    "lang": lang,
                    "slug": export.slug(variant),
                    "log_schema": export.log_schema(variant, pattern, lang),
                    "example_rows": export.example_rows(variant, pattern, lang),
                    "markdown": export.markdown(variant, pattern, None, lang),
                    "checks": export.checks_json(variant, pattern),
                })
    payload = {"cases": cases}
    out = os.path.join(HERE, "report_fixtures.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(f"wrote {len(cases)} cases to {out}")


if __name__ == "__main__":
    main()
