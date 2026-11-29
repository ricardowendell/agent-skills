#!/usr/bin/env node
// check-decision-replay.mjs — freeze and replay the recorded decision answers.
//
// The replay folder holds one manifest and eight recorded payloads. The manifest
// fixes the corpus it replays against, the payload byte limit and the one-retry
// budget, and records the expected outcome for each payload. This CLI validates
// the freeze, hashes the replay tree, rebuilds each frozen question from the
// SPEC-0111 corpus, replays every recorded payload through the frozen validator
// and compares the named outcome with the manifest.
//
// It never writes, never calls a model and never opens a socket. The replay
// adapter is enabled explicitly here; importing it elsewhere does nothing.
//
// Usage:
//   node scripts/check-decision-replay.mjs docs/analysis/semantic-decisions/replay
//
// Exit codes:
//   0  the replay corpus is valid and every outcome matches
//   1  at least one replay error
//   2  usage error or unreadable replay folder

import { createHash } from "node:crypto"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { CONTRACT_VERSION, validateQuestion } from "./lib/decision-contract.mjs"
import { MAX_ATTEMPTS, replay } from "./lib/decision-replay.mjs"

const REPO = resolve(fileURLToPath(new URL("..", import.meta.url)))

const USAGE = `Usage: node scripts/check-decision-replay.mjs <replay-dir>

Validate <replay-dir>/manifest.json and its payloads, replay every recorded
payload through the frozen SPEC-0111 contract and report the named outcome next
to the manifest's expectation. The checker is read-only and offline; the report
is JSON on stdout and a summary is on stderr.

Exit codes:
  0  no errors
  1  at least one error
  2  usage error or malformed replay folder
`

const OUTCOMES = new Set(["validated", "abstained", "error"])

class Malformed extends Error {}

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value)

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch (error) {
    throw new Malformed(`${file}: ${error.message}`)
  }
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

