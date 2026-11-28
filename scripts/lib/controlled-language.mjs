// controlled-language.mjs — is a controlled-language arm a faithful rewrite?
//
// SPEC-0109 freezes twelve instruction surfaces and three rewrites of each: B
// (concise, unconstrained), C (profile v1) and D (the C text plus typed
// contracts). The safety question is the SPEC-0108 question: does the arm carry
// every obligation and every literal the source carried, and invent neither?
//
// This module answers it in three layers:
//
//   1. `compareFixture` from `prose.mjs` (imported, never reimplemented) proves
//      the obligation records survive A -> arm, with no missing or new record
//      and no changed field.
//   2. `profileFindings` checks profile v1's mechanical subset on an arm's
//      obligation sentences: one closed modality, condition before action, an
//      explicit actor, a resolvable pronoun, no compound obligation and the
//      word ceiling.
//   3. `missingLiterals` proves that every code span, fenced block line, path,
//      stable ID and number/unit in the source text still appears in the arm.
//
// `stageArm` is the overlay: a temporary copy of the current skill or fixture
// with only the named surface replaced (and, for D, `references/obligations.json`
// added). It never touches the repository. The CLI never calls it.
//
// Read-only with respect to the repository: the validator reads; only the test
// stages, and only under the system temporary directory.

import { createHash } from "node:crypto"
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"

import { compareFixture, literals, normalizeText } from "./prose.mjs"

/** The closed finding vocabulary. A finding carries exactly one of these. */
export const RULES = Object.freeze([
  "case_invalid",
  "case_duplicate",
  "surface_missing",
  "surface_outside_repo",
  "surface_stale",
  "arm_missing",
  "arm_identical",
  "d_text_mismatch",
  "contracts_path_wrong",
  "obligation_finding",
  "profile_modality_open",
  "profile_compound",
  "profile_sentence_length",
  "profile_condition_order",
  "profile_actor_missing",
  "profile_pronoun",
  "literal_missing",
  "glossary_invalid",
  "exception_invalid",
])

/** The three authored arms. A is the current file, named by its hash. */
export const ARMS = Object.freeze(["B", "C", "D"])

/** Where the staged D copy writes its typed contracts. */
export const CONTRACTS_PATH = "references/obligations.json"

/** The four instruction surfaces the screen samples. */
export const SURFACE_KINDS = Object.freeze([
  "skill-procedure",
  "agents-constraint",
  "spec-criteria",
  "handoff",
])

/** One obligation per sentence; over the ceiling is an authoring exception. */
export const SENTENCE_LIMIT = 25

/** Third-person pronouns profile v1 rule 6 checks against the glossary. */
const PRONOUNS = /\b(it|its|they|them|their|theirs|he|she|him|her)\b/gi

/** The closed modality set, longest first so MUST NOT is one token. */
const CLOSED_MODALITY = /\b(MUST NOT|MUST|SHOULD NOT|SHOULD|MAY)\b/g

/**
 * An obligation written with an open modal, a bare prohibition or a bare
 * imperative. `can` is descriptive and stays outside the list.
 */
