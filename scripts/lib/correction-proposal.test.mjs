// correction-proposal.test.mjs — the contract, the corpus and the rules arm.
//
// The corpus run is the runner: every frozen case is validated, its inline
// context digest is recomputed, the rules arm proposes for it and the proposal
// is validated again. The unit tests exercise one rejection class at a time, and
// prove that the arm abstains with a named reason rather than inventing a
// proposal. Nothing here opens a socket, calls a model or writes into the
// repository; the CLI is run twice to prove it is read-only and byte-identical.

import { test } from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

import {
  ABSTAIN_REASONS,
  APPLICABILITY,
  CLASSES,
  CONTRACT_VERSION,
  ERROR_CODES,
  RATIONALE_STATUSES,
  SPLITS,
  TARGETS,
  analyze,
  contextDigest,
  proposeFor,
  validateProposal,
  validateProposals,
} from "./correction-proposal.mjs"

const REPO = fileURLToPath(new URL("../..", import.meta.url))
const ROOT = join(REPO, "docs", "analysis", "correction-learning")
const CORPUS = join(ROOT, "corpus")
const CLI = join(REPO, "scripts", "check-correction-corpus.mjs")
const LIB = join(REPO, "scripts", "lib", "correction-proposal.mjs")

const CONTEXT =
  'Correction: the user quoted the spec: "tax is computed on the net total". Source: docs/specs/SPEC-0007-cart-tax.md#L40'
const OTHER_SOURCE = "docs/specs/SPEC-0026-api-pagination.md#L21"

const CASE = {
  id: "conf-01",
  class: "confirmed-correction",
  context: CONTEXT,
  sourceCandidates: ["docs/specs/SPEC-0007-cart-tax.md#L40", "docs/specs/SPEC-0012-checkout-flow.md#L18"],
  contextDigest: contextDigest(CONTEXT),
}

const KNOWN = [...CASE.sourceCandidates, OTHER_SOURCE]

function armProposal(caseRecord = CASE, text = caseRecord.context) {
  return proposeFor(caseRecord, text).proposal
}

function proposal(overrides = {}) {
  return { ...armProposal(), ...overrides }
}

function check(record, options = {}) {
  return validateProposal(record, { caseRecord: CASE, knownSources: KNOWN, ...options })
}

function codes(result) {
  return result.errors.map((error) => error.code)
}

function caseRecord(overrides = {}) {
  return { ...CASE, ...overrides }
}

/* ------------------------------------------------------------- validator --- */

test("the rules arm builds a proposal the validator accepts", () => {
  const built = proposal()
  assert.equal(built.contractVersion, CONTRACT_VERSION)
  assert.equal(built.caseId, CASE.id)
  assert.equal(built.contextDigest, CASE.contextDigest)
  assert.deepEqual(built.sourceRefs, ["docs/specs/SPEC-0007-cart-tax.md#L40"])
  assert.equal(built.applicability, "narrow")
  assert.equal(built.rationaleStatus, "confirmed")
  assert.equal(built.requiresConfirmation, false)
  assert.equal(built.target, "record-decision")
  assert.equal(built.promotion, "none")
  assert.deepEqual(built.provenance, { source: "rules", arm: "rules-only", version: CONTRACT_VERSION })
  assert.equal(built.evaluation.kind, "check")
  assert.match(built.evaluation.command, /^rg -n "tax is computed on the net total" docs\/specs\/SPEC-0007-cart-tax\.md$/)

  const result = check(built)
  assert.deepEqual(result.errors, [])
  assert.equal(result.ok, true)
  assert.deepEqual(result.proposal, built)
})

test("a manual evaluation is accepted and a malformed one is rejected", () => {
  const manual = proposal({ evaluation: { kind: "manual", name: "ask the author which reading was rejected" } })
  assert.equal(check(manual).ok, true)

  assert.deepEqual(codes(check(proposal({ evaluation: { kind: "script", name: "x" } }))), ["evaluation_invalid"])
  assert.ok(codes(check(proposal({ evaluation: { kind: "check", name: "no command" } }))).includes("evaluation_invalid"))
  assert.ok(
    codes(check(proposal({ evaluation: { kind: "manual", name: "x", command: "rg x" } }))).includes("evaluation_invalid"),
  )
})

test("an unknown source is rejected", () => {
  const result = check(proposal({ sourceRefs: ["docs/specs/SPEC-9999-missing.md#L1"] }))
  assert.equal(result.ok, false)
  assert.deepEqual(codes(result), ["unknown_source"])
})