/** The same tree hash the other frozen corpora use: sorted repository paths. */
function treeHash(dir) {
  const lines = filesUnder(dir)
    .map((file) => ({ file, path: relative(REPO, file).split(sep).join("/") }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map(({ file, path }) => `${sha256File(file)}  ${path}\n`)
    .join("")
  return { hash: createHash("sha256").update(lines).digest("hex"), files: lines.split("\n").length - 1 }
}

function finding(payload, rule, message, severity = "error") {
  return { payload: payload ?? null, rule, severity, message }
}

/* ---------------------------------------------------------------- freeze --- */

function validateManifest(manifest, replayDir) {
  const findings = []
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Malformed("the manifest must be a JSON object")
  }
  if (manifest.version !== "1.0.0") {
    findings.push(finding(null, "manifest_invalid", "version must be 1.0.0"))
  }
  if (manifest.contractVersion !== CONTRACT_VERSION) {
    findings.push(finding(null, "manifest_invalid", `contractVersion must be ${CONTRACT_VERSION}`))
  }
  if (typeof manifest.corpus !== "string" || manifest.corpus.length === 0) {
    findings.push(finding(null, "manifest_invalid", "corpus must name the frozen corpus directory"))
  }

  const limits = manifest.limits
  if (!limits || typeof limits !== "object" || Array.isArray(limits)) {
    findings.push(finding(null, "manifest_invalid", "limits must be an object"))
  } else {
    if (!Number.isInteger(limits.maxPayloadBytes) || limits.maxPayloadBytes < 1) {
      findings.push(finding(null, "manifest_invalid", "limits.maxPayloadBytes must be a positive integer"))
    }
    if (!Number.isInteger(limits.maxAttempts) || limits.maxAttempts < 1 || limits.maxAttempts > MAX_ATTEMPTS) {
      findings.push(finding(null, "manifest_invalid", `limits.maxAttempts must be 1-${MAX_ATTEMPTS}`))
    }
  }

  const payloads = manifest.payloads
  if (!Array.isArray(payloads)) {
    findings.push(finding(null, "manifest_invalid", "payloads must be an array"))
    return findings
  }
  if (!Number.isInteger(manifest.expectedPayloadCount)) {
    findings.push(finding(null, "manifest_invalid", "expectedPayloadCount must be fixed"))
  } else if (payloads.length !== manifest.expectedPayloadCount) {
    findings.push(
      finding(null, "payload_count", `${payloads.length} payloads, but the manifest freezes ${manifest.expectedPayloadCount}`),
    )
  }

  const ids = new Set()
  const files = new Set()
  for (const entry of payloads) {
    const id = entry?.id
    if (typeof id !== "string" || id.length === 0) {
      findings.push(finding(null, "manifest_invalid", "every payload entry needs an id"))
      continue
    }
    if (ids.has(id)) findings.push(finding(id, "payload_duplicate", `${id} is declared more than once`))
    ids.add(id)

    // A payload is either a file under payloads/ or an inline recording in this
    // manifest. The frozen file list carries seven payload files, so the eighth
    // shape is recorded inline rather than in a subtree the spec does not declare.
    const hasFile = typeof entry.file === "string"
    const hasInline = isObject(entry.inline)
    if (hasFile === hasInline) {
      findings.push(finding(id, "manifest_invalid", "a payload needs exactly one of file or inline"))
    } else if (hasFile) {
      if (!entry.file.startsWith("payloads/") || !entry.file.endsWith(".json")) {
        findings.push(finding(id, "manifest_invalid", "file must be a payloads/*.json path"))
      } else {
        if (files.has(entry.file)) findings.push(finding(id, "payload_duplicate", `${entry.file} is declared more than once`))
        files.add(entry.file)
        if (!existsSync(join(replayDir, entry.file)) || !statSync(join(replayDir, entry.file)).isFile()) {
          findings.push(finding(id, "payload_missing", `${entry.file} does not exist`))
        }
      }
    } else {
      if (entry.inline.id !== id) findings.push(finding(id, "payload_id", `the inline payload declares id ${JSON.stringify(entry.inline.id)}`))
      if (entry.inline.caseId !== entry.caseId) {
        findings.push(finding(id, "payload_case", `the inline payload declares caseId ${JSON.stringify(entry.inline.caseId)}`))
      }
    }

    if (typeof entry.caseId !== "string" || entry.caseId.length === 0) {
      findings.push(finding(id, "manifest_invalid", "caseId must name a frozen case"))
    }
    if (typeof entry.shape !== "string" || entry.shape.length === 0) {
      findings.push(finding(id, "manifest_invalid", "shape must name the recorded shape"))
    }
    const expected = entry.expected
    if (!expected || typeof expected !== "object" || Array.isArray(expected)) {
      findings.push(finding(id, "manifest_invalid", "expected must be an object"))
    } else if (!OUTCOMES.has(expected.outcome)) {
      findings.push(finding(id, "manifest_invalid", "expected.outcome must be validated, abstained or error"))
    }
  }

  // No payload is dropped and no undeclared file sits in the folder.
  const payloadDir = join(replayDir, "payloads")
  if (existsSync(payloadDir) && statSync(payloadDir).isDirectory()) {
    for (const name of readdirSync(payloadDir)) {
      const path = `payloads/${name}`
      if (!files.has(path)) findings.push(finding(name, "payload_undeclared", `${path} is not in the manifest`))
    }
  }

  return findings
}

/* -------------------------------------------------------------- questions --- */

function loadCorpus(replayDir, manifest) {
  if (typeof manifest.corpus !== "string") throw new Malformed("the manifest does not name a corpus")
  const corpusDir = resolve(replayDir, manifest.corpus)
  if (!existsSync(corpusDir) || !statSync(corpusDir).isDirectory()) {
    throw new Malformed(`${manifest.corpus}: not a corpus directory`)
  }
  const manifestPath = join(corpusDir, "manifest.json")
  if (!existsSync(manifestPath)) throw new Malformed(`${corpusDir}: no corpus manifest.json`)
  const corpus = readJson(manifestPath)

  const caseFor = (id) => {
    const file = join(corpusDir, "cases", `${id}.json`)
    if (!existsSync(file)) return null
    return readJson(file)
  }

  const questionFor = (id) => {
    const record = caseFor(id)
    if (!record) return { error: `${id}: no frozen case record` }
    const family = corpus.families?.[record.family]
    if (!family) return { error: `${id}: ${record.family} is not in the corpus manifest` }

    const question = {
      contractVersion: CONTRACT_VERSION,
      functionId: record.family,
      caseId: record.id,
      questionKind: record.questionKind,
      candidates: record.candidates,
      rubric: family.rubric,
      contextDigest: record.contextDigest,
      contextRef: record.context,
      budget: corpus.budget,
    }
    const checked = validateQuestion(question, {
      corpusCase: { id: record.id, contextDigest: record.contextDigest },
      contextExists: (ref) => {
        const path = resolve(corpusDir, ref)
        return path.startsWith(corpusDir + sep) && existsSync(path) && statSync(path).isFile()
      },
    })
    if (!checked.ok) {
      return { error: `${id}: ${checked.errors.map((error) => `${error.code} ${error.field}`).join(", ")}` }
    }
    return { question: checked.question, record }
  }

  return { dir: corpusDir, questionFor }
}

/* ------------------------------------------------------------------ run ---- */

function readPayload(file, id) {
  const text = readFileSync(file, "utf8")
  try {
    return { payload: JSON.parse(text), parsed: true }
  } catch {
    // A malformed recording is kept as raw data; its id comes from the manifest.
    return { payload: { id, raw: text }, parsed: false }
  }
}

function expectedFields(expected) {
  return ["outcome", "reason", "code", "provider", "attempts", "fallbackUsed"].filter((key) =>
    Object.prototype.hasOwnProperty.call(expected, key),
  )
}

function compare(id, expected, outcome, findings) {
  const actual = {
    outcome: outcome.outcome,
    reason: outcome.reason,
    code: outcome.error?.code ?? null,
    provider: outcome.provider,
    attempts: outcome.attempts,
    fallbackUsed: outcome.fallbackUsed,
  }
  if (!OUTCOMES.has(actual.outcome)) {
    findings.push(finding(id, "outcome_unnamed", `the adapter returned ${JSON.stringify(actual.outcome)}`))
    return
  }
  for (const key of expectedFields(expected)) {
    if (actual[key] !== expected[key]) {
      findings.push(finding(id, "payload_outcome", `expected ${key} ${JSON.stringify(expected[key])}, got ${JSON.stringify(actual[key])}`))
    }
  }
}

function run(target) {
  const replayDir = resolve(target)
  if (!existsSync(replayDir) || !statSync(replayDir).isDirectory()) throw new Malformed(`${replayDir}: not a directory`)

  const manifestPath = join(replayDir, "manifest.json")
  if (!existsSync(manifestPath)) throw new Malformed(`${replayDir}: no manifest.json`)
  const manifest = readJson(manifestPath)

  const findings = validateManifest(manifest, replayDir)
  const corpus = loadCorpus(replayDir, manifest)
  const maxPayloadBytes = manifest.limits?.maxPayloadBytes
  const maxAttempts = manifest.limits?.maxAttempts

  const questions = new Map()
  const rows = []
  for (const entry of manifest.payloads ?? []) {
    const id = entry?.id ?? null
    if (!entry?.caseId) continue

    if (!questions.has(entry.caseId)) questions.set(entry.caseId, corpus.questionFor(entry.caseId))
    const loaded = questions.get(entry.caseId)
    if (loaded.error) {
      findings.push(finding(id, "question_invalid", loaded.error))
      continue
    }

    let payload
    let parsed = true
    let stored = "manifest"
    if (isObject(entry.inline)) {
      payload = entry.inline
    } else {
      const file = join(replayDir, entry.file)
      if (!existsSync(file) || !statSync(file).isFile()) continue
      stored = "file"
      ;({ payload, parsed } = readPayload(file, id))
    }
    if (parsed && payload.id !== id) {
      findings.push(finding(id, "payload_id", `the payload declares id ${JSON.stringify(payload.id)}`))
    }
    if (parsed && payload.caseId !== entry.caseId) {
      findings.push(finding(id, "payload_case", `the payload declares caseId ${JSON.stringify(payload.caseId)}`))
    }

    const outcome = replay(payload, loaded.question, {
      enabled: true,
      maxPayloadBytes,
      maxAttempts,
    })
    if (outcome.payload !== id) {
      findings.push(finding(id, "payload_id", `the adapter reported ${JSON.stringify(outcome.payload)}`))
    }
    compare(id, entry.expected ?? {}, outcome, findings)

    rows.push({
      payload: id,
      caseId: entry.caseId,
      shape: entry.shape,
      stored,
      parsed,
      outcome: outcome.outcome,
      reason: outcome.reason,
      code: outcome.error?.code ?? null,
      provider: outcome.provider,
      attempts: outcome.attempts,
      fallbackUsed: outcome.fallbackUsed,
      retry: outcome.retry,
      selected: outcome.answer?.selected ?? null,
      answer: outcome.answer,
    })
  }

  const tree = treeHash(replayDir)
  return {
    replay: relative(REPO, replayDir).split(sep).join("/"),
    contractVersion: CONTRACT_VERSION,
    replayHash: tree.hash,
    fileCount: tree.files,
    payloadCount: rows.length,
    payloads: rows,
    findings,
    summary: {
      errors: findings.filter((item) => item.severity === "error").length,
      warnings: findings.filter((item) => item.severity === "warning").length,
    },
  }
}

function summaryLines(report) {
  const lines = []
  for (const item of report.findings) {
    lines.push(`  ${item.payload ?? "-"}  ${item.rule} (${item.severity}) — ${item.message}`)
  }
  lines.push(
    `${report.payloadCount} payloads, ${report.fileCount} files, hash ${report.replayHash}, ` +
      `${report.summary.errors} errors, ${report.summary.warnings} warnings`,
  )
  for (const row of report.payloads) {
    const detail = row.outcome === "error" ? row.code : row.outcome === "abstained" ? row.reason : row.selected?.join(",")
    lines.push(`  ${row.payload}: ${row.outcome}${detail ? ` (${detail})` : ""} — attempts ${row.attempts}`)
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
    process.stderr.write(`check-decision-replay: malformed replay: ${error.message}\n`)
    process.exitCode = 2
  } else {
    process.stderr.write(`check-decision-replay: ${error.message}\n`)
    process.exitCode = 2
  }
}
