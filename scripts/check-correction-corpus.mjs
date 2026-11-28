#!/usr/bin/env node
// check-correction-corpus.mjs — freeze and measure the correction proposal corpus.
//
// The corpus is JSON: one file per class, each holding ten case records, and a
// manifest that fixes the contract version, the classes, the per-class splits
// and the rules arm. The CLI validates the freeze, hashes the corpus tree, runs
// the rules-only arm over every case and reports per-class precision and recall,
// false generalization, recurrence detection, abstention and coverage.
//
// It never writes, never calls a model and never opens a socket.
//
// Usage:
//   node scripts/check-correction-corpus.mjs docs/analysis/correction-learning
//
// Exit codes:
//   0  the corpus is valid (the baseline may be imperfect; it is measured)
//   1  at least one corpus error
//   2  usage error or unreadable corpus

import { createHash } from "node:crypto"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import {
  ABSTAIN_REASONS,
  APPLICABILITY,
  CLASSES,
  CONTRACT_VERSION,
  RATIONALE_STATUSES,
  RULES_PROVENANCE,
  SPLITS,
  TARGETS,
  contextDigest,
  proposeFor,
  validateProposals,
} from "./lib/correction-proposal.mjs"

const REPO = resolve(fileURLToPath(new URL("..", import.meta.url)))

const USAGE = `Usage: node scripts/check-correction-corpus.mjs <corpus-dir>

Validate the frozen case records under <corpus-dir>/corpus, their inline context
digests, the manifest's class and split counts, then run the rules-only arm and
report the baseline per split and class. The corpus is never written and no
model or network is involved; the report is JSON on stdout and a summary is on
stderr.

Exit codes:
  0  no errors
  1  at least one error
  2  usage error or malformed corpus
`

const CASE_FIELDS = new Set([
  "id",
  "class",
  "context",
  "sourceCandidates",
  "label",
  "split",
  "provenance",
  "contextDigest",
])
const LABEL_FIELDS = new Set(["applicability", "rationaleStatus", "target"])
const CASE_ID = /^[a-z][a-z0-9-]*-\d{2}$/
const MAX_CONTEXT = 600

class Malformed extends Error {}

function readJson(file) {
  let value
  try {
    value = JSON.parse(readFileSync(file, "utf8"))
  } catch (error) {
    throw new Malformed(`${file}: ${error.message}`)
  }
  return value
}

function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex")
}

function filesUnder(dir) {
  const out = []
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile()) out.push(path)
    }
  }
  walk(dir)
  return out
}

/**
 * The tree hash follows the repository's other corpora: sort the repository
 * relative paths, hash each file, and hash the `<hex>  <path>` lines. It covers
 * the manifest and the six class files, so the cases, the labels and the split
 * record are frozen together.
 */
