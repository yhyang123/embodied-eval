"""Plans: a user's filled-in instantiation of a pattern.

A plan stores three kinds of state per field:

* ``values``   - an actual value,
* ``unset``    - an explicit "this does not apply here" with a reason,
* ``deferred`` - "I do not know yet", with the risk it creates.

The distinction matters. An empty field is not a decision; ``unset`` is a
decision that a field does not apply, and ``deferred`` is a decision to carry
a known risk. Only ``values`` and ``unset`` can be locked. Locking computes a
sha256 over the normalised plan and pins the pattern version, so a locked plan
means the same thing forever, even if the pattern file later evolves.
"""
from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timezone
from typing import Any

from . import patterns as patterns_mod

__all__ = [
    "PlanError",
    "new",
    "set_value",
    "mark_unset",
    "mark_deferred",
    "clear",
    "validate",
    "completeness",
    "fingerprint",
    "lock",
    "is_locked",
    "assert_unlocked",
    "load",
    "save",
    "migrate",
]

STATES = ("values", "unset", "deferred")


class PlanError(ValueError):
    """Raised when a plan is malformed or a locked plan is edited."""


def new(pattern: dict[str, Any], note: str = "") -> dict[str, Any]:
    return {
        "kind": "sopstudio/plan",
        "plan_version": 1,
        "pattern": {
            "id": pattern["id"],
            "version": pattern["version"],
            "title": pattern["title"],
            "rules": [
                {"id": r["id"], "stage": r["stage"], "level": r["level"], "when": r["when"]}
                for r in pattern["rules"]
            ],
        },
        "note": note,
        "values": {},
        "unset": [],
        "deferred": {},
        "locked": None,
        "history": [],
    }


def _check_field(pattern: dict[str, Any], key: str) -> dict[str, Any]:
    fields = patterns_mod.field_map(pattern)
    if key not in fields:
        raise PlanError(f"unknown field {key!r} for pattern {pattern['id']}")
    return fields[key]


def set_value(plan: dict[str, Any], pattern: dict[str, Any], key: str, value: Any) -> dict[str, Any]:
    assert_unlocked(plan)
    f = _check_field(pattern, key)
    if value is None or (isinstance(value, str) and not value.strip()) or value == []:
        return clear(plan, key)
    if f["widget"] == "number" and not isinstance(value, (int, float)):
        raise PlanError(f"{key} expects a number")
    if f["widget"] == "multi" and not isinstance(value, list):
        raise PlanError(f"{key} expects a list")
    if f["widget"] == "select":
        allowed = {o["value"] for o in f.get("options", [])}
        if value not in allowed:
            raise PlanError(f"{key}: {value!r} is not one of {sorted(allowed)}")
    plan["values"][key] = value
    if key in plan["unset"]:
        plan["unset"].remove(key)
    plan["deferred"].pop(key, None)
    return plan


def mark_unset(plan: dict[str, Any], pattern: dict[str, Any], key: str, reason: str) -> dict[str, Any]:
    assert_unlocked(plan)
    _check_field(pattern, key)
    if not reason.strip():
        raise PlanError("unset needs a reason: why does this field not apply?")
    plan["values"].pop(key, None)
    plan["deferred"].pop(key, None)
    if key not in plan["unset"]:
        plan["unset"].append(key)
    plan.setdefault("unset_reasons", {})[key] = reason.strip()
    return plan


def mark_deferred(plan: dict[str, Any], pattern: dict[str, Any], key: str, reason: str) -> dict[str, Any]:
    assert_unlocked(plan)
    _check_field(pattern, key)
    if not reason.strip():
        raise PlanError("deferred needs a reason: what risk does leaving this open create?")
    plan["values"].pop(key, None)
    if key in plan["unset"]:
        plan["unset"].remove(key)
    plan.setdefault("unset_reasons", {}).pop(key, None)
    plan["deferred"][key] = reason.strip()
    return plan


def clear(plan: dict[str, Any], key: str) -> dict[str, Any]:
    assert_unlocked(plan)
    plan["values"].pop(key, None)
    if key in plan["unset"]:
        plan["unset"].remove(key)
    plan["deferred"].pop(key, None)
    plan.setdefault("unset_reasons", {}).pop(key, None)
    return plan


def _state(plan: dict[str, Any], key: str) -> str:
    if key in plan["deferred"]:
        return "deferred"
    if key in plan["unset"]:
        return "unset"
    if key in plan["values"]:
        return "value"
    return "empty"


