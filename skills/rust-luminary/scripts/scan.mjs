#!/usr/bin/env node
// scan.mjs — read-only Rust judgment scan for the rust-luminary skill.
//
// Usage:
//   node skills/rust-luminary/scripts/scan.mjs [--json] [target ...]
//
// Each target is a Cargo package or workspace directory. It is copied to a
// temporary directory and every command runs there, so `target/` and the
// generated `Cargo.lock` never appear under the checkout. Nothing is installed,
// nothing is written to the target, and the scan is idempotent.
//
// It runs, when the toolchain exists:
//   cargo check --all-targets
//   cargo clippy --all-targets -- -D warnings <pinned lints>
//   cargo fmt --check
//   cargo test --no-run
// and an architecture check over `cargo metadata`, falling back to reading the
// manifests when cargo is absent. Findings carry `file:line`.
//
// It also reports the harness a Rust repository owes (pinned toolchain, named
// fmt+clippy command, committed lockfile, dependency policy) as
// `harness-missing`, and never writes the missing file.
//
// Without `cargo` it emits `toolchain-missing: cargo`, names the checks that
// could not run, and still performs the architecture check from the manifests.

import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { tmpdir } from "node:os"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = realpathSync(resolve(HERE, "../../.."))
const FIXTURES = join(REPO, "evals/rust-luminary/fixtures")

// The pinned lint set is small on purpose: each entry answers a defect this
// skill's corpus seeds. The default warning level stays the project's own.
const CLIPPY_LINTS = [
  "-D",
  "warnings",
  "-W",
  "clippy::missing_panics_doc",
  "-W",
  "clippy::missing_errors_doc",
  "-W",
  "clippy::undocumented_unsafe_blocks",
  "-W",
  "clippy::redundant_clone",
]

const OPTIONAL_TOOLS = [
  ["nextest", "cargo-nextest"],
  ["mutants", "cargo-mutants"],
  ["deny", "cargo-deny"],
  ["machete", "cargo-machete"],
  ["semver-checks", "cargo-semver-checks"],
  ["hack", "cargo-hack"],
]

const L1_FILES = ["Makefile", "makefile", "justfile", "Justfile", "Taskfile.yml", ".gitlab-ci.yml"]

function usage(message) {
  if (message) console.error(message)
  console.error("Usage: node skills/rust-luminary/scripts/scan.mjs [--json] [target ...]")
  process.exit(2)
}

function run(command, args, cwd, timeout = 180_000) {
  const env = { ...process.env, CARGO_NET_OFFLINE: "true", CARGO_TERM_COLOR: "never" }
  const result = spawnSync(command, args, { cwd, encoding: "utf8", timeout, env })
  return {
    status: result.status === null ? 124 : result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    error: result.error ? String(result.error.message ?? result.error) : null,
  }
}

function walk(root, rel = "") {
  const entries = []
  let names
  try {
    names = readdirSync(join(root, rel), { withFileTypes: true })
  } catch {
    return entries
  }
  for (const entry of names) {
    if (entry.name === "target" || entry.name === ".git") continue
    const next = rel ? join(rel, entry.name) : entry.name
    entries.push(next)
    if (entry.isDirectory()) entries.push(...walk(root, next))
  }
  return entries
}

function readIf(file) {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return null
  }
}

// Short-format diagnostics: `src/lib.rs:17:21: error: message`.
function parseDiagnostics(output, kind) {
  const findings = []
  for (const line of output.split("\n")) {
    const hit = line.match(/^(.+?):(\d+):(\d+): (?:error|warning)(?:\[[^\]]+\])?: (.*)$/)
    if (!hit || hit[1].startsWith("error[")) continue
    const message = hit[4].replace(/\s+/g, " ").trim()
    findings.push({ kind, file: hit[1], line: Number(hit[2]), column: Number(hit[3]), message })
  }
  return findings
}

