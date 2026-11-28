---
id: TASK-137
title: 'evals: freeze the bounded decision contract and its offline corpus'
status: Done
assignee: []
created_date: '2026-11-28T13:14:00Z'
updated_date: '2026-11-28T14:35:00Z'
labels:
  - evals
  - semantic
dependencies: []
references:
  - https://github.com/ricardowendell/agent-skills/issues/29
  - docs/milestones/V0.10.0.md
priority: high
ordinal: 137000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Issue #29 (milestone 0.10.0): before any model is called, freeze a 60-100 case labeled corpus across the decision families and a versioned bounded-decision contract, then measure the rules-only baseline offline. No live or paid inference, no provider adapter, no new dependency. First slice of the #29 split; the replay/adapter and the live benchmark are separate specs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The corpus is frozen with its splits, labels and provenance, and the corpus hash is recorded.
- [ ] #2 The contract validator accepts a well-formed question/answer and names every malformed class it rejects.
- [ ] #3 The rules-only baseline is measured on the frozen corpus and reported per family, with no model call.
<!-- AC:END -->
