# Security and dependencies

Read for `unsafe`, a new dependency, a build script, a feature change, or a
release that must answer "what could this code do to the process or the supply
chain".

## `unsafe`

- Every `unsafe` block has a `// SAFETY:` comment that names the invariant and
  why the surrounding code upholds it. `clippy::undocumented_unsafe_blocks`
  reports a missing one.
- A `pub unsafe fn` documents the caller's obligation under `# Safety`. A safe
  wrapper validates everything it can and owns the rest.
- Prefer the checked API: `get` over `get_unchecked`, `split_at_checked` over
  index arithmetic, `NonZero` over a zero check the type does not carry. Reach
  for `unsafe` for a measured need, not to skip a branch.
- `unsafe` does not make a borrow checker error go away; it transfers the proof
  to the author. If the invariant cannot be stated in one sentence, the design
  is not ready.
- An `unsafe impl Send`/`Sync` is a concurrency claim. Name the synchronization
  that makes every field safe to move or share, or do not write it.

## Dependencies

- A dependency is code you ship and a contract you must track. Adding one for a
  function the standard library already has is a cost with no benefit.
- Prefer the standard library and an existing dependency. When a new crate is
  justified, state the maintenance, licence and audit cost; ask before adding
  one during a review.
- Check the feature surface. `default-features = false` when only a small part
  is needed; a default feature can pull in TLS, a runtime or a large tree.
- A path dependency inside a workspace is cheap; a git dependency is a
  reproducibility risk with no version and no crates.io audit trail. Pin a
  revision if it is unavoidable.
- `cargo tree -d` finds duplicate major versions. A duplicate is not always
  wrong, but two versions of a security-sensitive crate deserve an answer.

## Advisories and licences

- `cargo-deny` with a committed `deny.toml` is the policy: allowed licences,
  banned crates, advisory response, duplicate policy. Without the file, there
  is no checked policy.
- `cargo-audit` or the RustSec advisory database answers "is a known-vulnerable
  version in the tree". Run it when the project has it configured; a clean run
  is evidence about known advisories, not about the code.
- A licence field the project does not permit is a release blocker, not a
  formatting detail. The allow-list lives in the policy file.
- An advisory with no fixed version is a design decision: replace the crate,
  isolate the use, or document the acceptance. Silence is not a decision.

## Build scripts and proc macros

- A `build.rs` runs arbitrary code at build time on the developer's and CI's
  machine. It needs a reason in the manifest, and it must not reach the network
  or write outside `OUT_DIR`.
- A proc macro expands into code the compiler trusts. Review the macro crate
  like a dependency, and keep the expansion small.
- `include!`, `include_str!` and `env!` read at compile time. A path outside the
  crate or an environment variable that changes the artifact is a
  reproducibility risk.

## Panics, overflow and denial of service

- A panic on untrusted input is a denial of service in a server. Return a typed
  error at the boundary; reserve panic for a violated internal invariant.
- Arithmetic on input-derived numbers can overflow. In release, overflow wraps
  silently; use checked or saturating arithmetic when the bound is not proven.
- Allocation from an untrusted length (a header, a count field) is an
  amplification risk. Bound it before allocating.
- `unwrap` on a lock, a channel send or a parse of input is a panic waiting for
  the one input that is different.

## Secrets and logging

- Do not put a secret in an error message, a `Debug` derive, a panic or a log
  line. A type that wraps a secret does not derive `Debug`, or it redacts it.
- A `Display` implementation that prints configuration is a leak unless every
  field is safe to print.
- Environment variables are process-wide and inherited by children; a secret
  passed that way is visible to anything the process spawns.

## What to report

Name the `file:line`, the invariant or policy that is missing, and the smallest
remedy: add the `SAFETY` comment and validate the bound; drop the feature; pin
the git revision; add the licence to the policy. Report an unavailable tool as
unverified rather than clean.

Source: the Rustonomicon, the Cargo Book, the RustSec advisory database and
Microsoft's Pragmatic Rust Guidelines. See [sources.md](../sources.md).
