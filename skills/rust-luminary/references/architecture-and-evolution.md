# Architecture and evolution

Read for crate and module boundaries, dependency direction, feature flags, or a
change to a published API. Building the harness is not this skill's job; judging
the boundary is.

## Dependency direction

- A crate graph has a direction, even when nobody wrote it down. Domain and
  policy crates depend on nothing that performs I/O; adapters depend on the
  domain. An edge that runs the other way is a defect, not a style choice.
- Check the graph, not the folder names. `cargo metadata` and a workspace
  `BOUNDARIES` file (one `from -> to` forbidden edge per line) are the
  deterministic evidence; a diagram is a claim.
- A workspace member exists for an independent lifecycle, a public boundary or
  a build-time split. A crate that only re-exports another crate is a boundary
  that hides nothing.
- Modules inside a crate have the same rule at a smaller scale. `pub(crate)` is
  the default; `pub` is a deliberate contract.
- A cyclic dependency between modules is a design signal. In Rust it is often
  expressed through traits in one module and implementations in another; that
  is fine when the direction is stated, and a defect when it is accidental.

## Where the weight is

- A 2,000-line crate beside twenty small ones is a splitting candidate, not
  proof it is wrong. A cohesive crate can be large.
- A hub with high fan-in is normal for a domain core. A cycle or an inverted
  edge is the topology defect; fan-in alone is not.
- Many flat modules under an enforced crate contract is a naming preference.
  Many flat modules with no contract is an absence of architecture. Read the
  declared contract before calling the layout wrong.

## Feature flags

- A feature is a compile-time API. Every feature combination that the project
  supports must compile; `cargo hack --each-feature` is the tool, when the
  project already uses it.
- Do not make a default feature change a type's layout or a trait bound in a
  way that breaks a downstream caller. `default-features = false` is a promise
  that the crate still compiles.
- A `cfg` branch that no configuration reaches is dead code. Prefer one clear
  configuration over an untested matrix.
- Feature unification can enable a dependency's default features unexpectedly.
  A dependency that needs `default-features = false` says so in its manifest,
  not only in a comment.

## Compatibility is a contract

A published crate promises that an upgrade within the same major version does
not break a caller. Rust's compiler enforces some of this; the rest is policy.

**Breaking:**
- Removing or renaming a public item.
- Removing or narrowing a public field, even to add a method that reads it.
- Adding a variant to a public enum that is not `#[non_exhaustive]`.
- Adding a required field to a public struct that callers construct literally.
- Tightening a bound on a public generic or trait; adding a supertrait.
- Changing a function to return `impl Trait` where a concrete public type was
  named, or changing the error type a caller can match.
- Removing a trait implementation, or a blanket impl another crate relied on.

**Additive:**
- Adding a variant to a `#[non_exhaustive]` enum.
- Adding a method with a default body to a public trait that is not sealed.
- Adding a new type, module or function.
- Adding a field to a `#[non_exhaustive]` struct, or a builder method.
- Adding an impl for a local type.

## The versioned path

- A removed field gets a deprecation period first:
  `#[deprecated(since = "1.4.0", note = "use ...")]`, then removal in a major
  version. If the field must go immediately, the major version moves.
- A closed enum that must grow becomes `#[non_exhaustive]` in a minor release
  only if the change is otherwise additive; a downstream exhaustive match will
  stop compiling, so treat the marker itself as a breaking change unless the
  enum was already open.
- A new constructor or accessor is the additive replacement for a public field.
  Add it before removing the field, and document the migration.
- Do not rewrite a published function's semantics under the same name. Add a
  new name, deprecate the old one and bridge it during the transition.
- SemVer is about the contract a caller can observe, not the diff size. A
  one-line change to a public signature can be major.

## Reference the check

The scan's architecture check reads `cargo metadata` and a `BOUNDARIES` file. It
reports `file:line` for a forbidden edge and makes no edit. It does not decide
whether a boundary is drawn in the right place; that is the judgment this layer
supplies.

Source: the Cargo Book, Effective Rust, Rust for Rustaceans and the Rust API
Guidelines. See [sources.md](../sources.md).