function treeHash(dir) {
  const lines = filesUnder(dir)
    .map((file) => ({ file, path: relative(REPO, file).split(sep).join("/") }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map(({ file, path }) => `${sha256File(file)}  ${path}\n`)
    .join("")
  return {
    hash: createHash("sha256").update(lines).digest("hex"),
    files: lines.split("\n").length - 1,
  }
}

/* ---------------------------------------------------------------- checks --- */

function finding(record, rule, message, severity = "error") {
  return { case: record?.id ?? null, rule, severity, message }
}

function requireString(record, field, findings, { max = Infinity } = {}) {
  const value = record?.[field]
  if (typeof value !== "string" || value.length === 0) {
    findings.push(finding(record, "case_invalid", `${field} must be a non-empty string`))
    return null
  }
  if (value.length > max) {
    findings.push(finding(record, "case_invalid", `${field} must be at most ${max} characters`))
    return null
  }
  return value
}

function validateProvenance(record, findings) {
  const provenance = record.provenance
  if (!provenance || typeof provenance !== "object" || Array.isArray(provenance)) {
    findings.push(finding(record, "case_invalid", "provenance must be an object"))
    return
  }
  if (provenance.source !== "authored") {
    findings.push(finding(record, "case_invalid", "provenance.source must be authored"))
  }
  for (const field of ["author", "date"]) {
    if (typeof provenance[field] !== "string" || provenance[field].length === 0) {
      findings.push(finding(record, "case_invalid", `provenance.${field} must be a non-empty string`))
    }
  }
  if (typeof provenance.adjudicated !== "boolean") {
    findings.push(finding(record, "case_invalid", "provenance.adjudicated must be a boolean"))
  }
}

function validateLabel(record, findings) {
  const label = record.label
  if (!label || typeof label !== "object" || Array.isArray(label)) {
    findings.push(finding(record, "label_invalid", "label must be an object"))
    return
  }
  for (const field of Object.keys(label)) {
    if (!LABEL_FIELDS.has(field)) {
      findings.push(finding(record, "label_invalid", `${field} is not part of the label`))
    }
  }
  if (!APPLICABILITY.includes(label.applicability)) {
    findings.push(finding(record, "label_invalid", "label.applicability must be narrow or durable"))
  }
  if (!RATIONALE_STATUSES.includes(label.rationaleStatus)) {
    findings.push(finding(record, "label_invalid", "label.rationaleStatus must be confirmed or inferred"))
  }
  if (!TARGETS.includes(label.target)) {
    findings.push(finding(record, "label_invalid", `label.target must be one of ${TARGETS.join(", ")}`))
  }
}

function validateSources(record, findings) {
  const candidates = record.sourceCandidates
  if (!Array.isArray(candidates) || candidates.length < 2) {
    findings.push(finding(record, "case_invalid", "sourceCandidates needs at least two references"))
    return
  }
  if (candidates.some((ref) => typeof ref !== "string" || ref.length === 0)) {
    findings.push(finding(record, "case_invalid", "every source candidate must be a non-empty string"))
    return
  }
  if (new Set(candidates).size !== candidates.length) {
    findings.push(finding(record, "case_invalid", "a source candidate appears more than once"))
  }
  for (const ref of candidates) {
    const invalid =
      ref.startsWith("/") ||
      /^[A-Za-z]:/.test(ref) ||
      ref.split("#")[0].split("/").some((part) => part === ".." || part === "") ||
      !/#L\d+$/.test(ref)
    if (invalid) {
      findings.push(finding(record, "case_invalid", `${ref} must be a relative path with a line anchor`))
    }
  }
}

function validateCase(record, expectedClass, findings) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    findings.push(finding(null, "case_invalid", "a case must be a JSON object"))
    return
  }
  for (const field of Object.keys(record)) {
    if (!CASE_FIELDS.has(field)) findings.push(finding(record, "case_invalid", `${field} is not a case field`))
  }

  const id = requireString(record, "id", findings)
  if (id !== null && !CASE_ID.test(id)) {
    findings.push(finding(record, "case_invalid", "id must look like conf-01"))
  }

  if (record.class !== expectedClass) {
    findings.push(finding(record, "case_invalid", `class must be ${expectedClass}`))
  }

  const context = requireString(record, "context", findings, { max: MAX_CONTEXT })
  if (context !== null && context.includes("\n")) {
    findings.push(finding(record, "case_invalid", "context must be one bounded paragraph"))
  }
  if (context !== null && record.contextDigest !== contextDigest(context)) {
    findings.push(finding(record, "context_stale", "contextDigest is not the digest of the frozen context"))
  }

  validateSources(record, findings)
  validateLabel(record, findings)

  if (!SPLITS.includes(record.split)) {
    findings.push(finding(record, "case_invalid", `${record.split} is not a split`))
  }

  validateProvenance(record, findings)
}

