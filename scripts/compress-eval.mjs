#!/usr/bin/env node
// compress-eval.mjs — does the model beat grep on real failing logs?
//
// Fixtures are produced, not hand-written:
//   node-test        a real `node --test` run with one failing assertion
//   python-unittest  a real `python -m unittest` traceback
//   decoys           200 passing lines, 30 error-looking warnings, one real failure
//   buried           the cause at the top, then 300 lines of progress noise
//   clean            a passing log; the correct answer is no selection
//
// Scored on: was the cause line selected, and how much of the selection was
// relevant. The heuristic is the baseline — if the model cannot beat marker
// lines in reading order, it has no reason to be in the path.
//
// Exits 0 when the comparison ran, 1 on a bad fixture, 2 when the model
// endpoint is unreachable. Not a gate.

import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { buildPrompt, chatSelect, heuristicSelect, selectDigest, toLines } from "./lib/compress.mjs"

const USAGE = `Usage: compress-eval [options]

Options:
  --model <id>       chat model (default: google/gemma-4-e4b)
  --base-url <url>   endpoint (default: http://127.0.0.1:1234/v1)
  --limit <n>        selection budget (default: 15)
  --json             machine output
  -h, --help`

function parseArgs(argv) {
  const options = {
    model: process.env.COMPRESS_MODEL || "google/gemma-4-e4b",
    baseURL: process.env.COMPRESS_BASE_URL || "http://127.0.0.1:1234/v1",
    limit: 15,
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
    if (arg === "--model") options.model = value()
    else if (arg === "--base-url") options.baseURL = value()
    else if (arg === "--limit") options.limit = Number(value())
    else if (arg === "--json") options.json = true
    else if (arg === "-h" || arg === "--help") options.help = true
    else throw new Error(`unknown option ${arg}`)
  }
  return options
}

/* ------------------------------------------------------------- fixtures --- */

const linesOf = (text) => toLines(text)
const causeLines = (lines, patterns) => {
  const found = []
  lines.forEach((line, index) => {
    if (patterns.some((pattern) => pattern.test(line))) found.push(index + 1)
  })
  return found
}

function nodeFixture(root) {
  const dir = join(root, "node")
  mkdirSync(join(dir, "test"), { recursive: true })
  writeFileSync(
    join(dir, "test", "ledger.test.mjs"),
    [
      'import test from "node:test"',
      'import assert from "node:assert/strict"',
      "for (let i = 0; i < 25; i++) test(`case ${i} handles input`, () => assert.equal(i + 1, i + 1))",
      'test("reconciles the ledger", () => assert.equal(1400, 1500))',
      "for (let i = 25; i < 50; i++) test(`case ${i} handles input`, () => assert.equal(i, i))",
      "",
    ].join("\n"),
  )
  const run = spawnSync("node", ["--test"], { cwd: dir, encoding: "utf8", timeout: 60000 })
  const text = `node --test\n${run.stdout ?? ""}${run.stderr ?? ""}`
  const lines = linesOf(text)
  return {
    name: "node-test",
    text,
    causes: causeLines(lines, [/reconciles the ledger/, /AssertionError/, /expected .* equal/]),
  }
}

function pythonFixture(root) {
  const dir = join(root, "python")
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, "sample_test.py"),
    [
      "import unittest",
      "",
      "class Sample(unittest.TestCase):",
      "    def test_ok(self):",
      "        self.assertEqual(1, 1)",
      "",
      "    def test_ledger(self):",
      "        self.assertEqual(1400, 1500)",
      "",
    ].join("\n"),
  )
  const run = spawnSync("python3", ["-m", "unittest", "-v", "sample_test"], { cwd: dir, encoding: "utf8", timeout: 60000 })
  const text = `python -m unittest\n${run.stdout ?? ""}${run.stderr ?? ""}`
  const lines = linesOf(text)
  return {
    name: "python-unittest",
    text,
    causes: causeLines(lines, [/FAIL: test_ledger/, /AssertionError/]),
  }
}

