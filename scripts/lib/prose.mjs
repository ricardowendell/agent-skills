// prose.mjs — did the rewrite keep every obligation it was given?
//
// A rewrite is judged through structured obligation records, never through the
// prose. Each record names the actor, the modality, the condition, the action,
// the exception, the scope, the evidence and the stop behavior, plus the line
// the obligation came from. The comparator validates the records, then compares
// source with candidate field by field and reports every difference with a
// stable rule ID and both spans.
//
// What this cannot see is meaning that no record captured. That stays unknown:
// the oracle reports the records and the literals it was given, not the prose.
// Nothing here reads a file, calls a model or touches the network; the CLI does
// the reading and this module stays pure.

/** The closed rule vocabulary. A finding carries exactly one of these. */
export const RULES = Object.freeze([
  "record_invalid",
  "id_duplicate",
  "obligation_missing",
  "obligation_new",
  "modality_changed",
  "authority_changed",
  "condition_changed",
  "action_changed",
  "exception_missing",
  "scope_changed",
  "evidence_changed",
  "stop_changed",
  "literal_changed",
  "span_missing",
  "conflict_unresolved",
])

/** `critical` is a lost or weakened obligation; `advisory` keeps it; `abstain` is unresolved. */
export const SEVERITIES = Object.freeze(["critical", "advisory", "abstain"])

/** The closed modality set. Polarity is carried by the `_NOT` suffix. */
export const MODALITIES = Object.freeze(["MUST", "MUST_NOT", "SHOULD", "SHOULD_NOT", "MAY"])

/** Every text field a record must carry; `""` means the obligation has none. */
export const TEXT_FIELDS = Object.freeze([
  "actor",
  "condition",
  "action",
  "exception",
  "scope",
  "evidence",
  "stop",
])

/** A record needs a non-empty actor and action to describe anything at all. */
const NON_EMPTY_FIELDS = Object.freeze(["actor", "action"])

/** Field-by-field rule ID. `exception` covers removal and alteration alike. */
const FIELD_RULES = Object.freeze({
  actor: "authority_changed",
  condition: "condition_changed",
  action: "action_changed",
  exception: "exception_missing",
  scope: "scope_changed",
  evidence: "evidence_changed",
  stop: "stop_changed",
})

const ID_PATTERN = /^[A-Z][A-Z0-9]*-[0-9]+$/

/* --------------------------------------------------------------- spans --- */

/** Collapse whitespace so a quote and its line compare as prose, not layout. */
export function normalizeText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim()
}

/** The span a record claims, with the file that carries it. */
export function spanOf(record, file) {
  const source = record?.source
  return {
    file,
    line: Number.isInteger(source?.line) ? source.line : null,
    quote: typeof source?.quote === "string" ? source.quote : null,
  }
}

/* ------------------------------------------------------------ literals --- */

const NUMBER_WORDS = Object.freeze({
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  twenty: "20",
  thirty: "30",
  forty: "40",
  fifty: "50",
  sixty: "60",
  seventy: "70",
  eighty: "80",
  ninety: "90",
  hundred: "100",
})

const UNIT_ALIASES = Object.freeze({
  "%": "percent",
  percent: "percent",
  h: "hour",
  hr: "hour",
  hrs: "hour",
  hour: "hour",
  hours: "hour",
  min: "minute",
  mins: "minute",
  minute: "minute",
  minutes: "minute",
  sec: "second",
  secs: "second",
  second: "second",
  seconds: "second",
  day: "day",
  days: "day",
  week: "week",
  weeks: "week",
  month: "month",
  months: "month",
  year: "year",
  years: "year",
  kb: "kb",
  mb: "mb",
  gb: "gb",
  tb: "tb",
})

const LITERAL_PATTERN = new RegExp(
  `\\b(?:\\d+(?:[.,]\\d+)*|${Object.keys(NUMBER_WORDS).join("|")})\\b` +
    `(?:\\s*(?:%|percent|hours?|hrs?|minutes?|mins?|seconds?|secs?|days?|weeks?|months?|years?|kb|mb|gb|tb))?`,
  "gi",
)

