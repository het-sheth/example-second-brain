---
type: concept
title: The capture workflow
description: Journal first, promote later — how notes become pages without becoming a chore.
tags: [meta, getting-started, workflow]
generated: { by: "human:you", at: "2026-07-31T00:00:00Z" }
verified: [{ by: "human:you", at: "2026-07-31T00:00:00Z" }]
stale_after: "2027-07-31"
sources:
  - id: agents-doc
    resource: AGENTS.md
    title: "Schema and conventions (this repo)"
    author: "human:you"
    last_modified: "2026-07-31"
  - id: templates-dir
    resource: wiki/_templates/
    title: "Note templates (this repo)"
    author: "human:you"
    last_modified: "2026-07-31"
---

The failure mode of a personal wiki is not disorganisation, it is friction: if capturing
something costs more than the note is worth in the moment, you stop capturing. So capture and
curation are separated.

## Capture: the journal

`wiki/journal/` is a dated inbox. Notes there are freeform — no required frontmatter, no link
checking, nothing to get right. The checker skips the directory entirely, along with
`wiki/_templates/`.[^agents-doc] Use `wiki/_templates/daily.md` if a prompt helps and ignore
it if it does not.[^templates-dir]

Anything can go here: half-remembered facts, a link you have not read, a question. The
journal is allowed to be wrong, because nothing links to it.

## Promote: the topic page

When something in the journal turns out to matter more than once, it graduates into a topic
page under `wiki/<topic>/`. That is where the rules apply — a `type`, sources, footnotes on
the claims, and links to its neighbours. The full key list is in
[[getting-started/page-anatomy]].

Promotion is where the grounding check happens. Before writing a claim on a topic page, name
its source; if you cannot, either leave the note in the journal or write the page as
`status: draft` and say plainly what is unverified.[^agents-doc]

## Curate: notice what is drifting

`npm run stats` reports orphans (pages nothing links to), deadends (pages that link nowhere),
and the lifecycle spread. Orphans are the useful number — a page nothing points at will not be
found again, so it is either mislinked or should not be a page. Fix it by linking it from a
page that should have mentioned it anyway, not by adding a links dump at the bottom.

Nothing here measures how *useful* a page was to you; that judgement stays manual on
purpose, and the reasoning is in `docs/telemetry-philosophy.md`.

## Revise or retire

Rewriting a page in place is normal — bump the `verified` entry and move on. Replacing a
method wholesale is different: the old page stays, gets `status: deprecated` and a
`superseded_by` pointer, and the new page explains what changed.
[[gardening/composting]] and [[gardening/composting-v2]] are that pair, kept because the
failure recorded on the old page is the reason the new one exists.

Back to [[getting-started/what-is-this]] for the overview.

[^agents-doc]: `AGENTS.md` — reserved directories, the grounding checklist, and the status
    lifecycle.
[^templates-dir]: `wiki/_templates/` — daily, weekly, meeting, and concept scaffolds.
