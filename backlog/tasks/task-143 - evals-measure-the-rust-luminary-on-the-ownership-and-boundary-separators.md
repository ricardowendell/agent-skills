---
id: TASK-143
title: 'evals: measure the Rust Luminary on the ownership and boundary separators'
status: To Do
assignee: []
created_date: '2026-11-30T20:40:00Z'
labels:
  - evals
dependencies: []
references:
  - evals/rust-luminary/cases.md
  - docs/specs/SPEC-0116-rust-luminary.md
priority: medium
ordinal: 143000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The Rust Luminary ships as draft; unmeasured: ten staged cases, no draw. Two of them have an objective oracle - ownership (fixture 1) and the dependency boundary (fixture 6) - and they are the cheapest honest test of whether the skill changes the outcome. Two arms, five draws per arm on the boundary case (wave 1), scored by the assertions already in cases.md, with false positives counted on the clean control and reviewer minutes recorded. A real workspace the owner supplies is scanned once and summarized by defect class and count only, with no path or identifier. An inconclusive result is published as inconclusive.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Ten draws (case 6 x 2 arms x 5) in wave 1, with run directories recorded in coverage.md.
- [ ] #2 Every draw is scored by the assertions already in cases.md, not a rubric written after the fact.
- [ ] #3 False positives on the clean control are counted and published.
- [ ] #4 The report states that two of ten cases are measured and the other eight remain unmeasured.
- [ ] #5 Reviewer minutes are recorded per arm, measured rather than estimated.
- [ ] #6 The real-workspace smoke test is summarized by defect class and count only, with no identifier.
- [ ] #7 No harness, corpus, answer-key, skill or scan change.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
<!-- COMMENTS:END -->
