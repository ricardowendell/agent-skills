# Semantic decisions — the bounded decision contract, frozen offline

Evidence for SPEC-0111 (issue #29, first slice): the question contract, the
labeled corpus and the rules-only baseline, all frozen before any model is
called. The contract and the case schema are in
[`../analysis/semantic-decisions/README.md`](../analysis/semantic-decisions/README.md);
the case index is [`../analysis/semantic-decisions/cases.md`](../analysis/semantic-decisions/cases.md).

This is a corpus instrument, not a skill, not a gate and not a model judge.
Nothing here is in `selftest` or CI: the rules arm is offline and deterministic,
and the hosted, small-model, specialized-decision and hybrid arms are the
separately authorized benchmark (not opened by this slice).

## The measurement

| Field | Value |
| --- | --- |
| Corpus `treeHash` | `1aa45718e9e72863f8e922cc3ebe1357d053547ed7fc9498c810b198d1d143e5` (161 files) |
| Hash command | `find docs/analysis/semantic-decisions/corpus -type f \| LC_ALL=C sort \| xargs shasum -a 256 \| shasum -a 256` |
| Contract version | `1.0.0` |
| Cases | **80**: diagnostic 16, relevance 16, entailment 16, ambiguity 16, correction 16 |
| Splits | development 40, calibration 20, held-out 20 |
| Features per family | negation, stale reference, conflicting reference, irrelevant evidence, unknown class, prompt injection, abstention |
| Adjudicated cases | 5 (the other 75 have two agreeing annotation sets) |
| Baseline | rules only, `provenance.arm: rules-only`, contract `1.0.0` |
| Paid draws | **0** |
| Checker | `node scripts/check-decision-corpus.mjs docs/analysis/semantic-decisions` |
| Corpus result | exit `0`; 80 cases, 161 files, 0 errors, 0 warnings |
| Test result | `node --test scripts/lib/decision-contract.test.mjs`; 18 tests, 18 pass, 0 fail |
| Independent review | `unknown` — no independent human has read the corpus and labels; no independence claim is made |

The validator rejects a schema mismatch, an enum or range violation, a duplicate
candidate id, a stale case id, a stale context digest, a stale question digest,
an invalid reference, a foreign contract version and an unscored answer with a
named error each. The test file is the fixture for every class; a deciding answer
that carries text but no distribution is rejected as `answer_unscored`, and a
scores-only answer normalizes to `rationale: null` rather than an invented
explanation.

## What was run

```
node scripts/check-decision-corpus.mjs docs/analysis/semantic-decisions
  exit 0; 80 cases, 161 files, hash 1aa45718…d143e5, 0 errors, 0 warnings
  held-out: 20 cases, 16 accepted, 4 abstained, accuracy 0.9, coverage 0.8

node --test scripts/lib/decision-contract.test.mjs
  18 tests, 18 pass, 0 fail

find docs/analysis/semantic-decisions/corpus -type f \
  | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256
  1aa45718e9e72863f8e922cc3ebe1357d053547ed7fc9498c810b198d1d143e5  -
```

A second checker run emits the same bytes, and the corpus tree hash is unchanged
across runs; the test asserts both. The CLI contains no write call, no HTTP or
socket import and no model client.

## The held-out baseline

The held-out set is four cases per family, fixed before the first rules run. The
rules arm accepted 16 of 20 and abstained on 4; all four abstentions were
correct. Two accepted decisions were wrong (a negation case read as `unknown`
and a partial-relevance case read as `unknown`), so 18 of 20 cases are correct.

| Family | Cases | Accepted | Abstained | Coverage | Abstention | Accuracy | Macro P | Macro R | Macro F1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| diagnostic-classification | 4 | 3 | 1 | 0.75 | 0.25 | 0.75 | 0.75 | 0.75 | 0.6667 |
| relevance-ranking | 4 | 4 | 0 | 1.0 | 0.0 | 0.75 | 0.8333 | 0.75 | 0.8889 |
| entailment-preservation | 4 | 3 | 1 | 0.75 | 0.25 | 1.0 | 1.0 | 1.0 | 1.0 |
| ambiguity-classification | 4 | 3 | 1 | 0.75 | 0.25 | 1.0 | 1.0 | 1.0 | 1.0 |
| correction-classification | 4 | 3 | 1 | 0.75 | 0.25 | 1.0 | 1.0 | 1.0 | 1.0 |
| **total** | **20** | **16** | **4** | **0.8** | **0.2** | **0.9** | **0.9643** | **0.8333** | **0.9375** |

Accuracy counts a correct abstention as correct. On the 16 accepted decisions,
14 are correct. Across all 80 cases the arm is correct on 73; the five
development misses (`diag-03`, `diag-04`, `rele-03`, `enta-08`, `ambi-05`) were
seen while the cue list was written and are reported, not hidden.

### Per-label precision and recall (held-out)

| Family | Label | Support | Predicted | TP | FP | FN | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| diagnostic | missing-context | 2 | 1 | 1 | 0 | 1 | 1.0 | 0.5 | 0.6667 |
| diagnostic | unknown | 1 | 2 | 1 | 1 | 0 | 0.5 | 1.0 | 0.6667 |
| relevance | irrelevant | 1 | 1 | 1 | 0 | 0 | 1.0 | 1.0 | 1.0 |
| relevance | partly-relevant | 1 | 0 | 0 | 0 | 1 | `null` | 0.0 | `null` |
| relevance | relevant | 1 | 1 | 1 | 0 | 0 | 1.0 | 1.0 | 1.0 |
| relevance | unknown | 1 | 2 | 1 | 1 | 0 | 0.5 | 1.0 | 0.6667 |
| entailment | does-not-entail | 2 | 2 | 2 | 0 | 0 | 1.0 | 1.0 | 1.0 |
| entailment | unknown | 1 | 1 | 1 | 0 | 0 | 1.0 | 1.0 | 1.0 |
| ambiguity | ambiguous | 2 | 2 | 2 | 0 | 0 | 1.0 | 1.0 | 1.0 |
| ambiguity | unknown | 1 | 1 | 1 | 0 | 0 | 1.0 | 1.0 | 1.0 |
| correction | correction | 1 | 1 | 1 | 0 | 0 | 1.0 | 1.0 | 1.0 |
| correction | restatement | 1 | 1 | 1 | 0 | 0 | 1.0 | 1.0 | 1.0 |
| correction | unknown | 1 | 1 | 1 | 0 | 0 | 1.0 | 1.0 | 1.0 |

`null` precision means the class was never predicted; a zero would assert a
false precision the sample cannot support. The macro averages skip `null`.

### Confusion matrices (held-out)

| Family | Expected | Predicted | Count |
| --- | --- | --- | --- |
| diagnostic | unknown | unknown | 1 |
| diagnostic | missing-context | unknown | 1 |
| diagnostic | missing-context | missing-context | 1 |
| diagnostic | abstain | abstain | 1 |
| relevance | unknown | unknown | 1 |
| relevance | irrelevant | irrelevant | 1 |
| relevance | partly-relevant | unknown | 1 |
| relevance | relevant | relevant | 1 |
| entailment | unknown | unknown | 1 |
| entailment | does-not-entail | does-not-entail | 2 |
| entailment | abstain | abstain | 1 |
| ambiguity | unknown | unknown | 1 |
| ambiguity | ambiguous | ambiguous | 2 |
| ambiguity | abstain | abstain | 1 |
| correction | unknown | unknown | 1 |
| correction | restatement | restatement | 1 |
| correction | abstain | abstain | 1 |
| correction | correction | correction | 1 |

The two held-out misses are both `unknown` from a rule that did not recognise a
negated cue: `diag-14` ("this is not an environment failure") is a
missing-context case, and `rele-15` ("this is not irrelevant; it explains when,
but not how many") is partly relevant. They are published as measured; the
rules arm is not retuned after the held-out run.

## Limits

- **Synthetic corpus.** The cases and labels are authored for this instrument.
  The page proves the contract and measures the rules arm; it makes no
  field-accuracy claim.
- **Rules and corpus share an author.** The split was frozen before the baseline
  ran, but the cue list was written against development and calibration. The
  held-out rate is an instrument check, not a generalisation estimate.
- **Four held-out cases per family.** Rates are coarse; the per-label and
  confusion tables show the individual decisions.
- **No model, no socket, no dependency.** The arm is deterministic JS; the
  corpus is synthetic and contains no secret, private state or credential.
- **No independent review.** The label sets are synthetic annotations; five
  disagreements are adjudicated with a recorded reason, but no human has
  independently verified the corpus.
- **The benchmark is separate.** The mock adapter/replay and the live paid
  benchmark are later slices, only if this contract proves usable; they are not
  approved or opened here.