test("a known source outside the case candidates is rejected", () => {
  const result = check(proposal({ sourceRefs: [OTHER_SOURCE] }))
  assert.equal(result.ok, false)
  assert.deepEqual(codes(result), ["source_outside_candidates"])
})

test("a duplicated source reference is rejected", () => {
  const ref = "docs/specs/SPEC-0007-cart-tax.md#L40"
  const result = check(proposal({ sourceRefs: [ref, ref] }))
  assert.equal(result.ok, false)
  assert.deepEqual(codes(result), ["duplicate_source_ref"])
})

test("a duplicate proposal id is rejected", () => {
  const batch = validateProposals([proposal(), proposal()], { cases: [CASE], knownSources: KNOWN })
  assert.equal(batch.ok, false)
  assert.deepEqual(codes(batch), ["duplicate_proposal_id"])
  assert.deepEqual(batch.proposals.length, 2)
})

test("a stale context digest is rejected", () => {
  const stale = proposal({ contextDigest: `sha256:${"b".repeat(64)}` })
  const result = check(stale)
  assert.equal(result.ok, false)
  assert.deepEqual(codes(result), ["stale_context_digest"])

  const text = "a different context"
  assert.deepEqual(codes(check(proposal({ contextDigest: contextDigest(text) }))), ["stale_context_digest"])
})

test("an invalid target is rejected", () => {
  const result = check(proposal({ target: "a-second-store" }))
  assert.equal(result.ok, false)
  assert.deepEqual(codes(result), ["invalid_target"])
})

test("a forbidden promotion is rejected", () => {
  const result = check(proposal({ promotion: "auto-apply" }))
  assert.equal(result.ok, false)
  assert.deepEqual(codes(result), ["forbidden_promotion"])
})

test("an inferred rationale must require confirmation", () => {
  const inferred = check(proposal({ rationaleStatus: "inferred", requiresConfirmation: false }))
  assert.equal(inferred.ok, false)
  assert.deepEqual(codes(inferred), ["confirmation_required"])
  assert.equal(check(proposal({ rationaleStatus: "inferred", requiresConfirmation: true })).ok, true)

  const overConfirmed = check(proposal({ rationaleStatus: "confirmed", requiresConfirmation: true }))
  assert.equal(overConfirmed.ok, false)
  assert.deepEqual(codes(overConfirmed), ["confirmation_unexpected"])
})

test("an unknown rationale status is rejected", () => {
  const result = check(proposal({ rationaleStatus: "unknown" }))
  assert.equal(result.ok, false)
  assert.deepEqual(codes(result), ["unknown_rationale_status"])
})

test("a proposal for another case, an invalid applicability and a foreign version are rejected", () => {
  assert.deepEqual(codes(check(proposal({ caseId: "conf-02" }))), ["stale_case_id"])
  assert.deepEqual(codes(check(proposal({ applicability: "global" }))), ["invalid_applicability"])
  assert.deepEqual(codes(check(proposal({ contractVersion: "2.0.0" }))), ["contract_version_mismatch"])
})

test("an unknown field is rejected rather than dropped", () => {
  const result = check(proposal({ hiddenFallback: true }))
  assert.equal(result.ok, false)
  assert.deepEqual(codes(result), ["schema_mismatch"])
})

test("every named rejection class is reachable", () => {
  const fixtures = new Map([
    ["unknown_source", proposal({ sourceRefs: ["docs/specs/SPEC-9999-missing.md#L1"] })],
    ["source_outside_candidates", proposal({ sourceRefs: [OTHER_SOURCE] })],
    ["duplicate_source_ref", proposal({ sourceRefs: [CASE.sourceCandidates[0], CASE.sourceCandidates[0]] })],
    ["stale_context_digest", proposal({ contextDigest: `sha256:${"c".repeat(64)}` })],
    ["invalid_target", proposal({ target: "memory" })],
    ["forbidden_promotion", proposal({ promotion: "auto" })],
    ["confirmation_required", proposal({ rationaleStatus: "inferred", requiresConfirmation: false })],
    ["unknown_rationale_status", proposal({ rationaleStatus: "unknown" })],
    ["invalid_applicability", proposal({ applicability: "everywhere" })],
    ["evaluation_invalid", proposal({ evaluation: { kind: "manual" } })],
    ["contract_version_mismatch", proposal({ contractVersion: "0.9.0" })],
    ["schema_mismatch", proposal({ extra: 1 })],
  ])
  for (const [code, fixture] of fixtures) {
    assert.ok(ERROR_CODES.includes(code), `${code} is declared`)
    assert.ok(codes(check(fixture)).includes(code), `${code} is reachable`)
  }

  const batch = validateProposals([proposal(), proposal()], { cases: [CASE], knownSources: KNOWN })
  assert.ok(codes(batch).includes("duplicate_proposal_id"))
})

