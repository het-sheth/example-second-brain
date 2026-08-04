---
type: concept
title: Anatomy of a page
description: Every frontmatter key, what it is for, and which ones the checker enforces.
tags: [meta, getting-started, schema]
generated: { by: "human:you", at: "2026-07-31T00:00:00Z" }
verified: [{ by: "human:you", at: "2026-07-31T00:00:00Z" }]
stale_after: "2027-07-31"
sources:
  - id: agents-doc
    resource: AGENTS.md
    title: "Schema and conventions (this repo)"
    author: "human:you"
    last_modified: "2026-07-31"
  - id: template
    resource: wiki/_templates/concept.md
    title: "Concept note template (this repo)"
    author: "human:you"
    last_modified: "2026-07-31"
---

A page is frontmatter plus prose. `wiki/_templates/concept.md` is the copyable version of
everything below; this page explains why each key exists.[^template]

## The one key the checker requires

`type` — `concept`, `pattern`, or `worked-example`. Nothing else is mandatory, which is
deliberate: a note you can capture in ten seconds is a note you will actually
capture.[^agents-doc]

## The trust family

Three keys together answer "should I believe this page today":

- `generated: { by, at }` — who or what produced the page and when. Quote actor ids like
  `"human:you"`; an unquoted colon inside a flow map is a YAML trap.
- `verified: [{ by, at }]` — a list, because a page can be re-checked many times. The last
  entry is the one that matters.
- `stale_after` — the date after which you should stop trusting the page without re-reading
  it. A near-term date is a promise to yourself, not a failure.

[[gardening/raised-beds]] is the honest case: it carries a deliberately near `stale_after`
because the thing it describes is mid-change.

## Sourcing

`sources:` is a list of entries with `id`, `resource`, `title`, `author`, and
`last_modified`. Each `id` is referenced from the body as a footnote whose marker matches it —
`[^pile-log-2026]` for a `sources:` entry with `id: pile-log-2026` — so a reader can go from one
sentence to the exact thing it came from. [[gardening/composting-v2]] is the worked example.
There is no `# Citations` heading and no `timestamp:` key; both belong to an older version of
this schema.[^agents-doc]

## Lifecycle

`status` is `draft`, `stable`, or `deprecated`, and an absent `status` means stable. That
default is why most pages here carry no `status` at all. A deprecated page also carries
`superseded_by: <topic>/<slug>` in full two-segment form and a body line naming its
replacement — [Composting: cold pile method](/wiki/gardening/composting.md) is the worked
example, and the checker fails if its replacement does not exist.[^agents-doc]

## Linking

Internal links are wikilinks — a double-bracketed `topic/slug`, or a bare slug for a page in
the same topic, as in [[gardening/mulching]] — or ordinary Markdown links to a repo-root path
like the one above. Both forms are checked, but with one asymmetry worth knowing: Markdown
links are walked as parsed tokens, so a `.md` path inside a code span or fenced block is NOT
checked and an illustrative, unresolvable example belongs there. Wikilinks are scanned from
the raw text, so a double-bracketed target is validated even inside code — write an
illustrative wikilink as plain inline code (`topic/slug`) without the brackets, exactly as
this sentence does. Files outside
`wiki/` are referenced as inline code (`docs/telemetry-philosophy.md`), never as links, because
the checker only resolves links that point at concepts.

Next: [[getting-started/capture-workflow]] for how pages get written in the first place, or
[[gardening/soil-testing]] for a page that uses all of this at once. The overview is in
[[getting-started/what-is-this]].

[^template]: `wiki/_templates/concept.md` — the template carrying this frontmatter in
    copyable form.
[^agents-doc]: `AGENTS.md` — the enforced profile: required `type`, the status lifecycle, the
    archival contract, and the grounding checklist.
