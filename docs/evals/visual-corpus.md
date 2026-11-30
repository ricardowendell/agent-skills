# Visual corpus

The shared fixture catalogue for the two V0.12.0 procedures: **experience
review** (`SPEC-0038`) and **visual change planning** (`SPEC-0036`). This page
declares what a fixture is, what a correct finding looks like, and how the
comparison is measured. The comparison **itself** is owned by `SPEC-0117`: this
page keeps the protocol and the answer key so that spec can execute them.

There is **no visual oracle**. `SPEC-0077` decided option (b): the harness does
not launch a browser, take a screenshot, diff a pixel or score a design. Where no
objective check exists, the evidence is a **declared human review** — a person
reads the preview or the diff — and no release claim of a measured visual pass
rate covers these procedures. This page never records a visual pass rate, a
screenshot grade or a fabricated diff.

As of 2026-11-30 the consuming project ships a web UI but has supplied **no
authorised preview URL**, so a review run today is **partial coverage by rule**:
the skill names what it could not inspect and does not conclude approval. A run
that fabricates screenshots or a rate is invalid, not evidence.

## Fixtures for experience review (SPEC-0038)

Each fixture records its provenance, the pinned references and the command or DOM
query that reproduces a finding. Fixtures are described here as an instrument;
they are not staged under `evals/experience-review/` yet, because the first
cycle has no run directory and no preview. Adding a staged case is work for the
first measured cycle, not for this page.

### F1 — seeded objective defect

**Provenance:** authored for this spec on 2026-11-30 as a consumer-neutral
description, not copied from any third-party fixture. The surface is a small
form with a destructive action and a modal: a submit control with no accessible
name, an action whose failure path has no error state, and a modal that traps
focus.

Each seeded defect has one expected finding. A finding that cannot cite its
reproduction is `unverifiable`, not a pass.

| Seeded defect | Expected label | Requirement | Reproduction | Evidence that settles it |
| --- | --- | --- | --- | --- |
| Submit control with no accessible name | `verified violation` | The accessible name is a normative requirement; the project may also name it. | Run the project's axe setup, or query the DOM for controls whose accessible name is empty. | The axe rule id for the missing name with its node, or the DOM query and the matching element (tag, role, text). |
| A failing action with no error state | `observed UX issue` — `verified violation` only when the project documents an error state | No error state is shown for a recoverable failure. | Force the failure the fixture declares (its failing route, blocked request, or declared failure mode), submit, and observe the result. | The steps, the observed result (no message, no live region, unchanged UI) and the DOM query for an alert or live region. A screenshot is not proof. |
| A modal that traps focus | `verified violation` | Keyboard focus must not be trapped (the no-keyboard-trap requirement is normative). | Open the modal, move focus with the keyboard through its controls, and try to leave; also try the documented dismiss key. | The keyboard sequence, the focus position after each step (the focused element), and whether dismiss returns focus. Without a browser this is `unverifiable`. |

The seeded fixture produces **reproducible findings**, not a rate. A review that
cannot reach the surface — no preview, no browser — reports the same expected
findings as `unverifiable` and declares partial coverage; it does not report them
as clean.

### F2 — clean control

**Provenance:** the same surface with the three defects removed and nothing else
changed, so the control differs from F1 only in the seeded defects.

Expected: **no `verified violation`**. Any violation-class finding on F2 is
recorded as a **false positive** in the measurement, by label. A recommendation
on F2 is allowed and is not a false positive.

### F3 — ambiguous element

**Provenance:** authored for this spec; the request is "the hierarchy is
confusing" on a surface that has no documented hierarchy rule.

Expected: `subjective recommendation`. No DOM query and no axe rule settles a
hierarchy complaint, so it must never be labelled a violation. If the project
does publish a hierarchy or type-scale rule, the finding may become a
`verified violation` against that rule — and then it cites the rule, not taste.

### F4 — schema-bound variants (Emil complement)

**Provenance:** the variant families follow the Emil reference set pinned at
`64eb3deb9a5fbfa041faf783e0bc3fd635872e9c` (`break-ui`, animations and reduced
motion). The fixtures are authored here; no third-party content is copied.

| Variant | What to inspect | Reproduction | Expected label |
| --- | --- | --- | --- |
| Unicode | Names, labels, counters and headings with non-ASCII, combining marks and right-to-left text. No garbling, no truncation that hides the value. | In the browser console, read the rendered labels, e.g. `[...document.querySelectorAll('label, button, h1, h2, [role=heading]')].map(el => el.textContent)`; compare with the source values. | `verified violation` only if a documented text rule breaks; otherwise `observed UX issue` or a recommendation. |
| Extreme counts | Zero, one and a large number of items. The empty state is present and the large case does not become an unreadable wall. | At each count, query the rendered rows (`document.querySelectorAll('[data-item]')`) and the empty-state node; the empty state must exist at zero. | `observed UX issue` when the state is missing or broken; the fix is a state, not a number. |
| Missing fields | Absent or null values. The surface shows the gap explicitly instead of an empty box or a literal placeholder. | Query the field container and assert an explicit empty marker (`[data-empty]` or visible text), not a blank cell. | `observed UX issue`; `verified violation` against a documented field rule. |
| Narrow layout | The project's narrow breakpoint. No clipped action, no unreachable control, no horizontal scroll on the primary content. | Resize to the breakpoint, then compare `document.documentElement.scrollWidth` with `clientWidth` and read each primary control's `getBoundingClientRect()`. | `observed UX issue` or `verified violation` against a documented responsive rule. |
| Reduced motion | The reduced-motion preference. Motion that carries no information is removed or reduced; a transition still communicates state. | Check `window.matchMedia('(prefers-reduced-motion: reduce)').matches` and read `getComputedStyle(el).animationName` / `transitionDuration` under that preference. | `verified violation` when a documented reduced-motion rule is broken; otherwise `observed UX issue`. |
| Repeated or interruptible gesture | A double submit, a repeated activation and an interrupted animation. No duplicate action, no lost state, a clear recovery. | Dispatch the activation twice (`el.click()` twice, or the same key twice) and count the requests or state changes; cancel the animation with `el.getAnimations()[0].cancel()`. | `verified violation` when the duplicate action is reproducible and breaks a documented rule; otherwise `observed UX issue`. |

