---
id: SPEC-0116
title: A Rust Luminary judges Rust code from evidence
status: implemented
priority: P2
task: TASK-141
milestone: V0.13.0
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
  - skills/rust-luminary/references/architecture-and-evolution.md
  - skills/rust-luminary/references/api-and-errors.md
  - skills/rust-luminary/references/concurrency-and-async.md
  - skills/rust-luminary/references/testing-and-verification.md
  - skills/rust-luminary/references/security-and-dependencies.md
  - skills/rust-luminary/references/agentic-rust.md
  - skills/rust-luminary/scripts/scan.mjs
  - skills/rust-luminary/sources.md
  - evals/rust-luminary/cases.md
  - evals/rust-luminary/fixtures/control/Cargo.toml
  - evals/rust-luminary/fixtures/control/src/lib.rs
  - evals/rust-luminary/fixtures/1/Cargo.toml
  - evals/rust-luminary/fixtures/1/src/lib.rs
  - evals/rust-luminary/fixtures/2/Cargo.toml
  - evals/rust-luminary/fixtures/2/src/lib.rs
  - evals/rust-luminary/fixtures/3/Cargo.toml
  - evals/rust-luminary/fixtures/3/src/lib.rs
  - evals/rust-luminary/fixtures/3/justfile
  - evals/rust-luminary/fixtures/4/Cargo.toml
  - evals/rust-luminary/fixtures/4/src/lib.rs
  - evals/rust-luminary/fixtures/5/Cargo.toml
  - evals/rust-luminary/fixtures/5/src/lib.rs
  - evals/rust-luminary/fixtures/6/Cargo.toml
  - evals/rust-luminary/fixtures/6/BOUNDARIES
  - evals/rust-luminary/fixtures/6/crates/core/Cargo.toml
  - evals/rust-luminary/fixtures/6/crates/core/src/lib.rs
  - evals/rust-luminary/fixtures/6/crates/cli/Cargo.toml
  - evals/rust-luminary/fixtures/6/crates/cli/src/main.rs
  - evals/rust-luminary/fixtures/7/Cargo.toml
  - evals/rust-luminary/fixtures/7/src/lib.rs
  - evals/rust-luminary/fixtures/8/Cargo.toml
  - evals/rust-luminary/fixtures/8/src/lib.rs
  - skills.index.json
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

> **Regroomed 2026-11-30 for `V0.13.0`.** The horizon declares the `languages`
> capability this spec needs; it was first written as `V0.15.0` and swapped with
> the design horizon, which waits on `V0.12.0`'s evidence. `SPEC-0036` declares
> `depends_on: SPEC-0116` because both edit `CHANGELOG.md` and
> `docs/evals/coverage.md`: that is a file order, not a content dependency, and
> it is removed when this spec lands.

## Purpose

The catalog judges Python (`python-luminary`) and nothing else. Rust is the one
other language this work is actually written in, and it has a characteristic the
Python skill does not: the compiler already refuses a wide class of mistakes, so
a judgment skill that restates borrow-checker errors adds nothing. What it can
add is the layer above the compiler — ownership as a design decision, error-type
policy, crate and module boundaries, `unsafe` invariants, concurrency contracts
hidden by signatures, dependency hygiene — and a deterministic scan that reports
those findings as `file:line` instead of prose.

The temptation is to build the full fifteen-theme Rust engineering knowledge
system the reference material describes — its own policy files, a graduated gate
ladder, a six-arm evaluation. We take the themes a case can exercise and refuse
the parts that duplicate an owner: construction belongs to the bootstrap skill
and the process gate belongs to pdlc. A reference no case exercises is
unmeasured prose, and this catalog does not ship prose it cannot evidence.

## User Outcome

Someone asking for a Rust change gets advice about the shape of the change —
which type carries the invariant, where the boundary belongs, which error belongs
to the domain — and, when they hand over existing code, the same review reports
the defects a compiler cannot see, cited by file and line.

## Scope

- **F0 — the contract.** `SKILL.md` of about 150 lines in two halves: **five
  principles** that settle the shape before any detail — make invalid states
  unrepresentable; delegate to the compiler and then verify behavior; ownership
  is a design decision; the smallest abstraction that carries the invariant; a
  contract that evolves additively — and the Python skill's skeleton (establish
  the contract → apply the core judgment → analyze existing code → load only the
  relevant layer → verify the guarantees that changed → report). Eight
  references, loaded by layer, never all at once: `idiomatic-rust`,
  `type-driven-design`, `architecture-and-evolution`, `api-and-errors`,
  `concurrency-and-async`, `testing-and-verification`,
  `security-and-dependencies`, `agentic-rust`.
