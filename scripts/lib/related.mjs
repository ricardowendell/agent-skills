// related.mjs — the repo's own documents, ranked against a sentence.
//
// The index exists to answer one question at grooming time: "does this already
// exist?" It is advisory. Nothing here decides that a spec is a duplicate, and
// nothing here is a gate: a query returns a ranked list for a human to read.
//
// Two signals, one list. Embeddings find paraphrases and cross-language
// neighbours; BM25 finds exact identifiers (`SPEC-0042`, `TASK-131`) that
// embeddings place poorly. Reciprocal-rank fusion keeps the output honest when
// only one signal has an opinion.
//
// Determinism: same corpus + same model file ⇒ same ranking. The contract is
// rank stability, not bit-identical scores — Metal reductions may reorder
// floats between runs.

import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { join, relative, resolve, sep } from "node:path"
import { DatabaseSync } from "node:sqlite"

export const SCHEMA_VERSION = "1"
export const CHUNK_MAX = 4000
export const BATCH = 64
export const RRF_K = 60

/** The corpus a repo of this shape carries. Overridable with `--sources`. */
export const DEFAULT_SOURCES = [
  "docs/specs/**/*.md",
  "docs/inbox/**/*.md",
  "docs/decisions/**/*.md",
  "docs/prompts/**/*.md",
  "backlog/tasks/*.md",
  "backlog/archive/tasks/*.md",
  "skills/*/SKILL.md",
]

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "coverage", ".venv", ".cache"])
const MAX_FILE_BYTES = 512 * 1024

/* ------------------------------------------------------------------ text --- */

/** Strip a leading YAML frontmatter block, keeping the body's start line. */
export function splitFrontmatter(text) {
  const normalized = String(text).replace(/\r\n/g, "\n")
  if (!normalized.startsWith("---\n")) return { front: "", body: normalized, bodyStartLine: 1 }
  const end = normalized.indexOf("\n---", 4)
  if (end < 0) return { front: "", body: normalized, bodyStartLine: 1 }
  const front = normalized.slice(4, end)
  const after = normalized.slice(end + 4).replace(/^\n/, "")
  return { front, body: after, bodyStartLine: normalized.slice(0, end + 4).split("\n").length + 1 }
}

/**
 * A deliberately small frontmatter reader: top-level scalars and top-level
 * lists of scalars. Enough for `title`, `status`, `task`, `depends_on` and
 * `source_docs`; a full YAML parser would be a dependency for no reader.
 */
