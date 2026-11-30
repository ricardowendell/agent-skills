---
id: SPEC-0116
title: A Rust Luminary judges Rust code from evidence
status: draft
priority: P2
task: TASK-141
milestone: V0.15.0
capabilities: [languages, evals]
created_at: 2026-11-30
updated_at: 2026-11-30
source_docs:
  - https://github.com/ricardowendell/agent-skills/issues/34
  - backlog/tasks/task-141 - skill-a-rust-luminary-that-judges-rust-code-from-evidence.md
  - skills/python-luminary/SKILL.md
  - docs/milestones/V0.15.0.md
related_decisions: []
depends_on: []
blocks: []
files:
  - skills/rust-luminary/SKILL.md
  - skills/rust-luminary/references/idiomatic-rust.md
  - skills/rust-luminary/references/type-driven-design.md
  - skills/rust-luminary/references/architecture-and-crates.md
  - skills/rust-luminary/references/api-and-errors.md
  - skills/rust-luminary/references/concurrency-and-async.md
  - skills/rust-luminary/references/testing-and-verification.md
  - skills/rust-luminary/references/security-and-dependencies.md
  - skills/rust-luminary/references/agentic-rust.md
  - skills/rust-luminary/scripts/scan.mjs
  - skills/rust-luminary/sources.md
  - evals/rust-luminary/cases.md
  - docs/evals/coverage.md
  - README.md
  - CHANGELOG.md
  - docs/specs/active/SPEC-0116-rust-luminary.md
tests:
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0116-rust-luminary.md --base main
---

# SPEC-0116: A Rust Luminary judges Rust code from evidence

> **Draft until `V0.15.0` is active.** The horizon declares the `languages`
> capability this spec needs; activation is a human commit in
> `docs/pipeline.md`. Nothing here is dispatched before that.

## Purpose

The catalog judges Python (`python-luminary`) and nothing else. Rust is the one
other language this work is actually written in, and it has a characteristic the
Python skill does not: the compiler already refuses a wide class of mistakes, so
a judgment skill that restates borrow-checker errors adds nothing. What it can
add is the layer above the compiler — ownership as a design decision, error-type
policy, crate and module boundaries, `unsafe` invariants, concurrency contracts
hidden by signatures, dependency hygiene — and a deterministic scan that reports
those findings as `file:line` instead of prose.

The temptation is to build a fifteen-theme Rust engineering knowledge system
with its own policy files and a graduated gate ladder. That is out of scope here
for one reason: a reference no case exercises is unmeasured prose, and this
catalog does not ship prose it cannot evidence.

## User Outcome

Someone asking for a Rust change gets advice about the shape of the change —
which type carries the invariant, where the boundary belongs, which error belongs
to the domain — and, when they hand over existing code, the same review reports
the defects a compiler cannot see, cited by file and line.

## Scope

- **F0 — the contract.** `SKILL.md` of about 150 lines, same skeleton as the
  Python skill: establish the contract → apply the core judgment → analyze
  existing code → load only the relevant layer → verify the guarantees that
  changed → report. Eight references, loaded by layer, not all at once:
  `idiomatic-rust`, `type-driven-design`, `architecture-and-crates`,
  `api-and-errors`, `concurrency-and-async`, `testing-and-verification`,
  `security-and-dependencies`, `agentic-rust`.
- **F1 — the scan.** A read-only `scripts/scan.mjs` that runs, when the toolchain
  exists: `cargo check`, `cargo clippy` with a pinned lint set, `cargo fmt
  --check`, `cargo test --no-run`, and an architecture check over
  `cargo metadata` (a dependency direction the fixture declares forbidden). It
  reports `file:line` and never edits. `nextest`, `cargo-mutants`, `cargo-deny`,
  `cargo-machete`, `cargo-semver-checks` and `cargo-hack` are detected and
  reported as available, never required, never installed.
- **F2 — the corpus.** Six small trees, each with one seeded defect and one
  clean control: ownership that a `clone()` would "fix", error-type sprawl, a
  `pub` surface wider than the module needs, an `unsafe` block without a stated
  invariant, a concurrency contract the signature hides, and a dependency edge
  that crosses a declared boundary. Plus one fixture **reduced** from a private
  workspace — the pattern, never the code, no crate names, no identifiers.
- **F3 — the measurement.** Two arms only: with the skill and without it, five
  draws per arm on the same model the Python skill used, a seeded-defect
  separator and a clean control, published in `docs/evals/coverage.md` with run
  directories.
- **F4 — the catalog.** `README.md` lists the skill as `draft; unmeasured` until
  F3 publishes a separator; `CHANGELOG.md` records it under `Unreleased`.

## Blast radius

One new skill directory (nine files), one eval directory (six trees plus cases),
one coverage row, one README row and a changelog entry. No other skill changes,
no script outside the skill changes, no gate, policy, sensor or manifest moves,
and no remaining skill's `skillHash` moves.

