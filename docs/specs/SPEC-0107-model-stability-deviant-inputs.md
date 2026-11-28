---
id: SPEC-0107
title: Model stability and deviant inputs for the local tools
status: implemented
priority: medium
task:
created_at: 2026-11-21
updated_at: 2026-11-21
source_docs: []
related_decisions: []
depends_on:
  - docs/specs/active/SPEC-0105-log-compression.md
blocks: []
files:
  - docs/specs/active/SPEC-0107-model-stability-deviant-inputs.md
  - scripts/lib/compress.mjs
  - scripts/lib/compress.test.mjs
  - scripts/lib/compress-fixtures.mjs
  - scripts/compress-eval.mjs
  - scripts/stability-eval.mjs
  - scripts/deviant-eval.mjs
tests:
  - node --test scripts/lib/compress.test.mjs
  - node scripts/stability-eval.mjs --runs 5
  - node scripts/deviant-eval.mjs
---

# SPEC-0107: Model Stability And Deviant Inputs

## Purpose

Two claims about the local tools were asserted and never measured: that the
same input produces the same answer, and that the digest still contains the
cause in a log the fixtures do not resemble. Test both, and fix what the tests
expose rather than documenting the holes.

## Scope

- **Stability.** Five runs per input, in two conditions: identical prompts
  (what the CLI does) and a per-call nonce in the system message, which defeats
  prompt-prefix caching so the model samples again.
- **Deviant inputs.** A truncated assertion, a Jest-style timeout with no
  `FAIL`/`Error` marker, one 200 KB line, and an empty file.
- Fixes for the two failures the deviant suite found.
- A shared fixture module so the comparison and stability evals score the same
  logs.

## Non-Goals

- No seed control (LM Studio exposes no seed for this model).
- No statistical claim beyond five runs per cell.
- No change to what the tools select, only to what they can see.

## Design

- Stability is scored as **modal agreement** over output signatures: the
  selected line set for compression, `register|mixed|destinations` for
  classification. A tool that only agrees when cached is lucky, not
  deterministic, hence the nonce condition.
- The digest gains the markers a timeout actually prints (`●`, `✕`,
  `Exceeded timeout`, `Test timed out`).
- A line is capped at 800 characters in the digest, the prompt and the report,
  with the cut shown as `(+N chars)`. The original line is still the source; the
  cap is visible, not silent.
- `chatSelect` and `classify` accept a `nonce`, used only by the stability eval.

## Acceptance Criteria

- [x] Compression agrees with itself in both conditions across three logs.
- [x] Classification agrees on `register` and `mixed` in both conditions.
- [x] Any disagreement is located and explained, not averaged away.
- [x] The timeout cause reaches the digest and is selected.
- [x] A 200 KB line no longer produces a 200 KB prompt.
- [x] Compression's measured behaviour on the original fixtures is unchanged.
- [x] Model-free tests cover both fixes.

## Measurements

### Stability (5 runs per input per condition, 4m40s total)

| Target | Inputs | Identical | Nonce | Contract failures |
| --- | --- | --- | --- | --- |
| compress | node-test, decoys, buried | 100% | 100% | 0 |
| classify | 5 notes | 100% | 92% | 0 |

All compression selections were identical. Classification's `register` and
`mixed` agreed in 100% of runs; the single divergence was the **destination set**
on the mixed `topbar` note (60% modal agreement on the full signature). Nothing
that is scored or routed moved.

### Deviant inputs, before the fixes

| Case | Lines | Digest | Prompt chars | Cause in digest | Selected |
| --- | --- | --- | --- | --- | --- |
| truncated assertion | 42 | 40 | 2,232 | yes | yes |
| Jest timeout | 165 | 40 | 2,254 | **no** | **no** |
| one 200 KB line | 81 | 49 | **202,642** | yes | **no** |
| empty file | 1 | 1 | 605 | — | no selection, correct |

### After the fixes

| Case | Digest | Prompt chars | Cause in digest | Selected |
| --- | --- | --- | --- | --- |
| Jest timeout | 51 | 2,699 | yes | yes |
| one 200 KB line | 49 | 3,383 | yes | yes |

`compress-eval` on the original five fixtures is unchanged: 4/4 causes, 0.95
relevance, clean log selects nothing.

## Results

- **Determinism is real for what the tools decide.** Greedy decoding held across
  cache-busted runs; prompt caching was not doing the work. The one soft field is
  the destination set, which the classification eval does not score and no
  workflow routes on.
- **The digest had a blind spot for timeouts.** A Jest failure prints a bullet,
  "Exceeded timeout" and no `FAIL`; the old marker list saw none of it, so the
  model was given a log with the cause removed. Marker list extended, cause now
  reaches the digest and is selected.
- **A single pathological line could dominate the request.** 200 KB of JSON on
  one line became a 202 KB prompt and a missed answer. Capped at 800 characters
  with a visible cut marker: prompt 3.4 KB, cause selected.
- Tests: 67 model-free tests pass; `compress.test.mjs` gained the timeout and
  huge-line regressions.

## Open Questions

- Five runs per cell is enough to catch a flapping answer, not to estimate a
  rate. A longer run is only worth it if a future regression is suspected.
- The nonce defeats prefix caching on this server; another server may cache
  differently, so the condition is described rather than assumed.
- A different model may not be greedy at temperature 0; the stability eval is
  the instrument to check that before trusting any other measurement.
