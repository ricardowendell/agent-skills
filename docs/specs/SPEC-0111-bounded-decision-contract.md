---
id: SPEC-0111
title: The bounded decision contract is frozen offline
status: implemented
priority: P1
task: TASK-137
milestone: V0.10.0
capabilities: [evals]
created_at: 2026-11-28
updated_at: 2026-11-28
source_docs:
  - backlog/tasks/task-137 - evals-freeze-the-bounded-decision-contract-and-its-offline-corpus.md
  - docs/milestones/V0.10.0.md
  - docs/specs/SPEC-0108-semantic-preservation-oracle.md
  - docs/specs/SPEC-0106-inbox-register-classification.md
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/analysis/semantic-decisions/README.md
  - docs/analysis/semantic-decisions/cases.md
  - docs/analysis/semantic-decisions/corpus/cases/ambi-01.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-02.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-03.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-04.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-05.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-06.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-07.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-08.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-09.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-10.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-11.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-12.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-13.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-14.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-15.json
  - docs/analysis/semantic-decisions/corpus/cases/ambi-16.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-01.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-02.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-03.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-04.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-05.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-06.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-07.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-08.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-09.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-10.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-11.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-12.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-13.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-14.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-15.json
  - docs/analysis/semantic-decisions/corpus/cases/corr-16.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-01.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-02.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-03.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-04.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-05.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-06.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-07.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-08.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-09.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-10.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-11.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-12.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-13.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-14.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-15.json
  - docs/analysis/semantic-decisions/corpus/cases/diag-16.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-01.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-02.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-03.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-04.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-05.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-06.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-07.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-08.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-09.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-10.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-11.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-12.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-13.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-14.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-15.json
  - docs/analysis/semantic-decisions/corpus/cases/enta-16.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-01.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-02.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-03.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-04.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-05.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-06.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-07.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-08.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-09.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-10.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-11.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-12.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-13.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-14.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-15.json
  - docs/analysis/semantic-decisions/corpus/cases/rele-16.json
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-01.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-02.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-03.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-04.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-05.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-06.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-07.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-08.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-09.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-10.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-11.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-12.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-13.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-14.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-15.md
  - docs/analysis/semantic-decisions/corpus/contexts/ambi-16.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-01.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-02.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-03.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-04.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-05.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-06.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-07.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-08.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-09.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-10.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-11.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-12.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-13.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-14.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-15.md
  - docs/analysis/semantic-decisions/corpus/contexts/corr-16.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-01.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-02.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-03.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-04.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-05.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-06.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-07.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-08.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-09.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-10.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-11.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-12.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-13.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-14.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-15.md
  - docs/analysis/semantic-decisions/corpus/contexts/diag-16.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-01.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-02.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-03.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-04.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-05.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-06.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-07.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-08.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-09.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-10.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-11.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-12.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-13.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-14.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-15.md
  - docs/analysis/semantic-decisions/corpus/contexts/enta-16.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-01.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-02.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-03.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-04.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-05.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-06.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-07.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-08.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-09.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-10.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-11.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-12.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-13.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-14.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-15.md
  - docs/analysis/semantic-decisions/corpus/contexts/rele-16.md
  - docs/analysis/semantic-decisions/corpus/manifest.json
  - scripts/lib/decision-contract.mjs
  - scripts/lib/decision-contract.test.mjs
  - scripts/check-decision-corpus.mjs
  - docs/evals/semantic-decisions.md
  - docs/evals/coverage.md
  - CHANGELOG.md
  - docs/specs/active/SPEC-0111-bounded-decision-contract.md
  - backlog/tasks/task-137 - evals-freeze-the-bounded-decision-contract-and-its-offline-corpus.md