/** Deterministic RNG so the decoy fixture is the same on every run. */
function mulberry32(seed) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function decoyFixture() {
  const random = mulberry32(11)
  const lines = []
  for (let i = 0; i < 150; i++) lines.push(`  PASS  test/case_${i}.test.ts > handles scenario ${i} (${Math.floor(random() * 40 + 2)} ms)`)
  for (let i = 0; i < 30; i++) lines.push(`  ERROR metrics: optional sink ${i} unavailable, retrying`)
  const failLine = lines.push("  FAIL  test/invoice.test.ts > totals the invoice")
  lines.push("")
  const causeLine = lines.push("  AssertionError: expected 120 to equal 150")
  lines.push("    at test/invoice.test.ts:88:11")
  lines.push("")
  for (let i = 0; i < 100; i++) lines.push(`  PASS  test/case_${200 + i}.test.ts > handles scenario ${200 + i} (${Math.floor(random() * 40 + 2)} ms)`)
  lines.push("  ℹ tests 281", "  ℹ pass 280", "  ℹ fail 1")
  return {
    name: "decoys",
    text: lines.join("\n"),
    causes: [failLine, causeLine],
  }
}

function buriedFixture() {
  const lines = []
  for (let i = 0; i < 15; i++) lines.push(`  PASS  test/case_${i}.ts > ok (${i} ms)`)
  const failLine = lines.push("  FAIL  test/export.test.ts > writes the csv header")
  const causeLine = lines.push("  TypeError: Cannot read properties of undefined (reading 'join')")
  lines.push("    at test/export.test.ts:14:9")
  for (let i = 0; i < 300; i++) lines.push(`  PASS  test/case_${100 + i}.ts > ok (${i % 30} ms)`)
  return { name: "buried", text: lines.join("\n"), causes: [failLine, causeLine] }
}

function cleanFixture() {
  const lines = []
  for (let i = 0; i < 200; i++) lines.push(`  PASS  test/case_${i}.ts > ok (${i % 30} ms)`)
  lines.push("  ℹ tests 200", "  ℹ pass 200", "  ℹ fail 0")
  return { name: "clean", text: lines.join("\n"), causes: [] }
}

/* --------------------------------------------------------------- scoring --- */

const CAUSE_WINDOW = 2

