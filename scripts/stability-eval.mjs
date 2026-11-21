#!/usr/bin/env node
// stability-eval.mjs — same input, many runs: stable answer, or only a cache?
//
// Two conditions per input:
//   identical  the exact same prompt, repeated — what the CLI does in practice
//   nonce      a per-call token in the system message, defeating prompt-prefix
//              caching so the model actually samples again
//
// A tool that answers identically only when cached is not deterministic; it is
// lucky. This measures the difference.
//
// Exits 0 when the measurement ran, 1 on a bad invocation, 2 when the endpoint
// is unreachable. Not a gate.

import { randomUUID } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { classify, prepareNote } from "./lib/classify.mjs"
import { buildPrompt, chatSelect, selectDigest, toLines } from "./lib/compress.mjs"
import { buriedFixture, decoyFixture, nodeFixture } from "./lib/compress-fixtures.mjs"

const USAGE = `Usage: stability-eval [options]

Options:
  --runs <n>         runs per input per condition (default: 5)
  --target <t>       compress | classify | both (default: both)
  --model <id>       chat model (default: google/gemma-4-e4b)
  --base-url <url>   endpoint (default: http://127.0.0.1:1234/v1)
  --json             machine output
  -h, --help`

function parseArgs(argv) {
  const options = {
    runs: 5,
    target: "both",
    model: process.env.STABILITY_MODEL || "google/gemma-4-e4b",
    baseURL: process.env.STABILITY_BASE_URL || "http://127.0.0.1:1234/v1",
    json: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const next = argv[++i]
      if (next === undefined) throw new Error(`${arg} needs a value`)
      return next
    }
    if (arg === "--runs") options.runs = Number(value())
    else if (arg === "--target") options.target = value()
    else if (arg === "--model") options.model = value()
    else if (arg === "--base-url") options.baseURL = value()
    else if (arg === "--json") options.json = true
    else if (arg === "-h" || arg === "--help") options.help = true
    else throw new Error(`unknown option ${arg}`)
  }
  if (!Number.isInteger(options.runs) || options.runs < 2) throw new Error("--runs must be at least 2")
  if (!["compress", "classify", "both"].includes(options.target)) throw new Error("--target must be compress, classify or both")
  return options
}

const NOTE_IDS = [
  "2026-05-10-interromper-otimizacao-infinita",
  "2026-05-11-decisao-modos-do-dia",
  "2026-11-03-egm-para-agent-skills",
  "2026-05-13-horizontes-coisas-maiores-sem-projeto",
  "2026-05-11-topbar-reference-5-estados",
]

function loadNotes() {
  const labelsPath = new URL("./lib/classify-labels.json", import.meta.url).pathname
  const labels = JSON.parse(readFileSync(labelsPath, "utf8"))
  const notes = []
  for (const id of NOTE_IDS) {
    const entry = labels.entries.find((row) => row.id === id)
    if (!entry || !existsSync(entry.path)) continue
    notes.push({ id, text: prepareNote(readFileSync(entry.path, "utf8")) })
  }
  return notes
}

/** Modal share of a list of signatures. */
function agreement(signatures) {
  const counts = new Map()
  for (const signature of signatures) counts.set(signature, (counts.get(signature) ?? 0) + 1)
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1])
  return {
    agreement: ranked[0][1] / signatures.length,
    unique: counts.size,
    dominant: ranked[0][0],
    counts: Object.fromEntries(ranked),
  }
}

async function measureCompress({ options, fixture, condition }) {
  const lines = toLines(fixture.text)
  const digest = selectDigest(lines)
  const allowed = new Set(digest.rows.map((row) => row.n))
  const prompt = buildPrompt({ rows: digest.rows, total: digest.total, limit: 15 })
  const signatures = []
  let failures = 0
  for (let run = 0; run < options.runs; run++) {
    const nonce = condition === "nonce" ? `n:${randomUUID().slice(0, 8)}` : ""
    const answer = await chatSelect({
      baseURL: options.baseURL,
      model: options.model,
      prompt,
      allowed,
      limit: 15,
      nonce,
    })
    if (!answer.ok) {
      failures++
      signatures.push(`!contract:${answer.reason}`)
      continue
    }
    signatures.push(answer.lines.join(","))
  }
  return { target: "compress", id: fixture.name, condition, failures, ...agreement(signatures) }
}

