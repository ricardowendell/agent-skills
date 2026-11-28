---
id: TASK-136
title: 'evals: run the controlled-language 48-draw screen'
status: Done
assignee: []
created_date: '2026-11-28T01:53:00Z'
updated_date: '2026-11-28T12:01:00Z'
labels:
  - evals
  - prose
dependencies: []
references:
  - https://github.com/ricardowendell/agent-skills/issues/26
  - docs/milestones/V0.10.0.md
priority: high
ordinal: 136000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Origin: issue #26 (accepted defaults, 2026-11-27), horizon V0.10.0, after SPEC-0109. Run the frozen 12-case x 4-arm screen once on opencode-go/deepseek-v4.1-flash: 48 draws, repeat 1, no wave. Stage each arm in a temporary worktree, run the existing eval runner, and report accepted/total, first-pass, tokens, observed cost or unknown, retries and critical violations per arm. Decide keep, reject or wave against the 15% tokens-per-accepted threshold; a single-rep screen is never published as a rate. The 288-draw wave is a separate spec.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The budget-approval block is present and approved for 48 draws on one model before the first draw; otherwise no draw runs.
- [x] #2 48 draws are recorded with their run dirs; provider aborts and stalls are infrastructure, not passes or failures; no skill, fixture or corpus changes.
- [x] #3 The evidence page reports per-arm accepted/total, first-pass, tokens, cost (observed or unknown), retries and critical violations, and records keep/reject/wave; no rate is claimed from one repetition.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-11-28T12:01:23.391Z

---

Measured 2026-11-28: 48/48 cells, 57 draws (9 infrastructure retries) on opencode-go/deepseek-v4.1-flash. Decision keep — no adoption: C is 11.4% above A and 15.2% below B in tokens per accepted task, D is 18.6% above A; none clears the 15%-below-both threshold, so the 288-draw wave does not open. 34 passed, 9 failed, 5 unscored (2 contaminated, 3 stalls), all named. Evidence: docs/evals/controlled-language-screen.json and docs/evals/controlled-language.md.

---

created: 2026-11-28T12:11:10.970Z

---

Correction 2026-11-28 (review finding): the screen staged 75 draws, not 57 — 48 recorded cells, 9 superseded retries and 18 aborted draws killed mid-flight by shell-daemon shutdowns; 57 produced a result. Every attempt is now named in docs/evals/controlled-language-screen.json (abortedDraws, supersededDraws, runDir on each infrastructure retry) and cited in docs/evals/controlled-language.md. The decision is unchanged: keep, no adoption.

---
<!-- COMMENTS:END -->
