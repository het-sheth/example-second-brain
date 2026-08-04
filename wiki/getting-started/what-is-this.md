---
type: concept
title: What this wiki is
description: A plain-Markdown knowledge base you edit in Obsidian and validate with one script.
tags: [meta, getting-started]
generated: { by: "human:you", at: "2026-07-31T00:00:00Z" }
verified: [{ by: "human:you", at: "2026-07-31T00:00:00Z" }]
stale_after: "2027-07-31"
sources:
  - id: agents-doc
    resource: AGENTS.md
    title: "Schema and conventions (this repo)"
    author: "human:you"
    last_modified: "2026-07-31"
  - id: checker
    resource: check.mjs
    title: "The OKF profile checker (this repo)"
    author: "human:you"
    last_modified: "2026-07-31"
---

This is a personal knowledge base made of ordinary Markdown files. There is no database, no
server, and no build step you are required to run. Every page under `wiki/` is a file you can
open in any editor, and the whole thing survives whatever happens to the tools around it.

Three properties make it more than a folder of notes.

**One concept per file.** A page answers one question and links to its neighbours. That is
what makes the links worth anything — a link to a 4,000-word catch-all page is not a pointer,
it is a shrug.

**Claims are traceable.** Every page lists what it was built from in a `sources:` block, and
each specific claim carries a footnote pointing at one of those sources.[^agents-doc] If you
cannot name where something came from, that is the signal not to write it down yet.

**One command tells you if it is broken.** `npm run check` validates frontmatter, resolves
every internal link, and enforces the archival rules; it never writes anything.[^checker]

Start with [[getting-started/page-anatomy]] to see what a page looks like in full, then
[[getting-started/capture-workflow]] for the loop of getting things into the wiki without
turning it into a chore. The `wiki/gardening/` topic is a complete worked example — read
[[gardening/composting-v2]] to see all of this on a page that is about something real rather
than about the wiki itself.

[^agents-doc]: `AGENTS.md` — the grounding checklist and the frontmatter vocabulary this
    repository enforces.
[^checker]: `check.mjs` — the validator; see the profile table in `AGENTS.md` for the rules
    it applies.
