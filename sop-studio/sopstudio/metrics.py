"""Metric computation over episode rows.

Every metric kind answers one question in a way that cannot be quietly
redefined after the fact:

    mean_bool     share of episodes where a predicate holds, over a stated denominator
    mean_bool_pair  a pair passes only when both members pass
    mean_value    mean of a numeric field
    median_value  median of a numeric field (robust to a few very slow runs)
    group_mean    per-group mean of a field, averaged over groups
    group_gap     spread between the best and worst group, in percentage points
    difference    one metric minus another, in percentage points
    chain_all     a chain passes only when every step passes
    value_counts  distribution of a categorical field
    count         number of episodes matching a predicate
    paired_gap    mean within-pair difference between two conditions

A metric that cannot be computed (empty denominator, missing field) reports
``available: false`` with a note. It never reports 0, because 0 and "no data"
are different claims.
"""
from __future__ import annotations

from statistics import median
from typing import Any, Callable

from . import expr
from .logs import Rows, _env

__all__ = ["compute", "compute_all"]


def _fn(text: str | None) -> Callable[[dict[str, Any]], bool]:
    if not text:
        return lambda row: True
    compiled = expr.compile_expr(text)
    return lambda row: compiled(_env(row), ())[0]


def _num(row: dict[str, Any], field: str) -> float | None:
    v = row.get(field)
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    return float(v)


def _group(rows: Rows, field: str) -> dict[Any, list[dict[str, Any]]]:
    out: dict[Any, list[dict[str, Any]]] = {}
    for row in rows:
        key = row.get(field)
        if key in (None, ""):
            continue
        out.setdefault(key, []).append(row)
    return out


def _pct(numer: float, denom: float) -> float:
    return round(100.0 * numer / denom, 2) if denom else 0.0


def _result(metric: dict[str, Any], value: Any, *, denom: int | None = None,
            available: bool = True, note: str = "", detail: Any = None) -> dict[str, Any]:
    out = {
        "id": metric["id"],
        "label": metric.get("label", {}),
        "kind": metric["kind"],
        "unit": metric.get("unit", ""),
        "value": value,
        "available": available,
    }
    if denom is not None:
        out["denom"] = denom
    if note:
        out["note"] = note
    if detail is not None:
        out["detail"] = detail
    return out


