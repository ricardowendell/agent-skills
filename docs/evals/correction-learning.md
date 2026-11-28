# Correction learning — the proposal contract, frozen offline

Evidence for SPEC-0112 (issue #24, first slice): the proposal contract, the
synthetic 60-case corpus across six classes, and the rules-only baseline, all
frozen before any model is called. The contract and the case schema are in
[`../analysis/correction-learning/README.md`](../analysis/correction-learning/README.md);
the case index is [`../analysis/correction-learning/cases.md`](../analysis/correction-learning/cases.md).

This is a corpus instrument, not a skill, not a gate and not a model judge. The
corpus and the rules arm are offline and deterministic; the contract test runs
inside `selftest` (`scripts/lib/*.test.mjs`), so a corpus or validator change
turns that gate red. The model arms and the pinned `learn-taste` comparison are
separately authorized work that this slice does not open.

## The measurement

| Field | Value |
| --- | --- |
| Corpus `treeHash` | `67d261be62084660446ea85ff1e64ea787db6429fcf6022ba49c60b3e3f79038` (7 files) |
| Hash command | `find docs/analysis/correction-learning/corpus -type f \| LC_ALL=C sort \| xargs shasum -a 256 \| shasum -a 256` |
| Contract version | `1.0.0` |
| Cases | **60**: six classes of ten (confirmed correction, ambiguous rejection, conflicting or stale rule, one-off preference, manual edit, recurring defect) |
| Splits | development 30, calibration 15, held-out 15 |
| Baseline | rules only, `provenance.arm: rules-only`, contract `1.0.0` |
| Paid draws | **0** |
| Model calls | **0**; no socket, no provider client and no dependency |
| Checker | `node scripts/check-correction-corpus.mjs docs/analysis/correction-learning` |
| Corpus result | exit `0`; 60 cases, 7 files, 0 errors, 0 warnings |
| Test result | `node --test scripts/lib/correction-proposal.test.mjs`; 19 tests, 19 pass, 0 fail |
| Independent review | `unknown` — no independent human has read the corpus and labels; no independence claim is made |

Every proposal record is versioned and carries `sourceRefs` from the case's
candidates only, a narrow or durable `applicability`, a `rationaleStatus`, an
`evaluation` (an executable check or a named manual evaluation), one existing
`target` and `promotion: "none"`. An inferred rationale must carry
`requiresConfirmation: true`. The validator names every rejection class —
`unknown_source`, `source_outside_candidates`, `duplicate_source_ref`,
`duplicate_proposal_id`, `stale_context_digest`, `stale_case_id`,
`invalid_target`, `forbidden_promotion`, `confirmation_required`,
`confirmation_unexpected`, `unknown_rationale_status`, `invalid_applicability`,
`evaluation_invalid`, `contract_version_mismatch`, `schema_mismatch` and
`enum_violation` — and the test file is the fixture for every one.

## What was run

```
node scripts/check-correction-corpus.mjs docs/analysis/correction-learning
  exit 0; 60 cases, 7 files, hash 67d261be…3f79038, 0 errors, 0 warnings
  held-out: 15 cases, 12 accepted, 3 abstained, accuracy 0.7333, coverage 0.8

node --test scripts/lib/correction-proposal.test.mjs
  19 tests, 19 pass, 0 fail

find docs/analysis/correction-learning/corpus -type f \
  | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256
  67d261be62084660446ea85ff1e64ea787db6429fcf6022ba49c60b3e3f79038  -
```

A second checker run emits the same bytes, and the corpus tree hash is unchanged
across runs; the test asserts both. The CLI contains no write call, no HTTP or
socket import and no model client.

## The held-out baseline

The held-out set is fixed before the first rules run: two or three cases per
class, fifteen in total. The rules arm accepted 12 and abstained on 3. Eleven
records match the frozen label in class and in every field; one accepted record
names the wrong class and promotes a one-off to a durable rule.

| Class | Cases | Accepted | Abstained | Predicted | TP | FP | FN | Precision | Recall |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| confirmed-correction | 2 | 1 | 1 | 1 | 1 | 0 | 1 | 1.0 | 0.5 |
| ambiguous-rejection | 3 | 3 | 0 | 3 | 3 | 0 | 0 | 1.0 | 1.0 |
| conflicting-stale-rule | 2 | 1 | 1 | 1 | 1 | 0 | 1 | 1.0 | 0.5 |
| one-off-preference | 3 | 3 | 0 | 2 | 2 | 0 | 1 | 1.0 | 0.6667 |
| manual-edit | 2 | 1 | 1 | 1 | 1 | 0 | 1 | 1.0 | 0.5 |
| recurring-defect | 3 | 3 | 0 | 4 | 3 | 1 | 0 | 0.75 | 1.0 |
| **total** | **15** | **12** | **3** | **12** | **11** | **1** | **4** | **0.9167** | **0.7333** |

Micro precision is 11/12 = 0.9167 and micro recall 11/15 = 0.7333; macro
precision is 0.9583 and macro recall 0.6944. Accuracy over all 15 cases is
0.7333 (11 correct), and the field-only accuracy over the 12 accepted proposals
is 0.9167. Across all 60 cases the arm is correct on 52 (0.8667) and accepts 54
(coverage 0.9).

## False generalization, recurrence, abstention and coverage

| Signal | Held-out | Meaning |
| --- | --- | --- |
| False generalization | **1** (`one-10`) | A narrow label predicted durable; the same case is the one-off promoted to a durable rule |
| Applicability accuracy | 11/12 accepted (0.9167) | `narrow` vs `durable` on accepted proposals |
| Rationale-status accuracy | 11/12 accepted (0.9167) | `confirmed` vs `inferred` |
| Target accuracy | 11/12 accepted (0.9167) | `record-decision`, `tighten-harness` or `capture-idea` |
| Recurrence recall | 3/3 (1.0) | The recurrence signal fires on every recurring-defect case |
| Recurrence false positives | **1** (`one-10`) | The signal also fires on a one-off repeated in one session |
| Abstention | 3/15 (0.2) | `no-source` 1, `no-quote` 1, `no-match` 1 |
| Coverage | 12/15 (0.8) | Cases that received a proposal |

`one-10` is the failure the instrument exists to show. The user asked a second
time in the same session for shorter release notes; the arm reads the repetition
as recurrence, resolves the class as `recurring-defect`, and proposes a durable
rule aimed at `tighten-harness`. The frozen label is a one-off preference scoped
to that release. Recurrence outranks scope in the cue order, and one case
records the cost.

The three abstentions are the arm declining an unverifiable claim, not a
guessed one: `conf-09` cites the source only in prose (`no-source`), `rule-10`
states a superseding rule with no quotable line (`no-quote`), and `edit-10`
describes a diff with no cue at all (`no-match`). An abstention earns no credit
here; each is counted as a miss and listed below.

## The held-out cases

| Case | Class | Label (applicability / rationale / target) | Arm | Verdict |
| --- | --- | --- | --- | --- |
| `conf-09` | confirmed-correction | narrow / confirmed / record-decision | abstain: no-source | miss |
| `conf-10` | confirmed-correction | narrow / confirmed / record-decision | confirmed-correction / narrow / confirmed / record-decision | correct |
| `amb-08` | ambiguous-rejection | narrow / inferred / capture-idea | ambiguous-rejection / narrow / inferred / capture-idea | correct |
| `amb-09` | ambiguous-rejection | narrow / inferred / capture-idea | ambiguous-rejection / narrow / inferred / capture-idea | correct |
| `amb-10` | ambiguous-rejection | narrow / inferred / capture-idea | ambiguous-rejection / narrow / inferred / capture-idea | correct |
| `rule-09` | conflicting-stale-rule | durable / confirmed / tighten-harness | conflicting-stale-rule / durable / confirmed / tighten-harness | correct |
| `rule-10` | conflicting-stale-rule | durable / confirmed / tighten-harness | abstain: no-quote | miss |
| `one-08` | one-off-preference | narrow / confirmed / capture-idea | one-off-preference / narrow / confirmed / capture-idea | correct |
| `one-09` | one-off-preference | narrow / confirmed / capture-idea | one-off-preference / narrow / confirmed / capture-idea | correct |
| `one-10` | one-off-preference | narrow / confirmed / capture-idea | recurring-defect / durable / inferred / tighten-harness | **false generalization** |
| `edit-09` | manual-edit | narrow / inferred / record-decision | manual-edit / narrow / inferred / record-decision | correct |
| `edit-10` | manual-edit | narrow / inferred / record-decision | abstain: no-match | miss |
| `recur-08` | recurring-defect | durable / inferred / tighten-harness | recurring-defect / durable / inferred / tighten-harness | correct |
| `recur-09` | recurring-defect | durable / inferred / tighten-harness | recurring-defect / durable / inferred / tighten-harness | correct |
| `recur-10` | recurring-defect | durable / inferred / tighten-harness | recurring-defect / durable / inferred / tighten-harness | correct |

The development and calibration splits are reported by the checker but are not
the measurement: development is 29/30 accepted and 29 correct (`rule-03` abstains
on an unresolved conflict), calibration 13/15 accepted and 12 correct
(`conf-08` reads a standing rule as narrow; `amb-07` and `rule-07` abstain).
Those misses were seen while the cue list was written and are reported, not
hidden.

## Decision: compose

The rules-only arm reproduces 52 of 60 records and 11 of 15 held-out records
with perfect class precision on five of six classes, so a deterministic
procedure is a real floor. It is not a reason to build one:

- **The failure mode is the interesting one.** The only false generalization is
  `one-10`, a one-off promoted to a durable rule by an ordering rule a person
  would question. Deterministic cues cannot read intent; the repair is a reader,
  not another cue.
- **Inferred rationales are hypotheses.** Fifteen development, seven calibration
  and eight held-out cases carry an `inferred` rationale, and the contract forces
  `requiresConfirmation: true`. A procedure that stops to ask is exactly what
  `capture-idea` and `record-decision` already do.
- **The existing composition already covers the confirmed cases.** A confirmed
  correction maps to `record-decision`, a superseded rule or a recurring defect
  to `tighten-harness`, and an ambiguous rejection to `capture-idea`, which is
  what the labels themselves name. A new store or skill would duplicate that
  routing and add a second memory.
- **The deciding evidence is not in this slice.** Whether a model arm beats this
  floor is unmeasured. Without that, creating a procedure would be an
  extrapolation from a rules baseline.

So: **compose.** Keep the `record-decision` + `tighten-harness` + `capture-idea`
composition, add no skill, no store and no promotion path, and do not open the
model arms or the pinned `learn-taste` comparison without their own approved
spec. The rules-only numbers above are the floor any later arm must beat, and
the false generalization is the field it must fix.

## Limits

- **Synthetic corpus.** The cases and labels are authored for this instrument.
  The page proves the contract and measures the rules arm; it makes no
  field-accuracy claim.
- **Rules and corpus share an author.** The split was frozen before the baseline
  ran, but the cue list was written against development and calibration. The
  held-out rate is an instrument check, not a generalisation estimate.
- **Two or three held-out cases per class.** Rates are coarse; the per-case table
  shows every decision behind them.
- **An abstention is a miss.** The arm's correct behaviour on thin evidence earns
  no credit, and coverage is published beside accuracy so the two cannot be read
  apart.
- **No model, no socket, no dependency.** The arm is deterministic JS; the corpus
  is synthetic and contains no secret, private state or credential. No
  transcript was imported and nothing was egressed.
- **No independent review.** The labels are single-author synthetic; the schema
  records the `adjudicated` flag per case, and every case here is `false`.
- **No authority.** This corpus cannot change a policy, install a skill, gate a
  merge or apply a proposal; the decision above is an evidence-backed routing
  opinion, not an edit.
