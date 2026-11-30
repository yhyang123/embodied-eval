"""Pattern loading, schema validation and version compatibility.

A *pattern* is the declarative description of one capability check: its
blocks, its fields, its metrics and its rules. Patterns are data, never code.
Adding a capability means adding a JSON file; nothing in the engine or the UI
knows the name of any particular pattern.
"""
from __future__ import annotations

import glob
import json
import os
from typing import Any

from . import expr

__all__ = [
    "PatternError",
    "load",
    "load_all",
    "all_fields",
    "field_map",
    "parse_version",
    "compare_versions",
    "differences",
]

WIDGETS = {"text", "textarea", "select", "multi", "number"}
LEVELS = {"error", "warn"}
STAGES = {"plan", "log"}
METRIC_KINDS = {
    "mean_bool",
    "mean_bool_pair",
    "mean_value",
    "median_value",
    "group_mean",
    "group_gap",
    "difference",
    "chain_all",
    "value_counts",
    "count",
    "paired_gap",
}


class PatternError(ValueError):
    """Raised when a pattern file does not satisfy the schema."""


def _need(cond: bool, msg: str) -> None:
    if not cond:
        raise PatternError(msg)


def _validate(p: dict[str, Any], source: str) -> None:
    _need(isinstance(p, dict), f"{source}: pattern must be an object")
    pid = p.get("id")
    _need(isinstance(pid, str) and pid and pid.isidentifier(), f"{source}: bad id {pid!r}")
    _need(isinstance(p.get("version"), str), f"{source}: missing version")
    for key in ("title", "summary", "when_to_use"):
        _need(isinstance(p.get(key), dict) and "zh" in p[key] and "en" in p[key],
              f"{source}: {key} must carry zh and en")
    _need(isinstance(p.get("anchor"), str) and p["anchor"], f"{source}: missing anchor")

    blocks = p.get("blocks")
    _need(isinstance(blocks, list) and 3 <= len(blocks) <= 6, f"{source}: need 3-6 blocks")
    keys: set[str] = set()
    for i, b in enumerate(blocks):
        _need(isinstance(b.get("step"), int), f"{source}: block {i} lacks step")
        _need(isinstance(b.get("id"), str), f"{source}: block {i} lacks id")
        _need(isinstance(b.get("title"), dict), f"{source}: block {i} lacks title")
        _need(isinstance(b.get("fields"), list) and b["fields"], f"{source}: block {i} has no fields")
        for f in b["fields"]:
            k = f.get("key")
            _need(isinstance(k, str) and k.isidentifier(), f"{source}: bad field key {k!r}")
            _need(k not in keys, f"{source}: duplicate field {k}")
            keys.add(k)
            _need(f.get("widget") in WIDGETS, f"{source}: field {k} has bad widget")
            _need(isinstance(f.get("label"), dict), f"{source}: field {k} lacks label")
            _need(isinstance(f.get("required"), bool), f"{source}: field {k} needs required bool")
            if f["widget"] in ("select", "multi"):
                _need(isinstance(f.get("options"), list) and f["options"],
                      f"{source}: field {k} needs options")
            if f["widget"] == "number":
                pass
    steps = sorted(b["step"] for b in blocks)
    _need(steps == list(range(1, len(blocks) + 1)), f"{source}: block steps must be 1..n")

    metrics = p.get("metrics")
    _need(isinstance(metrics, list) and metrics, f"{source}: needs metrics")
    mids: set[str] = set()
    for m in metrics:
        _need(m.get("kind") in METRIC_KINDS, f"{source}: metric {m.get('id')} has bad kind {m.get('kind')!r}")
        _need(isinstance(m.get("id"), str), f"{source}: metric without id")
        _need(m["id"] not in mids, f"{source}: duplicate metric {m['id']}")
        mids.add(m["id"])
        for e_key in ("where", "denom", "left", "right"):
            if isinstance(m.get(e_key), str):
                expr.parse(m[e_key])
        if m["kind"] == "difference":
            _need(m.get("left") in mids or isinstance(m.get("left"), str),
                  f"{source}: difference {m['id']} needs left metric")
    # differences may reference metrics declared later; check after the loop
    for m in metrics:
        if m["kind"] == "difference":
            _need(m.get("left") in mids and m.get("right") in mids,
                  f"{source}: difference {m['id']} references an unknown metric")

    rules = p.get("rules")
    _need(isinstance(rules, list), f"{source}: rules must be a list")
    rids: set[str] = set()
    for r in rules:
        _need(isinstance(r.get("id"), str), f"{source}: rule without id")
        _need(r["id"] not in rids, f"{source}: duplicate rule {r['id']}")
        rids.add(r["id"])
        _need(r.get("level") in LEVELS, f"{source}: rule {r['id']} has bad level")
        _need(r.get("stage") in STAGES, f"{source}: rule {r['id']} has bad stage")
        _need(isinstance(r.get("message"), dict) and "zh" in r["message"],
              f"{source}: rule {r['id']} needs a message")
        expr.parse(r["when"])
        if r["stage"] == "plan" and r.get("field"):
            _need(r["field"] in keys, f"{source}: rule {r['id']} points at unknown field {r['field']}")

    log = p.get("log")
    _need(isinstance(log, dict), f"{source}: needs a log spec")
    _need(isinstance(log.get("episode_fields"), dict) and log["episode_fields"],
          f"{source}: log.episode_fields required")
    _need(isinstance(log.get("counts"), dict), f"{source}: log.counts required")
    for name, spec in log["counts"].items():
        _need(isinstance(spec.get("expr"), str), f"{source}: count {name} lacks expr")
        expr.parse(spec["expr"])
    # every count() used by a log rule must be declared
    import re
    for r in rules:
        for name in re.findall(r"count\(([A-Za-z_][A-Za-z0-9_]*)\)", r["when"]):
            _need(name in log["counts"], f"{source}: rule {r['id']} uses undeclared count {name}")
    # every metric field must exist in the log spec
    for m in metrics:
        fld = m.get("field") or m.get("group")
        if fld and m["kind"] != "difference":
            _need(fld in log["episode_fields"], f"{source}: metric {m['id']} reads unknown field {fld}")


