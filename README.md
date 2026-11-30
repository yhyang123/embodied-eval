**English** | [中文](README.zh.md)

# embodied-eval

Companion code for **Application-Oriented Evaluation of Embodied Manipulation:
A Capability-Centered Review and Design Guide** — Yehui Yang, Zhongpu Xia, Wenrui Hu
(Anyverse Dynamics / Guangzhou University).

This repository ships the paper's overview and one runnable tool: **[SOP Studio](sop-studio/README.en.md)**,
an implementation of the five-step evaluation SOP (§4.3). Python 3.10+, **zero third-party dependencies**;
the workbench is a single offline HTML file — no build chain, no backend, no network.

## The paper in one page

A reported success rate alone does not tell you whether a robot has the capabilities a specific application
requires. To read the number you must know what the test varies, what counts as success, when it is measured,
and how components are combined. The paper reviews 20 evaluation entries (18 manipulation benchmarks, one
simulation platform, one action-representation benchmark) from 2019–2026 and produces three outputs:

| # | Output | What it says | Sections |
| --- | --- | --- | --- |
| 1 | **Capability-centered assessment framework** | For each design: the capability question it can answer, the task contrast, and the evidence needed — so "what was tested" is stated before "how high the score is" | §2, Tables 1–6 |
| 2 | **Measurement and reporting guide** | Success events, denominators, components and aggregation decide what a number means. Reanalysis of published means: **79 of 413** eligible RoboTwin pairs can strictly reverse over the randomized-weight interval; **21 of 36** entries have mixed task-level directions, and deleting one task reverses **none** of the mean-contrast signs | §3, Table 7, §3.6 |
| 3 | **Resource selection + five-step SOP** | Reuse / extend / build a resource, then check and **lock the evaluation plan before the scored run** | §4, Tables 9–10, Appendix B |

The review is a **purposive sample of designs, not a census**. The reanalyses are deterministic calculations on
published means: pairs share entries and are not independent trials, weight intervals are mathematical stress
domains rather than estimated deployment weights, and nothing here estimates a benchmark's intrinsic reliability.
Appendix B contains **worked designs, not executed experiments or validated thresholds**.

### The five steps (§4.3, Table 9)

| Step | Input | Output |
| --- | --- | --- |
| 1. Set the question and contrast | capability question, deployment condition | claim, contrast, the mistake that must stay visible |
| 2. Choose resources and protect holdouts | candidate benchmarks, assets, splits | reuse / extend / build decision, holdout and exposure record |
| 3. Set execution and trial scoring | robot/interface, reset and stop rules | trial definition, success predicate, denominator, log fields |
| 4. Set metrics and acceptance | scored trials, components | metric definitions with denominators, acceptance line |
| 5. Check and lock the plan | all of the above | locked plan, log contract, open-risk list |

Eight capability design patterns (Table 10) instantiate these steps: short single-goal completion, instruction
grounding, single-axis generalization, long-horizon execution, single-factor robustness, failure recovery,
delivery/efficiency/safety, and sim–real transfer.

## The tool: SOP Studio

SOP Studio turns "is this capability actually being tested?" into a plan that is **lockable, recomputable and
verifiable**. It does three things and only these three:

1. **Decide** — a guided five-step flow. The stepper stays pinned at the top of the page, shows each step's
   inputs and outputs, and marks where you are; one step is on screen at a time.
2. **Emit** — a reviewable design document, the log-field contract the runner must satisfy, metric definitions
   with their denominators, and rule checks.
3. **Verify** — read a real `episodes.jsonl`, check it against the field contract first, then compute the metrics
   exactly as the locked plan declares.

It does **not** run models, control robots, train, collect data, or generate plans with an LLM.

```sh
cd sop-studio
python3 -m sopstudio build          # build the offline single-file workbench
open dist/sop-studio.html           # macOS; elsewhere double-click the file
```

The shipped `sop-studio/dist/sop-studio.html` already contains all eight patterns and the whole engine —
it works offline, and its metrics, documents and hashes are byte-identical to the CLI's.

