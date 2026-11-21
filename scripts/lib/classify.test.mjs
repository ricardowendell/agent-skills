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
  buildPrompt,
  keywordBaseline,
  parseAnswer,
  prepareNote,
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