def validate(plan: dict[str, Any], pattern: dict[str, Any]) -> list[dict[str, Any]]:
    """Everything standing between this plan and a lock.

    Returns a list of ``{"key", "problem", "level"}``. ``problem`` is one of
    ``missing`` (required field never touched), ``unsure`` (deferred), or
    ``orphan`` (a field that no longer exists in the pattern).
    """
    out: list[dict[str, Any]] = []
    known: set[str] = set()
    for f in patterns_mod.all_fields(pattern):
        key = f["key"]
        known.add(key)
        st = _state(plan, key)
        if st == "empty":
            if f["required"]:
                out.append({"key": key, "problem": "missing", "level": "error",
                            "label": f["label"]})
        elif st == "deferred":
            out.append({"key": key, "problem": "unsure", "level": "error",
                        "label": f["label"], "reason": plan["deferred"][key]})
    for key in list(plan["values"]) + list(plan["unset"]) + list(plan["deferred"]):
        if key not in known:
            out.append({"key": key, "problem": "orphan", "level": "error"})
    return out


def completeness(plan: dict[str, Any], pattern: dict[str, Any]) -> dict[str, int]:
    total = 0
    filled = 0
    for f in patterns_mod.all_fields(pattern):
        if f["required"]:
            total += 1
            if _state(plan, f["key"]) in ("value", "unset"):
                filled += 1
    return {"filled": filled, "total": total}


def _canonical(plan: dict[str, Any]) -> str:
    body = {
        "pattern": {"id": plan["pattern"]["id"], "version": plan["pattern"]["version"]},
        "values": plan["values"],
        "unset": sorted(plan["unset"]),
        "unset_reasons": {k: plan.get("unset_reasons", {}).get(k, "")
                          for k in sorted(plan["unset"])},
        "deferred": {k: plan["deferred"][k] for k in sorted(plan["deferred"])},
    }
    return json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def fingerprint(plan: dict[str, Any]) -> str:
    return hashlib.sha256(_canonical(plan).encode("utf-8")).hexdigest()


def is_locked(plan: dict[str, Any]) -> bool:
    return bool(plan.get("locked"))


def assert_unlocked(plan: dict[str, Any]) -> None:
    if is_locked(plan):
        raise PlanError(
            "this plan is locked; unlocking is not supported. "
            "Create a new version (v2) to change it."
        )


def lock(plan: dict[str, Any], pattern: dict[str, Any], reason: str = "") -> dict[str, Any]:
    """Freeze the plan. Refuses while any required field is undecided."""
    assert_unlocked(plan)
    problems = validate(plan, pattern)
    blocking = [p for p in problems if p["level"] == "error"]
    if blocking:
        raise PlanError("cannot lock: " + ", ".join(
            f"{p['key']}({p['problem']})" for p in blocking))
    stamp = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    plan["locked"] = {
        "at": stamp,
        "hash": fingerprint(plan),
        "reason": reason.strip() or "initial lock",
        "pattern_version": pattern["version"],
    }
    plan["history"].append({"at": stamp, "event": "lock", "hash": plan["locked"]["hash"],
                            "reason": plan["locked"]["reason"]})
    return plan


def load(path: str) -> dict[str, Any]:
    with open(path, encoding="utf-8") as fh:
        plan = json.load(fh)
    if plan.get("kind") != "sopstudio/plan":
        raise PlanError(f"{os.path.basename(path)} is not a plan")
    return plan


def save(plan: dict[str, Any], path: str) -> str:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(plan, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    return path


def migrate(plan: dict[str, Any], pattern: dict[str, Any], reason: str) -> dict[str, Any]:
    """Produce the next version of a locked plan against the current pattern.

    The old hash is kept in ``history`` and the new plan pins the new pattern
    version. Nothing is edited in place: the caller decides where to write it.
    """
    if not reason.strip():
        raise PlanError("migration needs a reason recorded in history")
    new_plan = json.loads(json.dumps(plan))
    old = new_plan["locked"]
    stamp = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    new_plan["history"].append({"at": stamp, "event": "reopen", "hash": old["hash"],
                                "reason": reason.strip()})
    new_plan["locked"] = None
    new_plan["pattern"] = {
        "id": pattern["id"],
        "version": pattern["version"],
        "title": pattern["title"],
        "rules": [
            {"id": r["id"], "stage": r["stage"], "level": r["level"], "when": r["when"]}
            for r in pattern["rules"]
        ],
    }
    for key in list(new_plan["values"]) + list(new_plan["unset"]) + list(new_plan["deferred"]):
        if key not in patterns_mod.field_map(pattern):
            new_plan["values"].pop(key, None)
            if key in new_plan["unset"]:
                new_plan["unset"].remove(key)
            new_plan["deferred"].pop(key, None)
    return new_plan
