// correction-proposal.mjs — the correction proposal contract and the rules arm.
//
// SPEC-0112 freezes one proposal record so every arm of issue #24 proposes the
// same thing: source references drawn from the supplied candidates, a narrow
// applicability, a rationale status, one evaluation, one existing target and no
// promotion. The validator accepts a well-formed record and rejects every
// malformed class with a named error, including an unknown or non-candidate
// source, a duplicate proposal id, a stale context digest, an invalid target, a
// forbidden promotion and an inferred rationale that does not require
// confirmation.
//
// The rules arm is the offline baseline. It resolves the cited sources and
// duplicate ids first, then the class, applicability, recurrence, ambiguity and
// confirmed-versus-inferred status, and it abstains with a named reason where
// the frozen evidence cannot support a proposal. It never calls a model, opens a
// socket or writes anything.
//
// Pure functions: no filesystem access, no clock, no randomness.

import { createHash } from "node:crypto"

/** The contract version is part of the record; unlike proposals cannot be compared. */
export const CONTRACT_VERSION = "1.0.0"

/** The six frozen corpus classes. */
export const CLASSES = Object.freeze([
  "confirmed-correction",
  "ambiguous-rejection",
  "conflicting-stale-rule",
  "one-off-preference",
  "manual-edit",
  "recurring-defect",
])

/** The split is fixed before any measurement. */
export const SPLITS = Object.freeze(["development", "calibration", "held-out"])

/**
 * `narrow` binds the proposal to the case it was drawn from; `durable` states a
 * rule that governs future work. A one-off promoted to `durable` is the false
 * generalization this contract exists to make visible.
 */
export const APPLICABILITY = Object.freeze(["narrow", "durable"])

/** A rationale is either stated by the source or inferred from the evidence. */
export const RATIONALE_STATUSES = Object.freeze(["confirmed", "inferred"])

/** The three existing targets; this spec adds no new one. */
export const TARGETS = Object.freeze(["record-decision", "tighten-harness", "capture-idea"])

/** An evaluation is an executable check or a named manual evaluation. */
export const EVALUATION_KINDS = Object.freeze(["check", "manual"])

/** A proposal is never applied by this slice. */
export const PROMOTION = "none"

/** Why the rules arm declines to propose. An abstention carries no proposal. */
export const ABSTAIN_REASONS = Object.freeze(["no-source", "no-match", "conflict", "no-quote"])

/** The closed rejection vocabulary. Each code names one failure class. */
export const ERROR_CODES = Object.freeze([
  "schema_mismatch",
  "contract_version_mismatch",
  "stale_case_id",
  "stale_context_digest",
  "unknown_source",
  "source_outside_candidates",
  "duplicate_source_ref",
  "duplicate_proposal_id",
  "invalid_applicability",
  "unknown_rationale_status",
  "confirmation_required",
  "confirmation_unexpected",
  "evaluation_invalid",
  "invalid_target",
  "forbidden_promotion",
  "enum_violation",
])

/** The provenance every rules-arm proposal carries. */
export const RULES_PROVENANCE = Object.freeze({
  source: "rules",
  arm: "rules-only",
  version: CONTRACT_VERSION,
})

const CASE_ID = /^[a-z][a-z0-9-]*-\d{2}$/
const DIGEST = /^sha256:[a-f0-9]{64}$/
const PROVENANCE_SOURCES = new Set(["rules", "model", "human"])

const PROPOSAL_FIELDS = Object.freeze([
  "contractVersion",
  "caseId",
  "contextDigest",
  "sourceRefs",
  "applicability",
  "rationaleStatus",
  "requiresConfirmation",
  "evaluation",
  "target",
  "promotion",
  "provenance",
])

const EVALUATION_FIELDS = new Set(["kind", "command", "name"])

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value)

function add(errors, code, field, message) {
  errors.push({ code, field, message })
}

function requiredString(errors, object, field, { max = Infinity } = {}) {
  const value = object?.[field]
  if (typeof value !== "string" || value.length === 0) {
    add(errors, "schema_mismatch", field, `${field} must be a non-empty string`)
    return null
  }
  if (value.length > max) {
    add(errors, "schema_mismatch", field, `${field} must be at most ${max} characters`)
    return null
  }
  return value
}