async function measureClassify({ options, note, condition }) {
  const signatures = []
  const registers = []
  const mixed = []
  let failures = 0
  for (let run = 0; run < options.runs; run++) {
    const nonce = condition === "nonce" ? `n:${randomUUID().slice(0, 8)}` : ""
    const answer = await classify({
      baseURL: options.baseURL,
      model: options.model,
      text: note.text,
      variant: "v2",
      nonce,
    })
    if (!answer.ok) {
      failures++
      signatures.push(`!contract:${answer.reason}`)
      continue
    }
    signatures.push(`${answer.register}|${answer.mixed}|${answer.destinations.join("+")}`)
    registers.push(answer.register)
    mixed.push(answer.mixed)
  }
  return {
    target: "classify",
    id: note.id,
    condition,
    failures,
    ...agreement(signatures),
    registerAgreement: registers.length ? agreement(registers).agreement : 0,
    mixedAgreement: mixed.length ? agreement(mixed).agreement : 0,
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    process.stdout.write(`${USAGE}\n`)
    return 0
  }

  const rows = []
  const root = mkdtempSync(join(tmpdir(), "stability-eval-"))
  try {
    if (options.target !== "classify") {
      for (const fixture of [nodeFixture(root), decoyFixture(), buriedFixture()]) {
        for (const condition of ["identical", "nonce"]) {
          process.stderr.write(`compress ${fixture.name} ${condition}\n`)
          rows.push(await measureCompress({ options, fixture, condition }))
        }
      }
    }
    if (options.target !== "compress") {
      for (const note of loadNotes()) {
        for (const condition of ["identical", "nonce"]) {
          process.stderr.write(`classify ${note.id} ${condition}\n`)
          rows.push(await measureClassify({ options, note, condition }))
        }
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }

  const summary = (target, condition) => {
    const selected = rows.filter((row) => row.target === target && row.condition === condition)
    return selected.length ? selected.reduce((sum, row) => sum + row.agreement, 0) / selected.length : null
  }
  const verdict = {
    compress_identical: summary("compress", "identical"),
    compress_nonce: summary("compress", "nonce"),
    classify_identical: summary("classify", "identical"),
    classify_nonce: summary("classify", "nonce"),
    failures: rows.reduce((sum, row) => sum + row.failures, 0),
  }

  if (options.json) {
    process.stdout.write(`${JSON.stringify({ model: options.model, runs: options.runs, measured_at: new Date().toISOString(), rows, verdict }, null, 2)}\n`)
    return 0
  }

  const header = ["target", "input", "condition", "runs", "agree", "unique", "reg", "mixed", "fail"]
  const cells = rows.map((row) => [
    row.target,
    row.id,
    row.condition,
    String(options.runs),
    `${Math.round(row.agreement * 100)}%`,
    String(row.unique),
    row.registerAgreement === undefined ? "-" : `${Math.round(row.registerAgreement * 100)}%`,
    row.mixedAgreement === undefined ? "-" : `${Math.round(row.mixedAgreement * 100)}%`,
    String(row.failures),
  ])
  const widths = header.map((label, column) => Math.max(label.length, ...cells.map((row) => row[column].length)))
  const line = (row) => row.map((cell, column) => cell.padEnd(widths[column])).join("  ")
  process.stdout.write(`${[line(header), widths.map((w) => "-".repeat(w)).join("  "), ...cells.map(line)].join("\n")}\n\n`)
  const fmt = (value) => (value === null ? "n/a" : `${Math.round(value * 100)}%`)
  process.stdout.write(`modal agreement — compress: identical ${fmt(verdict.compress_identical)}, nonce ${fmt(verdict.compress_nonce)}\n`)
  process.stdout.write(`modal agreement — classify: identical ${fmt(verdict.classify_identical)}, nonce ${fmt(verdict.classify_nonce)}\n`)
  process.stdout.write(`contract failures: ${verdict.failures}\n`)
  const drift = [verdict.compress_identical, verdict.classify_identical].some((value) => value !== null && value < 1)
  process.stdout.write(
    drift
      ? "verdict: the answer moves between identical runs; determinism needs a cache or an answer key\n"
      : "verdict: identical prompts are stable; check the nonce columns before claiming determinism in general\n",
  )
  return 0
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    if (/fetch failed|ECONNREFUSED|timed out|aborted|TimeoutError/i.test(String(error.message))) {
      process.stderr.write("stability-eval: model endpoint unavailable — start LM Studio's server and retry\n")
      process.exit(2)
    }
    process.stderr.write(`stability-eval: ${error.message}\n`)
    process.exit(1)
  })
