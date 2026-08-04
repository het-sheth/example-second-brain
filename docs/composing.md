# Composing the wiki with the agent rulebook

These two templates are separate repositories on purpose, and they do different jobs. This wiki
is a **knowledge store**: durable notes about things you have learned, written once and linked
so you can find them again. The companion rulebook —
[example-agent-rules](https://github.com/het-sheth/example-agent-rules) — is a **behavior
layer**: the instruction files that tell each coding agent adapter you have installed (Claude,
Codex, Gemini, and whichever others you add) how to act, assembled into a single `AGENTS.md`
that each agent loads at the start of a session.

The distinction that matters when you are deciding where something goes: the rulebook loads
unconditionally into *every* session, needed or not, so it is expensive and must stay short.
The wiki loads on demand — at the start of any task that needs background, and not otherwise —
so it can be as large as you like; that most setups end up consulting it at the start of most
tasks (see the `_machine.md` pointer below) doesn't change that the load is conditional, not
built into every session the way the rulebook's is. A standing instruction ("never push to
main") belongs in the rulebook. A fact you looked up once and will want again ("the
fungal-to-bacterial ratio a no-dig bed settles at") belongs in the wiki.

## How they reference each other

Neither repo depends on the other; each works alone. They compose through two one-line seams.

**Rulebook to wiki.** Your `_machine.md` has a **Paths** section listing what lives where. Add a
line naming your wiki clone and what it is for — that is what makes an agent consult it instead
of guessing:

```
- `~/my-brain` — personal knowledge wiki. At task start, and whenever a task needs background
  on past decisions, consult it. Navigate by reading its `AGENTS.md` and the relevant
  `wiki/<topic>/<slug>.md`; never grep the whole tree.
```

`_machine.md` is gitignored, so this pointer stays local — which is correct, since the path is
per-machine and the wiki's contents are yours.

**Wiki to rulebook.** This repo's own `AGENTS.md` is the schema for writing pages here, and it
is an instance of exactly the pattern the rulebook template describes: a repository-local agent
doc that overrides the global rules where they conflict. That is layer 3 of the rulebook's read
order. You do not have to wire anything up for this to work — an agent that has loaded the
global rulebook and then opens this repo reads this repo's `AGENTS.md` and follows it here.

## Sequencing a new setup

**Rulebook first.** Both orders work, but installing the rulebook first is less work overall,
for one reason: the rulebook is what makes an agent read a repo's `AGENTS.md` before it starts
searching. Set it up first and every subsequent session — including the ones where you are
filling in the wiki — already behaves the way you want. Do it the other way and you spend the
early wiki sessions re-explaining conventions that the rulebook would have stated once.

1. **Clone and install the rulebook.** `cp _machine.example.md _machine.md`, edit it for this
   machine, run `./install.sh --dry-run`, then `./install.sh`. Confirm with `./install.sh check`.
2. **Write two or three real rules** into `_global.md` — the off-limits list and your git
   conventions are the ones that pay for themselves immediately — and run `bash assemble.sh`.
3. **Clone this wiki** and run the quickstart in its README:
   `npm ci && npm run check && npm test && npm run stats`. Four passing commands mean the
   tooling works and everything left is content.
4. **Add the Paths pointer** to `_machine.md` naming the wiki clone, then `bash assemble.sh`
   again. From here on, agents know the wiki exists and how to navigate it.
5. **Write one real page** in the wiki and run `npm run check`. Now the loop is closed: the
   rulebook says to consult the wiki, and the wiki has something in it worth consulting.

If you already have a wiki and are adding the rulebook later, the only change to the above is
that step 4 becomes the first thing you do after installing.

## Keeping the seam honest

The failure mode is drift in one direction: standing instructions accumulating in wiki pages,
where they are never loaded, or reference material accumulating in `_global.md`, where it is
loaded on every task and paid for even when it is irrelevant. Two habits prevent it.

When you find yourself correcting an agent on the same thing twice, that is a rulebook edit, not
a wiki page — the rulebook's own "Living instructions" section says so. When you find yourself
looking something up twice, that is a wiki page, not a rule. `docs/layered-rules.md` in the
rulebook covers the harder version of the same question: which of the rulebook's own layers a
given rule belongs in.
