"""sopstudio — turn a capability pattern plus your decisions into an evaluation plan.

Public surface used by the CLI and the single-file UI build:

``patterns``  load and validate pattern JSON
``plan``      create, fill, lock and migrate a plan
``rules``     evaluate plan-stage and log-stage checks
``logs``      read episodes.jsonl and aggregate declared counts
``metrics``   compute the pattern's metrics
``export``    write EVAL_PLAN.md, log_schema.json, checks.json, examples
"""

__all__ = ["expr", "patterns", "plan", "rules", "logs", "metrics", "export"]
