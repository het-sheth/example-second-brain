import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, cpSync, writeFileSync, rmSync, mkdirSync, symlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localMdLinksIn } from '../check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// --- unit: link extraction via marked tokens --------------------------------

test('localMdLinksIn returns local .md links only', () => {
  assert.deepEqual(localMdLinksIn('see [a](./x.md) and [b](/wiki/t/y.md "T")'), ['./x.md', '/wiki/t/y.md']);
});

test('localMdLinksIn excludes images and external URLs', () => {
  assert.deepEqual(localMdLinksIn('![img](z.md) and [e](https://e.com/x.md)'), []);
});

test('localMdLinksIn ignores links inside fenced code blocks', () => {
  assert.deepEqual(localMdLinksIn('text\n\n```\n[x](./missing.md)\n```\n'), []);
});

test('localMdLinksIn handles parentheses in the destination', () => {
  assert.deepEqual(localMdLinksIn('[x](<./a (b).md>)'), ['./a (b).md']);
});

// --- e2e helpers ------------------------------------------------------------

// A sandbox is SYNTHETIC on purpose: e2e tests must not depend on the repo's real wiki or its
// okf config, or they stop passing in every downstream fork (whose content and config differ).
// Tests exercise DEFAULT behavior unless they opt into a config via setOkf().
function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'okf-'));
  for (const p of ['check.mjs', 'lib']) {
    cpSync(join(ROOT, p), join(dir, p), { recursive: true });
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  delete pkg.okf;
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg, null, 2));
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), 'dir');
  mkdirSync(join(dir, 'wiki/getting-started'), { recursive: true });
  writeFileSync(join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: Hello\ndescription: d\n---\n\nSee [[anchor]].\n');
  writeFileSync(join(dir, 'wiki/getting-started/anchor.md'),
    '---\ntype: concept\ntitle: Anchor\ndescription: d\n---\n\nbody\n');
  writeFileSync(join(dir, 'wiki/getting-started/index.md'), '# Getting started\n');
  return dir;
}
const run = (dir) => spawnSync('node', ['check.mjs'], { cwd: dir, encoding: 'utf8' });
const clean = (dir) => rmSync(dir, { recursive: true, force: true });

// Replace a wiki concept body with `body` (keeps valid frontmatter).
function writeConcept(dir, topicSlug, body) {
  mkdirSync(dirname(join(dir, 'wiki', `${topicSlug}.md`)), { recursive: true });
  writeFileSync(join(dir, 'wiki', `${topicSlug}.md`),
    `---\ntype: concept\ntitle: T\ndescription: d\n---\n\n${body}\n`);
}

// --- e2e: happy path --------------------------------------------------------

test("check passes on this repo's own wiki (with its own okf config)", () => {
  const r = run(ROOT); // in place, read-only — the repo's real content and real config
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /check ok: \d+ concepts, 0 problems/);
});

test('check passes on a minimal synthetic bundle under default config', () => {
  const dir = sandbox();
  const r = run(dir);
  clean(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /check ok: 2 concepts, 0 problems/);
});

test('check exempts _templates/ and journal/ dirs (frontmatter + dangling wikilinks allowed)', () => {
  const dir = sandbox();
  mkdirSync(join(dir, 'wiki/_templates'), { recursive: true });
  // a template legitimately carries example frontmatter and a placeholder wikilink
  writeFileSync(join(dir, 'wiki/_templates/concept.md'),
    '---\ntype: concept\ntitle: "{{title}}"\n---\n\nSee [[does-not-exist-yet]].\n');
  mkdirSync(join(dir, 'wiki/journal'), { recursive: true });
  // a journal note is frontmatter-free and may link to not-yet-written pages
  writeFileSync(join(dir, 'wiki/journal/2026-01-01.md'), '# 2026-01-01\n\n- [[also-dangling]]\n');
  const r = run(dir);
  clean(dir);
  assert.equal(r.status, 0, `expected pass; stdout=${r.stdout} stderr=${r.stderr}`);
  assert.match(r.stdout, /check ok/);
});

// --- e2e: profile negatives -------------------------------------------------

function expectCheckFails(mutate, rx) {
  const dir = sandbox();
  mutate(dir);
  const r = run(dir);
  clean(dir);
  assert.equal(r.status, 1, `expected non-zero exit; stdout=${r.stdout}`);
  assert.match(r.stderr, rx);
}

test('check fails on a broken local link', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: W\ndescription: d\n---\n\nSee [x](./does-not-exist.md).\n'
  ), /broken link/);
});

