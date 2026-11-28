// controlled-language-screen.mjs — plan, gate and aggregate the 48-draw screen.
//
// SPEC-0110 runs the instrument SPEC-0109 froze: 12 cases, four arms, one
// model, one repetition per cell. This module is the part that can be tested
// without a model or a socket:
//
//   1. `parseBudgetApproval` reads the `## Budget approval` block of the
//      evidence page; `gateScreen` refuses a screen whose approval is pending,
//      unnamed, undated, capped at another number, on another model or at
//      another repetition. The human approval is the act that precedes the
//      first paid draw, so the gate is checked before any staging.
//   2. `planScreen` turns the frozen corpus into 12 × 4 = 48 cells.
//   3. `stageFor` is the overlay: A is the current file (no text), B and C are
//      their stored text, D is the C text plus one directive line that names
//      `references/obligations.json` and the typed contracts beside it.
//   4. `cellFromRun` reads one stored draw, `summarizeArm` aggregates an arm and
//      `decide` applies the threshold: `wave` only when C or D is at least 15%
//      below A and B in tokens per accepted task with no new critical
//      violation.
//
// Tokens are the cost signal. The provider records `cost: 0` in the stored
// draws, so a zero cost is `null` (unknown), never a measured zero; USD stays
// unknown unless the provider starts reporting it.
//
// A single repetition is a screen, not a rate: nothing here publishes a pass
// rate, and the wave (12 × 4 × 6) is a separate spec.

import { contractsOf } from "./controlled-language.mjs"

/** The one model the approval covers. */
export const PRIMARY_MODEL = "opencode-go/deepseek-v4.1-flash"

/** The four arms: A is the current file, B/C/D are the corpus rewrites. */
export const ARMS = Object.freeze(["A", "B", "C", "D"])

/** 12 cases × 4 arms × 1 repetition × 1 model. */
export const SCREEN_CAP = 48
export const SCREEN_REPEAT = 1

/** The decision needs a cut of at least this much against both controls. */
export const WAVE_THRESHOLD = 0.15

/** Where the evidence page records the approval and where the result is kept. */
export const PAGE_PATH = "docs/evals/controlled-language.md"
export const RESULTS_PATH = "docs/evals/controlled-language-screen.json"

/** The staged D copy writes its typed contracts here, beside the surface. */
export const CONTRACTS_PATH = "references/obligations.json"

/**
 * The only difference between C and D. It goes at the top of the D body — after
 * the frontmatter of a skill, so the staged skill still parses — and names the
 * contracts file the staging writes beside the surface.
 */
export const D_DIRECTIVE =
  "The typed obligation contracts are in `references/obligations.json`; the agent MUST read that file before the first step."

/**
 * The corpus hash the page recorded when the instrument was frozen. A different
 * hash means the arms changed under the approval and the screen is not the one
 * that was bought.
 */
export function corpusHashOf(pageText) {
  const block = sectionOf(pageText, "The measurement") ?? String(pageText ?? "")
  return /`([a-f0-9]{64})`/.exec(block)?.[1] ?? null
}

/* --------------------------------------------------------------- budget --- */

/** The `## <heading>` section of a Markdown page, up to the next `## `. */
function sectionOf(text, heading) {
  const lines = String(text ?? "").split("\n")
  const want = heading.trim().toLowerCase()
  const start = lines.findIndex((line) => line.trim().toLowerCase() === `## ${want}`)
  if (start < 0) return null
  const out = []
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) break
    out.push(lines[i])
  }
  return out.join("\n")
}

function normalizeKey(value) {
  return String(value).toLowerCase().replace(/\s+/g, " ").trim()
}