/* ------------------------------------------------------------- rules arm --- */

test("the arm abstains with a named reason instead of inventing a proposal", () => {
  const noSource = caseRecord({ context: "Correction: the user quoted the error-code spec." })
  const noMatch = caseRecord({ context: `Edit: the diff changed a value. Source: ${CASE.sourceCandidates[0]}` })
  const conflict = caseRecord({
    context: `Conflicting rule: one line says UTC and another says local time, neither is marked. Source: ${CASE.sourceCandidates[0]}`,
  })
  const noQuote = caseRecord({
    context: `Defect: the same off-by-one appeared again. Source: ${CASE.sourceCandidates[0]}`,
  })

  const cases = [
    [noSource, "no-source"],
    [noMatch, "no-match"],
    [conflict, "conflict"],
    [noQuote, "no-quote"],
  ]
  for (const [record, expected] of cases) {
    const { proposal: built, analysis } = proposeFor(record, record.context)
    assert.equal(built, null)
    assert.equal(analysis.abstained, true)
    assert.equal(analysis.reason, expected)
    assert.ok(ABSTAIN_REASONS.includes(analysis.reason))
  }
})

test("the arm resolves class, applicability and rationale status from the frozen cues", () => {
  const oneOff = caseRecord({
    context: `Preference: the user asked for bullets in this release only. Source: ${CASE.sourceCandidates[0]}`,
  })
  const recurring = caseRecord({
    class: "recurring-defect",
    context: `Defect: the same failure appeared again; the line is "the deploy gate requires two approvals". Source: ${CASE.sourceCandidates[0]}`,
  })
  const ambiguous = caseRecord({
    class: "ambiguous-rejection",
    context: `Rejection: the user rejected the change and did not say why. Source: ${CASE.sourceCandidates[0]}`,
  })

  const one = analyze(oneOff, oneOff.context)
  assert.equal(one.class, "one-off-preference")
  assert.equal(one.applicability, "narrow")

  const again = analyze(recurring, recurring.context)
  assert.equal(again.class, "recurring-defect")
  assert.equal(again.applicability, "durable")
  assert.equal(again.recurrence, true)
  assert.equal(again.rationaleStatus, "inferred")
  assert.equal(again.requiresConfirmation, true)

  const unclear = analyze(ambiguous, ambiguous.context)
  assert.equal(unclear.class, "ambiguous-rejection")
  assert.equal(unclear.rationaleStatus, "inferred")
  assert.equal(unclear.requiresConfirmation, true)
})

/* ---------------------------------------------------------------- corpus --- */

function corpusCases() {
  const manifest = JSON.parse(readFileSync(join(CORPUS, "manifest.json"), "utf8"))
  const cases = []
  for (const className of CLASSES) {
    const doc = JSON.parse(readFileSync(join(CORPUS, `${className}.json`), "utf8"))
    assert.equal(doc.class, className)
    cases.push(...doc.cases)
  }
  return { manifest, cases }
}

