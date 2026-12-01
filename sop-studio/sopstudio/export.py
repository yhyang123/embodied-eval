"""Turn a plan into the five artifacts a reader or a runner actually needs.

Nothing here invents content. Every sentence in ``EVAL_PLAN.md`` comes either
from the pattern file (labels, ``why``, paper anchors) or from the plan (the
user's values). That is the point of the separation: the document is a view of
decisions already made, not a second place where decisions get made.

Artifacts written by :func:`all_artifacts`:

``<slug>.plan.json``      the plan itself, canonical and re-loadable
``EVAL_PLAN.md``          the reviewable design document
``log_schema.json``       what a runner must emit, derived from the pattern
``episodes.example.jsonl`` a type-correct skeleton row to copy
``checks.json``           rule outcomes, for CI or a diff between runs
"""
from __future__ import annotations

import json
import os
import re
from typing import Any

from . import plan as plan_mod
from . import rules as rules_mod

__all__ = [
    "slug",
    "log_schema",
    "example_rows",
    "markdown",
    "checks_json",
    "all_artifacts",
]

_PLACEHOLDERS = {
    "string": "",
    "number": 0,
    "boolean": False,
}


def slug(plan: dict[str, Any]) -> str:
    pid = plan["pattern"]["id"]
    return re.sub(r"[^a-z0-9_]+", "-", pid.lower()).strip("-")


def _pick(text: Any, lang: str) -> str:
    if isinstance(text, dict):
        return str(text.get(lang) or text.get("en") or text.get("zh") or "")
    return "" if text is None else str(text)


def _cell(value: Any) -> str:
    if value is None:
        return "—"
    if isinstance(value, bool):
        return "yes" if value else "no"
    if isinstance(value, list):
        return ", ".join(str(v) for v in value) if value else "—"
    text = str(value).replace("\n", " ").strip()
    return text if text else "—"


def _state(plan: dict[str, Any], key: str) -> str:
    if key in plan.get("deferred", {}):
        return "deferred"
    if key in plan.get("unset", []):
        return "unset"
    if key in plan.get("values", {}):
        return "value"
    return "empty"


# --------------------------------------------------------------------------
# log_schema.json
# --------------------------------------------------------------------------

def log_schema(plan: dict[str, Any], pattern: dict[str, Any],
               lang: str = "en") -> dict[str, Any]:
    """The contract a harness has to satisfy, in one machine-readable file.

    ``episode_fields`` and ``counts`` come straight from the pattern, and the
    ``required`` flag is lifted to the top level so a validator does not have
    to know the nesting. ``metrics`` lists what will be computed from those
    fields, which is the fastest way to spot a field nobody measures.
    """
    spec = pattern["log"]
    fields: dict[str, Any] = {}
    for key, f in spec["episode_fields"].items():
        entry = {
            "type": f["type"],
            "required": bool(f.get("required")),
            "desc": _pick(f.get("desc"), lang),
        }
        if f.get("values"):
            entry["values"] = list(f["values"])
        fields[key] = entry
    counts = {
        name: {
            "expr": c["expr"],
            "scope": c.get("scope", "episode"),
            **({"by": c["by"]} if c.get("by") else {}),
            "desc": _pick(c.get("desc"), lang),
        }
        for name, c in spec["counts"].items()
    }
    metrics = []
    for m in pattern["metrics"]:
        entry = {
            "id": m["id"],
            "label": _pick(m.get("label"), lang),
            "kind": m["kind"],
            "unit": m.get("unit", ""),
            "where": m.get("where", ""),
        }
        for opt in ("denom", "field", "group", "left", "right"):
            if opt in m:
                entry[opt] = m[opt]
        metrics.append(entry)
    return {
        "kind": "sopstudio/log_schema",
        "pattern": plan["pattern"]["id"],
        "pattern_version": plan["pattern"]["version"],
        "file": "episodes.jsonl",
        "format": "one JSON object per line, UTF-8, no trailing commas",
        "required_fields": sorted(k for k, f in fields.items() if f["required"]),
        "episode_fields": fields,
        "counts": counts,
        "metrics": metrics,
    }


