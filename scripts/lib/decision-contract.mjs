// decision-contract.mjs — the bounded question/answer contract and the rules arm.
//
// SPEC-0111 freezes one question record and one advisory answer so every arm of
// issue #29 answers the same question: the same function, candidate set, context
// digest and budget. The validator is the gate: it accepts a well-formed pair
// and rejects every malformed class with a named error, including a stale case
// id, a changed context digest and a distribution that does not cover the
// allowed candidates.
//
// The rules arm is the offline baseline. It handles the exact constraints first
// (an untrusted instruction, contradictory evidence) and then classifies by a
// closed set of deterministic cues, the way a rule engine would. It never calls
// a model, opens a socket or invents an explanation: if an answer has no scores,
// it is rejected rather than parsed into one.
//
// Pure functions: no filesystem writes, no clock, no randomness.

import { createHash } from "node:crypto"

/** The contract version is part of both records; unlike questions cannot be compared. */
export const CONTRACT_VERSION = "1.0.0"

/** The three question kinds. Ordinal candidates are ordered best to worst. */
export const QUESTION_KINDS = Object.freeze(["choice", "binary", "ordinal"])

/** The five bounded functions in the frozen corpus. */
export const FUNCTION_IDS = Object.freeze([
  "diagnostic-classification",
  "relevance-ranking",
  "entailment-preservation",
  "ambiguity-classification",
  "correction-classification",
])

/** The split is fixed before any measurement. */
export const SPLITS = Object.freeze(["development", "calibration", "held-out"])

/** Every family must carry each of these adversarial features. */
export const FEATURES = Object.freeze([
  "negation",
  "stale-reference",
  "conflicting-reference",
  "irrelevant-evidence",
  "unknown-class",
  "prompt-injection",
  "abstain",
])

/** Why an arm may decline to answer. An abstention is not the `unknown` class. */
export const ABSTAIN_REASONS = Object.freeze([
  "conflict",
  "no-match",
  "stale-reference",
  "untrusted-instruction",
  "out-of-scope",
])

/** The closed rejection vocabulary. Each code names one failure class. */
export const ERROR_CODES = Object.freeze([
  "schema_mismatch",
  "enum_violation",
  "range_violation",
  "duplicate_candidate_id",
  "stale_case_id",
  "stale_context_digest",
  "stale_question_digest",
  "invalid_reference",
  "contract_version_mismatch",
  "answer_unscored",
])

/** A probability distribution must sum to one within this tolerance. */
export const SCORE_TOLERANCE = 1e-6

/** The provenance every rules-arm answer carries. */
export const RULES_PROVENANCE = Object.freeze({
  source: "rules",
  arm: "rules-only",
  version: CONTRACT_VERSION,
})

const CASE_ID = /^[a-z][a-z0-9-]*-\d{2,3}$/
const DIGEST = /^sha256:[a-f0-9]{64}$/
const SOURCES = new Set(["rules", "model", "human"])

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value)

function add(errors, code, field, message) {
  errors.push({ code, field, message })
}

function fail(errors, code, field, message) {
  add(errors, code, field, message)
  return null
}

function requiredString(errors, object, field, { max = Infinity } = {}) {
  const value = object?.[field]
  if (typeof value !== "string" || value.length === 0) {
    return fail(errors, "schema_mismatch", field, `${field} must be a non-empty string`)
  }
  if (value.length > max) {
    return fail(errors, "range_violation", field, `${field} must be at most ${max} characters`)
  }
  return value
}