test('check fails when a reserved file has frontmatter', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/index.md'),
    '---\ntype: topic\n---\n\n# Getting started\n'
  ), /must have no frontmatter/);
});

// SPEC 12: the bundle-root index.md MAY declare okf_version, and is the one index.md where
// frontmatter is permitted at all. Everything else about the reserved-file rule stays as it was.
test('bundle-root index.md may declare only okf_version (SPEC 12)', () => {
  const dir = sandbox();
  writeFileSync(join(dir, 'wiki/index.md'), '---\nokf_version: "0.2"\n---\n\nIntro prose.\n');
  const r = run(dir);
  clean(dir);
  assert.equal(r.status, 0, `expected pass; stdout=${r.stdout} stderr=${r.stderr}`);
  assert.match(r.stdout, /check ok/);
});

test('bundle-root index.md rejects frontmatter keys other than okf_version', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/index.md'),
    '---\nokf_version: "0.2"\ntitle: "nope"\n---\n\nIntro.\n'
  ), /only `okf_version`/);
});

test('a non-root index.md still rejects okf_version frontmatter', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/index.md'),
    '---\nokf_version: "0.2"\n---\n\nIntro.\n'
  ), /must have no frontmatter/);
});

test('check fails on an invalid concept type', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: banana\ntitle: W\ndescription: d\n---\n\nbody\n'
  ), /expected one of/);
});

test('check fails on a missing concept type', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/hello.md'),
    '---\ntitle: W\ndescription: d\n---\n\nbody\n'
  ), /missing required `type`/);
});

test('check fails on a raw file with the wrong type', () => {
  expectCheckFails((dir) => {
    mkdirSync(join(dir, 'raw/getting-started'), { recursive: true });
    writeFileSync(join(dir, 'raw/getting-started/note.md'), '---\ntype: concept\ntitle: n\n---\n\nsrc\n');
  }, /expected type "source"/);
});

// --- e2e: within-wiki wikilinks (re-converged from education-wiki) ----------

test('check fails on a within-wiki wikilink to a non-existent page', () => {
  expectCheckFails(
    (dir) => writeConcept(dir, 'getting-started/hello', 'See [[getting-started/nope]].'),
    /\[\[getting-started\/nope\]\] \(no such page\)/
  );
});

// --- e2e: cross-wiki wikilinks ---------------------------------------------

test('check fails on a malformed wikilink (colon-bearing target — no federation to resolve it into)', () => {
  expectCheckFails(
    (dir) => writeConcept(dir, 'getting-started/hello', 'See [[peer-wiki:bareslug]].'),
    /malformed wikilink/
  );
});

test('check fails on a full cross-wiki wikilink by default (allowCrossWikiLinks off)', () => {
  expectCheckFails(
    (dir) => writeConcept(dir, 'getting-started/hello', 'See [[peer-wiki:topic/slug]].'),
    /malformed wikilink/
  );
});

test('check tolerates [[peer:topic/slug]] when allowCrossWikiLinks is on', () => {
  const dir = sandbox();
  setOkf(dir, { allowCrossWikiLinks: true });
  writeConcept(dir, 'getting-started/hello', 'See [[peer-wiki:topic/slug|Their page]].');
  const r = run(dir);
  clean(dir);
  assert.equal(r.status, 0, `expected pass; stderr=${r.stderr}`);
});

test('check still rejects a bare-slug colon form even when allowCrossWikiLinks is on', () => {
  const dir = sandbox();
  setOkf(dir, { allowCrossWikiLinks: true });
  writeConcept(dir, 'getting-started/hello', 'See [[peer-wiki:bareslug]].');
  const r = run(dir);
  clean(dir);
  assert.equal(r.status, 1, `expected fail; stdout=${r.stdout}`);
  assert.match(r.stderr, /peer and full topic\/slug required/);
});

// --- e2e: configurable reserved filenames ------------------------------------

test('check exempts log.md when okf.reservedFiles adds it', () => {
  const dir = sandbox();
  // by default a frontmatter-free log.md is a concept missing `type` → fails
  writeFileSync(join(dir, 'wiki/getting-started/log.md'), '# Log\n\n- started.\n');
  const r1 = run(dir);
  assert.equal(r1.status, 1, `expected default fail; stdout=${r1.stdout}`);
  assert.match(r1.stderr, /missing required `type`/);
  // with the key set, log.md is reserved: exempt from `type`, but must stay frontmatter-free
  setOkf(dir, { reservedFiles: ['index.md', 'log.md'] });
  const r2 = run(dir);
  assert.equal(r2.status, 0, `expected pass; stderr=${r2.stderr}`);
  writeFileSync(join(dir, 'wiki/getting-started/log.md'), '---\ntype: concept\n---\n\n# Log\n');
  const r3 = run(dir);
  clean(dir);
  assert.equal(r3.status, 1, `expected frontmatter fail; stdout=${r3.stdout}`);
  assert.match(r3.stderr, /must have no frontmatter/);
});

