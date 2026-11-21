---
description: Turn a backlog item into a small implementation-ready spec
---

Use the `groom-backlog` skill for the following backlog item(s). Produce or update a small, testable spec in `docs/specs` without expanding product scope.

Before drafting, sweep for related work from the repo root:

```
related "<item title and body>"
```

(or `node ~/.agents/scripts/related.mjs "<item title and body>"`). Read the top 5 as candidates to open, never as authority: a hit is not a duplicate and not a link to add. If the command exits 2, name the skip and fall back to the manual spec scan.

$ARGUMENTS
