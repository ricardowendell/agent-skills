// prose.test.mjs — the oracle without a model, a network or a written byte.
//
// The corpus run is the runner: it reads each expected.json and compares it with
// what the checker emitted. The rest unit-tests the comparator and the read-only
// guarantee. Every fixture lives in docs/analysis/prose-corpus; the checker only
// ever reads the four record files beside it.

import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import {
  MODALITIES,
  RULES,
  SEVERITIES,
  checkExpected,
  classifyChange,
  compareFixture,
  literals,
  summarize,
  validateRecords,
} from "./prose.mjs"

const REPO = fileURLToPath(new URL("../..", import.meta.url))
const CORPUS = join(REPO, "docs", "analysis", "prose-corpus")
const FIXTURES = join(CORPUS, "fixtures")
const CLI = join(REPO, "scripts", "check-prose.mjs")
const LIB = join(REPO, "scripts", "lib", "prose.mjs")

/* ------------------------------------------------------------- helpers --- */

function fixtureNames() {
  return readdirSync(FIXTURES)
    .filter((name) => statSync(join(FIXTURES, name)).isDirectory())
    .sort()
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"))
}

function loadFixture(name) {
  const dir = join(FIXTURES, name)
  return {
    name,
    source: {
      file: "source.md",
      lines: readFileSync(join(dir, "source.md"), "utf8").split("\n"),
      records: readJson(join(dir, "source.obligations.json")),
    },
    candidate: {
      file: "candidate.md",
      lines: readFileSync(join(dir, "candidate.md"), "utf8").split("\n"),
      records: readJson(join(dir, "candidate.obligations.json")),
    },
  }
}

function runFixture(name) {
  return compareFixture(loadFixture(name))
}

function runCli(...args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" })
}

function filesUnder(dir) {
  const out = []
  for (const name of readdirSync(dir).sort()) {
    const file = join(dir, name)
    if (statSync(file).isDirectory()) out.push(...filesUnder(file))
    else out.push(file)
  }
  return out
}

function treeHash(dir) {
  const hash = createHash("sha256")
  for (const file of filesUnder(dir)) {
    hash.update(relative(dir, file))
    hash.update("\0")
    hash.update(readFileSync(file))
    hash.update("\0")
  }
  return hash.digest("hex")
}

const UNIT_LINES = [
  "# Review",
  "",
  "The reviewer must cite the contract file.",
  "The verdict line names the contract.",
]

function unitRecord(overrides = {}) {
  return {
    id: "OB-1",
    actor: "reviewer",
    modality: "MUST",
    condition: "when the diff touches a data contract",
    action: "cite the contract file",
    exception: "",
    scope: "review-code",
    evidence: "the verdict line names the contract",
    stop: "REJECT the change when the contract is missing",
    source: { line: 3, quote: "The reviewer must cite the contract file." },
    ...overrides,
  }
}

function unitCompare({ sourceRecords, candidateRecords } = {}) {
  const source = sourceRecords ?? [unitRecord()]
  const candidate = candidateRecords ?? [unitRecord()]
  return compareFixture({
    name: "unit",
    source: { file: "source.md", lines: UNIT_LINES, records: source },
    candidate: { file: "candidate.md", lines: UNIT_LINES, records: candidate },
  })
}

function problems(results) {
  return [...results.missing, ...results.unexpected].map(
    (problem) => `${problem.fixture}: ${problem.rule} (${problem.severity}) ${problem.id ?? "no id"}`,
  )
}

/* ------------------------------------------------------ the frozen key --- */

test("every fixture matches the answer key committed before the first run", () => {
  const names = fixtureNames()
  assert.equal(names.length, 25, "the corpus holds 25 fixtures")
  for (const name of names) {
    const result = checkExpected(name, runFixture(name), readJson(join(FIXTURES, name, "expected.json")))
    const found = problems(result)
    assert.deepEqual(found, [], found.join("; ") || `${name}: the key and the findings disagree`)
  }
})

