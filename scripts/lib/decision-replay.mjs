// decision-replay.mjs — the fake, offline replay adapter for the frozen decision
// contract (SPEC-0111).
//
// A recorded payload is the raw answer a provider returned, stored as it arrived:
// the echoed digests, the answer body and, when the call failed, the provider
// error envelope. `replay(payload, question)` never opens a socket, never reads a
// credential and never reads the clock: it builds the contract's answer record
// from the recorded body and hands it to the frozen validator, which decides
// validity. The adapter only classifies transport failures and spends the retry
// budget.
//
// The adapter is disabled by default. A caller must opt in with
// `{ enabled: true }`; without it every payload is refused, so importing this
// module cannot make a decision on its own.
//
// Pure functions: no filesystem, no network, no clock, no randomness.

import { CONTRACT_VERSION, validateAnswer } from "./decision-contract.mjs"

/** The adapter is off unless a caller explicitly enables it. */
export const REPLAY_ENABLED = false

/** The largest recorded payload the adapter will read, in bytes of JSON. */
export const DEFAULT_MAX_PAYLOAD_BYTES = 2048

/** One first attempt plus at most one budgeted retry. */
export const MAX_ATTEMPTS = 2

/** Provider-side failure shapes a recorded payload may carry. */
export const TRANSPORT_REASONS = Object.freeze(["rate_limited", "timeout", "unavailable", "cancelled"])

/** Only a transient failure may spend the retry budget; a cancellation may not. */
const RETRYABLE = new Set(["rate_limited", "timeout", "unavailable"])

/** The provenance a replayed provider answer carries in the contract record. */
export const REPLAY_PROVENANCE = Object.freeze({
  source: "model",
  arm: "recorded-replay",
  version: CONTRACT_VERSION,
})

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value)

function byteLength(value) {
  return Buffer.byteLength(typeof value === "string" ? value : JSON.stringify(value), "utf8")
}

function errorOutcome(payload, { code, message, field = null, errors = null, provider = null, attempts = 1, fallbackUsed = false, retry = null, data = null }) {
  return {
    payload: payload?.id ?? null,
    outcome: "error",
    answer: null,
    reason: null,
    error: { code, field, message },
    errors: errors ?? [{ code, field, message }],
    provider,
    data,
    attempts,
    fallbackUsed,
    retry,
  }
}

/**
 * Name the provider failure a body records, if any. This is a classification of
 * the recorded envelope, not a decision: the same body is never retried more
 * than once and no branch ever selects a candidate.
 */
export function transportReason(body) {
  if (!isObject(body)) return null
  const error = body.error
  const status = isObject(error) && Number.isInteger(error.status) ? error.status : null
  const text = String(JSON.stringify(error ?? "")).toLowerCase()

  if (status === 429 || /rate[_-]?limit|too many requests|quota/.test(text)) return "rate_limited"
  if (body.cancelled === true || status === 499 || /cancell?ed/.test(text)) return "cancelled"
  if (body.timeout === true || status === 408 || status === 504 || /timed? ?out|timeout/.test(text)) return "timeout"
  if (body.unavailable === true || (status !== null && status >= 500) || /unavailable|overloaded|service unavailable/.test(text)) {
    return "unavailable"
  }
  return null
}

/**
 * Build the contract's answer record from the recorded body. The adapter stamps
 * the contract version and its provenance; every other field is the provider's
 * claim, copied as data so the frozen validator can accept or reject it. Free
 * text is copied as `text` and never parsed into a selection or a rationale.
 */
export function answerFrom(payload, body) {
  const answer = {
    contractVersion: CONTRACT_VERSION,
    caseId: payload.caseId,
    questionDigest: payload.questionDigest,
    contextDigest: payload.contextDigest,
    selected: Array.isArray(body.selected) ? body.selected : [],
    abstained: body.abstained === true,
    abstainReason: body.abstainReason === undefined ? null : body.abstainReason,
    rationale: body.rationale === undefined ? null : body.rationale,
    provenance: { ...REPLAY_PROVENANCE },
  }
  if (Object.prototype.hasOwnProperty.call(body, "scores")) answer.scores = body.scores
  if (Object.prototype.hasOwnProperty.call(body, "text")) answer.text = body.text
  return answer
}

