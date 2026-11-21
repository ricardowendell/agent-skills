// compress.test.mjs — the rules that hold without a model.
//
// The model is measured by `scripts/compress-eval.mjs`. Here: the digest keeps
// the cause and stays bounded, the contract rejects anything outside the shown
// lines, and the renderer prints the original text.

import { test } from "node:test"
import assert from "node:assert/strict"

import {
  MARKER,
  MAX_LINE_CHARS,
  buildPrompt,
  heuristicSelect,
  parseModelJson,
  renderSelection,
  selectDigest,
  toLines,
  validateSelection,
  widen,
} from "./compress.mjs"
import { timeoutFixture } from "./compress-fixtures.mjs"

function noisyLog({ passes = 120, failAt = 121 } = {}) {
  const lines = []
  for (let i = 0; i < passes; i++) lines.push(`  PASS  test/case_${i}.test.ts > handles scenario ${i} (12 ms)`)
  lines.push(`  FAIL  test/case_${failAt}.test.ts > reconciles the ledger`)
  lines.push("")
  lines.push("  AssertionError: expected 1400 to equal 1500")
  lines.push(`    at test/case_${failAt}.test.ts:42:19`)
  lines.push("    at processTicksAndRejections (node:internal/task_queues:95:5)")
  lines.push("")
  for (let i = 0; i < 80; i++) lines.push(`  PASS  test/case_${300 + i}.test.ts > handles scenario ${300 + i} (9 ms)`)
  lines.push("  ℹ tests 200", "  ℹ pass 199", "  ℹ fail 1")
  return lines
}

test("lines are normalised and ANSI is removed", () => {
  assert.deepEqual(toLines("a\r\n\u001b[31mb\u001b[0m"), ["a", "b"])
})

test("the digest keeps head, tail and marker context, numbered as the source", () => {
  const lines = noisyLog()
  const digest = selectDigest(lines, { head: 3, tail: 2, context: 1, maxLines: 900 })
  const numbers = digest.rows.map((row) => row.n)
  assert.deepEqual(numbers.slice(0, 3), [1, 2, 3])
  assert.deepEqual(numbers.slice(-2), [lines.length - 1, lines.length])
  // The failing test line is line 121; context brings 120..122.
  for (const n of [120, 121, 122, 123]) assert.ok(numbers.includes(n), `missing ${n}`)
  assert.equal(digest.total, lines.length)
  assert.equal(digest.truncated, false)
})

test("the digest is bounded and drops context before markers", () => {
  const lines = noisyLog()
  const digest = selectDigest(lines, { head: 2, tail: 2, context: 50, maxLines: 12 })
  assert.equal(digest.truncated, true)
  assert.ok(digest.rows.length <= 12 + digest.markers, "context is the thing that goes")
  assert.ok(digest.rows.some((row) => MARKER.test(row.text)))
})

test("a clean log has no markers and an empty heuristic", () => {
  const lines = ["  PASS a", "  PASS b", "done"]
  const digest = selectDigest(lines)
  assert.equal(digest.markers, 0)
  assert.deepEqual(heuristicSelect(digest.rows), [])
})

test("heuristic selection is marker lines in reading order", () => {
  const lines = noisyLog()
  const digest = selectDigest(lines)
  const picked = heuristicSelect(digest.rows, { limit: 5 })
  assert.ok(picked.includes(121))
  assert.ok(picked.includes(123))
  assert.ok(picked.length <= 5)
  assert.deepEqual(picked, [...picked].sort((a, b) => a - b))
})

test("the contract accepts only integers from the digest, within budget", () => {
  const allowed = new Set([1, 5, 9])
  assert.deepEqual(validateSelection({ lines: [9, 1, 1] }, { allowed, limit: 3 }), {
    ok: true,
    lines: [1, 9],
    why: "",
  })
  assert.equal(validateSelection({ lines: [2] }, { allowed, limit: 3 }).ok, false)
  assert.equal(validateSelection({ lines: ["1"] }, { allowed, limit: 3 }).ok, false)
  assert.equal(validateSelection({ lines: [1, 5, 9, 1] }, { allowed, limit: 2 }).ok, false)
  assert.equal(validateSelection({ nope: [] }, { allowed, limit: 3 }).ok, false)
})

test("an empty selection is legal (a clean log)", () => {
  assert.deepEqual(validateSelection({ lines: [], why: "no failure" }, { allowed: new Set([1]), limit: 3 }), {
    ok: true,
    lines: [],
    why: "no failure",
  })
})

test("model JSON survives fences and surrounding prose", () => {
  assert.deepEqual(parseModelJson('{"lines":[1],"why":"x"}'), { lines: [1], why: "x" })
  assert.deepEqual(parseModelJson('```json\n{"lines":[2],"why":"y"}\n```'), { lines: [2], why: "y" })
  assert.deepEqual(parseModelJson('Sure: {"lines":[3],"why":"z"} done'), { lines: [3], why: "z" })
  assert.equal(parseModelJson("not json at all"), null)
})

test("the rendered selection is the original text with its number", () => {
  const lines = ["first", "  FAIL  x", "third"]
  assert.equal(renderSelection(lines, [2, 1]), "> 2|   FAIL  x\n> 1| first")
})

test("widening clamps to the document and stays sorted", () => {
  assert.deepEqual(widen(["a", "b", "c", "d"], [1, 4], 1), [1, 2, 3, 4])
  assert.deepEqual(widen(["a", "b", "c"], [2], 0), [2])
})

test("the prompt states the budget and uses original numbers", () => {
  const lines = noisyLog()
  const digest = selectDigest(lines)
  const prompt = buildPrompt({ rows: digest.rows, total: digest.total, limit: 7 })
  assert.match(prompt, /at most 7 line numbers/)
  assert.match(prompt, /^121\| /m)
  assert.match(prompt, /^123\| /m)
})

test("a timeout with no FAIL marker still reaches the digest", () => {
  const fixture = timeoutFixture()
  const digest = selectDigest(toLines(fixture.text))
  const numbers = new Set(digest.rows.map((row) => row.n))
  for (const cause of fixture.causes) assert.ok(numbers.has(cause), `missing timeout cause line ${cause}`)
})

test("one huge line is capped in the digest, the prompt and the report", () => {
  const huge = `ERROR upload failed: ${"x".repeat(200000)}`
  const lines = ["head", huge, "tail"]
  const digest = selectDigest(lines)
  const row = digest.rows.find((entry) => entry.n === 2)
  assert.ok(row.text.length <= MAX_LINE_CHARS + 40)
  assert.match(row.text, /\+199\d+ chars/)
  const prompt = buildPrompt({ rows: digest.rows, total: 3, limit: 5 })
  assert.ok(prompt.length < 5000, `prompt was ${prompt.length} chars`)
  const rendered = renderSelection(lines, [2])
  assert.ok(rendered.length <= MAX_LINE_CHARS + 60)
})