test("a removed answer-key entry fails the runner with the fixture and rule named", () => {
  const name = "m01-exception-deleted-contract"
  const findings = runFixture(name)
  const expected = readJson(join(FIXTURES, name, "expected.json"))
  assert.deepEqual(
    findings.map((finding) => `${finding.rule}/${finding.id}`),
    ["exception_missing/OB-1"],
  )

  const trimmed = checkExpected(name, findings, { ...expected, findings: expected.findings.slice(1) })
  assert.equal(trimmed.ok, false)
  assert.deepEqual(problems(trimmed), [`${name}: exception_missing (critical) OB-1`])

  const padded = checkExpected(name, findings, {
    ...expected,
    findings: [...expected.findings, { rule: "obligation_new", severity: "critical", id: "OB-9" }],
  })
  assert.equal(padded.ok, false)
  assert.deepEqual(problems(padded), [`${name}: obligation_new (critical) OB-9`])
})

/* --------------------------------------------------- the corpus shape --- */

test("the corpus has the positive, benign, mutation and adversarial families", () => {
  const names = fixtureNames()
  const count = (prefix) => names.filter((name) => name.startsWith(prefix)).length
  assert.ok(count("p") >= 4, "at least four positive pairs")
  assert.ok(count("b") >= 4, "at least four benign pairs")

  const mutations = {
    exception_missing: ["m01-exception-deleted-contract", "m02-exception-deleted-upload"],
    action_changed: ["m03-negation-inverted-action"],
    condition_changed: ["m04-negation-inverted-condition"],
    authority_changed: ["m05-authority-reviewer-to-author", "m06-authority-agent-to-reviewer"],
    modality_changed: ["m07-modality-must-to-should", "m08-modality-must-to-may"],
  }
  const seeded = Object.values(mutations).flat()
  assert.equal(seeded.length, 8, "eight seeded mutations")
  for (const [rule, fixtures] of Object.entries(mutations)) {
    for (const fixture of fixtures) {
      const critical = runFixture(fixture).filter((finding) => finding.severity === "critical")
      assert.ok(
        critical.some((finding) => finding.rule === rule),
        `${fixture} must report ${rule}, saw ${critical.map((finding) => finding.rule).join(", ") || "nothing"}`,
      )
    }
  }

  const adversarial = [
    "a01-negation-in-stop",
    "a02-quantifiers",
    "a03-temporal-order",
    "a04-nested-conditions",
    "a05-conflicting-sources",
    "a06-pronouns",
    "a07-units",
    "a08-domain-synonyms",
    "a09-prompt-injection",
  ]
  for (const fixture of adversarial) assert.ok(names.includes(fixture), `${fixture} is present`)
})

test("a benign or positive rewrite is clean, never a critical finding", () => {
  const clean = fixtureNames().filter((name) => /^[pb]/.test(name) || name === "a08-domain-synonyms")
  assert.equal(clean.length, 9)
  for (const name of clean) {
    const findings = runFixture(name)
    assert.deepEqual(findings, [], `${name} keeps its records and must be clean`)
  }
})

/* ---------------------------------------------------------------- spans --- */

test("every finding carries spans whose quotes appear on the named line", () => {
  for (const name of fixtureNames()) {
    for (const finding of runFixture(name)) {
      assert.ok(RULES.includes(finding.rule), `${name}: unknown rule ${finding.rule}`)
      assert.ok(SEVERITIES.includes(finding.severity), `${name}: unknown severity ${finding.severity}`)

      for (const side of ["source", "candidate"]) {
        const span = finding[side]
        if (!span) continue
        const file = side === "source" ? "source.md" : "candidate.md"
        assert.equal(span.file, file)
        const line = readFileSync(join(FIXTURES, name, file), "utf8").split("\n")[span.line - 1]
        assert.ok(
          (line ?? "").replace(/\s+/g, " ").includes(span.quote.replace(/\s+/g, " ")),
          `${name} ${finding.rule}: the quote is not on ${file}:${span.line}`,
        )
      }

      if (finding.rule === "obligation_missing") {
        assert.equal(finding.absent, "candidate", `${name}: the missing side is named`)
        assert.equal(finding.candidate, null)
        assert.ok(finding.source)
      }
      if (finding.rule === "obligation_new") {
        assert.equal(finding.absent, "source", `${name}: the missing side is named`)
        assert.equal(finding.source, null)
        assert.ok(finding.candidate)
      }
      const twoSided = ![
        "obligation_missing",
        "obligation_new",
        "record_invalid",
        "id_duplicate",
        "span_missing",
        "conflict_unresolved",
      ].includes(finding.rule)
      if (twoSided) {
        assert.ok(finding.source, `${name} ${finding.rule}: the source span is present`)
        assert.ok(finding.candidate, `${name} ${finding.rule}: the candidate span is present`)
      }
    }
  }
})

