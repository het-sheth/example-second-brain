# example-second-brain

A starter kit for a personal knowledge wiki that is just Markdown files: you edit it in
Obsidian, one script tells you when it is broken, and nothing else is required. It ships with
a complete worked example so you can see the conventions doing their job before you adopt them.

## Read these in order

1. **This README** — what the repo is, how to run it, how it is laid out.
2. **`AGENTS.md`** — the schema and conventions. The canonical rules for writing a page;
   binding on humans and coding agents alike.
3. **`wiki/getting-started/`** — the same ideas as wiki pages: what this is, what a page looks
   like, and the capture workflow.
4. **`wiki/gardening/`** — the worked example. Five complete pages, cross-linked and sourced
   against `raw/gardening/` (illustrative example data, labelled as such in each source file),
   including one superseded pair showing how retirement works. The *structure* is the real
   thing; the compost is not.
5. **`docs/telemetry-philosophy.md`** — why `stats` measures structure and deliberately does
   not measure how useful you found a page.

If you only read two, read `AGENTS.md` and the gardening topic.

## Quickstart

Fifteen minutes, end to end, assuming Node 20+ and git.

```bash
git clone https://github.com/het-sheth/example-second-brain my-brain && cd my-brain
npm ci                 # install exactly the locked deps (never `npm install`)
npm run check          # -> "check ok: 8 concepts, 0 problems"
npm test               # the checker's own tests
npm run stats          # structural health snapshot
```

If those four commands pass, the tooling is working and everything left is content. Then:

1. **Point Obsidian at `wiki/`** (see below) and read `wiki/getting-started/what-is-this.md`
   inside the editor you will actually use.
2. **Write one real page.** Copy `wiki/_templates/concept.md` into a new topic directory —
   `wiki/<your-topic>/<slug>.md` — fill in the frontmatter, and link it from somewhere.
3. **Run `npm run check` again.** Broken links and bad frontmatter fail loudly and name the
   file; fix and rerun.
4. **Delete or keep the gardening topic.** It is example content. Deleting it will orphan the
   getting-started pages' links into it, so remove those links in the same commit — `check`
   will tell you exactly which ones.

## Obsidian is the UI

There is no generated site and no viewer to install. Open Obsidian, choose **Open folder as
vault**, and select the `wiki/` directory — not the repository root, so scripts and tests stay
out of your vault.

What you get:

- **The property panel** renders frontmatter as editable fields, so `status`, `stale_after`,
  and `superseded_by` are visible and changeable without hand-editing YAML. Open
  `wiki/gardening/composting.md` to see a deprecated page: `status: deprecated` and its
  `superseded_by` pointer sit right at the top.
- **Wikilinks and backlinks** work natively — `[[topic/slug]]` is Obsidian's own syntax, and
  the backlinks pane shows the inbound links that `npm run stats` counts.
- **The graph view** shows orphans as unconnected dots. It is the same information `stats`
  prints, in a form that is easier to skim.
- **Templates** live in `wiki/_templates/`; point Obsidian's Templates plugin at that folder
  and `{{title}}` / `{{date}}` fill themselves in.

Obsidian is a convenience, not a dependency. The repository is plain Markdown and the checker
is headless, so any editor works and CI needs nothing installed.

## Scripts

| Command | What it does |
|---|---|
| `npm run check` | Validates every page against the OKF profile in `AGENTS.md` — frontmatter types, title/description values that parse as non-empty strings, resolvable links and wikilinks, well-formed and non-dangling `superseded_by`. Read-only; exits non-zero and names each problem. This is the gate to run before every commit. |
| `npm test` | Runs the checker's own test suite with `node --test` — the pure helpers in `lib/` plus integration tests that run `check` and `stats` against the shipped content. |
| `npm run stats` | Prints a structural health snapshot: maturity by lifecycle status, orphans and deadends, broken-link count, and growth from git history. Writes `.telemetry/metrics.json` (gitignored). `-- --snapshot` appends a history row; `-- --dashboard` writes a Markdown summary into `wiki/journal/`. |
| `npm run viz` | Renders the wiki as an interactive link graph. Exports a link-normalized copy of the concept pages to `build/viz-bundle/` (see below), then invokes the Google OKF reference visualizer to write a self-contained `build/viz.html`. Everything runs locally; nothing leaves the machine. |
| `npm run viz:export` | Just the export half of `viz`, for feeding the bundle to other OKF tooling. |

### The graph view (`npm run viz`)

