---
id: SPEC-0104
title: Related-work index for grooming
status: implemented
priority: medium
task:
created_at: 2026-11-21
updated_at: 2026-11-28
source_docs: []
related_decisions: []
depends_on: []
blocks: []
files:
  - docs/specs/active/SPEC-0104-related-work-index.md
  - scripts/lib/related.mjs
  - scripts/lib/related.test.mjs
  - scripts/lib/related-log.mjs
  - scripts/lib/related-log.test.mjs
  - scripts/related.mjs
  - scripts/related-eval.mjs
  - scripts/related-log.mjs
  - commands/groom.md
  - skills/groom-backlog/SKILL.md
  - .gitignore
tests:
  - node --test scripts/lib/related.test.mjs
  - node --test scripts/lib/related-log.test.mjs
  - node scripts/related-eval.mjs --limit 0 --json
---

# SPEC-0104: Related-Work Index For Grooming

## Purpose

Grooming asks "does this already exist?" against a corpus of 96 specs, 81 active
and archived tasks, and 42 skill contracts. The agent answers it by reading
files until it recognises a neighbour, or by not reading them at all. Add a
local, deterministic index so the question has an answer in one command, before
any drafting starts.

This is a read-only advisory. It does not decide whether a spec is a duplicate,
link specs automatically, or block any gate.

## User Outcome

At grooming time, one command prints the five closest existing documents with
the matching heading and line, so the human decides what to merge, cite or leave
alone. Works offline, never sends corpus text off the machine.

## Scope

- Index a repo's `docs/specs`, `docs/inbox`, `docs/decisions`, `docs/prompts`,
  `backlog/tasks`, `backlog/archive/tasks` and `skills/*/SKILL.md`.
- Embed chunks with a local model served by LM Studio on `127.0.0.1:1234`
  (OpenAI-compatible `/v1/embeddings`).
- Rank by cosine, fused with BM25 over the same chunks (reciprocal-rank fusion),
  because grooming queries often contain exact identifiers (`SPEC-0042`,
  `TASK-131`) that embeddings place poorly.
- Store vectors in SQLite outside the repo, one cache directory per embedder id.
- Rebuild incrementally by content hash; warn when the corpus drifted.
- One integration point: the related sweep in `groom-backlog` step 4.

## Non-Goals

- No generation, summarisation, auto-linking or "is this a duplicate?" verdict.
- No gate: the command never fails a commit, push or CI job.
- No code corpus; `ast-grep` and graphify own that.
- No merged cross-repo index. A repo's index covers that repo.
- No cloud embedding calls, even as a fallback.

## Design

- **Chunking.** Split on `##` headings, prefix the embedded text with the file
  title and heading, keep the body for display. 4000-character cap because the
  installed GGUF advertises a 2048-token context.
- **Storage.** `meta`, `files`, `chunks`, `postings` in `index.sqlite`; vectors
  are normalised float32 BLOBs. Model id, prefixes, dimensions and chunk cap are
  recorded in `meta`, and a query against a different embedder refuses to score.
- **Ranking.** Per-path best chunk for both signals, fused by RRF (k=60), stable
  tie-break by cosine, path, line. No absolute similarity threshold in the
  default path: the output is a ranked list for a human, not a classifier.
- **Staleness.** Cheap `mtime`+`size` scan on query; a warning, not a failure.
  `--refresh` re-hashes and re-embeds only changed files; `--strict` turns the
  warning into exit 1.
- **Exit codes.** `0` ok; `1` usage, unreadable corpus or stale under `--strict`;
  `2` embedding endpoint unavailable.
- **Determinism.** Same corpus + same model file ⇒ same ranking. The contract is
  rank stability, not bit-identical scores: Metal reductions may reorder floats.

## Acceptance Criteria

- [x] `related "text"` prints the top 5 with path:line, heading, status and a
      rounded fused score; identical input produces identical ordering.
- [x] A changed corpus is reported as stale, and `--refresh` makes the next
      query current without re-embedding unchanged files (0.19 s for one file).
- [x] An identifier query (`SPEC-0102`) surfaces that spec in the top 3 through
      the lexical signal even when the embedding ranks it lower.
- [x] With the endpoint stopped, the command exits 2 and names the cause; it
      never prints an empty list as success.
- [x] Self-retrieval on 20 spec titles puts the source spec in the top 3 for at
      least 18.
- [x] Portuguese task titles linked by `task:` put their spec in the top 5 for
      at least 4 of 5, ranking specs only (measured 17/20 and 20/20).
- [x] `node --test scripts/lib/related.test.mjs` passes without a network or a
      model (18 tests).
- [x] `npm run lint` and the `scripts/lib` selftest slice pass.

## Measurements

`node scripts/related-eval.mjs --limit 20` on this repo (104 specs, 256 indexed
files, 1507 chunks), 20 queries per cell, two passes for rank stability:

| Model | Quant | self R@1 | self R@3 | relation R@5 | pt R@5 | p95 | Served by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| nomic v1.5 | Q4_K_M | 100% | 100% | 35% | 85% | 55 ms | LM Studio |
| nomic v1.5 | Q8_0 | 95% | 100% | 45% | 85% | 131 ms | LM Studio (**adopted**) |
| embeddinggemma-300M | Q8_0 | 100% | 100% | 45% | 100% | 48 ms | llama.cpp (documented option) |
| Qwen3-Embedding-0.6B | Q8_0 | 85% | 100% | 35% | 100% | 163 ms | llama.cpp |
| Qwen3-Embedding-0.6B, no instruction | Q8_0 | 85% | 100% | 35% | 95% | 28 ms | llama.cpp |

