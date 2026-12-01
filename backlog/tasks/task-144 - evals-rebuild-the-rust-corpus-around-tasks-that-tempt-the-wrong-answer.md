---
id: TASK-144
title: 'evals: rebuild the Rust corpus around tasks that tempt the wrong answer'
status: Done
assignee: []
created_date: '2026-11-30T21:10:00Z'
updated_date: '2026-12-01T01:19:00Z'
labels:
  - evals
dependencies: []
references:
  - evals/rust-luminary/cases.md
  - docs/specs/SPEC-0116-rust-luminary.md
priority: high
ordinal: 144000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The first measured case was a non-discriminator (5/5 vs 5/5) because the corpus asks the model to repeat a diagnosis rather than to make a change: the prompt names the defect, the fixture's doc comment states the fix, and the assertion restates the prompt. Rebuild five cases as tasks where the cheap answer is the antipattern - clone to silence the borrow checker, unwrap in a library, extend a closed enum, widen a public field - and the oracle is the code written, through a filematch pair on the whole file. Two structural cases grade placement instead: thirteen flat modules force a group, and a god module must not grow a sixth concern. Retire case 6 with its run directories; keep fixtures/6 as the scan's architecture fixture. No new assertion kind.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 No fixture under 1, 2, 3, 7 or 8 contains a comment, doc line or test name that names the defect or the fix.
- [ ] #2 No prompt names the defect class or asks for a review; each asks for the change.
- [ ] #3 Each negative assertion fails the tempting answer on a copy and passes the holding answer, recorded per case.
- [ ] #4 Every case is one prompt, one change and one oracle.
- [ ] #5 Case 6 is retired in the corpus with both run directories cited; fixtures/6 stays.
- [ ] #6 No harness change; totals recounted; eval.mjs check passes.
- [ ] #7 SKILL.md carries the placement-override sentence, so the structural cases measure the skill and not the model's agreeableness.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
<!-- COMMENTS:END -->