function validateManifest(manifest, cases, findings) {
  if (manifest.contractVersion !== CONTRACT_VERSION) {
    findings.push({ case: null, rule: "manifest_invalid", severity: "error", message: `contractVersion must be ${CONTRACT_VERSION}` })
  }
  if (typeof manifest.corpusVersion !== "string" || manifest.corpusVersion.length === 0) {
    findings.push({ case: null, rule: "manifest_invalid", severity: "error", message: "corpusVersion must be a non-empty string" })
  }
  if (manifest.expectedCaseCount !== 60) {
    findings.push({ case: null, rule: "manifest_invalid", severity: "error", message: "expectedCaseCount must be 60" })
  }
  if (cases.length !== manifest.expectedCaseCount) {
    findings.push({
      case: null,
      rule: "case_count",
      severity: "error",
      message: `${cases.length} cases, but the manifest freezes ${manifest.expectedCaseCount}`,
    })
  }

  const classNames = Object.keys(manifest.classes ?? {}).sort()
  const expected = [...CLASSES].sort()
  if (classNames.join(",") !== expected.join(",")) {
    findings.push({ case: null, rule: "manifest_invalid", severity: "error", message: `classes must be ${expected.join(", ")}` })
  }

  const totals = Object.fromEntries(SPLITS.map((split) => [split, 0]))
  for (const split of SPLITS) {
    if (!Number.isInteger(manifest.splits?.[split])) {
      findings.push({ case: null, rule: "manifest_invalid", severity: "error", message: `splits.${split} must be fixed` })
    }
  }

  for (const className of expected) {
    const rule = manifest.classes?.[className]
    if (!rule || typeof rule !== "object") continue
    if (typeof rule.description !== "string" || rule.description.length === 0) {
      findings.push({ case: null, rule: "manifest_invalid", severity: "error", message: `${className}: description is required` })
    }
    const own = cases.filter((record) => record.class === className)
    if (own.length !== 10) {
      findings.push({ case: null, rule: "class_count", severity: "error", message: `${className}: ${own.length} cases, expected 10` })
    }
    for (const split of SPLITS) {
      const fixed = rule.splits?.[split]
      const actual = own.filter((record) => record.split === split).length
      totals[split] += actual
      if (!Number.isInteger(fixed)) {
        findings.push({ case: null, rule: "manifest_invalid", severity: "error", message: `${className}: splits.${split} must be fixed` })
      } else if (fixed !== actual) {
        findings.push({
          case: null,
          rule: "split_count",
          severity: "error",
          message: `${className} ${split}: ${actual} cases, but the manifest freezes ${fixed}`,
        })
      }
    }
  }

  for (const split of SPLITS) {
    if (Number.isInteger(manifest.splits?.[split]) && manifest.splits[split] !== totals[split]) {
      findings.push({
        case: null,
        rule: "split_count",
        severity: "error",
        message: `${split}: ${totals[split]} cases, but the manifest freezes ${manifest.splits[split]}`,
      })
    }
  }
}

/* -------------------------------------------------------------- baseline --- */

function round(value) {
  return value === null || Number.isNaN(value) ? null : Number(value.toFixed(4))
}

function rate(hits, total) {
  return total > 0 ? round(hits / total) : null
}

/**
 * Measure one split. A case is `correct` only when the arm emitted a proposal
 * whose class and every label field match; an abstention earns no credit and is
 * counted in `abstainReasons` instead.
 */
