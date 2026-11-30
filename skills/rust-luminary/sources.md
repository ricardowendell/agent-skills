# Sources

Public references this skill's judgment is pinned to. A claim that depends on
the compiler, the edition or a crate's behavior is checked against these, not
recalled. Formal specifications and each project's own documentation win over a
summary.

| Reference | What it anchors |
| --- | --- |
| [Effective Rust](https://www.lurklurk.org/effective-rust/) (David Drysdale) | idiom, ownership, traits, error handling, API design |
| [Rust for Rustaceans](https://nostarch.com/rust-rustaceans) (Jon Gjengset) | type-driven design, ownership as architecture, concurrency, `unsafe` |
| [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/) | public API, documentation, `# Panics`/`# Errors`, naming, interoperability |
| [Microsoft Pragmatic Rust Guidelines](https://microsoft.github.io/rust-guidelines/) | production Rust, dependency and API policy, documentation |
| [The Cargo Book](https://doc.rust-lang.org/cargo/) | workspaces, features, lockfiles, `cargo metadata`, publishing and SemVer |
| [The Rustonomicon](https://doc.rust-lang.org/nomicon/) | `unsafe`, invariants, `Send`/`Sync`, the safety contract |
| [Asynchronous Programming in Rust](https://rust-lang.github.io/async-book/) | futures, cancellation, executors, async contracts |
| [RustSec advisory database](https://rustsec.org/) | known vulnerabilities and the advisory response |

Deferred by name, because no case in this skill's corpus exercises them and a
reference without evidence is unmeasured prose: runtime performance, build
performance, observability and formal verification. The
[Rust Performance Book](https://nnethercote.github.io/perf-book/) is the
reference for the first; it enters when a task presents a measured need.

The Cargo Book, the Rustonomicon and the Async Book are versioned with the
toolchain; quote the edition and the compiler version the repository pins, not
the latest nightly page.
