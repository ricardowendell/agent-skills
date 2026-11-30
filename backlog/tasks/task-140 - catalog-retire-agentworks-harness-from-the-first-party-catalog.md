---
id: TASK-140
title: 'catalog: retire agentworks-harness from the first-party catalog'
status: Done
assignee: []
created_date: '2026-11-30T17:20:00Z'
updated_date: '2026-11-30T16:57:00Z'
labels:
  - skills
dependencies: []
references:
  - skills.index.json
  - docs/evals/coverage.md
  - docs/specs/SPEC-0099-platform-scope-agentworks-harness.md
  - docs/milestones/README.md
priority: high
ordinal: 140000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The owner asked on 2026-11-30 to stop publishing a procedure for operating an external platform. agentworks-harness is the only first-party skill whose subject is a live platform and the only member of the platform scope introduced by SPEC-0099. Remove the skill and its four cases, drop the scope, recount the index to 16 and the coverage totals to 117 cases / 35 triggers, and write the consumer upgrade note. This is a subtraction: no replacement, no re-measurement, no history rewrite. SPEC-0099 stays an implemented record and TASK-123 is not reopened.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 `git ls-files skills/agentworks-harness evals/agentworks-harness` prints nothing, and neither directory remains staged or on disk.
- [ ] #2 `skills.index.json` has no `platform` scope, states 16 indexed skills, and its ids are 16 unique ids matching the directories the validator counts.
- [ ] #3 `validate-skills` reports `Scanned 16 SKILL.md`; `eval.mjs check` exits 0; `eval.mjs list` enumerates no agentworks-harness case.
- [ ] #4 `coverage.md` drops the row, the total reads 117 cases / 35 triggers / 2 manual, and the retirement line cites no run directory.
- [ ] #5 Every remaining `agentworks` reference is historical evidence, a model/provider identifier, an implemented spec or a changelog entry; no live discovery, install, routing or test selection names the skill.
- [ ] #6 The changelog entry states the dangling-symlink and stale-copy outcomes and prints a cleanup command without deleting anything.
- [ ] #7 No other skill, case, script, sensor, gate, policy or milestone manifest changes; `V0.12.0.md` and `pipeline.md` are untouched.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
<!-- COMMENTS:END -->
