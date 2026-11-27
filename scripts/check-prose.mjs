#!/usr/bin/env node
// check-prose.mjs — run the obligation comparator over a fixture corpus.
//
// Each fixture directory carries `source.md`, `candidate.md` and the two
// obligation-record files. The checker validates the records, compares source
// with candidate and prints every finding with its rule, severity and spans.
// The answer key is not read here: the runner compares findings with the key
// after this command emits, so the checker cannot be tuned to the key.
//
// Read-only and offline: no write path, no `--fix`, no network, no model.
//
// Usage:
//   node scripts/check-prose.mjs docs/analysis/prose-corpus
//
// Exit codes:
//   0  no findings
//   1  at least one finding
//   2  usage error or a malformed corpus (a missing file, unreadable JSON, a
//      records file that is not an array)

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { compareFixture, summarize } from "./lib/prose.mjs"

const RECORD_FILES = ["source.md", "candidate.md", "source.obligations.json", "candidate.obligations.json"]

const USAGE = `Usage: node scripts/check-prose.mjs <corpus-dir>

Compare every fixture's source and candidate obligation records. Findings are
JSON on stdout; a one-screen summary is printed on stderr. The corpus is never
written and no model or network is involved.

Exit codes:
  0  no findings
  1  at least one finding
  2  usage error or malformed corpus
`

class Malformed extends Error {}

function readRecords(file) {
  let value
  try {
    value = JSON.parse(readFileSync(file, "utf8"))
  } catch (error) {
    throw new Malformed(`${file}: ${error.message}`)
  }
  if (!Array.isArray(value)) throw new Malformed(`${file}: the records must be a JSON array`)
  return value
}

function readDocument(file) {
  try {
    return readFileSync(file, "utf8")
  } catch (error) {
    throw new Malformed(`${file}: ${error.message}`)
  }
}

function fixtureNames(dir) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    throw new Malformed(`${dir}: ${error.message}`)
  }
  const names = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort()
  if (names.length === 0) throw new Malformed(`${dir}: no fixture directories`)
  return names
}

function loadFixture(dir, name) {
  const base = join(dir, name)
  for (const file of RECORD_FILES) {
    if (!existsSync(join(base, file))) throw new Malformed(`${name}: missing ${file}`)
  }
  const sourceText = readDocument(join(base, "source.md"))
  const candidateText = readDocument(join(base, "candidate.md"))
  return {
    name,
    source: {
      file: "source.md",
      lines: sourceText.split("\n"),
      records: readRecords(join(base, "source.obligations.json")),
    },
    candidate: {
      file: "candidate.md",
      lines: candidateText.split("\n"),
      records: readRecords(join(base, "candidate.obligations.json")),
    },
  }
}

function run(corpus) {
  const dir = resolve(corpus)
  // The corpus root carries its fixtures under `fixtures/`; a bare directory of
  // fixtures is accepted too, so a test can run a subset without a copy.
  const nests = join(dir, "fixtures")
  const fixturesDir = existsSync(nests) && statSync(nests).isDirectory() ? nests : dir
  const fixtures = []
  for (const name of fixtureNames(fixturesDir)) {
    const findings = compareFixture(loadFixture(fixturesDir, name))
    fixtures.push({ name, findings, counts: summarize(findings) })
  }
  const all = fixtures.flatMap((fixture) => fixture.findings)
  return { corpus: dir, fixtures, summary: summarize(all) }
}

function summaryLines(report) {
  const lines = []
  for (const fixture of report.fixtures) {
    for (const finding of fixture.findings) {
      const id = finding.id ? ` ${finding.id}` : ""
      lines.push(`  ${fixture.name}  ${finding.rule} (${finding.severity})${id}`)
    }
  }
  const { findings, critical, advisory, abstain } = report.summary
  const fixtures = report.fixtures.length
  lines.push(
    `${fixtures} fixtures, ${findings} findings (${critical} critical, ${advisory} advisory, ${abstain} abstain)`,
  )
  return lines.join("\n")
}

function main(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(USAGE)
    return 0
  }
  const positional = argv.filter((arg) => !arg.startsWith("-"))
  if (positional.length !== 1 || positional.length !== argv.length) {
    process.stderr.write(USAGE)
    return 2
  }

  const report = run(positional[0])
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  process.stderr.write(`${summaryLines(report)}\n`)
  return report.summary.findings > 0 ? 1 : 0
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (error) {
  if (error instanceof Malformed) {
    process.stderr.write(`check-prose: malformed corpus: ${error.message}\n`)
    process.exitCode = 2
  } else {
    process.stderr.write(`check-prose: ${error.message}\n`)
    process.exitCode = 2
  }
}
