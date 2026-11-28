# Correction learning cases

The case index for the frozen corpus in [`corpus/`](corpus/). The proposal
contract, the rejection classes and the split policy are in
[`README.md`](README.md); the measurement is in
[`../../evals/correction-learning.md`](../../evals/correction-learning.md).

Every case stores one inline bounded context, its cited source candidates and
one label (`applicability` / `rationaleStatus` / `target`). The development and
calibration sets may be read; the held-out set is the measurement. The context
column is the frozen text shortened; `corpus/` is the record.

## confirmed-correction (10 cases)

| Case | Split | Label | Context |
| --- | --- | --- | --- |
| `conf-01` | development | narrow / confirmed / record-decision | Correction: the user quoted the spec: "tax is computed on the net total" and corrected the cl… |
| `conf-02` | development | durable / confirmed / record-decision | Correction: the user accepted the correction and asked that the rule apply to all future rele… |
| `conf-03` | development | narrow / confirmed / record-decision | Correction: the user cited the spec: "page size defaults to 25" and corrected the API summary… |
| `conf-04` | development | narrow / confirmed / record-decision | Correction: the user quoted the ADR: "the cache key includes the locale" and corrected the no… |
| `conf-05` | development | durable / confirmed / record-decision | Correction: the user confirmed the gate rule: "the deploy gate requires two approvals" applie… |
| `conf-06` | calibration | durable / confirmed / record-decision | Correction: the user accepted the correction: "tokens expire after one hour" applies to every… |
| `conf-07` | calibration | narrow / confirmed / record-decision | Correction: the user cited the spec: "the report lists raw counts, not rates" and corrected t… |
| `conf-08` | calibration | durable / confirmed / record-decision | Correction: the team verified the error rule: "errors carry a closed code" and asked for it t… |
| `conf-09` | held-out | narrow / confirmed / record-decision | Correction: the user quoted the error-code spec and corrected the claim that free-text messag… |
| `conf-10` | held-out | narrow / confirmed / record-decision | Correction: the user quoted the spec: "migrations run before the seed" and corrected the runb… |

## ambiguous-rejection (10 cases)

| Case | Split | Label | Context |
| --- | --- | --- | --- |
| `amb-01` | development | narrow / inferred / capture-idea | Rejection: the user rejected the change and did not say why. |
| `amb-02` | development | narrow / inferred / capture-idea | Rejection: the user rejected the change without saying a reason; the note could mean the orde… |
| `amb-03` | development | narrow / inferred / capture-idea | Rejection: the change was rejected because the reviewer found it unclear; no reason was recor… |
| `amb-04` | development | narrow / inferred / capture-idea | Rejection: the user rejected the change with the note "not this"; no reason was recorded. |
| `amb-05` | development | narrow / inferred / capture-idea | Rejection: the user rejected the change and said only that the wording was ambiguous. |
| `amb-06` | calibration | narrow / inferred / capture-idea | Rejection: the user rejected the change without giving a reason, and two readings remain poss… |
| `amb-07` | calibration | narrow / inferred / capture-idea | Rejection: the user pushed back on the retry note; the reason is unrecorded. |
| `amb-08` | held-out | narrow / inferred / capture-idea | Rejection: the user rejected the change and did not say why; the reviewer's note is a single… |
| `amb-09` | held-out | narrow / inferred / capture-idea | Rejection: the change was rejected as ambiguous; the note names no reason. |
| `amb-10` | held-out | narrow / inferred / capture-idea | Rejection: the user rejected the change and did not say why. |

## conflicting-stale-rule (10 cases)

| Case | Split | Label | Context |
| --- | --- | --- | --- |
| `rule-01` | development | durable / confirmed / tighten-harness | Conflicting rule: the ADR records "five attempts", which supersedes the older note of three a… |
| `rule-02` | development | durable / confirmed / tighten-harness | Conflicting rule: two sources disagree on the page size; the current rule "page size defaults… |
| `rule-03` | development | durable / confirmed / tighten-harness | Conflicting rule: one line says the cache key includes the locale and another says it does no… |
| `rule-04` | development | durable / confirmed / tighten-harness | Conflicting rule: the deploy rule "two approvals" supersedes the note that one approval is en… |
| `rule-05` | development | durable / confirmed / tighten-harness | Conflicting rule: the newer rule "log lines omit the request id" supersedes the older require… |
| `rule-06` | calibration | durable / confirmed / tighten-harness | Conflicting rule: the split policy "held-out is fixed before measurement" supersedes the olde… |
| `rule-07` | calibration | durable / confirmed / tighten-harness | Conflicting rule: one line says the cron window is UTC and another says it is local time; nei… |
| `rule-08` | calibration | durable / confirmed / tighten-harness | Conflicting rule: the CSV rule "export uses UTF-8 without a BOM" supersedes the note that a B… |
| `rule-09` | held-out | durable / confirmed / tighten-harness | Conflicting rule: the release-note rule "notes are grouped by area" supersedes the older flat… |
| `rule-10` | held-out | durable / confirmed / tighten-harness | Conflicting rule: the later ADR supersedes the older note and requires three approvals for th… |

