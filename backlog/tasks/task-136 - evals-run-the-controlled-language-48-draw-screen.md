---
id: TASK-136
title: 'evals: run the controlled-language 48-draw screen'
status: To Do
assignee: []
created_date: '2026-11-28T01:53:00Z'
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
- [ ] #1 The budget-approval block is present and approved for 48 draws on one model before the first draw; otherwise no draw runs.
- [ ] #2 48 draws are recorded with their run dirs; provider aborts and stalls are infrastructure, not passes or failures; no skill, fixture or corpus changes.
- [ ] #3 The evidence page reports per-arm accepted/total, first-pass, tokens, cost (observed or unknown), retries and critical violations, and records keep/reject/wave; no rate is claimed from one repetition.
<!-- AC:END -->