## Non-Goals

- **Themes deferred by name**, because no case in this corpus exercises them:
  runtime performance, build performance, observability, documentation, harness
  engineering and formal verification. Each is a real Rust concern and each
  needs its own evidence before it becomes a reference.
- A policy file, a risk profile or a graduated gate ladder (L0–L4) inside the
  skill. That is harness work, it is frozen, and this repository already owns a
  harness.
- The multi-arm evaluation (sensor-only, skill+sensors, risk-adaptive). The
  harness supports two arms; more needs its own decision.
- `no_std`, embedded and FFI-heavy crates: no consumer, no corpus.
- A Cargo or clippy configuration generator.
- Naming the private workspace, its crates, its paths or its identifiers
  anywhere in this repository or in the history this work adds.

## Flow

1. Write the eight references from the pinned sources, one theme each.
2. Write `SKILL.md` so a layer is loaded only when the task needs it.
3. Write the scan and prove it read-only against each fixture.
4. Seed the six trees and the clean controls; confirm every defect is `file:line`.
5. Draw the two arms; publish or classify as a non-discriminator.
6. Stop; the rollout to `README.md` and `coverage.md` follows the result.

## Acceptance Criteria

1. **Routing.** A Rust implementation prompt loads the skill without naming it;
   a Python request does not load it. Both are trigger cases with run
   directories.
2. **Layering.** The skill loads one or two references for a focused task; a
   run that loads all eight is a defect in the "load only the relevant layer"
   step and is reported as such.
3. **The scan is read-only.** It makes no write under any fixture, is idempotent
   across two consecutive runs, and leaves `git status` clean.
4. **The scan degrades by name.** With `cargo` absent it reports
   `toolchain-missing: cargo` and still emits the architecture check, or names
   why that check cannot run.
5. **The architecture check is deterministic.** `cargo metadata` yields the
   dependency graph, and the fixture with a forbidden edge fails with the two
   crate names; the clean control passes.
6. **Every seeded defect is objective.** Each of the six trees cites its defect
   as `file:line` and is distinguishable from its clean control by an assertion
   that does not depend on prose judgment.
7. **The measurement is published or declared.** Precision, recall, false
   positives, coverage and reviewer time appear in `coverage.md` with run
   directories, or the case is recorded as a non-discriminator and the skill
   stays `draft; unmeasured` in `README.md`.
8. **No private material.** No repository name, crate name, path or identifier
   from the private workspace appears in the diff; the reduced fixture carries
   the pattern only.
9. **Nothing else moves.** No harness file, gate, policy, sensor, manifest or
   other skill changes; `docs/pipeline.md` is untouched.

## Open Questions

- **Activation.** The spec cannot be `ready` until a human activates `V0.15.0`.
  If activation is deferred, this stays a draft and the catalog keeps no Rust
  coverage — that is the cost of the decision, not an accident.
- **The reduced fixture.** The private consumer has not agreed to a reduced
  fixture. If it does not, the corpus stays synthetic and one case (the boundary
  violation) must be re-seeded from a public example instead.
- **A third arm.** Reference-on versus reference-off would separate the
  `SKILL.md` from the references, and the harness cannot express it today. That
  is a harness decision under freeze, not a spec decision.
- **Where `sources.md` lives.** The Python skill keeps its sources in
  `references/sources.md`; this spec puts it at `skills/rust-luminary/sources.md`
  to keep the layer count at eight. Consistency may win instead.

## Prompt Notes

- Requirements: one skill, eight references, one read-only scan, six fixtures,
  one two-arm measurement; nothing else.
- Entities: skill, reference layer, scan finding, seeded defect, clean control,
  arm, run directory.
- Approach: write the references from pinned sources, then the scan, then the
  corpus, then the measurement; publish or declare.
- Structure: `skills/rust-luminary/` (SKILL.md, references, scripts, sources),
  `evals/rust-luminary/` (cases plus six trees), one coverage row, one README
  row.
- Operations: pin the sources first; write each reference against its theme;
  prove the scan read-only per fixture; seed defects that a non-prose assertion
  can catch; draw five per arm; record or classify.
- Norms: English; the skill is judgment, not a `cargo` wrapper; the compiler is
  not restated; a deferred theme stays deferred until a case exists.
- Safeguards: never install a tool; never edit on the scan; never weaken a
  fixture to manufacture a separator; never name the private consumer; no new
  assertion kind, command or gate.
- Sources to pin: Effective Rust, Rust for Rustaceans, the Rust API Guidelines,
  Microsoft's Pragmatic Rust Guidelines, the Rust Performance Book (for the
  deferred theme), the Cargo Book, the Rustonomicon, the Async Rust Book and the
  RustSec advisory database.
- Tests: routing and layering trigger runs; the scan's read-only and
  toolchain-missing behaviour; the architecture fixture; the six seeded defects;
  the published or declared measurement.
