---
id: SPEC-0112
title: The correction proposal contract is frozen offline
status: implemented
priority: P1
task: TASK-138
milestone: V0.11.0
capabilities: [learning, evals]
created_at: 2026-11-28
updated_at: 2026-11-28
source_docs:
  - backlog/tasks/task-138 - learning-freeze-the-correction-proposal-contract-and-its-offline-corpus.md
  - docs/milestones/V0.11.0.md
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/analysis/correction-learning/README.md
  - docs/analysis/correction-learning/cases.md
  - docs/analysis/correction-learning/corpus/manifest.json
  - docs/analysis/correction-learning/corpus/confirmed-correction.json
  - docs/analysis/correction-learning/corpus/ambiguous-rejection.json
  - docs/analysis/correction-learning/corpus/conflicting-stale-rule.json
  - docs/analysis/correction-learning/corpus/one-off-preference.json
  - docs/analysis/correction-learning/corpus/manual-edit.json
  - docs/analysis/correction-learning/corpus/recurring-defect.json
  - scripts/lib/correction-proposal.mjs
  - scripts/lib/correction-proposal.test.mjs
  - scripts/check-correction-corpus.mjs
  - docs/evals/correction-learning.md
  - docs/evals/coverage.md
  - CHANGELOG.md
  - docs/specs/active/SPEC-0112-correction-proposal-contract.md
  - backlog/tasks/task-138 - learning-freeze-the-correction-proposal-contract-and-its-offline-corpus.md
