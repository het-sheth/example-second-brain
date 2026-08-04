---
type: concept                       # required: concept | pattern | worked-example
title: "{{title}}"                  # quote anything containing : # [ ] { } or a leading -
description: "One sentence saying what this page answers."
tags: []
status: draft                       # draft | stable | deprecated — delete this line once stable
generated: { by: "human:you", at: "{{date}}T00:00:00Z" }
verified: [{ by: "human:you", at: "{{date}}T00:00:00Z" }]
stale_after: "{{date}}"             # replace with a real re-read date, not today
sources:
  - id: source-id                   # referenced from the body as [^source-id]
    resource: raw/<topic>/<file>    # path, URL, or another stable identifier
    title: "Human-readable source title"
    author: "human:you"
    last_modified: "{{date}}"
# Retiring this page instead of rewriting it? Set status: deprecated, add
# superseded_by: <topic>/<slug>  (full two-segment form — a bare slug fails check),
# and put "Superseded by [[<topic>/<slug>]]." as the first line of the body.
---

One concept per page. Ground every claim in a listed source or in something you observed and
recorded yourself — never invent. If you cannot name where a claim came from, leave it in
`wiki/journal/` instead of promoting it here.

Cite per claim with a footnote whose id matches a `sources:` entry.[^source-id] There is no
`# Citations` heading and no `timestamp:` key in this schema.

Link neighbouring pages inline as `[[topic/slug]]` — a page nothing links to is a page you
will not find again. Reference files outside `wiki/` as inline code (`docs/example.md`)
rather than as links; the checker only resolves links that point at concepts.

[^source-id]: `raw/<topic>/<file>` — what specifically in this source backs the claim.