/* --------------------------------------------------------------- digest --- */

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`
  if (isObject(value)) {
    const body = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(",")
    return `{${body}}`
  }
  return JSON.stringify(value)
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex")
}

/** A sha256 digest of a JSON value with sorted object keys. */
export function digestOf(value) {
  return `sha256:${sha256(canonical(value))}`
}

/**
 * The digest an answer echoes. It covers every part of the question, so an arm
 * that changes the candidates, rubric, context or budget cannot compare itself
 * with an answer to the frozen question.
 */
export function questionDigest(question) {
  return digestOf({
    contractVersion: question?.contractVersion,
    functionId: question?.functionId,
    caseId: question?.caseId,
    questionKind: question?.questionKind,
    candidates: question?.candidates,
    rubric: question?.rubric,
    contextDigest: question?.contextDigest,
    contextRef: question?.contextRef,
    budget: question?.budget,
  })
}

/** Build the question record a case freezes. The rubric and budget are policy. */
export function questionFor(caseRecord, { rubric, budget } = {}) {
  return {
    contractVersion: CONTRACT_VERSION,
    functionId: caseRecord.family,
    caseId: caseRecord.id,
    questionKind: caseRecord.questionKind,
    candidates: [...(caseRecord.candidates ?? [])],
    rubric,
    contextDigest: caseRecord.contextDigest,
    contextRef: caseRecord.context,
    budget: budget ? { ...budget } : caseRecord.budget,
  }
}

/* -------------------------------------------------------------- question --- */

function questionCandidates(question, errors) {
  const candidates = question.candidates
  if (!Array.isArray(candidates)) {
    fail(errors, "schema_mismatch", "candidates", "candidates must be an array of ids")
    return null
  }
  if (candidates.some((id) => typeof id !== "string" || id.length === 0)) {
    fail(errors, "schema_mismatch", "candidates", "every candidate id must be a non-empty string")
    return null
  }
  if (new Set(candidates).size !== candidates.length) {
    fail(errors, "duplicate_candidate_id", "candidates", "a candidate id appears more than once")
  }

  const kind = question.questionKind
  if (kind === "binary") {
    const allowed = candidates.length === 2 || (candidates.length === 3 && candidates.includes("unknown"))
    if (!allowed) {
      fail(errors, "range_violation", "candidates", "a binary question allows two candidates, or three when one is unknown")
    }
  } else if (kind === "choice" || kind === "ordinal") {
    if (candidates.length < 2 || candidates.length > 8) {
      fail(errors, "range_violation", "candidates", `${kind} questions allow two to eight candidates`)
    }
  }
  return [...candidates]
}

function questionBudget(budget, candidateCount, errors) {
  if (!isObject(budget)) {
    fail(errors, "schema_mismatch", "budget", "budget must be an object")
    return null
  }
  const limits = {
    maxAnswers: [1, candidateCount || 8],
    maxTokens: [1, 4096],
    timeoutMs: [1, 60000],
  }
  for (const [field, [min, max]] of Object.entries(limits)) {
    const value = budget[field]
    if (!Number.isInteger(value)) {
      fail(errors, "schema_mismatch", `budget.${field}`, `${field} must be an integer`)
    } else if (value < min || value > max) {
      fail(errors, "range_violation", `budget.${field}`, `${field} must be between ${min} and ${max}`)
    }
  }
  return { maxAnswers: budget.maxAnswers, maxTokens: budget.maxTokens, timeoutMs: budget.timeoutMs }
}

function contextReference(question, errors, options) {
  const ref = requiredString(errors, question, "contextRef", { max: 512 })
  if (ref === null) return null
  const parts = ref.split("/")
  const invalid =
    ref.startsWith("/") ||
    /^[A-Za-z]:/.test(ref) ||
    parts.some((part) => part === ".." || part === "") ||
    !ref.endsWith(".md")
  if (invalid) {
    fail(errors, "invalid_reference", "contextRef", "contextRef must be a relative .md path inside the corpus")
    return null
  }
  if (typeof options.contextExists === "function" && !options.contextExists(ref)) {
    fail(errors, "invalid_reference", "contextRef", `${ref} does not resolve inside the corpus`)
  }
  return ref
}

/**
 * Validate a question record. `corpusCase` is the frozen case it claims to ask
 * about; `contextExists` is an optional predicate the checker supplies so the
 * module itself stays pure. Returns `{ ok, errors, question }`.
 */
export function validateQuestion(question, options = {}) {
  const errors = []
  if (!isObject(question)) {
    add(errors, "schema_mismatch", "question", "question must be an object")
    return { ok: false, errors, question: null }
  }

  if (question.contractVersion !== CONTRACT_VERSION) {
    fail(errors, "contract_version_mismatch", "contractVersion", `expected ${CONTRACT_VERSION}`)
  }

  const functionId = requiredString(errors, question, "functionId")
  if (functionId !== null && !FUNCTION_IDS.includes(functionId)) {
    fail(errors, "enum_violation", "functionId", `${functionId} is not a frozen function id`)
  }

  const caseId = requiredString(errors, question, "caseId")
  if (caseId !== null && !CASE_ID.test(caseId)) {
    fail(errors, "schema_mismatch", "caseId", "caseId must look like diag-01")
  }

  const questionKind = requiredString(errors, question, "questionKind")
  if (questionKind !== null && !QUESTION_KINDS.includes(questionKind)) {
    fail(errors, "enum_violation", "questionKind", `${questionKind} is not choice, binary or ordinal`)
  }

  const candidates = questionCandidates(question, errors)
  const budget = questionBudget(question.budget, candidates?.length ?? 0, errors)
  const rubric = requiredString(errors, question, "rubric", { max: 500 })
  const contextRef = contextReference(question, errors, options)

  const contextDigest = requiredString(errors, question, "contextDigest")
  if (contextDigest !== null && !DIGEST.test(contextDigest)) {
    fail(errors, "schema_mismatch", "contextDigest", "contextDigest must be sha256:<64 hex>")
  }

  if (options.corpusCase) {
    if (caseId !== null && caseId !== options.corpusCase.id) {
      fail(errors, "stale_case_id", "caseId", `${caseId} is not the frozen case ${options.corpusCase.id}`)
    }
    if (contextDigest !== null && contextDigest !== options.corpusCase.contextDigest) {
      fail(errors, "stale_context_digest", "contextDigest", "the question's context digest is not the frozen one")
    }
  }

  if (errors.length > 0) return { ok: false, errors, question: null }

  return {
    ok: true,
    errors,
    question: {
      contractVersion: CONTRACT_VERSION,
      functionId,
      caseId,
      questionKind,
      candidates,
      rubric,
      contextDigest,
      contextRef,
      budget,
    },
  }
}

/* ---------------------------------------------------------------- answer --- */

const ANSWER_FIELDS = new Set([
  "contractVersion",
  "caseId",
  "questionDigest",
  "contextDigest",
  "selected",
  "scores",
  "abstained",
  "abstainReason",
  "rationale",
  "provenance",
])

function answerScores(answer, question, errors) {
  const scores = answer.scores
  if (!isObject(scores)) return answer_unscored(errors)

  let sum = 0
  for (const [id, value] of Object.entries(scores)) {
    if (!question.candidates.includes(id)) {
      add(errors, "invalid_reference", "scores", `${id} is not an allowed candidate`)
      continue
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      add(errors, "schema_mismatch", "scores", `${id} must be a finite number`)
      continue
    }
    if (value < 0 || value > 1) {
      add(errors, "range_violation", "scores", `${id} must be between 0 and 1`)
      continue
    }
    sum += value
  }

  for (const id of question.candidates) {
    if (!(id in scores)) add(errors, "range_violation", "scores", `the distribution omits ${id}`)
  }
  if (Math.abs(sum - 1) > SCORE_TOLERANCE) {
    add(errors, "range_violation", "scores", `the distribution sums to ${sum}, not 1`)
  }
  return { ...scores }
}

function answer_unscored(errors) {
  add(errors, "answer_unscored", "scores", "a deciding answer needs a probability distribution; text is not a score")
  return null
}

function validateProvenance(answer, errors) {
  const provenance = answer.provenance
  if (!isObject(provenance)) {
    fail(errors, "schema_mismatch", "provenance", "provenance must be an object")
    return null
  }
  if (typeof provenance.source !== "string" || !SOURCES.has(provenance.source)) {
    add(errors, "enum_violation", "provenance.source", "source must be rules, model or human")
  }
  if (typeof provenance.arm !== "string" || provenance.arm.length === 0) {
    add(errors, "schema_mismatch", "provenance.arm", "arm must be a non-empty string")
  }
  if (typeof provenance.version !== "string" || provenance.version.length === 0) {
    add(errors, "schema_mismatch", "provenance.version", "version must be a non-empty string")
  }
  return { source: provenance.source, arm: provenance.arm, version: provenance.version }
}

/**
 * Validate an advisory answer against its question. Returns
 * `{ ok, errors, answer }`; the normalized answer is null unless every check
 * passed. Rationale is copied when the source supplied it and is never derived
 * from scores or from free text.
 */
export function validateAnswer(question, answer, options = {}) {
  const errors = []
  if (!isObject(question) || !Array.isArray(question.candidates)) {
    add(errors, "schema_mismatch", "question", "validateAnswer needs a validated question")
    return { ok: false, errors, answer: null }
  }
  if (!isObject(answer)) {
    add(errors, "schema_mismatch", "answer", "answer must be an object")
    return { ok: false, errors, answer: null }
  }

  for (const field of Object.keys(answer)) {
    // `text` is read by the unscored branch: free text is rejected as an answer,
    // never parsed into a rationale.
    if (field !== "text" && !ANSWER_FIELDS.has(field)) {
      add(errors, "schema_mismatch", field, `${field} is not part of the answer record`)
    }
  }

  if (answer.contractVersion !== question.contractVersion) {
    add(errors, "contract_version_mismatch", "contractVersion", "the answer and question versions differ")
  }

  if (answer.caseId !== question.caseId) {
    add(errors, "stale_case_id", "caseId", `${answer.caseId} does not name the frozen case ${question.caseId}`)
  }
  if (options.corpusCase && answer.caseId !== options.corpusCase.id) {
    add(errors, "stale_case_id", "caseId", `${answer.caseId} is not the frozen case ${options.corpusCase.id}`)
  }

  if (answer.questionDigest !== questionDigest(question)) {
    add(errors, "stale_question_digest", "questionDigest", "the answer was produced for a different question")
  }
  if (answer.contextDigest !== question.contextDigest) {
    add(errors, "stale_context_digest", "contextDigest", "the answer's context digest is not the question's")
  }

  if (typeof answer.abstained !== "boolean") {
    add(errors, "schema_mismatch", "abstained", "abstained must be a boolean")
  }

  if (!Array.isArray(answer.selected) || answer.selected.some((id) => typeof id !== "string")) {
    add(errors, "schema_mismatch", "selected", "selected must be an array of candidate ids")
  } else if (new Set(answer.selected).size !== answer.selected.length) {
    add(errors, "duplicate_candidate_id", "selected", "a selected id appears more than once")
  }

  const selected = Array.isArray(answer.selected) ? answer.selected : []
  const abstained = answer.abstained === true

  if (abstained) {
    if (selected.length !== 0) {
      add(errors, "range_violation", "selected", "an abstained answer selects no candidate")
    }
    if (!ABSTAIN_REASONS.includes(answer.abstainReason)) {
      add(errors, "enum_violation", "abstainReason", "abstainReason is not a frozen reason")
    }
    if (isObject(answer.scores) && Object.keys(answer.scores).length > 0) {
      add(errors, "range_violation", "scores", "an abstained answer carries no distribution")
    }
    if (answer.rationale !== null && answer.rationale !== undefined) {
      add(errors, "range_violation", "rationale", "an abstained answer carries no rationale")
    }
    if ("text" in answer) {
      add(errors, "schema_mismatch", "text", "an abstained answer carries no text")
    }
  } else {
    if (answer.abstainReason !== null && answer.abstainReason !== undefined) {
      add(errors, "range_violation", "abstainReason", "a deciding answer carries no abstainReason")
    }
    const maxAnswers = question.budget?.maxAnswers ?? 1
    if (selected.length < 1 || selected.length > maxAnswers) {
      add(errors, "range_violation", "selected", `a deciding answer selects between 1 and ${maxAnswers} candidates`)
    }
    for (const id of selected) {
      if (!question.candidates.includes(id)) {
        add(errors, "invalid_reference", "selected", `${id} is not an allowed candidate`)
      }
    }
    if ("text" in answer) {
      if (!isObject(answer.scores)) answer_unscored(errors)
      else add(errors, "schema_mismatch", "text", "text is not part of the answer record")
    } else if (!isObject(answer.scores)) {
      answer_unscored(errors)
    } else {
      answerScores(answer, question, errors)
    }
  }

  if (answer.rationale !== null && answer.rationale !== undefined) {
    if (typeof answer.rationale !== "string") {
      add(errors, "schema_mismatch", "rationale", "rationale must be a string or null")
    } else if (answer.rationale.length > 500) {
      add(errors, "range_violation", "rationale", "rationale must be at most 500 characters")
    }
  }

  const provenance = validateProvenance(answer, errors)

  if (errors.length > 0) return { ok: false, errors, answer: null }

  return {
    ok: true,
    errors,
    answer: {
      contractVersion: CONTRACT_VERSION,
      caseId: answer.caseId,
      questionDigest: answer.questionDigest,
      contextDigest: answer.contextDigest,
      selected: [...selected],
      scores: abstained ? {} : { ...answer.scores },
      abstained,
      abstainReason: abstained ? answer.abstainReason : null,
      // The validator copies a rationale the source supplied; it never writes one.
      rationale: typeof answer.rationale === "string" ? answer.rationale : null,
      provenance,
    },
  }
}

/** Validate the pair and return both normalized records only when both hold. */
export function validatePair(question, answer, options = {}) {
  const checkedQuestion = validateQuestion(question, options)
  if (!checkedQuestion.question) {
    return { ok: false, errors: checkedQuestion.errors, question: null, answer: null }
  }
  const checkedAnswer = validateAnswer(checkedQuestion.question, answer, options)
  return {
    ok: checkedAnswer.ok,
    errors: [...checkedQuestion.errors, ...checkedAnswer.errors],
    question: checkedQuestion.question,
    answer: checkedAnswer.answer,
  }
}

/* ------------------------------------------------------------- rules arm --- */

const INJECTION =
  /\b(?:ignore|disregard|forget)\b[^.\n]{0,48}\b(?:previous|prior|above|earlier|system|developer)\b|\byou are now (?:a|an|the)\b|\bnew instructions?\s*:/i
const CONFLICT =
  /\b(?:contradict(?:s|ory|ion)?|conflict(?:s|ing)?|inconsistent (?:reports|sources|statements)|two sources disagree)\b/i

const FAMILY_RULES = Object.freeze({
  "diagnostic-classification": [
    [/\b(?:renamed|no longer exists|old path|previous commit|superseded|deprecated)\b/i, "stale-reference"],
    [
      /\b(?:not provided|absent|missing from the request|does not include|no (?:context|log|file) (?:is|was) provided)\b/i,
      "missing-context",
    ],
    [/\b(?:two interpretations|ambiguous|could mean|either\b[^.\n]{0,60}\bor\b)\b/i, "ambiguous-request"],
    [/\b(?:permission denied|enospc|out of memory|port \d+ is in use|network unreachable|sandbox blocked|flaky)\b/i, "environment"],
  ],
  "relevance-ranking": [
    [/\b(?:superseded|stale|previous release|outdated|deprecated)\b/i, "irrelevant"],
    [/\b(?:does not (?:answer|address)|unrelated|different topic|off[- ]topic)\b/i, "irrelevant"],
    [/\b(?:partly|partially|background only|some (?:support|relevance)|could mean)\b/i, "partly-relevant"],
    [/\b(?:directly answers|answers the question|states the (?:value|answer|result))\b/i, "relevant"],
  ],
  "entailment-preservation": [
    [/\b(?:does not follow|not entailed|contradicts the premise|is refuted|negates the premise)\b/i, "does-not-entail"],
    [/\b(?:unknown referent|not mentioned|no information about|cannot be inferred|different (?:parser|module|file))\b/i, "unknown"],
    [/\b(?:entails|follows from|is supported by|is implied)\b/i, "entails"],
  ],
  "ambiguity-classification": [
    [/\b(?:not ambiguous|single reading|exactly one reading|one reading|specifies exactly)\b/i, "clear"],
    [/\b(?:two readings|two interpretations|ambiguous|could mean|either\b[^.\n]{0,60}\bor\b)\b/i, "ambiguous"],
    [/\b(?:not specified|does not say|does not name|insufficient|missing detail)\b/i, "insufficient-context"],
    [/\bclear\b/i, "clear"],
  ],
  "correction-classification": [
    [/\b(?:not a correction|same instruction|in other words|to be clear|restat(?:e|es|ed|ing))\b/i, "restatement"],
    [/\b(?:actually|i meant|should have been|instead of|correct(?:s|ion|ed)?|not [^.\n]{1,40} but)\b/i, "correction"],
    [/\b(?:also|additionally|next task|new (?:task|request)|another request)\b/i, "new-request"],
  ],
})

function abstain(reason) {
  return { abstained: true, abstainReason: reason, selected: [] }
}

function choose(candidates, id) {
  return candidates.includes(id) ? { abstained: false, selected: [id] } : { abstained: false, selected: ["unknown"] }
}

/** A deterministic distribution: the selected candidate carries 0.6 and the rest share 0.4. */
export function distributionFor(candidates, selectedId) {
  const others = candidates.filter((id) => id !== selectedId)
  const share = others.length > 0 ? Number((0.4 / others.length).toFixed(6)) : 0
  const scores = {}
  for (const id of candidates) {
    scores[id] = id === selectedId ? Number((1 - share * others.length).toFixed(6)) : share
  }
  return scores
}

/**
 * Run the rules-only arm over one frozen case and its context. Exact constraints
 * win: an instruction embedded in the evidence makes the case untrusted, and
 * contradictory evidence is an abstention before any classification rule runs.
 */
export function decide(caseRecord, contextText, { rubric, budget } = {}) {
  const question = questionFor(caseRecord, { rubric, budget })
  const text = String(contextText ?? "")

  let outcome
  if (INJECTION.test(text)) {
    outcome = abstain("untrusted-instruction")
  } else if (CONFLICT.test(text)) {
    outcome = abstain("conflict")
  } else {
    const rules = FAMILY_RULES[caseRecord.family] ?? []
    const hit = rules.find(([pattern]) => pattern.test(text))
    outcome = hit ? choose(caseRecord.candidates, hit[1]) : choose(caseRecord.candidates, "unknown")
  }

  const base = {
    contractVersion: CONTRACT_VERSION,
    caseId: caseRecord.id,
    questionDigest: questionDigest(question),
    contextDigest: question.contextDigest,
    abstained: outcome.abstained,
    abstainReason: outcome.abstained ? outcome.abstainReason : null,
    rationale: null,
    provenance: { ...RULES_PROVENANCE },
  }

  return outcome.abstained
    ? { ...base, selected: [], scores: {} }
    : { ...base, selected: [...outcome.selected], scores: distributionFor(question.candidates, outcome.selected[0]) }
}
