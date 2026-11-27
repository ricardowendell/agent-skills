---
id: TASK-134
title: 'evals: a semantic preservation oracle for agent-facing prose'
status: Done
assignee: []
created_date: '2026-11-27T20:34:00Z'
updated_date: '2026-11-27T22:44:00Z'
labels:
  - evals
  - prose
dependencies: []
references:
  - https://github.com/ricardowendell/agent-skills/issues/27
  - docs/milestones/V0.10.0.md
priority: high
ordinal: 134000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Origin: issue #27 (approved complement, 2026-11-27), horizon V0.10.0. Build the deterministic oracle a controlled-language rewrite must pass: structured obligation records (stable ID, actor, modality, condition, action, exception, scope, evidence, stop behavior) plus a checker that detects a missing obligation, a changed modality/authority/condition/exception/literal, an unauthorized new obligation and an unresolved conflict. The corpus is synthetic, frozen before the first measurement and offline; no model is in the gate. The oracle is #26's acceptance instrument; it creates no skill and edits no source text.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The frozen corpus detects every seeded critical loss (exception deleted, negation inverted, authority changed, modality weakened) and no benign rewrite produces a critical finding.
- [x] #2 The checker emits stable rule IDs and links source and candidate spans; an unresolved conflict abstains instead of inventing a resolution.
- [x] #3 A run is read-only (corpus hash unchanged) and offline; the evidence page reports recall, false positives, runtime and review cost.
<!-- AC:END -->