function validate(payload, question, body, { attempts, fallbackUsed, retry, provider }) {
  const data = Object.prototype.hasOwnProperty.call(body, "text") ? { text: body.text } : null
  const result = validateAnswer(question, answerFrom(payload, body))
  if (result.ok) {
    return {
      payload: payload.id ?? null,
      outcome: result.answer.abstained ? "abstained" : "validated",
      answer: result.answer,
      reason: result.answer.abstained ? result.answer.abstainReason : null,
      error: null,
      errors: [],
      provider,
      data,
      attempts,
      fallbackUsed,
      retry,
    }
  }
  const first = result.errors[0]
  return errorOutcome(payload, {
    code: first.code,
    field: first.field ?? null,
    message: first.message,
    errors: result.errors,
    provider,
    data,
    attempts,
    fallbackUsed,
    retry,
  })
}

/**
 * Replay one recorded payload through the frozen validator.
 *
 * Returns one named outcome — `validated`, `abstained` (with a frozen reason) or
 * `error` (with a SPEC-0111 code) — plus the attempt count, the fallback flag and
 * the retry record when the budget was spent. `attempts` is never greater than
 * `MAX_ATTEMPTS`, and a non-transient failure is never retried.
 */
export function replay(payload, question, options = {}) {
  if (options.enabled !== true && !REPLAY_ENABLED) {
    return errorOutcome(payload, {
      code: "schema_mismatch",
      field: "enabled",
      message: "the replay adapter is disabled by default; pass { enabled: true }",
      attempts: 0,
    })
  }

  const maxPayloadBytes = Number.isInteger(options.maxPayloadBytes) ? options.maxPayloadBytes : DEFAULT_MAX_PAYLOAD_BYTES
  const budgetedAttempts = Number.isInteger(options.maxAttempts) ? Math.min(options.maxAttempts, MAX_ATTEMPTS) : MAX_ATTEMPTS

  // A malformed recording arrives as raw text or as a marker with no body.
  if (typeof payload === "string") {
    return errorOutcome({ id: null }, { code: "schema_mismatch", field: "payload", message: "the payload is not valid JSON" })
  }
  if (!isObject(payload)) {
    return errorOutcome(null, { code: "schema_mismatch", field: "payload", message: "the payload must be a JSON object" })
  }
  if (!isObject(payload.body)) {
    return errorOutcome(payload, { code: "schema_mismatch", field: "body", message: "the payload has no answer body" })
  }

  const size = byteLength(payload)
  if (size > maxPayloadBytes) {
    return errorOutcome(payload, {
      code: "range_violation",
      field: "payload",
      message: `the payload is ${size} bytes, over the ${maxPayloadBytes}-byte limit`,
    })
  }

  const firstFailure = transportReason(payload.body)
  let attempts = 1
  let retry = null
  let body = payload.body
  let provider = firstFailure

  if (firstFailure) {
    if (!RETRYABLE.has(firstFailure) || budgetedAttempts < 2) {
      return errorOutcome(payload, {
        code: "schema_mismatch",
        field: "body.error",
        message: `the provider reported ${firstFailure}`,
        provider: firstFailure,
        attempts,
      })
    }
    // Spend the single budgeted retry. A recorded retry body, when present, is
    // the second attempt; otherwise the same recording is replayed once.
    attempts = 2
    retry = { attempt: 2, reason: firstFailure }
    provider = firstFailure
    body = isObject(payload.retryBody) ? payload.retryBody : payload.body
    const secondFailure = transportReason(body)
    if (secondFailure) {
      return errorOutcome(payload, {
        code: "schema_mismatch",
        field: "body.error",
        message: `the provider reported ${secondFailure} after one retry`,
        provider: secondFailure,
        attempts,
        fallbackUsed: true,
        retry,
      })
    }
    provider = null
  }

  return validate(payload, question, body, {
    attempts,
    fallbackUsed: attempts === 2,
    retry,
    provider: provider ?? null,
  })
}
