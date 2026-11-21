// classify.test.mjs — the model-free half of the classifier experiment.
//
// The prompts and the baseline are data, so they are testable without LM
// Studio. The measured question (does the 4B separate decisions from
// proposals?) lives in `scripts/classify-eval.mjs`.

import { test } from "node:test"
import assert from "node:assert/strict"

import {
  DESTINATIONS,
  PROMPTS,
  REGISTERS,
  aggregateSections,
  buildPrompt,
  keywordBaseline,
  parseAnswer,
  prepareNote,
  splitSections,
  validateAnswer,
} from "./classify.mjs"

test("frontmatter is stripped and the note is capped", () => {
  const note = "---\nstatus: processed\n---\n\n## 10:00\n\nbody"
  assert.equal(prepareNote(note), "## 10:00\n\nbody")
  assert.equal(prepareNote("x".repeat(50), { maxChars: 10 }).length, 10)
})

test("v2 names the over-claiming failure that v1 missed", () => {
  assert.ok(!/still exploratory until someone decides/.test(PROMPTS.v1))
  assert.match(PROMPTS.v2, /still exploratory until someone decides/)
  assert.match(PROMPTS.v2, /Do not infer a decision from a confident tone/)
  assert.match(buildPrompt({ text: "note", variant: "v2" }), /<note>\nnote\n<\/note>/)
})

test("answers survive fences and surrounding prose", () => {
  const body = '{"register":"firm","mixed":false,"destinations":["product"],"confidence":0.8,"why":"x"}'
  assert.deepEqual(parseAnswer(body), JSON.parse(body))
  assert.deepEqual(parseAnswer(`\`\`\`json\n${body}\n\`\`\``), JSON.parse(body))
  assert.deepEqual(parseAnswer(`Sure: ${body} done`), JSON.parse(body))
  assert.equal(parseAnswer("no json"), null)
})

test("the answer contract rejects every way of being out of range", () => {
  const good = { register: "firm", mixed: false, destinations: ["product"], confidence: 0.5, why: "stated" }
  assert.equal(validateAnswer(good).ok, true)
  assert.equal(validateAnswer({ ...good, register: "decided" }).ok, false)
  assert.equal(validateAnswer({ ...good, mixed: "no" }).ok, false)
  assert.equal(validateAnswer({ ...good, destinations: [] }).ok, false)
  assert.equal(validateAnswer({ ...good, destinations: ["code"] }).ok, false)
  assert.equal(validateAnswer({ ...good, confidence: 2 }).ok, false)
  assert.equal(validateAnswer({ ...good, why: "  " }).ok, false)
  assert.equal(validateAnswer(null).ok, false)
})

test("a valid answer is normalised", () => {
  const checked = validateAnswer({
    register: "exploratory",
    mixed: false,
    destinations: ["backlog", "backlog", "product"],
    confidence: 0.4,
    why: "proposal",
  })
  assert.deepEqual(checked.destinations, ["backlog", "product"])
})

test("registers and destinations are the skill's vocabulary", () => {
  assert.deepEqual(REGISTERS, ["firm", "exploratory", "rumination"])
  assert.deepEqual(DESTINATIONS, ["product", "principles", "experience", "system", "decisions", "backlog", "none"])
})

test("the baseline settles only when nothing sounds open", () => {
  assert.equal(keywordBaseline("O app deve interromper otimização infinita").register, "firm")
  assert.equal(keywordBaseline("Decidido: o app vai usar X").register, "firm")
  assert.equal(keywordBaseline("Talvez o app deva usar X").register, "exploratory")
  assert.equal(keywordBaseline("Proposta: o app deve usar X").register, "exploratory")
  assert.equal(keywordBaseline("opinião solta").register, "exploratory")
})

test("the baseline never claims mixed", () => {
  assert.equal(keywordBaseline("decidido, mas talvez").mixed, false)
})

test("sections split on H2 with the title as context", () => {
  const note = "# Ledger\n\nIntro paragraph long enough to be its own section.\n\n## Scope\n\nScope body long enough to matter here.\n\n## Open\n\nMaybe another option could work here.\n"
  const { title, sections } = splitSections(note)
  assert.equal(title, "Ledger")
  assert.deepEqual(sections.map((s) => s.heading), ["Ledger", "Scope", "Open"])
})

test("a note without headings is one section", () => {
  const { sections } = splitSections("Just a short note with no headings at all, still readable.")
  assert.equal(sections.length, 1)
})

test("aggregation is weighted and marks a mixed note", () => {
  const result = aggregateSections([
    { register: "firm", weight: 300, destinations: ["product"], confidence: 0.9, heading: "Decision" },
    { register: "exploratory", weight: 100, destinations: ["backlog"], confidence: 0.8, heading: "Open" },
  ])
  assert.equal(result.register, "firm")
  assert.equal(result.mixed, true)
  assert.deepEqual(result.destinations, ["product", "backlog"])
})

test("a tie goes to exploratory", () => {
  const result = aggregateSections([
    { register: "firm", weight: 100, destinations: ["product"], confidence: 1, heading: "A" },
    { register: "exploratory", weight: 100, destinations: ["none"], confidence: 1, heading: "B" },
  ])
  assert.equal(result.register, "exploratory")
})