/** A table cell or bullet value: no backticks, no bold, no surrounding spaces. */
function cleanValue(value) {
  return String(value)
    .replace(/`/g, "")
    .replace(/\*\*/g, "")
    .replace(/^\s+|\s+$/g, "")
}

/**
 * The key/value pairs of a block, from either `- key: value` bullets or
 * `| key | value |` table rows. The first occurrence wins, so a table header
 * cannot shadow a named field.
 */
function pairsOf(block) {
  const map = new Map()
  for (const raw of String(block ?? "").split("\n")) {
    const line = raw.trim()
    const bullet = /^[-*]\s+([A-Za-z][A-Za-z /-]*?):\s*(.+)$/.exec(line)
    if (bullet) {
      const key = normalizeKey(bullet[1])
      if (!map.has(key)) map.set(key, cleanValue(bullet[2]))
      continue
    }
    const row = /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/.exec(line)
    if (!row) continue
    const key = normalizeKey(row[1])
    if (/^-+$/.test(key) || key === "field") continue
    if (!map.has(key)) map.set(key, cleanValue(row[2]))
  }
  return map
}

function integerOf(value) {
  const match = /\b(\d+)\b/.exec(String(value ?? ""))
  return match ? Number(match[1]) : null
}

/**
 * The approval the screen depends on: status, approver, date, model, draw cap
 * and repetition. The repetition is read from the budget block when it states
 * one and from the frozen protocol table otherwise; both say 1.
 */
export function parseBudgetApproval(pageText) {
  const block = sectionOf(pageText, "Budget approval")
  if (!block) return null
  const pairs = pairsOf(block)
  // `Status: **approved**` and `- status: approved` are the same statement.
  const status = (/\bstatus\s*:\s*\**\s*([A-Za-z]+)/i.exec(block)?.[1] ?? "").toLowerCase() || null
  const protocol = sectionOf(pageText, "The screen protocol")
  const protocolPairs = pairsOf(protocol)
  const repeatValue = pairs.get("repeat") ?? pairs.get("repetitions") ?? protocolPairs.get("repetitions") ?? null
  return {
    status,
    approver: pairs.get("approver") ?? null,
    date: pairs.get("date") ?? null,
    model: pairs.get("model") ?? null,
    draws: pairs.has("draw cap") ? integerOf(pairs.get("draw cap")) : integerOf(block),
    repeat: integerOf(repeatValue),
    block,
  }
}

/**
 * The named refusals. Every failed check is one line; the caller prints them and
 * exits before staging anything or starting a draw.
 */
export function gateScreen(budget, { model = PRIMARY_MODEL, draws = SCREEN_CAP, repeat = SCREEN_REPEAT } = {}) {
  if (!budget) return { ok: false, errors: ["no `## Budget approval` block in the evidence page"] }
  const errors = []
  if (budget.status !== "approved") errors.push(`budget status is ${JSON.stringify(budget.status)}, not "approved"`)
  if (!budget.approver) errors.push("the budget block names no approver")
  if (!budget.date) errors.push("the budget block names no date")
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(budget.date)) errors.push(`the budget date ${JSON.stringify(budget.date)} is not YYYY-MM-DD`)
  if (budget.draws !== draws) errors.push(`the budget approves ${budget.draws ?? "no"} draw(s), not ${draws}`)
  if (budget.model !== model) errors.push(`the budget approves model ${JSON.stringify(budget.model)}, not ${model}`)
  if (budget.repeat !== repeat) errors.push(`the budget approves repeat ${budget.repeat ?? "unknown"}, not ${repeat}`)
  return { ok: errors.length === 0, errors }
}

/* ----------------------------------------------------------------- plan --- */

/** The directory a surface lives in, posix-style; contracts go there. */
export function surfaceDir(surface) {
  const parts = String(surface).split("/")
  return parts.slice(0, -1).join("/")
}

/** The contracts path the D staging writes, relative to the repository root. */
export function contractsPathFor(record) {
  return `${surfaceDir(record.surface)}/${CONTRACTS_PATH}`
}

/**
 * Insert the D directive at the top of the body: after the YAML frontmatter of
 * a skill (a line above `---` would break it), at line 1 of anything else.
 */
export function withDirective(text, line = D_DIRECTIVE) {
  const source = String(text ?? "")
  if (source.startsWith("---\n")) {
    const close = source.indexOf("\n---", 3)
    if (close >= 0) {
      const after = source.indexOf("\n", close + 1)
      if (after >= 0) return `${source.slice(0, after + 1)}\n${line}\n${source.slice(after + 1)}`
    }
  }
  return `${line}\n\n${source}`
}

/**
 * What a cell writes into its temporary worktree. A writes nothing; B and C
 * write their arm text; D writes the C text with the directive and the typed
 * contracts of its own obligation records.
 */
