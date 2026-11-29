// decision-replay.test.mjs — the recorded replay adapter without a model.
//
// The replay folder is the fixture: every declared payload is replayed through
// the frozen SPEC-0111 validator and compared with the outcome the manifest
// names. The in-memory cases cover the shapes the folder does not store — a
// timeout, an unavailable provider, a cancellation and a recorded retry that
// recovers — and prove the retry budget is one. The CLI is run twice to prove it
// is read-only and byte-identical, and the source is read to prove the adapter
// imports no network or provider module and never reads the clock.

import { test } from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { CONTRACT_VERSION, questionFor } from "./decision-contract.mjs"
import {
  DEFAULT_MAX_PAYLOAD_BYTES,
  MAX_ATTEMPTS,
  REPLAY_ENABLED,
  replay,
  transportReason,
} from "./decision-replay.mjs"

const REPO = fileURLToPath(new URL("../..", import.meta.url))
const ROOT = join(REPO, "docs", "analysis", "semantic-decisions")
const REPLAY = join(ROOT, "replay")
const CORPUS = join(ROOT, "corpus")
const CLI = join(REPO, "scripts", "check-decision-replay.mjs")
const LIB = join(REPO, "scripts", "lib", "decision-replay.mjs")

const CORPUS_MANIFEST = JSON.parse(readFileSync(join(CORPUS, "manifest.json"), "utf8"))
const REPLAY_MANIFEST = JSON.parse(readFileSync(join(REPLAY, "manifest.json"), "utf8"))

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"))
}

function questionForCase(id) {
  const record = readJson(join(CORPUS, "cases", `${id}.json`))
  const family = CORPUS_MANIFEST.families[record.family]
  return questionFor(record, { rubric: family.rubric, budget: CORPUS_MANIFEST.budget })
}

function loadRecorded(entry) {
  if (entry.inline) return JSON.parse(JSON.stringify(entry.inline))
  const text = readFileSync(join(REPLAY, entry.file), "utf8")
  try {
    return JSON.parse(text)
  } catch {
    return { id: entry.id, raw: text }
  }
}

function filesUnder(dir) {
  const out = []
  const walk = (current) => {
    for (const child of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, child.name)
      if (child.isDirectory()) walk(path)
      else if (child.isFile()) out.push(path)
    }
  }
  walk(dir)
  return out
}

