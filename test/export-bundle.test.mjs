import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transformForViz, exportBundle } from '../scripts/export-bundle.mjs';

const keys = new Set(['gardening/composting', 'gardening/mulching', 'tools/spade']);
const opts = { topic: 'gardening', conceptKeys: keys };

// --- pure transform -----------------------------------------------------------

test('bare wikilink to an existing same-topic concept becomes a relative link', () => {
  assert.equal(transformForViz('See [[mulching]].', opts), 'See [mulching](./mulching.md).');
});

test('topic/slug wikilink crosses topics with ../', () => {
  assert.equal(transformForViz('See [[tools/spade|the spade]].', opts),
    'See [the spade](../tools/spade.md).');
});

test('wikilink to a missing target is byte-preserved', () => {
  assert.equal(transformForViz('See [[nope]] and [[t/nope]].', opts),
    'See [[nope]] and [[t/nope]].');
});

test('cross-wiki wikilink is masked to its label (or a placeholder)', () => {
  assert.equal(transformForViz('See [[peer:topic/slug|Their page]] and [[peer:topic/slug]].', opts),
    'See Their page and (linked page).');
});

test('repo-absolute /wiki/ link becomes relative; unknown targets stay put', () => {
  assert.equal(transformForViz('[a](/wiki/tools/spade.md) [b](/wiki/tools/spade.md#top) [c](/wiki/x/y.md)', opts),
    '[a](../tools/spade.md) [b](../tools/spade.md#top) [c](/wiki/x/y.md)');
});

test('links inside fenced code blocks and inline code spans are byte-preserved', () => {
  const md = 'a [[mulching]]\n\n```md\n[[mulching]] [x](/wiki/tools/spade.md)\n```\n\nand `[[mulching]]` end';
  assert.equal(transformForViz(md, opts),
    'a [mulching](./mulching.md)\n\n```md\n[[mulching]] [x](/wiki/tools/spade.md)\n```\n\nand `[[mulching]]` end');
});

test('plain prose, relative links, and external links pass through unchanged', () => {
  const md = 'x [a](./mulching.md) [e](https://e.com) ![i](img.png)\n';
  assert.equal(transformForViz(md, opts), md);
});

// --- exportBundle e2e over a synthetic wiki ------------------------------------

test('exportBundle writes only concepts, transformed, skipping reserved files and dirs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'okf-viz-'));
  mkdirSync(join(dir, 'wiki/gardening'), { recursive: true });
  mkdirSync(join(dir, 'wiki/journal'), { recursive: true });
  writeFileSync(join(dir, 'wiki/gardening/a.md'),
    '---\ntype: concept\ntitle: A\ndescription: d\n---\n\nSee [[b]].\n');
  writeFileSync(join(dir, 'wiki/gardening/b.md'),
    '---\ntype: concept\ntitle: B\ndescription: d\n---\n\nbody\n');
  writeFileSync(join(dir, 'wiki/gardening/index.md'), '# topic intro\n');
  writeFileSync(join(dir, 'wiki/journal/2026-01-01.md'), '- [[dangling]]\n');
  const { count, outDir } = exportBundle(dir);
  assert.equal(count, 2);
  assert.match(readFileSync(join(outDir, 'gardening/a.md'), 'utf8'), /\[b\]\(\.\/b\.md\)/);
  assert.equal(existsSync(join(outDir, 'gardening/index.md')), false);
  assert.equal(existsSync(join(outDir, 'journal')), false);
  rmSync(dir, { recursive: true, force: true });
});
