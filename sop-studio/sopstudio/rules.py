"""Two-stage rule evaluation: the plan stage and the log stage.

Plan rules run against the fields the user filled in. Log rules run against
counts aggregated from ``episodes.jsonl``. Both express their condition in the
shared expression language, so a rule can never fail because of an unexpected
data shape: it can only report what it sees in the counts.

A rule's ``when`` states the *violation*, not the desired state: ``BC-01``
reads ``unset(success_predicate)`` and its message says "no success predicate".
So a check passes when ``when`` is false. Writing the condition in the negative
keeps every rule readable on its own and lets one expression serve both the
"what is wrong" column and the gate.

Each result carries the rule, the fields it touched, and the value it read, so
the UI can jump to the field and the CLI can print something actionable
instead of "rule failed".
"""
from __future__ import annotations

from typing import Any

from . import expr

__all__ = ["plan_env", "run_plan", "run_log", "summarize", "text", "Check"]


class Check(dict):
    """A single rule outcome. A plain dict so it serialises to JSON directly."""

    @property
    def blocking(self) -> bool:
        return self["level"] == "error" and not self["passed"]


def text(value: Any, lang: str = "en") -> str:
    """Resolve a bilingual ``{zh, en}`` field to one string."""
    if isinstance(value, dict):
        return str(value.get(lang) or value.get("en") or value.get("zh") or "")
    return "" if value is None else str(value)


def plan_env(plan: dict[str, Any]) -> dict[str, Any]:
    """The environment plan rules read.

    An unset field reads as the sentinel ``"n/a"`` so ``set()`` is false while
    a literal comparison still sees something. Deferred fields read as null,
    which is what ``deferred()`` keys off.
    """
    env: dict[str, Any] = {}
    for key, value in plan.get("values", {}).items():
        env[key] = value
    for key in plan.get("unset", []):
        env[key] = "n/a"
    for key in plan.get("deferred", {}):
        env[key] = None
    return env


def _result(rule: dict[str, Any], passed: bool, missing: list[str],
            observed: Any = None) -> Check:
    return Check({
        "id": rule["id"],
        "stage": rule["stage"],
        "level": rule["level"],
        "passed": passed,
        "field": rule.get("field"),
        "touched": missing,
        "observed": observed,
        "message": rule.get("message", {}),
        "why": rule.get("why", {}),
        "paper": rule.get("paper", ""),
    })


def run_plan(plan: dict[str, Any], pattern: dict[str, Any]) -> list[Check]:
    env = plan_env(plan)
    deferred = set(plan.get("deferred", {}))
    out = []
    for rule in pattern["rules"]:
        if rule["stage"] != "plan":
            continue
        violation, missing = expr.evaluate(rule["when"], env, deferred)
        out.append(_result(rule, not violation, missing,
                           observed={k: env.get(k) for k in missing} or None))
    return out


def run_log(plan: dict[str, Any], pattern: dict[str, Any],
            counts: dict[str, int], deferred: list[str] | None = None) -> list[Check]:
    env = plan_env(plan)
    env["counts"] = counts
    deferred_set = set(plan.get("deferred", {}))
    out = []
    for rule in pattern["rules"]:
        if rule["stage"] != "log":
            continue
        violation, missing = expr.evaluate(rule["when"], env, deferred_set)
        out.append(_result(rule, not violation, missing, observed=dict(counts)))
    return out


def summarize(checks: list[Check]) -> dict[str, int]:
    return {
        "total": len(checks),
        "passed": sum(1 for c in checks if c["passed"]),
        "errors": sum(1 for c in checks if not c["passed"] and c["level"] == "error"),
        "warnings": sum(1 for c in checks if not c["passed"] and c["level"] == "warn"),
    }
