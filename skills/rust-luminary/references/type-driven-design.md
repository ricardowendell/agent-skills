# Type-driven design

Read when a change introduces a domain value, a state machine, a validated
input, or a signature whose invalid combinations are still representable.

## Make invalid states unrepresentable

- Replace a pair of booleans with an enum. `{ connected: bool, errored: bool }`
  admits four states; `enum Status { Connected, Errored, Idle }` admits three.
- Replace a nullable field plus a flag with an enum that carries the data:
  `enum Payload { Empty, Text(String), Binary(Vec<u8>) }`.
- Replace an `Option<T>` used as a state marker with the state itself. If
  `None` means "not started", a `NotStarted` variant documents that.
- Replace a mode string with an enum and parse it once. The parse turns
  untrusted text into a value that cannot be misspelled.

## Parse, do not validate repeatedly

- Validate at the boundary and return a type that already holds the proof:
  `NonZeroU32`, a checked range, a newtype whose constructor is the only way in.
- A newtype's field is private; access is through methods that preserve the
  invariant. Deriving `PartialEq`, `Eq`, `Hash`, `Ord` is fine when the inner
  value's semantics are the contract.
- Do not expose a `pub` field on a type with an invariant. A caller can then
  break it, and every method must re-check.
- Keep the error from the constructor precise: a domain error variant, not a
  string, so a caller can match the failure.

## Newtypes

- A newtype names a unit, an owner or a rule: `Meters(f64)`, `UserId(u64)`,
  `Email(String)`. The name prevents an argument swap that both types would
  otherwise accept.
- Implement the conversions deliberately: `From<Inner>` only when every inner
  value is valid; `TryFrom<Inner>` when it is not.
- A newtype that forwards every method to its inner value is a wrapper that
  hides nothing. Add a method when it enforces or names something.

## Typestate

- Encode a protocol in the type when the order matters: `Request<Unsent>`,
  `Request<Sent>`, with transitions that consume and return the next state. A
  method that is only valid after a step then cannot be called early.
- Use typestate when the wrong order is a real defect and the states are few.
  For a two-state flag with no transition risk, an enum field is enough.
- A builder that encodes required fields as type parameters (`Builder<Missing>`,
  `Builder<Ready>`) proves completeness at compile time. A builder with
  `Option` fields checks at `build()`; that is acceptable when the runtime
  error is part of the contract.

## Enums and exhaustiveness

- Match exhaustively inside the defining crate; that is how a new variant
  forces every internal decision to be revisited.
- Mark an enum that downstream crates match `#[non_exhaustive]`. Adding a
  variant is then additive; without it, the addition is a breaking change.
- Do not add a `#[non_exhaustive]` catch-all arm that returns a plausible
  default. It defeats the compile-time reminder and hides a missing decision.

## Phantom data and markers

- `PhantomData<T>` carries a type relationship, variance or ownership without
  storing a value. Use it to make a generic type's contract explicit, not to
  silence an unused parameter.
- Marker traits (`Send`, `Sync`, a sealed `Trait`) belong on the type when the
  guarantee is real. A manual `unsafe impl Send` is a claim that must be
  justified by the fields and the synchronization.

## When not to model

- A local function's intermediate value does not need a type. A newtype around
  a value that never crosses a boundary adds ceremony.
- A single-use enum with two variants used once is often just control flow.
  Introduce the type when a caller must branch on it or when it crosses a
  module boundary.

Source: Effective Rust, Rust for Rustaceans and the Rust API Guidelines. See
[sources.md](../sources.md).
