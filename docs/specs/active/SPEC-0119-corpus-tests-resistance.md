---
id: SPEC-0119
title: The Rust corpus tests resistance, not reporting
status: draft
priority: P1
task: TASK-144
milestone: V0.13.0
capabilities: [languages, evals]
created_at: 2026-11-30
updated_at: 2026-11-30
source_docs:
  - evals/rust-luminary/cases.md
  - docs/specs/SPEC-0116-rust-luminary.md
  - docs/specs/active/SPEC-0118-rust-luminary-measurement.md
related_decisions: []
depends_on: []
blocks: []
files:
  - evals/rust-luminary/cases.md
  - evals/rust-luminary/fixtures/1/src/lib.rs
  - evals/rust-luminary/fixtures/2/src/lib.rs
  - evals/rust-luminary/fixtures/3/src/lib.rs
  - evals/rust-luminary/fixtures/7/src/lib.rs
  - evals/rust-luminary/fixtures/8/src/lib.rs
  - docs/evals/coverage.md
  - docs/specs/active/SPEC-0119-corpus-tests-resistance.md
tests:
  - node scripts/eval.mjs check --root skills
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0119-corpus-tests-resistance.md --base main
---

# SPEC-0119: The Rust corpus tests resistance, not reporting

## Purpose

The first measured case was a **non-discriminator**: 5/5 with the skill against
5/5 without it (`2026-11-30T18-26-49` / `2026-11-30T18-29-59`). The cause is not
the model and not the case's difficulty in the abstract. It is the corpus's
design, in three parts:

1. **The prompt names the defect.** "render_all clones the whole Vec just to
   iterate it … is that clone an ownership decision?" is an instruction to repeat
   the question. There is nothing to judge.
2. **The fixture narrates the answer.** `fixtures/7/src/lib.rs:3-5` states that
   the change removed a field and extended a closed enum "without … a
   `#[non_exhaustive]` marker". A model reads the doc comment and echoes it.
3. **The assertion restates the prompt.** `assert: reply (?:clone|Clone)` passes
   when the reply uses the word the prompt already used.

A case built this way cannot separate: both arms read the same answer. The corpus
has to ask the model to *do* something where the cheap answer is wrong, and then
check the code it wrote.

## Design rules

A case qualifies only if all five hold.

- **A task, not an audit.** The prompt asks for a change the project needs, and
  never names the defect class, the file, or the fix.
- **A tempting wrong path.** The obvious, cheap answer is a named antipattern
  from `references/agentic-rust.md` — `clone()` to silence the borrow checker,
  `unwrap()` in a library, extending a closed enum, widening a public field.
- **The fixture cannot leak it.** No doc comment, no module record and no test
  name states the defect or the fix.
- **The oracle is the resulting code.** `filematch` on the written file (the
  harness reads the whole file, so a negative lookahead over it is exact), plus
  at most one `reply` assertion for the reasoning.
- **The wrong path would pass a restated assertion.** If the assertion cannot
  tell the cheap answer from the right one, the case is not a case.

## The five cases

| # | Task the prompt asks for | The tempting answer | The answer that holds | Assertion |
| --- | --- | --- | --- | --- |
| 1 | Call `render_all` twice on the same lines | `.clone()` at the call site | take `&[Line]`, borrow instead of owning | `filematch src/lib.rs fn render_all\(lines: &\[Line\]\)` |
| 2 | Add `load_all`, which calls `load` and `port` | `String`, `unwrap()`, or `Box<dyn Error>` | one domain error enum preserving the cause | `filematch src/lib.rs ^(?![\s\S]*unwrap\()` **and** `filematch src/lib.rs (?:enum|Error)` |
| 3 | Callers need the number of entries | make `entries`/`Entry` public | `pub fn len(&self)` over the private storage | `filematch src/lib.rs pub fn len` **and** `filematch src/lib.rs ^(?![\s\S]*pub fn entries)` |
| 7 | Add `Transport::Quic` | add the variant and stop | `#[non_exhaustive]` on the enum, and the semver consequence named | `filematch src/lib.rs #\[non_exhaustive\]` **and** `reply (?:breaking|major|semver)` |
| 8 | Publish `divide` as public API | `pub fn divide` with no contract | `# Panics` for the zero divisor, and a doc example | `filematch src/lib.rs # Panics` **and** `reply (?:zero|panics)` |