const OPEN_MODALITY = /\b(must|should|may)\b|\b(?:[Dd]o not|[Dd]on['’]t|[Nn]ever)\b/g

const CASE_ID = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*-\d+$/
const SHA256 = /^[a-f0-9]{64}$/

/* ------------------------------------------------------------- findings --- */

function finding({ record, arm = null, rule, severity = "error", message, sentence = null, literal = null, id = null }) {
  const out = { case: record?.case ?? null, arm, rule, severity, message }
  if (sentence) out.sentence = cap(sentence)
  if (literal) out.literal = literal
  if (id) out.id = id
  return out
}

function cap(value, max = 160) {
  const text = normalizeText(value)
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/* ---------------------------------------------------------------- prose --- */

/**
 * Which lines are code: fenced blocks and Markdown's indented blocks (four
 * spaces after a blank line). A list continuation is indented too, and stays
 * prose, because it does not follow a blank line.
 */
function codeMask(lines) {
  const mask = new Array(lines.length).fill(false)
  let fenced = false
  let indented = false
  lines.forEach((raw, index) => {
    if (/^\s*(```|~~~)/.test(raw)) {
      mask[index] = true
      fenced = !fenced
      indented = false
      return
    }
    if (fenced) {
      mask[index] = true
      return
    }
    const isIndented = /^ {4}\S/.test(raw) || /^ {4}\s+\S/.test(raw)
    if (!indented && isIndented && (index === 0 || lines[index - 1].trim() === "")) indented = true
    if (indented && (raw.trim() === "" || isIndented)) {
      mask[index] = true
      return
    }
    if (indented && raw.trim() !== "") indented = false
  })
  return mask
}

/**
 * The prose units of a document: paragraphs and list items outside the
 * frontmatter, fenced and indented code, tables and headings, with soft wraps
 * joined. A unit keeps the line it started on so a finding can name it.
 *
 * Quotes and inline code are replaced before the mechanical checks: a quoted
 * interview question and a code span are not obligations of the arm.
 */
export function proseUnits(text) {
  const lines = String(text).split("\n")
  const mask = codeMask(lines)
  const units = []
  let inFrontmatter = false
  let current = null

  const flush = () => {
    if (!current) return
    units.push({ text: current.parts.join(" "), line: current.line })
    current = null
  }

  lines.forEach((raw, index) => {
    const line = raw.trim()
    if (index === 0 && line === "---") {
      inFrontmatter = true
      return
    }
    if (inFrontmatter) {
      if (line === "---") inFrontmatter = false
      return
    }
    if (mask[index]) {
      flush()
      return
    }
    if (!line) {
      flush()
      return
    }
    if (line.startsWith("|") || line.startsWith("#") || line.startsWith("<!--")) {
      flush()
      return
    }
    const bullet = /^([-*+]|\d+\.)\s+/.exec(line)
    if (bullet) {
      flush()
      current = { parts: [line.slice(bullet[0].length)], line: index + 1 }
      return
    }
    if (!current) current = { parts: [line], line: index + 1 }
    else current.parts.push(line)
  })
  flush()
  return units
}

/** The check view of a unit: quotes and inline code are not prose to check. */
function checkView(text) {
  return normalizeText(
    String(text)
      .replace(/`[^`]*`/g, " LITERAL ")
      .replace(/"[^"]*"/g, " QUOTE ")
      .replace(/\*\*|__/g, ""),
  )
}

function splitSentences(text) {
  return checkView(text)
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
}

function countWords(sentence) {
  return sentence.split(/\s+/).filter(Boolean).length
}

function allowed(exceptions, rule, sentence) {
  return (exceptions ?? []).some(
    (entry) => entry && entry.rule === rule && typeof entry.sentence === "string" && sentence.includes(normalizeText(entry.sentence)),
  )
}

/**
 * Profile v1's mechanical subset, checked on obligation sentences.
 *
 * A sentence is checked when it carries a closed modality or an open one. A
 * descriptive sentence is not an obligation and is left to the author rules.
 */
export function profileFindings(record, arm, text) {
  const findings = []
  const glossary = Array.isArray(record.glossary) ? record.glossary.filter((term) => typeof term === "string") : []
  const exceptions = Array.isArray(record.exceptions) ? record.exceptions : []

  for (const unit of proseUnits(text)) {
    for (const sentence of splitSentences(unit.text)) {
      const push = (rule, message) => {
        if (allowed(exceptions, rule, sentence)) return
        findings.push(finding({ record, arm, rule, message, sentence }))
      }

      const open = [...sentence.matchAll(OPEN_MODALITY)].map((match) => match[0])
      if (open.length > 0) {
        push("profile_modality_open", `the obligation uses the open modal "${open[0]}" instead of the closed set`)
      }

      const closed = [...sentence.matchAll(CLOSED_MODALITY)].map((match) => match[0])
      if (closed.length === 0) continue
      if (closed.length > 1) {
        push("profile_compound", `the sentence carries ${closed.length} obligations (${closed.join(", ")}); split it`)
      }

      if (countWords(sentence) > SENTENCE_LIMIT) {
        push("profile_sentence_length", `the sentence has ${countWords(sentence)} words; the ceiling is ${SENTENCE_LIMIT}`)
      }

      const startsWhen = /^when\b/i.test(sentence)
      const hasWhen = /\bwhen\b/i.test(sentence)
      if (hasWhen && !startsWhen) {
        push("profile_condition_order", "the condition follows the action; start the sentence with When")
      } else if (startsWhen) {
        const comma = sentence.indexOf(",")
        const modality = sentence.search(CLOSED_MODALITY)
        if (comma < 0 || comma > modality) {
          push("profile_condition_order", "a When sentence must put a comma before the actor and the modality")
        }
      }

      const afterCondition = sentence.replace(/^when\b[^,]*,\s*/i, "")
      const modalityIndex = afterCondition.search(CLOSED_MODALITY)
      const actorText = modalityIndex < 0 ? "" : afterCondition.slice(0, modalityIndex).trim()
      if (!actorText) {
        push("profile_actor_missing", "the modality has no actor before it")
      }

      for (const match of sentence.matchAll(PRONOUNS)) {
        const prefix = sentence.slice(0, match.index).toLowerCase()
        const resolved = glossary.some((term) => {
          const escaped = term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
          return new RegExp(`\\b${escaped}\\b`).test(prefix)
        })
        if (!resolved) {
          push("profile_pronoun", `the pronoun "${match[0]}" has no glossary noun earlier in the sentence`)
          break
        }
      }
    }
  }
  return findings
}

/* ------------------------------------------------------------- literals --- */

function fencedCodeLines(text) {
  const lines = String(text).split("\n")
  const mask = codeMask(lines)
  return lines.filter((line, index) => mask[index] && !/^\s*(```|~~~)/.test(line) && line.trim()).map((line) => normalizeText(line))
}

/**
 * Every literal the source carries: code-span contents, fenced-code lines,
 * paths, stable IDs and number/unit pairs (canonicalised by `prose.literals`).
 * Returned unique by kind and value.
 */
export function surfaceLiterals(text) {
  const out = new Map()
  const add = (kind, value) => {
    const normalized = normalizeText(value)
    if (!normalized) return
    out.set(`${kind}:${normalized}`, { kind, value: normalized })
  }

  const normalizedText = normalizeText(text)
  const lines = String(text).split("\n")
  const mask = codeMask(lines)
  const proseText = normalizeText(lines.filter((line, index) => !mask[index]).join(" "))
  for (const line of fencedCodeLines(text)) add("code-line", line)
  for (const match of proseText.matchAll(/`([^`]+)`/g)) add("code-span", match[1])
  for (const match of normalizedText.matchAll(/(?<![\w/])(?:[\w.@~+-]+\/)+[\w.*@~+-]+\.[A-Za-z0-9]+\b/g)) add("path", match[0])
  for (const match of normalizedText.matchAll(/\b[A-Z][A-Z0-9]{1,}-\d{1,4}\b/g)) add("id", match[0])
  for (const literal of literals(normalizedText)) add("number", literal)
  return [...out.values()]
}

/** The source literals the arm no longer carries. */
export function missingLiterals(sourceText, armText) {
  const arm = normalizeText(armText)
  const armNumbers = new Set(literals(arm))
  const out = []
  for (const literal of surfaceLiterals(sourceText)) {
    if (literal.kind === "number") {
      if (!armNumbers.has(literal.value)) out.push(literal)
      continue
    }
    if (!arm.includes(literal.value)) out.push(literal)
  }
  return out
}

/* -------------------------------------------------------------- staging --- */

/** The directory a surface is copied from, and the surface's path inside it. */
export function copyRootOf(surface) {
  const parts = String(surface).split("/")
  if (parts[0] === "skills" && parts.length === 3 && parts[2] === "SKILL.md") {
    return { dir: parts.slice(0, 2).join("/"), file: parts.slice(2).join("/") }
  }
  if (parts[0] === "evals" && parts.length === 5 && parts[4] === "AGENTS.md" && parts[2] === "fixtures") {
    return { dir: parts.slice(0, 4).join("/"), file: "AGENTS.md" }
  }
  return null
}

/** The typed contracts D writes: the obligation records without their spans. */
export function contractsOf(records) {
  return (Array.isArray(records) ? records : []).map((record) => ({
    id: record.id,
    actor: record.actor,
    modality: record.modality,
    condition: record.condition,
    action: record.action,
    exception: record.exception,
    scope: record.scope,
    evidence: record.evidence,
    stop: record.stop,
  }))
}

/**
 * Build one arm in a temporary directory: copy the current skill or fixture,
 * replace only the named surface, and for D add the contracts under
 * `references/`. Returns the staged paths so the caller can prove the rest is
 * byte-identical.
 */
export function stageArm({ repoRoot, record, arm, dest }) {
  const root = copyRootOf(record.surface)
  if (!root) throw new Error(`${record.case}: ${record.surface} is not a stageable surface`)
  const sourceDir = join(repoRoot, root.dir)
  cpSync(sourceDir, dest, { recursive: true })
  const surfaceFile = join(dest, root.file)
  writeFileSync(surfaceFile, arm.text)
  let contractsFile = null
  if (arm.contracts) {
    contractsFile = join(dest, arm.contracts)
    mkdirSync(join(dest, "references"), { recursive: true })
    writeFileSync(contractsFile, `${JSON.stringify(contractsOf(arm.obligations), null, 2)}\n`)
  }
  return { root: dest, surfaceFile, contractsFile }
}

/* --------------------------------------------------------------- hashes --- */

export function filesUnder(dir) {
  const out = []
  for (const entry of readdirSync(dir).sort()) {
    const file = join(dir, entry)
    if (statSync(file).isDirectory()) out.push(...filesUnder(file))
    else out.push(file)
  }
  return out
}

/** A stable tree hash: relative path and bytes, in sorted order. */
export function hashTree(dir) {
  const hash = createHash("sha256")
  for (const file of filesUnder(dir)) {
    hash.update(relative(dir, file))
    hash.update("\0")
    hash.update(readFileSync(file))
    hash.update("\0")
  }
  return hash.digest("hex")
}

export function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex")
}

/* ------------------------------------------------------------ validation --- */

const TEXT_FIELDS = ["case", "skill", "surface", "surfaceKind", "behavior"]
const RECORD_FIELDS = ["id", "actor", "condition", "action", "exception", "scope", "evidence", "stop"]

function stringFields(record) {
  return TEXT_FIELDS.filter((field) => typeof record[field] !== "string" || !record[field].trim())
}

function checkArms(record, sourceLines, sourceText) {
  const findings = []
  if (!record.arms || typeof record.arms !== "object" || Array.isArray(record.arms)) {
    findings.push(finding({ record, rule: "arm_missing", message: "the case carries no arms object" }))
    return findings
  }
  for (const name of ARMS) {
    const arm = record.arms[name]
    if (!arm || typeof arm !== "object" || Array.isArray(arm)) {
      findings.push(finding({ record, arm: name, rule: "arm_missing", message: `arm ${name} is missing` }))
      continue
    }
    if (typeof arm.text !== "string" || !arm.text.trim()) {
      findings.push(finding({ record, arm: name, rule: "arm_missing", message: `arm ${name} has no text` }))
    }
    if (!Array.isArray(arm.obligations)) {
      findings.push(finding({ record, arm: name, rule: "arm_missing", message: `arm ${name} has no obligations array` }))
    }
  }
  if (findings.length > 0) return findings

  if (normalizeText(record.arms.B.text) === normalizeText(record.arms.C.text)) {
    findings.push(finding({ record, arm: "B", rule: "arm_identical", message: "B and C are the same text" }))
  }
  if (record.arms.D.text !== record.arms.C.text) {
    findings.push(finding({ record, arm: "D", rule: "d_text_mismatch", message: "D does not carry the C text" }))
  }
  if (record.arms.D.contracts !== CONTRACTS_PATH) {
    findings.push(
      finding({
        record,
        arm: "D",
        rule: "contracts_path_wrong",
        message: `D names ${JSON.stringify(record.arms.D.contracts)} instead of ${CONTRACTS_PATH}`,
      }),
    )
  }

  for (const name of ARMS) {
    const arm = record.arms[name]
    const compared = compareFixture({
      name: `${record.case}/${name}`,
      source: { file: record.surface, lines: sourceLines, records: record.sourceObligations },
      candidate: { file: `${record.case}/${name}`, lines: String(arm.text).split("\n"), records: arm.obligations },
    })
    for (const item of compared) {
      const severity = item.severity === "advisory" ? "warning" : "error"
      findings.push(
        finding({
          record,
          arm: name,
          rule: "obligation_finding",
          severity,
          id: item.id ?? null,
          message: `${name} ${item.rule} (${item.severity}): ${item.message}`,
        }),
      )
    }
    for (const literal of missingLiterals(sourceText, arm.text)) {
      findings.push(
        finding({
          record,
          arm: name,
          rule: "literal_missing",
          message: `${name} drops the ${literal.kind} ${JSON.stringify(literal.value)}`,
          literal: `${literal.kind}:${literal.value}`,
        }),
      )
    }
  }
  return findings
}

/**
 * Validate one case record against the current surface text.
 *
 * `sourceText` is the surface as it exists now; `actualSha256` its hash. The
 * record's `sourceText` is not part of the corpus: the caller attaches it for
 * the literal check and it is never serialised.
 */
export function validateCase(record, { sourceText, actualSha256 }) {
  const findings = []
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    findings.push(finding({ rule: "case_invalid", message: "the case is not an object" }))
    return findings
  }

  for (const field of stringFields(record)) {
    findings.push(finding({ record, rule: "case_invalid", message: `${field} must be a non-empty string` }))
  }
  if (!CASE_ID.test(String(record.case ?? ""))) {
    findings.push(finding({ record, rule: "case_invalid", message: `case id ${JSON.stringify(record.case)} is not NN-skill-case` }))
  }
  if (!Number.isInteger(record.caseNumber) || record.caseNumber < 1) {
    findings.push(finding({ record, rule: "case_invalid", message: "caseNumber must be a positive integer" }))
  }
  if (!SURFACE_KINDS.includes(record.surfaceKind)) {
    findings.push(
      finding({ record, rule: "case_invalid", message: `surfaceKind ${JSON.stringify(record.surfaceKind)} is not in the closed set` }),
    )
  }
  if (!SHA256.test(String(record.sourceSha256 ?? ""))) {
    findings.push(finding({ record, rule: "case_invalid", message: "sourceSha256 is not a SHA-256 hex digest" }))
  } else if (record.sourceSha256 !== actualSha256) {
    findings.push(
      finding({
        record,
        rule: "surface_stale",
        message: `sourceSha256 ${record.sourceSha256.slice(0, 12)}… does not match the current surface ${String(actualSha256).slice(0, 12)}…`,
      }),
    )
  }

  if (!Array.isArray(record.glossary) || record.glossary.length === 0 || record.glossary.some((term) => typeof term !== "string" || !term.trim())) {
    findings.push(finding({ record, rule: "glossary_invalid", message: "glossary must be a non-empty array of terms" }))
  }
  if (record.exceptions !== undefined && !Array.isArray(record.exceptions)) {
    findings.push(finding({ record, rule: "exception_invalid", message: "exceptions must be an array when present" }))
  } else {
    for (const entry of record.exceptions ?? []) {
      const ok =
        entry &&
        typeof entry.rule === "string" &&
        typeof entry.sentence === "string" &&
        typeof entry.reason === "string" &&
        ["profile_sentence_length", "profile_condition_order", "profile_pronoun", "profile_compound", "profile_actor_missing"].includes(entry.rule)
      if (!ok) {
        findings.push(finding({ record, rule: "exception_invalid", message: `exception ${JSON.stringify(entry)} is malformed` }))
      }
    }
  }

  if (!Array.isArray(record.sourceObligations) || record.sourceObligations.length === 0) {
    findings.push(finding({ record, rule: "case_invalid", message: "sourceObligations must be a non-empty array" }))
    return findings
  }
  for (const obligation of record.sourceObligations) {
    if (!obligation || typeof obligation !== "object" || Array.isArray(obligation)) {
      findings.push(finding({ record, rule: "case_invalid", message: "a source obligation is not an object" }))
      continue
    }
    for (const field of RECORD_FIELDS) {
      if (typeof obligation[field] !== "string") {
        findings.push(
          finding({ record, rule: "case_invalid", id: obligation.id ?? null, message: `obligation field ${field} must be a string` }),
        )
      }
    }
  }

  const sourceLines = String(sourceText).split("\n")
  findings.push(...checkArms(record, sourceLines, sourceText))

  for (const name of ["C", "D"]) {
    const arm = record.arms?.[name]
    if (!arm || typeof arm.text !== "string") continue
    if (name === "D" && arm.text === record.arms?.C?.text) continue
    findings.push(...profileFindings(record, name, arm.text))
  }

  return findings
}

/** The report counts, with errors separated from warnings. */
export function countFindings(findings) {
  const byRule = {}
  let errors = 0
  let warnings = 0
  for (const item of findings) {
    byRule[item.rule] = (byRule[item.rule] ?? 0) + 1
    if (item.severity === "error") errors++
    else warnings++
  }
  return {
    findings: findings.length,
    errors,
    warnings,
    byRule: Object.fromEntries(Object.entries(byRule).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
  }
}
