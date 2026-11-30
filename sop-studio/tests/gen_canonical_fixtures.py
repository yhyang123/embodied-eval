"""Generate canonical-form fixtures from the real Python implementation.

Run this when plan._canonical changes; the output is committed so `node
tests/canonical_js.mjs` can run with no Python present.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from sopstudio import patterns, plan as plan_mod  # noqa: E402

PDIR = os.path.join(os.path.dirname(HERE), "patterns")

cases = []


def add(name, plan):
    cases.append({
        "name": name,
        "plan": plan,
        "canonical": plan_mod._canonical(plan),
        "fingerprint": plan_mod.fingerprint(plan),
    })


def raw(values=None, unset=None, deferred=None, reasons=None, pid="basic_completion",
        version="1.0.0"):
    return {
        "pattern": {"id": pid, "version": version},
        "values": values or {},
        "unset": unset or [],
        "deferred": deferred or {},
        "unset_reasons": reasons or {},
    }


add("empty", raw())
add("values only", raw(values={"claim": "机器人能在 X 工位完成单件抓放。", "horizon": 3}))
add("unset with reason", raw(unset=["acceptance", "claim"],
                            reasons={"claim": "不适用于本任务", "acceptance": "沿用上游口径"}))
add("deferred", raw(deferred={"acceptance": "等基线跑完再定", "denominator": "口径待确认"}))
add("mixed", raw(
    values={"claim": "a\"b\\c\nline", "pair_rule": ["a", "b"], "flag": True, "rate": 1.5},
    unset=["acceptance"], reasons={"acceptance": "n/a here"},
    deferred={"denominator": "待定"},
))
add("deferred key order", raw(deferred={"z": "1", "a": "2", "m": "3"}))
add("unset sorted", raw(unset=["zz", "aa"], reasons={"zz": "Z", "aa": "A"}))
add("missing reason -> empty", raw(unset=["claim"]))
add("unicode emoji", raw(values={"claim": "完成率 ≥ 90%，含「引号」与 emoji 🤖"}))
add("numeric shapes", raw(values={"n": 0, "m": -3, "f": 0.25, "big": 1000000}))

for path in sorted(os.listdir(PDIR)):
    if not path.endswith(".json"):
        continue
    p = patterns.load(os.path.join(PDIR, path))
    pl = plan_mod.new(p, note="fixture")
    pl["values"] = {"claim": p["title"]["zh"]}
    add(f"pattern {p['id']}", pl)

out = os.path.join(HERE, "canonical_fixtures.json")
with open(out, "w", encoding="utf-8") as fh:
    json.dump(cases, fh, ensure_ascii=False, indent=1)
    fh.write("\n")
print(f"wrote {len(cases)} cases to {out}")
