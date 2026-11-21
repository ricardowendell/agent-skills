#!/usr/bin/env node
// related.mjs — "does this already exist?" for a repo's own documents.
//
// Advisory, read-only and offline: the corpus is embedded by a local model on
// 127.0.0.1 and nothing leaves the machine. Exit codes are the contract:
//   0  a ranked list (possibly empty) was produced
//   1  usage, unreadable corpus, or stale under --strict
//   2  the embedding endpoint or the index is unusable
//
// See docs/specs/active/SPEC-0104-related-work-index.md.

import { existsSync, mkdirSync, rmSync } from "node:fs"
import { join, resolve } from "node:path"

import {
  DEFAULT_SOURCES,
  buildIndex,
  cacheDirFor,
  httpEmbedder,
  indexStatus,
  openIndex,
  prefixesFor,
  queryIndex,
  staleFiles,
} from "./lib/related.mjs"

const USAGE = `Usage: related [options] <query...>
       related --status
       related --rebuild [-- <query...>]

Rank this repo's specs, inbox notes, tasks and skills against a sentence.
Advisory only: it never fails a hook or a build.

Options:
  --root <dir>       repo to index (default: cwd)
  --model <id>       embedding model id served by LM Studio
  --base-url <url>   OpenAI-compatible endpoint (default: http://127.0.0.1:1234/v1)
  --top <n>          results to print (default: 5)
  --sources <list>   comma-separated globs, replacing the defaults
  --refresh          re-embed changed files before querying
  --rebuild          drop the index and build it again
  --status           print index metadata, counts and drift
  --no-lexical       cosine only; skip the BM25 signal
  --strict           treat a stale index as an error
  --json             machine output
  -h, --help         this text

Exit: 0 ok, 1 usage/corpus/stale, 2 embedder or index unusable.`

const DEFAULT_MODEL = "text-embedding-nomic-embed-text-v1.5@q8_0"

function parseArgs(argv) {
  const options = {
    root: process.cwd(),
    model: process.env.RELATED_MODEL || DEFAULT_MODEL,
    baseURL: process.env.RELATED_BASE_URL || "http://127.0.0.1:1234/v1",
    top: 5,
    sources: null,
    refresh: false,
    rebuild: false,
    status: false,
    lexical: true,
    strict: false,
    json: false,
    help: false,
    query: [],
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const next = argv[++i]
      if (next === undefined) throw new Error(`${arg} needs a value`)
      return next
    }
    if (arg === "--root") options.root = value()
    else if (arg === "--model") options.model = value()
    else if (arg === "--base-url") options.baseURL = value()
    else if (arg === "--top") options.top = Number(value())
    else if (arg === "--sources") options.sources = value().split(",").map((s) => s.trim()).filter(Boolean)
    else if (arg === "--refresh") options.refresh = true
    else if (arg === "--rebuild") options.rebuild = true
    else if (arg === "--status") options.status = true
    else if (arg === "--no-lexical") options.lexical = false
    else if (arg === "--strict") options.strict = true
    else if (arg === "--json") options.json = true
    else if (arg === "-h" || arg === "--help") options.help = true
    else if (arg.startsWith("--")) throw new Error(`unknown option ${arg}`)
    else options.query.push(arg)
  }
  if (!Number.isInteger(options.top) || options.top < 1) throw new Error("--top must be a positive integer")
  options.root = resolve(options.root)
  return options
}

function cacheDir(root, model) {
  return cacheDirFor(root, model)
}


function human(rows) {
  if (!rows.length) return "no matches"
  const width = Math.max(...rows.map((row) => `${row.path}:${row.line ?? 1}`.length))
  return rows
    .map((row) => {
      const where = `${row.path}:${row.line ?? 1}`.padEnd(width)
      const flags = [row.status && `[${row.status}]`, row.task].filter(Boolean).join(" ")
      return `${row.score.toFixed(4)}  cos ${row.cos.toFixed(3)}  bm25 ${row.bm25.toFixed(2)}  ${where}  ${row.heading ?? ""}${flags ? `  ${flags}` : ""}`
    })
    .join("\n")
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    process.stdout.write(`${USAGE}\n`)
    return 0
  }

  const sources = options.sources ?? DEFAULT_SOURCES
  const dir = cacheDir(options.root, options.model)
  const dbPath = join(dir, "index.sqlite")

  if (options.rebuild && existsSync(dir)) rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })

  const db = openIndex(dbPath)
  const embedder = httpEmbedder({ baseURL: options.baseURL, model: options.model, ...prefixesFor(options.model) })

  try {
    if (options.status) {
      const status = indexStatus(db)
      if (!status.embedder_id) {
        process.stderr.write(`related: no index at ${dbPath} — run related --refresh "<text>"\n`)
        return 1
      }
      const stale = staleFiles(options.root, db, sources)
      const payload = {
        root: options.root,
        db: dbPath,
        ...status,
        stale: { changed: stale.changed.length, removed: stale.removed.length },
      }
      process.stdout.write(`${options.json ? JSON.stringify(payload, null, 2) : Object.entries(payload).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join("\n")}\n`)
      if (options.strict && (stale.changed.length || stale.removed.length)) return 1
      return 0
    }

    const query = options.query.join(" ").trim()
    if (!query) throw new Error("a query is required (or use --status)")

    const built = options.rebuild || options.refresh || !existsSync(dbPath) || !indexStatus(db).embedder_id
    if (built) {
      const report = await buildIndex({ root: options.root, db, embedder, sources, force: options.rebuild })
      process.stderr.write(
        `indexed ${report.files} files (${report.added} new, ${report.updated} updated, ${report.removed} removed; ${report.embedded} chunks)\n`,
      )
    }

    const stale = staleFiles(options.root, db, sources)
    if (stale.changed.length || stale.removed.length) {
      process.stderr.write(
        `warn: index is stale (${stale.changed.length} changed, ${stale.removed.length} removed) — run with --refresh\n`,
      )
      if (options.strict) return 1
    }

    const { results, meta } = await queryIndex({ db, embedder, text: query, top: options.top, lexical: options.lexical })
    if (!meta.embedder_id) {
      process.stderr.write("related: the index is empty — check --root and --sources\n")
      return 1
    }

    if (options.json) {
      process.stdout.write(
        `${JSON.stringify(
          {
            query,
            model: options.model,
            index: { built_at: meta.built_at, embedder_id: meta.embedder_id, head: meta.head || null },
            results,
          },
          null,
          2,
        )}\n`,
      )
    } else {
      process.stdout.write(`${human(results)}\n`)
    }
    return 0
  } finally {
    db.close()
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    if (error.code === "embedder-mismatch") {
      process.stderr.write(`related: ${error.message}\nrebuild it with --rebuild\n`)
      process.exit(2)
    }
    if (error.code === "ERR_INVALID_ARG_TYPE" || error.code === undefined) {
      // Network failures arrive as TypeError/AbortError with no code.
      if (/fetch failed|timed out|ECONNREFUSED|aborted/i.test(String(error.message))) {
        process.stderr.write(
          `related: embeddings unavailable at ${process.env.RELATED_BASE_URL || "http://127.0.0.1:1234/v1"} — start LM Studio's server (lms server start) and load the embedding model\n`,
        )
        process.exit(2)
      }
    }
    process.stderr.write(`related: ${error.message}\n`)
    process.exit(1)
  })