export function stageFor(record, arm) {
  if (arm === "A") return { text: null, contracts: null }
  const stored = record?.arms?.[arm]
  if (!stored || typeof stored.text !== "string") throw new Error(`${record?.case}: arm ${arm} has no text`)
  if (arm !== "D") return { text: stored.text, contracts: null }
  return {
    text: withDirective(stored.text),
    contracts: `${JSON.stringify(contractsOf(stored.obligations), null, 2)}\n`,
  }
}

/**
 * 12 cases × 4 arms. The plan is refused when the corpus is not the frozen one:
 * a missing arm or a different case count would silently change the screen.
 */
export function planScreen(records) {
  const cases = [...(records ?? [])].sort((a, b) => String(a?.case ?? "").localeCompare(String(b?.case ?? "")))
  const errors = []
  if (cases.length !== 12) errors.push(`the corpus has ${cases.length} case(s), not 12`)
  const seen = new Set()
  for (const record of cases) {
    if (seen.has(record?.case)) errors.push(`the corpus repeats case ${record?.case}`)
    seen.add(record?.case)
    for (const arm of ["B", "C", "D"]) {
      if (typeof record?.arms?.[arm]?.text !== "string" || !record.arms[arm].text.trim()) {
        errors.push(`${record?.case}: arm ${arm} has no text`)
      }
    }
  }
  const cells = []
  for (const record of cases) {
    for (const arm of ARMS) {
      cells.push({
        case: record.case,
        skill: record.skill,
        caseNumber: record.caseNumber,
        surface: record.surface,
        surfaceKind: record.surfaceKind,
        arm,
      })
    }
  }
  if (cells.length !== SCREEN_CAP) errors.push(`the plan is ${cells.length} cell(s), not ${SCREEN_CAP}`)
  return { cases, cells, errors, ok: errors.length === 0 }
}

/* ---------------------------------------------------------------- cells --- */

/**
 * One cell from one stored draw. A zero provider cost is `null`: the provider
 * records `cost: 0` for this model, and unknown is not zero.
 */
export function cellFromRun({ record, arm, runDir, manifest = {}, result = {}, surfaceHash = null }) {
  const execution = result.execution ?? {}
  const tokens = {
    input: Number(execution.tokens?.input ?? 0),
    output: Number(execution.tokens?.output ?? 0),
    reasoning: Number(execution.tokens?.reasoning ?? 0),
  }
  const cost = typeof execution.cost === "number" && execution.cost > 0 ? execution.cost : null
  const status = String(result.status ?? "unscored")
  const infrastructure = result.infrastructure === true || /^infrastructure:/.test(String(result.reason ?? ""))
  const contaminated = result.contaminated === true
  const accepted = status === "passed" && !infrastructure && !contaminated
  const criticalViolations = (result.assertions ?? []).filter((a) => !a.pass).map((a) => `${a.kind} ${a.arg}`)
  return {
    case: record.case,
    arm,
    skill: record.skill,
    caseNumber: record.caseNumber,
    surface: record.surface,
    surfaceKind: record.surfaceKind,
    runDir,
    status,
    reason: result.reason ?? "",
    accepted,
    firstPass: accepted && Number(execution.retries ?? 0) === 0,
    tokens,
    tokensTotal: tokens.input + tokens.output + tokens.reasoning,
    cost,
    retries: Number(execution.retries ?? 0),
    criticalViolations,
    infrastructure,
    contaminated,
    skillHash: result.skillHash ?? null,
    fixtureHash: result.fixtureHash ?? null,
    surfaceHash,
    durationMs: Number(execution.durationMs ?? 0),
    model: manifest?.params?.effectiveModel ?? manifest?.model ?? null,
    // The commit the draw actually ran on: a runner-only fix does not rewrite
    // history under a paid cell.
    repoSha: result.meta?.repoSha ?? manifest?.repoSha ?? null,
  }
}

/* ----------------------------------------------------------- aggregation --- */

function countBy(items, key) {
  const out = {}
  for (const item of items) {
    const value = key(item) ?? "unknown"
    out[value] = (out[value] ?? 0) + 1
  }
  return out
}

