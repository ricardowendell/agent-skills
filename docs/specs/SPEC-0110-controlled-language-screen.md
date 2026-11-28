---
id: SPEC-0110
title: The controlled-language screen is measured before the wave
status: implemented
priority: P1
task: TASK-136
milestone: V0.10.0
capabilities: [prose, evals]
created_at: 2026-11-27
updated_at: 2026-11-27
source_docs:
  - backlog/tasks/task-136 - evals-run-the-controlled-language-48-draw-screen.md
  - docs/milestones/V0.10.0.md
  - docs/specs/SPEC-0109-controlled-language-arms.md
related_decisions: []
depends_on: []
blocks: []
files:
  - scripts/lib/controlled-language-screen.mjs
  - scripts/lib/controlled-language-screen.test.mjs
  - scripts/run-controlled-language-screen.mjs
  - docs/evals/controlled-language-screen.json
  - docs/evals/controlled-language.md
  - docs/roadmap.md
  - CHANGELOG.md
  - docs/specs/active/SPEC-0110-controlled-language-screen.md
  - backlog/tasks/task-136 - evals-run-the-controlled-language-48-draw-screen.md
tests:
  - node --test scripts/lib/controlled-language-screen.test.mjs
  - node scripts/run-controlled-language-screen.mjs --dry-run
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node --test scripts/lib/evals/*.test.mjs
  - node --test scripts/lib/*.test.mjs
  - node --test skills/bootstrap-project-harness/scripts/*.test.mjs
  - node scripts/check-sensor-parity.mjs
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0110-controlled-language-screen.md --base main
---

# SPEC-0110: The controlled-language screen is measured before the wave

## Purpose

Issue #26 asks whether an adapted controlled-language profile lowers the cost per
accepted task. The instrument is frozen in `SPEC-0109`: 12 cases, four arms,
profile v1. This spec runs the **screen** — 12 × 4 × 1 × 1 = 48 draws on one
model — and records whether the result justifies the 288-draw wave.

It is the first paid step of the program. The budget block is approved before
the first draw; a single repetition is a screen, not a rate; a negative or flat
result closes #26 instead of buying the wave.

## User Outcome

A reader sees, per arm, how many tasks were accepted, the first-pass result, the
tokens and the observed cost (or `unknown`), the infrastructure retries and the
critical violations, with every run directory cited. The page ends with one
decision: `wave` if C or D cuts tokens per accepted task by at least 15% without
an increase in critical violations, otherwise `keep` (no adoption) or `reject`.
The screen is never published as a pass rate.

## Scope

- **F0 — the budget gate.** The `## Budget approval` block in
  `docs/evals/controlled-language.md` must say `approved` with the approver, the
  date, the model and `48` draws. The runner refuses to start otherwise. The
  approval is the human act that precedes the first paid draw.
- **F1 — the runner.** `scripts/lib/controlled-language-screen.mjs` plans and
  aggregates; `scripts/run-controlled-language-screen.mjs` stages each arm in a
  temporary git worktree of the current commit, applies the arm text to its
  surface (and the D contracts under `references/obligations.json` with the one
  directive line that names them), runs the 12 cases through the existing
  `eval.mjs` with `--repeat 1`, and removes the worktree. The repository
  checkout is never modified.
- **F2 — the draws.** 48 draws on `opencode-go/deepseek-v4.1-flash`, one
  repetition per cell. An abort or stall is infrastructure and is excluded from
  the arm's denominator, named in the report. No behavioural retry is added;
  the policy retry budget is unchanged.
- **F3 — the measurement.** Per arm: accepted/total over clean draws,
  first-pass, input/output/reasoning tokens, provider cost when observed,
  retries, and the critical violations (a red assertion in the case's auto
  checks). Cost per accepted task is reported in tokens; USD is `unknown` when
  the provider records `cost: 0`. The comparison uses tokens per accepted task.
- **F4 — the decision and the page.** `docs/evals/controlled-language-screen.json`
  holds the machine-readable results; `docs/evals/controlled-language.md`
  records the table, the run dirs, the limits and the decision. Update the
  roadmap's `V0.10.0` note and add one `[Unreleased]` entry. The wave is a
  separate spec and is not groomed here.

## Non-Goals

- The 288-draw wave, a second model, or a strong-model baseline. The screen is
  one model, one repetition.
- A skill, profile, fixture or corpus edit. The arms are staged in a temporary
  worktree; `skills/`, `evals/` and `docs/analysis/controlled-language/` are
  byte-identical after the run.
- A new eval assertion, matcher, command or store field (the harness freeze).
  The runner orchestrates the existing `eval.mjs`.
- A promotion, a global rewrite, a style gate or a formal STE claim.

## Data

The 48 cells are the 12 case ids from `SPEC-0109` × A/B/C/D. The runner writes
one result object per cell and aggregates:

```json
{
  "case": "01-implement-from-prompt-1",
  "arm": "C",
  "runDir": "2026-11-28T…--implement-from-prompt--opencode-go-deepseek-v4-1-flash",
  "status": "passed|failed|unscored",
  "tokens": { "input": 0, "output": 0, "reasoning": 0 },
  "cost": null,
  "criticalViolations": [],
  "infrastructure": false
}
```

A cell is accepted when its auto assertions pass. `cost` is the provider-reported
USD or `null` (unknown); the primary cost signal is total tokens. The arm
comparison is against A and B on the same 12 cases.

Budget block (the only part of the page that gates the run):

```markdown
## Budget approval

- approver: <name>
- date: YYYY-MM-DD
- cap: 48 draws, 1 model (`opencode-go/deepseek-v4.1-flash`), repeat 1
- status: pending | approved
```

## Acceptance Criteria

1. **The budget gate is real.** `--dry-run` prints the 48-cell plan and the
   `approved` block; `--run` refuses with a named error when the block is
   `pending`, the approver/date is empty, the cap is not 48, or the model is not
   the primary one. No draw starts before the gate passes.
2. **The staging is isolated.** Each arm runs in a temporary worktree of the
   current commit; the surface is the only file changed; the four arms produce
   distinct skill hashes; the worktree is removed and `git status` in the
   checkout is unchanged after each arm.
3. **48 draws are recorded.** Every cell has a run dir, a status, tokens and a
   cost (or `null`); an abort or stall is marked infrastructure, excluded from
   the denominator and named. No cell is silently dropped.
4. **The measurement is complete.** The results JSON and the evidence page
   report per arm: accepted/total clean draws, first-pass, input/output/reasoning
   tokens, observed cost or unknown, retries and critical violations; every run
   dir is cited. The one-repetition limit is stated next to the table.
5. **The decision follows the threshold.** `wave` only if C or D is at least
   15% below A and B in tokens per accepted task with no increase in critical
   violations; otherwise `keep` (no adoption) or `reject`. A single-rep screen is
   not a rate and is not published as one.
6. **Nothing else moved.** No skill, fixture, profile or corpus file changed;
   the corpus hash matches `b7344826…`; the D contracts are staged only in the
   temporary worktree.
7. **The record is published.** The evidence page, the roadmap note and the
   `[Unreleased]` entry are updated; the spec's Results cites the run dirs and
   the decision; nothing is pushed.
8. **The gates stay green.** The declared `tests:` commands pass, and no file
   outside `files:` changes.

## Open Questions

- **Cost is measured in tokens.** The provider records `cost: 0` in the stored
  draws, so USD is `unknown`; the threshold is applied to tokens per accepted
  task. If the provider starts reporting USD, the page reports both and the
  decision uses USD; the token comparison stays as corroboration.
- **The D directive.** The corpus stores the contracts path; the runner adds
  one line at the top of the D surface naming `references/obligations.json`.
  That line is the only difference between C and D; it is not a profile change.
- **One repetition cannot separate noise.** The screen can only recommend
  `wave`; it cannot publish a cost reduction. The wave repeats three times.

## Prompt Notes

- Requirements: 48 cells, budget gate, temp-worktree staging, existing
  `eval.mjs`, tokens as cost, decision, evidence.
- Entities: arm record, cell result, run dir, accepted/total, tokens, cost,
  critical violation, budget block.
- Approach: plan from `SPEC-0109`; stage per arm; run the 12 cases; aggregate;
  decide; write the page.
- Structure: a pure library, a CLI, a test, the results JSON and the evidence
  page.
- Operations: dry-run first, then the approved run, then the aggregation and
  the decision.
- Norms: one model, one repetition, no behavioural retry, run dirs cited, unknown
  is not zero.
- Safeguards: no repo write during staging, no skill/corpus edit, no wave, no
  promotion.
- Tests: the dry-run plan (AC-1), the staging isolation (AC-2), the aggregation
  and threshold (AC-3–AC-5).

## Results

Measured 2026-11-28 on `opencode-go/deepseek-v4.1-flash`: 48/48 cells, 75 draws
staged (57 with a result: 9 superseded retries and 18 aborted by daemon
shutdowns, all named), recorded in
[`controlled-language-screen.json`](../../evals/controlled-language-screen.json)
with the per-cell run dirs cited in
[`controlled-language.md`](../../evals/controlled-language.md).

**Decision: `keep` — no adoption.** C is the best arm at 37,208 tokens per
accepted task: 11.4% above A (33,410) and 15.2% below B (43,892); D is 18.6%
above A. The threshold is 15% below both controls, so no arm qualifies and the
288-draw wave does not open. 34 cells passed, 9 failed, 5 were unscored
(2 contaminated reads, 3 stalls) and are named in the page; one repetition per
cell is a screen, not a rate.
