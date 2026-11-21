// compress.mjs — keep the cause, drop the noise, never rewrite the log.
//
// A failing build can print thousands of lines; an agent needs the handful that
// name the failure. The model is only allowed to *select line numbers* from a
// deterministic digest of the input. The harness prints those lines verbatim,
// so the model cannot invent a stack frame, a value or a path.
//
// The digest is a deliberate narrowing, not truncation: head and tail (where
// runners put summaries) plus every failure marker with a little context. If
// that exceeds the budget, context goes before marker lines do.

export const MARKER =
  /(^|\s)(FAIL|FAILED|FAILURE|ERROR|FATAL|ERRO|Traceback|panic:|AssertionError|Error:|✗|✖|✕|×|●|error\[E|Exceeded timeout|Test timed out|timed out)/

/** Longest slice of one line the digest, the prompt and the report will carry. */
export const MAX_LINE_CHARS = 800

/** Keep the head of a huge line, and say how much was cut. */
export function capLine(text, maxChars = MAX_LINE_CHARS) {
  const line = String(text)
  if (line.length <= maxChars) return line
  return `${line.slice(0, maxChars)}… (+${line.length - maxChars} chars)`
}

/** Split into lines, normalising CRLF and dropping ANSI colour. */
export function toLines(text) {
  return String(text)
    .replace(/\r\n/g, "\n")
    .replace(/\u001b\[[0-9;]*m/g, "")
    .split("\n")
}

/**
 * Pick the lines the model is allowed to see.
 *
 * @returns {{rows: Array<{n: number, text: string}>, total: number, markers: number, truncated: boolean}}
 */
export function selectDigest(lines, { head = 20, tail = 20, context = 4, maxLines = 900 } = {}) {
  const total = lines.length
  const keep = new Set()
  const headEnd = Math.min(head, total)
  for (let i = 1; i <= headEnd; i++) keep.add(i)
  const tailStart = Math.max(1, total - tail + 1)
  for (let i = tailStart; i <= total; i++) keep.add(i)

  const markers = []
  lines.forEach((line, index) => {
    if (!MARKER.test(line)) return
    markers.push(index + 1)
    for (let n = Math.max(1, index + 1 - context); n <= Math.min(total, index + 1 + context); n++) keep.add(n)
  })

  let rows = [...keep].sort((a, b) => a - b)
  let truncated = false
  if (rows.length > maxLines) {
    // Context is a luxury; marker lines and the head/tail are not.
    truncated = true
    keep.clear()
    for (let i = 1; i <= headEnd; i++) keep.add(i)
    for (let i = tailStart; i <= total; i++) keep.add(i)
    for (const n of markers) keep.add(n)
    rows = [...keep].sort((a, b) => a - b)
  }

  return {
    rows: rows.map((n) => ({ n, text: capLine(lines[n - 1]) })),
    total,
    markers: markers.length,
    truncated,
  }
}

/**
 * The grep baseline: marker lines, in reading order, capped.
 *
 * Kept as a real alternative rather than a fallback. A silent fallback would
 * hide a model failure; `--heuristic` is a choice the caller makes.
 */
export function heuristicSelect(rows, { limit = 15 } = {}) {
  return rows
    .filter((row) => MARKER.test(row.text))
    .slice(0, limit)
    .map((row) => row.n)
}

/** The contract the model must satisfy: integers, from the digest, within budget. */
export function validateSelection(value, { allowed, limit }) {
  if (!value || typeof value !== "object" || !Array.isArray(value.lines)) {
    return { ok: false, reason: "the answer has no `lines` array" }
  }
  if (!value.lines.every(Number.isInteger)) {
    return { ok: false, reason: "`lines` must contain integers only" }
  }
  const outside = value.lines.filter((n) => !allowed.has(n))
  if (outside.length) {
    return { ok: false, reason: `line(s) not in the provided log: ${outside.slice(0, 5).join(", ")}` }
  }
  const unique = [...new Set(value.lines)].sort((a, b) => a - b)
  if (unique.length > limit) {
    return { ok: false, reason: `selected ${unique.length} lines, the limit is ${limit}` }
  }
  return { ok: true, lines: unique, why: typeof value.why === "string" ? value.why.trim() : "" }
}

/** Format a selection as `N| text`, prefixed per line; huge lines stay capped. */
export function renderSelection(lines, selected, { marker = ">", maxChars = MAX_LINE_CHARS } = {}) {
  return selected
    .map((n) => `${marker} ${n}| ${capLine(lines[n - 1] ?? "", maxChars)}`)
    .join("\n")
}

/** Widen a selection by `context` lines, still inside the original document. */
export function widen(lines, selected, context = 0) {
  const out = new Set(selected)
  for (const n of selected) {
    for (let i = n - context; i <= n + context; i++) if (i >= 1 && i <= lines.length) out.add(i)
  }
  return [...out].sort((a, b) => a - b)
}

/** Pull the first JSON object out of a model answer that may carry prose or fences. */
export function parseModelJson(content) {
  const text = String(content ?? "").trim()
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  for (const candidate of [text, fenced?.[1]]) {
    if (!candidate) continue
    try {
      return JSON.parse(candidate)
    } catch {
      const start = candidate.indexOf("{")
      const end = candidate.lastIndexOf("}")
      if (start >= 0 && end > start) {
        try {
          return JSON.parse(candidate.slice(start, end + 1))
        } catch {
          // fall through
        }
      }
    }
  }
  return null
}

export const SELECTION_SCHEMA = {
  type: "object",
  properties: {
    lines: { type: "array", items: { type: "integer" } },
    why: { type: "string" },
  },
  required: ["lines", "why"],
  additionalProperties: false,
}

/**
 * Ask the model for line numbers and enforce the contract, retrying once.
 *
 * Returns a result rather than throwing: the caller decides whether a rejected
 * answer is an error (CLI) or a data point (eval). It never returns lines that
 * were not offered.
 */
export async function chatSelect({ baseURL, model, prompt, allowed, limit, timeoutMs = 180000, nonce = "" }) {
  let text = prompt
  let reason = ""
  let raw = ""
  let ms = 0
  let attempts = 0
  for (let attempt = 1; attempt <= 2; attempt++) {
    attempts = attempt
    const started = Date.now()
    const response = await fetch(`${String(baseURL).replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: `You triage build logs. Answer with JSON only.${nonce ? ` ${nonce}` : ""}`,
          },
          { role: "user", content: text },
        ],
        temperature: 0,
        top_p: 1,
        max_tokens: 300,
        response_format: {
          type: "json_schema",
          json_schema: { name: "selection", strict: true, schema: SELECTION_SCHEMA },
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => "")
      throw new Error(`chat ${response.status}: ${detail.slice(0, 300)}`)
    }
    const payload = await response.json()
    raw = payload.choices?.[0]?.message?.content ?? ""
    ms += Date.now() - started
    const checked = validateSelection(parseModelJson(raw), { allowed, limit })
    if (checked.ok) return { ...checked, raw, ms, attempts }
    reason = checked.reason
    text = `${prompt}\n\nYour previous answer was rejected: ${reason}. Return only numbers from the log above.`
  }
  return { ok: false, reason, raw, ms, attempts }
}

export function buildPrompt({ rows, total, limit }) {
  const body = rows.map((row) => `${row.n}| ${row.text}`).join("\n")
  return [
    `The log below has ${total} lines. Each shown line starts with its original line number and "|".`,
    `Some lines are omitted; the numbers are not contiguous.`,
    ``,
    `Select at most ${limit} line numbers that identify (a) the failing test or job and (b) its root cause.`,
    `Prefer the assertion, exception or error message over stack frames and passing-test noise.`,
    `A summary such as "fail 0", "0 failed" or "all tests passed" is not a failure.`,
    `If the log shows no failing test, return {"lines": [], "why": "no failure"} — do not guess.`,
    `Use only numbers that appear in the log below. Return {"lines": [ints], "why": "one sentence"}.`,
    ``,
    body,
  ].join("\n")
}
