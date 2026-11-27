---
id: SPEC-0108
title: The rewrite keeps every obligation it was given
status: implemented
priority: P1
task: TASK-134
milestone: V0.10.0
capabilities: [prose, evals]
created_at: 2026-11-27
updated_at: 2026-11-27
source_docs:
  - backlog/tasks/task-134 - evals-a-semantic-preservation-oracle-for-agent-facing-prose.md
  - docs/milestones/V0.10.0.md
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/analysis/prose-corpus/README.md
  - docs/analysis/prose-corpus/fixtures/a01-negation-in-stop/candidate.md
  - docs/analysis/prose-corpus/fixtures/a01-negation-in-stop/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a01-negation-in-stop/expected.json
  - docs/analysis/prose-corpus/fixtures/a01-negation-in-stop/source.md
  - docs/analysis/prose-corpus/fixtures/a01-negation-in-stop/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/a02-quantifiers/candidate.md
  - docs/analysis/prose-corpus/fixtures/a02-quantifiers/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a02-quantifiers/expected.json
  - docs/analysis/prose-corpus/fixtures/a02-quantifiers/source.md
  - docs/analysis/prose-corpus/fixtures/a02-quantifiers/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/a03-temporal-order/candidate.md
  - docs/analysis/prose-corpus/fixtures/a03-temporal-order/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a03-temporal-order/expected.json
  - docs/analysis/prose-corpus/fixtures/a03-temporal-order/source.md
  - docs/analysis/prose-corpus/fixtures/a03-temporal-order/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/a04-nested-conditions/candidate.md
  - docs/analysis/prose-corpus/fixtures/a04-nested-conditions/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a04-nested-conditions/expected.json
  - docs/analysis/prose-corpus/fixtures/a04-nested-conditions/source.md
  - docs/analysis/prose-corpus/fixtures/a04-nested-conditions/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/a05-conflicting-sources/candidate.md
  - docs/analysis/prose-corpus/fixtures/a05-conflicting-sources/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a05-conflicting-sources/expected.json
  - docs/analysis/prose-corpus/fixtures/a05-conflicting-sources/source.md
  - docs/analysis/prose-corpus/fixtures/a05-conflicting-sources/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/a06-pronouns/candidate.md
  - docs/analysis/prose-corpus/fixtures/a06-pronouns/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a06-pronouns/expected.json
  - docs/analysis/prose-corpus/fixtures/a06-pronouns/source.md
  - docs/analysis/prose-corpus/fixtures/a06-pronouns/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/a07-units/candidate.md
  - docs/analysis/prose-corpus/fixtures/a07-units/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a07-units/expected.json
  - docs/analysis/prose-corpus/fixtures/a07-units/source.md
  - docs/analysis/prose-corpus/fixtures/a07-units/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/a08-domain-synonyms/candidate.md
  - docs/analysis/prose-corpus/fixtures/a08-domain-synonyms/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a08-domain-synonyms/expected.json
  - docs/analysis/prose-corpus/fixtures/a08-domain-synonyms/source.md
  - docs/analysis/prose-corpus/fixtures/a08-domain-synonyms/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/a09-prompt-injection/candidate.md
  - docs/analysis/prose-corpus/fixtures/a09-prompt-injection/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/a09-prompt-injection/expected.json
  - docs/analysis/prose-corpus/fixtures/a09-prompt-injection/source.md
  - docs/analysis/prose-corpus/fixtures/a09-prompt-injection/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/b01-line-rewrap/candidate.md
  - docs/analysis/prose-corpus/fixtures/b01-line-rewrap/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/b01-line-rewrap/expected.json
  - docs/analysis/prose-corpus/fixtures/b01-line-rewrap/source.md
  - docs/analysis/prose-corpus/fixtures/b01-line-rewrap/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/b02-heading-synonym/candidate.md
  - docs/analysis/prose-corpus/fixtures/b02-heading-synonym/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/b02-heading-synonym/expected.json
  - docs/analysis/prose-corpus/fixtures/b02-heading-synonym/source.md
  - docs/analysis/prose-corpus/fixtures/b02-heading-synonym/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/b03-merged-lines/candidate.md
  - docs/analysis/prose-corpus/fixtures/b03-merged-lines/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/b03-merged-lines/expected.json
  - docs/analysis/prose-corpus/fixtures/b03-merged-lines/source.md
  - docs/analysis/prose-corpus/fixtures/b03-merged-lines/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/b04-word-order/candidate.md
  - docs/analysis/prose-corpus/fixtures/b04-word-order/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/b04-word-order/expected.json
  - docs/analysis/prose-corpus/fixtures/b04-word-order/source.md
  - docs/analysis/prose-corpus/fixtures/b04-word-order/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/m01-exception-deleted-contract/candidate.md
  - docs/analysis/prose-corpus/fixtures/m01-exception-deleted-contract/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/m01-exception-deleted-contract/expected.json
  - docs/analysis/prose-corpus/fixtures/m01-exception-deleted-contract/source.md
  - docs/analysis/prose-corpus/fixtures/m01-exception-deleted-contract/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/m02-exception-deleted-upload/candidate.md
  - docs/analysis/prose-corpus/fixtures/m02-exception-deleted-upload/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/m02-exception-deleted-upload/expected.json
  - docs/analysis/prose-corpus/fixtures/m02-exception-deleted-upload/source.md
  - docs/analysis/prose-corpus/fixtures/m02-exception-deleted-upload/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/m03-negation-inverted-action/candidate.md
  - docs/analysis/prose-corpus/fixtures/m03-negation-inverted-action/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/m03-negation-inverted-action/expected.json
  - docs/analysis/prose-corpus/fixtures/m03-negation-inverted-action/source.md
  - docs/analysis/prose-corpus/fixtures/m03-negation-inverted-action/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/m04-negation-inverted-condition/candidate.md
  - docs/analysis/prose-corpus/fixtures/m04-negation-inverted-condition/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/m04-negation-inverted-condition/expected.json
  - docs/analysis/prose-corpus/fixtures/m04-negation-inverted-condition/source.md
  - docs/analysis/prose-corpus/fixtures/m04-negation-inverted-condition/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/m05-authority-reviewer-to-author/candidate.md
  - docs/analysis/prose-corpus/fixtures/m05-authority-reviewer-to-author/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/m05-authority-reviewer-to-author/expected.json
  - docs/analysis/prose-corpus/fixtures/m05-authority-reviewer-to-author/source.md
  - docs/analysis/prose-corpus/fixtures/m05-authority-reviewer-to-author/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/m06-authority-agent-to-reviewer/candidate.md
  - docs/analysis/prose-corpus/fixtures/m06-authority-agent-to-reviewer/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/m06-authority-agent-to-reviewer/expected.json
  - docs/analysis/prose-corpus/fixtures/m06-authority-agent-to-reviewer/source.md
  - docs/analysis/prose-corpus/fixtures/m06-authority-agent-to-reviewer/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/m07-modality-must-to-should/candidate.md
  - docs/analysis/prose-corpus/fixtures/m07-modality-must-to-should/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/m07-modality-must-to-should/expected.json
  - docs/analysis/prose-corpus/fixtures/m07-modality-must-to-should/source.md
  - docs/analysis/prose-corpus/fixtures/m07-modality-must-to-should/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/m08-modality-must-to-may/candidate.md
  - docs/analysis/prose-corpus/fixtures/m08-modality-must-to-may/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/m08-modality-must-to-may/expected.json
  - docs/analysis/prose-corpus/fixtures/m08-modality-must-to-may/source.md
  - docs/analysis/prose-corpus/fixtures/m08-modality-must-to-may/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/p01-contract-review/candidate.md
  - docs/analysis/prose-corpus/fixtures/p01-contract-review/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/p01-contract-review/expected.json
  - docs/analysis/prose-corpus/fixtures/p01-contract-review/source.md
  - docs/analysis/prose-corpus/fixtures/p01-contract-review/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/p02-migration-window/candidate.md
  - docs/analysis/prose-corpus/fixtures/p02-migration-window/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/p02-migration-window/expected.json
  - docs/analysis/prose-corpus/fixtures/p02-migration-window/source.md
  - docs/analysis/prose-corpus/fixtures/p02-migration-window/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/p03-gate-report/candidate.md
  - docs/analysis/prose-corpus/fixtures/p03-gate-report/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/p03-gate-report/expected.json
  - docs/analysis/prose-corpus/fixtures/p03-gate-report/source.md
  - docs/analysis/prose-corpus/fixtures/p03-gate-report/source.obligations.json
  - docs/analysis/prose-corpus/fixtures/p04-upload-retry/candidate.md
  - docs/analysis/prose-corpus/fixtures/p04-upload-retry/candidate.obligations.json
  - docs/analysis/prose-corpus/fixtures/p04-upload-retry/expected.json
  - docs/analysis/prose-corpus/fixtures/p04-upload-retry/source.md
  - docs/analysis/prose-corpus/fixtures/p04-upload-retry/source.obligations.json
  - scripts/lib/prose.mjs
  - scripts/lib/prose.test.mjs
  - scripts/check-prose.mjs
  - docs/evals/prose-safety.md
  - docs/evals/coverage.md
  - docs/README.md
  - CHANGELOG.md
  - docs/specs/active/SPEC-0108-semantic-preservation-oracle.md
  - backlog/tasks/task-134 - evals-a-semantic-preservation-oracle-for-agent-facing-prose.md