def _mean_bool(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    denom_rows = [r for r in rows if _fn(metric.get("denom"))(r)]
    if not denom_rows:
        return _result(metric, None, available=False,
                       note="empty denominator: no episode in scope")
    hit = _fn(metric["where"])
    numer = sum(1 for r in denom_rows if hit(r))
    return _result(metric, _pct(numer, len(denom_rows)), denom=len(denom_rows),
                   detail={"hits": numer})


def _mean_bool_pair(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    """A pair passes only when both members pass.

    Incomplete pairs are excluded from the denominator and reported, because
    a half-run pair says nothing about paired correctness.
    """
    groups = _group(rows, metric["group"])
    complete = {k: g for k, g in groups.items() if len(g) == 2}
    excluded = len(groups) - len(complete)
    if not complete:
        return _result(metric, None, available=False,
                       note="no complete pairs (need exactly 2 members per pair)")
    hit = _fn(metric["where"])
    passing = sum(1 for g in complete.values() if all(hit(r) for r in g))
    note = f"{excluded} incomplete group(s) excluded" if excluded else ""
    return _result(metric, _pct(passing, len(complete)), denom=len(complete),
                   note=note, detail={"pairs_passing": passing})


def _mean_value(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    scope = [r for r in rows if _fn(metric.get("where"))(r)]
    vals = [v for v in (_num(r, metric["field"]) for r in scope) if v is not None]
    if not vals:
        return _result(metric, None, available=False,
                       note=f"no numeric '{metric['field']}' in scope")
    return _result(metric, round(sum(vals) / len(vals), 2), denom=len(vals))


def _median_value(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    scope = [r for r in rows if _fn(metric.get("where"))(r)]
    vals = [v for v in (_num(r, metric["field"]) for r in scope) if v is not None]
    if not vals:
        return _result(metric, None, available=False,
                       note=f"no numeric '{metric['field']}' in scope")
    return _result(metric, round(median(vals), 2), denom=len(vals))


def _share(values: list[Any]) -> float | None:
    vals = [v for v in values if v is not None]
    if not vals:
        return None
    return sum(1 for v in vals if v is True or (isinstance(v, (int, float))
                                                and not isinstance(v, bool) and v)) / len(vals)


def _group_mean(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    scope = [r for r in rows if _fn(metric.get("where"))(r)]
    if not scope:
        return _result(metric, None, available=False, note="no episode in scope")
    field = metric["field"]
    if metric.get("group"):
        shares = []
        for g in _group(scope, metric["group"]).values():
            s = _share([r.get(field) for r in g])
            if s is not None:
                shares.append(s)
        if not shares:
            return _result(metric, None, available=False,
                           note=f"no usable '{field}' per group")
        return _result(metric, _pct(sum(shares), len(shares)), denom=len(shares))
    # Without an explicit group, each row is its own chain: report the share
    # of episodes rather than an average of averages.
    s = _share([r.get(field) for r in scope])
    if s is None:
        return _result(metric, None, available=False, note=f"no usable '{field}'")
    return _result(metric, _pct(s, 1.0), denom=len(scope))


def _group_gap(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    hit = _fn(metric.get("where"))
    shares = {}
    for key, g in _group(rows, metric["group"]).items():
        shares[key] = _pct(sum(1 for r in g if hit(r)), len(g))
    if len(shares) < 2:
        return _result(metric, None, available=False,
                       note=f"need at least two '{metric['group']}' values",
                       detail=shares)
    gap = round(max(shares.values()) - min(shares.values()), 2)
    return _result(metric, gap, detail=shares)


def _chain_all(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    hit = _fn(metric.get("where"))
    chains = _group(rows, metric["group"])
    if not chains:
        return _result(metric, None, available=False, note="no chains in the log")
    passing = sum(1 for g in chains.values() if all(hit(r) for r in g))
    return _result(metric, _pct(passing, len(chains)), denom=len(chains),
                   detail={"chains_passing": passing})


def _value_counts(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    scope = [r for r in rows if _fn(metric.get("where"))(r)]
    field = metric["field"]
    counts: dict[str, int] = {}
    for r in scope:
        key = r.get(field)
        if key in (None, ""):
            key = "(missing)"
        counts[str(key)] = counts.get(str(key), 0) + 1
    if not counts:
        return _result(metric, {}, available=False, note="no episode in scope")
    total = sum(counts.values())
    ordered = dict(sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])))
    return _result(metric, ordered, denom=total)


def _count(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    return _result(metric, sum(1 for r in rows if _fn(metric["where"])(r)), denom=len(rows))


def _paired_gap(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    """Mean within-pair difference ``left - right``, in percentage points.

    Only pairs that contain at least one left and one right episode count; a
    pair missing a side carries no transfer information and is excluded.
    """
    scope = [r for r in rows if _fn(metric.get("where"))(r)]
    left = _fn(metric["left"])
    right = _fn(metric["right"])
    diffs = []
    for g in _group(scope, metric["group"]).values():
        ls = [1.0 if left(r) else 0.0 for r in g]
        rs = [1.0 if right(r) else 0.0 for r in g]
        if ls and rs:
            diffs.append(sum(ls) / len(ls) - sum(rs) / len(rs))
    if not diffs:
        return _result(metric, None, available=False,
                       note="no pair contains both sides")
    return _result(metric, round(100.0 * sum(diffs) / len(diffs), 2), denom=len(diffs))


_KINDS = {
    "mean_bool": _mean_bool,
    "mean_bool_pair": _mean_bool_pair,
    "mean_value": _mean_value,
    "median_value": _median_value,
    "group_mean": _group_mean,
    "group_gap": _group_gap,
    "chain_all": _chain_all,
    "value_counts": _value_counts,
    "count": _count,
    "paired_gap": _paired_gap,
}


def compute(metric: dict[str, Any], rows: Rows) -> dict[str, Any]:
    kind = metric["kind"]
    if kind == "difference":
        raise ValueError("difference metrics are resolved by compute_all()")
    return _KINDS[kind](metric, rows)


def compute_all(pattern: dict[str, Any], rows: Rows) -> list[dict[str, Any]]:
    """Compute every metric, resolving ``difference`` in declaration order."""
    done: dict[str, dict[str, Any]] = {}
    out: list[dict[str, Any]] = []
    for metric in pattern["metrics"]:
        if metric["kind"] == "difference":
            left = done.get(metric["left"])
            right = done.get(metric["right"])
            if not left or not right or left.get("value") is None or right.get("value") is None:
                res = _result(metric, None, available=False,
                              note="an input metric is unavailable")
            else:
                res = _result(metric, round(left["value"] - right["value"], 2))
        else:
            res = compute(metric, rows)
        done[metric["id"]] = res
        out.append(res)
    return out
