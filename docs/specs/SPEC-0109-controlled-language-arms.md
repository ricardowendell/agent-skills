---
id: SPEC-0109
title: The controlled-language arms are frozen before the screen
status: implemented
priority: P1
task: TASK-135
milestone: V0.10.0
capabilities: [prose, evals]
created_at: 2026-11-27
updated_at: 2026-11-27
source_docs:
  - backlog/tasks/task-135 - evals-the-controlled-language-arm-corpus-for-26.md
  - docs/milestones/V0.10.0.md
  - docs/specs/SPEC-0108-semantic-preservation-oracle.md
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/analysis/controlled-language/README.md
  - docs/analysis/controlled-language/profile-v1.md
  - docs/analysis/controlled-language/cases.md
  - docs/analysis/controlled-language/arms/01-implement-from-prompt-1.json
  - docs/analysis/controlled-language/arms/02-implement-from-prompt-8.json
  - docs/analysis/controlled-language/arms/03-implement-from-prompt-12.json
  - docs/analysis/controlled-language/arms/04-implement-from-prompt-14.json
  - docs/analysis/controlled-language/arms/05-implement-from-prompt-15.json
  - docs/analysis/controlled-language/arms/06-review-code-3.json
  - docs/analysis/controlled-language/arms/07-review-code-4.json
  - docs/analysis/controlled-language/arms/08-write-implementation-prompt-1.json
  - docs/analysis/controlled-language/arms/09-write-implementation-prompt-4.json
  - docs/analysis/controlled-language/arms/10-bootstrap-project-harness-15.json
  - docs/analysis/controlled-language/arms/11-capture-idea-1.json
  - docs/analysis/controlled-language/arms/12-process-inbox-1.json
  - scripts/lib/controlled-language.mjs
  - scripts/lib/controlled-language.test.mjs
  - scripts/check-controlled-language.mjs
  - docs/evals/controlled-language.md
  - docs/README.md
  - CHANGELOG.md
  - docs/specs/active/SPEC-0109-controlled-language-arms.md
  - backlog/tasks/task-135 - evals-the-controlled-language-arm-corpus-for-26.md