function dedupe(findings) {
  const seen = new Set()
  return findings.filter((finding) => {
    const key = `${finding.kind}\0${finding.file ?? ""}\0${finding.line ?? ""}\0${finding.column ?? ""}\0${finding.message}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// A named L1 command is a non-interactive invocation that runs both fmt and
// clippy. An interactive-only invocation does not satisfy it.
const INTERACTIVE_FLAG = /(^|\s)(-i|--interactive)(\s|$)/
function namedL1Command(root) {
  const candidates = [...L1_FILES.map((name) => join(root, name))]
  const workflows = join(root, ".github/workflows")
  if (existsSync(workflows)) {
    for (const name of readdirSync(workflows)) {
      if (name.endsWith(".yml") || name.endsWith(".yaml")) candidates.push(join(workflows, name))
    }
  }
  for (const file of candidates) {
    const text = readIf(file)
    if (!text) continue
    const lines = text.split("\n").filter((line) => !INTERACTIVE_FLAG.test(line))
    const hasFmt = lines.some((line) => /\bcargo\s+fmt\b|\bfmt\b/.test(line))
    const hasClippy = lines.some((line) => /\bcargo\s+clippy\b|\bclippy\b/.test(line))
    if (hasFmt && hasClippy) return relative(root, file)
  }
  return null
}

// Workspace/package manifests for the no-cargo fallback. `[dependencies]` only:
// dev and build edges are not the runtime boundary this check names.
function parseManifests(root) {
  const packages = []
  for (const rel of walk(root)) {
    if (basename(rel) !== "Cargo.toml") continue
    const text = readIf(join(root, rel))
    if (!text) continue
    const lines = text.split("\n")
    let name = null
    let inPackage = false
    let inDependencies = false
    const dependencies = []
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const table = line.match(/^\s*\[([^\]]+)\]\s*$/)
      if (table) {
        inPackage = table[1] === "package"
        inDependencies = table[1] === "dependencies"
        continue
      }
      if (inPackage) {
        const hit = line.match(/^\s*name\s*=\s*"([^"]+)"/)
        if (hit && !name) name = hit[1]
      }
      if (inDependencies) {
        const hit = line.match(/^\s*([A-Za-z0-9_-]+)\s*=/)
        if (hit) dependencies.push({ name: hit[1], line: i + 1 })
      }
    }
    if (name) packages.push({ name, manifest: rel, dependencies })
  }
  return packages
}

function metadataPackages(root) {
  const result = run("cargo", ["metadata", "--no-deps", "--format-version", "1", "--offline"], root)
  if (result.status !== 0) return { packages: null, reason: result.stderr.trim().split("\n").pop() || "cargo metadata failed" }
  try {
    const data = JSON.parse(result.stdout)
    const packages = data.packages.map((pkg) => {
      const manifest = relative(root, realpathSync(pkg.manifest_path))
      const text = readIf(join(root, manifest)) ?? ""
      const lines = text.split("\n")
      return {
        name: pkg.name,
        manifest,
        dependencies: pkg.dependencies
          .filter((dep) => dep.kind === null || dep.kind === "normal")
          .map((dep) => ({
            name: dep.name,
            line: lines.findIndex((line) => new RegExp(`^\\s*${dep.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*=`).test(line)) + 1,
          }))
          .filter((dep) => dep.line > 0),
      }
    })
    return { packages, reason: null }
  } catch (error) {
    return { packages: null, reason: `cargo metadata did not parse: ${error.message}` }
  }
}

function parseBoundaries(root) {
  const text = readIf(join(root, "BOUNDARIES"))
  if (text === null) return null
  const edges = []
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*$/, "").trim()
    if (!line) continue
    const hit = line.match(/^([A-Za-z0-9_-]+)\s*->\s*([A-Za-z0-9_-]+)$/)
    if (hit) edges.push({ from: hit[1], to: hit[2] })
  }
  return edges
}

function architectureCheck(root, findings, notes, cargoPresent) {
  const edges = parseBoundaries(root)
  if (edges === null) {
    notes.push("architecture: no BOUNDARIES file; no declared edge to check")
    return
  }
  let packages = null
  let source = "manifests"
  if (cargoPresent) {
    const meta = metadataPackages(root)
    if (meta.packages) {
      packages = meta.packages
      source = "cargo metadata"
    } else {
      notes.push(`architecture: cargo metadata unavailable (${meta.reason}); read manifests directly`)
    }
  }
  if (!packages) {
    packages = parseManifests(root)
    notes.push("architecture: cargo absent or metadata failed; read manifests directly")
  }
  const byName = new Map(packages.map((pkg) => [pkg.name, pkg]))
  let violations = 0
  for (const edge of edges) {
    const from = byName.get(edge.from)
    if (!from) continue
    const dependency = from.dependencies.find((dep) => dep.name === edge.to)
    if (!dependency) continue
    violations++
    findings.push({
      kind: "boundary-violation",
      file: from.manifest,
      line: dependency.line,
      message: `${edge.from} must not depend on ${edge.to}`,
    })
  }
  if (!violations) notes.push(`architecture: ${source}, ${edges.length} declared edge(s), no violation`)
}

function optionalTools(cache, cargoPresent) {
  if (!cargoPresent) return null
  if (cache.tools) return cache.tools
  const available = []
  const absent = []
  for (const [subcommand, name] of OPTIONAL_TOOLS) {
    const result = run("cargo", [subcommand, "--version"], HERE, 15_000)
    if (result.status === 0) available.push(name)
    else absent.push(name)
  }
  cache.tools = { available, absent }
  return cache.tools
}

function scanTarget(target, cache) {
  // Follow the target once: cargo reports real paths, and a symlinked root
  // would make every `relative()` in the findings walk back out of the tree.
  const root = realpathSync(resolve(target))
  const findings = []
  const notes = []
  const checks = []

  const cargo = cache.cargo ?? (cache.cargo = run("cargo", ["--version"], HERE).status === 0)
  if (!cargo) {
    findings.push({ kind: "toolchain-missing", message: "cargo" })
    notes.push("skipped: cargo check, cargo clippy, cargo fmt --check, cargo test --no-run (cargo absent)")
  } else {
    if (cache.rustfmt === undefined) cache.rustfmt = run("cargo", ["fmt", "--version"], HERE).status === 0
    if (cache.clippy === undefined) cache.clippy = run("cargo", ["clippy", "--version"], HERE).status === 0
    if (!cache.rustfmt) notes.push("toolchain-missing: rustfmt (cargo fmt --check could not run)")
    if (!cache.clippy) notes.push("toolchain-missing: clippy (cargo clippy could not run)")
  }

  // Harness: report what the repository owes; never write it.
  if (!existsSync(join(root, "rust-toolchain.toml"))) {
    findings.push({ kind: "harness-missing", message: "rust-toolchain.toml (pinned toolchain)" })
  }
  if (!existsSync(join(root, "Cargo.lock"))) {
    findings.push({ kind: "harness-missing", message: "Cargo.lock (committed lockfile)" })
  }
  if (!existsSync(join(root, "deny.toml")) && !existsSync(join(root, "deny.yml"))) {
    findings.push({ kind: "harness-missing", message: "deny.toml (dependency policy)" })
  }
  const l1 = namedL1Command(root)
  if (!l1) {
    findings.push({ kind: "harness-missing", message: "no named command runs fmt and clippy (L1)" })
  } else {
    notes.push(`harness: named L1 command in ${l1}`)
  }

  // The architecture check needs no toolchain; the fallback reads manifests.
  architectureCheck(root, findings, notes, cargo)

  // Copy out of the checkout: target/ and Cargo.lock land in the temp dir.
  const temp = mkdtempSync(join(tmpdir(), "rust-luminary-scan-"))
  try {
    cpSync(root, temp, {
      recursive: true,
      filter: (source) => basename(source) !== "target" && basename(source) !== ".git",
    })

    const runCheck = (name, command, args, kind, parser) => {
      const result = run(command, args, temp)
      const parsed = parser(result.stdout, result.stderr).map((finding) =>
        finding.file && isAbsolute(finding.file)
          ? { ...finding, file: relative(temp, finding.file) }
          : finding,
      )
      findings.push(...parsed)
      checks.push({ name, status: result.status === 0 ? "ok" : "findings", findings: parsed.length })
      if (result.status !== 0 && parsed.length === 0) {
        const detail = (result.stderr || result.stdout).trim().split("\n").slice(-3).join(" ").trim()
        notes.push(`${name}: failed with no parsed diagnostic${detail ? ` (${detail})` : ""}`)
      }
    }

    if (cargo) {
      runCheck(
        "cargo check",
        "cargo",
        ["check", "--all-targets", "--quiet", "--message-format=short", "--offline"],
        "compile",
        (stdout, stderr) => parseDiagnostics(`${stdout}\n${stderr}`, "compile"),
      )
      if (cache.clippy) {
        runCheck(
          "cargo clippy",
          "cargo",
          ["clippy", "--all-targets", "--quiet", "--message-format=short", "--offline", "--", ...CLIPPY_LINTS],
          "lint",
          (stdout, stderr) => parseDiagnostics(`${stdout}\n${stderr}`, "lint"),
        )
      }
      if (cache.rustfmt) {
        runCheck(
          "cargo fmt --check",
          "cargo",
          ["fmt", "--check"],
          "format",
          (stdout, stderr) => {
            const out = []
            for (const line of `${stdout}\n${stderr}`.split("\n")) {
              const hit = line.match(/^Diff in (.+):(\d+):$/)
              if (hit) out.push({ kind: "format", file: hit[1], line: Number(hit[2]), message: "not rustfmt-formatted" })
            }
            return out
          },
        )
      }
      runCheck(
        "cargo test --no-run",
        "cargo",
        ["test", "--no-run", "--quiet", "--offline"],
        "test-build",
        (stdout, stderr) => parseDiagnostics(`${stdout}\n${stderr}`, "test-build"),
      )
      // `cargo test --no-run` does not build doctests; say so rather than imply
      // the documentation examples were verified.
      notes.push("doc examples: not built by cargo test --no-run")
    }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }

  const tools = optionalTools(cache, cargo)
  const label = relative(REPO, root)
  return {
    target: label && !label.startsWith("..") ? label : root,
    findings: dedupe(findings),
    checks,
    notes,
    optionalTools: tools,
  }
}

function render(result) {
  const lines = [result.target]
  for (const finding of result.findings) {
    if (finding.file) {
      lines.push(`  ${finding.file}${finding.line ? `:${finding.line}` : ""}: ${finding.message}`)
    } else {
      lines.push(`  ${finding.kind}: ${finding.message}`)
    }
  }
  for (const check of result.checks) lines.push(`  check ${check.name}: ${check.status}`)
  for (const note of result.notes) lines.push(`  ${note}`)
  if (result.optionalTools) {
    for (const name of result.optionalTools.available) lines.push(`  optional: ${name} available (not required)`)
    for (const name of result.optionalTools.absent) lines.push(`  optional: ${name} not installed (not required)`)
  }
  return lines.join("\n")
}

function main(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    usage()
  }
  const json = argv.includes("--json")
  const positional = argv.filter((arg) => arg !== "--json")
  const targets = positional.length
    ? positional
    : existsSync(FIXTURES)
      ? readdirSync(FIXTURES)
          .filter((name) => statSync(join(FIXTURES, name)).isDirectory())
          .sort()
          .map((name) => join(FIXTURES, name))
      : []
  if (!targets.length) usage("no targets; pass a Cargo directory")
  for (const target of targets) {
    if (!existsSync(join(target, "Cargo.toml"))) usage(`not a Cargo directory: ${target}`)
  }

  const cache = {}
  const results = targets.map((target) => scanTarget(target, cache))
  if (json) {
    process.stdout.write(`${JSON.stringify({ results }, null, 2)}\n`)
  } else {
    process.stdout.write(`${results.map(render).join("\n\n")}\n`)
  }
  return 0
}

process.exitCode = main(process.argv.slice(2))
