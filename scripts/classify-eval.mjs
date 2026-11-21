#!/usr/bin/env node
// classify-eval.mjs — does a local 4B classify notes well enough to route them?
//
// Ground truth is `scripts/lib/classify-labels.json`: 23 real notes from this
// machine, labelled in a separate pass with the rubric the file records. The
// notes live outside this repo, so a missing note or a changed hash is reported
// and skipped rather than scored.
//
// Two prompts and one baseline are compared:
//   v1  the three definitions (what anyone writes first)
//   v2  the same plus a decision test and the over-claiming failure mode
//   heuristic  cue words, settles only when nothing sounds open
//
// Exits 0 when the comparison ran, 1 on a bad invocation or unreadable labels,
// 2 when the model endpoint is unreachable. Not a gate.

import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"

import { classify, keywordBaseline, prepareNote } from "./lib/classify.mjs"

const USAGE = `Usage: classify-eval [options]

Options:
  --labels <path>    label file (default: scripts/lib/classify-labels.json)
  --model <id>       chat model (default: google/gemma-4-e4b)
  --base-url <url>   endpoint (default: http://127.0.0.1:1234/v1)
  --json             machine output
  -h, --help`

function parseArgs(argv) {
  const options = {
    labels: new URL("./lib/classify-labels.json", import.meta.url).pathname,
    model: process.env.CLASSIFY_MODEL || "google/gemma-4-e4b",
    baseURL: process.env.CLASSIFY_BASE_URL || "http://127.0.0.1:1234/v1",
    json: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const next = argv[++i]
      if (next === undefined) throw new Error(`${arg} needs a value`)
      return next
    }
    if (arg === "--labels") options.labels = value()
    else if (arg === "--model") options.model = value()
    else if (arg === "--base-url") options.baseURL = value()
    else if (arg === "--json") options.json = true
    else if (arg === "-h" || arg === "--help") options.help = true
    else throw new Error(`unknown option ${arg}`)
  }
  return options
}

const sha = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16)

function loadCases(labelsPath) {
  const labels = JSON.parse(readFileSync(labelsPath, "utf8"))
  const cases = []
  const skipped = []
  for (const entry of labels.entries) {
    if (!existsSync(entry.path)) {
      skipped.push({ id: entry.id, reason: "note not on this machine" })
      continue
    }
    const text = readFileSync(entry.path, "utf8")
    if (sha(text) !== entry.sha) {
      skipped.push({ id: entry.id, reason: "note changed since labelling" })
      continue
    }
    cases.push({ ...entry, text: prepareNote(text) })
  }
  return { labels, cases, skipped }
}