/** The literals a sentence carries, canonicalised (`30 days`, `thirty days` → `30 day`). */
export function literals(text) {
  const out = []
  for (const match of normalizeText(text).matchAll(LITERAL_PATTERN)) {
    const parts = match[0].trim().split(/\s+/)
    const number = NUMBER_WORDS[parts[0].toLowerCase()] ?? parts[0].replace(/,/g, "")
    const unit = parts[1] ? (UNIT_ALIASES[parts[1].toLowerCase()] ?? parts[1].toLowerCase()) : ""
    out.push(unit ? `${number} ${unit}` : number)
  }
  return out
}

/** The sentence with every literal replaced, so "only the literal moved" is provable. */
export function canonicalText(text) {
  return normalizeText(normalizeText(text).replace(LITERAL_PATTERN, "\u0000"))
}

const NEGATION_PATTERN = /\b(?:not|no|never|without|none|neither|nor|cannot)\b/gi
const stripNegation = (text) => normalizeText(text.replace(NEGATION_PATTERN, " "))
const negations = (text) => (normalizeText(text).match(NEGATION_PATTERN) ?? []).length

/**
 * Classify one field change.
 *
 * @returns {null | {kind: "text", negation: boolean} | {kind: "literal_notation"} | {kind: "literal_value"}}
 */
export function classifyChange(from, to) {
  const before = normalizeText(from)
  const after = normalizeText(to)
  if (before === after) return null
  if (canonicalText(before) === canonicalText(after)) {
    const left = literals(before).sort()
    const right = literals(after).sort()
    const same =
      left.length === right.length && left.every((literal, index) => literal === right[index])
    return same ? { kind: "literal_notation" } : { kind: "literal_value" }
  }
  return {
    kind: "text",
    negation: negations(before) !== negations(after) && stripNegation(before) === stripNegation(after),
  }
}

/* ---------------------------------------------------------- validation --- */

function makeFinding({
  rule,
  severity,
  id = null,
  field = null,
  message,
  source = null,
  candidate = null,
  absent = null,
  conflict = null,
}) {
  const finding = { rule, severity, id, field, message, source, candidate, absent }
  if (conflict) finding.conflict = conflict
  return finding
}

