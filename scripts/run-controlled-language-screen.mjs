#!/usr/bin/env node
// run-controlled-language-screen.mjs — the 48-draw controlled-language screen.
//
// SPEC-0110. The instrument is frozen in SPEC-0109: 12 cases, four arms (A the
// current file, B concise, C profile v1, D C plus typed contracts), one model,
// one repetition per cell. This CLI runs the screen and nothing else:
//
//   --dry-run   print the 48-cell plan and the budget block; no model, no write
//   --run       stage each cell in a temporary git worktree of HEAD, run its
//               case through the existing `eval.mjs` with `--repeat 1`, read the
//               stored draw and remove the worktree
//
// The budget gate is real: `--run` refuses before staging when the
// `## Budget approval` block is pending, unnamed, undated, capped at another
// number, on another model or at another repetition, or when the corpus hash is
// not the one the page froze.
//
// Nothing in the checkout moves while the screen runs. Each cell gets its own
// `git worktree` outside the repository (under the system temporary directory);
// only the case's surface is written there (and, for D, the contracts beside
// it). Progress is kept in `~/.local/share/opencode/evals/controlled-language-
// screen-state.json` so a crash resumes without paying for a cell twice; only
// the final result document is written into `docs/evals/`.
//
// A draw the harness discards as infrastructure (stall, timeout, provider
// abort) is excluded from the arm's denominator and re-run at most once; the
// retry is named in the result. No behavioural retry is added.

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { spawn, spawnSync } from "node:child_process"
import { homedir, tmpdir } from "node:os"
import { basename, dirname, join, relative, resolve } from "node:path"

import {
  ARMS,
  PAGE_PATH,
  PRIMARY_MODEL,
  RESULTS_PATH,
  SCREEN_CAP,
  SCREEN_REPEAT,
  WAVE_THRESHOLD,
  aggregate,
  cellFromRun,
  contractsPathFor,
  corpusHashOf,
  gateScreen,
  parseBudgetApproval,
  planScreen,
  stageFor,
  surfaceDir,
} from "./lib/controlled-language-screen.mjs"
import { slug } from "./lib/evals/runs.mjs"

const USAGE = `Usage: node scripts/run-controlled-language-screen.mjs [--dry-run | --run] [options]

  --dry-run        print the 48-cell plan and the budget gate; runs no model (default)
  --run            run the approved screen; refuses unless the budget block is approved
  --page <path>    the evidence page holding the budget block (default ${PAGE_PATH})
  --out <path>     where the result document is written (default ${RESULTS_PATH})
  --concurrency <n> cells in flight at once (default 4)
  --fresh          discard a stored screen state instead of refusing to mix it
  --json           print the plan/result document instead of the table

The screen is 12 cases × 4 arms × 1 repetition = 48 draws on ${PRIMARY_MODEL}.
`

const OUT_ROOT = join(homedir(), ".local/share/opencode/evals")
const STATE_PATH = join(OUT_ROOT, "controlled-language-screen-state.json")
const CORPUS = "docs/analysis/controlled-language"
const EVAL_TIMEOUT_SECONDS = 900
const EVAL_STALL_SECONDS = 120

/* ------------------------------------------------------------------ args --- */

function parseArgs(argv) {
  const opt = {
    mode: "dry-run",
    page: PAGE_PATH,
    out: RESULTS_PATH,
    concurrency: 4,
    fresh: false,
    json: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("--")) fail(`${arg} needs a value`)
      i++
      return next
    }
    if (arg === "--dry-run") opt.mode = "dry-run"
    else if (arg === "--run") opt.mode = "run"
    else if (arg === "--page") opt.page = value()
    else if (arg === "--out") opt.out = value()
    else if (arg === "--concurrency") {
      opt.concurrency = Number(value())
      if (!(Number.isInteger(opt.concurrency) && opt.concurrency > 0 && opt.concurrency <= SCREEN_CAP)) {
        fail(`--concurrency expects a positive integer up to ${SCREEN_CAP} (got ${opt.concurrency})`)
      }
    } else if (arg === "--fresh") opt.fresh = true
    else if (arg === "--json") opt.json = true
    else if (arg === "--help" || arg === "-h") {
      console.log(USAGE)
      process.exit(0)
    } else fail(`unknown flag ${arg}\n\n${USAGE}`)
  }
  return opt
}

function fail(message) {
  console.error(message)
  process.exit(2)
}

