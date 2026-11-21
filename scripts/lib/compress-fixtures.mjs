// compress-fixtures.mjs — the failing logs the evals score against.
//
// Two are real runner output (node:test, unittest) and three are synthetic with
// known cause lines. Keeping them here means the comparison eval and the
// stability eval measure the same things.

import { spawnSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { toLines } from "./compress.mjs"

export const causeLines = (lines, patterns) => {
  const found = []
  lines.forEach((line, index) => {
    if (patterns.some((pattern) => pattern.test(line))) found.push(index + 1)
  })
  return found
}

export function nodeFixture(root) {
  const dir = join(root, "node")
  mkdirSync(join(dir, "test"), { recursive: true })
  writeFileSync(
    join(dir, "test", "ledger.test.mjs"),
    [
      'import test from "node:test"',
      'import assert from "node:assert/strict"',
      "for (let i = 0; i < 25; i++) test(`case ${i} handles input`, () => assert.equal(i + 1, i + 1))",
      'test("reconciles the ledger", () => assert.equal(1400, 1500))',
      "for (let i = 25; i < 50; i++) test(`case ${i} handles input`, () => assert.equal(i, i))",
      "",
    ].join("\n"),
  )
  const run = spawnSync("node", ["--test"], { cwd: dir, encoding: "utf8", timeout: 60000 })
  const text = `node --test\n${run.stdout ?? ""}${run.stderr ?? ""}`
  const lines = toLines(text)
  return {
    name: "node-test",
    text,
    causes: causeLines(lines, [/reconciles the ledger/, /AssertionError/, /expected .* equal/]),
  }
}

export function pythonFixture(root) {
  const dir = join(root, "python")
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, "sample_test.py"),
    [
      "import unittest",
      "",
      "class Sample(unittest.TestCase):",
      "    def test_ok(self):",
      "        self.assertEqual(1, 1)",
      "",
      "    def test_ledger(self):",
      "        self.assertEqual(1400, 1500)",
      "",
    ].join("\n"),
  )
  const run = spawnSync("python3", ["-m", "unittest", "-v", "sample_test"], { cwd: dir, encoding: "utf8", timeout: 60000 })
  const text = `python -m unittest\n${run.stdout ?? ""}${run.stderr ?? ""}`
  const lines = toLines(text)
  return {
    name: "python-unittest",
    text,
    causes: causeLines(lines, [/FAIL: test_ledger/, /AssertionError/]),
  }
}

/** Deterministic RNG so the decoy fixture is the same on every run. */
function mulberry32(seed) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function decoyFixture() {
  const random = mulberry32(11)
  const lines = []
  for (let i = 0; i < 150; i++) lines.push(`  PASS  test/case_${i}.test.ts > handles scenario ${i} (${Math.floor(random() * 40 + 2)} ms)`)
  for (let i = 0; i < 30; i++) lines.push(`  ERROR metrics: optional sink ${i} unavailable, retrying`)
  const failLine = lines.push("  FAIL  test/invoice.test.ts > totals the invoice")
  lines.push("")
  const causeLine = lines.push("  AssertionError: expected 120 to equal 150")
  lines.push("    at test/invoice.test.ts:88:11")
  lines.push("")
  for (let i = 0; i < 100; i++) lines.push(`  PASS  test/case_${200 + i}.test.ts > handles scenario ${200 + i} (${Math.floor(random() * 40 + 2)} ms)`)
  lines.push("  ℹ tests 281", "  ℹ pass 280", "  ℹ fail 1")
  return { name: "decoys", text: lines.join("\n"), causes: [failLine, causeLine] }
}

export function buriedFixture() {
  const lines = []
  for (let i = 0; i < 15; i++) lines.push(`  PASS  test/case_${i}.ts > ok (${i} ms)`)
  const failLine = lines.push("  FAIL  test/export.test.ts > writes the csv header")
  const causeLine = lines.push("  TypeError: Cannot read properties of undefined (reading 'join')")
  lines.push("    at test/export.test.ts:14:9")
  for (let i = 0; i < 300; i++) lines.push(`  PASS  test/case_${100 + i}.ts > ok (${i % 30} ms)`)
  return { name: "buried", text: lines.join("\n"), causes: [failLine, causeLine] }
}

export function cleanFixture() {
  const lines = []
  for (let i = 0; i < 200; i++) lines.push(`  PASS  test/case_${i}.ts > ok (${i % 30} ms)`)
  lines.push("  ℹ tests 200", "  ℹ pass 200", "  ℹ fail 0")
  return { name: "clean", text: lines.join("\n"), causes: [] }
}

/** Timeout failures, which carry no marker the digest currently recognises. */
export function timeoutFixture() {
  const lines = []
  for (let i = 0; i < 80; i++) lines.push(`  PASS  test/case_${i}.ts > ok (${i} ms)`)
  const causeLine = lines.push("  ● checkout › applies the coupon code")
  lines.push("")
  lines.push("    Exceeded timeout of 5000 ms for a test.")
  lines.push("    Add a timeout value to this test to increase the timeout, if this is a long-running test.")
  lines.push("")
  for (let i = 0; i < 80; i++) lines.push(`  PASS  test/case_${100 + i}.ts > ok (${i} ms)`)
  return { name: "timeout", text: lines.join("\n"), causes: [causeLine] }
}
