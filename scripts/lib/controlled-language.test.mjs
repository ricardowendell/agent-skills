// controlled-language.test.mjs — the arm corpus without a model or a network.
//
// The corpus run is the runner: it validates every frozen case, proves the
// staging overlay builds each arm from the current file, and checks that a run
// writes nothing. The rest unit-tests profile v1, the literal set and the arm
// comparator wiring. Nothing here calls a model, opens a socket or edits the
// repository; the only writes are under the system temporary directory.

import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import {
  ARMS,
  CONTRACTS_PATH,
  RULES,
  SURFACE_KINDS,
  contractsOf,
  copyRootOf,
  countFindings,
  filesUnder,
  hashTree,
  missingLiterals,
  profileFindings,
  sha256File,
  stageArm,
  surfaceLiterals,
  validateCase,
} from "./controlled-language.mjs"

const REPO = fileURLToPath(new URL("../..", import.meta.url))
const CORPUS = join(REPO, "docs", "analysis", "controlled-language")
const ARMS_DIR = join(CORPUS, "arms")
const CLI = join(REPO, "scripts", "check-controlled-language.mjs")
const LIB = join(REPO, "scripts", "lib", "controlled-language.mjs")

/* ------------------------------------------------------------- helpers --- */

function caseFiles(dir = ARMS_DIR) {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"))
}

function loadRecords(dir = ARMS_DIR) {
  return caseFiles(dir).map((name) => readJson(join(dir, name)))
}

function recordWith(overrides = {}) {
  const record = {
    case: "01-test-1",
    skill: "test",
    caseNumber: 1,
    surface: "skills/capture-idea/SKILL.md",
    surfaceKind: "handoff",
    behavior: "test",
    glossary: ["agent", "file"],
    exceptions: [],
    ...overrides,
  }
  return record
}

function validate(record) {
  const file = join(REPO, record.surface)
  return validateCase(record, { sourceText: readFileSync(file, "utf8"), actualSha256: sha256File(file) })
}

function runCli(corpus = CORPUS) {
  return spawnSync(process.execPath, [CLI, corpus], { encoding: "utf8" })
}

function gitStatus() {
  return spawnSync("git", ["status", "--porcelain"], { encoding: "utf8", cwd: REPO }).stdout
}

/* --------------------------------------------------------------- corpus --- */

test("the corpus freezes twelve cases with the four surface kinds", () => {
  const records = loadRecords()
  assert.equal(records.length, 12)
  const ids = records.map((record) => record.case)
  assert.equal(new Set(ids).size, 12, "case ids are unique")
  for (const record of records) {
    assert.match(record.case, /^\d{2}-[a-z0-9-]+-\d+$/)
    assert.ok(SURFACE_KINDS.includes(record.surfaceKind), `${record.case}: ${record.surfaceKind}`)
    assert.ok(Array.isArray(record.glossary) && record.glossary.length > 0, `${record.case}: glossary`)
    assert.deepEqual(record.exceptions, [], `${record.case}: no exception is recorded`)
  }
  assert.deepEqual(ids, [
    "01-implement-from-prompt-1",
    "02-implement-from-prompt-8",
    "03-implement-from-prompt-12",
    "04-implement-from-prompt-14",
    "05-implement-from-prompt-15",
    "06-review-code-3",
    "07-review-code-4",
    "08-write-implementation-prompt-1",
    "09-write-implementation-prompt-4",
    "10-bootstrap-project-harness-15",
    "11-capture-idea-1",
    "12-process-inbox-1",
  ])
})

test("every case validates clean against the current surfaces", () => {
  const findings = loadRecords().flatMap((record) => validate(record))
  assert.deepEqual(findings, [])
})

test("the CLI exits 0, names twelve cases and emits stable bytes", () => {
  const first = runCli()
  const second = runCli()
  assert.equal(first.status, 0, first.stderr)
  assert.equal(first.stdout, second.stdout)
  const report = JSON.parse(first.stdout)
  assert.equal(report.cases.length, 12)
  assert.deepEqual(report.summary, { findings: 0, errors: 0, warnings: 0, byRule: {} })
  assert.match(first.stderr, /12 cases, 0 findings/)
})