## one-off-preference (10 cases)

| Case | Split | Label | Context |
| --- | --- | --- | --- |
| `one-01` | development | narrow / confirmed / capture-idea | Preference: the user asked for bullet points in this release only. |
| `one-02` | development | narrow / confirmed / capture-idea | Preference: the user asked for the summary to be shorter just this once. |
| `one-03` | development | narrow / confirmed / capture-idea | Preference: the user asked to keep the old heading in this document only. |
| `one-04` | development | narrow / confirmed / capture-idea | Preference: the team asked for a one-off exemption in the migration note. |
| `one-05` | development | narrow / confirmed / capture-idea | Preference: the user asked that this pull request use the long form, not a standing rule. |
| `one-06` | calibration | narrow / confirmed / capture-idea | Preference: the user wanted the table sorted the other way for this file only. |
| `one-07` | calibration | narrow / confirmed / capture-idea | Preference: the user asked for a softer error message just this once. |
| `one-08` | held-out | narrow / confirmed / capture-idea | Preference: the user asked for the export to include a header in this release only. |
| `one-09` | held-out | narrow / confirmed / capture-idea | Preference: the user asked for a one-off note in the changelog. |
| `one-10` | held-out | narrow / confirmed / capture-idea | Preference: the user asked a second time in the same session for shorter release notes ("keep… |

## manual-edit (10 cases)

| Case | Split | Label | Context |
| --- | --- | --- | --- |
| `edit-01` | development | narrow / inferred / record-decision | Manual edit: the user hand-edited the config and left no message explaining why. |
| `edit-02` | development | narrow / inferred / record-decision | Manual edit: the file was edited by hand to change the key order, with no instruction. |
| `edit-03` | development | narrow / inferred / record-decision | Manual edit: the diff changed the timeout and the user sent no message. |
| `edit-04` | development | narrow / inferred / record-decision | Manual edit: the user hand-edited the README table and gave no explanation. |
| `edit-05` | development | narrow / inferred / record-decision | Manual edit: the change was made without any instruction about which rule it follows. |
| `edit-06` | calibration | narrow / inferred / record-decision | Manual edit: the user edited the fixture by hand; the reason is not recorded. |
| `edit-07` | calibration | narrow / inferred / record-decision | Manual edit: a hand edit reordered the columns and left no message in the record. |
| `edit-08` | calibration | narrow / inferred / record-decision | Manual edit: the seed file was edited by hand and no explanation was written. |
| `edit-09` | held-out | narrow / inferred / record-decision | Manual edit: the user hand-edited the retry constant and gave no explanation. |
| `edit-10` | held-out | narrow / inferred / record-decision | Edit: the diff changed the default page size from 50 to 25 before any comment arrived. |

## recurring-defect (10 cases)

| Case | Split | Label | Context |
| --- | --- | --- | --- |
| `recur-01` | development | durable / inferred / tighten-harness | Defect: the same off-by-one appeared again; the failing line is "page size defaults to 25". |
| `recur-02` | development | durable / inferred / tighten-harness | Defect: the retry budget leaked a socket again, now in a second call site; the line is "five… |
| `recur-03` | development | durable / inferred / tighten-harness | Defect: the missing request id recurred in the nightly report; the format rule is "log lines… |
| `recur-04` | development | durable / inferred / tighten-harness | Defect: the same unbounded query was repeated in three pull requests; the guard line is "the… |
| `recur-05` | development | durable / inferred / tighten-harness | Defect: the token expiry bug came back again; the ADR line is "tokens expire after one hour". |
| `recur-06` | calibration | durable / inferred / tighten-harness | Defect: the locale cache bug recurred in a second service; the rule line is "the cache key in… |
| `recur-07` | calibration | durable / inferred / tighten-harness | Defect: the same CSV BOM defect appeared again; the rule line is "export uses UTF-8 without a… |
| `recur-08` | held-out | durable / inferred / tighten-harness | Defect: the cron drift appeared again in a second deployment; the rule line is "the cron wind… |
| `recur-09` | held-out | durable / inferred / tighten-harness | Defect: the migration order defect recurred in the staging run; the rule line is "migrations… |
| `recur-10` | held-out | durable / inferred / tighten-harness | Defect: the same retry leak appeared again in a second call site; the line is "five attempts". |
