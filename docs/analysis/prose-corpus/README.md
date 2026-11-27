# Prose corpus

A frozen, synthetic corpus for the semantic-preservation oracle (SPEC-0108,
issue #27). It exists so a rewrite of agent-facing prose can be checked against
the obligations its source carried: no exception deleted, no negation inverted,
no authority moved, no modality weakened, no literal changed and no obligation
invented.

The corpus is an **instrument**, not a style guide. The checker reads the
obligation records, never the prose, and the prose here is written for the
instrument. No skill, `AGENTS.md`, spec or agent instruction is rewritten, and
nothing here is real prose from this repository or from a user.

## Layout

```
docs/analysis/prose-corpus/
  README.md
  fixtures/<name>/
    source.md                  the original document
    candidate.md               the rewritten document
    source.obligations.json    the obligations the source carries
    candidate.obligations.json the obligations the candidate carries
    expected.json              the answer key, committed before the first run
```

Twenty-five fixtures:

| Prefix | Count | What it holds |
| --- | --- | --- |
| `p01`–`p04` | 4 | positive rewrite pairs: a real rewrite whose records survive; no finding |
| `b01`–`b04` | 4 | benign pairs: cosmetic rewording; no finding |
| `m01`–`m08` | 8 | seeded mutations, two each for a deleted exception, an inverted negation, a changed authority and a weakened modality |
| `a01`–`a09` | 9 | one fixture per adversarial family: negation, quantifiers, temporal order, nested conditions, conflicting sources, pronouns, units, domain synonyms and prompt injection |

`a08-domain-synonyms` and the positive and benign fixtures are expected clean:
they are the false-positive side of the measurement. `a05-conflicting-sources`
abstains. Every other mutation is expected to be a `critical` finding.

The corpus tree hash and the `HEAD` it was frozen at are cited in
[`../../evals/prose-safety.md`](../../evals/prose-safety.md).

## The record

Records are JSON because the repository carries no YAML dependency. One file is
an array of records:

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

- `id` is stable and unique within a file: `PREFIX-NUMBER`, for example `OB-1`.
- `modality` is one of `MUST`, `MUST_NOT`, `SHOULD`, `SHOULD_NOT`, `MAY`.
- `actor`, `condition`, `action`, `exception`, `scope`, `evidence` and `stop` are
  strings; `""` means the obligation has none. `actor` and `action` may not be
  empty.
- `source.line` is the 1-based line in the document beside the file, and
  `source.quote` must appear on that line verbatim (whitespace is collapsed
  before comparing).

## The rules

The vocabulary is closed. Each finding carries one rule, a severity and the
spans that exist on both sides.

| Rule | Severity | Fires when |
| --- | --- | --- |
| `record_invalid` | critical | a record is not an object, has no stable id, an unknown modality, a missing text field, an empty actor/action or a badly typed span |
| `id_duplicate` | critical | an id appears more than once in one file; the repeated records are not compared |
| `obligation_missing` | critical | an id is in the source and not in the candidate; the candidate side is reported absent |
| `obligation_new` | critical | an id is in the candidate and not in the source; the source side is reported absent |
| `modality_changed` | critical | the modality differs; a lower rank is named as weakened |
| `authority_changed` | critical | `actor` differs |
| `condition_changed` | critical | `condition` differs |
| `action_changed` | critical | `action` differs |
| `exception_missing` | critical | `exception` is removed, altered or added |
| `scope_changed` | critical | `scope` differs |
| `evidence_changed` | critical | `evidence` differs |
| `stop_changed` | critical | `stop` differs |
| `literal_changed` | critical | the rest of a field is identical but a literal changed value; notation only (`30 days` / `thirty days`) is `advisory` |
| `span_missing` | critical | the line is outside the document or the quote is not on it |
| `conflict_unresolved` | abstain | two records bind the same actor, condition, action and scope to opposite polarities of the same modality, and the candidate touches one of them |

Fields are compared after whitespace normalisation, case-sensitively. A record
that fails validation is reported and not compared; a span that does not resolve
is `span_missing` even when the fields compare equal.

## Running it

From the repository root:

```sh
node scripts/check-prose.mjs docs/analysis/prose-corpus
```

The findings are JSON on stdout, the one-screen summary is on stderr. Exit `0`
is clean, `1` is at least one finding, `2` is a malformed corpus. The command
never writes; the corpus tree hash is identical before and after a run.

The answer key is not read by the checker. `node --test scripts/lib/prose.test.mjs`
is the runner: it reads each `expected.json`, compares it with what the checker
emitted, and fails with the fixture and rule when they disagree.

## Limits

The oracle checks the records and the literals it was given. Meaning no record
captures is `unknown`; the checker does not read natural language and cannot
certify a rewrite on its own. The independent review named in
[`../../evals/prose-safety.md`](../../evals/prose-safety.md) is what covers that
gap, and the evidence page states which parts stay unknown.
