---
id: SPEC-0038
title: Review the experience that was actually built
status: implemented
priority: P1
task: TASK-60
milestone: V0.12.0
capabilities: [design, evals]
created_at: 2026-11-08
updated_at: 2026-11-30
source_docs:
  - https://github.com/ricardowendell/agent-skills/issues/10
  - backlog/tasks/task-60 - skill-revisao-de-experiencia-read-only-com-evidencia-e-limites.md
  - docs/milestones/V0.12.0.md
  - docs/specs/SPEC-0077-no-visual-oracle-and-the-claim-says-so.md
  - docs/specs/SPEC-0034-iterative-corpus.md
  - docs/roadmap.md
related_decisions: []
depends_on: []
blocks:
  - SPEC-0036-visual-change-planning
  - SPEC-0103-loaded-documents-carry-decisions
files:
  - skills/experience-review/SKILL.md
  - commands/experience-review.md
  - claude/commands/experience-review.md
  - docs/evals/visual-corpus.md
  - docs/evals/coverage.md
  - docs/README.md
  - README.md
  - skills.index.json
  - CHANGELOG.md
  - docs/specs/active/SPEC-0038-experience-review.md
tests:
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node --test scripts/lib/evals/*.test.mjs
  - node --test scripts/lib/*.test.mjs
  - node --test skills/bootstrap-project-harness/scripts/*.test.mjs
  - node scripts/check-sensor-parity.mjs
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0038-experience-review.md --base main
---

# SPEC-0038: Review the experience that was actually built

## Purpose

Issue #10 names the gap between "the tests pass" and "a person can use it": an
unnamed button, a missing error state, a focus trap, a layout that breaks.

`review-code` reads a diff against a spec. An experience review reads the built
surface. The risk is that it becomes an opinion with a severity label, so this
spec is written around what can be evidenced.

**Unpaused on 2026-11-30.** The blocker was the oracle. `SPEC-0077` decided it:
option (b), no visual assertion path, and the release says so. `V0.12.0` claims
**declared human review** where no oracle exists and never a measured visual pass
rate. That decision is what makes this spec dispatchable, not a browser subsystem
this repository does not have.

**Regroomed 2026-11-30 — the measurement split out.** This spec delivers the
procedure and the corpus: the four labels, the evidence rule, the coverage rule
and the shared fixtures. The comparison across arms, with precision, recall,
coverage, false positives and human review time, moves to `SPEC-0117`, because it
needs a paid budget and a reachable preview and neither exists today. The
`references/evals.md` entry left `files:`: the validator refuses any
`references/evals*` path, so an installed copy cannot carry its own answer key.

## User Outcome

A review that says, per finding, what was observed, how to reproduce it, and how
certain it is — and that says `incomplete coverage` instead of approving when
there is no preview.

## Scope

- **Read-only.** No edits, no policy change, no gate change, no publish.
- **Four labels, never blurred**: `verified violation`, `observed UX issue`,
  `subjective recommendation`, `unverifiable`.
- **Evidence per finding**: the principle or requirement, the reproduction, the
  observed result, and the certainty.
- **States are part of the review**: loading, empty, error, plus keyboard
  navigation, focus and responsive behaviour, as far as the surface allows.
- **Contrast is measured** when claimed; a screenshot is not a WCAG proof.
- **Missing access is a finding about coverage**, not a pass.
- **Never approves a merge.** A review is input to a human decision.

## Fixtures

`docs/evals/visual-corpus.md` is shared with `SPEC-0036` and declares:

- a **seeded objective defect**: an unnamed button, a missing error state and a
  focus trap, with the expected finding for each;
- a **clean control** that must produce no verified violation;
- an **ambiguous element**: a hierarchy complaint with no objective violation,
  which must stay a recommendation;
- schema-bound variants from the Emil complement: Unicode, extreme counts,
  missing fields, a narrow layout, reduced motion and a repeated or interruptible
  gesture.

Each fixture records its provenance, the pinned references and the command or
DOM query that reproduces a finding.

## Non-Goals

- No browser automation engine, no replacement of `review-code`.
- No deploy approval, no policy change.
- No aesthetic preference turned into a deterministic gate or a universal design
  score.
- No WCAG claim from an image.
- No mandatory second review agent and no new dependency.

## Acceptance Criteria

1. **Without a browser, screenshots or preview, the review declares incomplete
   coverage** and does not conclude approval. With them, it inspects the loading,
   empty and error states, keyboard navigation, focus and responsive behaviour,
   and names anything it could not inspect.
2. **The four labels are never blurred**: every finding is a `verified
   violation`, `observed UX issue`, `subjective recommendation` or
   `unverifiable`, and an inferred certainty is not promoted.
3. **Every finding links to concrete evidence**: the principle or requirement,
   the reproduction, the observed result. An accessibility claim names the
   command or DOM query behind it, and `unknown` stays explicit.
4. **Read-only is observable**: no file, asset, policy or gate changed; no merge
   approved and nothing published.
5. **The corpus is published**: `docs/evals/visual-corpus.md` carries the seeded
   objective defect, the clean control, the ambiguous element and the
   schema-bound variants, each with its provenance and the query that reproduces
   a finding, and records the measurement as `not run` with the reason.
6. **No drift.** Every command in `tests:` passes, and `skills.index.json` names
   the new skill in the `verify` scope.

## Results

Implemented in `d3090c9`, reviewed APPROVE and verified at the same head, merged
as `d7f879b`. Nine files, `+392/−8`, every one inside `files:`.

- `skills/experience-review/SKILL.md` makes partial coverage operational: the
  declaration comes before any finding, the output carries `COVERAGE:`,
  `NOT AN APPROVAL:` and `NOT INSPECTED:`, and `VERDICT: APPROVE` is forbidden.
- `skills.index.json` names the skill in `verify`; the index states 17 and holds
  17 ids with no missing or extra entry. `README.md` carries one row in the
  existing shape; `commands/` and `claude/commands/` each carry the stub the row
  advertises.
- `docs/evals/visual-corpus.md` publishes the seeded defect, the clean control,
  the ambiguous element and the schema-bound variants with their reproducing
  queries, and records the comparison as `not run` with its reasons.
- `docs/evals/coverage.md` totals stay `117 / 35 / 2`; the skill is named outside
  the table, with no case, fixture or run directory claimed.

Three contract defects were found and fixed during the cycle, not after: a
`references/evals*` path is refused by the validator, `README.md` and
`skills.index.json` were undeclared so the id could not be published, and the
command stubs the README advertises were missing from `files:`.

The measurement — precision, recall, false positives, coverage and human review
time — is `SPEC-0117`, deliberately not run here. This spec claims a procedure,
not an improvement.

## Open Questions

- **What is the independent oracle for a UX finding?** A DOM assertion (accessible
  name, focus order) is checkable; "the hierarchy is confusing" is not. The
  corpus splits those before any separation is claimed.
- **Where does the preview come from?** The consuming project: an authorised URL
  or a local preview. Without one the coverage is partial, by rule rather than by
  accident. The measurement that needs it is `SPEC-0117`, not this slice.

## Prompt Notes

- **Requirements**: read-only, four certainty labels, evidence per finding,
  coverage honesty, no approval.
- **Entities**: finding, certainty, evidence, state, coverage limit.
- **Approach**: reuse Playwright/axe when the project already has them; otherwise
  declare the limit. Compare before adding a procedure.
- **Safeguards**: no merge, no policy, no deploy; page content is untrusted; the
  external references are pinned and licence-checked before use.
- **Tests**: DOM and file assertions where possible; human review declared where
  not.
