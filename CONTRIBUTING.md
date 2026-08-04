# Contributing

This file covers contributions to the **template itself** — the checker, the docs, the worked
example. Rules for writing pages into your own brain are a different thing entirely: they live
in `AGENTS.md`, and coding agents load that file automatically.

## Issues

Open a GitHub issue using the **Feature request** template in
`.github/ISSUE_TEMPLATE/feature-request.md`. Describe the friction, not the fix — the awkward
part of your workflow is the part we cannot guess. Reports that this template's own
instructions were unclear or wrong are just as welcome as feature ideas.

## Pull requests

1. Keep the scope small — one problem per PR.
2. Run the gates before opening it:

   ```bash
   npm run check   # must end "0 problems"
   npm test        # the checker's own tests
   npm run stats   # must run clean
   ```

3. Changes to the checker need a test; changes to the conventions need the matching edit in
   `AGENTS.md` and in any doc that states the old behavior.

## Scope

In scope: the validator (`check.mjs`, `lib/`, `scripts/`), the docs, the getting-started and
gardening pages, the templates. Out of scope: anything on the v2 roadmap in the README (those
are cut on purpose, pending evidence), and content rules for *your* wiki — that is what
`AGENTS.md` is for.

One rule binds template content the same way it binds wiki pages: **never invent content**.
Example data must be labelled illustrative, and every claim in a worked-example page must trace
to its `raw/` source.