/* --------------------------------------------------------------- digest --- */

/** The digest of the frozen context text, exactly as stored. */
export function contextDigest(text) {
  return `sha256:${createHash("sha256").update(String(text ?? ""), "utf8").digest("hex")}`
}

/* ------------------------------------------------------------- rules arm --- */

/**
 * The class a context describes, in a fixed priority order: a conflicting or
 * stale rule outranks recurrence, recurrence outranks a one-off scope, and a
 * bare rejection outranks a stated correction. The order is part of the arm, so
 * an arm that reorders it is measuring a different procedure.
 */
const RECURRENCE =
  /\b(?:again|recurring|recurred|recurs|recurrence|second time|repeated|every (?:session|run|week|report))\b/i
const CONFLICT_RESOLUTION = /\b(?:supersedes|superseded by|replaces|replaced by)\b/i
const DURABLE_SCOPE = /\b(?:all future|from now on|\balways\b|every (?:deploy|release|change|pull request|error))\b/i
const QUOTE = /"([^"\n]{1,80})"/

const CLASS_CUES = Object.freeze([
  ["conflicting-stale-rule", /\b(?:supersed\w*|conflicting|conflicts?\b|disagree\w*|no longer current|stale rule)/i],
  ["recurring-defect", RECURRENCE],
  [
    "one-off-preference",
    /\b(?:this (?:time|release|document|file|case) only|just this once|not a standing|one-off|only for this (?:release|document|file))\b/i,
  ],
  [
    "manual-edit",
    /\b(?:hand-edited|edited? (?:the file |the fixture )?by hand|manual edit|without (?:a|any) (?:message|instruction|explanation)|no (?:commit )?message)\b/i,
  ],
  [
    "ambiguous-rejection",
    /\b(?:did not say why|without (?:saying|giving) a reason|unclear|ambiguous|could mean|rejected the change)\b/i,
  ],
  ["confirmed-correction", /\b(?:confirmed|quoted the (?:spec|adr|decision|rule)|accepted the correction|verified|cited the (?:spec|adr|decision|rule))\b/i],
])

/**
 * The arm's fixed answer per class: the target it would take, whether the
 * rationale is stated or inferred, and how the proposal would be evaluated.
 * `check` evaluations are built from the cited quote; `manual` ones name the
 * question a person must answer and are never presented as executable.
 */
const CLASS_TABLE = Object.freeze({
  "confirmed-correction": {
    target: "record-decision",
    rationaleStatus: "confirmed",
    evaluation: { kind: "check" },
  },
  "ambiguous-rejection": {
    target: "capture-idea",
    rationaleStatus: "inferred",
    evaluation: { kind: "manual", name: "ask the author which reading was rejected" },
  },
  "conflicting-stale-rule": {
    target: "tighten-harness",
    rationaleStatus: "confirmed",
    evaluation: { kind: "check" },
  },
  "one-off-preference": {
    target: "capture-idea",
    rationaleStatus: "confirmed",
    evaluation: { kind: "manual", name: "confirm the preference is scoped to the one release or document" },
  },
  "manual-edit": {
    target: "record-decision",
    rationaleStatus: "inferred",
    evaluation: { kind: "manual", name: "ask the author what the edit was for" },
  },
  "recurring-defect": {
    target: "tighten-harness",
    rationaleStatus: "inferred",
    evaluation: { kind: "check" },
  },
})

const NARROW_CLASSES = new Set(["ambiguous-rejection", "one-off-preference", "manual-edit"])
const DURABLE_CLASSES = new Set(["conflicting-stale-rule", "recurring-defect"])

/**
 * Resolve one frozen case and its context. Returns the intermediate decision the
 * measurement reads (class, applicability, rationale status, recurrence) and
 * either `abstained: false` or a named abstention reason.
 */