```sh
python3 -m sopstudio patterns                                  # list capability patterns
python3 -m sopstudio init instruction_grounding -o my.plan.json
python3 -m sopstudio check  my.plan.json
python3 -m sopstudio lock   my.plan.json --reason "review passed"
python3 -m sopstudio export my.plan.json --out out/            # five artifacts, --lang zh|en
python3 -m sopstudio verify my.plan.json episodes.jsonl        # exit 1 on contract / error violations
```

Semantics that are not negotiable:

- **Thresholds, trial counts and budgets are never pre-filled.** The paper's values appear as hints only.
- **Empty / not applicable / deferred are three different states.** Deferred blocks locking and is exported as a risk.
- **Locking stores a SHA-256 of the decision content** and makes the plan read-only; edits become a v2 draft that
  keeps the old hash and a reason.
- **The field contract is checked before any metric.** If the log violates it, the numbers cannot be read under
  this plan's definitions, so `verify` exits 1.

Three worked examples mirror Appendix B. Their logs are **synthetic** — they demonstrate how to read the output:

```sh
python3 -m sopstudio verify examples/ex1_sorting_pilot.plan.json examples/ex1_sorting_pilot.episodes.jsonl
```

- `ex1_sorting_pilot` — passes. Paired correctness 86.67% vs. single-trial selection accuracy 93.33%: only the
  paired number rules out a fixed-side policy.
- `ex2_bussing_delivery` — log checks 3/3 pass, yet delivery is 81.67% against a declared ≥90% gate.
  **Passing the checks is not passing acceptance.**
- `ex2_bussing_recovery` — one warning: 2 of 30 injections came too late, so recovery is computed over 29 and
  stays diagnostic instead of being pooled into delivery.

Full tool documentation: [English](sop-studio/README.en.md) · [中文](sop-studio/README.md).
The interface switches language with one button (**English by default**); exported artifacts follow `--lang`.

## Extending it

**Adding a capability means adding one `sop-studio/patterns/<id>.json`.** No pattern name, field key or metric
name is hard-coded in the engine or the UI. A pattern declares its blocks (which step each field belongs to),
its rules (`when` is the *violation* condition), its metrics (11 kinds, with `where` / `denom` / `group`) and its
log-field contract. Version rules: new optional fields → minor; new required fields or changed rules → major,
and old plans migrate to a v2 draft. See the [tool README](sop-studio/README.en.md#extending-adding-or-modifying-a-capability-pattern)
for the JSON skeleton.

## Tests

```sh
cd sop-studio
python3 -m unittest discover -s tests    # 33 engine tests (expressions, state machine, locking, rules, metrics, contract, export, versioning)
node tests/metrics_js.mjs                # 26 cases: browser metrics / counts / field contract == Python
node tests/canonical_js.mjs              # 18 cases: canonical form and SHA-256 == Python
node tests/report_js.mjs                 # 18 cases: all five artifacts == Python, in both languages
python3 examples/regen.py                # regenerate the synthetic examples (seeded, reproducible)
```

One test is a hard constraint on extensibility: `TestEveryPatternRoundTrips` walks **every** pattern through
"fill required fields → no plan errors → lock → export five artifacts → read its own example log → compute all
metrics". A new pattern that is missing rules, metrics or a matching log contract fails immediately.

## Repository layout

```
README.md / README.zh.md   paper overview and tool guide (English default, one-click switch)
sop-studio/
  sopstudio/   engine: expr / patterns / plan / rules / metrics / logs / export / cli / build
  patterns/    8 capability patterns (declarative JSON — extend here)
  ui/          workbench source (vanilla ES modules, no build chain)
  examples/    3 synthetic worked examples + generated artifacts
  tests/       Python unit tests + three Python↔JS equivalence suites
  dist/        built offline single-file workbench
```

## License and citation

Code: [MIT License](LICENSE). Software citation metadata: [CITATION.cff](CITATION.cff).
The manuscript is a draft; no peer-reviewed publication or DOI is claimed. The paper's PDF and LaTeX sources
are distributed with the manuscript, not bundled here.