export function parseFrontmatter(text) {
  const { front, body, bodyStartLine } = splitFrontmatter(text)
  const data = {}
  let key = null
  for (const raw of front.split("\n")) {
    const line = raw.replace(/\s+$/, "")
    if (!line) continue
    const item = line.match(/^\s+-\s+(.*)$/)
    if (item && key) {
      if (!Array.isArray(data[key])) data[key] = []
      data[key].push(item[1].replace(/^["']|["']$/g, ""))
      continue
    }
    const pair = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/)
    if (pair) {
      key = pair[1]
      const value = pair[2].replace(/^["']|["']$/g, "").trim()
      data[key] = value === "" ? (data[key] ?? []) : value
    }
  }
  return { data, body, bodyStartLine }
}

/** The document's own name: frontmatter `title`, else the first H1, else path. */
export function documentTitle(text, path) {
  const { data, body } = parseFrontmatter(text)
  if (typeof data.title === "string" && data.title) return data.title
  const h1 = body.match(/^#\s+(.+)$/m)
  if (h1) return h1[1].trim()
  return String(path).split("/").pop().replace(/\.md$/, "")
}

function truncateAtLine(text, maxChars) {
  if (text.length <= maxChars) return { text, truncated: false }
  const cut = text.slice(0, maxChars)
  const lastBreak = cut.lastIndexOf("\n")
  return { text: lastBreak > maxChars * 0.5 ? cut.slice(0, lastBreak) : cut, truncated: true }
}

/**
 * Split a document on level-2 headings.
 *
 * The embedded text is prefixed with the title and heading so a chunk carries
 * its own context; the stored body stays as written, so a hit can be shown at
 * the line where it starts.
 *
 * @returns {{title: string, status: string|null, task: string|null, chunks: Array<{heading: string, line: number, text: string, truncated: boolean}>}}
 */
export function chunkMarkdown(text, { maxChars = CHUNK_MAX, minChars = 30, path = "" } = {}) {
  const { data, body, bodyStartLine } = parseFrontmatter(text)
  const title = documentTitle(text, path)
  const lines = body.split("\n")

  const chunks = []
  let heading = "(intro)"
  let start = bodyStartLine
  let bucket = []

  const flush = () => {
    // The H1 is the title prefix, not body: dropping it avoids embedding the
    // same sentence in every chunk.
    const cleaned = bucket
      .filter((line) => !/^#\s+/.test(line))
      .join("\n")
      .trim()
    if (cleaned.length >= minChars) {
      const cut = truncateAtLine(cleaned, maxChars)
      chunks.push({ heading, line: start, text: cut.text, truncated: cut.truncated })
    }
    bucket = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const h2 = line.match(/^##\s+(.+)$/)
    if (h2) {
      flush()
      heading = h2[1].trim()
      start = bodyStartLine + i
      continue
    }
    bucket.push(line)
  }
  flush()

  const status = typeof data.status === "string" ? data.status : null
  const task = typeof data.task === "string" ? data.task : null
  return { title, status, task, chunks }
}

/** Content hash used for incremental rebuilds. */
export function sha256(text) {
  return createHash("sha256").update(text).digest("hex")
}

/* ------------------------------------------------------------------ math --- */

export function normalizeVec(vec) {
  let sum = 0
  for (const v of vec) sum += v * v
  const norm = Math.sqrt(sum)
  if (!norm) return vec
  const out = new Float32Array(vec.length)
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm
  return out
}

/** Cosine of two already-normalised vectors. */
export function cosine(a, b) {
  let dot = 0
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) dot += a[i] * b[i]
  return dot
}

export function encodeVec(vec) {
  const copy = new Float32Array(vec.length)
  copy.set(vec)
  return Buffer.from(copy.buffer)
}

export function decodeVec(blob) {
  const bytes = blob instanceof Uint8Array ? blob : new Uint8Array(blob)
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return new Float32Array(buffer)
}

/* ------------------------------------------------------------------- bm25 --- */

const TOKEN = /[a-z0-9]+(?:[-_.][a-z0-9]+)*/g

/**
 * Lowercase words plus the parts of identifier-like tokens: `SPEC-0104`
 * yields `spec-0104`, `spec` and `0104`, so a query for either form matches.
 */
export function tokenize(text) {
  const out = []
  for (const match of String(text).toLowerCase().matchAll(TOKEN)) {
    const token = match[0]
    out.push(token)
    for (const part of token.split(/[-_.]/)) if (part && part !== token) out.push(part)
  }
  return out
}

/** Standard BM25 for one chunk; `tf` is term → count in that chunk. */
export function bm25Score({ terms, tf, df, nChunks, avgLen, len, k1 = 1.2, b = 0.75 }) {
  let score = 0
  for (const term of terms) {
    const f = tf.get(term) ?? 0
    if (!f) continue
    const docFreq = df.get(term) ?? 0
    if (!docFreq) continue
    const idf = Math.log(1 + (nChunks - docFreq + 0.5) / (docFreq + 0.5))
    score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * len) / (avgLen || 1))))
  }
  return score
}

/* ------------------------------------------------------------------- rank --- */

/**
 * Reciprocal-rank fusion of two ranked path lists. A path present in both
 * outranks one found by a single signal; a missing signal simply contributes 0.
 */
export function fuseRanked(lists, { k = RRF_K } = {}) {
  const fused = new Map()
  for (const list of lists) {
    list.forEach((item, index) => {
      const current = fused.get(item.path) ?? { path: item.path, score: 0, signals: {} }
      current.score += 1 / (k + index + 1)
      if (item.signal) current.signals[item.signal] = item.value
      fused.set(item.path, current)
    })
  }
  return [...fused.values()]
}

/** Stable ordering: fused score, then cosine, then path, then line. */
export function rankResults(rows, { top = 5 } = {}) {
  return [...rows]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      if ((b.cos ?? 0) !== (a.cos ?? 0)) return (b.cos ?? 0) - (a.cos ?? 0)
      if (a.path !== b.path) return a.path < b.path ? -1 : 1
      return (a.line ?? 0) - (b.line ?? 0)
    })
    .slice(0, top)
}

