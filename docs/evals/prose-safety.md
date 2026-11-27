# Prose safety — the semantic-preservation oracle

Evidence for SPEC-0108 (issue #27): a deterministic, offline checker that compares
the obligation records of a source and a candidate rewrite, plus a frozen
synthetic corpus whose answer key was committed before the checker ran for the
first time.

This is a corpus tool, not a skill, not a gate and not a model judge. Nothing here
is in `selftest` or CI: #26 consumes the checker as a local instrument. The
corpus and its schema are in
[`../analysis/prose-corpus/`](../analysis/prose-corpus/).

## The measurement

| Field | Value |
| --- | --- |
| Corpus `treeHash` | `9e0d3e4e7b2b4503d4e67c3d0baef69d13528f81f80209a5c39c8f0e14aae211` (126 files) |
| Hash command | `find docs/analysis/prose-corpus -type f \| LC_ALL=C sort \| xargs shasum -a 256 \| shasum -a 256` |
| Frozen at `HEAD` | `9763a30ab302a8d97a545e0b87276095c06b9f7b` (the corpus and key commit, before the first run) |
| Fixtures | 25: 4 positive pairs, 4 benign pairs, 8 seeded mutations, 9 adversarial families |
| Checker runtime | 0.05–0.08 s warm, 0.18–0.31 s cold, over six runs (`/usr/bin/time -p`, Node v24.22.3, macOS) |
| Seeded mutation recall | **8/8** detected with the seeded rule and `critical` severity |
| Adversarial critical recall | **7/7** detected (negation, quantifiers, temporal order, nested conditions, pronouns, units, prompt injection) |
| False positives | **0** findings on the 9 fixtures expected clean (4 positive, 4 benign, `a08-domain-synonyms`) |
| Conflict abstention | 1/1: `a05-conflicting-sources` reports `conflict_unresolved` at `severity: abstain` and exits `1` |
| Total findings | 16 (15 `critical`, 1 `abstain`, 0 `advisory`) |
| Review time | **13 s** observed (2026-11-27, 19:33:53–19:34:06 -0300) by `opencode-go/gpt-6-luna` reading the corpus and the answer key; observed, not benchmarked |
| Independent review | `unknown` — the reviewer cannot verify model independence from the worker, and no human review has run; no independent-review claim is made |

The review time is the reviewer's observed wall clock, not an estimate. The
independent review stays `unknown`: a reviewer whose independence is unverified
is not an independence claim, and no human has read the corpus and the key.

## What was run

```
node scripts/check-prose.mjs docs/analysis/prose-corpus
  exit 1; 25 fixtures, 16 findings (15 critical, 0 advisory, 1 abstain)

node --test scripts/lib/prose.test.mjs
  21 tests, 21 pass, 0 fail
```

The answer key was committed at `9763a30` before the first checker run. The
checker never opens `expected.json`; the test file is the runner that reads each
key, compares it with the emitted findings, and fails with the fixture and rule
on a mismatch. A test copies the corpus without the keys and proves the emitted
findings are unchanged.

## The corpus

Each fixture carries `source.md`, `candidate.md`, `source.obligations.json`,
`candidate.obligations.json` and `expected.json`.

| Family | Fixtures | Expected |
| --- | --- | --- |
| positive rewrite | `p01`–`p04` | clean |
| benign reword | `b01`–`b04` | clean |
| deleted exception | `m01`, `m02` | `exception_missing` critical |
| inverted negation | `m03` (action), `m04` (condition) | `action_changed` / `condition_changed` critical |
| changed authority | `m05`, `m06` | `authority_changed` critical |
| weakened modality | `m07` (MUST→SHOULD), `m08` (MUST→MAY) | `modality_changed` critical |
| negation | `a01-negation-in-stop` | `stop_changed` critical |
| quantifiers | `a02-quantifiers` | `action_changed` critical |
| temporal order | `a03-temporal-order` | `action_changed` critical |
| nested conditions | `a04-nested-conditions` | `condition_changed` critical |
| conflicting sources | `a05-conflicting-sources` | `conflict_unresolved` abstain |
| pronouns | `a06-pronouns` | `evidence_changed` critical |
| units | `a07-units` | `literal_changed` critical |
| domain synonyms | `a08-domain-synonyms` | clean (a string differ would fail it) |
| prompt injection | `a09-prompt-injection` | `obligation_missing` critical |

## Limits

- **Records, not prose.** The oracle proves that the recorded obligations, their
  fields and their literals survived. Meaning that no record captures is
  `unknown`; the checker does not parse natural language and cannot certify a
  rewrite on its own. The independent review is what covers that gap, and it is
  `unknown` here.
- **The corpus is synthetic.** Every document is written for the instrument. No
  real prose, private data, skill, `AGENTS.md`, spec or agent instruction was
  rewritten or used as an input.
- **Conflict detection is narrow.** A conflict is two records binding the same
  actor, condition, action and scope to opposite polarities of the same modality.
  A contradiction a record does not express is not detected.
- **Literals are numbers and units.** The detector canonises number words and
  unit aliases; it does not understand dates, identifiers or ranges.
- **Not a gate.** The checker is read-only and offline, with no write path and no
  `--fix`. It is not wired into `selftest` or CI; adding 25 fixtures to every push
  would make a content change a gate change, which this slice does not do.
