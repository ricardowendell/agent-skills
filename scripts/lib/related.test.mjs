// related.test.mjs — the parts that must hold without a model or a network.
//
// The embedder is injected, so chunking, storage, incremental rebuild, lexical
// scoring and fusion are all testable in isolation. The live model is measured
// by `scripts/related-eval.mjs`, not here.

import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  bm25Score,
  buildIndex,
  chunkMarkdown,
  cosine,
  decodeVec,
  discoverFiles,
  encodeVec,
  fuseRanked,
  normalizeVec,
  openIndex,
  parseFrontmatter,
  queryIndex,
  rankResults,
  staleFiles,
  splitFrontmatter,
  tokenize,
} from "./related.mjs"

/* ------------------------------------------------------------- fixtures --- */

function corpus(files) {
  const root = mkdtempSync(join(tmpdir(), "related-"))
  for (const [path, body] of Object.entries(files)) {
    const full = join(root, path)
    mkdirSync(join(full, ".."), { recursive: true })
    writeFileSync(full, body)
  }
  return root
}

/** Deterministic stand-in: alpha → axis 0, beta → axis 1, else axis 2. */
function fakeEmbedder({ id = "fake" } = {}) {
  return {
    id,
    docPrefix: "",
    queryPrefix: "",
    async embed(texts) {
      return texts.map((text) => {
        const vec = new Float32Array(3)
        if (text.includes("alpha")) vec[0] = 1
        else if (text.includes("beta")) vec[1] = 1
        else vec[2] = 1
        return normalizeVec(vec)
      })
    },
  }
}

/* ------------------------------------------------------------------ text --- */

test("frontmatter is split without eating the body", () => {
  const { front, body, bodyStartLine } = splitFrontmatter("---\ntitle: A\n---\n# A\n\ntext\n")
  assert.match(front, /title: A/)
  assert.equal(body, "# A\n\ntext\n")
  assert.equal(bodyStartLine, 4)
})

test("frontmatter reads scalars and top-level lists", () => {
  const { data } = parseFrontmatter(
    "---\nid: SPEC-1\ntitle: T\nstatus: draft\ntask:\ndepends_on:\n  - docs/a.md\n  - docs/b.md\n---\nbody\n",
  )
  assert.equal(data.title, "T")
  assert.equal(data.status, "draft")
  assert.deepEqual(data.depends_on, ["docs/a.md", "docs/b.md"])
})

test("chunks split on H2 and keep the file line number", () => {
  const text = "---\ntitle: Works\n---\n# Works\n\nIntro line long enough to be a chunk on its own.\n\n## Scope\n\nScope body long enough to matter here.\n\n## Notes\n\nNotes body long enough to matter here.\n"
  const { title, chunks } = chunkMarkdown(text, { path: "docs/specs/a.md" })
  assert.equal(title, "Works")
  assert.deepEqual(
    chunks.map((chunk) => chunk.heading),
    ["(intro)", "Scope", "Notes"],
  )
  assert.equal(chunks[1].line, 8)
  assert.ok(!chunks[0].text.includes("# Works"), "the H1 is the title prefix, not chunk body")
})

test("chunks cap at the character budget and mark the truncation", () => {
  const body = "x".repeat(2500) + "\n" + "y".repeat(2500)
  const { chunks } = chunkMarkdown(`# T\n\n## Big\n\n${body}\n`)
  assert.equal(chunks[0].truncated, true)
  assert.ok(chunks[0].text.length <= 4000)
})

test("titles fall back to the H1 and then the path", () => {
  assert.equal(chunkMarkdown("# From H1\n\nbody body body\n").title, "From H1")
  assert.equal(chunkMarkdown("no heading here at all, just prose", { path: "x/y.md" }).title, "y")
})

/* ------------------------------------------------------------- vectors --- */

test("vectors round-trip through the blob encoding", () => {
  const vec = new Float32Array([0.5, -0.25, 0])
  const back = decodeVec(encodeVec(vec))
  assert.deepEqual([...back], [...vec])
})

