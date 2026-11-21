// classify.mjs — read a raw note and say what it is, before it is filed.
//
// The skill it serves (`process-inbox`) asks one question first: does this note
// commit to something, explore options, or just think out loud? Getting that
// wrong in one direction is cheap (a human re-reads a settled note); getting it
// wrong in the other files a proposal as a decision and corrupts the product
// docs. So the prompt is written against *over-claiming*, and the eval scores
// that direction separately.

export const REGISTERS = ["firm", "exploratory", "rumination"]
export const DESTINATIONS = ["product", "principles", "experience", "system", "decisions", "backlog", "none"]

export const SCHEMA = {
  type: "object",
  properties: {
    register: { type: "string", enum: REGISTERS },
    mixed: { type: "boolean" },
    destinations: { type: "array", items: { type: "string", enum: DESTINATIONS } },
    confidence: { type: "number" },
    why: { type: "string" },
  },
  required: ["register", "mixed", "destinations", "confidence", "why"],
  additionalProperties: false,
}

/**
 * v1 is the first thing anyone writes: the three definitions. v2 adds the
 * decision test and names the failure mode, because v1 called every structured
 * proposal "firm".
 */
export const PROMPTS = {
  v1: `You classify raw product notes before they are filed.
register:
- firm: the note commits ("we will", "decided", a concrete spec or constraint).
- exploratory: it thinks through options without settling (what-if, alternatives, a proposal under evaluation).
- rumination: it reflects or expresses feeling without a clear product direction.
mixed: true only when sections disagree.
destinations: product, principles, experience, system, decisions, backlog, none. Use ["none"] when nothing is stable.
Answer with JSON only.`,
  v2: `You classify raw product notes before they are filed. The note is not yours; judge only what it records.

firm — the note records something already decided: a constraint, a spec, a settled principle, a named decision. The core claim is stated as true, not asked.
exploratory — the note proposes, recommends, evaluates, compares, surveys, or asks. A detailed or confident proposal is still exploratory until someone decides. Recommendations and "we should consider" are exploratory.
rumination — reflection or feeling with no product direction.
mixed — true when the note both records decisions and leaves questions open; say so and name the open part in "why".

Do not infer a decision from a confident tone, length, tables, or imperative phrasing. If the note's own words mark something as a proposal, a review, an evaluation, or "to decide", it is not firm.

destinations: product, principles, experience, system, decisions, backlog, none. Use ["none"] when nothing is stable.
"why" must begin with the shortest verbatim phrase that justifies the register (at most 12 words), then one sentence.
Answer with JSON only.`,
}

/** Strip frontmatter and cap the input: register is decided early, not late. */
export function prepareNote(text, { maxChars = 6000 } = {}) {
  const body = String(text).replace(/^---\n[\s\S]*?\n---\n/, "")
  return body.trim().slice(0, maxChars)
}

export function buildPrompt({ text, variant = "v2" }) {
  const base = PROMPTS[variant] ?? PROMPTS.v2
  return `${base}\n\n<note>\n${text}\n</note>`
}

/**
 * The deterministic baseline: two cue sets and a conservative tie-break.
 *
 * It cannot detect `mixed`, and it settles only when nothing in the note sounds
 * open. That is the comparison a model has to beat to be worth its latency.
 */
const FIRM_CUES =
  /\b(deve|devem|deveria|vamos|decid\w*|decidido|definir|adotar|will|must|shall|passa a|não deve|é mais importante)\b/i
const OPEN_CUES =
  /\b(talvez|não sei|não sabemos|poderia|criaria|recomend\w*|propost\w*|vale|hipótese|survey|avaliação|alternativa|acho que|what if|maybe|revisar se|opções)\b/i

export function keywordBaseline(text) {
  const firm = FIRM_CUES.test(text)
  const open = OPEN_CUES.test(text)
  return {
    register: firm && !open ? "firm" : "exploratory",
    mixed: false,
    destinations: ["none"],
    confidence: 0,
    why: firm ? (open ? "firm and open cues both present" : "commitment cue") : "open cue or no commitment",
    baseline: true,
  }
}

