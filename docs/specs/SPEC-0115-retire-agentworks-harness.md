---
id: SPEC-0115
title: The catalog retires agentworks-harness
status: implemented
priority: high
task: TASK-140
milestone: V0.12.0
capabilities: [release]
created_at: 2026-11-30
updated_at: 2026-11-30
source_docs:
  - https://github.com/ricardowendell/agent-skills/issues/30
  - docs/specs/SPEC-0099-platform-scope-agentworks-harness.md
  - docs/inbox/2026-11-19-skills-componiveis-com-evidencia.md
  - docs/evals/coverage.md
related_decisions: []
depends_on: []
blocks:
  - SPEC-0038-experience-review
files:
  - evals/agentworks-harness/cases.md
  - evals/agentworks-harness/fixtures/3/.agentworks/bundle/manifest.json
  - evals/agentworks-harness/fixtures/3/.agentworks/context.md
  - evals/agentworks-harness/fixtures/3/spec.json
  - evals/agentworks-harness/fixtures/4/.agentworks/bundle/manifest.json
  - evals/agentworks-harness/fixtures/4/.agentworks/context.md
  - evals/agentworks-harness/fixtures/4/hello-agent.yaml
  - skills/agentworks-harness/SKILL.md
  - skills/agentworks-harness/references/auth-and-tenants.md
  - skills/agentworks-harness/references/catalog-practices.md
  - skills/agentworks-harness/references/checks.md
  - skills/agentworks-harness/references/flow-recipes.md
  - skills/agentworks-harness/references/mcp-tool-map.md
  - skills/agentworks-harness/references/practices.md
  - skills/agentworks-harness/references/skill-package-contract.md
  - skills/agentworks-harness/scripts/check.mjs
  - skills/agentworks-harness/templates/build-report.json
  - skills/agentworks-harness/templates/capability-policy.json
  - skills/agentworks-harness/templates/claw-agent.yaml
  - skills/agentworks-harness/templates/configured-agent.yaml
  - skills/agentworks-harness/templates/data-product-delivery.json
  - skills/agentworks-harness/templates/flow-gate-triad.json
  - skills/agentworks-harness/templates/flow-retry-loop.json
  - skills.index.json
  - docs/evals/coverage.md
  - CHANGELOG.md
  - docs/milestones/README.md
  - docs/specs/active/SPEC-0038-experience-review.md
  - docs/specs/active/SPEC-0115-retire-agentworks-harness.md
tests:
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node scripts/eval.mjs list --root skills
  - node scripts/check-evidence.mjs
  - node scripts/check-staleness.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0115-retire-agentworks-harness.md --base main
---

# SPEC-0115: The catalog retires agentworks-harness

## Purpose

The owner asked on 2026-11-30 that the catalog hold reusable agentic
software-development capabilities rather than the operation of one external
platform. `agentworks-harness` is the only first-party skill whose subject is a
live platform, and `SPEC-0099` gave it a scope of its own precisely because it
did not fit any other. Keeping it costs the catalog a scope, four cases, a
published measurement and an installation surface, for a capability the repo no
longer wants to own.

This is a subtraction. It is not a verdict that the prior measurements were
wrong, and it authorizes no replacement.

## User Outcome

A reader of the repo sees 16 first-party skills in scopes that describe them, no
`platform` scope, and no procedure for operating AgentWorks. A consumer who
already installed the skill is told, in the changelog, what their local install
now looks like and how to clean it up, without the repo touching their files.

## Scope

- **F0 — the subtraction.** Remove `skills/agentworks-harness/` (SKILL.md, seven
  references, the check script, seven templates) and `evals/agentworks-harness/`
  (four cases, two fixture trees). Delete; do not archive in-tree.
- **F1 — the index.** Remove the `platform` scope from `skills.index.json`,
  correct the stated count from 17 to 16, and keep every other scope byte for
  byte, including the reserved `data`.
- **F2 — the evidence.** Remove the `agentworks-harness` row from
  `docs/evals/coverage.md` and recount the totals: 121 → 117 cases, 37 → 35
  triggers, 2 manual unchanged. Add one prose line naming the retirement and
  pointing at git history, carrying **no** run-directory citation, so
  `check-evidence` has nothing to resolve against a local store.
