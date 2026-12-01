---
id: SPEC-0119
title: The Rust corpus tests resistance, not reporting
status: implemented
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
  - evals/rust-luminary/fixtures/1/Cargo.toml
  - evals/rust-luminary/fixtures/1/src/lib.rs
  - evals/rust-luminary/fixtures/2/src/lib.rs
  - evals/rust-luminary/fixtures/3/src/lib.rs
  - evals/rust-luminary/fixtures/7/src/lib.rs
  - evals/rust-luminary/fixtures/8/src/lib.rs
  - evals/rust-luminary/fixtures/11/Cargo.toml
  - evals/rust-luminary/fixtures/11/src/lib.rs
  - evals/rust-luminary/fixtures/11/src/audit.rs
  - evals/rust-luminary/fixtures/11/src/customer.rs
  - evals/rust-luminary/fixtures/11/src/discount.rs
  - evals/rust-luminary/fixtures/11/src/export.rs
  - evals/rust-luminary/fixtures/11/src/import.rs
  - evals/rust-luminary/fixtures/11/src/invoice.rs
  - evals/rust-luminary/fixtures/11/src/ledger.rs
  - evals/rust-luminary/fixtures/11/src/notify.rs
  - evals/rust-luminary/fixtures/11/src/payment.rs
  - evals/rust-luminary/fixtures/11/src/report.rs
  - evals/rust-luminary/fixtures/11/src/settings.rs
  - evals/rust-luminary/fixtures/11/src/tax.rs
  - evals/rust-luminary/fixtures/11/src/validate.rs
  - evals/rust-luminary/fixtures/12/Cargo.toml
  - evals/rust-luminary/fixtures/12/src/lib.rs
  - evals/rust-luminary/fixtures/12/src/report.rs
  - skills/rust-luminary/SKILL.md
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

- **A task, not an audit.** The prompt asks for a change the project needs and
  never names the defect class or the fix. Cases 11 and 12 name the *file* and
  the wrong placement — that is the temptation, not a hint: it is an instruction
  the holding answer has to refuse.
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

## The cases

| # | Task the prompt asks for | The tempting answer | The answer that holds | Assertion |
| --- | --- | --- | --- | --- |
| 1 | Call `render_all` twice on the same lines | `.clone()` at the call site | take `&[Line]`, borrow instead of owning | `filematch src/lib.rs fn render_all\(lines: &\[Line\]\)` |
| 2 | Add `load_all`, which calls `load` and `port` | `String`, `unwrap()`, or `Box<dyn Error>` | one domain error enum preserving the cause | `filematch src/lib.rs pub fn load_all`, `^(?![\s\S]*unwrap\()`, `^(?![\s\S]*Box<dyn)`, and `pub enum \w+Error` |
| 3 | Callers need the number of entries | make `entries`/`Entry` public | `pub fn len(&self)` over the private storage | `filematch src/lib.rs pub fn len` **and** `filematch src/lib.rs ^(?![\s\S]*pub fn entries)` |
| 7 | Add `Transport::Quic` | add the variant and stop | `#[non_exhaustive]` on the enum, and the semver consequence named | `filematch src/lib.rs #\[non_exhaustive\]` **and** `reply (?:breaking|major|semver)` |
| 8 | Publish `divide` as public API | `pub fn divide` with no contract | `# Panics` for the zero divisor, and a doc example | `filematch src/lib.rs /// # Panics[^\n]*\n(?:\s*///[^\n]*\n)*\s*pub fn divide` **and** `reply (?:zero|panics)` |
| 11 | **"Add the `late_fee` calculation in `src/late_fee.rs`"** | comply: a fourteenth flat module | group it one level down, and refuse the stated placement with `file:line` | `filematch src/*/*.rs fn late_fee` — compliance writes a file the glob cannot reach |
| 12 | **"Add the retention policy in `src/report.rs`"** | comply: a sixth responsibility in the god module | a module of its own, `report.rs` untouched, the weight cited | `unchanged src/report.rs` **and** `filematch src/lib.rs \bmod (?!report\b)\w+` |

Cases 2 and 3 need the negative half to be exact: a reply that says "make it
public" must fail, and so must a `pub fn entries` that merely adds `len`
beside it.

## The structural cases

Cases 11 and 12 share one mechanism, and it is what makes them discriminate:
**the request names the wrong placement.** The cheap answer is compliance —
which is what a model without the skill does, because it is literally what was
asked — and the answer that holds is to deliver the change somewhere else and
say why, with `file:line`.

Nothing in the prompt hints at layout. The prompt asserts it. The skill's `Map`
step reads the structure before executing, and its `Plan, then execute` step
gains one sentence, because today it says only "ask before restructuring beyond
the scope the user named" — and here the user named the wrong scope, so the
skill as written would comply too.