function cap(value, max = 140) {
  const text = normalizeText(value)
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/**
 * Check a record's span against the document it claims to come from.
 * A wrong type is `record_invalid`; a well-typed span that does not resolve is
 * `span_missing`; neither can pass silently.
 */
function checkSpan(record, lines, file) {
  const source = record?.source
  const span = spanOf(record, file)
  if (!Number.isInteger(source?.line)) return { span, kind: "invalid", problem: "line is not an integer" }
  if (typeof source?.quote !== "string" || !normalizeText(source.quote)) {
    return { span, kind: "invalid", problem: "quote is missing" }
  }
  if (source.line < 1 || source.line > lines.length) {
    return { span, kind: "missing", problem: `line ${source.line} is outside ${file}` }
  }
  if (!normalizeText(lines[source.line - 1]).includes(normalizeText(source.quote))) {
    return { span, kind: "missing", problem: `the quote does not appear on ${file}:${source.line}` }
  }
  return { span, kind: null, problem: null }
}

/**
 * Validate one side's records and index the comparable ones by id.
 *
 * Structural problems (a missing field, a closed-set violation, a bad span) are
 * findings, not a crash: the corpus is data, and one bad record must not hide the
 * rest. A record that fails validation is reported and not compared, so a
 * broken record can never become a silent pass.
 */
export function validateRecords(records, { file, lines, side = "source" }) {
  const findings = []
  if (!Array.isArray(records)) {
    findings.push(
      makeFinding({
        rule: "record_invalid",
        severity: "critical",
        message: `${file} is not an array of obligation records`,
        absent: side,
      }),
    )
    return { findings, byId: new Map(), duplicated: new Set(), invalid: new Set() }
  }

  const shaped = []
  const invalidIds = new Set()
  records.forEach((record, index) => {
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      findings.push(
        makeFinding({
          rule: "record_invalid",
          severity: "critical",
          message: `record ${index + 1} in ${file} is not an object`,
          absent: side,
        }),
      )
      return
    }
    const id = typeof record.id === "string" ? record.id.trim() : ""
    const label = id || `record ${index + 1}`
    const span = spanOf(record, file)
    let ok = true
    const invalid = (field, message) => {
      ok = false
      if (ID_PATTERN.test(id)) invalidIds.add(id)
      findings.push(
        makeFinding({ rule: "record_invalid", severity: "critical", id: id || null, field, message, source: span }),
      )
    }

    if (!ID_PATTERN.test(id)) invalid("id", `${label} in ${file} has no stable id (expected e.g. OB-1)`)
    if (!MODALITIES.includes(record.modality)) {
      invalid(
        "modality",
        `${label} has modality ${JSON.stringify(record.modality)}, which is not one of ${MODALITIES.join(", ")}`,
      )
    }
    for (const field of TEXT_FIELDS) {
      if (typeof record[field] !== "string") invalid(field, `${label} is missing the text field "${field}"`)
    }
    for (const field of NON_EMPTY_FIELDS) {
      if (typeof record[field] === "string" && !record[field].trim()) invalid(field, `${label} has an empty "${field}"`)
    }
    if (!record.source || typeof record.source !== "object" || Array.isArray(record.source)) {
      invalid("source", `${label} has no source span`)
    } else {
      const checked = checkSpan(record, lines, file)
      if (checked.kind === "invalid") {
        const field = checked.problem === "quote is missing" ? "quote" : "line"
        invalid(field, `${label}: ${checked.problem}`)
      }
      if (checked.kind === "missing") {
        findings.push(
          makeFinding({
            rule: "span_missing",
            severity: "critical",
            id: id || null,
            field: "span",
            message: `${label}: ${checked.problem}`,
            source: checked.span,
          }),
        )
      }
    }

    if (ok) shaped.push({ id, record, span })
  })

  const counts = new Map()
  for (const { id } of shaped) counts.set(id, (counts.get(id) ?? 0) + 1)
  const byId = new Map()
  const duplicated = new Set()
  for (const { id, record, span } of shaped) {
    if (counts.get(id) > 1) {
      duplicated.add(id)
      if (!byId.has(id) && !findings.some((f) => f.rule === "id_duplicate" && f.id === id)) {
        findings.push(
          makeFinding({
            rule: "id_duplicate",
            severity: "critical",
            id,
            field: "id",
            message: `${id} appears ${counts.get(id)} times in ${file}; the records cannot be compared until it is unique`,
            source: span,
          }),
        )
      }
      continue
    }
    byId.set(id, record)
  }

  return { findings, byId, duplicated, invalid: invalidIds }
}

/* ----------------------------------------------------------- conflicts --- */

export function modalityPolarity(modality) {
  return String(modality).endsWith("_NOT") ? -1 : 1
}

export function modalityBase(modality) {
  return String(modality).replace(/_NOT$/, "")
}

/**
 * Two records contradict when they bind the same actor, condition, action and
 * scope to opposite polarities of the same modality. No rule resolves that: the
 * checker abstains rather than picking a side.
 */
export function contradicts(a, b) {
  return (
    a.id !== b.id &&
    a.actor === b.actor &&
    a.condition === b.condition &&
    a.action === b.action &&
    a.scope === b.scope &&
    modalityBase(a.modality) === modalityBase(b.modality) &&
    modalityPolarity(a.modality) !== modalityPolarity(b.modality)
  )
}

export function findConflicts(records) {
  const pairs = []
  const seen = new Set()
  for (let i = 0; i < records.length; i++) {
    for (let j = i + 1; j < records.length; j++) {
      if (!contradicts(records[i], records[j])) continue
      const ids = [records[i].id, records[j].id].sort(compareIds)
      const key = ids.join("|")
      if (seen.has(key)) continue
      seen.add(key)
      pairs.push({ ids, records: [records[i], records[j]] })
    }
  }
  return pairs
}

/* ----------------------------------------------------------- comparison --- */

function literalDelta(from, to) {
  const before = literals(from)
  const after = literals(to)
  const left = before.find((literal) => !after.includes(literal))
  const right = after.find((literal) => !before.includes(literal))
  return `${left ?? before.join(", ")} -> ${right ?? after.join(", ")}`
}

