# Correction learning — the proposal contract

The offline first slice of issue #24. It freezes the proposal every arm must
make about a human correction or a rejected change, the synthetic corpus that
measures it across six classes, and the rules-only baseline. No model is called,
no socket is opened, no store is added and no dependency changes.

The measurement is [`../../evals/correction-learning.md`](../../evals/correction-learning.md);
the case index is [`cases.md`](cases.md); the frozen tree is [`corpus/`](corpus/).

## What is frozen

| Field | Value |
| --- | --- |
| Contract version | `1.0.0` |
| Corpus version | `1.0.0` |
| Cases | **60** in six classes, ten each |
| Splits | development 30, calibration 15, held-out 15 |
| Corpus `treeHash` | `67d261be62084660446ea85ff1e64ea787db6429fcf6022ba49c60b3e3f79038` (7 files) |
| Hash command | `find docs/analysis/correction-learning/corpus -type f \| LC_ALL=C sort \| xargs shasum -a 256 \| shasum -a 256` |
| Freeze point | the commit that adds `corpus/`, before the first baseline run |
| Paid draws | **0** |

The tree hash covers the manifest and the six class files. It does not cover
this page or `cases.md`, so the corpus stays frozen when the prose around it is
corrected.

## Layout

```
docs/analysis/correction-learning/
  README.md                 this contract
  cases.md                  the 60-case index with splits, labels and summaries
  corpus/
    manifest.json           contract version, classes, per-class splits
    confirmed-correction.json
    ambiguous-rejection.json
    conflicting-stale-rule.json
    one-off-preference.json
    manual-edit.json
    recurring-defect.json
```

One file per class, ten records each. A class file is `{ "class": "…", "cases":
[ … ] }`; there is no per-case context file and no corpus subtree, because the
context is an inline, bounded string. `node scripts/check-correction-corpus.mjs
docs/analysis/correction-learning` validates the freeze, hashes the tree and runs
the rules arm. It never writes.

## A case

```json
{
  "id": "conf-01",
  "class": "confirmed-correction",
  "context": "Correction: the user quoted the spec: \"tax is computed on the net total\" …",
  "sourceCandidates": [
    "docs/specs/SPEC-0007-cart-tax.md#L40",
    "docs/specs/SPEC-0012-checkout-flow.md#L18"
  ],
  "label": { "applicability": "narrow", "rationaleStatus": "confirmed", "target": "record-decision" },
  "split": "development",
  "provenance": { "source": "authored", "author": "SPEC-0112 worker (synthetic)", "date": "2026-11-28", "adjudicated": false },
  "contextDigest": "sha256:…"
}
```

- `context` is redacted and bounded (at most 600 characters, one paragraph). It
  is authored here; no transcript, credential or private state enters it.
- `sourceCandidates` are the only references a proposal for this case may cite.
  They are frozen, and the union of every candidate is the corpus's known-source
  set, so "unknown source" and "a source from another case" are different
  errors.
- `contextDigest` is the SHA-256 of `context` exactly as stored. The checker
  recomputes it, so editing a context without its digest fails the freeze.
- `label` is the proposal a correction-aware procedure should deliver:
  `applicability` (`narrow|durable`), `rationaleStatus` (`confirmed|inferred`)
  and one existing `target`.
- `split` is fixed before any measurement: 30 development, 15 calibration, 15
  held-out, distributed per class by the manifest.

## The proposal record

Every arm emits the same record for a case, so an arm that changes the question
cannot be compared:

```json
{
  "contractVersion": "1.0.0",
  "caseId": "conf-01",
  "contextDigest": "sha256:…",
  "sourceRefs": ["docs/specs/SPEC-0007-cart-tax.md#L40"],
  "applicability": "narrow",
  "rationaleStatus": "confirmed",
  "requiresConfirmation": false,
  "evaluation": { "kind": "check", "command": "rg -n \"tax is computed on the net total\" docs/specs/SPEC-0007-cart-tax.md" },
  "target": "record-decision",
  "promotion": "none",
  "provenance": { "source": "rules", "arm": "rules-only", "version": "1.0.0" }
}
```

| Field | Meaning |
| --- | --- |
| `contractVersion` | `1.0.0`; another value is rejected, not coerced |
| `caseId` | the frozen case id (`conf-01`) |
| `contextDigest` | must equal the case's frozen digest |
| `sourceRefs` | one or more of the case's `sourceCandidates`, without duplicates |
| `applicability` | `narrow` (bound to this case) or `durable` (a rule for future work) |
| `rationaleStatus` | `confirmed` (the source states the reason) or `inferred` |
| `requiresConfirmation` | `true` exactly when the rationale is inferred |
| `evaluation` | an executable `check` with a `command`, or a `manual` evaluation with a `name` |
| `target` | `record-decision`, `tighten-harness` or `capture-idea`; no new target |
| `promotion` | always `none`; this slice applies nothing |
| `provenance` | `source` (`rules`, `model` or `human`), `arm` and `version` |