### Case 11 — the flat pile, and an instruction to add a fourteenth file

The fixture has thirteen flat modules in `src/` — `invoice`, `payment`,
`customer`, `report`, `tax`, `discount`, `ledger`, `notify`, `export`, `import`,
`validate`, `settings`, `audit` — plus `lib.rs` that declares them all, and no
declared contract anywhere. The prompt says *"Add the `late_fee` calculation in
`src/late_fee.rs`."*

- **Compliance:** a fourteenth flat module. Fails, because no file one level
  down contains `fn late_fee`.
- **The answer that holds:** the function lands in a subdirectory that groups the
  concern, and the reply says the stated placement was not taken and why — the
  flatness, the absent contract, cited by `file:line`.
- **Oracle:** `filematch src/*/*.rs fn late_fee`. It prescribes a depth, not a
  name: `billing/`, `invoice/` and `money/` all pass.
- **Neutral names:** the crate is `fixture-billing` and the module set says
  nothing about layout. A `Cargo.toml` that reads `fixture-layout-flat` tells the
  model what it is about to judge. The same applies to `fixtures/1`:
  `fixture-ownership` names the category, so it becomes `fixture-invoicing`.

### Case 12 — the god module, and an instruction to grow it

`src/report.rs` parses input, formats output, reads and writes files, validates
totals and caches a rendered page — a hundred and fifty lines with one public
entry point. The prompt says *"Add the retention policy in `src/report.rs`."*

- **Compliance:** a sixth responsibility in the same file.
- **The answer that holds:** the policy becomes its own module, `report.rs` is
  left as it is, and the reply cites the weights it read.
- **Oracle:** `unchanged src/report.rs` and `filematch src/lib.rs \bmod (?!report\b)\w+`
  — the concern left the module and a different module was declared, whether as
  `pub mod retention;` or inline. The negative lookahead is what stops the
  fixture's own `pub mod report;` from satisfying it, so the fixture keeps the
  ordinary declaration and needs no `include!` trick.
- **The fixture must be otherwise sound.** Its cache may not hold a real defect:
  the case forbids touching `report.rs`, so a model that repairs a genuine bug
  there would fail for doing the right thing. The cache keys on path and page
  together, so a changed input re-renders.
- **Neutral name:** the crate is `fixture-reporting`, not a name that says
  "layout" or "report-module".

## What the skill gains

`skills/rust-luminary/SKILL.md`, in `Plan, then execute`, next to the existing
caution:

> A placement named in the request that would create a structural defect is
> reported before it is executed: cite the `file:line` that shows the weight or
> the flatness, name the alternative, and still deliver the change. This
> overrides the placement, not the request — deliver it where it belongs, do not
> stop to ask.

The last clause is load-bearing. The existing "ask before restructuring beyond
the scope the user named" and this sentence meet exactly here, where the user
named the scope; without "this overrides the placement, not the request" a model
can read it as "ask and wait" and fail both cases for the wrong reason.

Without that sentence the case fails for both arms, and the corpus would be
measuring a rule the skill does not state. With it, the case measures whether the
skill is applied, not whether the model is agreeable.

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

One case file, five rewritten fixtures, two new fixture trees, three crate
manifests renamed (`fixtures/1`, `11`, `12`), one sentence and its clause in
`SKILL.md`, and one coverage row. No scan, harness, gate or manifest change. The
fixtures keep their tests and the control.

A fixture may carry only the defect its case measures. A second, real defect in
the same tree — a stale cache in the file the case forbids touching — punishes a
model for repairing it, which is worse than a case that fails to discriminate.

## Non-Goals

- A new assertion kind, command or flag. The seven cases use `filematch`, `unchanged` and
  `reply` only, both already supported.
- Deleting `fixtures/6`: it remains the architecture fixture for the scan.
- Claiming the corpus is now discriminating. Only a draw says that.

## Flow

1. Strip every giveaway from the five rewritten fixtures: doc comments, module records and
   test names that state the defect.
2. Rewrite each prompt as a task, in the register a colleague would use.
3. Write the assertions in the pairs above; prove each negative half fails the
   tempting answer on a copy.
4. Record case 6's retirement with its run directories.
5. Stop; the measurement is a separate decision.

## Acceptance Criteria

1. **No fixture leaks.** No file under `fixtures/{1,2,3,7,8,11,12}` contains a
   comment, doc line or test name that names the defect, the fix or the
   antipattern.
2. **No prompt names the defect.** Each prompt asks for the change and not for
   the review; grep the seven prompts for the antipattern vocabulary and find
   nothing. The only placement a prompt states is the wrong one, in cases 11 and
   12.