/** One arm over its clean draws: infrastructure and contamination are excluded. */
export function summarizeArm(arm, cells) {
  const own = (cells ?? []).filter((cell) => cell.arm === arm)
  const clean = own.filter((cell) => !cell.infrastructure && !cell.contaminated)
  const accepted = clean.filter((cell) => cell.accepted)
  const tokens = { input: 0, output: 0, reasoning: 0 }
  for (const cell of clean) {
    tokens.input += cell.tokens.input
    tokens.output += cell.tokens.output
    tokens.reasoning += cell.tokens.reasoning
  }
  const total = tokens.input + tokens.output + tokens.reasoning
  const costs = clean.map((cell) => cell.cost).filter((value) => typeof value === "number")
  return {
    cells: own.length,
    clean: clean.length,
    accepted: accepted.length,
    total: clean.length,
    firstPass: clean.filter((cell) => cell.firstPass).length,
    tokens: { ...tokens, total },
    tokensPerAccepted: accepted.length ? Math.round(total / accepted.length) : null,
    cost: costs.length ? costs.reduce((sum, value) => sum + value, 0) : null,
    retries: own.reduce((sum, cell) => sum + cell.retries, 0),
    criticalViolations: clean.flatMap((cell) => cell.criticalViolations.map((violation) => ({ case: cell.case, violation }))),
    infrastructure: own.filter((cell) => cell.infrastructure).map((cell) => ({ case: cell.case, reason: cell.reason, runDir: cell.runDir })),
    contaminated: own.filter((cell) => cell.contaminated).map((cell) => ({ case: cell.case, reason: cell.reason, runDir: cell.runDir })),
    statuses: countBy(own, (cell) => cell.status),
    runDirs: own.map((cell) => cell.runDir),
  }
}

/** How far below (`+`) or above (`-`) a control an arm sits, as a ratio. */
export function cutAgainst(arms, arm, control) {
  const own = arms?.[arm]?.tokensPerAccepted ?? null
  const base = arms?.[control]?.tokensPerAccepted ?? null
  if (own === null || base === null || base === 0) return null
  return (base - own) / base
}

function percent(ratio) {
  return `${Math.round(Math.abs(ratio) * 100)}%`
}

/**
 * The threshold, applied to tokens per accepted task. `wave` needs a cut of at
 * least 15% against both controls with no increase in critical violations;
 * `reject` says an arm lost on the same evidence; everything else is `keep`
 * (no adoption, no claim either way).
 *
 * One repetition cannot separate noise: the verdict is a recommendation, never
 * a published rate.
 */
export function decide(arms) {
  const tpa = (arm) => arms?.[arm]?.tokensPerAccepted ?? null
  const critical = (arm) => arms?.[arm]?.criticalViolations?.length ?? 0
  const accepted = (arm) => arms?.[arm]?.accepted ?? 0
  const base = [tpa("A"), tpa("B")]
  const controlsKnown = base.every((value) => typeof value === "number" && value > 0)

  const qualifies = (arm) => {
    const own = tpa(arm)
    if (own === null || !controlsKnown) return false
    const cheaper = base.every((value) => own <= value * (1 - WAVE_THRESHOLD))
    const safe = critical(arm) <= critical("A") && critical(arm) <= critical("B")
    return cheaper && safe
  }
  const worsened = (arm) => {
    if (accepted("A") > 0 && accepted(arm) === 0) return true
    if (critical(arm) > critical("A") || critical(arm) > critical("B")) return true
    const own = tpa(arm)
    const a = tpa("A")
    return own !== null && a !== null && a > 0 && own > a * (1 + WAVE_THRESHOLD)
  }

  const candidates = ["C", "D"].filter(qualifies)
  const ratios = Object.fromEntries(["A", "B", "C", "D"].map((arm) => [arm, cutAgainst(arms, arm, "A")]))

  if (candidates.length) {
    const arm = candidates.sort((a, b) => (tpa(a) ?? Infinity) - (tpa(b) ?? Infinity))[0]
    const vsA = cutAgainst(arms, arm, "A")
    const vsB = cutAgainst(arms, arm, "B")
    return {
      verdict: "wave",
      arm,
      threshold: WAVE_THRESHOLD,
      ratios,
      reason:
        `${arm} cuts tokens per accepted task by ${percent(vsA)} against A and ${percent(vsB)} against B ` +
        `(threshold ${percent(WAVE_THRESHOLD)}), with no increase in critical violations`,
    }
  }

  const lost = ["C", "D"].filter(worsened)
  if (lost.length === 2) {
    return {
      verdict: "reject",
      arm: null,
      threshold: WAVE_THRESHOLD,
      ratios,
      reason:
        "C and D both lose on the same evidence: more tokens per accepted task, more critical violations, " +
        "or no accepted task where A accepts one",
    }
  }
  // A positive ratio is a cut (cheaper than A); a negative one is a loss.
  // The sentence must read the sign, or the record says the opposite of the
  // numbers it prints next to it.
  const worst = ["C", "D"]
    .map((arm) => (ratios[arm] === null ? null : ratios[arm]))
    .filter((value) => typeof value === "number")
  const best = worst.length ? Math.max(...worst) : null
  const detail =
    best === null
      ? "no arm produced a comparable cost"
      : best >= 0
        ? `the best cut is ${percent(best)} against A`
        : `the best arm is ${percent(best)} above A`
  return {
    verdict: "keep",
    arm: null,
    threshold: WAVE_THRESHOLD,
    ratios,
    reason: `no arm reaches ${percent(WAVE_THRESHOLD)} below both controls (${detail}); no adoption`,
  }
}

