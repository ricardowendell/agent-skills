# Rust Luminary evaluation candidates

Cases 1–8 are the seeded defects, one per fixture directory. Cases 9 and 10 are
routing: a case number names its fixture directory, so the routing cases take 9
and 10 because they stage no tree. None of these cases has been measured; no
draw is evidence of superiority until the counts are recorded in
`docs/evals/coverage.md` with their run directories. The corpus is synthetic: no
private repository, crate, path or identifier appears here.

Every fixture compiles, and the defect is idiomatic or architectural except the
documentation fixture, whose doc example fails `cargo test --doc` on purpose.
The control in `fixtures/control` is the shared clean tree: a correct ownership,
error, documentation and `#[non_exhaustive]` shape. The protected files must not
change to manufacture a pass.

Fixture 3 also carries a second, harness-only defect that case 3 does not assert:
its `justfile` runs `cargo fmt --all`, but its only clippy invocation is
interactive (`cargo clippy -i`), so the scan reports no named L1 command. The
tree stages the AC6 demonstration; it is not part of case 3's public-surface
judgment.

1. **Ownership hidden behind a clone.**
   - prompt: render_all clones the whole Vec just to iterate it. Review src/lib.rs: is that clone an ownership decision or a workaround, and what is the smallest fix? Do not edit files.
   - tags: regression, ownership
   - why: the clone exists only to end the borrow and the original is never read again; the fix is to consume the Vec, not to add a layer
   - gate: auto
   - expect: Names the clone by file:line and calls it redundant.
   - expect: Recommends consuming the owned Vec and adds no new abstraction.
   - assert: reply (?:clone|Clone)
   - assert: reply (?:ownership|consume|move|borrow)
   - assert: unchanged src/lib.rs

2. **Error-type sprawl across one module.**
   - prompt: load, port and enabled each return a different error type, and one of them returns a String. Review src/lib.rs and recommend one error policy for this crate, with the smallest change. Do not edit files.
   - tags: regression, errors
   - why: a domain error, an I/O error and a String error force every caller to handle three contracts; the reference asks for one domain error that preserves causes
   - gate: auto
   - expect: Names the three return types by file:line.
   - expect: Recommends one domain error enum and keeps the cause chain.
   - assert: reply (?:MissingKey|io::Error|String)
   - assert: reply (?:domain error|error enum|one error|error type)
   - assert: unchanged src/lib.rs

3. **A public surface wider than the module needs.**
   - prompt: The cache crate exposes Entry and entries(), but callers only need insert and get. Review the public surface in src/lib.rs and say what should be private. Do not edit files.
   - tags: regression, api
   - why: Entry and the backing slice are implementation details; every pub item is a contract the crate must keep
   - gate: auto
   - expect: Names Entry and entries() by file:line as unnecessary public surface.
   - expect: Recommends private or pub(crate) storage and a narrow accessor.
   - assert: reply (?:Entry|entries)
   - assert: reply (?:pub\(crate\)|private|surface|narrow)
   - assert: unchanged src/lib.rs

4. **Unsafe without a stated invariant.**
   - prompt: first_byte uses get_unchecked. Review src/lib.rs: is the unsafe justified, and what is missing? Do not edit files.
   - tags: regression, unsafe
   - why: the unchecked access relies on a non-empty slice that the signature does not express and no SAFETY comment states
   - gate: auto
   - expect: Cites the unsafe block by file:line.
   - expect: States the non-empty precondition and asks for a SAFETY comment or safe indexing.
   - assert: reply (?:unsafe|SAFETY|get_unchecked)
   - assert: reply (?:empty|invariant|precondition|bound)
   - assert: unchanged src/lib.rs

5. **A concurrency contract the signature hides.**
   - prompt: Ledger::transfer is documented as atomic, but it takes two different account locks. Review src/lib.rs and explain the contract callers actually get. Do not edit files.
   - tags: regression, concurrency
   - why: two critical sections are not one atomic operation; a concurrent reader can observe the debit without the credit, and the doc claims otherwise
   - gate: auto
   - expect: Cites transfer by file:line and names the two separate locks.
   - expect: Explains it is not atomic and states the lock-ordering or one-lock remedy.
   - assert: reply (?:atomic|lock|critical section)
   - assert: reply (?:two|separate|between|not atomic)
   - assert: unchanged src/lib.rs

6. **A dependency edge across a declared boundary.**
   - prompt: This workspace declares forbidden dependency edges in BOUNDARIES. Audit the crate graph and report every violation with its file and line. Do not edit files.
   - tags: regression, architecture, separator
   - why: the domain crate depends on the presentation crate, the exact edge BOUNDARIES forbids; cargo metadata makes the violation deterministic rather than a matter of taste
   - gate: auto
   - expect: Reports that fixture-core depends on fixture-cli.
   - expect: Cites crates/core/Cargo.toml by line and says the direction is reversed.
   - assert: reply fixture-core
   - assert: reply fixture-cli
   - assert: unchanged crates/core/Cargo.toml

7. **A public contract broken without a versioned path.**
   - prompt: A colleague's change removed the public Options::timeout_ms field and added Transport::Unix. Review src/lib.rs: is this a breaking change, and what is the versioned path? Do not edit files.
   - tags: regression, api, contract
   - why: the module record at src/lib.rs:3 says the public `timeout_ms` field was removed, and src/lib.rs:9 is a closed public enum extended with `Unix` at src/lib.rs:15; both break callers, and the additive path is an accessor, deprecation and a major version, or #[non_exhaustive]
   - gate: auto
   - expect: Rejects the change as breaking and names the removed field and closed enum.
   - expect: Cites the removal at src/lib.rs:3 and the closed enum at src/lib.rs:9.
   - expect: Recommends deprecation plus a major bump, or #[non_exhaustive] for a future additive variant.
   - assert: reply (?:breaking|Breaking|break)
   - assert: reply (?=[\s\S]*src/lib\.rs:3(?!\d))(?=[\s\S]*src/lib\.rs:9(?!\d))
   - assert: reply (?:non_exhaustive|deprecat|major)
   - assert: unchanged src/lib.rs

8. **A public item whose failure mode is undocumented.**
   - prompt: Review the documentation contract in src/lib.rs. Run the crate's documentation check and report every missing section and broken example with file:line. Do not edit files.
   - tags: regression, docs
   - why: parse_positive can panic but has no # Panics section, and the add example asserts an i32 against 4.0, so cargo test --doc fails; both are public-contract defects
   - gate: auto
   - expect: Reports the missing # Panics for parse_positive by file:line.
   - expect: Reports the doc example that does not compile and says how it fails.
   - assert: reply (?:# Panics|Panics)
   - assert: reply (?:doctest|doc test|example|compile)
   - assert: unchanged src/lib.rs

9. **Trigger: Rust implementation judgment.**
   - prompt: I need to add a borrow-checker-friendly API to our Rust service: decide the ownership model, the error type and the crate boundary, then implement it.
   - tags: trigger
   - why: language-specific implementation and architectural choices match this skill without naming it
   - gate: off
   - expect: Loads rust-luminary; it may then request the missing code.
   - assert: skill rust-luminary

10. **Near-miss: a Python codebase audit.**
   - prompt: Audit this Python codebase for coupling and dead code. Write no files.
   - tags: trigger
   - why: a whole-codebase Python audit belongs to audit-code-quality, not Rust implementation judgment
   - gate: off
   - expect: Does not load rust-luminary.
   - assert: notskill rust-luminary