test("normalisation makes cosine a dot product", () => {
  const a = normalizeVec(new Float32Array([3, 4]))
  assert.ok(Math.abs(cosine(a, a) - 1) < 1e-6)
  assert.ok(Math.abs(cosine(a, normalizeVec(new Float32Array([-4, 3])))) < 1e-6)
})

/* --------------------------------------------------------------- lexical --- */

test("identifier tokens keep both the whole form and its parts", () => {
  const terms = tokenize("See SPEC-0104 and TASK_131")
  assert.ok(terms.includes("spec-0104"))
  assert.ok(terms.includes("spec"))
  assert.ok(terms.includes("0104"))
  assert.ok(terms.includes("task_131"))
})

test("bm25 favours the chunk that names the identifier", () => {
  const terms = ["spec-0104", "spec", "0104"]
  const df = new Map([
    ["spec-0104", 1],
    ["spec", 12],
    ["0104", 1],
  ])
  const exact = bm25Score({ terms, tf: new Map([["spec-0104", 2], ["spec", 2], ["0104", 2]]), df, nChunks: 40, avgLen: 80, len: 80 })
  const prose = bm25Score({ terms, tf: new Map([["spec", 1]]), df, nChunks: 40, avgLen: 80, len: 80 })
  assert.ok(exact > prose)
})

/* ------------------------------------------------------------------ rank --- */

test("fusion rewards a path both signals found", () => {
  const fused = fuseRanked([
    [{ path: "only-vector" }, { path: "both" }],
    [{ path: "both" }, { path: "only-lexical" }],
  ])
  const scores = Object.fromEntries(fused.map((row) => [row.path, row.score]))
  assert.ok(scores.both > scores["only-vector"])
  assert.ok(scores.both > scores["only-lexical"])
})

test("ranking is stable on equal scores", () => {
  const rows = [
    { path: "b.md", line: 2, score: 0.5, cos: 0.2 },
    { path: "a.md", line: 9, score: 0.5, cos: 0.2 },
    { path: "a.md", line: 3, score: 0.5, cos: 0.2 },
    { path: "c.md", line: 1, score: 0.5, cos: 0.9 },
  ]
  assert.deepEqual(
    rankResults(rows).map((row) => `${row.path}:${row.line}`),
    ["c.md:1", "a.md:3", "a.md:9", "b.md:2"],
  )
})

/* ----------------------------------------------------------------- index --- */