def example_rows(plan: dict[str, Any], pattern: dict[str, Any],
                 lang: str = "en") -> list[dict[str, Any]]:
    """Two skeleton rows: one passing, one failing.

    Booleans and enums get real values so the file validates as-is; free text
    keeps a ``<placeholder>`` so nobody mistakes it for real data. Two rows
    instead of one because a single row cannot show a pair or a comparison.
    """
    fields = pattern["log"]["episode_fields"]
    base: dict[str, Any] = {}
    for key, f in fields.items():
        kind = f["type"]
        if kind == "enum":
            base[key] = (f.get("values") or ["<enum>"])[0]
        elif kind == "boolean":
            base[key] = False
        else:
            base[key] = _PLACEHOLDERS.get(kind, "")

    ok = dict(base)
    for key, value in ok.items():
        if value is False and (key.endswith("_correct") or key.endswith("_completed")
                               or key in ("success", "recovered", "delivered")):
            ok[key] = True
        if key in ("pair_id", "group_id", "chain_id"):
            ok[key] = f"{key.removesuffix('_id')}-1"
    ok["episode_id"] = "ep-0001"
    ok["valid"] = True
    ok["success"] = True
    ok["failure_reason"] = ""
    if "attempt" in ok:
        ok["attempt"] = 1
    bad = dict(base)
    bad["episode_id"] = "ep-0002"
    bad["valid"] = True
    bad["success"] = False
    bad["failure_reason"] = "<why it failed>"
    if "attempt" in bad:
        bad["attempt"] = 1
    # A paired pattern is only legible as a pair: keep the same pair_id and
    # flip the side so the example shows the contrast the metric relies on.
    for key, spec in fields.items():
        if spec["type"] == "enum" and spec.get("values") and len(spec["values"]) > 1 \
                and key.endswith("_side"):
            ok[key] = spec["values"][0]
            bad[key] = spec["values"][1]
    return [ok, bad]


# --------------------------------------------------------------------------
# EVAL_PLAN.md
# --------------------------------------------------------------------------

def markdown(plan: dict[str, Any], pattern: dict[str, Any],
             checks: list[dict[str, Any]] | None = None,
             lang: str = "en") -> str:
    pick = lambda t: _pick(t, lang)  # noqa: E731
    T = {
        "en": {
            "title": "Evaluation plan",
            "pattern": "Pattern",
            "status": "Status",
            "locked": "locked",
            "draft": "draft — not locked",
            "hash": "Plan hash",
            "fingerprint": "sha256 of the locked content",
            "claim": "What this evaluation must support",
            "blocks": "Decisions",
            "field": "Field",
            "value": "Value",
            "note": "Note",
            "empty": "Not decided",
            "na": "Not applicable",
            "deferred": "Deferred",
            "metrics": "Metrics",
            "metric": "Metric",
            "kind": "Kind",
            "scope": "Scope",
            "unit": "Unit",
            "logrules": "Log checks",
            "rule": "Rule",
            "expected": "Expected",
            "risks": "Open risks",
            "risk": "Field",
            "why_open": "Why it is still open",
            "none": "None.",
            "next": "How to run this",
            "missing": "Blocking issues",
            "paper": "Paper",
            "checks": "checks",
            "passed": "passed",
        },
        "zh": {
            "title": "评测设计方案",
            "pattern": "能力模式",
            "status": "状态",
            "locked": "已锁定",
            "draft": "草稿 — 未锁定",
            "hash": "计划哈希",
            "fingerprint": "锁定内容的 sha256",
            "claim": "这次评测要支持的结论",
            "blocks": "决策",
            "field": "字段",
            "value": "取值",
            "note": "说明",
            "empty": "尚未决定",
            "na": "不适用",
            "deferred": "暂缓",
            "metrics": "指标",
            "metric": "指标",
            "kind": "类型",
            "scope": "口径",
            "unit": "单位",
            "logrules": "日志检查",
            "rule": "规则",
            "expected": "期望",
            "risks": "未决风险",
            "risk": "字段",
            "why_open": "为何仍未决",
            "none": "无。",
            "next": "如何执行",
            "missing": "阻塞问题",
            "paper": "论文",
            "checks": "项检查",
            "passed": "通过",
        },
    }[lang]

    out: list[str] = []
    pid = plan["pattern"]["id"]
    ver = plan["pattern"]["version"]
    out.append(f"# {T['title']} — {pick(pattern['title'])}")
    out.append("")
    out.append(f"- {T['pattern']}: `{pid}` @ `{ver}`")
    if plan.get("locked"):
        out.append(f"- {T['status']}: **{T['locked']}** "
                   f"({plan['locked']['at']}, {plan['locked']['reason']})")
        out.append(f"- {T['hash']}: `{plan['locked']['hash'][:16]}…` "
                   f"({T['fingerprint']})")
    else:
        done = plan_mod.completeness(plan, pattern)
        out.append(f"- {T['status']}: {T['draft']} "
                   f"({done['filled']}/{done['total']})")
    out.append("")
    out.append(f"> {pick(pattern['summary'])}")
    out.append("")

    claim = plan["values"].get("claim")
    if claim:
        out.append(f"## {T['claim']}")
        out.append("")
        out.append(str(claim))
        out.append("")

    out.append(f"## {T['blocks']}")
    out.append("")
    for block in pattern["blocks"]:
        out.append(f"### {block['step']}. {pick(block['title'])}")
        out.append("")
        out.append(f"| {T['field']} | {T['value']} | {T['note']} |")
        out.append("|---|---|---|")
        for f in block["fields"]:
            key = f["key"]
            st = _state(plan, key)
            if st == "value":
                value = _cell(plan["values"][key])
                note = pick(f.get("why"))
            elif st == "unset":
                value = f"*{T['na']}*"
                note = plan.get("unset_reasons", {}).get(key, "")
            elif st == "deferred":
                value = f"*{T['deferred']}*"
                note = plan["deferred"][key]
            else:
                value = f"*{T['empty']}*"
                note = ""
            out.append(f"| {pick(f['label'])} | {value} | {note} |")
        out.append("")

    out.append(f"## {T['metrics']}")
    out.append("")
    out.append(f"| {T['metric']} | {T['kind']} | {T['scope']} | {T['unit']} |")
    out.append("|---|---|---|---|")
    for m in pattern["metrics"]:
        scope = m.get("where") or "—"
        if m.get("denom"):
            scope = f"{scope} / {m['denom']}"
        out.append(f"| {pick(m['label'])} | `{m['kind']}` | `{scope}` | "
                   f"{m.get('unit', '—')} |")
    out.append("")

    log_rules = [r for r in pattern["rules"] if r["stage"] == "log"]
    if log_rules:
        out.append(f"## {T['logrules']}")
        out.append("")
        out.append(f"| {T['rule']} | {T['expected']} | {T['paper']} |")
        out.append("|---|---|---|")
        for r in log_rules:
            out.append(f"| `{r['id']}` | {pick(r.get('message'))} | "
                       f"{r.get('paper', '—')} |")
        out.append("")

    if plan.get("deferred"):
        out.append(f"## {T['risks']}")
        out.append("")
        for key, reason in sorted(plan["deferred"].items()):
            out.append(f"- **{key}** — {reason}")
        out.append("")

    if checks is not None:
        summary = rules_mod.summarize(checks)
        out.append(f"## {T['missing']}")
        out.append("")
        if summary["errors"] == 0 and summary["warnings"] == 0:
            out.append(T["none"])
        else:
            for c in checks:
                if c["passed"]:
                    continue
                tag = "error" if c["level"] == "error" else "warn"
                out.append(f"- `[{tag}]` **{c['id']}** {pick(c['message'])}")
        out.append("")
        out.append(f"{summary['passed']}/{summary['total']} {T['checks']} "
                   f"{T['passed']}.")
        out.append("")

    out.append(f"## {T['next']}")
    out.append("")
    out.append("```bash")
    out.append("# 1. write episodes.jsonl against log_schema.json, one row per trial")
    out.append(f"python3 -m sopstudio verify {slug(plan)}.plan.json episodes.jsonl")
    out.append("```")
    out.append("")
    return "\n".join(out)


