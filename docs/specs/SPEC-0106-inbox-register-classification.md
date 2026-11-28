---
id: SPEC-0106
title: Inbox register classification by a small local model
status: implemented
priority: low
task:
created_at: 2026-11-21
updated_at: 2026-11-21
source_docs: []
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/specs/active/SPEC-0106-inbox-register-classification.md
  - scripts/lib/classify.mjs
  - scripts/lib/classify.test.mjs
  - scripts/lib/classify-labels.json
  - scripts/classify-eval.mjs
tests:
  - node --test scripts/lib/classify.test.mjs
  - node scripts/classify-eval.mjs --json
---

# SPEC-0106: Inbox Register Classification By A Small Local Model

## Purpose

`process-inbox` classifies a note's register before extracting anything: firm
(it records a decision), exploratory (it proposes or evaluates), or rumination
(it reflects). Getting this wrong upward files a proposal as a decision and
corrupts the product docs; getting it wrong downward costs a re-read. Test
whether the local 4B can do that first pass well enough to route notes, against
a fixed bar and a deterministic baseline.

**Outcome: not adopted.** The model cleared neither the bar nor the baseline on
the full set, and only tied the baseline once four arguable labels were removed.
The harness and labels are kept so a stronger model can be retested.

## Scope

- 23 real notes from this machine, labelled in a separate pass with the rubric
  recorded in `classify-labels.json`; paths + hashes, not note content.
- Three methods: prompt v1 (definitions only), prompt v2 (adds the decision test
  and the over-claiming failure mode), and a cue-word baseline.
- One metric split out on purpose: **danger** = an exploratory or ruminative
  note classified `firm`.
- Nothing is written into `process-inbox`; no CLI shim is installed.

## Non-Goals

- No destination routing as a gate; destinations are recorded but not scored.
- No per-section classification (the design lesson below explains why it matters).
- No model comparison beyond the installed 4B.
- No change to the skill's workflow.

## Design

- `classify.mjs` holds the schema, both prompts, the baseline and validation, so
  the experiment is testable without a model.
- The eval verifies each note's hash, so a note edited after labelling is
  reported and skipped instead of silently scoring.
- Sources are read in place; the repo stores paths and labels only.
- Bar fixed before running: accuracy ≥ 85%, danger ≤ 1, mixed recall ≥ 50%, and
  accuracy at least 5 points above the baseline.

## Acceptance Criteria

- [x] 23 notes labelled with a rationale each, in a separate pass.
- [x] Both prompts and the baseline scored on the same notes.
- [x] Danger measured separately from accuracy.
- [x] Result and its sensitivity recorded, not just the headline.
- [x] No wiring into `process-inbox`, because the bar failed.
- [x] Model-free tests cover preparation, parsing, validation and the baseline.

## Measurements

`node scripts/classify-eval.mjs`, gemma-4-e4b, temperature 0, 23 notes (10 firm,
13 non-firm; two marked mixed), one run, 1.6 minutes total.

| Method | Accuracy | Danger | Timid | Mixed P/R |
| --- | --- | --- | --- | --- |
| cue baseline | **78%** (18/23) | **0** | 5 | — |
| prompt v1 | 48% (11/23) | 8 | 2 | — |
| prompt v2 | 70% (16/23) | 1 | 4 | 0.17 / 0.50 |

v2 returned one unparseable answer (contract failure) on
`furos-no-game-design`, counted wrong.

**Sensitivity.** Four labels are arguable (`topbar`, `travei`, `forge-pdlc`,
`conversa-psicologo`). Dropping them, over 19 notes:

| Method | Accuracy | Danger |
| --- | --- | --- |
| cue baseline | 84% (16/19) | 0 |
| prompt v2 | 84% (16/19) | 0 |

So the model is not clearly worse than the rules; it is not measurably better
either, and it costs a model call per note.

## Results

- **Prompt direction matters more than model size.** v1 called 8 of 13 non-firm
  notes `firm` — the dangerous direction — because it reads any structured,
  confident proposal as a decision. v2, which names that failure mode, cut it to
  1, at the cost of under-claiming settled notes.
- **Mixed is not detected.** The skill says a note can be mixed and must be
  classified by section; the single-label task flattens exactly that. v2's mixed
  precision was 0.17. This is a task-shape problem, not a prompt problem.
- **The baseline is strong because the criterion is linguistic.** Notes that
  settle say "decidido/deve/will"; notes that propose say "proposta/talvez/vale".
  A 4B adds no information the cue list does not already carry.
- **Decision.** Do not route notes through the model. Keep the cue baseline as
  the cheap pre-read if one is wanted, and keep the human pass as the decision.
  A per-section classifier on a stronger model is the only version worth
  retesting; a single label on a 4B is not.

## Follow-up: per-section classification

The one design the skill actually names was tested on the same 23 labels:
split on `##`, classify every section with v2, then take a weighted plurality;
`mixed` is true when a firm and a non-firm section coexist.

| Method | Accuracy | Danger | Timid | Mixed recall |
| --- | --- | --- | --- | --- |
| sections | 65% (15/23) | 1 | 6 | 0% |
| v2 single label | 70% (16/23) | 1 | 4 | 50% |
| cue baseline | 78% (18/23) | 0 | 5 | — |

Sectioning made it worse. With only a heading and a few lines, every section
reads as "exploratory", and the aggregation never sees the firm/exploratory
split it exists to detect. The skill's per-section rule preserves mixed notes
for a human; it does not produce a better single label. No further
classification work without a stronger model.

## Open Questions

- Do 4 arguable labels out of 23 make the labelled set too small to rank the
  methods? Yes for a 5-point margin; the sensitivity table is the honest bound.
- No backlog task, so the spec sits outside the PDLC queue.