All five are rank-stable across passes. Quantization mattered (Q4→Q8: +10
points on relation); model size did not buy the cell that fails. **No candidate
cleared 80% on source-linked specs**, so relation is reported by the harness and
not gated — a rule no candidate can meet describes the corpus, not the model.
The `depends_on` variant was measured first and rejected: it records build
order, and its target was in the top 5 for 0 of 4 pairs.

Adopted: **nomic Q8 in LM Studio**, the server this machine already runs, with
the best relation score and adequate latency. The measured-better option is
**embeddinggemma-300M Q8** (100% self, 100% pt, 48 ms, 300 MB); LM Studio does
not expose its GGUF, so it needs a second process:

```bash
llama-server -m ~/.lmstudio/models/unsloth/embeddinggemma-300m-GGUF/embeddinggemma-300M-Q8_0.gguf \
  --embeddings --port 1235 -ub 2048
RELATED_BASE_URL=http://127.0.0.1:1235/v1 RELATED_MODEL=embeddinggemma-300m-q8 related "..."
```

## Results

- **Declaration.** `related` indexes `docs/specs`, `docs/inbox`,
  `docs/decisions`, `docs/prompts`, active and archived tasks, and
  `skills/*/SKILL.md` into
  `~/.cache/related/<repo-hash>/<embedder>/index.sqlite`. On this repo: 256 files
  → 1507 chunks, 24.6 s cold, 0.19 s to refresh one changed file.
- **Ranking.** Chunk cosine and BM25 are fused by reciprocal-rank fusion
  (k=60); each row carries `score`, `cos`, `bm25`, path:line, heading, status
  and task. An identifier query (`SPEC-0102`) reaches the lexical signal and
  lands in the top 3.
- **Gates.** 18 unit tests run without a model; `npm run lint`, the
  `scripts/lib` slice of `selftest`, and `spec-check` pass.
- **Measurement.** The matrix above; nomic Q8 adopted. `related-eval` is
  rank-stable across two passes (131 ms p95).
- **Limits.** Relation R@5 tops out at 45% across five encoders, so the output
  is a list for a human. The PT cell is 85% on nomic and 100% on
  embeddinggemma. No model was adopted on size alone.

## Value evidence

Full-corpus retrospective, no sampling, default embedder pinned to `@q8_0`
(`node scripts/related-eval.mjs --limit 0`):

| Cell | n | R@1 | R@3 | R@5 | R@5 95% CI | MRR |
| --- | --- | --- | --- | --- | --- | --- |
| self (plumbing only) | 107 | 97% | 100% | 100% | 97–100% | 0.99 |
| relation | 70 | 7% | 24% | 36% | 26–47% | 0.21 |
| one `source_docs` link | 42 | 10% | 29% | 43% | 29–58% | 0.25 |
| several links | 28 | 4% | 18% | 25% | 13–43% | 0.14 |
| PT task → spec | 89 | 63% | 85% | 89% | 81–94% | 0.75 |

Rank-stable, 34 ms p95. The earlier 45% relation figure was a 20-query sample;
the full set is 36% and its upper bound is 47%.

**Claims, decided before the run:**

- Relation R@5 upper bound 47% < 50% — **this is not duplicate detection.**
  Stop describing it that way; it is a lookup.
- PT→spec R@5 lower bound 81% ≥ 80% — **the governing-spec claim holds.** "Which
  spec covers this backlog item?" is answered four times in five, and the
  identifier path makes exact IDs near-certain.
- Self-retrieval is plumbing, not value: a title appears in its own document.

**Prospective half.** The retrospective measures what the index can find;
only real sessions say whether finding it changes anything. `related-log`
appends one JSONL line per groom (item, the top 5 returned, what was opened,
changed or not) to `docs/evals/related-outcomes.jsonl`. The rule is fixed:
after three sessions, keep the tool if at least one session changed because of
a hit, or if at least 30% of sessions opened one; otherwise drop or narrow it.
`related-log --report` applies the rule.

## Open Questions

- The spec has no backlog task, so it stays outside the PDLC queue even though
  the implementation and its evidence are complete. Linking a task is the
  groomer's call, not this change's.
- The relation cell is the one to revisit if a stronger encoder appears: 45% is
  the measured ceiling here, not a property of the design.

**Prospective verdict, 2026-11-28.** `related-log --report` over the seven
recorded grooming sessions: 6 opened a hit (86%) and **4 changed because of a
hit** (57%). The rule fixed above keeps the tool when at least one session
changed or 30% opened one, so the index is **kept**. The log stays a local,
append-only record (`docs/evals/related-outcomes.jsonl`, gitignored): it collects
sessions from every repo groomed from this workspace, and this paragraph is the
durable evidence of the decision.

## Prompt Notes

- Requirements: no new runtime dependencies; `node:sqlite` and `fetch` are
  built in. Tests must run without LM Studio by injecting a fake embedder.
- Entities: chunker, embedder adapter, index, ranker, CLI, eval harness.
- Approach: pure functions in `scripts/lib/related.mjs`, thin CLI in
  `scripts/related.mjs`, model-dependent measurements in `scripts/related-eval.mjs`.
- Structure: one cache directory per root and embedder under `~/.cache/related/`.
- Operations: `related`, `--refresh`, `--rebuild`, `--status`, `--json`,
  `--strict`, `--no-lexical`.