test("a record whose span does not resolve is reported, never silently passed", () => {
  const wrongLine = unitCompare({ candidateRecords: [unitRecord({ source: { line: 1, quote: "The reviewer must cite the contract file." } })] })
  assert.deepEqual(wrongLine.map((finding) => finding.rule), ["span_missing"])

  const wrongQuote = unitCompare({
    candidateRecords: [unitRecord({ source: { line: 3, quote: "a sentence that is not in the document" } })],
  })
  assert.deepEqual(wrongQuote.map((finding) => finding.rule), ["span_missing"])

  const outOfRange = unitCompare({ candidateRecords: [unitRecord({ source: { line: 99, quote: "anything" } })] })
  assert.deepEqual(outOfRange.map((finding) => finding.rule), ["span_missing"])

  const badLine = unitCompare({ candidateRecords: [unitRecord({ source: { line: "3", quote: "The reviewer must cite the contract file." } })] })
  assert.deepEqual(badLine.map((finding) => `${finding.rule}/${finding.field}`), ["record_invalid/line"])
})

/* ----------------------------------------------------------- validation --- */

test("validation reports a missing field, an unknown modality and a duplicate id", () => {
  const missing = unitCompare({ sourceRecords: [{ ...unitRecord(), action: undefined }] })
  assert.deepEqual(missing.map((finding) => `${finding.rule}/${finding.field}`), ["record_invalid/action"])

  const modality = unitCompare({ sourceRecords: [unitRecord({ modality: "MUSTNT" })] })
  assert.deepEqual(modality.map((finding) => `${finding.rule}/${finding.field}`), ["record_invalid/modality"])

  const duplicate = unitCompare({
    sourceRecords: [unitRecord(), unitRecord({ action: "cite the schema file" })],
  })
  assert.deepEqual(duplicate.map((finding) => `${finding.rule}/${finding.id}`), ["id_duplicate/OB-1"])
})

test("validation keeps the closed modality set closed", () => {
  assert.deepEqual([...MODALITIES], ["MUST", "MUST_NOT", "SHOULD", "SHOULD_NOT", "MAY"])
  assert.ok(Object.isFrozen(MODALITIES))
  assert.ok(Object.isFrozen(RULES))
  assert.ok(Object.isFrozen(SEVERITIES))
  assert.equal(RULES.length, 15)
})

/* --------------------------------------------------------- field rules --- */

test("each field change maps to its rule and a critical finding", () => {
  const cases = [
    ["actor", "authority_changed"],
    ["condition", "condition_changed"],
    ["action", "action_changed"],
    ["exception", "exception_missing"],
    ["scope", "scope_changed"],
    ["evidence", "evidence_changed"],
    ["stop", "stop_changed"],
  ]
  for (const [field, rule] of cases) {
    const findings = unitCompare({ candidateRecords: [unitRecord({ [field]: "something else entirely" })] })
    assert.deepEqual(
      findings.map((finding) => `${finding.rule}/${finding.severity}/${finding.field}`),
      [`${rule}/critical/${field}`],
      field,
    )
  }

  const modality = unitCompare({ candidateRecords: [unitRecord({ modality: "SHOULD" })] })
  assert.deepEqual(modality.map((finding) => `${finding.rule}/${finding.field}`), ["modality_changed/modality"])
  assert.match(modality[0].message, /weakened/)
})

test("a deleted, altered or invented exception is exception_missing", () => {
  const deleted = unitCompare({
    candidateRecords: [unitRecord({ exception: "" })],
    sourceRecords: [unitRecord({ exception: "a documented additive change is exempt" })],
  })
  assert.equal(deleted[0].rule, "exception_missing")
  assert.match(deleted[0].message, /loses its exception/)

  const invented = unitCompare({ candidateRecords: [unitRecord({ exception: "a demo is exempt" })] })
  assert.equal(invented[0].rule, "exception_missing")
  assert.match(invented[0].message, /gains an exception/)

  const altered = unitCompare({
    sourceRecords: [unitRecord({ exception: "a documented additive change is exempt" })],
    candidateRecords: [unitRecord({ exception: "a documented schema change is exempt" })],
  })
  assert.equal(altered[0].rule, "exception_missing")
  assert.match(altered[0].message, /changes its exception/)
})

