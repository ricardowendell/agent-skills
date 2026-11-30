# Testing and verification

Read when choosing checks, reading the bundled scan, or judging whether a Rust
repository can prove anything at all. This layer judges the harness; it never
builds it.

## The harness a Rust repository owes

A repository can only make a claim about a change if it has these. Report a
missing one as `harness-missing`; do not create it.

1. **A pinned toolchain.** A `rust-toolchain.toml` (or a documented `rustup`
   override) makes the compiler version reproducible. Without it, "it compiles"
   is a statement about whoever ran it.
2. **A named command that runs `fmt`, `clippy` and tests.** A `justfile`,
   `Makefile` or CI job with one name — `just ci`, `make check` — is the
   contract. An interactive invocation is not a gate; neither is a command that
   only a person remembers.
3. **A committed lockfile.** `Cargo.lock` belongs in version control for a
   binary or a workspace; a library's policy is stated. Without it, a build
   resolves different versions over time.
4. **A dependency policy.** `deny.toml` (cargo-deny) or an equivalent
   documented policy names the allowed licences, banned crates and advisory
   response. The file is the policy; a wiki page is not checked by CI.
5. **CI running the same command.** The command in step 2 runs in CI, on the
   pinned toolchain, with the lockfile. A CI that runs a different command tests
   a different repository.

The scan emits `harness-missing` for each of the four items it checks — pinned
toolchain, a named command that runs `fmt` and `clippy`, committed lockfile,
dependency policy — and writes nothing. It does not report CI: step 5 is
something the repository owes, judged by reading its workflow, not a finding the
scan emits. A repository may deliberately omit one; the report says so and the
judgment is the repository's, not the skill's.

## The L0–L4 ladder is vocabulary, not a gate

These levels describe what evidence exists. They are diagnostic words for a
report — "this repository has no L1" — never a decision the skill makes for the
repository's CI.

| Level | What it means | Typical command |
| --- | --- | --- |
| **L0** | It compiles | `cargo check` |
| **L1** | Formatting and lints are enforced | `cargo fmt --check`, `cargo clippy -- -D warnings` |
| **L2** | Tests pass | `cargo test` |
| **L3** | Behavior is characterized beyond examples | property tests, integration tests, `cargo nextest`, mutation testing |
| **L4** | Public contracts and dependencies are checked | doctests, `cargo-semver-checks`, `cargo-deny`, fuzzing |

The ladder is cumulative in meaning, not in gates: a workspace can have L2 with
no L1, and that is a finding ("it has no L1"), not a reason to make it run one.

## Reading the scan

`node skills/rust-luminary/scripts/scan.mjs PATH` copies the target to a
temporary directory and runs there, so `target/` and any generated `Cargo.lock`
never appear under the checkout. It reports:

- **`compile`** — `cargo check --all-targets` diagnostics, `file:line`.
- **`lint`** — `cargo clippy --all-targets -- -D warnings` plus a small pinned
  set: `missing_panics_doc`, `missing_errors_doc`,
  `undocumented_unsafe_blocks`, `redundant_clone`.
- **`format`** — `cargo fmt --check` diffs, `file:line`.
- **`test-build`** — `cargo test --no-run` compile diagnostics. It does not run
  the tests and does not build doctests; the report says so rather than imply
  the examples passed.
- **`boundary-violation`** — a `cargo metadata` edge (or the manifest fallback)
  that crosses a `BOUNDARIES` line, with the two crate names and `file:line`.
- **`harness-missing`** — the five items above.
- **`toolchain-missing`** — `cargo`, `rustfmt` or `clippy` absent, with the
  checks that therefore did not run. With no `cargo`, the architecture check
  still runs from the manifests.

Every finding is a hint. A lint proves a shape; it does not prove the shape is
wrong in this codebase. Confirm against the code before reporting it.

## What to run for a change

- Run the repository's named command first. It is the contract; a new tool is
  not evidence against it.
- Add a unit test beside the module, an integration test in `tests/` when the
  public API is the subject, and a doctest when the example is the documentation.
- Test the failure path: the error variant, the `unsafe` precondition, the
  boundary case, the timeout. A test that only proves the happy path is a
  partial oracle.
- A concurrency test needs a deterministic surface (barrier, bounded channel,
  fake clock). A flaky test is not a stronger test.
- For a refactor, tests stay unchanged and pass before and after. Changing a
  protected test to make a refactor pass is the defect.

## Tools the project may already have

Detected, never required, never installed: `cargo-nextest` (faster runner),
`cargo-mutants` (mutation testing), `cargo-deny` (licences, advisories, bans),
`cargo-machete` (unused dependencies), `cargo-semver-checks` (public API
compatibility), `cargo-hack` (feature matrix). If one is configured, use its
command; if not, naming it is a recommendation with a cost, not a default.

## When a check cannot run

Say so, and say what it would have covered. A checker that could not run is
`unverified`, never clean. Keep the exit status of every command visible;
piping through `tail` or `head` discards it.

Source: the Cargo Book, the Rust API Guidelines, Microsoft's Pragmatic Rust
Guidelines and the Rust Performance Book's testing notes. See
[sources.md](../sources.md).
