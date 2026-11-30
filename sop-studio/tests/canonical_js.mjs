// Checks ui/hash.js against canonical forms produced by plan.py.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { canonicalPlan, fingerprint, sha256Hex } from "../ui/hash.js";

const here = dirname(fileURLToPath(import.meta.url));
const cases = JSON.parse(readFileSync(join(here, "canonical_fixtures.json"), "utf8"));

const diffs = [];
for (const c of cases) {
  const gotCanon = canonicalPlan(c.plan);
  if (gotCanon !== c.canonical) {
    diffs.push(`${c.name} canonical\n  py: ${c.canonical}\n  js: ${gotCanon}`);
    continue;
  }
  const gotHash = fingerprint(c.plan);
  if (gotHash !== c.fingerprint) {
    diffs.push(`${c.name} fingerprint py=${c.fingerprint} js=${gotHash}`);
  }
}

// SHA-256 primitives, independent of the plan logic.
const vectors = [
  ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
  ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
  ["a".repeat(1000), null],
];
for (const [text, want] of vectors) {
  const got = sha256Hex(text);
  if (want && got !== want) diffs.push(`sha256(${JSON.stringify(text.slice(0, 12))}) got ${got}`);
}

if (diffs.length) {
  console.error(`FAIL: ${diffs.length} difference(s)`);
  for (const d of diffs.slice(0, 20)) console.error("  " + d);
  process.exit(1);
}
console.log(`ok: ${cases.length}/${cases.length} canonical forms and hashes match Python`);
