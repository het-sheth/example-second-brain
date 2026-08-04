# Schema and conventions

The canonical doc for anyone — human or agent — writing into this wiki. It describes an
**OKF v0.2 profile**: Markdown under `wiki/` is the source of truth, and `npm run check`
validates it. Nothing here generates a site; this repository is check-only.

## Layout

- `wiki/<topic>/<slug>.md` — concept pages, one concept per file, kebab-case slugs.
- `wiki/journal/` — the dated capture inbox. Freeform, exempt from every rule below.
- `wiki/_templates/` — note scaffolding. Also exempt (templates carry example frontmatter).
- `raw/` — immutable source material. Read it, cite it, never rewrite it. Files here need
  `type: source`.
- `docs/` — prose about the repository itself, not knowledge pages. Not checked.

There is no `topics.json` and no `log.md`: topics are simply the directories that exist, and
history lives in git. If you find a reference to either, it is from an older version.

## Frontmatter

Only `type` is required. Everything else is optional and earns its place.

```yaml
---
type: concept                       # concept | pattern | worked-example
title: "Composting: layered hot pile"
description: "One sentence saying what this page answers."
tags: [gardening, soil]
status: draft                       # draft | stable | deprecated; absent means stable
generated: { by: "human:you", at: "2026-07-31T00:00:00Z" }
verified: [{ by: "human:you", at: "2026-07-31T00:00:00Z" }]
stale_after: "2027-07-31"
sources:
  - id: pile-log-2026
    resource: raw/gardening/2026-compost-log.md
    title: "Compost pile log, 2026 season"
    author: "human:you"
    last_modified: "2026-07-02"
---
```

`generated`, `verified`, and `stale_after` are the trust family: who made it, who last
confirmed it, and when to stop believing it unread. `verified` is a list because a page can be
re-confirmed many times; the last entry is the live one.

There is no `timestamp:` key in this schema — `generated.at` and `verified[].at` replaced it.

**Quote YAML specials.** `check` rejects a `title` or `description` that parses to anything
other than a string. An unquoted `#` starts a comment and eats the rest of the value, leaving
`null`; an unquoted `:` or `[` misparses the same way. The same trap bites actor ids inside
flow maps, so write `by: "human:you"`, not `by: human:you`.

## Grounding: the rule and the pre-write checklist

**Never invent content.** A page records what was in a source or what you observed and wrote
down. This is the rule the whole thing rests on — a knowledge base you cannot trust is worse
than no knowledge base, because you will act on it.

Before writing any claim onto a topic page, in order:

1. **Name the source.** A file in `raw/`, a URL, a document, or your own dated observation.
   No name, no claim.
2. **Add it to `sources:`** with an `id`, `resource`, `title`, `author`, and `last_modified`.
3. **Footnote the claim** — a marker like `[^pile-log-2026]` whose id matches the `sources:`
   entry you just added, plus a footnote definition saying what specifically in the source
   backs it (see `wiki/gardening/composting-v2.md` for a real worked example). Per claim, not
   per page — a page-level "sources" gesture does not let a reader check anything.
4. **Mark what you did not verify.** Third-party or unconfirmed material stays labelled as
   such inline; an impression is written as an impression.
5. **If a step fails, do not write the page.** Leave the material in `wiki/journal/`, or ship
   it as `status: draft` with the gap stated in the prose.

Do not use a `# Citations` heading; footnotes replaced it.

## Status lifecycle

`draft → stable → deprecated`, in the `status` key. **Absent means stable** — most pages carry
no `status` at all, and `stats` counts them as stable.

- `draft` — written down but not yet trustworthy; say in the body what is missing.
- `stable` — believed correct as of the latest `verified` entry.
- `deprecated` — superseded, kept for the record. See below.

When a page graduates from draft is a judgement call and this repository does not automate it.

## Archival: superseding a page

When a page is replaced rather than corrected, keep it. The old page records why the new
approach exists, and deleting it makes the replacement look arbitrary.

On the **old** page:

1. `status: deprecated`
2. `superseded_by: <topic>/<slug>` — the **full two-segment form**. A bare slug fails check,
   because the target would be ambiguous.
3. The body opens with the line `Superseded by [[<topic>/<slug>]].`

`check` verifies that `superseded_by` is well-formed and that the target concept exists, so a
dangling supersession cannot merge. The body line is convention rather than an enforced rule,
but write it anyway: it is what a reader sees, and the frontmatter is not.

`wiki/gardening/composting.md` and `wiki/gardening/composting-v2.md` are the shipped worked
pair. Correcting a page in place is *not* supersession — just edit it and add a `verified`
entry.

## Linking

Two forms, both resolved by `check`:

- Wikilinks — `[[topic/slug]]`, or `[[slug]]` for a page in the current topic.
- Markdown links to a repo-root path — `[Label](/wiki/topic/slug.md)` — or a relative one
  (`[Label](./slug.md)`).

Both must resolve to an existing concept, or check fails. Anything outside `wiki/` —
`raw/` material, `docs/`, scripts — is referenced as inline code or via `resource:` in
`sources:`, never as a link.

**Link as you write, not afterwards.** A link belongs in the sentence that needed it. Sections
of bare links at the bottom of a page inflate the connectivity numbers without helping anyone
find anything.

`npm run stats` makes the failure visible: **orphans** are pages nothing links to, and they
are effectively lost — they will not turn up when you are looking for them later. Treat a
non-zero orphan count as a defect. Fix it by linking the page from wherever it should already
have been mentioned; if no such page exists, the orphan probably belongs in an existing page
rather than in its own file. **Deadends** (no outgoing links) are softer — a genuinely
self-contained page is fine.

## What `check` enforces

| Path | Rule |
|---|---|
| `wiki/<topic>/<slug>.md` | `type` is `concept`, `pattern`, or `worked-example` |
| `raw/**/*.md` | `type: source` |
| `wiki/**/index.md` | reserved — no frontmatter |
| `wiki/journal/`, `wiki/_templates/` | exempt from all of the above |

It also fails on: a `title`/`description` that did not parse as a string, a malformed or
dangling `superseded_by`, a body link that does not resolve to a concept, and a malformed
wikilink. It never writes anything.

## Commands

- `npm run check` — validate. The everyday gate; run it before every commit.
- `npm test` — the checker's own unit and integration tests.
- `npm run stats` — structural health snapshot (maturity, orphans, hygiene, growth).

That is the whole script surface. Do not add build or publish steps here without reading
`docs/telemetry-philosophy.md` and `README.md` first.