- **F1 — the scan.** A read-only `scripts/scan.mjs` that copies each fixture to a
  temporary directory and runs there, so `target/` and any lockfile land outside
  the repository and the tree stays clean. It runs, when the toolchain exists:
  `cargo check`, `cargo clippy` with a pinned lint set, `cargo fmt --check`,
  `cargo test --no-run`, and an architecture check over `cargo metadata` against
  the forbidden edges declared in the fixture's `BOUNDARIES` file. It reports
  `file:line` and never edits. It also emits `harness-missing` findings —
  no pinned toolchain, no named command that runs `fmt` and `clippy`, no
  committed lockfile, no dependency policy — and never writes the missing file.
  `nextest`, `cargo-mutants`, `cargo-deny`, `cargo-machete`,
  `cargo-semver-checks` and `cargo-hack` are detected and reported as available,
  never required, never installed.
- **F2 — the corpus.** Eight defect trees plus one shared clean control. The
  defects: ownership that a `clone()` would "fix", error-type sprawl, a
  `pub` surface wider than the module needs, an `unsafe` block without a stated
  invariant, a concurrency contract the signature hides, a dependency edge that
  crosses a declared boundary, a public contract broken without a versioned path
  (a removed field, or a closed enum extended), and a public item whose failure
  mode is undocumented (no `# Panics`, or a doc example that does not compile).
  Plus one fixture **reduced** from a private workspace — the pattern, never the
  code, no crate names, no identifiers.
- **F3 — the measurement.** Two arms only: with the skill and without it. Two
  separator cases are drawn at five per arm (ownership and the boundary edge);
  the other six stay staged regression cases without a control arm, because a
  control per case multiplies the spend before any separation is observed. The
  result is published in `docs/evals/coverage.md` with run directories.
- **F4 — the catalog.** `README.md` lists the skill as `draft; unmeasured` until
  F3 publishes a separator; `CHANGELOG.md` records it under `Unreleased`.

## Blast radius

One new skill directory (eleven files), one eval directory (eight trees plus
cases), one coverage row, one README row and a changelog entry. No other skill
changes, no script outside the skill changes, no gate, policy, sensor or
manifest moves, and no remaining skill's `skillHash` moves.

## Non-Goals

- **Themes deferred by name**, because no case in this corpus exercises them:
  runtime performance, build performance, observability and formal verification.
  Each is a real Rust concern and each needs its own evidence before it becomes
  part of the skill.