The [knowledge-catalog](https://github.com/GoogleCloudPlatform/knowledge-catalog) repo ships a
reference visualizer (`okf/src/reference_agent`) that renders an OKF bundle as an interactive
Cytoscape graph — one node per concept, one edge per link. It only follows plain relative
Markdown links, so `viz:export` first writes a derived copy of `wiki/` with wikilinks rewritten
to relative links, repo-absolute `/wiki/...` links made relative, and cross-wiki links masked to
their label text. The bundle and the HTML land under `build/` (gitignored); the journal and
templates are never exported.

```bash
# one-time setup (needs Python >= 3.11)
git clone https://github.com/GoogleCloudPlatform/knowledge-catalog ~/clones/knowledge-catalog
cd ~/clones/knowledge-catalog/okf && python3 -m venv .venv && .venv/bin/pip install -e .

# then, from this repo
npm run viz          # -> build/viz.html; open it in any browser
```

If the tooling lives elsewhere, set `OKF_VIZ_PY` to a python that can `import reference_agent`.

## Downstream configuration (`okf` in package.json)

A fork whose conventions differ from this template's defaults can override them declaratively
instead of patching the scripts. All keys are optional; omitting them all reproduces v1.0.0
behavior exactly.

```json
"okf": {
  "statusValues": ["draft", "stable", "deprecated"],
  "statusDefault": "stable",
  "reservedFiles": ["index.md"],
  "allowCrossWikiLinks": false
}
```

- **`statusValues`** — the lifecycle vocabulary `stats` tallies. A fork tracking personal
  maturity might use `["stub", "learning", "researched", "solid"]`.
- **`statusDefault`** — what an *absent* `status:` key means. Defaults to `"stable"` when the
  vocabulary contains it (the v0.2 rule), otherwise `null`, which counts absent pages as
  `unknown`. Archival checks (`superseded_by` well-formedness and cycle detection) run only
  when the vocabulary contains `deprecated`; without that state there is no archival lifecycle
  and the checks are skipped.
- **`reservedFiles`** — filenames exempt from concept rules (frontmatter-free, unchecked).
  Add `"log.md"` if your topics keep chronological logs.
- **`allowCrossWikiLinks`** — tolerate `[[peer:topic/slug]]` wikilinks as *masked* links (the
  label renders; nothing resolves) instead of failing them as malformed. For forks whose pages
  also live in a federated multi-wiki setup; this repo alone never resolves them.

## Structure

```
.github/ISSUE_TEMPLATE/
  feature-request.md      what to file when the template falls short
.gitignore                site/, .telemetry/, node_modules/, and other generated/local paths
AGENTS.md                 the schema and conventions — canonical
CONTRIBUTING.md           how to contribute to the template itself (issues, PRs, gates)
README.md                 this file
check.mjs                 the validator (npm run check)
docs/
  composing.md            how this wiki and the agent rulebook fit together
  telemetry-philosophy.md what stats measures, and what it refuses to
lib/
  okf.mjs                 pure profile helpers: types, links, wikilinks, supersession
  stats.mjs               pure metric functions: maturity, connectivity, growth
package.json              the three npm scripts, and the two pinned dependencies
package-lock.json         exact locked dependency versions (npm ci reads this, never npm install)
scripts/
  stats.mjs               the health snapshot (npm run stats)
test/                     node --test suites for the above
raw/                      immutable source material you cite (this template ships one topic:
                          raw/gardening/, the sources behind the worked example)
wiki/
  _templates/             concept, daily, weekly, meeting scaffolds
  journal/                dated capture inbox (empty; .gitkeep)
  getting-started/        what-is-this, page-anatomy, capture-workflow
  gardening/              worked example: composting, composting-v2, mulching,
                          soil-testing, raised-beds
```

`wiki/journal/` and `wiki/_templates/` are exempt from the checker's rules entirely. Elsewhere
under `wiki/`, a reserved filename (`index.md`, wherever it appears) is exempt from the
frontmatter and `type` rules; every other file is a concept page and is fully checked.

## Staying current with the template

This repo is meant to be forked and diverge. That makes it easy to lose track of which version
you started from, so record it once, at the start:

```bash
git log -1 --format=%H > .template-sha     # the template commit you forked
git add .template-sha && git commit -m "chore: record template provenance"
```

To pull later improvements into a fork that has already diverged, keep the template as a
second remote and merge deliberately rather than pulling blind:

```bash
git remote add template <template-repo-url>
git fetch template
git log --oneline $(cat .template-sha)..template/main    # what changed since you forked
git diff $(cat .template-sha)..template/main -- check.mjs lib/ scripts/ test/
git merge template/main                                  # then resolve, then update .template-sha
```

Two things make this survivable. Infrastructure (`check.mjs`, `lib/`, `scripts/`, `test/`) is
the part worth taking upgrades on, and it is deliberately separate from content. Content
(`wiki/`, `raw/`) is yours — expect to take none of it, and resolve those conflicts by keeping
your side. After a successful merge, rewrite `.template-sha` with the new template commit and
run `npm run check && npm test`.

## Related: the agent rulebook

This wiki pairs with [example-agent-rules](https://github.com/het-sheth/example-agent-rules), a
companion template for the instruction files that tell coding agents how to behave in your
repositories — the conventions this repo's `AGENTS.md` is an instance of. Clone the two side by
side and read **`docs/composing.md`**: it covers what belongs in which repo, the two one-line
pointers that join them, and why installing the rulebook first is the cheaper order.

## Roadmap for v2

Cut from v1 on purpose, each because it needs evidence this repo does not have yet:

- **Lifecycle graduation triggers** — automatic promotion from `draft` to `stable` (say, on
  age plus a `verified` entry). Held back because the right trigger is unknown and a wrong one
  would mark unverified pages trustworthy.
- **Usefulness-eval harness** — a repeatable way to ask if the wiki actually answered real
  questions, as opposed to merely being structurally tidy. See
  `docs/telemetry-philosophy.md` for why the naive version of this is worse than nothing.
- **Journal auto-drafting** — pre-filling `wiki/journal/<date>.md` from sources you already
  keep, so capture cost approaches zero. Blocked on the same grounding rule as everything
  else: an auto-drafted note must be source-tagged line by line or it is a fabrication engine.
- **Optional site-generation add-on** — a separate, opt-in renderer producing static HTML from
  the same Markdown. Deliberately *not* in v1: the moment a build step exists, the generated
  output starts being treated as the artifact, and Markdown stops being canonical.

## Something missing?

Open a GitHub issue using the **Feature request** template in
`.github/ISSUE_TEMPLATE/feature-request.md`. Describing the friction is more useful than
proposing the fix — the awkward part of your workflow is the part we cannot guess. Reports
that this template's own instructions were unclear or wrong are just as welcome as feature
ideas.

Want to change the template itself? `CONTRIBUTING.md` covers human contributions — issues,
pull requests, and the gates to run. Rules for writing into your own brain live in
`AGENTS.md`; agents load it automatically.