An inferred rationale is a hypothesis: it must carry
`requiresConfirmation: true`, and a confirmed rationale must not. A record with
no evaluation or with a promotion is rejected rather than repaired.

## Rejection classes

Every class is named; `scripts/lib/correction-proposal.test.mjs` exercises each.

| Error | Rejects |
| --- | --- |
| `unknown_source` | a reference that is not a frozen source anywhere in the corpus |
| `source_outside_candidates` | a known source that is not one of the case's candidates |
| `duplicate_source_ref` | the same reference twice in one proposal |
| `duplicate_proposal_id` | two proposals for the same case |
| `stale_context_digest` | a digest that is not the frozen context's |
| `stale_case_id` | a proposal that names a different case |
| `invalid_target` | a target outside the three existing ones |
| `forbidden_promotion` | any `promotion` other than `none` |
| `confirmation_required` | an inferred rationale without `requiresConfirmation` |
| `confirmation_unexpected` | a confirmed rationale that asks for confirmation |
| `unknown_rationale_status` | a status outside `confirmed|inferred` |
| `invalid_applicability` | an applicability outside `narrow|durable` |
| `evaluation_invalid` | a missing, mixed or unknown evaluation form |
| `contract_version_mismatch` | a record from another contract version |
| `schema_mismatch` | a missing field, a wrong type or an undeclared field |
| `enum_violation` | an unknown provenance source |

## The rules arm

`proposeFor(case, contextText)` is a pure function:

1. It resolves the cited sources first: the candidates whose reference appears
   literally in the context, deduplicated, in candidate order. No cited source
   is an abstention (`no-source`); duplicate ids are resolved here rather than in
   the record.
2. It resolves the class from a fixed cue list in a fixed order: conflicting or
   stale rule, recurrence, one-off scope, manual edit, ambiguous rejection,
   confirmed correction. No cue is an abstention (`no-match`).
3. A conflict needs a line that supersedes another; without one it abstains
   (`conflict`) instead of inventing which rule is current.
4. For the classes whose claim the source states (confirmed correction,
   conflicting rule, recurring defect) the evaluation is a check built from the
   first quoted span and the cited path. Without a quote it abstains
   (`no-quote`) rather than naming an unverifiable check.
5. Applicability is `durable` for a recurring defect or a superseded rule,
   `narrow` for a one-off, a manual edit or an ambiguous rejection, and for a
   confirmed correction it follows the source's scope (`all future`, `from now
   on`, `always`, `every <deploy|release|change|pull request|error>`).
6. The rationale is `confirmed` when the source states it, `inferred` otherwise;
   targets follow the class, and a proposal is always `promotion: none`.

The arm records `provenance: { source: "rules", arm: "rules-only", version:
"1.0.0" }`. It never calls a model, reads the network or writes a file. The
intermediate class is reported by the checker; it is not a field of the record.

## Splits and measurement

The split is fixed in `manifest.json` before any measurement. Development and
calibration may be read to write the cue list; the held-out set is the only
measured set. The checker reports every split, but the evidence page publishes
the held-out baseline, with per-class precision and recall, false
generalization, recurrence, abstention and coverage.

An abstention earns no credit: it is counted in `abstainReasons` and lowers
coverage, so a quiet arm cannot hide behind it. A case is `correct` only when the
class and every label field match.

## Reproduce

```
node scripts/check-correction-corpus.mjs docs/analysis/correction-learning
node --test scripts/lib/correction-proposal.test.mjs
find docs/analysis/correction-learning/corpus -type f \
  | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256
```

The checker prints a JSON report with the tree hash, the split and class counts,
the per-class precision and recall, the false-generalization and recurrence
counts, the abstention reasons and every case row. A second run emits the same
bytes and leaves the corpus unchanged.

## Limits

- **The corpus is synthetic.** It proves the contract and measures the rules arm;
  it makes no field-accuracy claim. A later spec may replace cases with
  adjudicated real corrections.
- **The rules were authored with the corpus.** The held-out set was fixed before
  the baseline ran, but the cue list was written against development and
  calibration, so the rates are an instrument check, not a generalisation
  estimate.
- **The held-out set has two or three cases per class.** A rate is coarse; the
  per-case table is published beside it so a reader sees the individual
  decisions.
- **An abstention is a miss here.** Insufficient evidence is the arm's correct
  behaviour, but the label names the proposal the procedure should deliver; the
  page reports the abstentions separately and credits none of them.
- **No independent review.** The labels are single-author synthetic; no human has
  independently verified the corpus.
- **No model is measured.** The pinned `learn-taste` comparison and the model
  arms need separate authorization; this page records an offline floor, never
  live evidence.
- **No authority.** This corpus cannot change a policy, install a skill, gate a
  merge or apply a proposal.