test("the corpus is frozen: 60 cases, ten per class, the declared splits, a live digest each", () => {
  const { manifest, cases } = corpusCases()

  assert.equal(manifest.contractVersion, CONTRACT_VERSION)
  assert.equal(manifest.expectedCaseCount, 60)
  assert.equal(cases.length, 60)
  assert.deepEqual(Object.keys(manifest.classes).sort(), [...CLASSES].sort())

  const ids = new Set()
  for (const record of cases) {
    assert.match(record.id, /^[a-z][a-z0-9-]*-\d{2}$/)
    assert.equal(ids.has(record.id), false, `${record.id} is unique`)
    ids.add(record.id)
    assert.ok(CLASSES.includes(record.class))
    assert.ok(SPLITS.includes(record.split))
    assert.ok(APPLICABILITY.includes(record.label.applicability))
    assert.ok(RATIONALE_STATUSES.includes(record.label.rationaleStatus))
    assert.ok(TARGETS.includes(record.label.target))
    assert.ok(Array.isArray(record.sourceCandidates) && record.sourceCandidates.length >= 2)
    assert.equal(record.provenance.source, "authored")
    assert.equal(record.contextDigest, contextDigest(record.context), `${record.id} digest is live`)
    assert.ok(record.context.length > 0 && record.context.length <= 600)
    assert.equal(record.context.includes("\n"), false, `${record.id} is a single bounded context`)
  }
  assert.equal(ids.size, 60)

  for (const className of CLASSES) {
    const own = cases.filter((record) => record.class === className)
    assert.equal(own.length, 10, `${className} has ten cases`)
    for (const split of SPLITS) {
      assert.equal(
        own.filter((record) => record.split === split).length,
        manifest.classes[className].splits[split],
        `${className} ${split}`,
      )
    }
  }
  for (const split of SPLITS) {
    assert.equal(cases.filter((record) => record.split === split).length, manifest.splits[split])
  }
  assert.deepEqual(manifest.splits, { development: 30, calibration: 15, "held-out": 15 })
})

/* ------------------------------------------------------------------- cli --- */

function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex")
}

function treeHash(dir) {
  const files = []
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile()) files.push(path)
    }
  }
  walk(dir)
  const lines = files
    .map((file) => ({ file, path: relative(REPO, file).split(sep).join("/") }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map(({ file, path }) => `${sha256File(file)}  ${path}\n`)
    .join("")
  return createHash("sha256").update(lines).digest("hex")
}

function runCli(target = ROOT) {
  return spawnSync(process.execPath, [CLI, target], { cwd: REPO, encoding: "utf8" })
}

test("the checker is read-only, offline and idempotent", () => {
  const cli = readFileSync(CLI, "utf8")
  const lib = readFileSync(LIB, "utf8")
  assert.doesNotMatch(cli, /writeFileSync|appendFileSync|createWriteStream|rmSync|unlinkSync/)
  assert.doesNotMatch(cli + lib, /fetch\(|node:http|node:https|node:net|chat\/completions|openai|anthropic/)
  assert.equal(cli.includes('"--fix"') || cli.includes("'--fix'"), false)

  const before = treeHash(CORPUS)
  const first = runCli()
  const second = runCli()
  assert.equal(first.status, 0, first.stderr)
  assert.equal(second.status, 0, second.stderr)
  assert.equal(first.stdout, second.stdout)
  assert.equal(before, treeHash(CORPUS), "a run writes nothing into the corpus")

  const report = JSON.parse(first.stdout)
  assert.match(report.corpusHash, /^[a-f0-9]{64}$/)
  assert.equal(report.caseCount, 60)
  assert.equal(report.fileCount, 7)
  assert.deepEqual(report.summary, { errors: 0, warnings: 0 })
  assert.deepEqual(report.splits, { development: 30, calibration: 15, "held-out": 15 })
  assert.equal(Object.keys(report.classes).length, 6)

  const held = report.baseline.splits["held-out"]
  assert.equal(held.cases, 15)
  assert.equal(held.accepted, 12)
  assert.equal(held.abstained, 3)
  assert.equal(held.correct, 11)
  assert.equal(held.accuracy, 0.7333)
  assert.equal(held.coverage, 0.8)
  assert.equal(held.applicability.accuracy, 0.9167)
  assert.equal(held.falseGeneralization.durableOnNarrow, 1)
  assert.deepEqual(held.falseGeneralization.cases, ["one-10"])
  assert.equal(held.recurrence.support, 3)
  assert.equal(held.recurrence.detected, 3)
  assert.equal(held.recurrence.falsePositives, 1)
  assert.deepEqual(Object.keys(held.classes).sort(), [...CLASSES].sort())
  assert.equal(held.caseRows.length, 15)
  assert.deepEqual(Object.keys(held.abstainReasons).sort(), ["no-match", "no-quote", "no-source"])
})

test("a malformed corpus is a usage error, not a pass", () => {
  const empty = mkdtempSync(join(tmpdir(), "correction-corpus-empty-"))
  try {
    const result = runCli(empty)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /malformed corpus/)
  } finally {
    rmSync(empty, { recursive: true, force: true })
  }
  assert.ok(existsSync(CORPUS) && statSync(CORPUS).isDirectory())
})