tests:
  - node scripts/check-decision-corpus.mjs docs/analysis/semantic-decisions
  - node --test scripts/lib/decision-contract.test.mjs
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node --test scripts/lib/evals/*.test.mjs
  - node --test scripts/lib/*.test.mjs
  - node --test skills/bootstrap-project-harness/scripts/*.test.mjs
  - node scripts/check-sensor-parity.mjs
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0111-bounded-decision-contract.md --base main
---

# SPEC-0111: The bounded decision contract is frozen offline

## Purpose

Issue #29 asks whether specialized non-generative decision APIs beat
deterministic rules, a local small model and an economical generative model on
bounded engineering semantic questions. The answer is worthless if each arm is
asked a different question. This spec freezes the question contract and the
labeled corpus **before any model is called**, and measures the rules-only
baseline on them.

It is the first of the three slices the issue asks for: offline fixture and
contract first; the mock adapter and replay second only if this slice shows the
contract works; the separately authorized live benchmark last.

## User Outcome

A reader sees the exact contract every arm will share, the frozen labeled corpus
with its development/calibration/held-out split, and the rules-only baseline
measured per family — with no model call, no socket and no new dependency.

## Scope

- **F0 — the corpus.** 60–100 labeled synthetic cases, split before measurement
  into development, calibration and held-out sets. Families: diagnostic
  classification (PDLC #68), relevance, entailment/semantic preservation,
  ambiguity and correction classification. Every family includes negation,
  stale or conflicting references, irrelevant evidence, an unknown class, a
  prompt-injection case and an abstain case. Labels are independent,
  provenance is recorded per case, and disagreement is adjudicated rather than
  averaged away.
- **F1 — the contract.** A versioned question record (function id, question
  kind `choice|binary|ordinal`, explicit allowed candidate ids, rubric, context
  digest, budget) and a typed advisory answer (selected ids and a probability
  distribution when the source supplies one, abstention, provenance). A
  validator rejects schema, enum, range, duplicate id, stale id, stale digest
  and invalid references with a named error; it never invents an explanation
  when only scores were returned.
- **F2 — the rules baseline.** Deterministic logic handles the exact
  constraints first and classifies the rest, and the arm is measured on the
  frozen corpus: per-family precision/recall/confusion, coverage, abstention
  and the accepted-decision count. No model, no network.
- **F3 — the record.** `docs/evals/semantic-decisions.md` carries the corpus
  hash, the split, the baseline table and its limits; one `[Unreleased]` entry
  and one `docs/evals/coverage.md` row mark the corpus as authored and
  unmeasured by any model.

## Blast radius

One feature area: an eval corpus, a contract library and a checker, all new
paths under `docs/analysis/semantic-decisions/` and `scripts/{lib,}/decision*`.
No shared harness path changes: no skill, no existing `evals/` corpus, no store
schema, no assertion kind, no CI workflow, no `docs/pipeline.md`.

Overlap check at grooming: `SPEC-0106` classified inbox notes with a small local
model (implemented); `SPEC-0108` is the semantic-preservation oracle whose
fixtures this spec may reuse but never reopens; `SPEC-0109`/`SPEC-0110` froze and
measured controlled-language prose. None freezes a bounded decision contract or
measures a rules-only baseline over one, so nothing here re-measures an existing
cell. The two later #29 slices (adapter/replay, paid benchmark) are approved as a
split and deliberately absent from this spec.

## Non-Goals

- Live or paid inference of any kind, including subscription quota. No hosted
  arm (C), no local-model arm (B), no specialized-decision arm (D), no hybrid
  arm (E): those are the separately authorized benchmark.
- A provider adapter, a replay harness or fake-provider fixtures: second slice,
  only if this one lands.
- A new dependency, runtime, service, registry or Python/Rust tool; a new eval
  assertion kind, matcher or store field (the harness freeze).
- Any authority granted by inference, any automatic policy change, any skill
  installation or global skill.
- Behavioural evals as a CI gate; they stay local and budget-approved.

## Flow

1. Inventory the existing eval runner, fixture and oracle conventions (#6, #13,
   #27) and reuse what is there; do not reopen a closed spec.
2. Freeze the cases, the split and the labels under
   `docs/analysis/semantic-decisions/`, then hash the tree.
3. Freeze the contract and its validator with fixtures for every rejection
   class.
4. Run the rules-only baseline over the frozen corpus and write the page.
5. Stop. This slice buys no draw and installs nothing.

## Data

A case is a record, not prose:

```json
{
  "id": "01-diagnostic-classification",
  "family": "diagnostic-classification",
  "questionKind": "choice",
  "candidates": ["broken-build", "missing-context", "ambiguous-request", "unknown"],
  "context": "docs/analysis/semantic-decisions/contexts/01.md",
  "contextDigest": "sha256:…",
  "label": ["broken-build"],
  "split": "development",
  "provenance": {
    "source": "authored",
    "author": "…",
    "date": "2026-…",
    "adjudicated": false
  }
}
```

A question/answer pair shares one shape across arms: the same case id, the same
candidates, the same context digest and the same budget. The contract version is
part of both records, so an arm that changes the question cannot be compared.

## Acceptance Criteria

1. **The corpus is frozen.** 60–100 cases, each with a family, question kind,
   bounded context, label, split and provenance; the split counts are stated;
   the tree hash is recorded; a second run of the checker emits the same bytes
   and leaves the corpus unchanged.
2. **Every rejection class is named.** The validator accepts a well-formed
   question/answer and rejects, with a named error each: schema mismatch, an
   enum or range violation, a duplicate candidate id, a stale case id, a stale
   context digest, and an invalid reference; an answer carrying text but no
   scores is not turned into an explanation.
3. **The rules baseline is measured.** Per-family precision, recall, confusion,
   coverage and abstention are reported on the held-out set, with the exact
   command and the accepted/abstained counts; no model call and no socket is
   made.
4. **Nothing else moved.** No skill, no existing `evals/` corpus, no
   `docs/pipeline.md` and no harness file changes; no new dependency.
5. **The record is published.** The evidence page, the coverage row and the
   `[Unreleased]` entry agree with the corpus hash and the baseline numbers.

## Results

Implemented in `95a2699` and merged as `1bba766`. The corpus freezes **80 cases**
(five families, 8/4/4 per family → 40 development / 20 calibration / 20 held-out)
in **161 files**, tree hash
`1aa45718e9e72863f8e922cc3ebe1357d053547ed7fc9498c810b198d1d143e5`. Every case
carries two annotation sets; five disagreements were adjudicated. The contract
validator names nine rejection classes, and an abstention carrying free text is
rejected rather than silently dropped. The rules-only baseline on the held-out
split accepts **16/20** and abstains 4 — coverage 0.8, accuracy 0.9 — with the two
accepted misses (`diag-14`, `rele-15`) published. No model call, no socket, no
dependency. Evidence: `docs/evals/semantic-decisions.md`.

## Open Questions

- **The family set.** PDLC #68's diagnostic taxonomy is the proposed first
  family; the freeze records which cases came from it and which were authored
  here. Consumer coordination (#67, #68, Forge #7) may narrow it.
- **The provider is out of scope.** Jev 1.14 is a candidate, not an assumption:
  its exact model id, endpoint, question/answer schema, limits and retention are
  verified at execution time by the benchmark spec, not here.
- **Labels are synthetic.** The corpus proves the contract and the baseline, not
  field accuracy; a later spec may replace cases with adjudicated real ones.

## Prompt Notes

- Requirements: a frozen corpus, a versioned contract and a rules baseline; no
  model, no network, no new dependency.
- Entities: case (id, family, question kind, candidates, context digest, label,
  split, provenance), question record, advisory answer, rejection class.
- Approach: pure functions in `scripts/lib/decision-contract.mjs`, a thin
  checker CLI, a JSON corpus under `docs/analysis/semantic-decisions/`.
- Structure: one corpus directory, one page, one lib with its test.
- Operations: freeze, validate, run the baseline, hash, publish.
- Norms: existing runner conventions; English; no invented explanations;
  unknown is `unknown`, never zero; behavioural evidence stays local.
- Safeguards: input text is untrusted data; the corpus is synthetic or public,
  with no secrets, private state or credentials; there is no socket and no
  provider call in this slice; no hidden fallback; no authority from a model.
- Tests: the corpus check (freeze, hash, split), the contract validator per
  rejection class, the baseline report.
