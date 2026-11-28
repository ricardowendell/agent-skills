# Controlled-language profile v1

An adapted subset of ASD-STE100 principles for agent-facing procedure prose. It
is frozen before the screen (SPEC-0109, issue #26) and it is what the C and D
arms follow.

This is **not** formal STE conformance, it is not a style gate and it copies no
dictionary text. ASD-STE100 is the inspiration: short sentences, one instruction
per sentence, an explicit actor, a closed verb set and literal technical terms.
The screen measures whether this subset lowers the cost per accepted task. The
corpus does not claim that STE is better, and the evidence page says so.

## Rules

| # | Rule | How it is checked |
| --- | --- | --- |
| 1 | One obligation per sentence; split a compound step. | Mechanical: more than one closed modality in a sentence is `profile_compound`. |
| 2 | Active voice with an explicit actor. | Mechanical proxy: the slot before the modality (after any `When` clause) must not be empty (`profile_actor_missing`). Passive voice with a present actor stays an author rule. |
| 3 | A closed modality on every obligation: `MUST`, `MUST NOT`, `SHOULD`, `SHOULD NOT`, `MAY`. | Mechanical: a lowercase `must`, `should` or `may`, and a bare `Do not` or `Never`, is `profile_modality_open`. |
| 4 | Condition before action: `When <condition>, <actor> <modality> <action>.` | Mechanical: a `When` clause starts the sentence and takes a comma before the modality (`profile_condition_order`). |
| 5 | Exceptions are explicit in the sentence or the next one (`unless ...`). | Author rule. |
| 6 | No pronoun whose referent is not a noun in the same sentence. | Mechanical: a third-person pronoun needs a glossary noun earlier in the same sentence (`profile_pronoun`). The checked list is `it`, `its`, `they`, `them`, `their`, `theirs`, `he`, `she`, `him`, `her`; the demonstratives stay an author rule. |
| 7 | One term per concept; the case's glossary is fixed and used verbatim. | Author rule. The glossary is also the evidence rule 6 uses. |
| 8 | Literals are verbatim: IDs, paths, commands, code spans, numbers, units. | Mechanical: every source literal must survive in the arm (`literal_missing`). |
| 9 | No nested clauses; no sentence over 25 words. | Mechanical: a word count over 25 is `profile_sentence_length`. |
| 10 | Keep the source order of steps and the stop and failure behavior. | Author rule. |

The mechanical rules are a subset, not a reading of the prose. The author rules
cover what a deterministic checker cannot see; the independent review covers the
gap the checker and the author rules both leave. The evidence page names what
stays unknown.

## What the checker reads

An **obligation sentence** is a sentence outside the frontmatter, fenced code,
tables, headings and quoted text that carries a closed modality or an open one.
Descriptive prose carries no obligation and is not checked by the mechanical
rules.

The check view replaces inline code and quoted strings with placeholders before
counting words or looking for a modality. A command in a code span therefore
counts as one token, and an interview question in quotes is not a normative
sentence of the arm.

## The 25-word ceiling

The ceiling is a first cut and part of profile v1, not a universal rule of
English. When a case cannot express an obligation within it, the author records
the exception in the case JSON:

```json
{ "rule": "profile_sentence_length", "sentence": "<the sentence>", "reason": "<why>" }
```

The validator suppresses that rule for a sentence that contains the recorded
text, and the exception stays visible in the corpus. Editing the source instead
is not an option: the source is the A arm and its hash is the record. Changing
the ceiling after the screen is a new profile version.

## Adapted, not copied

The rules above are a summary in this repository's own words. No ASD-STE100
dictionary entry, example or licensed text is reproduced. The corpus is
synthetic; no real skill text is rewritten outside the temporary staging the
test builds.
