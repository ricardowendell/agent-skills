// related-log.mjs — the prospective half of the value question.
//
// The retrospective says what the index can find. Only real grooming sessions
// say whether finding it changed anything. One line per session, appended to a
// JSONL log, summarised by a rule fixed before the week starts:
//
//   keep  when at least one session changed because of a hit, or at least 30%
//         of sessions opened a hit at all
//   wait  until there are three sessions
//
// A "hit" is a path in the top-5 the sweep returned; "opened" is what the
// groomer actually read. Keeping the two apart is what makes the log honest.

export const KEEP_HIT_RATE = 0.3
export const MIN_SESSIONS = 3

export function parseEntries(text) {
  const entries = []
  const invalid = []
  const lines = String(text).split("\n")
  lines.forEach((line, index) => {
    const trimmed = line.trim()
    if (!trimmed) return
    try {
      const value = JSON.parse(trimmed)
      if (!value || typeof value.item !== "string") throw new Error("missing item")
      entries.push({
        at: value.at ?? null,
        item: value.item,
        hits: Array.isArray(value.hits) ? value.hits : [],
        opened: Array.isArray(value.opened) ? value.opened : [],
        outcome: value.outcome === "changed" ? "changed" : "unchanged",
        note: typeof value.note === "string" ? value.note : "",
      })
    } catch (error) {
      invalid.push({ line: index + 1, reason: error.message })
    }
  })
  return { entries, invalid }
}

const overlap = (a, b) => a.filter((path) => b.includes(path))

export function summarizeOutcomes(entries) {
  const sessions = entries.length
  const withHit = entries.filter((entry) => overlap(entry.hits, entry.opened).length > 0)
  const changed = entries.filter((entry) => entry.outcome === "changed")
  const changedViaHit = changed.filter((entry) => overlap(entry.hits, entry.opened).length > 0)
  const hitRate = sessions ? withHit.length / sessions : 0
  return {
    sessions,
    hit_sessions: withHit.length,
    hit_rate: hitRate,
    changed: changed.length,
    changed_via_hit: changedViaHit.length,
    insufficient: sessions < MIN_SESSIONS,
    keep: sessions >= MIN_SESSIONS && (changedViaHit.length >= 1 || hitRate >= KEEP_HIT_RATE),
  }
}

export function verdictLine(summary) {
  if (summary.insufficient) {
    return `wait: ${summary.sessions}/${MIN_SESSIONS} sessions — not enough to decide`
  }
  if (summary.keep) {
    return summary.changed_via_hit >= 1
      ? `keep: ${summary.changed_via_hit} session(s) changed because of a hit`
      : `keep: ${Math.round(summary.hit_rate * 100)}% of sessions opened a hit`
  }
  return `drop or narrow: no session changed via a hit, and only ${Math.round(summary.hit_rate * 100)}% opened one`
}