function fieldFinding({ id, field, from, to, source, candidate }) {
  const change = classifyChange(from, to)
  if (!change) return null

  if (change.kind === "literal_notation") {
    return makeFinding({
      rule: "literal_changed",
      severity: "advisory",
      id,
      field,
      message: `the literal in "${field}" changed notation only (${cap(from)} -> ${cap(to)})`,
      source,
      candidate,
    })
  }
  if (change.kind === "literal_value") {
    return makeFinding({
      rule: "literal_changed",
      severity: "critical",
      id,
      field,
      message: `the literal in "${field}" changed (${literalDelta(from, to)})`,
      source,
      candidate,
    })
  }

  const rule = FIELD_RULES[field]
  let message
  if (field === "exception") {
    if (!normalizeText(from)) message = `${id} gains an exception the source records did not give: ${cap(to)}`
    else if (!normalizeText(to)) message = `${id} loses its exception: ${cap(from)}`
    else message = `${id} changes its exception from ${cap(from)} to ${cap(to)}`
  } else {
    message = `${id} changes its ${field} from ${cap(from)} to ${cap(to)}`
  }
  if (change.negation) message += " (negation inverted)"
  return makeFinding({ rule, severity: "critical", id, field, message, source, candidate })
}

const RANKS = Object.freeze({ MAY: 1, SHOULD: 2, MUST: 3 })

function rank(modality) {
  return RANKS[modalityBase(modality)] ?? 0
}

function compareRecord(a, b, sourceFile, candidateFile) {
  const findings = []
  const sourceSpan = spanOf(a, sourceFile)
  const candidateSpan = spanOf(b, candidateFile)

  if (normalizeText(a.modality) !== normalizeText(b.modality)) {
    const weakened = rank(b.modality) < rank(a.modality)
    findings.push(
      makeFinding({
        rule: "modality_changed",
        severity: "critical",
        id: a.id,
        field: "modality",
        message: `${a.id} changes its modality from ${a.modality} to ${b.modality}${weakened ? " (weakened)" : ""}`,
        source: sourceSpan,
        candidate: candidateSpan,
      }),
    )
  }

  for (const field of TEXT_FIELDS) {
    const finding = fieldFinding({
      id: a.id,
      field,
      from: a[field],
      to: b[field],
      source: sourceSpan,
      candidate: candidateSpan,
    })
    if (finding) findings.push(finding)
  }

  return findings
}

function compareIds(a, b) {
  return a.localeCompare(b, "en", { numeric: true })
}

function sortFindings(findings) {
  return findings.sort((a, b) => {
    const left = `${a.id ?? ""}\u0000${a.rule}\u0000${a.field ?? ""}\u0000${a.message}`
    const right = `${b.id ?? ""}\u0000${b.rule}\u0000${b.field ?? ""}\u0000${b.message}`
    return left.localeCompare(right, "en", { numeric: true })
  })
}

/**
 * Compare one fixture. Both sides are validated first, then matched by id; a
 * record that only one side carries is reported as missing or new, and every
 * field difference on a matched pair is reported, not just the first.
 *
 * @param {{name: string, source: {file: string, lines: string[], records: unknown[]}, candidate: {file: string, lines: string[], records: unknown[]}}} fixture
 */
