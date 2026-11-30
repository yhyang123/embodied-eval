"""A tiny, deterministic expression language shared by rules, metrics and the UI.

The same grammar is implemented in ``ui/app.js``. Both implementations are
tested against the same fixtures (see ``tests/test_parity.py``), because a rule
that fires in the browser but not in the CLI would silently split the plan
between two truths.

Grammar (precedence low -> high)::

    expr    := or
    or      := and ('or' and)*
    and     := not ('and' not)*
    not     := 'not' not | cmp
    cmp     := sum (('==' | '!=' | '>=' | '<=' | '>' | '<') sum)?
             | sum 'in' '[' expr, ... ']'
    sum     := mul (('+' | '-') mul)*
    mul     := unary (('*' | '/') unary)*
    unary   := '-' unary | primary
    primary := NUMBER | STRING | 'true' | 'false' | 'null'
             | IDENT '(' args ')' | IDENT | '(' expr ')'

Values are JSON scalars or lists. There is no arithmetic on strings, no
attribute access and no assignment: a rule can only ask questions about the
plan it is given. ``None`` (Python) and ``undefined`` (JS) are normalised to
``null`` so both evaluators agree.
"""
from __future__ import annotations

import re
from typing import Any, Iterable

__all__ = ["ExprError", "parse", "evaluate", "compile_expr"]


class ExprError(ValueError):
    """Raised for a malformed expression or an unknown identifier/function."""


_TOKEN = re.compile(
    r"""\s*(?:
        (?P<number>\d+(?:\.\d+)?)
      | (?P<string>"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')
      | (?P<ident>[A-Za-z_][A-Za-z0-9_]*)
      | (?P<op>==|!=|>=|<=|[><+\-*/()\[\],])
    )""",
    re.VERBOSE,
)

_KEYWORDS = {"and", "or", "not", "in", "true", "false", "null"}
_FUNCS = {"set", "unset", "deferred", "len", "num", "abs", "min", "max", "unavail", "count"}


def _tokenize(text: str) -> list[tuple[str, Any]]:
    tokens: list[tuple[str, Any]] = []
    pos = 0
    while pos < len(text):
        if text[pos].isspace():
            pos += 1
            continue
        m = _TOKEN.match(text, pos)
        if not m:
            raise ExprError(f"unexpected character {text[pos]!r} at {pos}")
        pos = m.end()
        kind = m.lastgroup
        raw = m.group(kind)
        if kind == "number":
            tokens.append(("number", float(raw) if "." in raw else int(raw)))
        elif kind == "string":
            body = raw[1:-1]
            body = re.sub(r"\\(.)", r"\1", body)
            tokens.append(("string", body))
        elif kind == "ident":
            if raw in _KEYWORDS:
                tokens.append((raw, raw))
            else:
                tokens.append(("ident", raw))
        else:
            tokens.append(("op", raw))
    tokens.append(("eof", None))
    return tokens


