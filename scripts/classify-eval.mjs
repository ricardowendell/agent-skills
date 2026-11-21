#!/usr/bin/env node
// classify-eval.mjs — does a local 4B classify notes well enough to route them?
//
// Ground truth is `scripts/lib/classify-labels.json`: 23 real notes from this
// machine, labelled in a separate pass with the rubric the file records. The
// notes live outside this repo, so a missing note or a changed hash is reported
// and skipped rather than scored.
//
// Methods:
//   baseline   cue words, settles only when nothing sounds open
//   v1         the three definitions (what anyone writes first)
//   v2         the same plus a decision test and the over-claiming failure mode
//   sections   the skill's own shape: classify each `##` section, aggregate
//
// Exits 0 when the comparison ran, 1 on a bad invocation or unreadable labels,
// 2 when the model endpoint is unreachable. Not a gate.

import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"

import { classify, classifySections, keywordBaseline, prepareNote } from "./lib/classify.mjs"

const USAGE = `Usage: classify-eval [options]

Options:
  --methods <list>   comma list from baseline,v1,v2,sections (default: all)
  --labels <path>    label file (default: scripts/lib/classify-labels.json)
  --model <id>       chat model (default: google/gemma-4-e4b)
  --base-url <url>   endpoint (default: http://127.0.0.1:1234/v1)
  --json             machine output
  -h, --help`

const METHODS = ["baseline", "v1", "v2", "sections"]

function parseArgs(argv) {
  const options = {
    methods: METHODS,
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
    if (arg === "--methods") options.methods = value().split(",").map((name) => name.trim()).filter(Boolean)
    else if (arg === "--labels") options.labels = value()
    else if (arg === "--model") options.model = value()
    else if (arg === "--base-url") options.baseURL = value()
    else if (arg === "--json") options.json = true
    else if (arg === "-h" || arg === "--help") options.help = true
    else throw new Error(`unknown option ${arg}`)
  }
  const unknown = options.methods.filter((name) => !METHODS.includes(name))
  if (unknown.length) throw new Error(`unknown method(s): ${unknown.join(", ")}`)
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
  let ms = 0
  const wrong = []
  for (const item of cases) {
    const prediction = item[key]
    if (!prediction) continue
    ms += prediction.ms ?? 0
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
    msPerNote: cases.length ? Math.round(ms / cases.length) : 0,
    wrong,
  }
}

async function applyMethod({ name, cases, options }) {
  for (const item of cases) {
    if (name === "baseline") {
      item.baseline = keywordBaseline(item.text)
    } else if (name === "v1" || name === "v2") {
      item[name] = await classify({ baseURL: options.baseURL, model: options.model, text: item.text, variant: name })
    } else {
      item.sections = await classifySections({ baseURL: options.baseURL, model: options.model, text: item.text })
    }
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

  for (const name of options.methods) {
    process.stderr.write(`method ${name}\n`)
    await applyMethod({ name, cases, options })
  }

  const results = Object.fromEntries(options.methods.map((name) => [name, score(cases, name)]))
  const primary = options.methods.includes("sections") ? "sections" : options.methods.filter((m) => m !== "baseline").at(-1)
  const primaryResult = results[primary]
  const baselineResult = results.baseline ?? null
  const verdict = {
    primary,
    accuracy: Number(primaryResult.accuracy.toFixed(3)),
    danger: primaryResult.danger,
    mixed_recall: primaryResult.mixedRecall,
    beats_baseline: baselineResult ? primaryResult.accuracy >= baselineResult.accuracy + 0.05 : null,
    pass:
      primaryResult.accuracy >= 0.85 &&
      primaryResult.danger <= 1 &&
      (primaryResult.mixedRecall ?? 0) >= 0.5 &&
      (!baselineResult || primaryResult.accuracy >= baselineResult.accuracy + 0.05),
  }

  const failures = cases
    .filter((item) => {
      const value = item[primary]
      return value && value.ok === false
    })
    .map((item) => ({ id: item.id, reason: item[primary].reason }))

  const payload = {
    model: options.model,
    labels: options.labels,
    labelled_at: labels.labelled_at,
    rubric: labels.rubric,
    measured_at: new Date().toISOString(),
    methods: options.methods,
    cases: cases.map((item) => ({
      id: item.id,
      gold: { register: item.register, mixed: item.mixed },
      ...Object.fromEntries(options.methods.map((name) => [name, pick(item[name])])),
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
    `${name.padEnd(9)} ${String(r.n).padStart(3)}  ${(r.accuracy * 100).toFixed(0).padStart(3)}%  ` +
    `${String(r.danger).padStart(2)}      ${String(r.timid).padStart(2)}     ` +
    `${r.mixedRecall === null ? " - " : `${Math.round(r.mixedRecall * 100)}%`}      ${String(r.msPerNote).padStart(4)}`
  process.stdout.write(`model ${options.model}  notes ${cases.length}${skipped.length ? `  skipped ${skipped.length}` : ""}\n`)
  process.stdout.write(`          n    acc  danger  timid  mixed   ms\n`)
  for (const name of options.methods) process.stdout.write(`${row(name, results[name])}\n`)
  process.stdout.write("\n")

  if (failures.length) {
    for (const failure of failures) process.stdout.write(`contract failure ${failure.id}: ${failure.reason}\n`)
  }
  for (const item of cases) {
    const value = item[primary]
    if (!value || value.register === item.register) continue
    process.stdout.write(
      `${item.id}\n  gold ${item.register}${item.mixed ? " (mixed)" : ""} · ${primary} ${value.register ?? value.reason}` +
        `\n  why: ${String(value.why ?? value.reason ?? "").slice(0, 160)}\n`,
    )
  }
  for (const item of skipped) process.stdout.write(`skipped ${item.id}: ${item.reason}\n`)
  process.stdout.write(
    `\nverdict (${primary}): ${verdict.pass ? "the classifier earns its place" : "not good enough to route notes"}` +
      ` (accuracy ${(verdict.accuracy * 100).toFixed(0)}%, danger ${verdict.danger},` +
      ` mixed recall ${verdict.mixed_recall === null ? "n/a" : `${Math.round(verdict.mixed_recall * 100)}%`})\n`,
  )
  return 0
}

function pick(value) {
  if (value === undefined) return null
  return {
    ok: value.ok ?? true,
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