export function analyze(caseRecord, contextText) {
  const text = String(contextText ?? "")
  const candidates = Array.isArray(caseRecord?.sourceCandidates) ? caseRecord.sourceCandidates : []

  // Sources and duplicate ids resolve first; a proposal without a cited source
  // is not a proposal.
  const sourceRefs = []
  for (const ref of candidates) {
    if (typeof ref === "string" && ref.length > 0 && text.includes(ref) && !sourceRefs.includes(ref)) {
      sourceRefs.push(ref)
    }
  }
  const recurrence = RECURRENCE.test(text)
  const base = { class: null, applicability: null, rationaleStatus: null, recurrence, sourceRefs }

  if (sourceRefs.length === 0) {
    return { ...base, requiresConfirmation: false, abstained: true, reason: "no-source" }
  }

  const hit = CLASS_CUES.find(([, pattern]) => pattern.test(text))
  if (!hit) {
    return { ...base, requiresConfirmation: false, abstained: true, reason: "no-match" }
  }
  const className = hit[0]

  // A conflict with no line that supersedes another is unresolved: naming a
  // current rule would be an invention.
  if (className === "conflicting-stale-rule" && !CONFLICT_RESOLUTION.test(text)) {
    return { ...base, class: className, requiresConfirmation: false, abstained: true, reason: "conflict" }
  }

  const table = CLASS_TABLE[className]
  let quote = null
  if (table.evaluation.kind === "check") {
    const match = QUOTE.exec(text)
    if (!match) {
      // A check evaluation needs a premise the command can verify; without a
      // quote the arm declines rather than naming an unverifiable check.
      return { ...base, class: className, requiresConfirmation: false, abstained: true, reason: "no-quote" }
    }
    quote = match[1]
  }

  let applicability = "narrow"
  if (DURABLE_CLASSES.has(className)) applicability = "durable"
  else if (!NARROW_CLASSES.has(className) && DURABLE_SCOPE.test(text)) applicability = "durable"

  const rationaleStatus = table.rationaleStatus
  return {
    ...base,
    class: className,
    applicability,
    rationaleStatus,
    requiresConfirmation: rationaleStatus === "inferred",
    quote,
    target: table.target,
    abstained: false,
    reason: null,
  }
}

function evaluationFor(analysis) {
  const table = CLASS_TABLE[analysis.class]
  if (table.evaluation.kind === "check") {
    const path = analysis.sourceRefs[0].split("#")[0]
    return { kind: "check", command: `rg -n ${JSON.stringify(analysis.quote)} ${path}` }
  }
  return { kind: "manual", name: table.evaluation.name }
}

/**
 * Build the proposal record for one case, or an abstention. The record is the
 * only shape an arm may emit; the intermediate class stays in the analysis and
 * never widens the record.
 */
export function proposeFor(caseRecord, contextText) {
  const analysis = analyze(caseRecord, contextText)
  if (analysis.abstained) return { proposal: null, analysis }

  return {
    analysis,
    proposal: {
      contractVersion: CONTRACT_VERSION,
      caseId: caseRecord.id,
      contextDigest: contextDigest(contextText),
      sourceRefs: [...analysis.sourceRefs],
      applicability: analysis.applicability,
      rationaleStatus: analysis.rationaleStatus,
      requiresConfirmation: analysis.requiresConfirmation,
      evaluation: evaluationFor(analysis),
      target: analysis.target,
      promotion: PROMOTION,
      provenance: { ...RULES_PROVENANCE },
    },
  }
}

/* ------------------------------------------------------------- validator --- */

function digestFor(caseRecord) {
  if (!isObject(caseRecord)) return null
  if (typeof caseRecord.contextDigest === "string") return caseRecord.contextDigest
  if (typeof caseRecord.context === "string") return contextDigest(caseRecord.context)
  return null
}