class _Parser:
    def __init__(self, tokens: list[tuple[str, Any]]):
        self.tokens = tokens
        self.i = 0

    def peek(self) -> tuple[str, Any]:
        return self.tokens[self.i]

    def take(self, kind: str, value: Any = None) -> tuple[str, Any]:
        tok = self.tokens[self.i]
        if tok[0] != kind or (value is not None and tok[1] != value):
            raise ExprError(f"expected {value or kind}, found {tok[1]!r}")
        self.i += 1
        return tok

    def parse(self) -> Any:
        node = self.parse_or()
        if self.peek()[0] != "eof":
            raise ExprError(f"trailing tokens at {self.peek()[1]!r}")
        return node

    def parse_or(self) -> Any:
        node = self.parse_and()
        while self.peek() == ("or", "or"):
            self.take("or")
            node = ("or", node, self.parse_and())
        return node

    def parse_and(self) -> Any:
        node = self.parse_not()
        while self.peek() == ("and", "and"):
            self.take("and")
            node = ("and", node, self.parse_not())
        return node

    def parse_not(self) -> Any:
        if self.peek() == ("not", "not"):
            self.take("not")
            return ("not", self.parse_not())
        return self.parse_cmp()

    def parse_cmp(self) -> Any:
        node = self.parse_sum()
        kind, value = self.peek()
        if kind in ("op",) and value in ("==", "!=", ">=", "<=", ">", "<"):
            self.take("op", value)
            return ("cmp", value, node, self.parse_sum())
        if (kind, value) == ("in", "in"):
            self.take("in")
            if self.peek() == ("op", "["):
                self.take("op", "[")
                items = []
                if self.peek() != ("op", "]"):
                    items.append(self.parse_or())
                    while self.peek() == ("op", ","):
                        self.take("op", ",")
                        items.append(self.parse_or())
                self.take("op", "]")
                return ("in", node, items)
            # ``x in field`` — membership against a list-valued field.
            return ("invar", node, self.parse_sum())
        return node

    def parse_sum(self) -> Any:
        node = self.parse_mul()
        while self.peek()[0] == "op" and self.peek()[1] in ("+", "-"):
            op = self.take("op")[1]
            node = ("arith", op, node, self.parse_mul())
        return node

    def parse_mul(self) -> Any:
        node = self.parse_unary()
        while self.peek()[0] == "op" and self.peek()[1] in ("*", "/"):
            op = self.take("op")[1]
            node = ("arith", op, node, self.parse_unary())
        return node

    def parse_unary(self) -> Any:
        if self.peek() == ("op", "-"):
            self.take("op", "-")
            return ("neg", self.parse_unary())
        return self.parse_primary()

    def parse_primary(self) -> Any:
        kind, value = self.peek()
        if kind == "number":
            self.take("number")
            return ("lit", value)
        if kind == "string":
            self.take("string")
            return ("lit", value)
        if kind in ("true", "false", "null"):
            self.take(kind)
            return ("lit", {"true": True, "false": False, "null": None}[kind])
        if kind == "ident":
            self.take("ident")
            if self.peek() == ("op", "("):
                self.take("op", "(")
                args = []
                if self.peek() != ("op", ")"):
                    args.append(self.parse_or())
                    while self.peek() == ("op", ","):
                        self.take("op", ",")
                        args.append(self.parse_or())
                self.take("op", ")")
                if value not in _FUNCS:
                    raise ExprError(f"unknown function {value}()")
                return ("call", value, args)
            return ("name", value)
        if (kind, value) == ("op", "("):
            self.take("op", "(")
            node = self.parse_or()
            self.take("op", ")")
            return node
        raise ExprError(f"unexpected token {value!r}")


def parse(text: str) -> Any:
    if not isinstance(text, str) or not text.strip():
        raise ExprError("expression must be a non-empty string")
    return _Parser(_tokenize(text)).parse()


