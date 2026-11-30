---
id: TASK-141
title: 'skill: a Rust Luminary that judges Rust code from evidence'
status: Done
assignee: []
created_date: '2026-11-30T18:40:00Z'
updated_date: '2026-11-30T21:06:00Z'
labels:
  - skills
dependencies: []
references:
  - skills/python-luminary/SKILL.md
  - evals/python-luminary/cases.md
  - docs/milestones/V0.15.0.md
priority: medium
ordinal: 141000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The catalog judges Python and nothing else. A Rust consumer already ships, so the gap is concrete: ownership as a design decision, error-type policy, crate and module boundaries, unsafe invariants, concurrency contracts hidden by signatures, and dependency hygiene. The skill follows the python-luminary shape - a short SKILL.md, references loaded by layer, and one read-only scan - without importing the larger engineering knowledge system the reference material suggests. Blocked on V0.15.0 activation: a spec cannot be ready until the horizon authorizes the languages capability.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The skill routes on a Rust implementation prompt without being named, and does not load on a Python request.
- [ ] #2 The scan is read-only and idempotent; it degrades with a named reason when the toolchain is absent, and it installs nothing.
- [ ] #3 The architecture check reads `cargo metadata` and fails a forbidden dependency edge in a fixture.
- [ ] #4 The corpus has a seeded defect and a clean control per case, each cited as `file:line`, plus one reduced fixture with no private identifier.
- [ ] #5 The measurement is published with precision, recall, false positives, coverage and reviewer time, or the case is classified as a non-discriminator.
- [ ] #6 No harness surface changes: no new assertion kind, command or gate.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
<!-- COMMENTS:END -->
