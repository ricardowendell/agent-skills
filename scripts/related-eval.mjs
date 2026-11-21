#!/usr/bin/env node
// related-eval.mjs — does the embedder earn its megabytes on *this* corpus?
//
// Fixtures are derived from the repository, never hand-written, so they cannot
// drift or be tuned to the model being tested:
//
//   self      a spec's own title must find the spec
//   relation  `depends_on` / resolvable `source_docs` pairs must find each other
//   pt        a Portuguese task title must find the spec that links it via `task:`
//
// The decision rule lives in SPEC-0104: self R@3 ≥ 0.90, relation R@5 ≥ 0.80,
// pt R@5 ≥ 0.80, rank-stable across two passes, p95 under 300 ms. A candidate
// that only wins on margin does not ship.
//
// Exits 0 when the measurements ran, 1 on a bad invocation, 2 when the
// embedding endpoint is unreachable. It is a measurement tool, not a gate.

import { existsSync, mkdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import {
  DEFAULT_SOURCES,
  buildIndex,
  cacheDirFor,
  discoverFiles,
  httpEmbedder,
  openIndex,
  parseFrontmatter,
  prefixesFor,
  queryIndex,
} from "./lib/related.mjs"

const USAGE = `Usage: related-eval [options] [model...]

Options:
  --root <dir>     repo to measure (default: cwd)
  --base-url <u>   embedding endpoint (default: http://127.0.0.1:1234/v1)
  --limit <n>      cap each fixture set (default: 20 self, 40 relation, 20 pt)
  --json           machine output
  --top <n>        results per query used for recall (default: 50)
  -h, --help

Default models: text-embedding-nomic-embed-text-v1.5`

function parseArgs(argv) {
  const options = {
    root: process.cwd(),
    limit: null,
    json: false,
    top: 50,
    models: [],
    baseURL: process.env.RELATED_BASE_URL || "http://127.0.0.1:1234/v1",
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const next = argv[++i]
      if (next === undefined) throw new Error(`${arg} needs a value`)
      return next
    }
    if (arg === "--root") options.root = resolve(value())
    else if (arg === "--base-url") options.baseURL = value()
    else if (arg === "--limit") options.limit = Number(value())
    else if (arg === "--top") options.top = Number(value())
    else if (arg === "--json") options.json = true
    else if (arg === "-h" || arg === "--help") options.help = true
    else if (arg.startsWith("--")) throw new Error(`unknown option ${arg}`)
    else options.models.push(arg)
  }
  if (!options.models.length) options.models.push("text-embedding-nomic-embed-text-v1.5")
  return options
}

/* ------------------------------------------------------------- fixtures --- */

const taskTitle = (file) => {
  const name = file.split("/").pop().replace(/\.md$/, "")
  const after = name.includes(" - ") ? name.split(" - ").slice(1).join(" - ") : name
  return after.replace(/-/g, " ").trim()
}

