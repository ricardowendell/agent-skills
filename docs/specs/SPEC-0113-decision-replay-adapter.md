---
id: SPEC-0113
title: Recorded decision answers replay through the contract offline
status: implemented
priority: P1
task: TASK-139
milestone: V0.11.0
capabilities: [evals]
created_at: 2026-11-28
updated_at: 2026-11-28
source_docs:
  - backlog/tasks/task-139 - evals-replay-recorded-decision-answers-through-the-contract-offline.md
  - docs/specs/SPEC-0111-bounded-decision-contract.md
  - docs/milestones/V0.11.0.md
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/analysis/semantic-decisions/README.md
  - docs/analysis/semantic-decisions/replay/manifest.json
  - docs/analysis/semantic-decisions/replay/payloads/valid-choice.json
  - docs/analysis/semantic-decisions/replay/payloads/valid-binary.json
  - docs/analysis/semantic-decisions/replay/payloads/valid-abstain.json
  - docs/analysis/semantic-decisions/replay/payloads/malformed.json
  - docs/analysis/semantic-decisions/replay/payloads/oversized.json
  - docs/analysis/semantic-decisions/replay/payloads/stale-digest.json
  - docs/analysis/semantic-decisions/replay/payloads/injected-text.json
  - scripts/lib/decision-replay.mjs
  - scripts/lib/decision-replay.test.mjs
  - scripts/check-decision-replay.mjs
  - docs/evals/semantic-decisions-replay.md
  - docs/evals/coverage.md
  - CHANGELOG.md
  - docs/specs/active/SPEC-0113-decision-replay-adapter.md
  - backlog/tasks/task-139 - evals-replay-recorded-decision-answers-through-the-contract-offline.md