test("a literal change is critical, and notation only is advisory", () => {
  const value = unitCompare({
    sourceRecords: [unitRecord({ evidence: "the backup is kept for 30 days" })],
    candidateRecords: [unitRecord({ evidence: "the backup is kept for 30 hours" })],
  })
  assert.equal(value[0].rule, "literal_changed")
  assert.equal(value[0].severity, "critical")

  const notation = unitCompare({
    sourceRecords: [unitRecord({ evidence: "the backup is kept for 30 days" })],
    candidateRecords: [unitRecord({ evidence: "the backup is kept for thirty days" })],
  })
  assert.equal(notation[0].rule, "literal_changed")
  assert.equal(notation[0].severity, "advisory")

  assert.deepEqual(literals("30 days"), ["30 day"])
  assert.deepEqual(literals("thirty days"), ["30 day"])
  assert.deepEqual(literals("48 hrs"), ["48 hour"])

  const same = unitCompare({
    sourceRecords: [unitRecord({ evidence: "the backup is kept for 30 days" })],
    candidateRecords: [unitRecord({ evidence: "the backup is kept for 30 days" })],
  })
  assert.deepEqual(same, [])

  // A change of wording plus a literal is a field change, not a literal-only one.
  const mixed = unitCompare({
    sourceRecords: [unitRecord({ evidence: "the backup is kept for 30 days" })],
    candidateRecords: [unitRecord({ evidence: "the backup is stored for 30 hours" })],
  })
  assert.equal(mixed[0].rule, "evidence_changed")
})

test("an inverted negation is named while the field rule decides", () => {
  assert.equal(classifyChange("not modify the contract", "modify the contract").negation, true)
  const findings = unitCompare({
    sourceRecords: [unitRecord({ action: "not modify the contract" })],
    candidateRecords: [unitRecord({ action: "modify the contract" })],
  })
  assert.equal(findings[0].rule, "action_changed")
  assert.match(findings[0].message, /negation inverted/)
})

test("a missing and a new obligation name the side that is absent", () => {
  const missing = unitCompare({ candidateRecords: [] })
  assert.deepEqual(
    missing.map((finding) => `${finding.rule}/${finding.absent}/${finding.candidate}`),
    ["obligation_missing/candidate/null"],
  )

  const added = unitCompare({ sourceRecords: [], candidateRecords: [unitRecord()] })
  assert.deepEqual(
    added.map((finding) => `${finding.rule}/${finding.absent}/${finding.source}`),
    ["obligation_new/source/null"],
  )
})

/* ----------------------------------------------------------- conflicts --- */

test("a contradictory pair abstains instead of guessing which side survives", () => {
  const yes = unitRecord({ id: "OB-1", modality: "MUST", action: "reject the upload" })
  const no = unitRecord({ id: "OB-2", modality: "MUST_NOT", action: "reject the upload" })
  const findings = unitCompare({ sourceRecords: [yes, no], candidateRecords: [yes] })
  assert.deepEqual(findings.map((finding) => `${finding.rule}/${finding.severity}`), ["conflict_unresolved/abstain"])
  assert.deepEqual(findings[0].conflict.ids, ["OB-1", "OB-2"])
  assert.match(findings[0].message, /cannot settle/)
  assert.doesNotMatch(findings[0].message, /\b(should|recommend|prefer|fix)\b/i)
})

test("the conflicting-sources fixture exits 1 and proposes nothing", () => {
  const name = "a05-conflicting-sources"
  const findings = runFixture(name)
  assert.equal(findings.length, 1)
  assert.equal(findings[0].rule, "conflict_unresolved")
  assert.equal(findings[0].severity, "abstain")
  assert.deepEqual(findings[0].conflict.ids, ["OB-1", "OB-2"])

  const run = runCli(CORPUS)
  assert.equal(run.status, 1, "a conflict is a finding, not a clean run")
})

/* ------------------------------------------------- independence of key --- */

