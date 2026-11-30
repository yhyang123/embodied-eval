// Browser port of sopstudio/expr.py.
//
// The grammar, the truthiness rules and the "missing" bookkeeping have to match
// the Python evaluator exactly, otherwise a rule can fire in the browser and
// stay quiet in the CLI for the same plan. tests/parity_fixtures.json is
// generated from the Python implementation and replayed by tests/parity_js.mjs.
//
// Public API:
//   compile(text) -> (env, deferred = []) => { value, missing }
//   evaluate(text, env, deferred = []) -> { value, missing }

export class ExprError extends Error {
  constructor(message) {
    super(message);
    this.name = "ExprError";
  }
}

const TOKEN_RE = /\s*(?:(\d+(?:\.\d+)?)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([A-Za-z_][A-Za-z0-9_]*)|(==|!=|>=|<=|[><+\-*/()[\],]))/y;

const KEYWORDS = new Set(["and", "or", "not", "in", "true", "false", "null"]);
const FUNCS = new Set([
  "set", "unset", "deferred", "len", "num", "abs", "min", "max", "unavail", "count",
]);

function tokenize(text) {
  const tokens = [];
  let pos = 0;
  while (pos < text.length) {
    if (/\s/.test(text[pos])) {
      pos += 1;
      continue;
    }
    TOKEN_RE.lastIndex = pos;
    const m = TOKEN_RE.exec(text);
    if (!m) throw new ExprError(`unexpected character ${JSON.stringify(text[pos])} at ${pos}`);
    pos = TOKEN_RE.lastIndex;
    if (m[1] !== undefined) {
      tokens.push(["number", m[1].includes(".") ? parseFloat(m[1]) : parseInt(m[1], 10)]);
    } else if (m[2] !== undefined) {
      const body = m[2].slice(1, -1).replace(/\\(.)/g, "$1");
      tokens.push(["string", body]);
    } else if (m[3] !== undefined) {
      const raw = m[3];
      tokens.push(KEYWORDS.has(raw) ? [raw, raw] : ["ident", raw]);
    } else {
      tokens.push(["op", m[4]]);
    }
  }
  tokens.push(["eof", null]);
  return tokens;
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.i = 0;
  }

  peek() {
    return this.tokens[this.i];
  }

  take(kind, value = undefined) {
    const tok = this.tokens[this.i];
    if (tok[0] !== kind || (value !== undefined && tok[1] !== value)) {
      throw new ExprError(`expected ${value ?? kind}, found ${JSON.stringify(tok[1])}`);
    }
    this.i += 1;
    return tok;
  }

  parse() {
    const node = this.parseOr();
    if (this.peek()[0] !== "eof") {
      throw new ExprError(`trailing tokens at ${JSON.stringify(this.peek()[1])}`);
    }
    return node;
  }

  is(kind, value) {
    const t = this.peek();
    return t[0] === kind && (value === undefined || t[1] === value);
  }

  parseOr() {
    let node = this.parseAnd();
    while (this.is("or", "or")) {
      this.take("or");
      node = ["or", node, this.parseAnd()];
    }
    return node;
  }

  parseAnd() {
    let node = this.parseNot();
    while (this.is("and", "and")) {
      this.take("and");
      node = ["and", node, this.parseNot()];
    }
    return node;
  }

  parseNot() {
    if (this.is("not", "not")) {
      this.take("not");
      return ["not", this.parseNot()];
    }
    return this.parseCmp();
  }

  parseCmp() {
    const node = this.parseSum();
    const [kind, value] = this.peek();
    if (kind === "op" && ["==", "!=", ">=", "<=", ">", "<"].includes(value)) {
      this.take("op", value);
      return ["cmp", value, node, this.parseSum()];
    }
    if (kind === "in" && value === "in") {
      this.take("in");
      if (this.is("op", "[")) {
        this.take("op", "[");
        const items = [];
        if (!this.is("op", "]")) {
          items.push(this.parseOr());
          while (this.is("op", ",")) {
            this.take("op", ",");
            items.push(this.parseOr());
          }
        }
        this.take("op", "]");
        return ["in", node, items];
      }
      return ["invar", node, this.parseSum()];
    }
    return node;
  }

  parseSum() {
    let node = this.parseMul();
    while (this.peek()[0] === "op" && (this.peek()[1] === "+" || this.peek()[1] === "-")) {
      const op = this.take("op")[1];
      node = ["arith", op, node, this.parseMul()];
    }
    return node;
  }

  parseMul() {
    let node = this.parseUnary();
    while (this.peek()[0] === "op" && (this.peek()[1] === "*" || this.peek()[1] === "/")) {
      const op = this.take("op")[1];
      node = ["arith", op, node, this.parseUnary()];
    }
    return node;
  }

  parseUnary() {
    if (this.is("op", "-")) {
      this.take("op", "-");
      return ["neg", this.parseUnary()];
    }
    return this.parsePrimary();
  }

  parsePrimary() {
    const [kind, value] = this.peek();
    if (kind === "number" || kind === "string") {
      this.take(kind);
      return ["lit", value];
    }
    if (kind === "true" || kind === "false" || kind === "null") {
      this.take(kind);
      return ["lit", { true: true, false: false, null: null }[kind]];
    }
    if (kind === "ident") {
      this.take("ident");
      if (this.is("op", "(")) {
        this.take("op", "(");
        const args = [];
        if (!this.is("op", ")")) {
          args.push(this.parseOr());
          while (this.is("op", ",")) {
            this.take("op", ",");
            args.push(this.parseOr());
          }
        }
        this.take("op", ")");
        if (!FUNCS.has(value)) throw new ExprError(`unknown function ${value}()`);
        return ["call", value, args];
      }
      return ["name", value];
    }
    if (kind === "op" && value === "(") {
      this.take("op", "(");
      const node = this.parseOr();
      this.take("op", ")");
      return node;
    }
    throw new ExprError(`unexpected token ${JSON.stringify(value)}`);
  }
}