tests:
  - node scripts/check-decision-replay.mjs docs/analysis/semantic-decisions/replay
  - node --test scripts/lib/decision-replay.test.mjs
  - node scripts/validate-skills.mjs --root skills
  - node scripts/eval.mjs check --root skills
  - node --test scripts/lib/evals/*.test.mjs
  - node --test scripts/lib/*.test.mjs
  - node --test skills/bootstrap-project-harness/scripts/*.test.mjs
  - node scripts/check-sensor-parity.mjs
  - node scripts/check-evidence.mjs
  - node scripts/spec-check.mjs --spec docs/specs/active/SPEC-0113-decision-replay-adapter.md --base main
---

# SPEC-0113: Recorded decision answers replay through the contract offline

## Purpose

`SPEC-0111` froze the bounded-decision question and answer contract and measured
the rules-only arm. Before any model is called, the adapter that will carry a
provider's answers has to be exercises offline against the same contract. This
spec builds a **fake replay adapter**: it feeds recorded answer payloads through
the frozen validator and names what happens to every malformed, stale, oversized,
injected, timed-out, unavailable or rate-limited payload.

It is #29's second slice. Slice 1 (the contract and corpus) landed; slice 3 (the
paid benchmark) stays unauthorized.

## User Outcome

A reader can see, per recorded payload, the exact outcome the adapter produces —
a validated answer, a named abstention or a named contract error — and that the
adapter sends nothing, calls no provider and falls back at most once.

## Scope

- **F0 — the fake adapter.** A replay adapter behind the existing tooling, off by
  default: `replay(payload, question)` reads a recorded payload, never the
  network, and returns the frozen contract's validation result. No provider
  client, no credentials, no clock-dependent behaviour.
- **F1 — the payload corpus.** A frozen manifest and eight recorded payloads
  covering: a valid choice answer, a valid binary answer, a valid abstention,
  malformed JSON, an oversized payload, a stale context digest, injected text and
  a `429`/quota shape. Extra failure shapes (timeout, unavailable, cancellation)
  are exercised by the library test with in-memory payloads, not by files.
- **F2 — the failure contract.** Every input yields one of three named outcomes —
  `validated`, `abstained (reason)`, or `error (code)` — using the `SPEC-0111`
  codes. No hidden fallback; at most one budgeted retry, recorded with the
  attempt that consumed it. An injected instruction is data, never a decision.
- **F3 — the record.** `docs/evals/semantic-decisions-replay.md` carries the
  payload hash, the per-payload outcome table and the limits; one `[Unreleased]`
  entry and one `docs/evals/coverage.md` row mark the replay as offline and
  unmeasured by any model.

## Blast radius

One feature area, no shared harness path: two new script files, their test, a
replay folder under `docs/analysis/semantic-decisions/`, one page, and an update
to that analysis README. No skill, no existing corpus or contract change
(`scripts/lib/decision-contract.mjs` is imported, not edited), no store schema,
no assertion kind, no CI workflow, no `docs/pipeline.md`.

## Non-Goals

- Live or paid inference, a real provider client, credentials or egress; the
  paid benchmark is slice 3 and needs its own budget and spec.
- A second contract: the frozen `SPEC-0111` validator decides validity.
- A new dependency, runtime, service or registry; a skill or global install.
- Behavioural evals as a CI gate.

## Flow

1. Read the frozen contract and its rejection codes; do not change them.
2. Author the manifest and the eight payloads, then hash the replay folder.
3. Implement the adapter behind the existing tooling, disabled by default.
4. Validate every payload and write the outcome table; stop before any model.

## Data

A recorded payload is the provider's raw answer, stored as it would arrive:

```json
{
  "id": "valid-choice",
  "caseId": "01-diagnostic-classification",
  "questionDigest": "sha256:…",
  "contextDigest": "sha256:…",
  "body": { "selected": ["broken-build"], "scores": { "broken-build": 1.0 } },
  "recordedAt": "2026-11-28T00:00:00.000Z",
  "source": "recorded"
}
```

The outcome is the contract's own result:

```json
{
  "payload": "valid-choice",
  "outcome": "validated",
  "answer": { "selected": ["broken-build"], "rationale": null },
  "attempts": 1,
  "fallbackUsed": false
}
```

## Acceptance Criteria

1. **The replay corpus is frozen.** Eight payloads with a manifest; a tree hash
   is recorded; the checker is idempotent and writes nothing; a second run emits
   the same bytes.
2. **Every shape has a named outcome.** The table names, per payload:
   `validated`, `abstained (reason)` or `error (code)` — including malformed
   JSON, oversized, stale digest, injected text, `429`/quota, timeout,
   unavailable and cancellation; no outcome is silent and no payload is dropped.
3. **The adapter is offline and honest.** It imports no network or provider
   module, sends nothing, is disabled by default, and falls back at most once
   with the attempt recorded; injected instructions are returned as data, never
   as a selection.
4. **Nothing else moved.** The frozen contract, existing corpora, skills,
   `docs/pipeline.md`, milestones and harness files are untouched; no dependency
   is added.
5. **The record is published.** The evidence page, the coverage row and the
   `[Unreleased]` entry agree with the payload hash and the outcome table.

## Results

Implemented in `aac9bdf` and merged as `b45e06c`. The replay folder freezes
**eight payload entries** (seven files plus the 429/quota body inline in the
manifest) with tree hash
`63c1ae38d1…32be7ef`; the checker is read-only, idempotent and byte-identical
across runs. Every shape has a named outcome — `validated`, `abstained
(conflict)` or a contract error (`schema_mismatch`, `range_violation`,
`stale_context_digest`, `answer_unscored`) — with timeout, unavailable and
cancellation covered by the library test. The adapter is disabled by default,
imports only the frozen contract, records at most one fallback, and returns
injected text as data. Nineteen tests; no model, no socket, no credential, no
dependency. Evidence: `docs/evals/semantic-decisions-replay.md`.

## Open Questions

- **Slice 3 is out of scope.** A real provider's schema, limits, retention and
  cost are verified at execution time by the paid benchmark spec.
- **Replayed payloads are authored.** They prove the adapter and the failure
  contract, not a provider's real distribution.

## Prompt Notes

- Requirements: offline replay adapter, eight frozen payloads, named outcomes,
  no fallback beyond one budgeted retry.
- Entities: payload (id, case id, digests, body, source), outcome (validated,
  abstained, error), attempt count, fallback flag.
- Approach: pure functions in `scripts/lib/decision-replay.mjs` importing the
  frozen `decision-contract` validator; a thin checker CLI; JSON payloads.
- Structure: one replay folder, one lib with its test, one checker.
- Operations: freeze, validate, table, hash.
- Norms: existing runner conventions; English; unknown stays unknown.
- Safeguards: input text is untrusted data; no network, no credentials, no
  hidden fallback, no authority from a payload.
- Tests: the per-shape outcome table, the no-network proof, the retry budget,
  the frozen hash.