test("the four arms are distinct where the record says they must be", () => {
  for (const record of loadRecords()) {
    assert.notEqual(record.arms.B.text.trim(), record.arms.C.text.trim(), `${record.case}: B == C`)
    assert.equal(record.arms.D.text, record.arms.C.text, `${record.case}: D is not the C text`)
    assert.equal(record.arms.D.contracts, CONTRACTS_PATH)
    for (const name of ARMS) assert.ok(record.arms[name].obligations.length > 0, `${record.case}/${name}`)
  }
})

/* --------------------------------------------------------- stale and loss --- */

function tempCorpusWith(mutate) {
  const root = mkdtempSync(join(tmpdir(), "controlled-language-"))
  cpSync(ARMS_DIR, join(root, "arms"), { recursive: true })
  mutate(join(root, "arms"))
  return root
}

test("a stale source hash is reported with the case and the rule", () => {
  const root = tempCorpusWith((dir) => {
    const file = join(dir, "01-implement-from-prompt-1.json")
    const record = readJson(file)
    record.sourceSha256 = "0".repeat(64)
    writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`)
  })
  try {
    const run = runCli(root)
    assert.equal(run.status, 1)
    const report = JSON.parse(run.stdout)
    const finding = report.cases.flatMap((item) => item.findings).find((item) => item.rule === "surface_stale")
    assert.ok(finding, run.stderr)
    assert.equal(finding.case, "01-implement-from-prompt-1")
    assert.match(run.stderr, /01-implement-from-prompt-1\s+surface_stale/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("a dropped obligation and a dropped literal are both named with the arm", () => {
  const root = tempCorpusWith((dir) => {
    const file = join(dir, "11-capture-idea-1.json")
    const record = readJson(file)
    record.arms.B.obligations = record.arms.B.obligations.slice(1)
    record.arms.C.text = record.arms.C.text.replaceAll("`docs/inbox`", "the inbox directory")
    record.arms.D.text = record.arms.C.text
    writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`)
  })
  try {
    const run = runCli(root)
    assert.equal(run.status, 1)
    const findings = JSON.parse(run.stdout).cases.flatMap((item) => item.findings)
    assert.ok(
      findings.some((item) => item.rule === "obligation_finding" && item.arm === "B" && item.id === "OB-1"),
      run.stderr,
    )
    assert.ok(
      findings.some((item) => item.rule === "literal_missing" && (item.arm === "C" || item.arm === "D")),
      run.stderr,
    )
    assert.match(run.stderr, /11-capture-idea-1 B\s+obligation_finding/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

/* --------------------------------------------------------------- profile --- */

function profile(text, overrides = {}) {
  return profileFindings(recordWith(overrides), "C", text)
}

test("profile v1 accepts a closed-modality sentence with an explicit actor", () => {
  assert.deepEqual(profile("The agent MUST read the file."), [])
  assert.deepEqual(profile("The agent SHOULD NOT skip the file."), [])
  assert.deepEqual(profile("The agent MAY read the file."), [])
  assert.deepEqual(profile("When the file is missing, the agent MUST stop."), [])
})

test("profile v1 rejects an open modality", () => {
  for (const text of ["The agent must read the file.", "The agent should read the file.", "Do not read the file."]) {
    const findings = profile(text)
    assert.ok(findings.some((item) => item.rule === "profile_modality_open"), text)
  }
})

test("profile v1 rejects a compound obligation", () => {
  const findings = profile("The agent MUST read the file and MUST write the file.")
  assert.ok(findings.some((item) => item.rule === "profile_compound"))
})

test("profile v1 rejects a sentence over the ceiling and honours a recorded exception", () => {
  const sentence = `The agent MUST ${Array.from({ length: 24 }, () => "check").join(" ")} the file.`
  assert.ok(profile(sentence).some((item) => item.rule === "profile_sentence_length"))
  const exceptions = [{ rule: "profile_sentence_length", sentence: "The agent MUST check", reason: "test" }]
  assert.deepEqual(profile(sentence, { exceptions }), [])
})

test("profile v1 rejects a condition after the action and a missing actor", () => {
  assert.ok(profile("The agent MUST stop when the file is missing.").some((item) => item.rule === "profile_condition_order"))
  assert.ok(profile("When the file is missing, MUST stop.").some((item) => item.rule === "profile_actor_missing"))
})

test("profile v1 requires a glossary noun before a third-person pronoun", () => {
  assert.ok(profile("It MUST stop.").some((item) => item.rule === "profile_pronoun"))
  assert.deepEqual(profile("The agent MUST keep it."), [])
})

/* -------------------------------------------------------------- literals --- */

test("the literal set keeps code spans, paths, ids, numbers and code lines", () => {
  const source = [
    "Read `docs/x.md` and keep 30 days.",
    "",
    "```sh",
    "node scripts/x.mjs .",
    "```",
    "",
    "See SPEC-0109 and AC-1.",
  ].join("\n")
  const kinds = new Set(surfaceLiterals(source).map((literal) => literal.kind))
  for (const kind of ["code-span", "path", "number", "code-line", "id"]) assert.ok(kinds.has(kind), kind)
  assert.deepEqual(missingLiterals(source, source), [])
})

test("a lost code span and a changed number are both losses", () => {
  const source = "Read `docs/x.md` and keep 30 days."
  assert.ok(missingLiterals(source, "Read the docs and keep 30 days.").some((literal) => literal.kind === "code-span"))
  assert.ok(missingLiterals(source, "Read `docs/x.md` and keep 31 days.").some((literal) => literal.kind === "number"))
})

/* --------------------------------------------------------------- staging --- */

test("staging builds every arm from the current file and leaves the rest byte-identical", () => {
  const before = gitStatus()
  const root = mkdtempSync(join(tmpdir(), "controlled-language-stage-"))
  try {
    let staged = 0
    for (const record of loadRecords()) {
      const rootSpec = copyRootOf(record.surface)
      assert.ok(rootSpec, `${record.case}: stageable surface`)
      const sourceDir = join(REPO, rootSpec.dir)
      for (const name of ARMS) {
        const arm = record.arms[name]
        const dest = join(root, record.case, name)
        const result = stageArm({ repoRoot: REPO, record, arm, dest })

        assert.equal(readFileSync(result.surfaceFile, "utf8"), arm.text, `${record.case}/${name}: surface`)
        const sourceFiles = filesUnder(sourceDir).map((file) => relative(sourceDir, file))
        const stagedFiles = filesUnder(dest).map((file) => relative(dest, file))
        const added = stagedFiles.filter((file) => !sourceFiles.includes(file))
        assert.deepEqual(added, arm.contracts ? [arm.contracts] : [], `${record.case}/${name}: added files`)
        for (const file of sourceFiles) {
          if (file === rootSpec.file) continue
          assert.deepEqual(
            readFileSync(join(dest, file)),
            readFileSync(join(sourceDir, file)),
            `${record.case}/${name}: ${file} changed`,
          )
        }
        if (arm.contracts) {
          const contracts = readJson(result.contractsFile)
          assert.deepEqual(contracts, contractsOf(arm.obligations))
          assert.deepEqual(
            contracts.map((item) => item.id),
            arm.obligations.map((item) => item.id),
          )
        }
        staged++
      }
    }
    assert.equal(staged, 36)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  assert.equal(gitStatus(), before, "staging writes nothing into the repository")
})

/* -------------------------------------------------------------- read-only --- */

test("the validator is read-only, offline and idempotent", () => {
  const cli = readFileSync(CLI, "utf8")
  const lib = readFileSync(LIB, "utf8")
  assert.doesNotMatch(cli, /writeFileSync|appendFileSync|createWriteStream|rmSync|unlinkSync/)
  assert.doesNotMatch(cli + lib, /fetch\(|node:http|node:https|node:net|chat\/completions/)
  assert.equal(cli.includes('"--fix"') || cli.includes("'--fix'"), false)

  const before = hashTree(CORPUS)
  const first = runCli()
  const second = runCli()
  assert.equal(first.stdout, second.stdout)
  assert.equal(before, hashTree(CORPUS), "a run writes nothing into the corpus")

  const empty = mkdtempSync(join(tmpdir(), "controlled-language-empty-"))
  try {
    const malformed = runCli(empty)
    assert.equal(malformed.status, 2)
    assert.match(malformed.stderr, /malformed corpus/)
  } finally {
    rmSync(empty, { recursive: true, force: true })
  }
})

test("the summary is a stable count by rule and severity", () => {
  const findings = [
    { rule: "surface_stale", severity: "error" },
    { rule: "literal_missing", severity: "error" },
    { rule: "literal_missing", severity: "error" },
  ]
  assert.deepEqual(countFindings(findings), {
    findings: 3,
    errors: 3,
    warnings: 0,
    byRule: { literal_missing: 2, surface_stale: 1 },
  })
  assert.ok(RULES.includes("surface_stale"))
})
