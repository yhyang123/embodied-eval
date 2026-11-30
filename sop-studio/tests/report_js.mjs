// Checks ui/report.js against artifacts produced by sopstudio/export.py.
// Regenerate expectations with: python3 tests/gen_report_fixtures.py
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  slug, logSchema, exampleRows, markdown, checksJson,
} from "../ui/report.js";

const here = dirname(fileURLToPath(import.meta.url));
const { cases } = JSON.parse(readFileSync(join(here, "report_fixtures.json"), "utf8"));

const diffs = [];
const norm = (v) => JSON.stringify(v, null, 1);

for (const c of cases) {
  const { plan, pattern, lang } = c;
  const pairs = [
    ["slug", slug(plan), c.slug],
    ["log_schema", norm(logSchema(plan, pattern, lang)), norm(c.log_schema)],
    ["example_rows", norm(exampleRows(plan, pattern)), norm(c.example_rows)],
    ["markdown", markdown(plan, pattern, null, lang), c.markdown],
    ["checks", norm(checksJson(plan, pattern)), norm(c.checks)],
  ];
  for (const [what, got, want] of pairs) {
    if (got === want) continue;
    let detail = "";
    if (what === "markdown") {
      const a = String(want).split("\n");
      const b = String(got).split("\n");
      for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        if (a[i] !== b[i]) {
          detail = `\n  line ${i + 1}\n  py: ${a[i]}\n  js: ${b[i]}`;
          break;
        }
      }
    } else {
      detail = `\n  py: ${String(want).slice(0, 200)}\n  js: ${String(got).slice(0, 200)}`;
    }
    diffs.push(`${c.name} ${what}${detail}`);
  }
}

if (diffs.length) {
  console.error(`FAIL: ${diffs.length} difference(s)`);
  for (const d of diffs.slice(0, 20)) console.error("  " + d);
  process.exit(1);
}
console.log(`ok: ${cases.length}/${cases.length} exported artifacts match Python`);