/**
 * What the run persists between attempts. A draw counts when it starts, so the
 * open draws and the aborted/superseded ones travel with the cells; without
 * them a resume cannot name what the previous process started.
 */
export function stateDocument(state) {
  return {
    screen: "controlled-language",
    spec: "SPEC-0110",
    model: PRIMARY_MODEL,
    repeat: SCREEN_REPEAT,
    cap: SCREEN_CAP,
    corpusHash: state.corpusHash ?? null,
    head: state.head ?? null,
    measuredAt: state.measuredAt ?? null,
    updatedAt: new Date().toISOString(),
    draws: state.draws ?? 0,
    infraRetries: state.infraRetries ?? [],
    abortedDraws: state.abortedDraws ?? [],
    supersededDraws: state.supersededDraws ?? [],
    // Keyed by `case/arm`: up to `--concurrency` draws are in flight at once,
    // so one slot would lose all but the last one.
    openDraw: state.openDraw ?? {},
    cells: [...(state.cells ?? [])].sort(
      (a, b) => String(a.case).localeCompare(String(b.case)) || ARMS.indexOf(a.arm) - ARMS.indexOf(b.arm),
    ),
  }
}

/**
 * A draw that was in flight when the process died never returned: move it from
 * `openDraw` to `abortedDraws` so the next attempt names it. Returns how many
 * it converted (0 means the state is unchanged).
 */
export function adoptOpenDraws(state, reason = "the run stopped before the draw returned") {
  const open = state.openDraw ?? {}
  const entries = Array.isArray(open) ? open : Object.values(open)
  state.abortedDraws ??= []
  for (const entry of entries) state.abortedDraws.push({ ...entry, reason })
  state.openDraw = {}
  return entries.length
}

/** The whole result document: the 48 cells, the four arms and the decision. */
export function aggregate({
  cells,
  budget = null,
  model = PRIMARY_MODEL,
  repeat = SCREEN_REPEAT,
  corpusHash = null,
  measuredAt = null,
  draws = null,
  abortedDraws = [],
  supersededDraws = [],
}) {
  const arms = Object.fromEntries(ARMS.map((arm) => [arm, summarizeArm(arm, cells)]))
  return {
    screen: "controlled-language",
    spec: "SPEC-0110",
    issue: 26,
    model,
    repeat,
    cap: SCREEN_CAP,
    corpusHash,
    measuredAt,
    budget,
    // A draw counts when it starts, not when it returns: an aborted or
    // superseded attempt stays in the record instead of vanishing.
    draws: draws ?? cells.length + abortedDraws.length + supersededDraws.length,
    drawsWithResult: cells.length + supersededDraws.length,
    abortedDraws,
    supersededDraws,
    cells: [...cells].sort((a, b) => String(a.case).localeCompare(String(b.case)) || ARMS.indexOf(a.arm) - ARMS.indexOf(b.arm)),
    arms,
    decision: decide(arms),
    limits: [
      "one repetition per cell: a screen, not a rate",
      "one model: no second model and no strong-model baseline",
      "cost is measured in tokens; the provider records cost: 0, so USD is unknown, never zero",
      "an infrastructure draw (stall, timeout, provider abort) is excluded from the denominator and named",
      "no behavioural retry; the harness infrastructure retry is recorded and named",
      "a case whose surface is an eval fixture changes the fixture, not the skill: its arms differ by surfaceHash while skillHash is identical by design",
    ],
  }
}
