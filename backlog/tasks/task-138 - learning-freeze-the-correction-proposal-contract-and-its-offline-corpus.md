---
id: TASK-138
title: 'learning: freeze the correction proposal contract and its offline corpus'
status: Done
assignee: []
created_date: '2026-11-28T14:37:00Z'
updated_date: '2026-11-28T15:09:00Z'
labels:
  - learning
  - semantic
dependencies: []
references:
  - https://github.com/ricardowendell/agent-skills/issues/24
  - docs/milestones/V0.11.0.md
priority: high
ordinal: 138000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Issue #24 (milestone 0.11.0, V0.11.0): before any model or upstream skill runs, freeze a synthetic 60-case corpus across the six declared classes and the cited-proposal contract (source, applicability, rationale status, evaluation, target), then measure the rules-only baseline offline and record the keep/compose/create/no-go decision. No second store, no automatic promotion, no transcript egress, no new dependency. First slice of the #24 split; the model arms and the pinned upstream comparison need separate authorization.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The synthetic corpus covers the six classes with splits, provenance and a recorded hash.
- [ ] #2 Every proposal cites source, applicability, rationale status, evaluation and target, and an inferred rationale requires confirmation.
- [ ] #3 The rules-only baseline is measured on the held-out split and the keep/compose/create/no-go decision is recorded, with no model call.
<!-- AC:END -->