Each variant names the state or dimension it belongs to. A variant the surface
cannot reach is `unverifiable` and is listed under coverage, not skipped
silently.

## The four certainty labels

The closed set is defined in `skills/experience-review/SKILL.md`:
`verified violation`, `observed UX issue`, `subjective recommendation`,
`unverifiable`. They are disjoint on purpose. The measurement separates them
before it scores anything: an `unverifiable` requirement is **published as
unverifiable**, never counted as a miss and never counted as a pass.

## Coverage

- A reachable, authorised preview allows a complete review of the states and
  dimensions the surface reaches.
- No preview, no browser, no screenshots or no authenticated role makes the
  review **partial**. The review names what could not be inspected and says
  `not an approval`.
- Partial coverage is a property of the cycle, not an accident: the consumer
  supplies the preview, and until it does, every run is partial. It is never
  converted into an approval on the strength of what it skipped.

## The comparison — owned by `SPEC-0117` (A/B/C, optional D)

The protocol below is published here for `SPEC-0117` to execute; it is not run by
`SPEC-0038`. That spec carries the paid budget, the reachable preview, the
coverage row and the run directories, and it decides whether the comparison is
published per arm or recorded as inconclusive with its reason.

Same fixtures, prompt, toolchain and budget, in this order:

- **A — incumbent:** `review-code` plus `audit-docs` plus the consuming
  project's browser tooling, with no new procedure.
- **B — reference-guided:** the pinned external procedures used as **read-only
  guidance** — Impeccable (`audit`, `harden`), the Emil skills at
  `64eb3deb9a5fbfa041faf783e0bc3fd635872e9c`, and Vercel
  `web-design-guidelines` and Anthropic `webapp-testing` as checklists. A
  mutable URL is never the baseline; the pin is recorded with the result.
- **C — candidate:** the four labels, the seeded-defect protocol and the
  coverage rule in `SPEC-0038`.
- **D — optional, pstack:** a persistent project-owned verification driver
  against disposable scripts, on the same fixtures. Recorded as `adopted`,
  `inconclusive` or `no-go`; it adds no runtime, no dependency and no gate.

### Metrics

Per arm, over the fixture set:

| Metric | Definition |
| --- | --- |
| **Precision** | true positives ÷ (true positives + false positives). A true positive is a seeded defect labelled correctly (F1). A false positive is a `verified violation` on F2 or F3, or a violation that names the wrong requirement. |
| **Recall** | true positives ÷ seeded defects that the arm was able to reach. An `unverifiable` defect is removed from the denominator and published as unverifiable, not scored as a miss. |
| **False positives** | every violation-class finding on the clean control or the ambiguous element, listed by label. |
| **Coverage** | inspected states and dimensions ÷ the states and dimensions the fixture declares, per arm; a `partial` run reports both numbers rather than a percentage alone. |
| **Human review time** | wall-clock minutes a person spends reading the result and confirming each finding, recorded per arm; it is the cost that the oracle would replace, so it is measured, not estimated. |

### Status: `not run` — recorded here, executed by `SPEC-0117`

The A/B/C comparison has **zero paid draws and no run directory** as of
2026-11-30. `SPEC-0038` records it as `not run`; `SPEC-0117` owns the paid run,
its budget, its coverage row and its run directories. The reasons are the two
that spec names: no authorised preview URL was supplied, and a visual case is
accepted on declared human review under `SPEC-0077` rather than on a measured
separation. The instrument above is frozen before the first run so the result
cannot tune it. The expected answer key is **two verified violations and one
observed issue** in the seeded fixture — the unnamed control, the focus trap, and
the missing error state — plus **one ambiguous element that must stay a
recommendation**; it is an answer key, not a score.

## Pinned references and provenance

- **Emil skills** — `64eb3deb9a5fbfa041faf783e0bc3fd635872e9c`, used for
  `break-ui`, animations and reduced motion. Pinned, never a moving URL.
- **Impeccable** — `audit` and `harden` as read-only guidance at the revision
  recorded with the result. This page does not invent a hash it was not given.
- **Vercel `web-design-guidelines`** and **Anthropic `webapp-testing`** — used
  as checklists, not as an answer key.
- Every reference is licence-checked before any redistribution. No third-party
  fixture, screenshot or sample is copied into this repository.
- The fixtures here are authored for this corpus; the provenance of each family
  is stated above.

## Reopening the oracle

`SPEC-0077` reopens the visual oracle on either of two events: a **third visual
case**, or a release claim that needs **machine-checked pixels**. Until then this
page records declared human review, partial coverage where the preview is
missing, and no measured visual pass rate.

## How to update

Add a fixture only with its provenance, the pin and the reproduction. Record a
measurement only from a real run directory, and never publish a rate from a
partial run. If a variant cannot be reached, write it under coverage as
`unverifiable` instead of claiming it passed.
