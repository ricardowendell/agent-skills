---
id: SPEC-0105
title: Log compression by line selection
status: implemented
priority: medium
task:
created_at: 2026-11-21
updated_at: 2026-11-21
source_docs: []
related_decisions: []
depends_on: []
blocks:
  - docs/specs/active/SPEC-0107-model-stability-deviant-inputs.md
files:
  - docs/specs/active/SPEC-0105-log-compression.md
  - scripts/lib/compress.mjs
  - scripts/lib/compress.test.mjs
  - scripts/compress.mjs
  - scripts/compress-eval.mjs
tests:
  - node --test scripts/lib/compress.test.mjs
  - node scripts/compress-eval.mjs --json
---

# SPEC-0105: Log Compression By Line Selection

## Purpose

A failing build prints hundreds or thousands of lines; an agent reads them as
context, and most of it is passing-test noise. Let a local 4B model choose the
handful of lines that name the failure while the harness prints those lines
verbatim, so the model can be wrong about relevance but cannot invent a stack
frame, a value or a path.

## User Outcome

One command turns a failing log into ~15 lines that include the failing test and
its cause, with original line numbers, in about a second on the machine already
running LM Studio. Nothing leaves the machine.

## Scope

- Deterministic digest: head, tail, and every failure marker with context;
  bounded, with context dropped before marker lines.
- The model receives the digest and returns line numbers only.
- The harness validates the numbers against the digest, retries once, then
  fails loudly — no silent fallback to the heuristic.
- `--heuristic` runs the marker baseline deliberately, for comparison.
- One eval harness comparing model and baseline on real and synthetic logs.

## Non-Goals

- No summarising, rewriting or explaining the failure beyond one `why` sentence.
- No log collection, no CI integration, no file mutation.
- No multi-model routing; one configured chat model.
- No attempt to replace the test runner's own failure output.

## Design

- **Digest.** Head 20, tail 20, and `MARKER` lines with ±4 context. Marker lines
  survive the budget; context does not. Original numbering is carried through.
- **Contract.** `{"lines": [int], "why": string}` with `json_schema`, temperature
  0, 300 output tokens. Every number must appear in the digest; duplicates
  collapse; the limit is enforced. A rejection is retried once with the reason,
  then exit 2.
- **Rendering.** `> N| <original line>` — the printed text comes from the input.
- **Summary semantics.** `fail 0` / `0 failed` is passing. Without that line in
  the prompt the 4B model read a clean log as a failure, which the eval caught.
- **Exit codes.** 0 a selection (possibly empty); 1 usage/unreadable;
  2 contract failure or endpoint down.

## Acceptance Criteria

- [x] The digest stays within budget and always keeps marker lines.
- [x] The contract rejects non-integers, lines outside the digest, and
      selections over the limit; an empty selection is legal.
- [x] Printed lines are the original text at the original number.
- [x] A clean log yields no selection and exit 0.
- [x] The model selects the cause on all four failing fixtures.
- [x] A stopped endpoint exits 2 and names the URL tried.

## Measurements

`node scripts/compress-eval.mjs`, one run per fixture, `--limit 15`:

| Fixture | Lines | Digest | Model hit | Sel | Relevance | Grep hit | Sel | ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| node --test (real) | 84 | 56 | yes | 4 | 1.00 | yes | 4 | 2796 |
| python unittest (real) | 18 | 18 | yes | 5 | 0.80 | yes | 5 | 1261 |
| decoys (30 error lines, 1 failure) | 288 | 81 | yes | 2 | 1.00 | **no** | 15 | 2063 |
| buried (cause at top, 300 noise) | 318 | 40 | yes | 2 | 1.00 | yes | 1 | 1270 |
| clean (200 passing) | 203 | 40 | — | 0 | 1.00 | — | 0 | 833 |

Model 4/4 causes at 0.95 relevance; grep 3/4 at 0.69. The model does not beat
grep on the real Python traceback (0.80 vs 1.00) — it adds value when decoys
exhaust a fixed selection budget, not on every log.

## Results

- **Contract.** Digest, validation and rendering are model-free and covered by
  11 unit tests; `compress` exits 2 on a rejected answer and on a stopped
  endpoint.
- **Prompt iteration.** The first eval run failed the clean fixture: the model
  selected `ℹ fail 0` and called it a failure. Adding the summary rule fixed it
  without regressing the other four.
- **Limits.** Five fixtures; the decoy fixture is synthetic and built to defeat
  the baseline by construction. The claim supported here is "keeps the cause and
  never invents text", not "replaces reading the log".

## Open Questions

- A smaller chat model would cut the 1–3 s latency; whether it holds the
  contract is unmeasured.
- The digest rule is tuned for test runners with explicit markers. A log whose
  failure never prints `FAIL`, `Error` or `Traceback` can hide the cause from
  the model entirely; that case is not yet exercised.
- No backlog task, so the spec sits outside the PDLC queue despite being
  implemented.