- **F3 — the upgrade note.** A `CHANGELOG.md` entry under `Unreleased` /
  `Removed`: the skill leaves the catalog, a symlink installation is left
  dangling while a copied installation keeps the old directory, and the cleanup
  command is printed for the consumer to run. Nothing is deleted automatically.
- **F4 — the catalog row.** `docs/milestones/README.md` lists `#30` among the
  `V0.12.0` issues. `docs/milestones/V0.12.0.md` is **not** edited.
- **F5 — the order.** `SPEC-0038` gains `depends_on: SPEC-0115` and one
  paragraph saying why: both edit `CHANGELOG.md` and `docs/evals/coverage.md`,
  so the retirement lands first. The edge is a file order, not a content
  dependency, and it is removed when this spec is implemented.

## Blast radius

Catalog and evidence only: one skill directory, one eval directory, the index,
one coverage table, the changelog, one catalog row, and one ordering edge with
its note in `SPEC-0038`. No skill other than the retired one changes behaviour, no script or sensor changes, no gate changes, no
milestone manifest changes, and no measured cell of another skill is
re-measured or re-labelled.

The references that must **stay**: every `agentworks/deepseek-v4-1-flash` model
identifier and every `--agentworks-…` run name in `CHANGELOG.md`,
`docs/evals/coverage.md`, `coverage-history.md` and the `*-matrix.md` files.
Those are provider identifiers on historical draws, not the skill, and removing
them would rewrite measurements.

## Non-Goals

- A replacement platform skill, a separate repository, or a migration tool.
- Rewriting git history or deleting historical run records.
- Deleting a consumer's installed copy, or adding an uninstall command to the
  bootstrap.
- Re-measuring any cell, or any paid draw: this is a withdrawal, not a claim.
- Editing `docs/pipeline.md`, a manifest, a hook, a script or a workflow.
- Retiring the `agentworks` MCP server or the managed `AGENTS.md` block; those
  are host configuration outside this repo and are named in Open Questions.

## Flow

1. Delete the two directories.
2. Edit the index: drop `platform`, fix the count in `about`.
3. Edit `coverage.md`: drop the row, recount the totals, add the retirement
   line.
4. Add the changelog entry with the cleanup instruction.
5. Add `#30` to the `V0.12.0` catalog row in `docs/milestones/README.md`.
6. Classify every remaining `agentworks` hit; stop.

## Acceptance Criteria

1. **The skill and its cases are gone.** `git ls-files skills/agentworks-harness
   evals/agentworks-harness` prints nothing, and `evals/` no longer contains an
   `agentworks-harness` directory.
2. **The index agrees with the tree.** `skills.index.json` has no `platform`
   scope, states 16 indexed skills, and its ids equal the directories under
   `skills/` that the validator counts — 16 unique ids, each exactly once.
3. **The checks agree.** `node scripts/validate-skills.mjs --root skills` prints
   `Scanned 16 SKILL.md`; `node scripts/eval.mjs check --root skills` exits 0;
   `node scripts/eval.mjs list --root skills` enumerates no `agentworks-harness`
   case.
4. **Coverage is recounted, not rewritten.** `coverage.md` has no
   `agentworks-harness` row; the total row reads 117 cases, 35 triggers, 2
   manual; the retirement line names `SPEC-0115` and cites no run directory.
   `check-evidence` reports no error for the removed row, and `check-staleness`
   reports no cell for it.
5. **Every remaining reference is classified.** `git grep -inE 'agentworks'`
   yields only historical evidence, model/provider identifiers, implemented
   specs and changelog history; no live discovery, installation, routing, test
   selection or current guide names the skill.
6. **The upgrade path is written.** The changelog entry states the
   dangling-symlink and stale-copy outcomes and prints a cleanup command; it
   deletes nothing.