def _is_number(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _normalise(v: Any) -> Any:
    return None if v is None else v


def _truthy(v: Any) -> bool:
    if v is None:
        return False
    if isinstance(v, bool):
        return v
    if _is_number(v):
        return v != 0
    if isinstance(v, (str, list)):
        return len(v) > 0
    return True


def _present(v: Any) -> bool:
    if v is None:
        return False
    if isinstance(v, str):
        # "n/a" is the sentinel rules.plan_env writes for an unset field: an
        # explicit "does not apply" must read as no value, so set() is false.
        return v.strip() not in ("", "n/a")
    if isinstance(v, list):
        return len(v) > 0
    return True


def _equals(a: Any, b: Any) -> bool:
    if a is None or b is None:
        return a is None and b is None
    if isinstance(a, bool) != isinstance(b, bool):
        return False
    if _is_number(a) and _is_number(b):
        return float(a) == float(b)
    if isinstance(a, str) and isinstance(b, str):
        return a == b
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(_equals(x, y) for x, y in zip(a, b))
    return False


class _Ctx:
    def __init__(self, env: dict[str, Any], deferred: set[str]):
        self.env = env
        self.deferred = deferred
        self.missing: list[str] = []

    def get(self, name: str) -> Any:
        v = _normalise(self.env.get(name))
        if v is None and name not in self.deferred:
            self.missing.append(name)
        return v


def _eval(node: Any, ctx: _Ctx) -> Any:
    tag = node[0]
    if tag == "lit":
        return node[1]
    if tag == "name":
        return ctx.get(node[1])
    if tag == "not":
        return not _truthy(_eval(node[1], ctx))
    if tag == "and":
        left = _eval(node[1], ctx)
        if not _truthy(left):
            return False
        return _truthy(_eval(node[2], ctx))
    if tag == "or":
        left = _eval(node[1], ctx)
        if _truthy(left):
            return True
        return _truthy(_eval(node[2], ctx))
    if tag == "cmp":
        op = node[1]
        a = _eval(node[2], ctx)
        b = _eval(node[3], ctx)
        if op == "==":
            return _equals(a, b)
        if op == "!=":
            return not _equals(a, b)
        if a is None or b is None or not (_is_number(a) and _is_number(b)):
            # Ordered comparison on absent or non-numeric values is false in
            # both implementations rather than an error: plans are incomplete
            # for most of their life and rules must survive that.
            if isinstance(a, str) and isinstance(b, str):
                return {"<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b}[op]
            return False
        return {"<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b}[op]
    if tag == "in":
        needle = _eval(node[1], ctx)
        hay = [_eval(item, ctx) for item in node[2]]
        return any(_equals(needle, item) for item in hay)
    if tag == "invar":
        needle = _eval(node[1], ctx)
        hay = _eval(node[2], ctx)
        if isinstance(hay, str):
            return isinstance(needle, str) and needle in hay
        if not isinstance(hay, list):
            return False
        return any(_equals(needle, item) for item in hay)
    if tag == "arith":
        a = _eval(node[2], ctx)
        b = _eval(node[3], ctx)
        if not (_is_number(a) and _is_number(b)):
            return None
        op = node[1]
        if op == "+":
            return a + b
        if op == "-":
            return a - b
        if op == "*":
            return a * b
        if b == 0:
            return None
        return a / b
    if tag == "neg":
        v = _eval(node[1], ctx)
        return -v if _is_number(v) else None
    if tag == "call":
        return _call(node[1], node[2], ctx)
    raise ExprError(f"unknown node {tag}")


def _call(name: str, args: list[Any], ctx: _Ctx) -> Any:
    if name in ("set", "unset", "deferred", "len", "num"):
        if len(args) != 1 or args[0][0] != "name":
            raise ExprError(f"{name}() takes one field name")
        field = args[0][1]
        if name == "set":
            return _present(ctx.env.get(field)) and field not in ctx.deferred
        if name == "unset":
            return not _present(ctx.env.get(field)) or field in ctx.deferred
        if name == "deferred":
            return field in ctx.deferred
        if name == "len":
            v = ctx.env.get(field)
            return len(v) if isinstance(v, (list, str)) else 0
        return _normalise(ctx.env.get(field)) if _is_number(ctx.env.get(field)) else None
    if name == "unavail":
        if len(args) != 1 or args[0][0] != "name":
            raise ExprError("unavail() takes one metric name")
        return ctx.get(args[0][1]) is None
    if name == "count":
        # Aggregates over an episode log. The caller supplies
        # ``counts`` in the environment; absent means "nothing logged".
        if len(args) != 1 or args[0][0] != "name":
            raise ExprError("count() takes one log field name")
        counts = ctx.env.get("counts") or {}
        return counts.get(args[0][1], 0)
    values = [_eval(a, ctx) for a in args]
    if name == "abs":
        return abs(values[0]) if values and _is_number(values[0]) else None
    if name == "min":
        nums = [v for v in values if _is_number(v)]
        return min(nums) if nums else None
    if name == "max":
        nums = [v for v in values if _is_number(v)]
        return max(nums) if nums else None
    raise ExprError(f"unknown function {name}()")


def evaluate(text: str, env: dict[str, Any], deferred: Iterable[str] = ()) -> tuple[bool, list[str]]:
    """Return ``(value, missing)`` where ``missing`` lists names read as null."""
    ctx = _Ctx(dict(env), set(deferred))
    value = _eval(parse(text), ctx)
    return _truthy(value), _dedupe(ctx.missing)


def _dedupe(items: list[str]) -> list[str]:
    seen: list[str] = []
    for item in items:
        if item not in seen:
            seen.append(item)
    return seen


class _Compiled:
    def __init__(self, text: str):
        self.text = text
        self.ast = parse(text)

    def __call__(self, env: dict[str, Any], deferred: Iterable[str] = ()) -> tuple[bool, list[str]]:
        ctx = _Ctx(dict(env), set(deferred))
        return _truthy(_eval(self.ast, ctx)), _dedupe(ctx.missing)


def compile_expr(text: str):
    """Parse once, evaluate many times (used by the metric engine)."""
    return _Compiled(text)
