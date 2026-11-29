---
id: TASK-139
title: 'evals: replay recorded decision answers through the contract offline'
status: Done
assignee: []
created_date: '2026-11-29T01:00:00Z'
updated_date: '2026-11-29T01:12:00Z'
labels:
  - evals
  - semantic
dependencies: []
references:
  - https://github.com/ricardowendell/agent-skills/issues/29
  - docs/specs/SPEC-0111-bounded-decision-contract.md
priority: high
ordinal: 139000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Issue #29 (slice 2, SPEC-0111 follow-up): a fake provider adapter that replays recorded answer payloads offline through the frozen bounded-decision contract. Covers malformed, oversized, stale, injected, timeout, unavailable, quota/429, cancellation and retry-limit shapes with named outcomes and no hidden fallback; at most one budgeted fallback. No model, no network, no dependency. The paid benchmark stays unauthorized (slice 3).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A recorded payload replays deterministically through the contract, and the replay corpus is frozen with a hash.
- [ ] #2 Every failure class yields a named outcome; there is no hidden fallback and at most one budgeted retry.
- [ ] #3 The replay proves it makes no network call, and no existing corpus, skill or harness file changes.
<!-- AC:END -->
