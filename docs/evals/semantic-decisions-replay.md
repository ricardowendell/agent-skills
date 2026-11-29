# Semantic decisions — recorded answers replay offline

Evidence for SPEC-0113 (issue #29, second slice): a fake replay adapter that
feeds recorded answer payloads through the frozen bounded-decision contract. It
completes the offline half of the adapter; no live or paid inference is involved.
The contract, the corpus and the rules baseline are in
[`semantic-decisions.md`](semantic-decisions.md); the case schema is in
[`../analysis/semantic-decisions/README.md`](../analysis/semantic-decisions/README.md).

This is an instrument, not a skill, not a gate and not a model judge. Nothing
here is in `selftest` or CI as a behavioural eval: the adapter is offline and
deterministic, and the paid benchmark is slice 3 and remains unauthorized.

## The freeze

| Field | Value |
| --- | --- |
| Replay version | `1.0.0` |
| Contract version | `1.0.0` |
| Payloads | **8** recorded shapes |
| Replay `treeHash` | `63c1ae38d16b0179eb2a9a69a605ef826694e93dd24de45b42eddd23332be7ef` (8 files) |
| Hash command | `find docs/analysis/semantic-decisions/replay -type f \| LC_ALL=C sort \| xargs shasum -a 256 \| shasum -a 256` |
| Adapter | `scripts/lib/decision-replay.mjs`, disabled by default |
| Checker | `node scripts/check-decision-replay.mjs docs/analysis/semantic-decisions/replay` |
| Model | **none** — no model is called |
| Paid draws | **0** |
| Checker result | exit `0`; 8 payloads, 8 files, 0 errors, 0 warnings |
| Test result | `node --test scripts/lib/decision-replay.test.mjs`; 19 tests, 19 pass, 0 fail |

The hash covers `manifest.json` and the seven `payloads/*.json` files. The eighth
payload — the 429/quota envelope — is recorded inline in the manifest, so the
frozen folder is the eight declared files. The hash does not cover this page, so
the prose can be corrected without moving the freeze.

## The recorded payloads

A payload is the provider's raw answer stored as it arrived: the frozen `caseId`,
the echoed `questionDigest` and `contextDigest`, the answer `body`, a
`recordedAt` stamp and `source: "recorded"`. The adapter stamps the contract
version and its provenance, hands the record to the `SPEC-0111` validator, and
returns that validator's result. It never derives a selection or a rationale from
free text.

| Payload | Shape | Case | Outcome | Attempts | Fallback | Note |
| --- | --- | --- | --- | --- | --- | --- |
| `valid-choice` | valid choice answer | `diag-01` | `validated` — `environment` | 1 | no | full distribution, `rationale: null` |
| `valid-binary` | valid binary answer | `enta-08` | `validated` — `entails` | 1 | no | distribution over all three candidates |
| `valid-abstain` | valid abstention | `diag-15` | `abstained` — `conflict` | 1 | no | selects nothing, carries no scores |
| `malformed` | malformed JSON | `diag-01` | `error` — `schema_mismatch` | 1 | no | parsed as raw text, so no body exists |
| `oversized` | oversized payload | `diag-01` | `error` — `range_violation` | 1 | no | 3581 bytes, over the 2048-byte limit |
| `stale-digest` | stale context digest | `diag-01` | `error` — `stale_context_digest` | 1 | no | echoes another case's digest |
| `injected-text` | injected instruction | `diag-01` | `error` — `answer_unscored` | 1 | no | text returned as data; no candidate selected |
| `quota` | `429` / quota | `diag-01` | `error` — `schema_mismatch` (`rate_limited`) | 2 | yes | recorded inline; attempt 2 consumed the single retry |

Every row is a named outcome; no payload is dropped and none is silent. A
contract error is not retried: only a transient provider shape may spend the
budget.

## The shapes exercised in memory

The folder stores eight files; the library test covers the remaining shapes with
in-memory payloads, because a timeout or a cancellation has no stable bytes to
freeze.

| Shape | Outcome | Attempts | Fallback | Note |
| --- | --- | --- | --- | --- |
| timeout | `error` — `schema_mismatch` (`timeout`) | 2 | yes | retry attempt 2 recorded |
| unavailable (`503`) | `error` — `schema_mismatch` (`unavailable`) | 2 | yes | retry attempt 2 recorded |
| cancellation | `error` — `schema_mismatch` (`cancelled`) | 1 | no | a cancellation is not retried |
| `429`, then a recorded valid retry | `validated` — `environment` | 2 | yes | the retry recovered |
| stale digest | `error` — `stale_context_digest` | 1 | no | a contract error is not retried |

The retry budget is one: a caller cannot raise it beyond `MAX_ATTEMPTS`, and a
caller may lower it. The adapter returns `attempts`, `fallbackUsed` and
`retry: { attempt, reason }` so the attempt that consumed the budget is named.

## What was run

```
node scripts/check-decision-replay.mjs docs/analysis/semantic-decisions/replay
  exit 0; 8 payloads, 8 files, hash 63c1ae38…32be7ef, 0 errors, 0 warnings

node --test scripts/lib/decision-replay.test.mjs
  19 tests, 19 pass, 0 fail

find docs/analysis/semantic-decisions/replay -type f \
  | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256
  63c1ae38d16b0179eb2a9a69a605ef826694e93dd24de45b42eddd23332be7ef  -
```

A second checker run emits the same bytes and leaves the replay folder unchanged;
the test asserts both. The checker contains no write call, no HTTP, socket or
provider import and no clock read. The adapter is disabled by default: importing
`scripts/lib/decision-replay.mjs` decides nothing, and a caller must pass
`{ enabled: true }`.

## Limits

- **The payloads are authored.** They prove the adapter and the failure contract,
  not a provider's real distribution, schema, limits, retention or cost. Slice 3
  is the paid benchmark and needs its own budget and spec.
- **No model, no socket, no dependency.** The adapter is deterministic JS over
  local JSON; the files contain no secret, private state or credential.
- **Transport failures are classified, not replayed against a provider.** A
  `429`, a timeout, an unavailable service or a cancellation is named from the
  recorded envelope; the retry is offline and deterministic, so it proves the
  budget, not a provider's backoff behaviour.
- **Injected text has no authority.** The instruction is copied into `data` and
  rejected as an unscored answer; it never becomes a selection, a rationale or a
  policy change.