# --------------------------------------------------------------------------
# checks.json
# --------------------------------------------------------------------------

def checks_json(plan: dict[str, Any], pattern: dict[str, Any],
                checks: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    plan_checks = checks if checks is not None else rules_mod.run_plan(plan, pattern)
    body = {
        "kind": "sopstudio/checks",
        "pattern": plan["pattern"]["id"],
        "pattern_version": plan["pattern"]["version"],
        "locked": bool(plan.get("locked")),
        "plan_hash": (plan.get("locked") or {}).get("hash"),
        "fingerprint": plan_mod.fingerprint(plan),
        "summary": rules_mod.summarize(plan_checks),
        "checks": [dict(c) for c in plan_checks],
    }
    return body


# --------------------------------------------------------------------------
# Writing everything
# --------------------------------------------------------------------------

def all_artifacts(plan: dict[str, Any], pattern: dict[str, Any], outdir: str,
                  lang: str = "en") -> list[str]:
    """Write the five artifacts and return their paths in reading order."""
    os.makedirs(outdir, exist_ok=True)
    base = slug(plan)
    checks = rules_mod.run_plan(plan, pattern)
    paths: list[tuple[str, str]] = []

    plan_path = os.path.join(outdir, f"{base}.plan.json")
    plan_mod.save(plan, plan_path)
    paths.append(("plan", plan_path))

    md_path = os.path.join(outdir, "EVAL_PLAN.md")
    with open(md_path, "w", encoding="utf-8") as fh:
        fh.write(markdown(plan, pattern, checks, lang))
    paths.append(("doc", md_path))

    schema_path = os.path.join(outdir, "log_schema.json")
    with open(schema_path, "w", encoding="utf-8") as fh:
        json.dump(log_schema(plan, pattern, lang), fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    paths.append(("schema", schema_path))

    ex_path = os.path.join(outdir, "episodes.example.jsonl")
    with open(ex_path, "w", encoding="utf-8") as fh:
        for row in example_rows(plan, pattern, lang):
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")
    paths.append(("example", ex_path))

    chk_path = os.path.join(outdir, "checks.json")
    with open(chk_path, "w", encoding="utf-8") as fh:
        json.dump(checks_json(plan, pattern, checks), fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    paths.append(("checks", chk_path))

    return [p for _, p in paths]
