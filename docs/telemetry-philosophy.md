# Telemetry philosophy

`npm run stats` reports on the *structure* of the wiki and nothing else. That is a deliberate
limit, and this page explains it so the limit does not get quietly relaxed later.

## What is measured now

Everything `stats` reports can be computed from the files and from git history, with no
instrumentation and no record of your behaviour:

- **Maturity** — how many pages are draft, stable, or deprecated.
- **Connectivity** — orphans (pages with no inbound link), deadends (pages with no outbound
  link), and average links per page.
- **Hygiene** — the broken-link count, taken straight from `check`.
- **Growth** — when pages were added, from git, with bulk imports flagged.

These are all properties of the artifact. They answer "is this wiki coherent" — the question
you can act on by writing a link or retiring a page.

## What is deliberately not measured

Nothing tracks if a page was ever *useful*. There is no read counter, no dwell time, no
"was this helpful" prompt, no logging of what you searched for.

The reason is not squeamishness about data; it is that the available proxies are bad. A page
you open constantly may be one you cannot remember the contents of — a symptom, not a success.
A page opened once may have been the one that mattered most. Optimising a knowledge base
toward opens would push it toward the shape of a feed, which is the opposite of the goal.

Usefulness judgements therefore stay manual: when a page helps or fails to help, you note it,
in the journal or on the page itself. That is slower and lossier than automatic collection,
and it is the right trade for a corpus this size, where you are the only reader and you
already know the answer.

## Obsidian CLI enrichment is opt-in

`npm run stats` is headless by default — files and git, nothing else. It can optionally cross-
check its orphan count against Obsidian's own count and print Obsidian's recent-files list,
via the `obsidian` CLI. This enrichment is **off by default**, set `BRAIN_STATS_OBSIDIAN_CLI=1`
to turn it on.

The reason it defaults off: the `obsidian` CLI reports on whatever vault the Obsidian app
currently has open, not necessarily this repo's `wiki/`. On a fresh clone — or any time Obsidian
happens to have a different vault open — enabling it would print that unrelated vault's real
recent files and a divergence number computed against the wrong vault's orphan count. That is
exactly the kind of instrumentation this page argues against: it would leak content this repo
never asked to measure, from a source that is not this repo. Turn it on only once you have
confirmed Obsidian has this repo's `wiki/` open as the vault.

## The rule for adding telemetry

Automate only what real events prove is needed.

Concretely, before a new metric is added there should be a specific thing that already went
wrong — a page you could not find, a stale claim you acted on, a topic that silently rotted —
and the proposed metric should be one you can state in advance would have caught it. A metric
that sounds interesting but has no incident behind it does not get added. The cost of the
wrong metric is not the code; it is that you start writing for the number.

If a usefulness signal ever does earn its place, the same standard applies to how it is
collected: computed from artifacts you can inspect, stored in the repository, and removable
without breaking anything. Nothing in this repo phones anywhere; `stats` writes to
`.telemetry/` locally and that directory is gitignored.

## Reading the numbers honestly

Orphans and broken links are the two numbers worth reacting to immediately. Link density is
a weak signal — it rises when you write link dumps, which is exactly the behaviour you do not
want. Growth is descriptive, not a target; a week with no new pages is not a failure, and a
bulk-import spike says something arrived, not that anything was learned.