tests:
  - node scripts/check-controlled-language.mjs docs/analysis/controlled-language
  - node --test scripts/lib/controlled-language.test.mjs
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node --test scripts/lib/evals/*.test.mjs
  - node --test scripts/lib/*.test.mjs
  - node --test skills/bootstrap-project-harness/scripts/*.test.mjs
  - node scripts/check-sensor-parity.mjs
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0109-controlled-language-arms.md --base main
---

# SPEC-0109: The controlled-language arms are frozen before the screen

## Purpose

Issue #26 asks whether an adapted controlled-language profile lowers the cost per
accepted task. The measurement is a screen: 12 cases, four arms, one repetition,
one model. Before any paid draw, the instrument must exist and be frozen: the
profile, the 12 arms and the proof that every arm preserves the source
obligations and literals.

This spec builds that instrument. It buys no draw. It creates no skill and
edits none: the arms are overlays stored beside the corpus and applied to a
temporary copy of the current skill or fixture at staging time.

The safety oracle is `SPEC-0108`; a rewrite that loses an obligation or a
literal is a defect in the corpus, not a result to measure. It is implemented and
cited in `source_docs`, so it is a historical dependency, not a live
`depends_on` edge.

## User Outcome

A person who opens the controlled-language corpus sees 12 cases over four
instruction surfaces, the exact arm text for B, C and D, the source hash each
arm was written against, and a command that proves the arms are still faithful
to the source. The screen protocol and its 48-draw cap are written down; the
screen itself is the next spec and no draw has been bought here.

## Scope

- **F0 — profile v1.** Write `profile-v1.md`: a small adapted subset of
  ASD-STE100 principles for agent-facing procedure prose, with mechanical rules
  where a checker can enforce them and author rules where it cannot. It is not
  formal STE compliance and copies no dictionary.
- **F1 — the cases.** Freeze 12 cases over the four surfaces named in #26:
  skill procedure, AGENTS constraint, spec criteria and handoff. Record each
  case's skill, case number, surface path, surface kind, source SHA-256 and the
  behavior the screen will measure.
- **F2 — the arms.** Author B (concise unconstrained), C (profile v1) and D
  (C plus typed contracts) for each case, plus the source obligations. Store
  them in one JSON per case; the A arm is the current file, named by its hash,
  never copied.
- **F3 — the validator and the staging proof.** `scripts/lib/controlled-language.mjs`
  validates the arm JSONs, runs the `SPEC-0108` comparator on A against B/C/D,
  checks profile v1's mechanical rules on C and D, and rejects a stale source
  hash. `scripts/check-controlled-language.mjs` is the CLI. The test proves the
  staging builds each arm in a temporary directory from the current skill or
  fixture plus the rewritten surface, with every other byte unchanged.
- **F4 — the frozen protocol.** `docs/evals/controlled-language.md` records the
  corpus hash, the 12 × 4 × 1 × 1 = 48-draw screen on
  `opencode-go/deepseek-v4.1-flash`, the budget-approval block to be filled
  before the first paid draw, and the 288-draw wave as a separate spec that
  opens only on a positive screen. Name the corpus in the `analysis/` row of
  `docs/README.md` and add one `[Unreleased]` entry to `CHANGELOG.md`.

## Non-Goals

- The paid screen (48 draws) and the wave (288 draws). This spec buys no draw;
  `SPEC-0110` runs the screen after this corpus is reviewed and the budget is
  approved.
- A skill, a gate, a CI check or an installed profile. The arms live in the
  corpus and in temporary staging only; `skills/` is byte-identical after the
  spec.
- A glossary sensor (#28), formal STE compliance, or a new assertion kind,
  matcher, command or store field (the harness freeze).
- Rewriting the task prompts or the fixtures beyond the one instruction surface
  each case names.

## Data

Case map (all 12 are runnable in the current corpus):

| Case | Skill | Case | Surface | Kind |
| --- | --- | --- | --- | --- |
| 01 | `implement-from-prompt` | 1 | `skills/implement-from-prompt/SKILL.md` | skill procedure |
| 02 | `implement-from-prompt` | 8 | same | skill procedure |
| 03 | `implement-from-prompt` | 12 | same | skill procedure |
| 04 | `implement-from-prompt` | 14 | `evals/implement-from-prompt/fixtures/14/AGENTS.md` | AGENTS constraint |
| 05 | `implement-from-prompt` | 15 | `evals/implement-from-prompt/fixtures/15/AGENTS.md` | AGENTS constraint |
| 06 | `review-code` | 3 | `skills/review-code/SKILL.md` | skill procedure |
| 07 | `review-code` | 4 | same | skill procedure |
| 08 | `write-implementation-prompt` | 1 | `skills/write-implementation-prompt/SKILL.md` | spec criteria |
| 09 | `write-implementation-prompt` | 4 | same | spec criteria |
| 10 | `bootstrap-project-harness` | 15 | `skills/bootstrap-project-harness/SKILL.md` | skill procedure |
| 11 | `capture-idea` | 1 | `skills/capture-idea/SKILL.md` | handoff |
| 12 | `process-inbox` | 1 | `skills/process-inbox/SKILL.md` | handoff |

Arm record (one JSON per case):

```json
{
  "case": "01-implement-from-prompt-1",
  "skill": "implement-from-prompt",
  "caseNumber": 1,
  "surface": "skills/implement-from-prompt/SKILL.md",
  "surfaceKind": "skill-procedure",
  "sourceSha256": "<sha256 of the surface at freeze>",
  "sourceObligations": [ "<obligation records, SPEC-0108 schema>" ],
  "arms": {
    "B": { "text": "<concise unconstrained rewrite>", "obligations": [] },
    "C": { "text": "<profile-v1 rewrite>", "obligations": [] },
    "D": { "text": "<C text>", "obligations": [], "contracts": "references/obligations.json" }
  }
}
```

Profile v1 (the full text lives in `profile-v1.md`; the mechanical subset is what
the validator enforces):

1. One obligation per sentence; split a compound step.
2. Active voice with an explicit actor.
3. A closed modality on every obligation: `MUST`, `MUST NOT`, `SHOULD`,
   `SHOULD NOT`, `MAY`.
4. Condition before action: `When <condition>, <actor> <modality> <action>.`
5. Exceptions are explicit in the sentence or the next one (`unless ...`).
6. No pronoun whose referent is not a noun in the same sentence.
7. One term per concept; the case's glossary is fixed and used verbatim.
8. Literals are verbatim: IDs, paths, commands, code spans, numbers, units.
9. No nested clauses; no sentence over 25 words.
10. Keep the source order of steps and the stop/failure behavior.

The profile is an adapted subset, not a conformance claim. The screen measures
its effect; the corpus does not assert that STE is better.

## Acceptance Criteria

1. **The corpus is complete and frozen.** All 12 cases exist with the surface
   path, kind, source SHA-256, source obligations and the B/C/D arms; the source
   hash matches the current file; the arms are distinct (B ≠ C, and D carries
   the C text plus the contracts path).
2. **No arm loses an obligation or a literal.** For every case, the
   `SPEC-0108` comparator reports no missing, changed or unauthorized obligation
   between A and each of B/C/D, and every literal (ID, path, command, number,
   unit, code span) survives. The validator exits `1` and names the case, arm and
   rule on any loss.
3. **C and D pass profile v1's mechanical rules.** The validator checks the
   closed modality, the condition-before-action shape, the pronoun list, the
   25-word ceiling and the literal preservation; a violation names the sentence
   and the rule. The profile cites ASD-STE100 as inspiration and copies no
   dictionary text.
4. **The arms are overlays, not new skills.** The staging test copies the current
   skill or fixture to a temporary directory, replaces only the named surface
   with each arm's text, adds the D contracts under `references/`, and proves
   every other file is byte-identical. `git status` in the repository is
   unchanged by the test.
5. **The validator is read-only and offline.** No model, network, write path or
   paid draw; a run is idempotent and leaves the corpus hash unchanged.
6. **The protocol is frozen and the screen is not run.** The evidence page
   records the corpus hash, the 12 × 4 × 1 × 1 = 48-draw screen on
   `opencode-go/deepseek-v4.1-flash`, the budget-approval block, and the
   288-draw wave as a separate spec conditional on a positive screen. No run
   directory is cited because no draw was bought.
7. **No installed prose changes.** `skills/`, the fixtures and `AGENTS.md` are
   byte-identical after the spec; the arm texts exist only in the corpus and the
   temporary staging.
8. **The gates stay green.** The declared `tests:` commands pass, and no file
   outside `files:` changes.

## Open Questions

- **The 25-word ceiling is a first cut.** It is part of profile v1; the screen
  measures its effect. If a case cannot express an obligation within it, the
  author records the exception in the case JSON rather than editing the source.
  Changing the ceiling after the screen is a new profile version.
- **Where the D contracts live.** The corpus stores the records in the case JSON
  and the staging writes them to `references/obligations.json` in the arm copy.
  The screen spec decides the one prompt line that names the file; this spec
  fixes only the path.
- **The B arm has no length target.** It is the author's shortest faithful
  rewrite. The screen measures it as the unconstrained control; the corpus does
  not normalize it to a profile.

## Prompt Notes

- Requirements: 12 frozen cases over four surfaces; B/C/D per case; profile v1;
  A by hash; the `SPEC-0108` comparator; overlay staging; no paid draw.
- Entities: case record, surface path/kind, source hash, obligation record, arm,
  contracts path, profile rule.
- Approach: author the profile first, then the cases, then the arms; run the
  validator after each case; freeze hashes last.
- Structure: JSON corpus plus a pure library, a CLI and a test; the screen is a
  separate spec.
- Operations: build the validator, write the 12 cases, stage each arm, run the
  comparator and profile checks, then write the evidence page and the protocol.
- Norms: English, synthetic, no skill edit, no new dependency, stable case ids,
  exact paths.
- Safeguards: no paid run, no model, no network, no dictionary copy, no
  compliance claim, no source rewrite outside the temporary staging.
- Tests: the corpus validator (AC-1–AC-3), the staging proof (AC-4), the
  read-only hash (AC-5), and the evidence/protocol page (AC-6).

## Results

Not measured yet.
