// related-log.test.mjs — the rule that decides whether the index stays.
//
// Fixed before the week starts: keep when a session changed because of a hit,
// or when 30% of sessions opened one; wait below three sessions.

import { test } from "node:test"
import assert from "node:assert/strict"

import { KEEP_HIT_RATE, MIN_SESSIONS, parseEntries, summarizeOutcomes, verdictLine } from "./related-log.mjs"

const session = (outcome, hits, opened, item = "x") => ({ at: "2026-11-21", item, hits, opened, outcome, note: "" })

test("blank lines are skipped and malformed lines are reported", () => {
  const { entries, invalid } = parseEntries(
    [
      JSON.stringify(session("changed", ["a"], ["a"])),
      "",
      "{not json",
      JSON.stringify({ outcome: "changed" }),
    ].join("\n"),
  )
  assert.equal(entries.length, 1)
  assert.equal(invalid.length, 2)
  assert.equal(invalid[0].line, 3)
})

test("unknown outcomes degrade to unchanged, never to changed", () => {
  const { entries } = parseEntries(JSON.stringify({ item: "x", outcome: "maybe", hits: [], opened: [] }))
  assert.equal(entries[0].outcome, "unchanged")
})

test("fewer than three sessions is not a decision", () => {
  const summary = summarizeOutcomes([session("changed", ["a"], ["a"]), session("changed", ["a"], ["a"])])
  assert.equal(summary.insufficient, true)
  assert.match(verdictLine(summary), /wait/)
})

test("one change caused by a hit is enough to keep", () => {
  const summary = summarizeOutcomes([
    session("changed", ["a", "b"], ["a"]),
    session("unchanged", ["c"], []),
    session("unchanged", ["d"], []),
  ])
  assert.equal(summary.changed_via_hit, 1)
  assert.equal(summary.keep, true)
  assert.match(verdictLine(summary), /changed because of a hit/)
})

test("opening a hit without changing still counts at the 30% bar", () => {
  const summary = summarizeOutcomes([
    session("unchanged", ["a"], ["a"]),
    session("unchanged", ["b"], []),
    session("unchanged", ["c"], []),
  ])
  assert.equal(summary.keep, true)
  assert.ok(summary.hit_rate >= KEEP_HIT_RATE)
})

test("changes without a hit do not count", () => {
  const summary = summarizeOutcomes([
    session("changed", ["a"], ["other"]),
    session("changed", ["b"], []),
    session("changed", ["c"], []),
  ])
  assert.equal(summary.changed_via_hit, 0)
  assert.equal(summary.keep, false)
  assert.match(verdictLine(summary), /drop or narrow/)
})

test("the rule's constants are the ones documented", () => {
  assert.equal(MIN_SESSIONS, 3)
  assert.equal(KEEP_HIT_RATE, 0.3)
})
