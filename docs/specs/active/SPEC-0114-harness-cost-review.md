---
id: SPEC-0114
title: The process and its checks are reviewed for cost and yield
status: draft
priority: low
task: TASK-132
milestone: V0.14.0
capabilities: [pipeline, evals]
created_at: 2026-11-28
updated_at: 2026-11-30
source_docs:
  - backlog/tasks/task-132 - harness-review-whether-the-existing-process-and-checks-still-justify-their-cost.md
  - docs/pipeline.md
  - skills/tighten-harness/SKILL.md
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/evals/harness-cost-review.md
  - docs/specs/active/SPEC-0114-harness-cost-review.md
  - backlog/tasks/task-132 - harness-review-whether-the-existing-process-and-checks-still-justify-their-cost.md
tests:
  - pdlc preflight
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0114-harness-cost-review.md --base main
---

# SPEC-0114: The process and its checks are reviewed for cost and yield

## Purpose

`tighten-harness` deliberately makes existing checks stricter; nothing owns the
opposite question. This is a read-only spike: inventory the gates and required
steps, and for each report what it costs, what it caught in recent cycles, and a
keep/narrow/retire recommendation. It is not a new mechanism and it edits no
policy file.

## User Outcome

A reader can see every gate and required step with its cost and its yield, so a
later human gate can narrow or retire what no longer pays for itself.

## Scope

- **F0 — the inventory.** Every gate and required step the repository runs:
  `pdlc preflight`, `lint`, `selftest` and each of its components, the
  pre-commit hook, `spec-check`, `check-evidence`, the behavioural evals, the
  release checks, and the manual steps (review, verify, merge).
- **F1 — the cost and yield.** Per item: operator time, paid draws or model
  cost, maintenance cost, and the evidence of what it caught in the recent
  cycles (a commit, a run, or a named finding), or `nothing observed`.
- **F2 — the recommendation.** Per item: keep, narrow or retire, with the
  evidence behind it; a proposed change is named as a human gate, never applied.
- **F3 — the artefact.** `docs/evals/harness-cost-review.md`; nothing is added
  to an always-loaded document (AGENTS.md, pipeline.md, a skill core).

## Blast radius

Documentation only: one results artefact plus the spec and the task. No script,
skill, policy, milestone, gate or workflow changes, and no new dependency.

## Non-Goals

- Editing `docs/pipeline.md`, a milestone, a skill or a hook; any change is a
  human gate proposed here, not made here.
- Adding a new gate, a scoring mechanism or an always-loaded document.
- Claiming a saving that was not observed; `nothing observed` is a valid entry.

## Flow

1. Enumerate the gates and steps from `docs/pipeline.md`, the hook config and
   the scripts the gates call.
2. For each, collect its cost and what it caught in the recent cycles.
3. Write the table and the keep/narrow/retire recommendation, naming proposed
   changes as human gates.
4. Stop; nothing is applied.

## Acceptance Criteria

1. **Every gate is listed with its cost and its yield.** Each item carries
   operator time, model/paid cost (or `none`), maintenance cost, and the
   evidence of what it caught (a commit, a run or a named finding) or
   `nothing observed`.
2. **Every item has a recommendation.** Keep, narrow or retire, with the
   evidence behind it; no item is left without one.
3. **No policy is edited.** `docs/pipeline.md`, the milestones, the skills and
   the hooks are unchanged; every proposed change is named as a human gate.
4. **The output is a results artefact.** It lives under `docs/evals/` and is not
   added to an always-loaded path; no other file changes.

## Open Questions

- **Dependencies were re-decided on 2026-11-30.** `TASK-132` originally waited
  on `TASK-127` (survey collector), `TASK-128` (bootstrap change plan) and
  `TASK-130` (evidence packet), all `To Do`. The spec's own flow reads
  `docs/pipeline.md`, the hook configuration and the recent cycles, so the
  inventory does not need them; the order is lifted here and those tasks keep
  their own horizons.
- **The horizon now exists.** `V0.14.0` declares the `pipeline` capability this
  review needs, alongside `SPEC-0103`. The manifest is documentation until a
  human activates it.
- **The recent cycles are the evidence window.** The review should name the
  window it used (for example the V0.10.0–V0.12.0 cycles) so the yield claims
  are checkable.

## Prompt Notes

- Requirements: a read-only inventory with cost and yield per gate, and a
  keep/narrow/retire recommendation; no policy edit.
- Entities: gate, required step, cost (operator time, paid usage, maintenance),
  evidence of yield, recommendation.
- Approach: read the policy, the hook configuration and the gate scripts; sample
  the recent commits and runs for what each check caught.
- Structure: one results page under `docs/evals/`.
- Operations: enumerate, measure, recommend, publish; stop.
- Norms: English; `nothing observed` is not zero and not a saving; a proposal is
  a human gate.
- Safeguards: no policy, skill or hook edit; no new mechanism; no unsupported
  rate or saving.
- Tests: the artefact exists and names every gate; the policy files are
  unchanged; spec-check passes.