function git(args, cwd) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" })
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${(result.stderr || result.stdout || "").trim()}`)
  return String(result.stdout ?? "")
}

function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex")
}

/* ---------------------------------------------------------------- corpus --- */

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(path))
    else out.push(path)
  }
  return out
}

// The documented command, run from the repository root: the sorted
// `shasum -a 256` lines over repo-relative paths, hashed once more.
function corpusHash(root) {
  const files = walk(join(root, CORPUS)).sort()
  const text = files
    .map((file) => `${sha256File(file)}  ${relative(root, file).split("\\").join("/")}\n`)
    .join("")
  return createHash("sha256").update(text).digest("hex")
}

function readCorpus(root) {
  const dir = join(root, CORPUS, "arms")
  return readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => JSON.parse(readFileSync(join(dir, file), "utf8")))
}

/* ----------------------------------------------------------------- stage --- */

// The paths a cell may touch in its temporary worktree: the surface, and for D
// the contracts directory beside it. Anything else is a staging bug.
function allowedChanges(record, arm) {
  if (arm === "A") return []
  if (arm === "D") return [record.surface, `${surfaceDir(record.surface)}/references`]
  return [record.surface]
}

function stageCell({ repo, tmp, head, record, arm }) {
  const base = mkdtempSync(join(tmp, `cls-${slug(record.case)}-${arm}-`))
  const tree = join(base, "tree")
  try {
    git(["worktree", "add", "--detach", tree, head], repo)
    const staged = stageFor(record, arm)
    const surfaceFile = join(tree, record.surface)
    if (staged.text !== null) writeFileSync(surfaceFile, staged.text)
    if (staged.contracts !== null) {
      const contractsFile = join(tree, contractsPathFor(record))
      mkdirSync(dirname(contractsFile), { recursive: true })
      writeFileSync(contractsFile, staged.contracts)
    }
    // Porcelain is `XY <path>`; the leading status column is a space for a
    // modified file, so trimming the line first eats the path's first character.
    const changed = git(["status", "--porcelain"], tree)
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => line.slice(3).trim().replace(/\/$/, ""))
    const allowed = allowedChanges(record, arm)
    // A new directory shows up as `references/` in porcelain, an existing one as
    // its file (`references/obligations.json`); a declared directory covers its
    // subtree either way.
    const covers = (want) => (path) => path === want || path.startsWith(`${want}/`)
    const unexpected = changed.filter((path) => !allowed.some((want) => covers(want)(path)))
    const untouched = allowed.filter((want) => !changed.some(covers(want)))
    if (unexpected.length || untouched.length) {
      throw new Error(
        `${record.case}/${arm}: staged worktree changed ${JSON.stringify(changed)}, expected ${JSON.stringify(allowed)}`,
      )
    }
    return { base, tree, surfaceHash: sha256File(surfaceFile) }
  } catch (error) {
    removeTree(repo, tree, base)
    throw error
  }
}

function removeTree(repo, tree, base) {
  try {
    spawnSync("git", ["worktree", "remove", "--force", tree], { cwd: repo, encoding: "utf8" })
  } catch {}
  rmSync(base, { recursive: true, force: true })
  spawnSync("git", ["worktree", "prune"], { cwd: repo, encoding: "utf8" })
}

function runEval({ tree, record }) {
  const args = [
    join(tree, "scripts/eval.mjs"),
    "run",
    record.skill,
    String(record.caseNumber),
    "--root",
    join(tree, "skills"),
    "--model",
    PRIMARY_MODEL,
    "--repeat",
    String(SCREEN_REPEAT),
    "--level",
    "behavior",
    "--timeout",
    String(EVAL_TIMEOUT_SECONDS),
    "--stall-seconds",
    String(EVAL_STALL_SECONDS),
  ]
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: tree, env: process.env })
    let stdout = ""
    let stderr = ""
    child.stdout.on("data", (chunk) => (stdout += chunk))
    child.stderr.on("data", (chunk) => (stderr += chunk))
    child.on("close", (code) => resolve({ code, stdout, stderr }))
    child.on("error", (error) => resolve({ code: -1, stdout, stderr: `${stderr}\n${error.message}` }))
  })
}

function readRun(runDir, record) {
  const manifestPath = join(runDir, "manifest.json")
  if (!existsSync(manifestPath)) throw new Error(`no manifest.json in ${runDir}`)
  const resultPath = join(runDir, "cases", `${slug(record.skill)}--${String(record.caseNumber).padStart(2, "0")}`, "result.json")
  if (!existsSync(resultPath)) throw new Error(`no result.json for case ${record.caseNumber} in ${runDir}`)
  return {
    manifest: JSON.parse(readFileSync(manifestPath, "utf8")),
    result: JSON.parse(readFileSync(resultPath, "utf8")),
  }
}

async function runCell({ repo, tmp, head, byCase }, cell) {
  const record = byCase.get(cell.case)
  const staged = stageCell({ repo, tmp, head, record, arm: cell.arm })
  try {
    const started = Date.now()
    const { code, stdout, stderr } = await runEval({ tree: staged.tree, record })
    const runDir = /^Run directory:\s*(.+)$/m.exec(stderr)?.[1]?.trim()
    if (!runDir) {
      const tail = (stderr || stdout).trim().split("\n").slice(-8).join("\n")
      throw new Error(`${cell.case}/${cell.arm}: eval produced no run directory (exit ${code})\n${tail}`)
    }
    const { manifest, result } = readRun(runDir, record)
    const read = cellFromRun({
      record,
      arm: cell.arm,
      runDir: basename(runDir),
      manifest,
      result,
      surfaceHash: staged.surfaceHash,
    })
    read.runPath = runDir
    read.seconds = Math.round((Date.now() - started) / 1000)
    read.evalExit = code
    return read
  } finally {
    removeTree(repo, staged.tree, staged.base)
  }
}

/* ------------------------------------------------------------- progress --- */

function writeAtomic(file, text) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(`${file}.tmp`, text)
  renameSync(`${file}.tmp`, file)
}

function saveState(state) {
  const document = {
    screen: "controlled-language",
    spec: "SPEC-0110",
    model: PRIMARY_MODEL,
    repeat: SCREEN_REPEAT,
    cap: SCREEN_CAP,
    corpusHash: state.corpusHash,
    head: state.head,
    updatedAt: new Date().toISOString(),
    draws: state.draws,
    infraRetries: state.infraRetries,
    cells: state.cells.sort((a, b) => String(a.case).localeCompare(String(b.case)) || ARMS.indexOf(a.arm) - ARMS.indexOf(b.arm)),
  }
  writeAtomic(STATE_PATH, `${JSON.stringify(document, null, 2)}\n`)
}

function key(cell) {
  return `${cell.case}/${cell.arm}`
}

function loadState({ corpusHash: hash, fresh }) {
  if (!existsSync(STATE_PATH) || fresh) return null
  let state
  try {
    state = JSON.parse(readFileSync(STATE_PATH, "utf8"))
  } catch (error) {
    fail(`the stored screen state is not valid JSON: ${error.message}`)
  }
  if (state.corpusHash !== hash) {
    fail(
      `the stored screen state was measured on corpus ${String(state.corpusHash).slice(0, 12)}…, ` +
        `the checkout has ${hash.slice(0, 12)}…; refusing to mix them (--fresh discards the stored state)`,
    )
  }
  if (state.model !== PRIMARY_MODEL) fail(`the stored screen state ran ${state.model}, not ${PRIMARY_MODEL}; refusing to mix`)
  return state
}

/* ---------------------------------------------------------------- report --- */

function formatNumber(value) {
  return typeof value === "number" ? String(value) : "unknown"
}

function table(result) {
  const rows = ["arm  accepted  first-pass  input     output   reasoning  tokens/task  cost     retries  critical"]
  for (const arm of ARMS) {
    const a = result.arms[arm]
    rows.push(
      [
        arm.padEnd(3),
        `${a.accepted}/${a.total}`.padEnd(8),
        String(a.firstPass).padEnd(10),
        String(a.tokens.input).padEnd(9),
        String(a.tokens.output).padEnd(8),
        String(a.tokens.reasoning).padEnd(10),
        formatNumber(a.tokensPerAccepted).padEnd(12),
        (a.cost === null ? "unknown" : `$${a.cost.toFixed(4)}`).padEnd(8),
        String(a.retries).padEnd(8),
        String(a.criticalViolations.length),
      ].join("  "),
    )
  }
  return rows.join("\n")
}

/* ------------------------------------------------------------------ main --- */

async function main() {
  const opt = parseArgs(process.argv.slice(2))
  const repo = resolve(process.cwd())
  const top = git(["rev-parse", "--show-toplevel"], repo).trim()
  if (resolve(top) !== repo) fail(`run the screen from the repository root (${top})`)

  const pagePath = resolve(repo, opt.page)
  if (!existsSync(pagePath)) fail(`no evidence page at ${pagePath}`)
  const page = readFileSync(pagePath, "utf8")
  const budget = parseBudgetApproval(page)
  const gate = gateScreen(budget)
  const recordedHash = corpusHashOf(page)
  const hash = corpusHash(repo)
  const errors = [...gate.errors]
  if (recordedHash && recordedHash !== hash) {
    errors.push(`the corpus is ${hash.slice(0, 12)}…, the page froze ${recordedHash.slice(0, 12)}…`)
  }
  if (!budget) errors.push("no budget approval: no draw can start")

  const records = readCorpus(repo)
  const plan = planScreen(records)
  errors.push(...plan.errors)

  const byCase = new Map(records.map((record) => [record.case, record]))

  if (opt.mode === "dry-run") {
    const brief = budget
      ? `approved by ${budget.approver} on ${budget.date}: ${budget.draws} draws on ${budget.model}, repeat ${budget.repeat}`
      : "no budget block"
    const lines = [
      `Controlled-language screen (SPEC-0110) — ${plan.cells.length} cells on ${PRIMARY_MODEL}, repeat ${SCREEN_REPEAT}`,
      `Budget: ${budget?.status === "approved" ? brief : `${budget?.status ?? "missing"} — ${brief}`}`,
      `Corpus: ${hash.slice(0, 12)}…`,
      errors.length ? `Gate: REFUSED — ${errors.join("; ")}` : "Gate: ok",
      "",
    ]
    if (opt.json) {
      console.log(
        JSON.stringify(
          { model: PRIMARY_MODEL, repeat: SCREEN_REPEAT, cap: SCREEN_CAP, corpusHash: hash, budget, gate: { ok: errors.length === 0, errors }, cells: plan.cells },
          null,
          2,
        ),
      )
      return errors.length ? 1 : 0
    }
    for (const cell of plan.cells) {
      lines.push(
        `  ${cell.arm}  ${cell.case.padEnd(42)} ${`${cell.skill} #${cell.caseNumber}`.padEnd(38)} ${cell.surface}`,
      )
    }
    const perArm = ARMS.map((arm) => `${arm}: ${plan.cells.filter((cell) => cell.arm === arm).length}`)
    lines.push("", `Per arm — ${perArm.join("  ")}  (total ${plan.cells.length})`)
    lines.push(`Result document: ${RESULTS_PATH}`)
    console.log(lines.join("\n"))
    return errors.length ? 1 : 0
  }

  // --run: the gate is checked before a worktree is made or a draw starts.
  if (errors.length) {
    console.error("refusing to run the screen:")
    for (const error of errors) console.error(`  - ${error}`)
    return 2
  }

  const baseline = git(["status", "--porcelain"], repo).trim()
  if (baseline) {
    console.error("refusing to run: the checkout has uncommitted changes; the screen stages HEAD, not the worktree")
    console.error(baseline)
    return 2
  }

  const head = git(["rev-parse", "HEAD"], repo).trim()
  const tmp = join(tmpdir(), "opencode")
  mkdirSync(tmp, { recursive: true })

  const stored = loadState({ corpusHash: hash, fresh: opt.fresh })
  const state = {
    repo,
    head,
    tmp,
    byCase,
    corpusHash: hash,
    cells: stored?.cells ?? [],
    draws: stored?.draws ?? 0,
    infraRetries: stored?.infraRetries ?? [],
    abortedDraws: stored?.abortedDraws ?? [],
    supersededDraws: stored?.supersededDraws ?? [],
    openDraw: stored?.openDraw ?? null,
  }
  // A draw that was in flight when the process died never returned: keep it in
  // the record as an abort instead of letting it vanish on resume.
  if (state.openDraw) {
    state.abortedDraws.push({ ...state.openDraw, reason: "the run stopped before the draw returned" })
    state.openDraw = null
    saveState(state)
  }

  const recorded = new Map(state.cells.map((cell) => [key(cell), cell]))
  const retriesFor = (cell) => state.infraRetries.filter((entry) => entry.cell === key(cell)).length
  const pending = []
  let reused = 0
  for (const planned of plan.cells) {
    const prior = recorded.get(key(planned))
    if (prior && !prior.infrastructure) {
      // A cell drawn before the cell carried its commit: read it back rather
      // than claim a head the draw did not run on.
      if (!prior.repoSha && prior.runPath) {
        const manifest = join(prior.runPath, "manifest.json")
        if (existsSync(manifest)) prior.repoSha = JSON.parse(readFileSync(manifest, "utf8")).repoSha ?? null
      }
      reused++
      continue
    }
    // An infrastructure draw is re-run at most once, and the retry is named.
    if (prior && prior.infrastructure && retriesFor(planned) >= 1) continue
    pending.push(planned)
  }
  const plannedRetries = pending.filter((cell) => recorded.get(key(cell))?.infrastructure).length
  if (state.draws + pending.length > SCREEN_CAP + state.infraRetries.length + plannedRetries) {
    fail(`the plan would draw ${state.draws + pending.length} times, over the cap of ${SCREEN_CAP}`)
  }
  console.log(
    `Screen: ${plan.cells.length} cells on ${PRIMARY_MODEL}, repeat ${SCREEN_REPEAT}; ` +
      `${reused} reused from the stored state, ${pending.length} to draw (concurrency ${opt.concurrency})`,
  )
  for (const retry of state.infraRetries) console.error(`infrastructure retry: ${retry.cell} (${retry.reason})`)

  let cursor = 0
  let aborted = null
  const lanes = Array.from({ length: Math.min(opt.concurrency, pending.length) }, async () => {
    while (!aborted && cursor < pending.length) {
      const cell = pending[cursor++]
      // The draw counts when it starts: a killed or aborted attempt is still a
      // draw, and the open record lets the next resume name it.
      state.draws++
      state.openDraw = { case: cell.case, arm: cell.arm, at: new Date().toISOString() }
      saveState(state)
      try {
        const priorInfra = recorded.get(key(cell))?.infrastructure ? recorded.get(key(cell)) : null
        const drawn = await runCell(state, cell)
        state.openDraw = null
        if (priorInfra && retriesFor(cell) === 0) {
          state.infraRetries.push({
            cell: key(cell),
            reason: priorInfra.reason,
            at: new Date().toISOString(),
            runDir: priorInfra.runDir ?? null,
          })
          if (priorInfra.runDir) {
            state.supersededDraws.push({ case: cell.case, arm: cell.arm, runDir: priorInfra.runDir, reason: priorInfra.reason })
          }
        }
        const index = state.cells.findIndex((existing) => key(existing) === key(cell))
        if (index >= 0) state.cells[index] = drawn
        else state.cells.push(drawn)
        saveState(state)
        const after = git(["status", "--porcelain"], repo).trim()
        if (after !== baseline) {
          aborted = new Error(`the checkout changed while staging: ${after.replace(/\n/g, "; ")}`)
          break
        }
        console.log(
          `  ${cell.arm} ${cell.case}: ${drawn.status}${drawn.accepted ? "" : ` (${drawn.reason || "not accepted"})`} — ${drawn.runDir}`,
        )
      } catch (error) {
        aborted = error
        break
      }
    }
  })
  await Promise.all(lanes)
  if (aborted) {
    saveState(state)
    console.error(`\nscreen stopped: ${aborted.message}`)
    console.error(`stored ${state.cells.length} cell(s) in ${STATE_PATH}; --run resumes without redrawing them`)
    return 1
  }

  const measuredAt = new Date().toISOString()
  const result = aggregate({
    cells: state.cells,
    budget: budget && {
      status: budget.status,
      approver: budget.approver,
      date: budget.date,
      model: budget.model,
      draws: budget.draws,
      repeat: budget.repeat,
    },
    corpusHash: hash,
    measuredAt,
    draws: state.draws,
    abortedDraws: state.abortedDraws,
    supersededDraws: state.supersededDraws,
  })
  result.head = head
  result.draws = state.draws
  result.infrastructureRetries = state.infraRetries
  result.complete = state.cells.length === SCREEN_CAP
  writeAtomic(resolve(repo, opt.out), `${JSON.stringify(result, null, 2)}\n`)

  if (opt.json) {
    console.log(JSON.stringify(result, null, 2))
    return result.complete ? 0 : 1
  }
  console.log(`\n${table(result)}\n`)
  console.log(`Decision: ${result.decision.verdict} — ${result.decision.reason}`)
  console.log(`\n${state.cells.length}/${SCREEN_CAP} cells recorded, ${state.draws} draw(s), ${state.infraRetries.length} infrastructure retry(ies).`)
  console.log(`Result document: ${opt.out}`)
  console.log(`Threshold: ${WAVE_THRESHOLD * 100}% below A and B in tokens per accepted task, no new critical violation.`)
  return result.complete ? 0 : 1
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error.stack || error.message)
    process.exit(1)
  },
)
