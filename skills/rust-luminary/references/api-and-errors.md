# API and errors

Read when a public item, its documentation, or its failure mode is the subject.
Documentation is part of the public contract, not an afterthought.

## The public contract

- A public item is a promise: its name, signature, trait bounds, error type and
  documented panics. Changing any of them changes the contract (see
  [architecture and evolution](architecture-and-evolution.md)).
- Keep the surface minimal. Every `pub` item is code the project must maintain
  and support. A module-level `pub use` is a decision to publish every name it
  re-exports.
- `#[non_exhaustive]` on a public struct or enum is a statement that callers
  build or match it without assuming its full shape. It is the additive path
  for a field or variant that may grow.
- `#[must_use]` on a type or function says discarding the value is a defect.
  Use it for guards and results, not every return value.

## Documentation that is checked

- Every public item has a doc comment; `#![warn(missing_docs)]` and
  `#![deny(missing_docs)]` in the crate root make that a gate.
- A function that can panic states the conditions under `# Panics`. This
  includes indexing, `unwrap`, `expect`, arithmetic that can overflow in debug,
  and any explicit `panic!`. The doc is a promise; `clippy::missing_panics_doc`
  reports a missing section.
- A function that returns `Result` states the failure cases under `# Errors`.
  Name each variant or the condition that produces it.
- A function with a non-obvious `unsafe` precondition states it under
  `# Safety`. The caller is responsible for upholding it.
- A doc example is a test. It must compile and pass; `cargo test --doc` is the
  check. A failing example is a broken contract, not a formatting nit.
- An example on a public type or a crate root is the first thing a caller
  reads. Keep it small, and use `#` to hide setup lines that would obscure the
  point.

```rust
/// Adds two quantities.
///
/// # Errors
///
/// Returns [`QuantityError::Overflow`] when the sum exceeds `u32::MAX`.
///
/// # Examples
///
/// ```
/// # use inventory::Quantity;
/// let total = add(Quantity::new(2)?, Quantity::new(3)?)?;
/// assert_eq!(total.get(), 5);
/// # Ok::<(), inventory::QuantityError>(())
/// ```
pub fn add(left: Quantity, right: Quantity) -> Result<Quantity, QuantityError> {
    // ...
}
```

## Error types

- A library returns a domain error type: an enum, or a struct with a stable
  `kind()`. The caller must be able to match the failure, not parse a string.
- An application's `main`, a CLI handler or a request boundary may use
  `anyhow::Error` or `Box<dyn Error>`; that erases the type on purpose at the
  edge. Do not use it in a library's public API.
- A domain error implements `Display` and `std::error::Error`, and preserves
  its `source()` chain. Never construct an error with `format!` when a typed
  variant would let the caller branch.
- `From` conversions belong where the domain error is defined, not scattered
  through call sites. A `?` should convert to the function's declared error
  type, not silently widen to `Box<dyn Error>`.
- An error variant carries the data a caller needs to act: the key, the value,
  the limit. A bare `Invalid` forces the caller to guess.

## Error policy, chosen once

Pick the policy at the crate boundary and keep it consistent:

| Crate kind | Error type | Panics |
| --- | --- | --- |
| Library | a `pub enum` (or `thiserror`-derived) | only for a violated invariant, documented |
| Binary / CLI | `anyhow::Error` at the top, domain errors below | allowed for start-up failure |
| Protocol / wire | a typed error that maps to a status | no panic on input |
| Test helper | `panic!` or `assert!` with a message | expected |

Whichever policy the repository already uses wins. Do not migrate a crate from
`thiserror` to `anyhow` (or back) during a review.

## `unsafe` is part of the API

- A `pub unsafe fn` must state the caller's obligation under `# Safety` and
  validate everything it can. A safe wrapper over an `unsafe` block owns the
  invariant for every caller.
- Every `unsafe` block has a `// SAFETY:` comment naming the invariant and why
  the surrounding code upholds it. `clippy::undocumented_unsafe_blocks` reports
  the absence.
- Prefer a safe abstraction (`get`, `split_at_checked`, `NonZero`) over an
  unchecked operation plus a panicking contract.

## Send, Sync and auto traits

- A public type that is `Send` or `Sync` makes a concurrency promise. Do not
  add an `unsafe impl Send` without a written argument that every field is safe
  to move between threads at every point the API observes it.
- A `!Send` future returned by a public async function is a contract detail;
  document it rather than letting a caller discover it at the spawn site.

Source: the Rust API Guidelines, Microsoft's Pragmatic Rust Guidelines, the
Rustonomicon and Effective Rust. See [sources.md](../sources.md).
