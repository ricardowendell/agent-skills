---
id: SPEC-0117
title: The experience review is measured against the shared fixtures
status: draft
priority: P2
task: TASK-142
milestone: V0.12.0
capabilities: [design, evals]
created_at: 2026-11-30
updated_at: 2026-11-30
source_docs:
  - docs/specs/active/SPEC-0038-experience-review.md
  - docs/evals/visual-corpus.md
  - docs/specs/SPEC-0077-no-visual-oracle-and-the-claim-says-so.md
  - https://github.com/ricardowendell/agent-skills/issues/10
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/evals/visual-corpus.md
  - docs/evals/coverage.md
  - docs/specs/active/SPEC-0117-experience-review-measurement.md
tests:
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0117-experience-review-measurement.md --base main
---

# SPEC-0117: The experience review is measured against the shared fixtures

> **Draft until a budget and a reachable preview exist.** `SPEC-0038` ships the
> procedure and the corpus; this spec is the comparison that decides whether the
> procedure beats the current route. Neither a paid draw nor an authorised
> preview exists today, so nothing here is dispatched.

## Purpose

`SPEC-0038` delivers a way to review a built interface with four certainty
labels and an honest coverage rule. That is a claim about behaviour, and this
catalog does not accept a behavioural claim without a measurement — the whole
point of `SPEC-0077` was to stop the visual pass rate from being asserted
without an oracle.

The measurement is deliberately separate from the procedure. The procedure is
prose and fixtures and costs nothing; the comparison costs paid draws and a
surface to review, and it can be refused without blocking the procedure from
existing.

## User Outcome

A reader can see whether the experience-review procedure finds the seeded defect
that the current route misses, at what cost in reviewer time, and with how many
false positives — or that it does not, which is an equally useful result.

## Scope

- **The arms.** A current route (`review-code` plus `audit-docs` plus the
  project's own browser tooling), a reference-guided arm built from the pinned
  external procedures, the candidate arm from `SPEC-0038`, and the optional
  pstack arm recorded as adopted, inconclusive or no-go. The protocol, the pinned
  references and the answer key live in `docs/evals/visual-corpus.md`.
- **The metrics.** Precision, recall, false positives, coverage and human review
  time per arm. A requirement that no arm can verify is published as
  `unverifiable`, not scored.
- **The fixtures.** The seeded objective defect, the clean control, the
  ambiguous element and the schema-bound variants declared in the corpus, plus a
  reachable preview of a real surface for the report to name as its coverage
  limit.
- **The record.** One row in `docs/evals/coverage.md` and the run directories.

## Blast radius

One corpus document, one coverage row and this spec. No skill changes, no script
changes, no gate, policy or manifest change, and no claim about a visual
pass rate.

## Non-Goals

- A browser engine, a screenshot-only accessibility claim or a universal design
  score. The skill reuses the project's tooling.
- A mandatory extra review, a blocking gate, or production writes.
- Declaring a winner from a sample that cannot support it; an inconclusive result
  is published as inconclusive.
- Naming the private consumer, its URL, its crate or its identifiers.

## Flow

1. Confirm the budget and the egress authorization for the paid draws.
2. Confirm a reachable surface and record what it covers and what it does not.
3. Freeze the fixtures, the arms, the model and the pinned references.
4. Draw each arm; score against the answer key; record false positives.
5. Publish the row and the limitations; stop.

## Acceptance Criteria

1. **The seeded fixture produces reproducible findings** for the unnamed button,
   the missing error state and the focus trap, each citing DOM, axe or browser
   evidence or labelled `unverifiable`.
2. **The clean control produces no verified violation**, and any finding there is
   recorded as a false positive rather than quietly dropped.
3. **The comparison is published per arm** with precision, recall, false
   positives, coverage and human review time, or the whole result is recorded as
   inconclusive with the reason.
4. **The pstack arm is recorded** as adopted, inconclusive or no-go, with no new
   runtime and no mandatory gate.
5. **The coverage limit is named.** The report states which states and dimensions
   the surface allowed it to inspect, and which it did not.
6. **No claim outruns the evidence.** The report declares human review where no
   oracle exists and never publishes a measured visual pass rate.

## Open Questions

- **Budget.** Four arms on a fixed corpus is a paid draw; the number is not set.
  Without an approved budget this stays draft.
- **Preview.** The consuming project now ships a web UI, but no authorised URL or
  local preview was supplied. Partial coverage is possible; a comparison across
  arms with partial coverage proves less, and that must be stated, not hidden.
- **The pstack arm.** Optional by design. If it is not available, the result is
  recorded as `no-go` rather than omitted.

## Prompt Notes

- Requirements: measure the procedure against the current route on frozen
  fixtures; publish or declare inconclusive.
- Entities: arm, fixture, answer key, finding, certainty label, false positive,
  coverage limit, run directory.
- Approach: freeze first, draw second, score against the key, publish with
  limitations.
- Structure: `docs/evals/visual-corpus.md`, `docs/evals/coverage.md`, this spec.
- Norms: English; a null result is a result; human review is declared, never
  simulated.
- Safeguards: no browser engine, no gate, no private identifier, no visual pass
  rate.
- Tests: `check-evidence` over the new row; `spec-check` for this spec.