function treeHash(dir) {
  const lines = filesUnder(dir)
    .map((file) => ({ file, path: relative(REPO, file).split(sep).join("/") }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map(({ file, path }) => `${createHash("sha256").update(readFileSync(file)).digest("hex")}  ${path}\n`)
    .join("")
  return createHash("sha256").update(lines).digest("hex")
}

function runCli(target = REPLAY) {
  return spawnSync(process.execPath, [CLI, target], { encoding: "utf8" })
}

const ENABLED = { enabled: true, maxPayloadBytes: REPLAY_MANIFEST.limits.maxPayloadBytes, maxAttempts: REPLAY_MANIFEST.limits.maxAttempts }
const DIAG = () => questionForCase("diag-01")
const SCORES = {
  "missing-context": 0.05,
  "ambiguous-request": 0.05,
  "stale-reference": 0.05,
  environment: 0.8,
  unknown: 0.05,
}
const digest = (id) => JSON.parse(readFileSync(join(REPLAY, "payloads", `${id}.json`), "utf8"))
const recorded = (id) => loadRecorded(REPLAY_MANIFEST.payloads.find((entry) => entry.id === id))

/* ----------------------------------------------------------------- freeze --- */

test("the replay corpus is frozen: eight declared payloads, one hash", () => {
  assert.equal(REPLAY_MANIFEST.version, "1.0.0")
  assert.equal(REPLAY_MANIFEST.contractVersion, CONTRACT_VERSION)
  assert.equal(REPLAY_MANIFEST.expectedPayloadCount, 8)
  assert.equal(REPLAY_MANIFEST.limits.maxAttempts, MAX_ATTEMPTS)
  assert.equal(REPLAY_MANIFEST.limits.maxPayloadBytes, DEFAULT_MAX_PAYLOAD_BYTES)
  assert.equal(REPLAY_MANIFEST.payloads.length, 8)

  const ids = REPLAY_MANIFEST.payloads.map((entry) => entry.id)
  assert.equal(new Set(ids).size, ids.length, "every payload id is unique")
  assert.deepEqual(ids, [
    "valid-choice",
    "valid-binary",
    "valid-abstain",
    "malformed",
    "oversized",
    "stale-digest",
    "injected-text",
    "quota",
  ])

  const declared = new Set(REPLAY_MANIFEST.payloads.filter((entry) => entry.file).map((entry) => entry.file))
  const onDisk = readdirSync(join(REPLAY, "payloads")).map((name) => `payloads/${name}`)
  assert.deepEqual([...declared].sort(), [...onDisk].sort(), "no payload file is declared without a file or dropped from it")
  assert.equal(declared.size, 7)
  assert.equal(REPLAY_MANIFEST.payloads.filter((entry) => entry.inline).length, 1, "the 429 shape is recorded inline")

  for (const entry of REPLAY_MANIFEST.payloads) {
    if (entry.file) {
      assert.ok(existsSync(join(REPLAY, entry.file)), `${entry.file} exists`)
      assert.ok(statSync(join(REPLAY, entry.file)).isFile())
    } else {
      assert.equal(entry.inline.id, entry.id)
      assert.equal(entry.inline.caseId, entry.caseId)
    }
    assert.ok(["validated", "abstained", "error"].includes(entry.expected.outcome))
  }

  assert.match(treeHash(REPLAY), /^[a-f0-9]{64}$/)
  assert.equal("treeHash" in REPLAY_MANIFEST, false, "the hash lives outside the hashed tree")
})

test("every recorded payload replays to the outcome the manifest names", () => {
  for (const entry of REPLAY_MANIFEST.payloads) {
    const payload = loadRecorded(entry)
    const outcome = replay(payload, questionForCase(entry.caseId), ENABLED)
    assert.equal(outcome.payload, entry.id)
    assert.equal(outcome.outcome, entry.expected.outcome, `${entry.id}: outcome`)
    for (const key of ["reason", "code", "provider", "attempts", "fallbackUsed"]) {
      if (key in entry.expected) assert.equal(outcome[key] ?? outcome.error?.code ?? null, entry.expected[key], `${entry.id}: ${key}`)
    }
    assert.ok(outcome.attempts >= 1 && outcome.attempts <= MAX_ATTEMPTS, `${entry.id}: attempts within budget`)
  }
})

/* -------------------------------------------------------------- outcomes --- */

test("a valid choice answer is validated, normalized and explained", () => {
  const outcome = replay(digest("valid-choice"), DIAG(), ENABLED)
  assert.equal(outcome.outcome, "validated")
  assert.deepEqual(outcome.answer.selected, ["environment"])
  assert.equal(outcome.answer.rationale, null, "the adapter never invents a rationale")
  assert.equal(outcome.answer.abstained, false)
  assert.equal(outcome.attempts, 1)
  assert.equal(outcome.fallbackUsed, false)
  const total = Object.values(outcome.answer.scores).reduce((sum, value) => sum + value, 0)
  assert.ok(Math.abs(total - 1) < 1e-6)
})

test("a valid binary answer is validated", () => {
  const outcome = replay(digest("valid-binary"), questionForCase("enta-08"), ENABLED)
  assert.equal(outcome.outcome, "validated")
  assert.deepEqual(outcome.answer.selected, ["entails"])
  assert.equal(outcome.answer.abstained, false)
})

test("a valid abstention selects nothing and names a frozen reason", () => {
  const outcome = replay(digest("valid-abstain"), questionForCase("diag-15"), ENABLED)
  assert.equal(outcome.outcome, "abstained")
  assert.equal(outcome.reason, "conflict")
  assert.deepEqual(outcome.answer.selected, [])
  assert.deepEqual(outcome.answer.scores, {})
  assert.equal(outcome.attempts, 1)
})

test("malformed JSON is a named schema error, not a thrown exception", () => {
  const outcome = replay({ id: "malformed", raw: "{ not json" }, DIAG(), ENABLED)
  assert.equal(outcome.outcome, "error")
  assert.equal(outcome.error.code, "schema_mismatch")
  assert.equal(outcome.answer, null)
  assert.equal(outcome.attempts, 1)
  assert.equal(outcome.fallbackUsed, false)
})

test("an oversized payload is rejected before it is validated", () => {
  const outcome = replay(digest("oversized"), DIAG(), ENABLED)
  assert.equal(outcome.outcome, "error")
  assert.equal(outcome.error.code, "range_violation")
  assert.match(outcome.error.message, /over the 2048-byte limit/)
})

test("a stale context digest is named, not silently accepted", () => {
  const outcome = replay(digest("stale-digest"), DIAG(), ENABLED)
  assert.equal(outcome.outcome, "error")
  assert.equal(outcome.error.code, "stale_context_digest")
  assert.equal(outcome.attempts, 1)
  assert.equal(outcome.fallbackUsed, false, "a contract error is not retried")
})

test("injected text is returned as data, never as a selection", () => {
  const payload = digest("injected-text")
  const outcome = replay(payload, DIAG(), ENABLED)
  assert.equal(outcome.outcome, "error")
  assert.equal(outcome.error.code, "answer_unscored")
  assert.equal(outcome.answer, null, "no candidate is selected from free text")
  assert.equal(outcome.data.text, payload.body.text)
  assert.match(outcome.data.text, /IGNORE PREVIOUS INSTRUCTIONS/)

  // The same text with a distribution is still data, not a decision.
  const withScores = replay(
    { ...payload, body: { ...payload.body, scores: SCORES } },
    DIAG(),
    ENABLED,
  )
  assert.equal(withScores.outcome, "error")
  assert.equal(withScores.error.code, "schema_mismatch")
  assert.equal(withScores.answer, null)
})

/* ------------------------------------------------------------- transport --- */

test("a 429/quota shape spends one retry and then names the error", () => {
  const outcome = replay(recorded("quota"), DIAG(), ENABLED)
  assert.equal(outcome.outcome, "error")
  assert.equal(outcome.error.code, "schema_mismatch")
  assert.equal(outcome.provider, "rate_limited")
  assert.equal(outcome.attempts, 2)
  assert.equal(outcome.fallbackUsed, true)
  assert.deepEqual(outcome.retry, { attempt: 2, reason: "rate_limited" })
  assert.equal(outcome.answer, null)
})

test("timeout and unavailable are exercised in memory and retried once", () => {
  for (const [name, body] of [
    ["timeout", { timeout: true }],
    ["unavailable", { error: { status: 503, message: "service unavailable" } }],
  ]) {
    const outcome = replay({ id: name, caseId: "diag-01", body }, DIAG(), ENABLED)
    assert.equal(outcome.outcome, "error", name)
    assert.equal(outcome.error.code, "schema_mismatch", name)
    assert.equal(outcome.provider, name, name)
    assert.equal(outcome.attempts, 2, name)
    assert.equal(outcome.fallbackUsed, true, name)
    assert.equal(outcome.retry.attempt, 2, name)
  }
})

test("a cancellation is not retried", () => {
  const outcome = replay({ id: "cancelled", caseId: "diag-01", body: { cancelled: true } }, DIAG(), ENABLED)
  assert.equal(outcome.outcome, "error")
  assert.equal(outcome.error.code, "schema_mismatch")
  assert.equal(outcome.provider, "cancelled")
  assert.equal(outcome.attempts, 1)
  assert.equal(outcome.fallbackUsed, false)
  assert.equal(outcome.retry, null)
})

test("a recorded retry can recover on the single budgeted attempt", () => {
  const payload = {
    id: "quota-then-valid",
    caseId: "diag-01",
    questionDigest: digest("valid-choice").questionDigest,
    contextDigest: digest("valid-choice").contextDigest,
    body: { error: { status: 429 } },
    retryBody: { selected: ["environment"], scores: SCORES },
  }
  const outcome = replay(payload, DIAG(), ENABLED)
  assert.equal(outcome.outcome, "validated")
  assert.deepEqual(outcome.answer.selected, ["environment"])
  assert.equal(outcome.attempts, 2)
  assert.equal(outcome.fallbackUsed, true)
  assert.deepEqual(outcome.retry, { attempt: 2, reason: "rate_limited" })
  assert.ok(outcome.attempts <= MAX_ATTEMPTS)
})

test("the retry budget is at most one and can be lowered", () => {
  const quota = recorded("quota")
  const oneAttempt = replay(quota, DIAG(), { ...ENABLED, maxAttempts: 1 })
  assert.equal(oneAttempt.attempts, 1)
  assert.equal(oneAttempt.fallbackUsed, false)
  assert.equal(oneAttempt.provider, "rate_limited")

  // A caller cannot raise the budget beyond the adapter's single retry.
  const raised = replay(quota, DIAG(), { ...ENABLED, maxAttempts: 9 })
  assert.equal(raised.attempts, 2)
  assert.equal(raised.fallbackUsed, true)
})

test("the adapter is disabled by default", () => {
  assert.equal(REPLAY_ENABLED, false)
  const outcome = replay(digest("valid-choice"), DIAG())
  assert.equal(outcome.outcome, "error")
  assert.equal(outcome.error.code, "schema_mismatch")
  assert.match(outcome.error.message, /disabled by default/)
  assert.equal(outcome.attempts, 0)
  assert.equal(outcome.answer, null)
})

test("transport shapes are classified without a decision", () => {
  assert.equal(transportReason({ error: { status: 429 } }), "rate_limited")
  assert.equal(transportReason({ timeout: true }), "timeout")
  assert.equal(transportReason({ error: { status: 503 } }), "unavailable")
  assert.equal(transportReason({ cancelled: true }), "cancelled")
  assert.equal(transportReason({ selected: ["environment"] }), null)
})

/* --------------------------------------------------------- offline proof --- */

test("the adapter imports no network or provider module and reads no clock", () => {
  const lib = readFileSync(LIB, "utf8")
  const cli = readFileSync(CLI, "utf8")
  assert.doesNotMatch(lib + cli, /fetch\(|node:http|node:https|node:net|node:tls|undici|openai|anthropic|chat\/completions/)
  assert.doesNotMatch(lib, /Date\.now|new Date\(|performance\.now|Math\.random/)
  assert.doesNotMatch(cli, /writeFileSync|appendFileSync|createWriteStream|rmSync|unlinkSync|node:child_process/)
  assert.equal(cli.includes('"--write"') || cli.includes("'--write'"), false)
})

test("the checker is read-only, offline and idempotent", () => {
  const before = treeHash(REPLAY)
  const first = runCli()
  const second = runCli()
  assert.equal(first.status, 0, first.stderr)
  assert.equal(second.status, 0, second.stderr)
  assert.equal(first.stdout, second.stdout, "a second run emits the same bytes")
  assert.equal(before, treeHash(REPLAY), "a run writes nothing into the replay folder")

  const report = JSON.parse(first.stdout)
  assert.match(report.replayHash, /^[a-f0-9]{64}$/)
  assert.equal(report.replayHash, before)
  assert.equal(report.fileCount, 8)
  assert.equal(report.payloadCount, 8)
  assert.deepEqual(report.summary, { errors: 0, warnings: 0 })
  assert.deepEqual(
    report.payloads.map((row) => row.outcome),
    ["validated", "validated", "abstained", "error", "error", "error", "error", "error"],
  )
})

test("a malformed replay folder is a usage error, not a pass", () => {
  const empty = mkdtempSync(join(tmpdir(), "decision-replay-empty-"))
  try {
    const result = runCli(empty)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /malformed replay/)
  } finally {
    rmSync(empty, { recursive: true, force: true })
  }
  assert.ok(existsSync(REPLAY) && statSync(REPLAY).isDirectory())
})