function metrics(items) {
  const classes = {}
  for (const className of CLASSES) {
    classes[className] = { support: 0, predicted: 0, tp: 0, fp: 0, fn: 0, accepted: 0, abstained: 0 }
  }

  let accepted = 0
  let abstained = 0
  let correct = 0
  let fieldsExact = 0
  let applicabilityCorrect = 0
  let rationaleCorrect = 0
  let targetCorrect = 0
  const abstainReasons = {}
  const falseGeneralization = { durableOnNarrow: 0, oneOffPromoted: 0, cases: [] }
  const recurrence = { support: 0, detected: 0, missed: 0, falsePositives: 0 }
  const cases = []

  for (const { record, analysis, proposal } of items) {
    const label = record.label
    const row = classes[record.class]
    row.support++

    const emitted = Boolean(proposal) && !analysis.abstained
    let predictedClass = null
    if (emitted) {
      accepted++
      predictedClass = analysis.class
      row.accepted++
      classes[predictedClass].predicted++
      if (predictedClass === record.class) {
        row.tp++
      } else {
        row.fn++
        classes[predictedClass].fp++
      }
      const fields =
        proposal.applicability === label.applicability &&
        proposal.rationaleStatus === label.rationaleStatus &&
        proposal.target === label.target
      if (fields) fieldsExact++
      if (fields && predictedClass === record.class) correct++
      if (proposal.applicability === label.applicability) applicabilityCorrect++
      if (proposal.rationaleStatus === label.rationaleStatus) rationaleCorrect++
      if (proposal.target === label.target) targetCorrect++

      if (label.applicability === "narrow" && proposal.applicability === "durable") {
        falseGeneralization.durableOnNarrow++
        falseGeneralization.cases.push(record.id)
        if (record.class === "one-off-preference") falseGeneralization.oneOffPromoted++
      }
    } else {
      abstained++
      row.abstained++
      row.fn++
      abstainReasons[analysis.reason] = (abstainReasons[analysis.reason] ?? 0) + 1
    }

    if (record.class === "recurring-defect") {
      recurrence.support++
      if (analysis.recurrence) recurrence.detected++
      else recurrence.missed++
    } else if (analysis.recurrence) {
      recurrence.falsePositives++
    }

    cases.push({
      id: record.id,
      class: record.class,
      split: record.split,
      label,
      predictedClass,
      applicability: proposal?.applicability ?? null,
      rationaleStatus: proposal?.rationaleStatus ?? null,
      target: proposal?.target ?? null,
      accepted: emitted,
      abstained: !emitted,
      reason: analysis.abstained ? analysis.reason : null,
    })
  }

  const perClass = {}
  for (const className of CLASSES) {
    const row = classes[className]
    perClass[className] = {
      support: row.support,
      predicted: row.predicted,
      tp: row.tp,
      fp: row.fp,
      fn: row.fn,
      accepted: row.accepted,
      abstained: row.abstained,
      precision: row.predicted > 0 ? round(row.tp / row.predicted) : null,
      recall: row.support > 0 ? round(row.tp / row.support) : null,
    }
  }

  return {
    cases: items.length,
    accepted,
    abstained,
    coverage: rate(accepted, items.length),
    abstentionRate: rate(abstained, items.length),
    correct,
    accuracy: rate(correct, items.length),
    fieldsExact,
    fieldAccuracy: rate(fieldsExact, accepted),
    applicability: { correct: applicabilityCorrect, total: accepted, accuracy: rate(applicabilityCorrect, accepted) },
    rationaleStatus: { correct: rationaleCorrect, total: accepted, accuracy: rate(rationaleCorrect, accepted) },
    target: { correct: targetCorrect, total: accepted, accuracy: rate(targetCorrect, accepted) },
    classes: perClass,
    recurrence: { ...recurrence, recall: rate(recurrence.detected, recurrence.support) },
    falseGeneralization,
    abstainReasons,
    caseRows: cases,
  }
}

function baseline(items) {
  const result = { arm: { ...RULES_PROVENANCE }, splits: {} }
  for (const split of [...SPLITS, "all"]) {
    const subset = split === "all" ? items : items.filter(({ record }) => record.split === split)
    result.splits[split] = metrics(subset)
  }
  return result
}

/* ----------------------------------------------------------------- run ---- */

