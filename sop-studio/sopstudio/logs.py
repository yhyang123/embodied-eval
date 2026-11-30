"""Reading ``episodes.jsonl`` and turning it into the counts rules read.

The engine deliberately knows nothing about what a row *means*. Each pattern
declares its own counts as small expressions; this module only groups rows and
evaluates them. That is why a new capability never requires engine changes.
"""
from __future__ import annotations

import json
import os
from typing import Any

from . import expr

__all__ = ["LogError", "read", "counts", "contract", "Rows"]


class LogError(ValueError):
    """Raised for an unreadable or empty log."""


class Rows(list):
    """A list of episode dicts with a couple of conveniences."""

    def where(self, text: str) -> "Rows":
        fn = expr.compile_expr(text)
        return Rows([r for r in self if fn(_env(r), ())[0]])


def _env(row: dict[str, Any]) -> dict[str, Any]:
    """Normalise a row so absent keys and null mean the same thing."""
    return {k: v for k, v in row.items() if v is not None}


def read(path: str) -> Rows:
    if not os.path.exists(path):
        raise LogError(f"no log at {path}")
    rows = Rows()
    with open(path, encoding="utf-8") as fh:
        for lineno, line in enumerate(fh, 1):
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError as exc:
                raise LogError(f"{os.path.basename(path)}:{lineno}: {exc.msg}") from exc
            if not isinstance(row, dict):
                raise LogError(f"{os.path.basename(path)}:{lineno}: each line must be an object")
            rows.append(row)
    if not rows:
        raise LogError(f"{os.path.basename(path)} has no episodes")
    return rows


def counts(rows: Rows, pattern: dict[str, Any]) -> dict[str, int]:
    """Aggregate the pattern's declared counts over the rows.

    ``scope: episode`` counts rows for which the expression is true.
    ``scope: group`` counts groups (by ``by``) for which it is true, with
    ``n`` bound to the group size.
    """
    spec = pattern["log"]["counts"]
    compiled = {name: expr.compile_expr(s["expr"]) for name, s in spec.items()}
    out: dict[str, int] = {}
    for name, s in spec.items():
        fn = compiled[name]
        if s.get("scope", "episode") == "episode":
            out[name] = sum(1 for r in rows if fn(_env(r), ())[0])
        else:
            field = s.get("by")
            groups: dict[Any, int] = {}
            for r in rows:
                key = r.get(field)
                if key in (None, ""):
                    continue
                groups[key] = groups.get(key, 0) + 1
            out[name] = sum(1 for size in groups.values()
                            if fn({"n": size, "count": size}, ())[0])
    return out


def _type_ok(value: Any, declared: str) -> bool:
    if declared == "boolean":
        return isinstance(value, bool)
    if declared == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if declared == "string":
        return isinstance(value, str)
    if declared == "enum":
        return isinstance(value, str)
    return True


def contract(rows: Rows, pattern: dict[str, Any]) -> list[dict[str, Any]]:
    """Check the rows against the field contract this pattern exports.

    A log that does not carry the declared fields cannot answer the question
    the plan asks, so the numbers must not be reported as if it could. Only
    the contract is checked here; what the fields *mean* stays in the pattern.
    """
    spec = pattern["log"]["episode_fields"]
    problems: dict[tuple[str, str], dict[str, Any]] = {}

    def note(field: str, problem: str, lineno: int, expected: str) -> None:
        entry = problems.setdefault((field, problem), {
            "field": field, "problem": problem, "expected": expected,
            "count": 0, "lines": [],
        })
        entry["count"] += 1
        if len(entry["lines"]) < 5:
            entry["lines"].append(lineno)

    for lineno, row in enumerate(rows, 1):
        for field, decl in spec.items():
            declared = decl["type"]
            value = row.get(field)
            if value is None:
                if decl.get("required"):
                    note(field, "missing", lineno, declared)
                continue
            if not _type_ok(value, declared):
                note(field, "type", lineno, declared)
            elif declared == "enum" and value not in decl.get("values", []):
                note(field, "enum", lineno, "/".join(decl.get("values", [])))
    return [problems[k] for k in sorted(problems)]