function relevance(lines, causes, selected) {
  const relevant = new Set()
  for (const n of causes) {
    for (let i = n - CAUSE_WINDOW; i <= n + CAUSE_WINDOW; i++) relevant.add(i)
  }
  for (let n = 1; n <= lines.length; n++) if (/FAIL|AssertionError|Traceback|Error:|error\[E/.test(lines[n - 1])) relevant.add(n)
  const hits = selected.filter((n) => relevant.has(n)).length
  return selected.length ? hits / selected.length : 1
}

function hits(selected, causes) {
  return causes.some((n) => selected.includes(n))
}

async function evaluate({ fixture, options }) {
  const lines = linesOf(fixture.text)
  const digest = selectDigest(lines)
  const allowed = new Set(digest.rows.map((row) => row.n))
  const prompt = buildPrompt({ rows: digest.rows, total: digest.total, limit: options.limit })
  const heuristic = heuristicSelect(digest.rows, { limit: options.limit })
  const started = Date.now()
  const model = await chatSelect({
    baseURL: options.baseURL,
    model: options.model,
    prompt,
    allowed,
    limit: options.limit,
  })
  const selected = model.ok ? model.lines : []
  return {
    fixture: fixture.name,
    lines: digest.total,
    digest: digest.rows.length,
    causes: fixture.causes,
    model: {
      ok: model.ok,
      reason: model.ok ? "" : model.reason,
      selected,
      hit: model.ok ? hits(selected, fixture.causes) : false,
      relevance: relevance(lines, fixture.causes, selected),
      ms: Date.now() - started,
      attempts: model.attempts,
      why: model.why ?? "",
    },
    heuristic: {
      selected: heuristic,
      hit: hits(heuristic, fixture.causes),
      relevance: relevance(lines, fixture.causes, heuristic),
    },
  }
}

/* ------------------------------------------------------------------ output --- */

function table(rows) {
  const header = ["fixture", "lines", "digest", "model hit", "sel", "rel", "grep hit", "sel", "rel", "ms"]
  const cells = rows.map((row) => [
    row.fixture,
    String(row.lines),
    String(row.digest),
    row.model.hit ? "yes" : "NO",
    String(row.model.selected.length),
    row.model.relevance.toFixed(2),
    row.heuristic.hit ? "yes" : "NO",
    String(row.heuristic.selected.length),
    row.heuristic.relevance.toFixed(2),
    String(row.model.ms),
  ])
  const widths = header.map((label, column) => Math.max(label.length, ...cells.map((row) => row[column].length)))
  const line = (row) => row.map((cell, column) => cell.padEnd(widths[column])).join("  ")
  return [line(header), widths.map((width) => "-".repeat(width)).join("  "), ...cells.map(line)].join("\n")
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    process.stdout.write(`${USAGE}\n`)
    return 0
  }
  const root = mkdtempSync(join(tmpdir(), "compress-eval-"))
  try {
    const fixtures = [nodeFixture(root), pythonFixture(root), decoyFixture(), buriedFixture(), cleanFixture()]
    const rows = []
    for (const fixture of fixtures) {
      process.stderr.write(`measuring ${fixture.name}\n`)
      if (fixture.causes !== undefined && fixture.causes.length === 0 && fixture.name !== "clean") {
        throw new Error(`fixture ${fixture.name} produced no ground-truth line`)
      }
      rows.push(await evaluate({ fixture, options }))
    }

    const withCauses = rows.filter((row) => row.causes.length)
    const modelHits = withCauses.filter((row) => row.model.hit).length
    const grepHits = withCauses.filter((row) => row.heuristic.hit).length
    const modelRel = withCauses.reduce((sum, row) => sum + row.model.relevance, 0) / Math.max(1, withCauses.length)
    const grepRel = withCauses.reduce((sum, row) => sum + row.heuristic.relevance, 0) / Math.max(1, withCauses.length)
    const clean = rows.find((row) => row.fixture === "clean")
    const verdict = {
      model_hits: `${modelHits}/${withCauses.length}`,
      grep_hits: `${grepHits}/${withCauses.length}`,
      model_relevance: Number(modelRel.toFixed(3)),
      grep_relevance: Number(grepRel.toFixed(3)),
      clean_selection: clean ? clean.model.selected.length : null,
      pass:
        modelHits === withCauses.length &&
        modelRel >= grepRel &&
        (!clean || clean.model.selected.length === 0),
    }

    if (options.json) {
      process.stdout.write(`${JSON.stringify({ model: options.model, measured_at: new Date().toISOString(), rows, verdict }, null, 2)}\n`)
    } else {
      process.stdout.write(`${table(rows)}\n\n`)
      process.stdout.write(
        `model ${verdict.model_hits} causes, relevance ${verdict.model_relevance}; ` +
          `grep ${verdict.grep_hits} causes, relevance ${verdict.grep_relevance}; ` +
          `clean log selected ${verdict.clean_selection} lines\n`,
      )
      for (const row of rows) {
        if (!row.model.ok) process.stdout.write(`${row.fixture}: model contract failure — ${row.model.reason}\n`)
      }
      process.stdout.write(verdict.pass ? "verdict: model earns its place\n" : "verdict: model does not beat the marker baseline here\n")
    }
    return 0
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    if (/fetch failed|ECONNREFUSED|timed out|aborted|TimeoutError/i.test(String(error.message))) {
      process.stderr.write("compress-eval: model endpoint unavailable — start LM Studio's server and retry\n")
      process.exit(2)
    }
    process.stderr.write(`compress-eval: ${error.message}\n`)
    process.exit(1)
  })