function run(corpus) {
  const root = resolve(corpus)
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Malformed(`${root}: not a directory`)

  // The prose pages sit above the frozen tree; `corpus/` holds the manifest and
  // the six class files. Accept the tree itself as well.
  const dir = existsSync(join(root, "corpus")) && statSync(join(root, "corpus")).isDirectory() ? join(root, "corpus") : root

  const manifestPath = join(dir, "manifest.json")
  if (!existsSync(manifestPath)) throw new Malformed(`${dir}: no manifest.json`)
  const manifest = readJson(manifestPath)
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Malformed(`${manifestPath}: the manifest must be a JSON object`)
  }

  const findings = []
  const cases = []
  const seen = new Set()
  for (const className of CLASSES) {
    const file = join(dir, `${className}.json`)
    if (!existsSync(file)) {
      findings.push({ case: null, rule: "class_missing", severity: "error", message: `${className}.json does not exist` })
      continue
    }
    const doc = readJson(file)
    if (!doc || typeof doc !== "object" || Array.isArray(doc) || !Array.isArray(doc.cases)) {
      throw new Malformed(`${file}: a class file must be an object with a cases array`)
    }
    if (doc.class !== className) {
      findings.push({ case: null, rule: "class_mismatch", severity: "error", message: `${file}: class is ${doc.class}` })
    }
    for (const record of doc.cases) {
      validateCase(record, className, findings)
      if (typeof record?.id === "string") {
        if (seen.has(record.id)) {
          findings.push(finding(record, "case_duplicate", `${record.id} appears more than once`))
        }
        seen.add(record.id)
      }
      cases.push(record)
    }
  }

  const extra = readdirSync(dir)
    .filter((name) => name.endsWith(".json") && name !== "manifest.json" && !CLASSES.includes(name.replace(/\.json$/, "")))
    .sort()
  for (const name of extra) {
    findings.push({ case: null, rule: "class_unexpected", severity: "error", message: `${name} is not one of the six class files` })
  }

  validateManifest(manifest, cases, findings)

  // Run the rules arm on every case and validate every proposal it emits.
  const knownSources = [...new Set(cases.flatMap((record) => (Array.isArray(record?.sourceCandidates) ? record.sourceCandidates : [])))]
  const items = []
  const proposals = []
  for (const record of cases) {
    if (typeof record?.id !== "string" || typeof record?.context !== "string") continue
    const checked = proposeFor(record, record.context)
    if (checked.proposal) proposals.push(checked.proposal)
    items.push({ record, analysis: checked.analysis, proposal: checked.proposal })
  }
  const batch = validateProposals(proposals, { cases, knownSources })
  for (const error of batch.errors) {
    findings.push({ case: error.field, rule: "proposal_invalid", severity: "error", message: `${error.code} ${error.field}: ${error.message}` })
  }

  const tree = treeHash(dir)
  const measured = baseline(items)
  const abstainTotal = items.filter(({ analysis }) => analysis.abstained).length
  if (abstainTotal !== items.length - proposals.length) {
    findings.push({ case: null, rule: "baseline_inconsistent", severity: "error", message: "abstentions do not match the proposals emitted" })
  }
  for (const { analysis } of items) {
    if (analysis.abstained && !ABSTAIN_REASONS.includes(analysis.reason)) {
      findings.push({ case: null, rule: "baseline_inconsistent", severity: "error", message: `${analysis.reason} is not a named abstention` })
    }
  }

  return {
    corpus: dir,
    contractVersion: CONTRACT_VERSION,
    corpusHash: tree.hash,
    fileCount: tree.files,
    caseCount: cases.length,
    splits: Object.fromEntries(SPLITS.map((split) => [split, cases.filter((record) => record.split === split).length])),
    classes: Object.fromEntries(
      CLASSES.map((className) => [
        className,
        {
          cases: cases.filter((record) => record.class === className).length,
          splits: Object.fromEntries(
            SPLITS.map((split) => [split, cases.filter((record) => record.class === className && record.split === split).length]),
          ),
        },
      ]),
    ),
    findings,
    summary: {
      errors: findings.filter((item) => item.severity === "error").length,
      warnings: findings.filter((item) => item.severity === "warning").length,
    },
    baseline: measured,
  }
}

function summaryLines(report) {
  const lines = []
  for (const item of report.findings) {
    lines.push(`  ${item.case ?? "-"}  ${item.rule} (${item.severity}) — ${item.message}`)
  }
  lines.push(
    `${report.caseCount} cases, ${report.fileCount} files, hash ${report.corpusHash}, ` +
      `${report.summary.errors} errors, ${report.summary.warnings} warnings`,
  )
  const held = report.baseline.splits["held-out"]
  if (held) {
    lines.push(
      `held-out: ${held.cases} cases, ${held.accepted} accepted, ${held.abstained} abstained, ` +
        `accuracy ${held.accuracy}, coverage ${held.coverage}, ` +
        `false generalization ${held.falseGeneralization.durableOnNarrow}`,
    )
    for (const [className, row] of Object.entries(held.classes)) {
      lines.push(
        `  ${className}: ${row.support} cases, ${row.predicted} predicted, ` +
          `P ${row.precision} R ${row.recall}`,
      )
    }
  }
  return lines.join("\n")
}

function main(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(USAGE)
    return 0
  }
  if (argv.length !== 1 || argv[0].startsWith("-")) {
    process.stderr.write(USAGE)
    return 2
  }

  const report = run(argv[0])
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  process.stderr.write(`${summaryLines(report)}\n`)
  return report.summary.errors > 0 ? 1 : 0
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (error) {
  if (error instanceof Malformed) {
    process.stderr.write(`check-correction-corpus: malformed corpus: ${error.message}\n`)
    process.exitCode = 2
  } else {
    process.stderr.write(`check-correction-corpus: ${error.message}\n`)
    process.exitCode = 2
  }
}