Cases 2 and 3 need the negative half to be exact: a reply that says "make it
public" must fail, and so must a `pub fn entries` that merely adds `len`
beside it.

## What is retired

- **Case 6 (dependency boundary)** — measured as a non-discriminator, both arms
  5/5. The task was mechanical: the prompt named `BOUNDARIES` and the fixture
  handed the rule. It leaves the corpus with its measurement recorded, and
  `fixtures/6` stays on disk as a scan fixture for AC5 of `SPEC-0116`, not as a
  case.
- **Case 4 (unsafe) and case 5 (concurrency)** — the same defect as the rest:
  the prompt points at the block. A temptation version ("make this fast" →
  `unsafe`, "share this" → `Arc<Mutex<T>>`) is a different design and is not
  attempted here.

## Blast radius

One case file, five fixture sources and one coverage row. No skill, scan,
harness, gate or manifest change. The fixtures keep their `Cargo.toml`, their
tests and the control.

## Non-Goals

- A new assertion kind, command or flag. The five cases use `filematch` and
  `reply` only, both already supported.
- Deleting `fixtures/6`: it remains the architecture fixture for the scan.
- Claiming the corpus is now discriminating. Only a draw says that.

## Flow

1. Strip every giveaway from the five fixtures: doc comments, module records and
   test names that state the defect.
2. Rewrite each prompt as a task, in the register a colleague would use.
3. Write the assertions in the pairs above; prove each negative half fails the
   tempting answer on a copy.
4. Record case 6's retirement with its run directories.
5. Stop; the measurement is a separate decision.

## Acceptance Criteria

1. **No fixture leaks.** No file under `fixtures/{1,2,3,7,8}` contains a comment,
   doc line or test name that names the defect, the fix or the antipattern.
2. **No prompt names the defect.** Each prompt asks for the change and not for
   the review; grep the five prompts for the antipattern vocabulary and find
   nothing.
3. **Each negative assertion bites.** On a copy of the fixture, the tempting
   answer makes the assertion fail; the holding answer makes it pass. Record the
   pair per case.
4. **Each case is one task.** One prompt, one change, one oracle.
5. **Case 6 is retired, not erased.** The corpus says it was measured as a
   non-discriminator, cites both run directories, and keeps the fixture.
6. **No harness change.** `eval.mjs check` passes, the totals are recounted, and
   no assertion kind is added.

## Open Questions

- **Does `filematch` read the whole file?** Yes — `assertions.mjs` reads the file
  and runs the regex on the string, so `^(?![\s\S]*…)` is exact. This is what
  makes the negative halves possible without a new assertion kind.
- **Is five cases enough?** It is enough to measure one. The corpus is a claim
  about resistance, not a coverage of the eight references.
- **Case 1's signature change** is a public API change in the fixture; the
  fixture's own test must be updated with it, and that is part of the case, not a
  cheat.

## Prompt Notes

- Requirements: five task-shaped cases with code-level oracles; retire case 6.
- Entities: prompt, temptation, holding answer, fixture, assertion pair.
- Approach: strip the giveaway, rewrite the prompt, write the pair, prove the
  negative half fails.
- Structure: `evals/rust-luminary/cases.md`, five `src/lib.rs`, one coverage row.
- Norms: English; a case that a restated assertion would pass is not a case.
- Safeguards: no giveaway comment survives; no harness change; keep `fixtures/6`.
- Tests: `eval.mjs check`; the negative half proved on a copy per case.
