# Idiomatic Rust

Read for borrow and ownership decisions, trait and module shape, or the idiom a
focused change should follow. The compiler enforces the artifact; this layer is
about the shape it enforces.

## Ownership first

- **Borrow by default.** A function that only reads takes `&T` or `&[T]`; one
  that may replace contents takes `&mut T`; one that consumes takes `T`. The
  signature is the contract, and callers plan around it.
- **`clone()` is a decision, not a fix.** A clone is right when both values are
  needed independently and the data is cheap or genuinely duplicated. It is
  suspect when it exists to end a borrow, and it is a defect when the original
  is never used again. Prefer passing the owned value through, returning a
  borrow, or restructuring the scope.
- **`Rc`/`Arc` and interior mutability are design choices.** `Rc` names single
  threaded sharing, `Arc` cross-thread sharing, `RefCell`/`Mutex` runtime
  checked mutation. State the reason in the type or the docs; a default
  `Arc<Mutex<_>>` around everything hides which data actually needs sharing.
- **A lifetime is a relationship.** A named lifetime says the output borrows
  from the input. Elided lifetimes are fine when the relationship is obvious.
  Do not add a lifetime parameter to silence an error before understanding
  which value must outlive which.

## Types and expressions

- Return `impl Iterator<Item = T>` from a helper instead of collecting into a
  `Vec` only to iterate it again. Collect at the boundary that needs the
  collection.
- Prefer an enum to a `bool` pair or a stringly-typed mode. Prefer a newtype to
  a bare primitive that has units, range or a validation rule.
- Implement `From` rather than a widening constructor, and `TryFrom` for a
  fallible conversion. Do not implement both `From` and a `From`-like inherent
  method.
- Implement `Display` for a human-readable value and `std::error::Error` for an
  error; `Debug` is for diagnostics, not user output.
- `Default` and `Clone` are derived when their semantics are obvious. A manual
  implementation is a place to state a non-obvious invariant.
- `#[must_use]` belongs on a value whose discard is a bug (a guard, a builder,
  a result). Do not spray it on every function.

## Traits and generics

- A generic parameter is justified by a second concrete use, a caller-chosen
  behavior, or a trait bound that documents a contract. A trait with one
  private implementation adds indirection, not abstraction.
- Prefer `impl Trait` in argument position for a simple bound; a named generic
  is for when the callee must name the type (return position, associated type,
  multiple bounds).
- A trait object (`dyn Trait`) is for runtime choice; a generic is for static
  dispatch. Choose by whether the set of implementations is known at compile
  time, not by which compiles first.
- Seal a public trait (private supertrait or sealed-module pattern) when
  downstream implementations would violate the crate's invariants, and say so
  in the docs.
- Do not implement a foreign trait for a foreign type unless a local type makes
  it coherent by design. Wrapping in a newtype is usually the honest answer.

## Modules and crates

- A module owns one decision. Its public surface is the part a caller must
  know; everything else is `pub(crate)` or private. A `pub` item that no
  external caller can use is surface without a contract.
- Re-export deliberately (`pub use`) to shape the crate's public path. Avoid a
  facade that re-exports an entire internal module and calls it a boundary.
- `mod.rs` and `foo.rs` are equivalent; match the repository's existing layout.
- A crate split is for an independent lifecycle, a public API, or a build-time
  boundary. Splitting a small program into many crates buys compile time and
  costs a public contract at every seam.

## Errors and panics in idiom

- A library returns `Result` for a recoverable failure; it reserves `panic!`
  for a violated invariant. A binary may panic at its top level on an
  unrecoverable start-up failure.
- `?` with `From` converts at the boundary where the domain error is defined.
  Do not add a `From` impl only to make a call site shorter.
- `expect` and `unwrap` carry a message that states the invariant, or they are
  a documented panic. `unwrap` in a library on input-derived data is a defect.

Source: Effective Rust, Rust for Rustaceans and the Rust API Guidelines. See
[sources.md](../sources.md).
