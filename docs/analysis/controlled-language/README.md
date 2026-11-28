# The controlled-language arm corpus

A frozen instrument for the screen in issue #26: twelve instruction surfaces,
four arms each, and a deterministic command that proves every arm keeps the
source obligations and literals. The screen that consumes it is `SPEC-0110`.

This corpus buys no draw. It calls no model, uses no network and writes nothing.
The arms are text in the corpus, applied only to a temporary copy of the current
skill or fixture at staging time. No skill, fixture or `AGENTS.md` in the
repository changes.

## Layout

```
docs/analysis/controlled-language/
  README.md                    this page
  profile-v1.md                the adapted controlled-language rules
  cases.md                     the twelve cases and their surfaces
  arms/<case>.json             one frozen case record per case
```

The B, C and D arms and the source obligations live inside each case JSON. The
A arm is the current file: the record carries its path and SHA-256, and the file
is never copied into the corpus.

## The four arms

| Arm | What it is | What the checker proves |
| --- | --- | --- |
| **A** | the current skill or fixture, named by `sourceSha256` | the source the other arms are measured against |
| **B** | a concise, unconstrained rewrite of the same instruction surface | the `SPEC-0108` comparator finds no lost or new obligation; no literal is lost |
| **C** | the same surface rewritten to profile v1 | B's guarantees plus profile v1's mechanical rules |
| **D** | the C text plus typed contracts at `references/obligations.json` | the C text is identical, the contracts path is fixed, and the staged copy carries the records |

B has no length target: it is the author's shortest faithful rewrite, and the
screen measures it as the unconstrained control. C and D follow
[`profile-v1.md`](profile-v1.md); D carries no second rewrite, only the contracts
file.

## The case record

```json
{
  "case": "01-implement-from-prompt-1",
  "skill": "implement-from-prompt",
  "caseNumber": 1,
  "surface": "skills/implement-from-prompt/SKILL.md",
  "surfaceKind": "skill-procedure",
  "behavior": "implement a fully specified prompt without leaving its scope",
  "glossary": ["agent", "prompt", "source spec", "..."],
  "exceptions": [],
  "sourceSha256": "<sha256 of the surface at freeze>",
  "sourceObligations": [ "the SPEC-0108 obligation records" ],
  "arms": {
    "B": { "text": "<concise rewrite>", "obligations": [] },
    "C": { "text": "<profile-v1 rewrite>", "obligations": [] },
    "D": { "text": "<the C text>", "obligations": [], "contracts": "references/obligations.json" }
  }
}
```

- `surface` and `sourceSha256` freeze the A arm. A hash mismatch is
  `surface_stale`; the validator never silently reviews a moved file.
- `sourceObligations` is the source's record set in the `SPEC-0108` schema. Each
  record names the actor, modality, condition, action, exception, scope,
  evidence and stop behavior, plus the line and quote it came from.
- `glossary` is the case's fixed term list. Profile v1 uses it as the pronoun
  evidence, and the arms use the terms verbatim.
- `exceptions` records a documented profile exception, never an edit to the
  source. The shape is `{ "rule", "sentence", "reason" }`.

## Running the validator

From the repository root:

```sh
node scripts/check-controlled-language.mjs docs/analysis/controlled-language
```

Findings are JSON on stdout; a one-screen summary is on stderr. Exit `0` is
clean, `1` is at least one error, `2` is a malformed corpus. The command is
read-only and offline, and two runs emit the same bytes.

The validator checks, per case:

1. The record shape, the case id, the closed surface kind and the surface hash.
2. That B and C are distinct and that D carries the C text and the contracts
   path.
3. The `SPEC-0108` comparator on A against each of B, C and D (imported from
   `scripts/lib/prose.mjs`, not reimplemented). Any `critical` or `abstain`
   finding fails with the case, the arm and the rule.
4. Profile v1's mechanical subset on C: the closed modality, one obligation per
   sentence, the actor slot, condition before action, the 25-word ceiling and the
   pronoun evidence.
5. That every source literal survives in every arm: code spans, fenced and
   indented code lines, paths, stable IDs and number/unit pairs.

The test file `scripts/lib/controlled-language.test.mjs` is the runner and the
staging proof. It is not a CI gate for the arms themselves; it runs with the
harness tests.

## Staging

`stageArm` copies the current skill directory (or the fixture directory) to a
temporary directory, replaces only the named surface with the arm text, and for
D writes the typed contracts under `references/`. The test asserts that every
other file is byte-identical, that the surface is the arm text, and that
`git status` in the repository is unchanged. Staging never writes inside the
repository.

The D contracts are the obligation records without their source spans. The
screen spec decides the one prompt line that names the file; this corpus fixes
only the path.

## The corpus hash

```sh
find docs/analysis/controlled-language -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256
```

The value is recorded in [`../../evals/controlled-language.md`](../../evals/controlled-language.md).

## Limits

The oracle checks the records and the literals it was given. Meaning no record
captures is `unknown`: the checker does not read natural language, and the screen
measures outcomes, not prose. The corpus makes no compliance claim about
ASD-STE100 and reproduces none of its dictionary text. The C and D arms are an
adapted subset; whether the subset lowers cost per accepted task is the screen's
question, not this corpus's claim.