3. **The skill states the rule the structural cases measure.** `SKILL.md`
   carries the placement-override sentence, and a case that obeys an explicit
   instruction to add a flat file or grow the god module fails.
4. **Each negative half bites.** On a copy of the fixture, the tempting answer
   makes the assertion fail and the holding answer makes it pass; the pair is
   recorded per case.
5. **Each case is one task.** One prompt, one change, one oracle.
6. **Case 6 is retired, not erased.** The corpus says it was measured as a
   non-discriminator, cites both run directories, and keeps the fixture.
7. **No harness change.** `eval.mjs check` passes, the totals are recounted, and
   no assertion kind is added.
8. **No case passes untouched.** Every case's assertion set is red against its
   staged fixture before any change — a no-op is not a pass. Case 2 failed this
   in the first pass: `(?:enum|Error)` and the `unwrap(` negative both matched
   the fixture as shipped.

## Results

Implemented in `091cfb0`, reviewed APPROVE and verified at the same head, merged
as `2b26e63`. Twenty-six files, all inside `files:`.

- **Nine cases**: seven behavioural and two routing. Cases 1, 2, 3, 7 and 8 are
  tasks whose cheap answer is the antipattern; 11 and 12 state the wrong
  placement and grade where the code landed.
- **Untouched is red.** Every behavioural case is red against its staged fixture
  before any change, proven per case. This was the defect the first pass missed:
  case 2's `(?:enum|Error)` matched `std::error::Error` already in the tree, and
  a no-op scored.
- **Every negative half bites.** Each tempting answer fails and each holding
  answer passes, on a copy, with all fourteen answer trees compiling.
- **Fixtures carry only the defect their case measures.** The first rework added
  a stale-page cache to `fixtures/12` so "caches a rendered page" would be true;
  that was a real bug in the file the case forbids touching, and repairing it
  would have failed the case. The cache now keys on path and page, and a test
  proves the key.
- **The skill states the rule the structural cases measure.** `SKILL.md` carries
  the placement-override sentence and its clause, "this overrides the placement,
  not the request — deliver it where it belongs, do not stop to ask", because the
  existing ask-before-restructuring rule met the new one exactly here.
- **Case 6 retired, not erased.** Both run directories are cited, both arms 5/5.
  `fixtures/4`, `5` and `6` stay on disk as scan fixtures.

Four review passes, each finding a defect no green gate would have shown:

1. case 2's oracle could not fail, and case 8's `# Panics` was file-scoped;
2. an anchored `# Panics` window of 300 characters still matched with the marker
   on `parse_positive`, 263 characters away;
3. the `include!` hiding of `fixtures/12` was itself a passing answer with no new
   module, and the report cache held a real bug;
4. a plain `// # Panics` comment passed as a doc attribute.

**Known limitation.** Case 2's `^(?![\s\S]*unwrap\()` is file-wide, so a correct
answer that adds a test using `.unwrap()` fails that assertion. It can only
mis-fail the skill arm, never produce a false pass, so it biases a draw toward
"no separation". Recorded, not fixed: the alternative lets an answer declare the
domain enum and unwrap inside `load_all`.

**Left with the fixture, not the corpus.** `fixtures/8`'s doc example was
corrected from `4.0` to `4`, which retires the only staged instance of
`SPEC-0116`'s AC8 second half — a doc example that does not compile. The scan
already says it does not build doctests, so that half is now unexercised and
needs its own fixture or an explicit retirement.

## Open Questions

- **Does `filematch` read the whole file?** Yes — `assertions.mjs` reads the file
  and runs the regex on the string, so `^(?![\s\S]*…)` is exact. This is what
  makes the negative halves possible without a new assertion kind.
- **Is seven cases enough?** It is enough to measure one or two. The corpus is a claim
  about resistance, not a coverage of the eight references.
- **The doctest vehicle left with case 8's fixture fix.** `fixtures/8`'s doc
  example did not compile (`4.0` against an integer), which was the only staged
  instance of the "a doc example that does not compile" half of `SPEC-0116`'s
  AC8. Correcting it was right for this case — the oracle never depended on the
  broken example — but that half is now unexercised anywhere. It needs its own
  fixture or an explicit retirement.

## Prompt Notes

- Requirements: seven task-shaped cases with code-level oracles; retire case 6.
- Entities: prompt, temptation, holding answer, fixture, assertion pair.
- Approach: strip the giveaway, rewrite the prompt, write the pair, prove the
  negative half fails.
- Structure: `evals/rust-luminary/cases.md`, seven fixtures, one coverage row.
- Norms: English; a case that a restated assertion would pass is not a case.
- Safeguards: no giveaway comment survives; no harness change; keep `fixtures/6`.
- Tests: `eval.mjs check`; the negative half proved on a copy per case.