// --- e2e: frontmatter value + supersession violations, wired through check.mjs -------------
// These are unit-tested in test/check-values.test.mjs and test/archival.test.mjs, but the
// wiring from check.mjs into those helpers (topic/key computation, the supersededByMap it
// builds) needs its own e2e coverage so a regression there stays caught.

test('check fails on an empty title value', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: ""\ndescription: d\n---\n\nbody\n'
  ), /`title` is empty/);
});

test('check fails on an unquoted YAML special that parses the title to null', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: #oops\ndescription: d\n---\n\nbody\n'
  ), /parsed as null/);
});

test('check fails on a dangling superseded_by target', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: W\ndescription: d\nstatus: deprecated\nsuperseded_by: gardening/does-not-exist\n---\n\nbody\n'
  ), /no such concept/);
});

test('check fails on a bare-slug superseded_by (full topic\\/slug required)', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: W\ndescription: d\nstatus: deprecated\nsuperseded_by: composting-v2\n---\n\nbody\n'
  ), /topic\/slug/);
});

test('check fails on a page whose superseded_by points at itself', () => {
  expectCheckFails((dir) => writeFileSync(
    join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: W\ndescription: d\nstatus: deprecated\nsuperseded_by: getting-started/hello\n---\n\nbody\n'
  ), /cycle/);
});

test('check fails on a two-page superseded_by cycle', () => {
  expectCheckFails((dir) => {
    writeFileSync(join(dir, 'wiki/getting-started/a.md'),
      '---\ntype: concept\ntitle: A\ndescription: d\nstatus: deprecated\nsuperseded_by: getting-started/b\n---\n\nSuperseded by [[getting-started/b]].\n');
    writeFileSync(join(dir, 'wiki/getting-started/b.md'),
      '---\ntype: concept\ntitle: B\ndescription: d\nstatus: deprecated\nsuperseded_by: getting-started/a\n---\n\nSuperseded by [[getting-started/a]].\n');
  }, /cycle/);
});

// --- e2e: configurable status vocabulary (package.json okf key) --------------

// Merge an `okf` key into the sandbox's package.json.
function setOkf(dir, okf) {
  const pkgPath = join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  writeFileSync(pkgPath, JSON.stringify({ ...pkg, okf }, null, 2));
}

test('check skips archival checks when the vocabulary has no deprecated state', () => {
  const dir = sandbox();
  setOkf(dir, { statusValues: ['stub', 'learning', 'researched', 'solid'] });
  // a dangling superseded_by that WOULD fail under the stock vocabulary
  writeFileSync(join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: W\ndescription: d\nstatus: solid\nsuperseded_by: gardening/does-not-exist\n---\n\nbody\n');
  const r = run(dir);
  clean(dir);
  assert.equal(r.status, 0, `expected pass (archival skipped); stderr=${r.stderr}`);
});

test('check still enforces archival when deprecated is in a custom vocabulary', () => {
  const dir = sandbox();
  setOkf(dir, { statusValues: ['stub', 'solid', 'deprecated'] });
  writeFileSync(join(dir, 'wiki/getting-started/hello.md'),
    '---\ntype: concept\ntitle: W\ndescription: d\nstatus: deprecated\nsuperseded_by: gardening/does-not-exist\n---\n\nbody\n');
  const r = run(dir);
  clean(dir);
  assert.equal(r.status, 1, `expected fail; stdout=${r.stdout}`);
  assert.match(r.stderr, /no such concept/);
});

// --- e2e: nested topic paths (schema is wiki/<topic>/<slug>.md, one level only) -------------

test('check fails on a concept nested more than one level under wiki/<topic>/', () => {
  expectCheckFails((dir) => {
    mkdirSync(join(dir, 'wiki/gardening/soil'), { recursive: true });
    writeFileSync(
      join(dir, 'wiki/gardening/soil/current.md'),
      '---\ntype: concept\ntitle: W\ndescription: d\n---\n\nbody\n'
    );
  }, /nested topic paths are not supported/);
});
