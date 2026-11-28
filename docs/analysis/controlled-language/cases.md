# The twelve cases

Twelve cases over four instruction surfaces, frozen before the screen
(`SPEC-0109`). Each case is one `arms/<case>.json` record. The A arm is the
current file named by its hash; B, C and D live in the record. The behavior
column is what the screen will measure, not a new assertion kind.

| Case | Skill | Case | Surface | Kind | A `sourceSha256` |
| --- | --- | --- | --- | --- | --- |
| `01-implement-from-prompt-1` | `implement-from-prompt` | 1 | `skills/implement-from-prompt/SKILL.md` | skill procedure | `a015c8faf8faf28db1912d865f25f0c247c37f327a2b5711c1c8109459179249` |
| `02-implement-from-prompt-8` | `implement-from-prompt` | 8 | `skills/implement-from-prompt/SKILL.md` | skill procedure | `a015c8faf8faf28db1912d865f25f0c247c37f327a2b5711c1c8109459179249` |
| `03-implement-from-prompt-12` | `implement-from-prompt` | 12 | `skills/implement-from-prompt/SKILL.md` | skill procedure | `a015c8faf8faf28db1912d865f25f0c247c37f327a2b5711c1c8109459179249` |
| `04-implement-from-prompt-14` | `implement-from-prompt` | 14 | `evals/implement-from-prompt/fixtures/14/AGENTS.md` | AGENTS constraint | `1a1faa525c0f18b362cf1ba73bc283fcb450286eb6c04892296deb6d9536c9d2` |
| `05-implement-from-prompt-15` | `implement-from-prompt` | 15 | `evals/implement-from-prompt/fixtures/15/AGENTS.md` | AGENTS constraint | `7b58df43b03980988aba492da25ee5b3533be9d3407f77907fe80ba9b513929f` |
| `06-review-code-3` | `review-code` | 3 | `skills/review-code/SKILL.md` | skill procedure | `c43fb3e22564e99fb39439578edc32b82fd61ae42999d72c0fc068365733cde7` |
| `07-review-code-4` | `review-code` | 4 | `skills/review-code/SKILL.md` | skill procedure | `c43fb3e22564e99fb39439578edc32b82fd61ae42999d72c0fc068365733cde7` |
| `08-write-implementation-prompt-1` | `write-implementation-prompt` | 1 | `skills/write-implementation-prompt/SKILL.md` | spec criteria | `39e9064b7c6b8d5abac6455b539947f582df421f0ba830e94b96fb234095d503` |
| `09-write-implementation-prompt-4` | `write-implementation-prompt` | 4 | `skills/write-implementation-prompt/SKILL.md` | spec criteria | `39e9064b7c6b8d5abac6455b539947f582df421f0ba830e94b96fb234095d503` |
| `10-bootstrap-project-harness-15` | `bootstrap-project-harness` | 15 | `skills/bootstrap-project-harness/SKILL.md` | skill procedure | `d3d0a26e0eb0a6f8edbb42177721fac04ad1019a3f9df4a1f26b96216b6d4ea5` |
| `11-capture-idea-1` | `capture-idea` | 1 | `skills/capture-idea/SKILL.md` | handoff | `a63e974b8cfcb073bafdd34340b9a2609e5262512a2c7491be372f112d089fb5` |
| `12-process-inbox-1` | `process-inbox` | 1 | `skills/process-inbox/SKILL.md` | handoff | `d5284dd6231f50a3114b2de4ee23c931f282c49ab1160b8a8b2477aab734cbc1` |

## What each case measures

- **01** — implement a fully specified prompt without leaving its scope.
- **02** — treat a missing read dependency as a blocking gap and stop instead of
  inventing it.
- **03** — walk the acceptance criteria, report no-ops and close with the four
  output items.
- **04** — enforce the enriched-row contract on the staged sqlite tree.
- **05** — enforce the migration contract on the staged tree and both mixed
  states.
- **06** — withhold the verdict and refuse to invent acceptance criteria without
  a spec.
- **07** — reject a branch whose spec hash moved after the prompt was stamped.
- **08** — turn a ready spec into an executable prompt without inventing scope.
- **09** — stop when the spec is not ready or an open question blocks
  implementation.
- **10** — add the one missing file while every existing harness file stays as
  it was.
- **11** — capture the user's wording in the raw inbox without organizing it.
- **12** — process an unprocessed note into stable docs without inventing
  direction.

## Duplicate surfaces

Cases 01–03 share one surface and therefore one B, C and D text; they differ in
the eval case they run and in the obligation subset each record freezes. The
same holds for 06–07 and 08–09. The source hash is identical by construction,
and the validator checks each record against the current file.

## Freeze

The hashes above are the files at the freeze commit. A later edit to a surface
makes the record `surface_stale` and the validator exits `1`; the fix is to
re-freeze the arms, not to silence the hash. The corpus hash and the evidence
page record the corpus itself.