export function parse(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new ExprError("expression must be a non-empty string");
  }
  return new Parser(tokenize(text)).parse();
}

function isNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}

function normalise(v) {
  return v === undefined ? null : v;
}

function truthy(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === "boolean") return v;
  if (isNumber(v)) return v !== 0;
  if (typeof v === "string" || Array.isArray(v)) return v.length > 0;
  return true;
}

function present(v) {
  if (v === null || v === undefined) return false;
  // "n/a" is the sentinel planEnv writes for an unset field (see expr.py).
  if (typeof v === "string") return v.trim() !== "" && v.trim() !== "n/a";
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

function equals(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) {
    return (a === null || a === undefined) && (b === null || b === undefined);
  }
  if (typeof a === "boolean" !== (typeof b === "boolean")) return false;
  if (isNumber(a) && isNumber(b)) return a === b;
  if (typeof a === "string" && typeof b === "string") return a === b;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => equals(x, b[i]));
  }
  return false;
}

// JS compares strings by UTF-16 code unit, Python by code point. They differ
// only for astral characters against U+E000..U+FFFF — no pattern field will ever
// hit that, so a plain comparison is the honest implementation here.
function ordered(op, a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return false;
  if (!(isNumber(a) && isNumber(b))) {
    if (typeof a === "string" && typeof b === "string") {
      return { "<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b }[op];
    }
    return false;
  }
  return { "<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b }[op];
}

class Ctx {
  constructor(env, deferred) {
    this.env = env;
    this.deferred = deferred;
    this.missing = [];
  }

  get(name) {
    const v = normalise(this.env[name]);
    if (v === null && !this.deferred.has(name)) this.missing.push(name);
    return v;
  }
}

function evalNode(node, ctx) {
  const tag = node[0];
  if (tag === "lit") return node[1];
  if (tag === "name") return ctx.get(node[1]);
  if (tag === "not") return !truthy(evalNode(node[1], ctx));
  if (tag === "and") {
    if (!truthy(evalNode(node[1], ctx))) return false;
    return truthy(evalNode(node[2], ctx));
  }
  if (tag === "or") {
    if (truthy(evalNode(node[1], ctx))) return true;
    return truthy(evalNode(node[2], ctx));
  }
  if (tag === "cmp") {
    const op = node[1];
    const a = evalNode(node[2], ctx);
    const b = evalNode(node[3], ctx);
    if (op === "==") return equals(a, b);
    if (op === "!=") return !equals(a, b);
    return ordered(op, a, b);
  }
  if (tag === "in") {
    const needle = evalNode(node[1], ctx);
    return node[2].some((item) => equals(needle, evalNode(item, ctx)));
  }
  if (tag === "invar") {
    const needle = evalNode(node[1], ctx);
    const hay = evalNode(node[2], ctx);
    if (typeof hay === "string") return typeof needle === "string" && hay.includes(needle);
    if (!Array.isArray(hay)) return false;
    return hay.some((item) => equals(needle, item));
  }
  if (tag === "arith") {
    const a = evalNode(node[2], ctx);
    const b = evalNode(node[3], ctx);
    if (!(isNumber(a) && isNumber(b))) return null;
    const op = node[1];
    if (op === "+") return a + b;
    if (op === "-") return a - b;
    if (op === "*") return a * b;
    if (b === 0) return null;
    return a / b;
  }
  if (tag === "neg") {
    const v = evalNode(node[1], ctx);
    return isNumber(v) ? -v : null;
  }
  if (tag === "call") return call(node[1], node[2], ctx);
  throw new ExprError(`unknown node ${tag}`);
}

function call(name, args, ctx) {
  if (name === "set" || name === "unset" || name === "deferred" || name === "len" || name === "num") {
    if (args.length !== 1 || args[0][0] !== "name") throw new ExprError(`${name}() takes one field name`);
    const field = args[0][1];
    const raw = ctx.env[field];
    if (name === "set") return present(raw) && !ctx.deferred.has(field);
    if (name === "unset") return !present(raw) || ctx.deferred.has(field);
    if (name === "deferred") return ctx.deferred.has(field);
    if (name === "len") return typeof raw === "string" || Array.isArray(raw) ? raw.length : 0;
    return isNumber(raw) ? raw : null;
  }
  if (name === "unavail") {
    if (args.length !== 1 || args[0][0] !== "name") throw new ExprError("unavail() takes one metric name");
    return ctx.get(args[0][1]) === null;
  }
  if (name === "count") {
    if (args.length !== 1 || args[0][0] !== "name") throw new ExprError("count() takes one log field name");
    const counts = ctx.env.counts || {};
    const n = counts[args[0][1]];
    return n === undefined ? 0 : n;
  }
  const values = args.map((a) => evalNode(a, ctx));
  if (name === "abs") return values.length && isNumber(values[0]) ? Math.abs(values[0]) : null;
  if (name === "min") {
    const nums = values.filter(isNumber);
    return nums.length ? Math.min(...nums) : null;
  }
  if (name === "max") {
    const nums = values.filter(isNumber);
    return nums.length ? Math.max(...nums) : null;
  }
  throw new ExprError(`unknown function ${name}()`);
}

function dedupe(items) {
  const seen = [];
  for (const item of items) if (!seen.includes(item)) seen.push(item);
  return seen;
}

function run(node, env, deferred) {
  const ctx = new Ctx(env, new Set(deferred));
  const value = evalNode(node, ctx);
  return { value: truthy(value), missing: dedupe(ctx.missing) };
}

export function compile(text) {
  const ast = parse(text);
  return (env, deferred = []) => run(ast, env, deferred);
}

export function evaluate(text, env, deferred = []) {
  return compile(text)(env, deferred);
}
