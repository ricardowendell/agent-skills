#!/usr/bin/env node
// deviant-eval.mjs — the inputs the happy path does not see.
//
//   truncated   the assertion is cut off mid-message
//   timeout     a Jest-style timeout: no FAIL/Error/Traceback marker at all
//   giant-line  one 200 KB line (a JSON error payload) with no newlines
//   empty       an empty file
//
// For each: is the cause in the digest the model sees, and does the model
// select it? Prints a per-case report so a fix can be measured against the
// failure it closes.

import { buildPrompt, chatSelect, selectDigest, toLines } from "./lib/compress.mjs"
import { timeoutFixture } from "./lib/compress-fixtures.mjs"

const MAX_DIGEST = 900

function truncatedCase() {
  const lines = []
  for (let i = 0; i < 40; i++) lines.push(`  PASS  test/case_${i}.ts > ok (${i} ms)`)
  const causeLine = lines.push("  FAIL  test/ledger.test.ts > reconciles the ledger")
  lines.push("  AssertionError: expected 1400 to equal")
  return { name: "truncated", text: lines.join("\n"), causes: [causeLine] }
}

function giantCase() {
  const payload = JSON.stringify({ error: "ECONNRESET", detail: "x".repeat(200_000), stack: ["a", "b"] })
  const lines = []
  for (let i = 0; i < 40; i++) lines.push(`  PASS  test/case_${i}.ts > ok (${i} ms)`)
  const causeLine = lines.push(`  ERROR  upload failed: ${payload}`)
  for (let i = 0; i < 40; i++) lines.push(`  PASS  test/case_${100 + i}.ts > ok (${i} ms)`)
  return { name: "giant-line", text: lines.join("\n"), causes: [causeLine] }
}

function emptyCase() {
  return { name: "empty", text: "", causes: [] }
}

async function run({ name, text, causes }, options) {
  const lines = toLines(text)
  const digest = selectDigest(lines, { maxLines: MAX_DIGEST })
  const allowed = new Set(digest.rows.map((row) => row.n))
  const prompt = buildPrompt({ rows: digest.rows, total: digest.total, limit: 15 })
  const causeInDigest = causes.length ? causes.every((n) => allowed.has(n)) : true
  const answer = await chatSelect({
    baseURL: options.baseURL,
    model: options.model,
    prompt,
    allowed,
    limit: 15,
  })
  const selected = answer.ok ? answer.lines : []
  return {
    name,
    total: digest.total,
    digestLines: digest.rows.length,
    promptChars: prompt.length,
    causeInDigest,
    ok: answer.ok,
    selected,
    hit: causes.length ? causes.some((n) => selected.includes(n)) : selected.length === 0,
    reason: answer.ok ? "" : answer.reason,
  }
}

async function main() {
  const options = { baseURL: "http://127.0.0.1:1234/v1", model: "google/gemma-4-e4b" }
  const cases = [truncatedCase(), timeoutFixture(), giantCase(), emptyCase()]
  const rows = []
  for (const item of cases) {
    process.stderr.write(`measuring ${item.name}\n`)
    rows.push(await run(item, options))
  }
  const header = ["case", "lines", "digest", "prompt chars", "cause in digest", "selected", "hit"]
  const cells = rows.map((row) => [
    row.name,
    String(row.total),
    String(row.digestLines),
    String(row.promptChars),
    row.causeInDigest ? "yes" : "NO",
    row.ok ? String(row.selected.length) : `contract: ${row.reason.slice(0, 40)}`,
    row.hit ? "yes" : "NO",
  ])
  const widths = header.map((label, column) => Math.max(label.length, ...cells.map((row) => row[column].length)))
  const line = (row) => row.map((cell, column) => cell.padEnd(widths[column])).join("  ")
  process.stdout.write(`${[line(header), widths.map((w) => "-".repeat(w)).join("  "), ...cells.map(line)].join("\n")}\n`)
  return 0
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    if (/fetch failed|ECONNREFUSED|timed out|aborted/i.test(String(error.message))) {
      process.stderr.write("deviant-eval: model endpoint unavailable\n")
      process.exit(2)
    }
    process.stderr.write(`deviant-eval: ${error.message}\n`)
    process.exit(1)
  })
