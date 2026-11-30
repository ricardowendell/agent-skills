---
id: TASK-142
title: 'evals: measure the experience review against the shared fixtures'
status: To Do
assignee: []
created_date: '2026-11-30T19:30:00Z'
labels:
  - evals
dependencies: []
references:
  - docs/evals/visual-corpus.md
  - docs/specs/active/SPEC-0038-experience-review.md
  - docs/specs/SPEC-0077-no-visual-oracle-and-the-claim-says-so.md
priority: medium
ordinal: 142000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Split from SPEC-0038 on 2026-11-30: the procedure and the corpus ship there, and the comparison that decides whether the procedure beats the current route needs a paid budget and a reachable preview. Four arms - current route, reference-guided, candidate, optional pstack - on the frozen fixtures, scored against the answer key for precision, recall, false positives, coverage and human review time. An inconclusive or null result is published as such. No visual pass rate, no browser engine, no gate.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The seeded fixture yields reproducible findings for the unnamed button, the missing error state and the focus trap, or labels them `unverifiable`.
- [ ] #2 The clean control yields no verified violation; any finding there is recorded as a false positive.
- [ ] #3 Precision, recall, coverage and human review time are published per arm, or the result is recorded as inconclusive with the reason.
- [ ] #4 The pstack arm is recorded as adopted, inconclusive or no-go.
- [ ] #5 The report names the coverage limit of the surface it reviewed and never publishes a measured visual pass rate.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
<!-- COMMENTS:END -->
