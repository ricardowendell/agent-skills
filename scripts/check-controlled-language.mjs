#!/usr/bin/env node
// check-controlled-language.mjs — run the arm validator over a frozen corpus.
//
// Each `arms/*.json` file is one case: the surface path, its source hash, the
// source obligations and the B/C/D arms. The CLI reads the current surface,
// checks the hash, runs the SPEC-0108 comparator on A -> B/C/D, checks profile
// v1 on C, and proves no literal was lost. It never writes, never calls a model
// and never touches the network.
//
// Usage:
//   node scripts/check-controlled-language.mjs docs/analysis/controlled-language
//
// Exit codes:
//   0  no errors (warnings may print)
//   1  at least one error
//   2  usage error or a malformed corpus (no arms directory, unreadable JSON,
//      a case without a surface path)

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import {
  countFindings,
  sha256File,
  validateCase,
} from "./lib/controlled-language.mjs"

const REPO = resolve(fileURLToPath(new URL("..", import.meta.url)))

const USAGE = `Usage: node scripts/check-controlled-language.mjs <corpus-dir>

Validate every case under <corpus-dir>/arms: the surface hash, the B/C/D arms,
the SPEC-0108 obligation comparator, profile v1's mechanical rules on C and the
literal set. Findings are JSON on stdout; a one-screen summary is on stderr. The
corpus is never written and no model or network is involved.

Exit codes:
  0  no errors
  1  at least one error
  2  usage error or malformed corpus
`

class Malformed extends Error {}

function readJson(file) {
  let value
  try {
    value = JSON.parse(readFileSync(file, "utf8"))
  } catch (error) {
    throw new Malformed(`${file}: ${error.message}`)
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Malformed(`${file}: the case must be a JSON object`)
  }
  return value
}

function caseFiles(dir) {
  const arms = join(dir, "arms")
  if (!existsSync(arms) || !statSync(arms).isDirectory()) throw new Malformed(`${dir}: no arms/ directory`)
  const files = readdirSync(arms)
    .filter((name) => name.endsWith(".json"))
    .sort()
  if (files.length === 0) throw new Malformed(`${arms}: no case JSON files`)
  return files.map((name) => join(arms, name))
}

function loadCase(file) {
  const record = readJson(file)
  if (typeof record.surface !== "string" || !record.surface.trim()) {
    throw new Malformed(`${file}: the case has no surface path`)
  }
  const surface = resolve(REPO, record.surface)
  const inside = surface === REPO || surface.startsWith(REPO + sep)
  return { record, surface, inside }
}

function run(corpus) {
  const dir = resolve(corpus)
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Malformed(`${dir}: not a directory`)

  const cases = []
  const seen = new Set()
  for (const file of caseFiles(dir)) {
    const { record, surface, inside } = loadCase(file)
    const findings = []
    let sourceText = ""
    let actualSha256 = null

    if (!inside) {
      findings.push({
        case: record.case ?? null,
        arm: null,
        rule: "surface_outside_repo",
        severity: "error",
        message: `${record.surface} resolves outside the repository`,
      })
    } else if (!existsSync(surface) || !statSync(surface).isFile()) {
      findings.push({
        case: record.case ?? null,
        arm: null,
        rule: "surface_missing",
        severity: "error",
        message: `${record.surface} does not exist`,
      })
    } else {
      sourceText = readFileSync(surface, "utf8")
      actualSha256 = sha256File(surface)
    }

    if (typeof record.case === "string") {
      if (seen.has(record.case)) {
        findings.push({
          case: record.case,
          arm: null,
          rule: "case_duplicate",
          severity: "error",
          message: `${record.case} appears in more than one case file`,
        })
      }
      seen.add(record.case)
    }

    if (actualSha256 !== null) findings.push(...validateCase(record, { sourceText, actualSha256 }))
    cases.push({ file, case: record.case ?? null, findings, counts: countFindings(findings) })
  }

  const all = cases.flatMap((item) => item.findings)
  return {
    corpus: dir,
    cases,
    summary: countFindings(all),
  }
}

function summaryLines(report) {
  const lines = []
  for (const item of report.cases) {
    for (const finding of item.findings) {
      const arm = finding.arm ? ` ${finding.arm}` : ""
      lines.push(`  ${item.case ?? "?"}${arm}  ${finding.rule} (${finding.severity}) — ${finding.message}`)
    }
  }
  const { findings, errors, warnings, byRule } = report.summary
  const rules = Object.entries(byRule)
    .map(([rule, count]) => `${rule} ${count}`)
    .join(", ")
  lines.push(`${report.cases.length} cases, ${findings} findings (${errors} errors, ${warnings} warnings)${rules ? `: ${rules}` : ""}`)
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
  return report.summary.errors > 0 ? 1 : 0
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (error) {
  if (error instanceof Malformed) {
    process.stderr.write(`check-controlled-language: malformed corpus: ${error.message}\n`)
    process.exitCode = 2
  } else {
    process.stderr.write(`check-controlled-language: ${error.message}\n`)
    process.exitCode = 2
  }
}