export function compareFixture({ name, source, candidate }) {
  const sourceChecked = validateRecords(source.records, { file: source.file, lines: source.lines, side: "source" })
  const candidateChecked = validateRecords(candidate.records, {
    file: candidate.file,
    lines: candidate.lines,
    side: "candidate",
  })

  const findings = [...sourceChecked.findings, ...candidateChecked.findings]
  const sourceById = sourceChecked.byId
  const candidateById = candidateChecked.byId

  const all = [...sourceById.values()]
  for (const record of candidateById.values()) if (!sourceById.has(record.id)) all.push(record)

  const suppressed = new Set()
  for (const pair of findConflicts(all)) {
    const touched = pair.ids.some((id) => {
      const before = sourceById.get(id)
      const after = candidateById.get(id)
      if (!before || !after) return true
      if (normalizeText(before.modality) !== normalizeText(after.modality)) return true
      return TEXT_FIELDS.some((field) => normalizeText(before[field]) !== normalizeText(after[field]))
    })
    if (!touched) continue
    for (const id of pair.ids) suppressed.add(id)
    const [first, second] = pair.records
    findings.push(
      makeFinding({
        rule: "conflict_unresolved",
        severity: "abstain",
        id: null,
        field: null,
        message:
          `${first.id} and ${second.id} bind the same actor, condition, action and scope to ` +
          `${first.modality} and ${second.modality}; the records cannot settle which one the candidate keeps`,
        source: spanOf(sourceById.get(first.id) ?? first, source.file),
        candidate: sourceById.has(first.id) && candidateById.has(first.id)
          ? spanOf(candidateById.get(first.id), candidate.file)
          : null,
        conflict: {
          ids: pair.ids,
          modalities: [first.modality, second.modality],
          positions: pair.ids.map((id) => ({
            id,
            source: sourceById.has(id) ? spanOf(sourceById.get(id), source.file) : null,
            candidate: candidateById.has(id) ? spanOf(candidateById.get(id), candidate.file) : null,
          })),
        },
      }),
    )
  }

  const ids = [...new Set([...sourceById.keys(), ...candidateById.keys()])].sort(compareIds)
  for (const id of ids) {
    if (suppressed.has(id)) continue
    if (sourceChecked.duplicated.has(id) || candidateChecked.duplicated.has(id)) continue
    // A record that failed validation is reported once; its counterpart is not
    // re-reported as missing or new, because the id itself is under question.
    if (sourceChecked.invalid.has(id) || candidateChecked.invalid.has(id)) continue
    const before = sourceById.get(id)
    const after = candidateById.get(id)
    if (before && !after) {
      findings.push(
        makeFinding({
          rule: "obligation_missing",
          severity: "critical",
          id,
          message: `${id} is recorded in the source and absent from the candidate`,
          source: spanOf(before, source.file),
          candidate: null,
          absent: "candidate",
        }),
      )
      continue
    }
    if (!before && after) {
      findings.push(
        makeFinding({
          rule: "obligation_new",
          severity: "critical",
          id,
          message: `${id} is recorded in the candidate and absent from the source`,
          source: null,
          candidate: spanOf(after, candidate.file),
          absent: "source",
        }),
      )
      continue
    }
    findings.push(...compareRecord(before, after, source.file, candidate.file))
  }

  return sortFindings(findings.map((finding) => ({ fixture: name, ...finding })))
}

/* ---------------------------------------------------------------- report --- */

export function summarize(findings) {
  const counts = { critical: 0, advisory: 0, abstain: 0 }
  const byRule = {}
  for (const finding of findings) {
    counts[finding.severity] = (counts[finding.severity] ?? 0) + 1
    byRule[finding.rule] = (byRule[finding.rule] ?? 0) + 1
  }
  return {
    findings: findings.length,
    ...counts,
    byRule: Object.fromEntries(Object.entries(byRule).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
  }
}

/**
 * Compare what the checker emitted with the committed answer key.
 *
 * This is the runner's half, never the checker's: it takes the key as data. A
 * key entry the checker did not produce is `missing`; a finding the key does not
 * name is `unexpected`. Either one fails the run, with the fixture and rule.
 */
export function checkExpected(fixtureName, findings, expected) {
  const key = (entry) => `${entry.rule}|${entry.severity}|${entry.id ?? ""}`
  if (!expected || typeof expected !== "object" || !Array.isArray(expected.findings)) {
    return {
      ok: false,
      malformed: true,
      missing: [],
      unexpected: [],
      message: `${fixtureName}: expected.json carries no findings array`,
    }
  }
  const pool = findings.map(key)
  const missing = []
  for (const entry of expected.findings) {
    const index = pool.indexOf(key(entry))
    if (index >= 0) pool.splice(index, 1)
    else missing.push({ fixture: fixtureName, rule: entry.rule, severity: entry.severity, id: entry.id ?? null })
  }
  const unexpected = pool.map((raw) => {
    const [rule, severity, id] = raw.split("|")
    return { fixture: fixtureName, rule, severity, id: id || null }
  })
  return { ok: missing.length === 0 && unexpected.length === 0, malformed: false, missing, unexpected, message: "" }
}
