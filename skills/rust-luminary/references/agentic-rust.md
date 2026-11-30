# Agentic Rust

Read when you are the one changing the code: how to use the compiler, the scan
and the repository's checks without turning a focused change into a rewrite.

## Let the compiler lead, then verify behavior

- Run `cargo check` before and after an edit. Compiler errors are precise
  instructions; read the first one, not the summary count. A cascade usually
  disappears when the first cause is fixed.
- A green `cargo check` is not behavior proof. Run the repository's test
  command, and add a test for the behavior that changed.
- Do not weaken a type, add `unsafe`, or clone to make an error go away before
  understanding what the compiler is protecting. That is the compiler doing its
  job, not an obstacle.
- If a borrow error resists a small fix, stop and decide the ownership model:
  who owns the value, how long each borrow lives, and whether sharing is real.
  Rewriting the signature is often the honest fix; a clone is often the debt.

## Use the scan, do not trust it

- Run `node skills/rust-luminary/scripts/scan.mjs PATH` before reading a large
  tree. It is read-only, copies the target to a temp directory, and reports
  `file:line`. It does not install anything.
- Read a finding as a question, not a verdict: `redundant_clone` asks whether
  the clone was a decision; `undocumented_unsafe_blocks` asks for the invariant;
  a `boundary-violation` asks whether the edge is intentional. Confirm in the
  code.
- The scan does not run doctests. If the change touches documentation, run
  `cargo test --doc` yourself and report it.
- A missing harness item (`rust-toolchain.toml`, a named fmt+clippy command, a
  lockfile, `deny.toml`) is a report, not a task. Do not create it unless the
  user asked for harness work; that belongs to `bootstrap-project-harness`.

## Keep the change narrow

- Match the edition, toolchain and existing configuration. Do not raise the
  edition or add a dependency as a side effect.
- Add a dependency only when the task needs it and the user agrees. State the
  feature surface and the reason.
- One refactoring per commit-sized step, with the repository's checks green
  between steps. A change that mixes a boundary move with a lint sweep cannot
  be reviewed or reverted alone.
- Do not reformat a file you are not otherwise changing. `cargo fmt` on the
  touched file is fine; a whole-tree format is a separate change.

## Verify honestly

- Use the repository's named command: the one that runs `fmt`, `clippy` and
  tests. If it does not exist, run the pieces it would have run and say so.
- Keep exit codes visible. `cargo test 2>&1 | tail` reports `tail`'s status;
  write to a file and read the tail instead, then check `$?` or the test
  summary.
- A command that cannot run is `unrun`, not passed. Say which check was
  skipped and what it would have covered.
- Report the compiler version when it matters (a new lint, an edition feature).
  The pin in `rust-toolchain.toml` is the answer; a local `rustc -V` is the
  observation.

## Report

State the changed behavior, the design choice that matters (ownership, error
type, boundary, `unsafe` invariant, concurrency contract), the actual commands
and their results, and anything left unrun. Do not claim a performance win, a
compatibility guarantee or a clean audit from an unexecuted example.

## Compose

This layer is how the agent works inside a Rust change; the judgment layers say
what to change. Use `implement-from-prompt` for its spec/status contract,
`review-code` for a diff verdict, and `audit-code-quality` for a whole-repo
audit. Do not duplicate their gates.

Source: Effective Rust, the Cargo Book and Microsoft's Pragmatic Rust
Guidelines. See [sources.md](../sources.md).