/** Parse a model answer that may carry fences or prose. */
export function parseAnswer(content) {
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

export function validateAnswer(value) {
  if (!value || typeof value !== "object") return { ok: false, reason: "answer is not an object" }
  if (!REGISTERS.includes(value.register)) return { ok: false, reason: `register '${value.register}' is not one of ${REGISTERS.join(", ")}` }
  if (typeof value.mixed !== "boolean") return { ok: false, reason: "mixed must be boolean" }
  if (!Array.isArray(value.destinations) || !value.destinations.length) {
    return { ok: false, reason: "destinations must be a non-empty array" }
  }
  const bad = value.destinations.filter((d) => !DESTINATIONS.includes(d))
  if (bad.length) return { ok: false, reason: `unknown destination(s): ${bad.join(", ")}` }
  if (typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) {
    return { ok: false, reason: "confidence must be a number in [0,1]" }
  }
  if (typeof value.why !== "string" || !value.why.trim()) return { ok: false, reason: "why must be a non-empty string" }
  return {
    ok: true,
    register: value.register,
    mixed: value.mixed,
    destinations: [...new Set(value.destinations)],
    confidence: value.confidence,
    why: value.why.trim(),
  }
}

export async function classify({ baseURL, model, text, variant = "v2", timeoutMs = 120000, nonce = "" }) {
  const prompt = buildPrompt({ text, variant })
  const started = Date.now()
  const response = await fetch(`${String(baseURL).replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: `You classify product notes. Answer with JSON only.${nonce ? ` ${nonce}` : ""}` },
        { role: "user", content: prompt },
      ],
      temperature: 0,
      top_p: 1,
      max_tokens: 300,
      response_format: {
        type: "json_schema",
        json_schema: { name: "classification", strict: true, schema: SCHEMA },
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(`chat ${response.status}: ${detail.slice(0, 300)}`)
  }
  const payload = await response.json()
  const raw = payload.choices?.[0]?.message?.content ?? ""
  const checked = validateAnswer(parseAnswer(raw))
  return { ...checked, raw, ms: Date.now() - started, variant }
}

/* --------------------------------------------------------------- sections --- */

/**
 * Split a note on level-2 headings. The H1 is context for every section, not a
 * section of its own; a note without headings is one section.
 */
export function splitSections(text, { maxChars = 4000, minChars = 20 } = {}) {
  const body = String(text).replace(/^---\n[\s\S]*?\n---\n/, "")
  const lines = body.split("\n")
  const title = (lines.find((line) => /^#\s+/.test(line)) ?? "").replace(/^#\s+/, "").trim()
  const sections = []
  let heading = title || "(note)"
  let bucket = []
  const flush = () => {
    const content = bucket.filter((line) => !/^#\s+/.test(line)).join("\n").trim()
    if (content.length >= minChars) sections.push({ heading, text: content.slice(0, maxChars) })
    bucket = []
  }
  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+)$/)
    if (h2) {
      flush()
      heading = h2[1].trim()
      continue
    }
    bucket.push(line)
  }
  flush()
  if (sections.length) return { title, sections }
  const whole = body.trim().slice(0, maxChars)
  return { title, sections: whole ? [{ heading: title || "(note)", text: whole }] : [] }
}

/**
 * Weighted plurality over sections, with mixed as "settles somewhere and
 * explores somewhere". Ties go to exploratory: the safe direction.
 */
export function aggregateSections(results) {
  const byRegister = new Map()
  for (const result of results) {
    byRegister.set(result.register, (byRegister.get(result.register) ?? 0) + (result.weight ?? result.text?.length ?? 1))
  }
  const ranked = [...byRegister.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1]
    const safe = (name) => (name === "exploratory" ? 0 : 1)
    return safe(a[0]) - safe(b[0])
  })
  const registers = new Set(results.map((result) => result.register))
  const destinations = [...new Set(results.flatMap((result) => result.destinations))].filter((name) => name !== "none")
  return {
    register: ranked[0][0],
    mixed: registers.has("firm") && [...registers].some((name) => name !== "firm"),
    destinations: destinations.length ? destinations : ["none"],
    confidence: results.reduce((sum, result) => sum + (result.confidence ?? 0), 0) / results.length,
    why: results
      .slice(0, 5)
      .map((result) => `${result.heading}: ${result.register}`)
      .join("; "),
  }
}

/** Classify each section, then aggregate. One model call per section. */
export async function classifySections({ baseURL, model, text, nonce = "", timeoutMs = 120000 }) {
  const { title, sections } = splitSections(text)
  const results = []
  let ms = 0
  for (const section of sections) {
    const answer = await classify({
      baseURL,
      model,
      text: `Note: ${title || "(untitled)"}\nSection: ${section.heading}\n\n${section.text}`,
      nonce,
      timeoutMs,
    })
    ms += answer.ms
    if (answer.ok) results.push({ ...answer, heading: section.heading, weight: section.text.length })
  }
  if (!results.length) return { ok: false, reason: "every section failed the contract", ms, sections: [] }
  return {
    ok: true,
    ...aggregateSections(results),
    ms,
    sections: results.map((result) => ({ heading: result.heading, register: result.register })),
  }
}