/* ---------------------------------------------------------------- corpus --- */

function walk(dir, suffix) {
  const out = []
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (name.name.startsWith(".") || SKIP_DIRS.has(name.name)) continue
    const full = join(dir, name.name)
    if (name.isDirectory()) out.push(...walk(full, suffix))
    else if (name.isFile() && name.name.endsWith(suffix)) out.push(full)
  }
  return out
}

function listDir(dir, suffix) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(suffix))
    .map((entry) => join(dir, entry.name))
}

/** Expand `dir/**\/*.md`, `dir/*.md` and plain paths into absolute files. */
export function discoverFiles(root, sources = DEFAULT_SOURCES) {
  const found = new Set()
  for (const source of sources) {
    if (source.endsWith("/**/*.md")) {
      for (const file of walk(join(root, source.slice(0, -"/**/*.md".length)), ".md")) found.add(file)
    } else if (source.endsWith("/*.md")) {
      for (const file of listDir(join(root, source.slice(0, -"/*.md".length)), ".md")) found.add(file)
    } else {
      const file = join(root, source)
      if (existsSync(file) && statSync(file).isFile()) found.add(file)
    }
  }
  return [...found]
    .map((file) => relative(root, file).split(sep).join("/"))
    .sort()
}

/* ------------------------------------------------------------------ index --- */