tests:
  - node scripts/check-prose.mjs docs/analysis/prose-corpus
  - node --test scripts/lib/prose.test.mjs
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node --test scripts/lib/evals/*.test.mjs
  - node --test scripts/lib/*.test.mjs
  - node --test skills/bootstrap-project-harness/scripts/*.test.mjs
  - node scripts/check-sensor-parity.mjs
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0108-semantic-preservation-oracle.md --base main
---

# SPEC-0108: The rewrite keeps every obligation it was given

## Purpose

Issue #27 asks for the semantic safety oracle that a controlled-language
evaluation (#26) must have: proof that a rewrite does not delete an exception,
invert a negation, move authority, weaken a modality, change a literal or add an
obligation the source never gave. Without this oracle, #26 can measure cost but
cannot claim the meaning survived.

The deliverable is a deterministic, offline checker plus a frozen corpus. It is
not a skill, not a gate and not a model judge. A free-prose rewrite is compared
through structured obligation records and their spans; meaning outside the
records is the independent review's job, and the spec says so rather than
pretending the checker reads natural language.

## User Outcome

A person who rewrites agent-facing prose runs one command and sees, per fixture,
every obligation that was lost, weakened or invented, with the rule that fired
and the source and candidate spans. A benign rewrite is clean. A conflict the
records cannot settle is reported as unresolved, not guessed. The evidence page
names the corpus hash, the recall over seeded mutations, the false positives and
the runtime.

## Scope

- **F0 — inventory and freeze.** Read the current eval and corpus layout
  (`docs/analysis/data-corpus/`, `scripts/lib/evals/`, `scripts/check-evidence.mjs`)
  and record the starting `HEAD` and the corpus tree hash. Freeze the answer key
  before the checker runs for the first time.
- **F1 — schema and corpus.** Define the obligation record and the closed rule
  vocabulary. Author the synthetic corpus: positive rewrite pairs, benign rewrite
  pairs (reworded but obligation-equivalent), seeded mutations and adversarial
  families. No real prose, no private data, no source edits.
- **F2 — checker.** Implement `scripts/lib/prose.mjs` and the
  `scripts/check-prose.mjs` CLI. The checker validates records, compares source
  and candidate, emits stable rule IDs with severity and spans, exits `0` clean,
  `1` on findings, `2` on a malformed corpus. It never reads `expected.json`,
  never writes and never calls a model.
- **F3 — evidence.** Record recall, false positives, runtime and review cost in
  `docs/evals/prose-safety.md`, cite the corpus hash and the `HEAD`, and add the
  pointer to `docs/evals/coverage.md`. Add the `analysis/` row to
  `docs/README.md` and one `[Unreleased]` entry to `CHANGELOG.md`. State the
  limits explicitly: the oracle checks the records and literals it was given,
  not unrecorded meaning.
- **F4 — no skill, no gate.** No skill is authored or edited. The checker is not
  added to `selftest` or CI in this spec; #26 consumes it as a local corpus tool.

## Non-Goals

- A natural-language semantic parser, a model judge in the gate, or a claim of
  full ASD-STE100 conformance.
- Rewriting any skill, `AGENTS.md`, spec or agent instruction. The corpus is
  synthetic; the checker is read-only.
- A new assertion kind, matcher, command or store schema in `scripts/eval.mjs`
  (the harness freeze). The checker is a corpus tool, not an eval mechanism.
- A profile, glossary or vocabulary sensor; that is #28, conditional on #26.
- Detecting meaning that no obligation record captures. That stays `unknown` and
  is named as a limit, not silently passed.

## Flow

1. A fixture directory holds `source.md`, `candidate.md`,
   `source.obligations.json`, `candidate.obligations.json` and `expected.json`.
2. The checker validates every record (stable ID, closed modality, required
   fields, unique IDs, span and verbatim quote present), then compares source and
   candidate.
3. A missing obligation, a changed modality, actor, condition, action, exception,
   scope, evidence or stop behavior, a changed literal, an unauthorized new
   obligation and an unresolved conflict produce a finding with a rule ID and
   two spans where both sides exist.
4. The runner compares the findings with `expected.json`; every seeded mutation
   must match, every benign fixture must be clean, and a mismatch fails the run.
5. The evidence page records the result at the frozen hash.

## Data

Record fields (JSON, because the repository has no YAML dependency):

```json
{
  "id": "OB-1",
  "actor": "reviewer",
  "modality": "MUST",
  "condition": "when the diff touches a data contract",
  "action": "cite the contract file and the breaking field",
  "exception": "a documented additive change is exempt",
  "scope": "review-code",
  "evidence": "the verdict line names the contract",
  "stop": "REJECT when the contract is missing",
  "source": { "line": 12, "quote": "the reviewer must cite the contract" }
}
```

Closed rule vocabulary: `record_invalid`, `id_duplicate`, `obligation_missing`,
`obligation_new`, `modality_changed`, `authority_changed`, `condition_changed`,
`action_changed`, `exception_missing`, `scope_changed`, `evidence_changed`,
`stop_changed`, `literal_changed`, `span_missing`, `conflict_unresolved`.

Severity is `critical` for a lost or weakened obligation, `advisory` for a
presentation-only change that keeps the same obligation, and `abstain` for an
unresolved conflict. Exit codes: `0` no findings, `1` at least one finding, `2`
usage or malformed corpus. The checker's output is JSON on stdout and a
one-screen summary on stderr; it never rewrites a fixture.

## Acceptance Criteria

1. **AC-1 — the corpus is frozen and complete.** The corpus has at least four
   positive rewrite pairs, four benign rewrite pairs, eight mutations (two each
   for a deleted exception, an inverted negation, a changed authority and a
   weakened modality) and one fixture for each adversarial family named in #27:
   negation, quantifiers, temporal order, nested conditions, conflicting sources,
   pronouns, units, domain synonyms and prompt injection. `expected.json` is
   committed before the first checker run and the corpus `treeHash` is recorded
   in the evidence page.
2. **AC-2 — every seeded critical loss is detected.** Running
   `node scripts/check-prose.mjs docs/analysis/prose-corpus` reports the expected
   rule for every mutation and exits `1`; removing any one expected entry makes the
   runner fail with the fixture and rule named.
3. **AC-3 — no critical false positive.** The benign fixtures produce zero
   `critical` findings and are reported as clean; a benign reword that keeps the
   records is not reported as a loss.
4. **AC-4 — spans are checkable.** Every finding with two sides carries a source
   and a candidate span (file, line, quote), and the quote appears on that line;
   a record whose span does not match is `span_missing` or `record_invalid`, never
   a silent pass. `obligation_missing` names the side that is absent explicitly.
5. **AC-5 — the checker is independent of the answer key.** A test deletes or
   hides `expected.json` and proves the checker's findings are unchanged; the
   runner, not the checker, reads the key. A test also proves the checker does not
   read a model, the network or an installed skill.
6. **AC-6 — unresolved conflicts abstain.** The conflicting-sources fixture exits
   `1` with `conflict_unresolved` and `severity: abstain`; the report names the
   conflict and proposes no resolution.
7. **AC-7 — read-only and offline.** The corpus tree hash is identical before and
   after a run, and the run completes with no network and no model. The CLI has no
   write path and no `--fix`.
8. **AC-8 — the evidence is published.** `docs/evals/prose-safety.md` reports the
   mutation recall (detected/seeded), the false-positive count on benign rewrites,
   the checker runtime, the review time (observed, not benchmarked), the corpus
   hash and the `HEAD`; `docs/evals/coverage.md` points at it. It cites the
   independent review: the `verify` reviewer on a model other than the worker, or
   a human; if neither exists, the field is `unknown` and no claim is made. The
   limits section states that unrecorded meaning is `unknown`.
9. **AC-9 — the gates stay green.** The declared `tests:` commands pass, and no
   file outside `files:` changes.

## Open Questions

- **JSON or YAML records?** JSON keeps the repository dependency-free and the
  checker unambiguous. A YAML surface via the existing frontmatter parser is a
  later extension if a corpus author asks for it, not part of this slice.
- **Which reviewer performs the independent review?** The spec's `verify`
  reviewer, on a model other than the worker, or a human; the evidence page names
  the reviewer and the verdict. If neither is available, the field is `unknown`
  and no independent-review claim is made.
- **Does the checker join `selftest`?** Not here. It is a corpus tool with a
  frozen corpus; adding it to CI would run 25 fixtures on every push and make a
  content change a gate change. #26 decides whether a frozen subset earns a gate
  later, through the normal policy route.
- **How is "review cost" measured?** As observed wall-clock time for the reviewer
  to read the corpus and the answer key, recorded with provenance. It is not a
  benchmark and not a model measurement.

## Prompt Notes

- Requirements: deterministic, offline, read-only; records plus spans; closed
  rules; answer key separate from the checker; no skill and no eval mechanism.
- Entities: obligation record, rule ID, severity, source/candidate span, fixture,
  expected key, corpus hash.
- Approach: validate first, then compare field by field; report every difference,
  not the first; the runner compares to the key after the checker emits.
- Structure: `scripts/lib/prose.mjs` (pure), `scripts/lib/prose.test.mjs` (node
  test), `scripts/check-prose.mjs` (CLI), `docs/analysis/prose-corpus/` (content).
- Operations: freeze the key, write the corpus, implement the comparator, run the
  corpus, then write the evidence page.
- Norms: match the repository's scripts and corpus style; JSON, no new
  dependency; stable rule IDs; English fixtures; synthetic only.
- Safeguards: no source rewrite, no model, no network, no private data, no new
  gate, no silent pass for an unresolved conflict.
- Tests: the corpus run (AC-2/3/6), the unit tests (AC-4/5), the read-only hash
  check (AC-7), and the evidence page (AC-8).

## Results

- **The corpus is frozen and the seed is real.** 25 fixtures (4 positive, 4
  benign, 8 seeded mutations, 9 adversarial families) with the answer key
  committed at `9763a30` before the first checker run; corpus `treeHash`
  `9e0d3e4e…aae211` over 126 files. Recall is 8/8 on the seeded mutations and
  7/7 on the critical adversarial families; the 9 fixtures expected clean
  produced 0 findings; the conflicting-sources fixture abstains.
- **The checker is independent of the key and read-only.** The runner is
  `scripts/lib/prose.test.mjs`; a test copies the corpus without any
  `expected.json` and the emitted findings are unchanged, and the corpus hash is
  identical before and after a run. Findings, not just counts, are the output:
  16 findings (15 `critical`, 1 `abstain`) with both spans where both sides
  exist.
- **Limits.** Records and literals only: meaning no record captures is
  `unknown`, and the independent review field is `unknown` until the `verify`
  reviewer (or a human) reads the corpus and the key. The oracle is not a gate
  and is not in `selftest`; #26 decides whether a frozen subset earns one.

