#!/usr/bin/env node
// compress.mjs — a failing log in, the lines that name the failure out.
//
// The model never writes the answer: it returns line numbers from a digest and
// this script prints the original lines. That is what makes a 4B model usable
// here — it can be wrong about *which* lines matter without being able to
// fabricate what they say.
//
// Exit: 0 a selection (possibly empty); 1 usage or unreadable input;
// 2 the model answered outside the contract or the endpoint is unusable.

import { readFileSync, readSync } from "node:fs"

import {
  buildPrompt,
  chatSelect,
  heuristicSelect,
  renderSelection,
  selectDigest,
  toLines,
  widen,
} from "./lib/compress.mjs"

const USAGE = `Usage: compress [options] [file|-]

Options:
  --model <id>       chat model in LM Studio (default: google/gemma-4-e4b)
  --base-url <url>   OpenAI-compatible endpoint (default: http://127.0.0.1:1234/v1)
  --limit <n>        most lines to return (default: 15)
  --max-digest <n>   digest budget before context is dropped (default: 900)
  --context <n>      extra neighbouring lines per hit (default: 0)
  --heuristic        skip the model; select failure markers by rule
  --dry-run          show the digest size and prompt head, call nothing
  --json             machine output
  -h, --help

Reads a file, or stdin when the path is "-" or absent and stdin is a pipe.
The model sees a digest: head, tail, and every failure marker with context.
Only numbers from that digest are accepted, and the printed text is the
original line, never the model's words.`

const DEFAULT_MODEL = "google/gemma-4-e4b"
const DEFAULT_BASE = "http://127.0.0.1:1234/v1"
const MAX_BYTES = 8 * 1024 * 1024

/** Set once the CLI parsed its flags, so the catch block names the URL actually tried. */
let endpoint = DEFAULT_BASE

function parseArgs(argv) {
  const options = {
    model: process.env.COMPRESS_MODEL || DEFAULT_MODEL,
    baseURL: process.env.COMPRESS_BASE_URL || DEFAULT_BASE,
    limit: 15,
    maxDigest: 900,
    context: 0,
    heuristic: false,
    dryRun: false,
    json: false,
    help: false,
    file: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const next = argv[++i]
      if (next === undefined) throw new Error(`${arg} needs a value`)
      return next
    }
    if (arg === "--model") options.model = value()
    else if (arg === "--base-url") options.baseURL = value()
    else if (arg === "--limit") options.limit = Number(value())
    else if (arg === "--max-digest") options.maxDigest = Number(value())
    else if (arg === "--context") options.context = Number(value())
    else if (arg === "--heuristic") options.heuristic = true
    else if (arg === "--dry-run") options.dryRun = true
    else if (arg === "--json") options.json = true
    else if (arg === "-h" || arg === "--help") options.help = true
    else if (arg.startsWith("-") && arg !== "-") throw new Error(`unknown option ${arg}`)
    else options.file = arg
  }
  for (const key of ["limit", "maxDigest", "context"]) {
    if (!Number.isInteger(options[key]) || options[key] < 0) throw new Error(`--${key} must be a non-negative integer`)
  }
  if (!options.limit) throw new Error("--limit must be positive")
  return options
}

function readInput(options) {
  if (options.file && options.file !== "-") {
    return { text: readFileSync(options.file, "utf8"), source: options.file }
  }
  if (process.stdin.isTTY) throw new Error("no input: pass a file or pipe a log into stdin")
  const chunks = []
  let bytes = 0
  const buffer = Buffer.alloc(64 * 1024)
  for (;;) {
    let read = 0
    try {
      read = readSync(0, buffer, 0, buffer.length, null)
    } catch {
      break
    }
    if (!read) break
    bytes += read
    if (bytes > MAX_BYTES) throw new Error(`input exceeds ${MAX_BYTES} bytes; narrow it first`)
    chunks.push(Buffer.from(buffer.subarray(0, read)))
  }
  return { text: Buffer.concat(chunks).toString("utf8"), source: "stdin" }
}

async function selectWithModel({ options, prompt, allowed }) {
  const answered = await chatSelect({
    baseURL: options.baseURL,
    model: options.model,
    prompt,
    allowed,
    limit: options.limit,
  })
  if (answered.ok) return answered
  const error = new Error(`model answer rejected twice: ${answered.reason}`)
  error.code = "contract"
  error.raw = answered.raw
  throw error
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    process.stdout.write(`${USAGE}\n`)
    return 0
  }
  endpoint = options.baseURL

  const { text, source } = readInput(options)
  const lines = toLines(text)
  const digest = selectDigest(lines, { maxLines: options.maxDigest })
  const allowed = new Set(digest.rows.map((row) => row.n))
  const prompt = buildPrompt({ rows: digest.rows, total: digest.total, limit: options.limit })

  if (options.dryRun) {
    process.stdout.write(
      `${JSON.stringify(
        {
          source,
          total_lines: digest.total,
          digest_lines: digest.rows.length,
          markers: digest.markers,
          truncated: digest.truncated,
          prompt_chars: prompt.length,
          head: prompt.split("\n").slice(0, 8),
        },
        null,
        2,
      )}\n`,
    )
    return 0
  }

  let selection
  let mode = options.heuristic ? "heuristic" : "model"
  if (options.heuristic) {
    selection = { lines: heuristicSelect(digest.rows, { limit: options.limit }), why: "", ms: 0, attempts: 0 }
  } else {
    selection = await selectWithModel({ options, prompt, allowed })
  }

  const selected = widen(lines, selection.lines, options.context)
  const rendered = renderSelection(lines, selected)
  const header =
    `${mode === "model" ? options.model : "heuristic rules (no model)"}  ` +
    `selected ${selected.length}/${digest.total} lines  ` +
    `digest ${digest.rows.length}${digest.truncated ? " (context dropped)" : ""}` +
    (selection.why ? `  why: ${selection.why}` : "")

  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          mode,
          model: mode === "model" ? options.model : null,
          source,
          total_lines: digest.total,
          digest_lines: digest.rows.length,
          truncated: digest.truncated,
          selection: selected,
          why: selection.why ?? "",
          ms: selection.ms ?? 0,
          attempts: selection.attempts ?? 0,
          lines: selected.map((n) => ({ n, text: lines[n - 1] })),
        },
        null,
        2,
      )}\n`,
    )
    return 0
  }

  process.stderr.write(`${header}\n`)
  if (selected.length) process.stdout.write(`${rendered}\n`)
  else process.stderr.write("no failure marker was selected — the log may be clean\n")
  return 0
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    if (error.code === "contract") {
      process.stderr.write(`compress: ${error.message}\n`)
      if (error.raw) process.stderr.write(`compress: raw answer: ${String(error.raw).slice(0, 500)}\n`)
      process.exit(2)
    }
    if (/fetch failed|ECONNREFUSED|timed out|aborted|TimeoutError/i.test(String(error.message))) {
      process.stderr.write(
        `compress: model endpoint unavailable at ${endpoint} — start LM Studio's server\n`,
      )
      process.exit(2)
    }
    process.stderr.write(`compress: ${error.message}\n`)
    process.exit(1)
  })