def load(path: str) -> dict[str, Any]:
    with open(path, encoding="utf-8") as fh:
        p = json.load(fh)
    _validate(p, os.path.basename(path))
    return p


def load_all(directory: str) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for path in sorted(glob.glob(os.path.join(directory, "*.json"))):
        p = load(path)
        if p["id"] in out:
            raise PatternError(f"duplicate pattern id {p['id']}")
        out[p["id"]] = p
    return out


def all_fields(pattern: dict[str, Any]) -> list[dict[str, Any]]:
    return [f for b in pattern["blocks"] for f in b["fields"]]


def field_map(pattern: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {f["key"]: f for f in all_fields(pattern)}


def parse_version(v: str) -> tuple[int, int, int]:
    parts = v.split(".")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise PatternError(f"bad version {v!r}")
    return tuple(int(p) for p in parts)  # type: ignore[return-value]


def compare_versions(a: str, b: str) -> int:
    """-1 if a < b, 0 if equal, 1 if a > b."""
    pa, pb = parse_version(a), parse_version(b)
    return (pa > pb) - (pa < pb)


def differences(plan: dict[str, Any], pattern: dict[str, Any]) -> dict[str, Any]:
    """How a locked plan differs from the current pattern definition.

    Optional fields added in a minor release are reported as ``added_optional``
    and do not invalidate the lock. New *required* fields or changed rules are
    breaking: the plan cannot claim to be a plan for the current pattern
    without an explicit migration.
    """
    pinned = plan["pattern"]
    have = field_map(pattern)
    used = set(plan.get("values", {})) | set(plan.get("unset", [])) | set(plan.get("deferred", {}))
    added = [k for k in have if k not in used]
    added_required = [k for k in added if have[k]["required"]]
    removed = sorted(k for k in used if k not in have)
    pinned_ids = {r["id"] for r in pinned.get("rules", [])} if isinstance(pinned.get("rules"), list) else set()
    current_ids = {r["id"] for r in pattern["rules"]}
    changed = sorted((pinned_ids ^ current_ids))
    minor_only = compare_versions(pinned["version"], pattern["version"]) < 0
    return {
        "pinned_version": pinned["version"],
        "current_version": pattern["version"],
        "newer": minor_only,
        "added": added,
        "added_required": added_required,
        "removed": removed,
        "rules_added": sorted(current_ids - pinned_ids),
        "rules_removed": sorted(pinned_ids - current_ids),
        "compatible": not added_required and not removed and not changed and
                      parse_version(pinned["version"])[0] == parse_version(pattern["version"])[0],
    }