tests:
  - node scripts/check-correction-corpus.mjs docs/analysis/correction-learning
  - node --test scripts/lib/correction-proposal.test.mjs
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node --test scripts/lib/evals/*.test.mjs
  - node --test scripts/lib/*.test.mjs
  - node --test skills/bootstrap-project-harness/scripts/*.test.mjs
  - node scripts/check-sensor-parity.mjs
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0112-correction-proposal-contract.md --base main
---

# SPEC-0112: The correction proposal contract is frozen offline

## Purpose

Issue #24 asks whether evidence-backed learning from human corrections and
rejected implementations beats the existing `record-decision`, `tighten-harness`
and `capture-idea` composition. The deliverable is a proposal procedure, not a
store and not an automatic edit. Before any model or the pinned upstream skill
runs, this spec freezes the synthetic corpus and the cited-proposal contract, and
measures the rules-only baseline on them.

It is the first of the #24 slices: the corpus, the contract and the rules arm
offline; the model arms and the pinned `learn-taste` comparison need separate
authorization.

## User Outcome

A reader sees the exact proposal contract every arm will produce, the frozen
synthetic corpus across the six declared classes, and the rules-only baseline per
class — including false generalization and recurrence — with no model call, no
network and no second record store.

## Scope

- **F0 — the corpus.** 60 synthetic cases, six classes of ten: confirmed
  correction, ambiguous rejection, conflicting or stale rule, one-off preference,
  manual edit and recurring defect. Each carries a redacted bounded context,
  explicit source candidates, a label, a split (30 development / 15 calibration /
  15 held-out) and provenance. Inputs are authored here; no transcript or private
  state enters the corpus.
- **F1 — the proposal contract.** One versioned proposal record per case:
  `sourceRefs` from the supplied candidates only, a narrow `applicability`,
  `rationaleStatus` (`confirmed|inferred`), an `evaluation` (an executable check
  or a named manual evaluation), one existing `target`, and
  `promotion: "none"`. An inferred rationale must carry
  `requiresConfirmation: true`. A validator rejects a named class per failure:
  unknown or non-candidate source, duplicate proposal id, stale context digest,
  invalid target, forbidden promotion, inferred rationale that does not require
  confirmation, and an unknown rationale status.
- **F2 — the rules baseline.** Deterministic logic resolves source and duplicate
  ids first, then class, applicability, recurrence, ambiguity and
  confirmed-versus-inferred status; it abstains where the evidence is insufficient.
  The arm is measured on the held-out split: per-class precision and recall,
  false generalization (a one-off promoted to a durable rule), recurrence
  detection, abstention and coverage. The keep/compose/create/no-go decision is
  recorded with those numbers and its limits.
- **F3 — the record.** `docs/evals/correction-learning.md` carries the corpus
  hash, the split, the per-class baseline and the decision; one `[Unreleased]`
  entry and one `docs/evals/coverage.md` row mark the corpus as authored and
  unmeasured by any model.

## Blast radius

One feature area, all new paths: `docs/analysis/correction-learning/`,
`scripts/lib/correction-proposal.mjs`, `scripts/check-correction-corpus.mjs` and
their tests. No shared harness path changes: no skill, no existing `evals/`
corpus, no store schema, no assertion kind, no CI workflow, no
`docs/pipeline.md`. Overlap check: `SPEC-0111` froze a bounded *decision*
contract for engineering questions; this spec freezes a *proposal* contract for
corrections. They share the corpus-and-validator pattern, not a corpus, a type or
a target. `SPEC-0104`'s related index and `SPEC-0106`'s classification are
different instruments and are not re-measured.

## Non-Goals

- A second memory or record store; any automatic edit to skills, policy, code or
  gates; any promotion. A proposal is never applied by this slice.
- Live or paid inference, including subscription quota; a host model, a local
  model or the pinned `learn-taste` (reviewed at `64eb3de`) is **not executed**
  here. The upstream comparison needs its own approved spec.
- Real transcripts, private data or egress of any kind; the corpus is synthetic.
- A new dependency, runtime, service or registry; a new skill or global
  installation.
- Behavioural evals as a CI gate.

## Flow

1. Inventory the existing `record-decision`, `tighten-harness`, `capture-idea`
   contracts and the `#6` corpus conventions; reuse names, do not reopen specs.
2. Freeze the 60 cases under `docs/analysis/correction-learning/`, then hash the
   tree.
3. Freeze the proposal contract and its validator with a fixture per rejection
   class.
4. Run the rules-only baseline over the frozen corpus and write the page with the
   decision and its limits.
5. Stop. No model, no upstream execution, no promotion.

## Data

A case is a record, not prose:

```json
{
  "id": "conf-01",
  "class": "confirmed-correction",
  "context": "The user corrected the model's claim with a quote from the spec.",
  "sourceCandidates": ["docs/specs/SPEC-0007-cart-tax.md#L40"],
  "label": {
    "applicability": "narrow",
    "rationaleStatus": "confirmed",
    "target": "record-decision"
  },
  "split": "development",
  "provenance": { "source": "authored", "author": "…", "date": "2026-…", "adjudicated": false }
}
```

A proposal shares one shape across arms, so an arm that changes the question
cannot be compared:

```json
{
  "contractVersion": "1.0.0",
  "caseId": "conf-01",
  "contextDigest": "sha256:…",
  "sourceRefs": ["docs/specs/SPEC-0007-cart-tax.md#L40"],
  "applicability": "narrow",
  "rationaleStatus": "confirmed",
  "requiresConfirmation": false,
  "evaluation": { "kind": "manual", "name": "review the cited line" },
  "target": "record-decision",
  "promotion": "none",
  "provenance": { "source": "rules", "arm": "A", "version": "1.0.0" }
}
```

## Acceptance Criteria

1. **The corpus is frozen.** 60 cases across the six classes, ten each, with the
   split counts stated (30/15/15), a redacted context, source candidates, a
   label and provenance per case; the tree hash is recorded and a second run of
   the checker emits the same bytes and leaves the corpus unchanged.
2. **Every rejection class is named.** The validator accepts a well-formed
   proposal and rejects, with a named error each: an unknown source, a source
   outside the candidates, a duplicate proposal id, a stale context digest, an
   invalid target, a forbidden promotion, and an inferred rationale that does not
   require confirmation.
3. **The rules baseline is measured.** Per-class precision and recall, false
   generalization, recurrence detection, abstention and coverage are reported on
   the held-out split, with the exact command and the counts; no model call and
   no socket is made; the keep/compose/create/no-go decision is recorded with
   those numbers and its limits.
4. **Nothing else moved.** No skill, no existing `evals/` corpus, no
   `docs/pipeline.md`, no milestone and no harness file changes; no new
   dependency; no promotion path is introduced.
5. **The record is published.** The evidence page, the coverage row and the
   `[Unreleased]` entry agree with the corpus hash and the baseline numbers.

## Results

Implemented in `b5c9f91`, corrected in `69b57a6`, merged as `a99eebb`. The
corpus freezes **60 synthetic cases** in six classes of ten, splits
**30/15/15**, in seven files with tree hash
`67d261be62084660446ea85ff1e64ea787db6429fcf6022ba49c60b3e3f79038`. The
proposal contract names sixteen rejection classes and forces
`requiresConfirmation: true` on every inferred rationale. The rules-only baseline
on the held-out split accepts **12/15**, abstains 3 — accuracy 0.7333, coverage
0.8 — with **one false generalization** (`one-10`) and recurrence recall 3/3
with one false positive; all designed misses are published. Decision:
**compose** — no store, no new skill, no promotion path. No model, no socket, no
dependency. Evidence: `docs/evals/correction-learning.md`.

## Open Questions

- **The upstream comparison is deferred.** `learn-taste` is pinned at `64eb3de`
  (license verified before any copy) but not executed: that needs a model arm and
  its own approval. This slice records an offline result, never live evidence.
- **The decision is a floor.** A keep/compose result from the rules-only arm says
  what deterministic logic can do without a model; it does not settle whether a
  model arm would beat it.
- **Labels are synthetic.** The corpus proves the contract and the baseline, not
  field accuracy; a later spec may use adjudicated real corrections.

## Prompt Notes

- Requirements: frozen corpus, versioned proposal contract, rules baseline; no
  model, no network, no store, no new dependency.
- Entities: case (id, class, context, source candidates, label, split,
  provenance), proposal record, rejection class, decision.
- Approach: pure functions in `scripts/lib/correction-proposal.mjs`, a thin
  checker CLI, six JSON corpus files, one evidence page.
- Structure: one corpus directory with one file per class, one lib with its test,
  one checker.
- Operations: freeze, validate, run the baseline, hash, publish.
- Norms: existing runner conventions; English; unknown is `unknown`, never zero;
  behavioural evidence stays local.
- Safeguards: synthetic and redacted inputs only; no transcript egress; inferred
  rationale requires confirmation; `promotion` is always `none`; no hidden
  fallback; no authority from a model.
- Tests: the corpus check (freeze, hash, split, class coverage), the validator
  per rejection class, the baseline report and the decision.