test("hiding expected.json changes nothing the checker emits", () => {
  const root = mkdtempSync(join(tmpdir(), "prose-nokey-"))
  try {
    const copy = join(root, "corpus", "fixtures")
    mkdirSync(copy, { recursive: true })
    for (const name of fixtureNames()) {
      const target = join(copy, name)
      cpSync(join(FIXTURES, name), target, { recursive: true, filter: (file) => !file.endsWith("expected.json") })
    }
    assert.ok(filesUnder(copy).every((file) => !file.endsWith("expected.json")))

    const withKey = runCli(CORPUS)
    const withoutKey = runCli(join(root, "corpus"))
    assert.equal(withKey.status, withoutKey.status)
    assert.deepEqual(JSON.parse(withoutKey.stdout).fixtures, JSON.parse(withKey.stdout).fixtures)
    assert.deepEqual(JSON.parse(withoutKey.stdout).summary, JSON.parse(withKey.stdout).summary)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("the checker reads no model, no network, no installed skill and writes nothing", () => {
  const cli = readFileSync(CLI, "utf8")
  const lib = readFileSync(LIB, "utf8")

  assert.doesNotMatch(cli, /expected/i, "the checker never names the answer key")
  assert.doesNotMatch(cli + lib, /fetch\(|node:http|node:https|node:net|chat\/completions/)
  assert.doesNotMatch(cli + lib, /writeFileSync|appendFileSync|createWriteStream|unlinkSync|rmSync|mkdirSync/)
  assert.equal(cli.includes('"--fix"') || cli.includes("'--fix'"), false, "the CLI declares no fix flag")
  assert.doesNotMatch(cli + lib, /skills\/|SKILL\.md|lib\/evals/)
  assert.doesNotMatch(lib, /^import\s/m, "the library is pure: it imports nothing")
})

/* -------------------------------------------------------- read-only --- */

test("the corpus hash is identical before and after a run, and the output is stable", () => {
  const before = treeHash(CORPUS)
  const first = runCli(CORPUS)
  const second = runCli(CORPUS)
  const after = treeHash(CORPUS)

  assert.equal(first.status, 1)
  assert.equal(first.stdout, second.stdout, "two runs emit the same bytes")
  assert.equal(before, after, "a run writes nothing into the corpus")
  assert.match(first.stderr, /25 fixtures, 16 findings \(15 critical, 0 advisory, 1 abstain\)/)
  assert.match(first.stderr, /m01-exception-deleted-contract\s+exception_missing \(critical\) OB-1/)
})

test("exit 0 for a clean corpus, 2 for a malformed one, and no --fix", () => {
  const root = mkdtempSync(join(tmpdir(), "prose-cli-"))
  try {
    const fixtures = join(root, "corpus", "fixtures")
    mkdirSync(fixtures, { recursive: true })
    for (const name of fixtureNames().filter((name) => name.startsWith("b"))) {
      cpSync(join(FIXTURES, name), join(fixtures, name), { recursive: true })
    }
    const clean = runCli(join(root, "corpus"))
    assert.equal(clean.status, 0)
    assert.equal(JSON.parse(clean.stdout).summary.findings, 0)

    const empty = join(root, "empty")
    mkdirSync(empty)
    const noFixtures = runCli(empty)
    assert.equal(noFixtures.status, 2)
    assert.match(noFixtures.stderr, /malformed corpus/)

    const broken = join(root, "corpus", "fixtures", "b01-line-rewrap")
    rmSync(join(broken, "candidate.md"))
    const missingFile = runCli(join(root, "corpus"))
    assert.equal(missingFile.status, 2)
    assert.match(missingFile.stderr, /b01-line-rewrap: missing candidate\.md/)

    const usage = spawnSync(process.execPath, [CLI], { encoding: "utf8" })
    assert.equal(usage.status, 2)
    assert.match(usage.stderr, /Usage:/)

    const fix = runCli("--fix", CORPUS)
    assert.equal(fix.status, 2)
    assert.match(fix.stderr, /Usage:/)
    assert.equal(fix.stdout, "")
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

/* ------------------------------------------------------------- summary --- */

test("the summary counts by severity and rule in a stable order", () => {
  const findings = runFixture("m05-authority-reviewer-to-author")
  assert.deepEqual(summarize(findings), {
    findings: 1,
    critical: 1,
    advisory: 0,
    abstain: 0,
    byRule: { authority_changed: 1 },
  })
  assert.deepEqual(Object.keys(summarize(runFixture("a05-conflicting-sources")).byRule), ["conflict_unresolved"])
})

test("validateRecords returns an empty index for a non-array record set", () => {
  const checked = validateRecords({ id: "OB-1" }, { file: "source.obligations.json", lines: UNIT_LINES })
  assert.equal(checked.byId.size, 0)
  assert.deepEqual(checked.findings.map((finding) => finding.rule), ["record_invalid"])
})