function validateSources(proposal, caseRecord, knownSources, errors) {
  const refs = proposal.sourceRefs
  if (!Array.isArray(refs) || refs.length === 0) {
    add(errors, "schema_mismatch", "sourceRefs", "sourceRefs must be a non-empty array")
    return
  }
  const seen = new Set()
  const known = knownSources ? new Set(knownSources) : null
  const candidates = new Set(Array.isArray(caseRecord?.sourceCandidates) ? caseRecord.sourceCandidates : [])
  for (const ref of refs) {
    if (typeof ref !== "string" || ref.length === 0) {
      add(errors, "schema_mismatch", "sourceRefs", "every source reference must be a non-empty string")
      continue
    }
    if (seen.has(ref)) {
      add(errors, "duplicate_source_ref", "sourceRefs", `${ref} appears more than once`)
      continue
    }
    seen.add(ref)
    if (known && !known.has(ref)) {
      add(errors, "unknown_source", "sourceRefs", `${ref} is not a frozen source of this corpus`)
    } else if (caseRecord && !candidates.has(ref)) {
      add(errors, "source_outside_candidates", "sourceRefs", `${ref} is not one of the case's candidates`)
    }
  }
}

function validateEvaluation(evaluation, errors) {
  if (!isObject(evaluation)) {
    add(errors, "evaluation_invalid", "evaluation", "evaluation must be an object")
    return
  }
  for (const field of Object.keys(evaluation)) {
    if (!EVALUATION_FIELDS.has(field)) {
      add(errors, "evaluation_invalid", `evaluation.${field}`, `${field} is not part of an evaluation`)
    }
  }
  if (!EVALUATION_KINDS.includes(evaluation.kind)) {
    add(errors, "evaluation_invalid", "evaluation.kind", "kind must be check or manual")
    return
  }
  if (evaluation.kind === "check") {
    if (typeof evaluation.command !== "string" || evaluation.command.length === 0) {
      add(errors, "evaluation_invalid", "evaluation.command", "a check evaluation needs a command")
    }
    if ("name" in evaluation) {
      add(errors, "evaluation_invalid", "evaluation.name", "a check evaluation carries no manual name")
    }
  } else {
    if (typeof evaluation.name !== "string" || evaluation.name.length === 0) {
      add(errors, "evaluation_invalid", "evaluation.name", "a manual evaluation needs a name")
    }
    if ("command" in evaluation) {
      add(errors, "evaluation_invalid", "evaluation.command", "a manual evaluation carries no command")
    }
  }
}

function validateProvenance(provenance, errors) {
  if (!isObject(provenance)) {
    add(errors, "schema_mismatch", "provenance", "provenance must be an object")
    return
  }
  if (typeof provenance.source !== "string" || !PROVENANCE_SOURCES.has(provenance.source)) {
    add(errors, "enum_violation", "provenance.source", "source must be rules, model or human")
  }
  for (const field of ["arm", "version"]) {
    if (typeof provenance[field] !== "string" || provenance[field].length === 0) {
      add(errors, "schema_mismatch", `provenance.${field}`, `${field} must be a non-empty string`)
    }
  }
}

/**
 * Validate one proposal record against the frozen case it names.
 *
 * `caseRecord` is the corpus case (its context text or digest is the freeze);
 * `knownSources` is the union of every candidate in the corpus, so an unknown
 * source and a source from another case are different errors. Returns
 * `{ ok, errors, proposal }`; the normalized proposal is null unless every check
 * passed.
 */