7. **Nothing else moves.** No other skill, case, script, sensor, gate, policy or
   milestone manifest is edited; `V0.12.0.md` and `pipeline.md` are unchanged,
   no `skillHash` of a remaining skill is touched, and the only edit outside this
   spec's own files is the `SPEC-0038` frontmatter and its ordering note.
8. **The gates pass.** `pdlc preflight`, the policy `lint` and `selftest`, and
   `spec-check` for this spec exit 0, with command and output recorded.
   `SPEC-0038` is checked without `--base`, on its own contract; its diff never
   belongs to this branch.

## Open Questions

- **The host keeps operating AgentWorks.** The MCP server in
  `~/.config/opencode/opencode.json` and the managed `AGENTS.md` block still
  point at `.agentworks/`. That is outside this repo's tree and outside this
  spec; if the intent is to stop operating the platform rather than only to stop
  publishing a procedure for it, it needs its own decision.
- **The `data` scope stays empty and reserved.** Removing `platform` does not
  revive it, and `SPEC-0085` still justifies no local data skill.
- **A consumer with a copied install is not detectable from here.** The
  changelog note is the only signal; no check can enforce it.
- **The `SPEC-0038` edge is temporary.** The reverse direction was rejected:
  `depends_on: SPEC-0038` would park this spec behind the consumer that #8 and
  #10 are waiting on, which is the one thing this slice is meant to unblock. The
  edge added here is bookkeeping for the two shared files and is removed when
  this spec is implemented.

## Results

Implemented in `088978a`, verified at `c5060b9`, merged as `6e907b2`; the run
record is `runs/f4515d97-7ba7-403f-affd-36f731ad080a.json` with its metrics
sidecar.

- 23 files deleted across the two directories; the `platform` scope is gone and
  the index states 16 skills, matching the 16 directories the validator counts.
- `coverage.md` moved from `121 / 37 / 2` to `117 / 35 / 2`. The retired row's
  four cells left `check-staleness` (`87 → 83` cited, `61 → 57` stale) and no
  other cell changed or flipped; every `agentworks/…` draw identifier in
  `coverage.md`, `coverage-history.md` and the `*-matrix.md` files is
  byte-identical.
- `Scanned 16 SKILL.md`; `eval check` parses 117 cases with no findings;
  `eval list` names no retired case; `check-evidence` reports 6 documents, 0
  errors, 0 warnings; `pdlc preflight` reports the repo ready.

Two defects in this spec's own contract were found and corrected before the
merge, and both are reported upstream:

1. `pdlc verify` compares `files:` entries literally and does not expand the
   subtree syntax `spec-check` accepts, so the two directory entries were
   replaced by the 23 paths they covered (`pdlc#80`). The failure arrived only
   after the worker and the reviewer had finished.
2. `pdlc` derived the backlog task id from the slug (`SPEC-0115`), not from the
   declared `task:` (`TASK-140`), so the `In Progress` and `In Review`
   transitions were skipped with exit 0 (`pdlc#81`). The merge path resolved the
   declared task and set `TASK-140` to `Done`.

The `agentworks` MCP server and the managed `AGENTS.md` block are untouched, as
the Open Questions require.

## Prompt Notes

- Requirements: pure deletion plus three doc corrections and one changelog
  entry; no replacement, no re-measurement.
- Entities: skill id, scope, case, coverage row, totals, upgrade note.
- Approach: delete, edit, recount, classify, stop.
- Structure: two directories removed; `skills.index.json`,
  `docs/evals/coverage.md`, `CHANGELOG.md`, `docs/milestones/README.md` edited,
  `docs/specs/active/SPEC-0038-experience-review.md` frontmatter and ordering
  note updated, plus this spec.
- Operations: `git rm -r` the two directories; edit the index and the table;
  recount with `node scripts/eval.mjs list --root skills`; grep to classify.
- Norms: English; keep the measured history intact; the changelog entry is the
  consumer contract; `Unreleased` section is created if absent.
- Safeguards: never edit a manifest; never delete run records; never touch a
  `agentworks/…` provider identifier; no automatic cleanup of a user's files.
- Tests: the four commands above; a grep classification; a diff review that the
  deletion is bounded to the two directories.