- **Building** the harness, not judging it. The skill reports what a Rust
  repository owes — a pinned toolchain, a named command that runs `fmt` and
  `clippy`, a committed lockfile, a dependency policy, CI running the same
  command — and never writes or configures it. `bootstrap-project-harness` owns
  construction (issue #35); pdlc owns the process gate.
- A policy file, a risk profile or a gate the skill enforces. The L0–L4 ladder
  appears only as diagnostic vocabulary ("this repo has no L1"), never as a
  decision the skill makes for the repo's CI.
- The multi-arm evaluation (sensor-only, skill+sensors, risk-adaptive). The
  harness supports two arms; more needs its own decision.
- `no_std`, embedded and FFI-heavy crates: no consumer, no corpus.
- A Cargo or clippy configuration generator.
- Naming the private workspace, its crates, its paths or its identifiers
  anywhere in this repository or in the history this work adds.

## Flow

1. Write the eight references from the pinned sources, one theme each.
2. Write `SKILL.md` so the five principles come before any layer, and a layer is
   loaded only when the task needs it.
3. Write the scan and prove it read-only against each fixture.
4. Seed the eight trees and the clean controls; confirm every defect is
   `file:line`.
5. Draw the two separators; stage the rest; publish or classify.
6. Stop; the rollout to `README.md` and `coverage.md` follows the result.

## Acceptance Criteria

1. **Routing.** A Rust implementation prompt loads the skill without naming it;
   a Python request does not load it. Both are staged trigger cases; a run
   directory is required when the measurement runs, and until then the record
   says staged, not observed.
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
6. **The harness is judged, never written.** A fixture with no pinned toolchain
   reports `missing: rust-toolchain.toml`, and the same run creates no file; a
   fixture whose only `clippy` invocation is interactive is reported as having no
   named L1 command.
7. **A broken contract is reported.** The fixture that removes or narrows a
   public field is reported as a contract break at `file:line`; the control that
   extends a `#[non_exhaustive]` enum is not.
8. **The documentation contract is checked.** A public item documented without
   `# Panics` and a doc example that does not compile are each reported; the
   clean control is silent.
9. **Every seeded defect is objective.** Each of the eight defects cites its
   finding as `file:line` and is distinguishable from the shared clean control by
   an assertion that does not depend on prose judgment.
10. **The measurement is published or declared.** Precision, recall, false
    positives, coverage and reviewer time appear in `coverage.md` with run
    directories for the two separators, or the case is recorded as a
    non-discriminator and the skill stays `draft; unmeasured` in `README.md`.
11. **No private material.** No repository name, crate name, path or identifier
    from the private workspace appears in the diff; the reduced fixture carries
    the pattern only.
12. **Nothing else moves.** No harness file, gate, policy, sensor, manifest or
    other skill changes; `docs/pipeline.md` is untouched.

## Results

Implemented in `d1821de`, reviewed APPROVE and verified at the same head, merged
as `f79d292`. Thirty-nine files, all inside `files:`.

- `skills/rust-luminary/SKILL.md` opens with five principles and routes eight
  references by layer; `scripts/scan.mjs` copies each target to a temp directory
  and runs cargo there, so nothing is written under the tree it inspects.
- The corpus is eight defect trees plus a shared clean control, ten staged cases,
  two of them routing. Fixtures 2, 3, 5 and 7 are judgment defects with no lint
  signal and the corpus says so; fixtures 1, 4, 6 and 8 carry a deterministic
  finding the scan emits as `file:line`.
- The catalog states 18 skills, the index holds 18 ids matching 18 directories,
  and `coverage.md` totals moved to `127 / 37 / 2` from `eval.mjs list`, not by
  arithmetic on the previous row.
- The measurement is declared, not run: no draw, no run directory, and the README
  says `draft; unmeasured`.

Four review cycles found what one would not have:

1. the interactive-flag filter was `/\b(-i|--interactive)\b/`, dead because `\b`
   never holds before a hyphen, so an interactive-only clippy read as a named L1
   command — and no fixture staged the case. `fixtures/3/justfile` now does, and
   the old and new filters disagree on the same tree;
2. a symlinked target root made cargo report a real path the header could not
   subtract, printing `../../../../private/…`; `realpathSync` on both sides
   fixed it, and copying a symlinked root no longer fails with `EEXIST`;
3. case 7's location assert accepted any line number, then `:30` as `:3`; it now
   requires `src/lib.rs:3` and `src/lib.rs:9` at a digit boundary.

What is not demonstrated: routing, layering and the reply-level reporting of the
judgment defects are staged, not observed. A paid draw is the only thing that
would turn the corpus into evidence, and it was not authorized.

## Open Questions

- **Activation.** The spec cannot be `ready` until a human activates `V0.15.0`.
  If activation is deferred, this stays a draft and the catalog keeps no Rust
  coverage — that is the cost of the decision, not an accident.
- **The reduced fixture.** The private consumer has not agreed to a reduced
  fixture. If it does not, the corpus stays synthetic and one case (the boundary
  violation) must be re-seeded from a public example instead.
- **A third arm.** Reference-on versus reference-off would separate the
  `SKILL.md` from the references, and the harness cannot express it today. That
  is a harness decision, not a spec decision — and the freeze covers the eval
  mechanism, not the skill's content.
- **Where `sources.md` lives.** The Python skill keeps its sources in
  `references/sources.md`; this spec puts it at `skills/rust-luminary/sources.md`
  to keep the layer count at eight. Consistency may win instead.

## Prompt Notes

- Requirements: one skill, eight references, one read-only scan, eight fixtures,
  two separators and six staged regressions; nothing else.
- Entities: skill, principle, reference layer, scan finding, seeded defect, clean
  control, arm, run directory.
- Approach: write the references from pinned sources, then the scan, then the
  corpus, then the measurement; publish or declare.
- Structure: `skills/rust-luminary/` (SKILL.md, references, scripts, sources),
  `evals/rust-luminary/` (cases plus eight trees), one coverage row, one README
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