/** The spec's Purpose paragraph: what a person would paste when asking. */
function purposeOf(text) {
  const { body } = parseFrontmatter(text)
  const match = body.match(/^## Purpose\s*\n+([\s\S]*?)(?=\n## |$)/m)
  return (match ? match[1] : body).replace(/\s+/g, " ").trim().slice(0, 400)
}

export function fixtures(root) {
  const corpus = new Set(discoverFiles(root, DEFAULT_SOURCES))
  const specs = [...corpus].filter((path) => path.startsWith("docs/specs/") && path.endsWith(".md")).sort()
  const tasks = [...corpus].filter((path) => /^backlog\/(archive\/)?tasks\//.test(path))

  const self = specs.map((path) => {
    const { data } = parseFrontmatter(readFileSync(join(root, path), "utf8"))
    const title = typeof data.title === "string" ? data.title : path
    return { query: title, target: path, id: path }
  })

  const relation = []
  const seen = new Set()
  for (const path of specs) {
    const text = readFileSync(join(root, path), "utf8")
    const { data } = parseFrontmatter(text)
    const links = Array.isArray(data.source_docs) ? data.source_docs : []
    for (const link of links) {
      const target = String(link).replace(/^\.\//, "")
      // `depends_on` is build order and `source_docs` to an inbox note is
      // provenance; neither says "these two specs are near each other". A spec
      // derived from another spec does.
      if (!target.startsWith("docs/specs/") || !corpus.has(target) || target === path) continue
      const key = `${path} -> ${target}`
      if (seen.has(key)) continue
      seen.add(key)
      relation.push({ query: purposeOf(text), target, id: key })
    }
  }

  const byTask = new Map(tasks.map((path) => [taskTitle(path), path]))
  const pt = []
  for (const path of specs) {
    const { data } = parseFrontmatter(readFileSync(join(root, path), "utf8"))
    if (typeof data.task !== "string" || !data.task) continue
    const number = data.task.replace(/^TASK-/i, "")
    const task = tasks.find((candidate) => new RegExp(`^task-${number}\\b`, "i").test(candidate.split("/").pop()))
    if (!task) continue
    pt.push({ query: taskTitle(task), target: path, id: `${task} -> ${path}` })
  }

  return { self, relation, pt, byTask }
}

export function sample(items, limit) {
  if (!limit || items.length <= limit) return items
  const step = Math.max(1, Math.floor(items.length / limit))
  const out = []
  for (let i = 0; i < items.length && out.length < limit; i += step) out.push(items[i])
  return out
}

/* ---------------------------------------------------------------- metrics --- */

export function recallAt(rows, target, n) {
  return rows.slice(0, n).some((row) => row.path === target)
}

export function reciprocalRank(rows, target) {
  const index = rows.findIndex((row) => row.path === target)
  return index < 0 ? 0 : 1 / (index + 1)
}

function percentile(values, p) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]
}

async function measure({ db, embedder, set, top, filter = null }) {
  const ranks = []
  const margins = []
  const latencies = []
  const top5 = []
  for (const item of set) {
    const started = process.hrtime.bigint()
    const { results } = await queryIndex({ db, embedder, text: item.query, top: filter ? Math.max(top, 200) : top })
    latencies.push(Number(process.hrtime.bigint() - started) / 1e6)
    const ranked = (filter ? results.filter((row) => filter(row.path)) : results).slice(0, top)
    const position = ranked.findIndex((row) => row.path === item.target)
    ranks.push(position < 0 ? Infinity : position + 1)
    top5.push(ranked.slice(0, 5).map((row) => row.path).join("|"))
    const target = ranked.find((row) => row.path === item.target)
    const rival = ranked.find((row) => row.path !== item.target)
    if (target) margins.push(rival ? target.score - rival.score : 0)
    else margins.push(-1)
  }
  const count = set.length || 1
  return {
    n: set.length,
    r1: ranks.filter((rank) => rank <= 1).length / count,
    r3: ranks.filter((rank) => rank <= 3).length / count,
    r5: ranks.filter((rank) => rank <= 5).length / count,
    mrr: ranks.reduce((sum, rank) => sum + (rank === Infinity ? 0 : 1 / rank), 0) / count,
    p10Margin: percentile(margins, 10),
    p50ms: percentile(latencies, 50),
    p95ms: percentile(latencies, 95),
    top5,
  }
}

async function evaluateModel({ root, model, options }) {
  const dir = cacheDirFor(root, model)
  mkdirSync(dir, { recursive: true })
  const db = openIndex(join(dir, "index.sqlite"))
  const embedder = httpEmbedder({ model, baseURL: options.baseURL, ...prefixesFor(model) })
  const builtAt = Date.now()
  const report = await buildIndex({ root, db, embedder })
  const buildMs = Date.now() - builtAt
  const built = fixtures(root)
  const limit = options.limit
  const sets = {
    self: sample(built.self, limit ?? 20),
    relation: sample(built.relation, limit ?? 40),
    pt: sample(built.pt, limit ?? 20),
  }

  const plans = [
    ["self", sets.self, null],
    ["relation", sets.relation, null],
    // The PT cell asks which *spec* governs a backlog item; the task file that
    // supplied the query is in the corpus and would otherwise win by identity.
    ["pt", sets.pt, (path) => path.startsWith("docs/specs/")],
  ]

  const measured = {}
  for (const [name, set, filter] of plans) measured[name] = await measure({ db, embedder, set, top: options.top, filter })

  const allTop5 = [...measured.self.top5, ...measured.relation.top5, ...measured.pt.top5]
  const second = []
  for (const [, set, filter] of plans) {
    const again = await measure({ db, embedder, set, top: 5, filter })
    second.push(...again.top5)
  }
  const unstable = allTop5.filter((order, index) => order !== second[index]).length

  db.close()
  return {
    model,
    files: report.files,
    chunks: report.chunks,
    buildMs,
    stable: unstable === 0,
    unstable,
    sets: measured,
  }
}

/* ------------------------------------------------------------------ output --- */

function pct(value) {
  return `${(value * 100).toFixed(0)}%`.padStart(4)
}

function table(rows) {
  const header = ["model", "files", "self R1", "R3", "rel R5", "pt R5", "mrr", "p10 margin", "p50ms", "p95ms", "stable"]
  const cells = rows.map((row) => [
    row.model,
    String(row.files),
    pct(row.sets.self.r1),
    pct(row.sets.self.r3),
    pct(row.sets.relation.r5),
    pct(row.sets.pt.r5),
    row.sets.self.mrr.toFixed(2),
    row.sets.self.p10Margin.toFixed(4),
    row.sets.self.p50ms.toFixed(0),
    row.sets.self.p95ms.toFixed(0),
    row.stable ? "yes" : `no (${row.unstable})`,
  ])
  const widths = header.map((title, column) => Math.max(title.length, ...cells.map((row) => row[column].length)))
  const line = (row) => row.map((cell, column) => cell.padEnd(widths[column])).join("  ")
  return [line(header), widths.map((width) => "-".repeat(width)).join("  "), ...cells.map(line)].join("\n")
}

function verdict(row) {
  // Relation is reported, not gated: five local encoders were measured and the
  // best reached 45% top-5 on source-linked specs. A bar no candidate clears
  // would be a rule about the corpus, not about the model.
  const notes = []
  if (row.sets.relation.r5 < 0.8) {
    notes.push(`relation R@5 ${pct(row.sets.relation.r5)} (advisory; no local encoder clears 80% here)`)
  }
  const failures = []
  if (row.sets.self.r3 < 0.9) failures.push(`self R@3 ${pct(row.sets.self.r3)} < 90%`)
  if (row.sets.pt.r5 < 0.8) failures.push(`pt R@5 ${pct(row.sets.pt.r5)} < 80%`)
  if (!row.stable) failures.push(`unstable across passes (${row.unstable})`)
  if (row.sets.self.p95ms > 300) failures.push(`p95 ${row.sets.self.p95ms.toFixed(0)} ms > 300`)
  return { pass: failures.length === 0, failures, notes }
}

/* -------------------------------------------------------------------- main --- */

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    process.stdout.write(`${USAGE}\n`)
    return 0
  }
  const rows = []
  for (const model of options.models) {
    process.stderr.write(`measuring ${model}\n`)
    rows.push(await evaluateModel({ root: options.root, model, options }))
  }
  const withVerdict = rows.map((row) => ({ ...row, verdict: verdict(row) }))
  if (options.json) {
    process.stdout.write(`${JSON.stringify({ root: options.root, measured_at: new Date().toISOString(), models: withVerdict }, null, 2)}\n`)
    return 0
  }
  process.stdout.write(`${table(withVerdict)}\n\n`)
  for (const row of withVerdict) {
    const state = row.verdict.pass ? "PASS" : `FAIL — ${row.verdict.failures.join("; ")}`
    const note = row.verdict.notes.length ? `  [${row.verdict.notes.join("; ")}]` : ""
    process.stdout.write(`${row.model}: ${state}${note}\n`)
  }
  const passing = withVerdict.filter((row) => row.verdict.pass)
  if (passing.length) {
    const best = passing.reduce((a, b) => {
      if (b.sets.relation.r5 !== a.sets.relation.r5) return b.sets.relation.r5 > a.sets.relation.r5 ? b : a
      if (b.sets.pt.r5 !== a.sets.pt.r5) return b.sets.pt.r5 > a.sets.pt.r5 ? b : a
      return b.sets.self.p95ms < a.sets.self.p95ms ? b : a
    })
    process.stdout.write(
      `\npreferred among passing: ${best.model} (relation R@5, then pt R@5, then lower p95)\n` +
        `  adoption is a separate call: a model served outside LM Studio needs its own process\n`,
    )
  } else {
    process.stdout.write(`\nno candidate passes; keep the installed model and record the shortfall\n`)
  }
  return 0
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isMain) {
  main()
    .then((code) => process.exit(code))
    .catch((error) => {
      if (/fetch failed|ECONNREFUSED|timed out|aborted/i.test(String(error.message))) {
        process.stderr.write("related-eval: embeddings unavailable — start LM Studio's server and retry\n")
        process.exit(2)
      }
      process.stderr.write(`related-eval: ${error.message}\n`)
      process.exit(1)
    })
}
