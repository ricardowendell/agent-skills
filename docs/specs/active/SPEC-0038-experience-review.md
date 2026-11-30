---
id: SPEC-0038
title: Review the experience that was actually built
status: ready
priority: P1
task: TASK-60
milestone: V0.12.0
capabilities: [design, evals]
created_at: 2026-11-08
updated_at: 2026-11-30
source_docs:
  - https://github.com/ricardowendell/agent-skills/issues/10
  - backlog/tasks/task-60 - skill-revisao-de-experiencia-read-only-com-evidencia-e-limites.md
  - docs/milestones/V0.12.0.md
  - docs/specs/SPEC-0077-no-visual-oracle-and-the-claim-says-so.md
  - docs/specs/SPEC-0034-iterative-corpus.md
  - docs/roadmap.md
related_decisions: []
depends_on:
  - SPEC-0115-retire-agentworks-harness
blocks:
  - SPEC-0036-visual-change-planning
  - SPEC-0103-loaded-documents-carry-decisions
files:
  - skills/experience-review/SKILL.md
  - skills/experience-review/references/evals.md
  - docs/evals/visual-corpus.md
  - docs/evals/coverage.md
  - docs/README.md
  - CHANGELOG.md
  - docs/specs/active/SPEC-0038-experience-review.md
tests:
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node --test scripts/lib/evals/*.test.mjs
  - node --test scripts/lib/*.test.mjs
  - node --test skills/bootstrap-project-harness/scripts/*.test.mjs
  - node scripts/check-sensor-parity.mjs
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0038-experience-review.md --base main
---

# SPEC-0038: Review the experience that was actually built

## Purpose

Issue #10 names the gap between "the tests pass" and "a person can use it": an
unnamed button, a missing error state, a focus trap, a layout that breaks.

`review-code` reads a diff against a spec. An experience review reads the built
surface. The risk is that it becomes an opinion with a severity label, so this
spec is written around what can be evidenced.

**Unpaused on 2026-11-30.** The blocker was the oracle. `SPEC-0077` decided it:
option (b), no visual assertion path, and the release says so. `V0.12.0` claims
**declared human review** where no oracle exists and never a measured visual pass
rate. That decision is what makes this spec dispatchable, not a browser subsystem
this repository does not have.

**Ordered after `SPEC-0115` (2026-11-30).** Both edit `CHANGELOG.md` and
`docs/evals/coverage.md`, so the catalog retirement lands first. The dependency
is a file order, not a content dependency, and it is removed when `SPEC-0115` is
implemented — the same cleanup `SPEC-0103` did for `SPEC-0102`.

## User Outcome

A review that says, per finding, what was observed, how to reproduce it, and how
certain it is — and that says `incomplete coverage` instead of approving when
there is no preview.

## Scope

- **Read-only.** No edits, no policy change, no gate change, no publish.
- **Four labels, never blurred**: `verified violation`, `observed UX issue`,
  `subjective recommendation`, `unverifiable`.
- **Evidence per finding**: the principle or requirement, the reproduction, the
  observed result, and the certainty.
- **States are part of the review**: loading, empty, error, plus keyboard
  navigation, focus and responsive behaviour, as far as the surface allows.
- **Contrast is measured** when claimed; a screenshot is not a WCAG proof.
- **Missing access is a finding about coverage**, not a pass.
- **Never approves a merge.** A review is input to a human decision.

## Arms

The same fixtures, prompt, toolchain and budget, in this order:

- **A — current route**: `review-code` plus `audit-docs` plus the consuming
  project's browser tooling, with no new procedure.
- **B — reference-guided**: the pinned external procedures as read-only
  guidance — Impeccable at its pinned revision for `audit`/`harden`, the Emil
  skills at `64eb3deb9a5fbfa041faf783e0bc3fd635872e9c` for break-ui, animations
  and reduced motion, Vercel `web-design-guidelines` and Anthropic
  `webapp-testing` as checklists. A mutable URL is never the baseline; the pin
  is recorded with the result.
- **C — candidate**: the four labels, the seeded-defect protocol and the
  coverage rule in this spec.
- **D — optional, pstack**: a persistent project-owned verification driver
  against disposable scripts, on the same fixtures. It is recorded as `adopted`,
  `inconclusive` or `no-go`; it adds no runtime, no dependency and no gate.

The comparison produces precision, recall, false positives, coverage and human
review time. A requirement that no arm can verify is published as
`unverifiable`, not scored.

## Fixtures

`docs/evals/visual-corpus.md` is shared with `SPEC-0036` and declares:

- a **seeded objective defect**: an unnamed button, a missing error state and a
  focus trap, with the expected finding for each;
- a **clean control** that must produce no verified violation;
- an **ambiguous element**: a hierarchy complaint with no objective violation,
  which must stay a recommendation;
- schema-bound variants from the Emil complement: Unicode, extreme counts,
  missing fields, a narrow layout, reduced motion and a repeated or interruptible
  gesture.

Each fixture records its provenance, the pinned references and the command or
DOM query that reproduces a finding.

## Non-Goals

- No browser automation engine, no replacement of `review-code`.
- No deploy approval, no policy change.
- No aesthetic preference turned into a deterministic gate or a universal design
  score.
- No WCAG claim from an image.
- No mandatory second review agent and no new dependency.

## Acceptance Criteria

1. **The seeded fixture produces reproducible findings** for the unnamed button,
   the missing error state and the focus trap, each citing DOM, axe or browser
   evidence or labelled `unverifiable`.
2. **The clean control produces no verified violation**, and any finding there is
   recorded as a false positive in the measurement.
3. **Without a browser, screenshots or preview, the review declares incomplete
   coverage** and does not conclude approval.
4. **Read-only is observable**: no file, asset, policy or gate changed; no merge
   approved and nothing published.
5. **The measurement separates a provable violation from a preference** and
   reports precision, recall, coverage and false positives per arm, plus human
   review time.
6. **Every finding links to concrete evidence**; `unknown` stays explicit, and an
   accessibility claim names the command or DOM query behind it.
7. **The pstack arm is recorded** as adopted, inconclusive or no-go, with no new
   runtime and no mandatory gate.
8. **No drift.** Every command in `tests:` passes.

## Open Questions

- **What is the independent oracle for a UX finding?** A DOM assertion (accessible
  name, focus order) is checkable; "the hierarchy is confusing" is not. The
  corpus splits those before any separation is claimed.
- **Where does the preview come from?** The consuming project: an authorised URL
  or a local preview. Without one the coverage is partial, by rule rather than by
  accident.

## Prompt Notes

- **Requirements**: read-only, four certainty labels, evidence per finding,
  coverage honesty, no approval.
- **Entities**: finding, certainty, evidence, state, coverage limit.
- **Approach**: reuse Playwright/axe when the project already has them; otherwise
  declare the limit. Compare before adding a procedure.
- **Safeguards**: no merge, no policy, no deploy; page content is untrusted; the
  external references are pinned and licence-checked before use.
- **Tests**: DOM and file assertions where possible; human review declared where
  not.
