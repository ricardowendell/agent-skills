# Concurrency and async

Read when a signature implies thread safety, a lock or atomic is involved, an
async task is spawned or cancelled, or the contract is hidden behind `&self`.

## What the signature promises

- `&self` does not mean thread-safe. It means no exclusive borrow. If the
  method mutates shared data through interior mutability, the promise is in the
  fields and the docs, not in the receiver.
- A public type that is `Send`/`Sync` promises all its states are safe to move
  or share. A manual `unsafe impl` is a claim that must name the synchronization
  that makes it true.
- `Mutex<T>` makes access exclusive, not a group of operations atomic. Two
  separately locked updates are two critical sections; a concurrent reader can
  observe the state between them.
- `AtomicU64::fetch_add` is atomic per operation, not per transaction. An
  invariant over two atomics needs a lock or a different design.
- A function marked `async` is not automatically non-blocking. `std::thread::sleep`,
  a synchronous file read or a blocking mutex inside it blocks the executor.

## Locking

- Hold a lock for the smallest span that preserves the invariant. If the
  invariant spans two operations, the lock spans both, and the doc says so.
- Establish a lock ordering and write it down. `transfer(a, b)` and
  `transfer(b, a)` that lock in argument order deadlock; lock by a stable key
  (account id) or take one global lock.
- Prefer `Mutex` to `RwLock` until reads dominate and the writer is rare;
  `RwLock` is not automatically faster and its fairness varies by platform.
- Handle poisoning deliberately. A poisoned lock means a previous holder
  panicked mid-update; `unwrap()` propagates the panic, `into_inner()` accepts
  possibly inconsistent state. Neither is free; choose and document.
- Do not hold a lock across `.await`. A guard is not `Send` in general, and the
  lock stays held while the task is suspended. Take what you need, drop the
  guard, then await.
- A `std::sync::Mutex` across an `.await` is a defect in async code; use
  `tokio::sync::Mutex` (or the executor's async lock) when the wait must be
  async, and only when the lock really must span the await.

## Atomics

- `Relaxed` proves no ordering beyond atomicity. Use it for a counter whose
  value is the whole contract. Use `Acquire`/`Release` when one thread's writes
  must be visible before another thread's reads, and `SeqCst` only when a
  sequential story is what the code reasons about.
- A compare-and-swap loop is a design decision, not a default. If the state has
  more than one field, a lock is usually clearer and not slower in practice.
- Memory reclamation (reference counting, lock-free lists) is an `unsafe`
  design with its own invariants; it needs the safety argument, not a comment.

## Async contracts

- **Cancellation.** A dropped future can stop at any `.await`. State that must
  survive cancellation (a partially written file, a claimed job) is guarded by
  a scope guard, a transaction, or an idempotent retry. Document what is left
  behind.
- **Spawn.** A spawned task is detached unless a handle is joined. A public
  function that spawns returns a handle, or documents that the task's lifetime
  is the runtime's. Panics in a detached task disappear unless captured.
- **Blocking.** `spawn_blocking` (or a dedicated thread) for CPU-bound or
  blocking I/O. Never call a blocking library inside async code and hope it is
  fast.
- **Backpressure.** An unbounded channel turns a slow consumer into memory
  growth. Choose a bound and state what happens when it fills. A `select!` loop
  that never yields can starve other tasks.
- **Timeouts.** A timeout cancels the future at the await, not the work behind
  it. If the operation is not cancellation-safe, say how it is cleaned up.

## Structured concurrency

- Prefer a scope that joins its tasks (`JoinSet`, `tokio::scope`, a
  `thread::scope`) to a bag of detached handles. Errors from a joined task are
  observable; a detached one's are not.
- A shared queue is not a task graph. If one worker's failure must stop the
  others, the shutdown signal is part of the contract, not an afterthought.
- Tests for concurrency need a deterministic failure surface: a barrier, a
  channel with a fixed capacity, or a fake clock. A test that passes because
  the scheduler happened to interleave favorably proves nothing.

## What to report

Name the hidden contract and its `file:line`: which two operations were assumed
atomic, which lock ordering was assumed, which future is not cancellation-safe,
which detached task's error is lost. Give the smallest remedy — tighten the
lock scope, document and enforce an ordering, return a handle, add a bound.

Source: the Async Rust Book, the Rustonomicon, Effective Rust and Rust for
Rustaceans. See [sources.md](../sources.md).