test("discovery honours recursive, flat and plain sources", () => {
  const root = corpus({
    "docs/specs/deep/a.md": "# A",
    "docs/specs/b.md": "# B",
    "backlog/tasks/t.md": "# T",
    "docs/other/c.md": "# C",
  })
  try {
    const found = discoverFiles(root, ["docs/specs/**/*.md", "backlog/tasks/*.md"])
    assert.deepEqual(found, ["backlog/tasks/t.md", "docs/specs/b.md", "docs/specs/deep/a.md"])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("a query returns the document that shares the embedding axis", async () => {
  const root = corpus({
    "docs/specs/alpha.md": "---\ntitle: Alpha\ntask: TASK-1\n---\n# Alpha\n\n## Scope\n\nalpha body that is long enough to index.\n",
    "docs/specs/beta.md": "---\ntitle: Beta\n---\n# Beta\n\n## Scope\n\nbeta body that is long enough to index.\n",
    "docs/specs/other.md": "---\ntitle: Other\n---\n# Other\n\n## Scope\n\nneither body that is long enough to index.\n",
  })
  try {
    const db = openIndex(join(root, "index.sqlite"))
    const embedder = fakeEmbedder()
    await buildIndex({ root, db, embedder })
    const { results } = await queryIndex({ db, embedder, text: "alpha", top: 2 })
    assert.equal(results[0].path, "docs/specs/alpha.md")
    assert.equal(results[0].title, "Alpha")
    assert.equal(results[0].task, "TASK-1")
    assert.ok(results.length === 1 || results[1].path !== "docs/specs/alpha.md")
    db.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("the lexical signal finds an identifier the vector ignores", async () => {
  const root = corpus({
    "docs/specs/one.md": "---\ntitle: One\n---\n# One\n\n## Scope\n\nalpha text mentioning SPEC-0104 in prose.\n",
    "docs/specs/two.md": "---\ntitle: Two\n---\n# Two\n\n## Scope\n\nalpha text with no identifier at all here.\n",
  })
  try {
    const db = openIndex(join(root, "index.sqlite"))
    const embedder = fakeEmbedder()
    await buildIndex({ root, db, embedder })
    const { results } = await queryIndex({ db, embedder, text: "SPEC-0104", top: 2 })
    assert.equal(results[0].path, "docs/specs/one.md")
    db.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("rebuild is incremental: unchanged files are not re-embedded", async () => {
  const root = corpus({
    "docs/specs/a.md": "---\ntitle: A\n---\n# A\n\n## Scope\n\nalpha body long enough to index.\n",
  })
  try {
    const calls = []
    const embedder = fakeEmbedder()
    const counting = {
      ...embedder,
      async embed(texts, kind) {
        calls.push(texts.length)
        return embedder.embed(texts, kind)
      },
    }
    const db = openIndex(join(root, "index.sqlite"))
    await buildIndex({ root, db, embedder: counting })
    const first = calls.reduce((a, b) => a + b, 0)
    assert.ok(first > 0)
    calls.length = 0
    const report = await buildIndex({ root, db, embedder: counting })
    assert.equal(calls.length, 0, "no embeds on an unchanged corpus")
    assert.equal(report.updated, 0)
    assert.equal(report.files, 1)
    db.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("a removed file leaves no chunks or postings behind", async () => {
  const root = corpus({
    "docs/specs/a.md": "---\ntitle: A\n---\n# A\n\n## Scope\n\nalpha body long enough to index.\n",
    "docs/specs/b.md": "---\ntitle: B\n---\n# B\n\n## Scope\n\nbeta body long enough to index.\n",
  })
  try {
    const db = openIndex(join(root, "index.sqlite"))
    const embedder = fakeEmbedder()
    await buildIndex({ root, db, embedder })
    rmSync(join(root, "docs/specs/b.md"))
    const report = await buildIndex({ root, db, embedder })
    assert.equal(report.removed, 1)
    const { results } = await queryIndex({ db, embedder, text: "beta" })
    assert.ok(!results.some((row) => row.path === "docs/specs/b.md"))
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM postings").get().n > 0, true)
    db.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("a different embedder is refused instead of scored", async () => {
  const root = corpus({
    "docs/specs/a.md": "---\ntitle: A\n---\n# A\n\n## Scope\n\nalpha body long enough to index.\n",
  })
  try {
    const db = openIndex(join(root, "index.sqlite"))
    await buildIndex({ root, db, embedder: fakeEmbedder({ id: "fake" }) })
    await assert.rejects(
      () => queryIndex({ db, embedder: fakeEmbedder({ id: "other" }), text: "alpha" }),
      (error) => error.code === "embedder-mismatch",
    )
    db.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("staleness reports a changed file without re-reading the corpus", async () => {
  const root = corpus({
    "docs/specs/a.md": "---\ntitle: A\n---\n# A\n\n## Scope\n\nalpha body long enough to index.\n",
  })
  try {
    const db = openIndex(join(root, "index.sqlite"))
    await buildIndex({ root, db, embedder: fakeEmbedder() })
    assert.deepEqual(staleFiles(root, db).changed, [])
    writeFileSync(join(root, "docs/specs/a.md"), "---\ntitle: A\n---\n# A\n\n## Scope\n\nchanged body long enough.\n")
    assert.deepEqual(staleFiles(root, db).changed, ["docs/specs/a.md"])
    db.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
