---
id: TASK-135
title: 'evals: the controlled-language arm corpus for #26'
status: Done
assignee: []
created_date: '2026-11-27T22:47:00Z'
updated_date: '2026-11-28T01:46:00Z'
labels:
  - evals
  - prose
dependencies: []
references:
  - https://github.com/ricardowendell/agent-skills/issues/26
  - docs/milestones/V0.10.0.md
priority: high
ordinal: 135000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Origin: issue #26 (accepted defaults, 2026-11-27), horizon V0.10.0. Build the frozen arm corpus the controlled-language screen consumes: 12 cases over four instruction surfaces (skill procedure, AGENTS constraint, spec criteria, handoff), four arms (A current, B concise unconstrained, C profile-v1, D C plus typed contracts), profile-v1, and a validator that proves every arm preserves the source obligations and literals through the SPEC-0108 oracle. Deterministic and offline; no skill in the repo changes; the 48-draw screen and the 288-draw wave are separate specs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every case has A/B/C/D, the surface path and the A hash; the profile-v1 text passes the mechanical checks and the SPEC-0108 oracle finds no lost obligation or literal.
- [x] #2 The staging test builds each arm in a temp dir from the current skill or fixture plus the rewritten surface; no installed skill or fixture changes.
- [x] #3 The validator is read-only and offline; no paid draw runs, and the screen protocol (12 x 4 x 1 x 1 = 48 on the primary model) is written down but not executed.
<!-- AC:END -->