function score(cases, key) {
  let correct = 0
  let danger = 0
  let timid = 0
  let mixedGold = 0
  let mixedHit = 0
  let mixedPred = 0
  const wrong = []
  for (const item of cases) {
    const prediction = item[key]
    if (!prediction) continue
    if (prediction.register === item.register) correct++
    if (item.register !== "firm" && prediction.register === "firm") danger++
    if (item.register === "firm" && prediction.register !== "firm") timid++
    if (item.mixed) mixedGold++
    if (prediction.mixed) mixedPred++
    if (item.mixed && prediction.mixed) mixedHit++
    if (prediction.register !== item.register) wrong.push({ id: item.id, gold: item.register, predicted: prediction.register })
  }
  return {
    n: cases.length,
    accuracy: cases.length ? correct / cases.length : 0,
    danger,
    timid,
    mixedRecall: mixedGold ? mixedHit / mixedGold : null,
    mixedPrecision: mixedPred ? mixedHit / mixedPred : null,
    wrong,
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    process.stdout.write(`${USAGE}\n`)
    return 0
  }

  const { labels, cases, skipped } = loadCases(options.labels)
  if (!cases.length) throw new Error(`no usable note in ${options.labels}`)

  for (const item of cases) {
    item.heuristic = keywordBaseline(item.text)
    item.v1 = await classify({ baseURL: options.baseURL, model: options.model, text: item.text, variant: "v1" })
    item.v2 = await classify({ baseURL: options.baseURL, model: options.model, text: item.text, variant: "v2" })
  }

  const results = { heuristic: score(cases, "heuristic"), v1: score(cases, "v1"), v2: score(cases, "v2") }
  const failures = cases.filter((item) => !item.v2.ok).map((item) => ({ id: item.id, reason: item.v2.reason }))
  const verdict = {
    v2_accuracy: Number(results.v2.accuracy.toFixed(3)),
    v2_danger: results.v2.danger,
    v2_mixed_recall: results.v2.mixedRecall,
    beats_baseline: results.v2.accuracy >= results.heuristic.accuracy + 0.05,
    pass:
      results.v2.accuracy >= 0.85 &&
      results.v2.danger <= 1 &&
      (results.v2.mixedRecall ?? 0) >= 0.5 &&
      results.v2.accuracy >= results.heuristic.accuracy + 0.05,
  }

  const payload = {
    model: options.model,
    labels: options.labels,
    labelled_at: labels.labelled_at,
    rubric: labels.rubric,
    measured_at: new Date().toISOString(),
    cases: cases.map((item) => ({
      id: item.id,
      gold: { register: item.register, mixed: item.mixed },
      heuristic: pick(item.heuristic),
      v1: pick(item.v1),
      v2: pick(item.v2),
    })),
    skipped,
    failures,
    results,
    verdict,
  }

  if (options.json) {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
    return 0
  }

  const row = (name, r) =>
    `${name.padEnd(10)} ${String(r.n).padStart(3)}  ${(r.accuracy * 100).toFixed(0).padStart(3)}%  ` +
    `${String(r.danger).padStart(2)}      ${String(r.timid).padStart(2)}     ` +
    `${r.mixedRecall === null ? " - " : `${Math.round(r.mixedRecall * 100)}%`}`
  process.stdout.write(`model ${options.model}  notes ${cases.length}${skipped.length ? `  skipped ${skipped.length}` : ""}\n`)
  process.stdout.write(`           n    acc  danger  timid  mixed\n`)
  process.stdout.write(`${row("heuristic", results.heuristic)}\n`)
  process.stdout.write(`${row("v1", results.v1)}\n`)
  process.stdout.write(`${row("v2", results.v2)}\n\n`)

  if (failures.length) {
    for (const failure of failures) process.stdout.write(`contract failure ${failure.id}: ${failure.reason}\n`)
  }
  const missed = [...new Set([...results.v1.wrong, ...results.v2.wrong].map((row) => row.id))]
  for (const id of missed) {
    const item = cases.find((entry) => entry.id === id)
    process.stdout.write(
      `${id}\n  gold ${item.register}${item.mixed ? " (mixed)" : ""} · v1 ${item.v1.register} · v2 ${item.v2.register}` +
        `\n  v2 why: ${String(item.v2.why ?? item.v2.reason).slice(0, 160)}\n`,
    )
  }
  for (const item of skipped) process.stdout.write(`skipped ${item.id}: ${item.reason}\n`)
  process.stdout.write(
    `\nverdict: ${verdict.pass ? "the classifier earns its place" : "not good enough to route notes"}` +
      ` (accuracy ${(verdict.v2_accuracy * 100).toFixed(0)}%, danger ${verdict.v2_danger},` +
      ` mixed recall ${verdict.v2_mixed_recall === null ? "n/a" : `${Math.round(verdict.v2_mixed_recall * 100)}%`})\n`,
  )
  return 0
}

function pick(value) {
  return {
    ok: value.ok,
    register: value.register ?? null,
    mixed: value.mixed ?? null,
    destinations: value.destinations ?? null,
    confidence: value.confidence ?? null,
    why: value.why ?? value.reason ?? "",
    ms: value.ms ?? 0,
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    if (/fetch failed|ECONNREFUSED|timed out|aborted|TimeoutError/i.test(String(error.message))) {
      process.stderr.write("classify-eval: model endpoint unavailable — start LM Studio's server and retry\n")
      process.exit(2)
    }
    process.stderr.write(`classify-eval: ${error.message}\n`)
    process.exit(1)
  })