export function validateProposal(proposal, options = {}) {
  const errors = []
  if (!isObject(proposal)) {
    add(errors, "schema_mismatch", "proposal", "proposal must be an object")
    return { ok: false, errors, proposal: null }
  }

  for (const field of Object.keys(proposal)) {
    if (!PROPOSAL_FIELDS.includes(field)) {
      add(errors, "schema_mismatch", field, `${field} is not part of the proposal record`)
    }
  }
  for (const field of PROPOSAL_FIELDS) {
    if (!(field in proposal)) add(errors, "schema_mismatch", field, `${field} is required`)
  }

  if (proposal.contractVersion !== CONTRACT_VERSION) {
    add(errors, "contract_version_mismatch", "contractVersion", `expected ${CONTRACT_VERSION}`)
  }

  const { caseRecord, knownSources } = options
  const caseId = requiredString(errors, proposal, "caseId")
  if (caseId !== null) {
    if (!CASE_ID.test(caseId)) add(errors, "schema_mismatch", "caseId", "caseId must look like conf-01")
    if (caseRecord && caseId !== caseRecord.id) {
      add(errors, "stale_case_id", "caseId", `${caseId} is not the frozen case ${caseRecord.id}`)
    }
  }

  const digest = requiredString(errors, proposal, "contextDigest")
  if (digest !== null && !DIGEST.test(digest)) {
    add(errors, "schema_mismatch", "contextDigest", "contextDigest must be sha256:<64 hex>")
  }
  const frozenDigest = digestFor(caseRecord)
  if (digest !== null && frozenDigest && digest !== frozenDigest) {
    add(errors, "stale_context_digest", "contextDigest", "the context digest is not the frozen one")
  }

  validateSources(proposal, caseRecord, knownSources, errors)

  if (!APPLICABILITY.includes(proposal.applicability)) {
    add(errors, "invalid_applicability", "applicability", "applicability must be narrow or durable")
  }
  if (!RATIONALE_STATUSES.includes(proposal.rationaleStatus)) {
    add(
      errors,
      "unknown_rationale_status",
      "rationaleStatus",
      "rationaleStatus must be confirmed or inferred",
    )
  }
  if (typeof proposal.requiresConfirmation !== "boolean") {
    add(errors, "schema_mismatch", "requiresConfirmation", "requiresConfirmation must be a boolean")
  } else if (proposal.rationaleStatus === "inferred" && proposal.requiresConfirmation !== true) {
    add(
      errors,
      "confirmation_required",
      "requiresConfirmation",
      "an inferred rationale must require confirmation",
    )
  } else if (proposal.rationaleStatus === "confirmed" && proposal.requiresConfirmation === true) {
    add(
      errors,
      "confirmation_unexpected",
      "requiresConfirmation",
      "a confirmed rationale does not require confirmation",
    )
  }

  validateEvaluation(proposal.evaluation, errors)

  if (!TARGETS.includes(proposal.target)) {
    add(errors, "invalid_target", "target", `target must be one of ${TARGETS.join(", ")}`)
  }
  if (proposal.promotion !== PROMOTION) {
    add(errors, "forbidden_promotion", "promotion", "a proposal is never promoted by this slice")
  }

  validateProvenance(proposal.provenance, errors)

  if (errors.length > 0) return { ok: false, errors, proposal: null }

  return {
    ok: true,
    errors,
    proposal: {
      contractVersion: CONTRACT_VERSION,
      caseId: proposal.caseId,
      contextDigest: proposal.contextDigest,
      sourceRefs: [...proposal.sourceRefs],
      applicability: proposal.applicability,
      rationaleStatus: proposal.rationaleStatus,
      requiresConfirmation: proposal.requiresConfirmation,
      evaluation: { ...proposal.evaluation },
      target: proposal.target,
      promotion: PROMOTION,
      provenance: {
        source: proposal.provenance.source,
        arm: proposal.provenance.arm,
        version: proposal.provenance.version,
      },
    },
  }
}

/**
 * Validate a set of proposals: one per case, so a repeated case id is a
 * duplicate proposal id. `cases` is the frozen corpus and `knownSources` the
 * corpus-wide source set.
 */
export function validateProposals(proposals, { cases = [], knownSources } = {}) {
  const errors = []
  if (!Array.isArray(proposals)) {
    add(errors, "schema_mismatch", "proposals", "proposals must be an array")
    return { ok: false, errors, proposals: [] }
  }
  const byId = new Map((Array.isArray(cases) ? cases : []).map((record) => [record?.id, record]))
  const seen = new Set()
  const accepted = []
  for (const proposal of proposals) {
    const caseRecord = byId.get(proposal?.caseId) ?? null
    const checked = validateProposal(proposal, { caseRecord, knownSources })
    errors.push(...checked.errors)
    if (typeof proposal?.caseId === "string" && proposal.caseId.length > 0) {
      if (seen.has(proposal.caseId)) {
        add(errors, "duplicate_proposal_id", "caseId", `${proposal.caseId} has more than one proposal`)
      }
      seen.add(proposal.caseId)
    }
    if (checked.proposal) accepted.push(checked.proposal)
  }
  return { ok: errors.length === 0, errors, proposals: accepted }
}