export function openIndex(dbPath) {
  const db = new DatabaseSync(dbPath)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS files (
      path TEXT PRIMARY KEY, sha TEXT NOT NULL, mtime INTEGER NOT NULL,
      size INTEGER NOT NULL, title TEXT, status TEXT, task TEXT
    );
    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL, idx INTEGER NOT NULL,
      heading TEXT, line INTEGER, text TEXT, vec BLOB, len INTEGER
    );
    CREATE TABLE IF NOT EXISTS postings (term TEXT NOT NULL, chunk_id INTEGER NOT NULL, tf INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS chunks_path ON chunks(path);
    CREATE INDEX IF NOT EXISTS postings_term ON postings(term);
  `)
  return db
}

function metaGet(db, key) {
  return db.prepare("SELECT value FROM meta WHERE key = ?").get(key)?.value ?? null
}

function metaSet(db, key, value) {
  db.prepare("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(
    key,
    String(value),
  )
}

function dropFile(db, path) {
  const ids = db.prepare("SELECT id FROM chunks WHERE path = ?").all(path).map((row) => row.id)
  for (const id of ids) db.prepare("DELETE FROM postings WHERE chunk_id = ?").run(id)
  db.prepare("DELETE FROM chunks WHERE path = ?").run(path)
  db.prepare("DELETE FROM files WHERE path = ?").run(path)
}

async function embedBatched(embedder, texts, kind, log) {
  const out = []
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH)
    let vectors
    try {
      vectors = await embedder.embed(batch, kind)
    } catch (error) {
      // One retry: a cold model load can fail the first request.
      if (i === 0) vectors = await embedder.embed(batch, kind)
      else throw error
    }
    if (vectors.length !== batch.length) throw new Error(`embedder returned ${vectors.length} vectors for ${batch.length} inputs`)
    for (const vector of vectors) out.push(normalizeVec(vector))
    log?.(`embedded ${Math.min(i + BATCH, texts.length)}/${texts.length}`)
  }
  return out
}

/**
 * Bring the index up to date with the working tree.
 *
 * Only changed files are re-embedded. Removed files leave no postings behind,
 * and the deleted rows are what keeps a query from citing a file that is gone.
 */
export async function buildIndex({
  root,
  db,
  embedder,
  sources = DEFAULT_SOURCES,
  force = false,
  log = () => {},
}) {
  const files = discoverFiles(root, sources)
  const known = new Map(db.prepare("SELECT path, sha, mtime, size FROM files").all().map((row) => [row.path, row]))
  const present = new Set(files)
  let added = 0
  let updated = 0
  let removed = 0
  let embedded = 0

  db.exec("BEGIN")
  try {
    for (const path of known.keys()) {
      if (!present.has(path)) {
        dropFile(db, path)
        removed++
      }
    }

    const work = []
    for (const path of files) {
      const full = join(root, path)
      const stat = statSync(full)
      if (stat.size > MAX_FILE_BYTES) {
        log?.(`skip ${path}: ${stat.size} bytes`)
        continue
      }
      const text = readFileSync(full, "utf8")
      const sha = sha256(text)
      const previous = known.get(path)
      if (!force && previous && previous.sha === sha) {
        db.prepare("UPDATE files SET mtime = ?, size = ? WHERE path = ?").run(stat.mtimeMs, stat.size, path)
        continue
      }
      work.push({ path, text, sha, mtime: stat.mtimeMs, size: stat.size })
    }

    for (const item of work) {
      const parsed = chunkMarkdown(item.text, { path: item.path })
      if (known.has(item.path)) updated++
      else added++
      dropFile(db, item.path)
      db.prepare("INSERT INTO files(path, sha, mtime, size, title, status, task) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
        item.path,
        item.sha,
        item.mtime,
        item.size,
        parsed.title,
        parsed.status,
        parsed.task,
      )
      if (!parsed.chunks.length) continue
      const inputs = parsed.chunks.map((chunk) => `${parsed.title}\n${chunk.heading}\n${chunk.text}`)
      const vectors = await embedBatched(embedder, inputs, "doc", log)
      parsed.chunks.forEach((chunk, idx) => {
        const terms = tokenize(`${parsed.title} ${chunk.heading} ${chunk.text}`)
        const tf = new Map()
        for (const term of terms) tf.set(term, (tf.get(term) ?? 0) + 1)
        const { lastInsertRowid } = db
          .prepare("INSERT INTO chunks(path, idx, heading, line, text, vec, len) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .run(item.path, idx, chunk.heading, chunk.line, chunk.text, encodeVec(vectors[idx]), terms.length)
        for (const [term, count] of tf) {
          db.prepare("INSERT INTO postings(term, chunk_id, tf) VALUES (?, ?, ?)").run(term, Number(lastInsertRowid), count)
        }
        embedded++
      })
    }

    metaSet(db, "schema_version", SCHEMA_VERSION)
    metaSet(db, "embedder_id", embedder.id)
    metaSet(db, "doc_prefix", embedder.docPrefix ?? "")
    metaSet(db, "query_prefix", embedder.queryPrefix ?? "")
    metaSet(db, "dims", embedder.dims ?? vectorsDims(db))
    metaSet(db, "chunk_max", CHUNK_MAX)
    metaSet(db, "sources", sources.join(","))
    metaSet(db, "built_at", new Date().toISOString())
    metaSet(db, "head", gitHead(root) ?? "")
    db.exec("COMMIT")
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }

  const totals = {
    files: db.prepare("SELECT COUNT(*) AS n FROM files").get().n,
    chunks: db.prepare("SELECT COUNT(*) AS n FROM chunks").get().n,
    added,
    updated,
    removed,
    embedded,
  }
  return totals
}

function vectorsDims(db) {
  const row = db.prepare("SELECT vec FROM chunks LIMIT 1").get()
  return row ? decodeVec(row.vec).length : 0
}

function gitHead(root) {
  try {
    const head = join(root, ".git", "HEAD")
    if (!existsSync(head)) return null
    const ref = readFileSync(head, "utf8").trim()
    if (!ref.startsWith("ref:")) return ref
    const target = join(root, ".git", ref.slice(4).trim())
    return existsSync(target) ? readFileSync(target, "utf8").trim() : null
  } catch {
    return null
  }
}

/** Files whose mtime or size disagree with the index. Cheap; no hashing. */
export function staleFiles(root, db, sources = DEFAULT_SOURCES) {
  const rows = db.prepare("SELECT path, mtime, size FROM files").all()
  const known = new Map(rows.map((row) => [row.path, row]))
  const changed = []
  for (const path of discoverFiles(root, sources)) {
    const stat = statSync(join(root, path))
    const row = known.get(path)
    if (!row || Math.round(row.mtime) !== Math.round(stat.mtimeMs) || row.size !== stat.size) changed.push(path)
  }
  const present = new Set(discoverFiles(root, sources))
  const removed = [...known.keys()].filter((path) => !present.has(path))
  return { changed, removed, total: rows.length }
}

/* ------------------------------------------------------------------ query --- */

function bestPerPath(rows) {
  const best = new Map()
  for (const row of rows) {
    const current = best.get(row.path)
    if (!current || row.value > current.value) best.set(row.path, row)
  }
  return [...best.values()].sort((a, b) => b.value - a.value || (a.path < b.path ? -1 : 1))
}

/**
 * Rank the corpus against `text`.
 *
 * Throws `embedder-mismatch` when the index was built by another model: a
 * mixed index would silently compare vectors that do not share a space.
 */
export async function queryIndex({ db, embedder, text, top = 5, lexical = true }) {
  const meta = Object.fromEntries(db.prepare("SELECT key, value FROM meta").all().map((row) => [row.key, row.value]))
  if (meta.schema_version !== SCHEMA_VERSION) throw mismatch(`index schema ${meta.schema_version} != ${SCHEMA_VERSION}`, meta)
  if (meta.embedder_id && embedder.id !== meta.embedder_id) {
    throw mismatch(`index built by ${meta.embedder_id}, configured ${embedder.id}`, meta)
  }

  const [vectors] = await embedder.embed([`${embedder.queryPrefix ?? ""}${text}`], "query")
  if (meta.dims && Number(meta.dims) !== vectors.length) {
    throw mismatch(`index dims ${meta.dims}, embedder returned ${vectors.length}`, meta)
  }
  const query = normalizeVec(vectors)

  const rows = db.prepare("SELECT id, path, heading, line, vec, len FROM chunks").all()
  const vectorRows = rows
    .map((row) => ({
      path: row.path,
      heading: row.heading,
      line: row.line,
      value: cosine(query, decodeVec(row.vec)),
      signal: "cos",
    }))
    // A non-positive cosine is noise, not a weak neighbour: leaving it in would
    // let an unrelated file pad a short list.
    .filter((row) => row.value > 0)
  const vectorList = bestPerPath(vectorRows)

  let lexicalList = []
  if (lexical) {
    const terms = [...new Set(tokenize(text))]
    if (terms.length) {
      const placeholders = terms.map(() => "?").join(",")
      const postings = db.prepare(`SELECT term, chunk_id, tf FROM postings WHERE term IN (${placeholders})`).all(...terms)
      const df = new Map()
      const byChunk = new Map()
      for (const row of postings) {
        df.set(row.term, (df.get(row.term) ?? 0) + 1)
        if (!byChunk.has(row.chunk_id)) byChunk.set(row.chunk_id, new Map())
        byChunk.get(row.chunk_id).set(row.term, row.tf)
      }
      const nChunks = db.prepare("SELECT COUNT(*) AS n FROM chunks").get().n
      const avgRow = db.prepare("SELECT AVG(len) AS avg FROM chunks").get()
      const byId = new Map(rows.map((row) => [row.id, row]))
      const scored = []
      for (const [chunkId, tf] of byChunk) {
        const chunk = byId.get(chunkId)
        if (!chunk) continue
        scored.push({
          path: chunk.path,
          heading: chunk.heading,
          line: chunk.line,
          value: bm25Score({ terms, tf, df, nChunks, avgLen: avgRow.avg ?? 0, len: chunk.len }),
          signal: "bm25",
        })
      }
      lexicalList = bestPerPath(scored)
    }
  }

  const fused = fuseRanked([vectorList.slice(0, 200), lexicalList.slice(0, 200)])
  const files = new Map(db.prepare("SELECT path, title, status, task FROM files").all().map((row) => [row.path, row]))
  const chunkOf = new Map()
  for (const row of [...vectorList, ...lexicalList]) {
    if (!chunkOf.has(row.path)) chunkOf.set(row.path, row)
  }
  const results = fused.map((entry) => {
    const file = files.get(entry.path) ?? {}
    const chunk = chunkOf.get(entry.path) ?? {}
    return {
      path: entry.path,
      title: file.title ?? null,
      status: file.status ?? null,
      task: file.task ?? null,
      heading: chunk.heading ?? null,
      line: chunk.line ?? null,
      score: Number(entry.score.toFixed(4)),
      cos: Number((entry.signals.cos ?? 0).toFixed(3)),
      bm25: Number((entry.signals.bm25 ?? 0).toFixed(3)),
    }
  })
  return { results: rankResults(results, { top }), meta }
}

function mismatch(message, meta) {
  const error = new Error(message)
  error.code = "embedder-mismatch"
  error.meta = meta
  return error
}

export function indexStatus(db) {
  const meta = Object.fromEntries(db.prepare("SELECT key, value FROM meta").all().map((row) => [row.key, row.value]))
  const files = db.prepare("SELECT COUNT(*) AS n FROM files").get().n
  const chunks = db.prepare("SELECT COUNT(*) AS n FROM chunks").get().n
  return { ...meta, files, chunks }
}

/* --------------------------------------------------------------- embedder --- */

/** Cache directory for one repo and one embedder: `<repo-hash>/<model-slug>`. */
export function cacheDirFor(root, model) {
  const rootKey = createHash("sha256").update(root).digest("hex").slice(0, 12)
  const modelKey = String(model).replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80)
  return join(homedir(), ".cache", "related", rootKey, modelKey)
}

/** Model families whose training expects task prefixes. Others use none. */
export function prefixesFor(model) {
  const table = {
    "nomic-embed-text": { docPrefix: "search_document: ", queryPrefix: "search_query: " },
    // Qwen3-Embedding is instruction-aware; its card asks for the instruction on
    // the query side only.
    "qwen3-embedding": {
      docPrefix: "",
      queryPrefix: "Instruct: Given a search query, retrieve relevant passages that answer the query\nQuery: ",
    },
    // EmbeddingGemma ships asymmetric prompts; without them the gap widens.
    embeddinggemma: {
      docPrefix: "title: none | text: ",
      queryPrefix: "task: search result | query: ",
    },
  }
  for (const [family, prefixes] of Object.entries(table)) {
    if (String(model).toLowerCase().includes(family)) return prefixes
  }
  return { docPrefix: "", queryPrefix: "" }
}

/**
 * LM Studio's OpenAI-compatible endpoint.
 *
 * Nomic v1.5 was trained with task prefixes; other families use none. The
 * choice lives here and is recorded in the index so a model swap is visible.
 */
export function httpEmbedder({
  baseURL = "http://127.0.0.1:1234/v1",
  model,
  docPrefix = "",
  queryPrefix = "",
  timeoutMs = 120000,
} = {}) {
  if (!model) throw new Error("an embedding model id is required")
  return {
    id: model,
    docPrefix,
    queryPrefix,
    async embed(texts, kind) {
      const prefix = kind === "query" ? queryPrefix : docPrefix
      const response = await fetch(`${baseURL.replace(/\/$/, "")}/embeddings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, input: texts.map((text) => `${prefix}${text}`) }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => "")
        throw new Error(`embeddings ${response.status}: ${detail.slice(0, 200)}`)
      }
      const payload = await response.json()
      if (!Array.isArray(payload.data)) throw new Error("embeddings response has no data[]")
      return payload.data
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        .map((row) => new Float32Array(row.embedding))
    },
  }
}
