import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeMaturity, computeConnectivity, computeGrowth } from '../lib/stats.mjs';
import { parseCheckProblems, reconcileOrphans } from '../lib/stats.mjs';

// status is left absent (undefined) by default — matching a page with no `status:` key;
// pass status: null explicitly to model a malformed empty `status:` in frontmatter.
const rec = (key, over = {}) => ({
  key, topic: key.split('/')[0], repoRel: `wiki/${key}.md`,
  outLinks: [], addedDate: null, ...over,
});

test('computeMaturity tallies status, defaulting absent to stable (v0.2 lifecycle vocabulary)', () => {
  const r = [rec('t/a', { status: 'draft' }), rec('t/b', { status: 'deprecated' }),
    rec('t/c', { status: 'weird' }), rec('t/d'), rec('t/e', { status: null })];
  const m = computeMaturity(r);
  assert.equal(m.total, 5);
  assert.equal(m.byStatus.draft, 1);
  assert.equal(m.byStatus.deprecated, 1);
  assert.equal(m.byStatus.unknown, 2);  // the unrecognized string 'weird' AND explicit null —
                                        // an empty `status:` key is malformed, not absent
  assert.equal(m.byStatus.stable, 1);   // only truly absent (undefined) defaults to stable
});

test('computeMaturity honors a configured vocabulary with no silent default', () => {
  // The downstream personal-maturity vocabulary: stub/learning/researched/solid, absent=unknown.
  const opts = { statusValues: ['stub', 'learning', 'researched', 'solid'], statusDefault: null };
  const r = [rec('t/a', { status: 'stub' }), rec('t/b', { status: 'solid' }),
    rec('t/c', { status: 'stable' }), rec('t/d')];
  const m = computeMaturity(r, opts);
  assert.deepEqual(m.byStatus, { stub: 1, learning: 0, researched: 0, solid: 1, unknown: 2 });
});

test('computeMaturity honors a configured non-stable default for absent status', () => {
  const m = computeMaturity([rec('t/d')], { statusValues: ['a', 'b'], statusDefault: 'a' });
  assert.deepEqual(m.byStatus, { a: 1, b: 0, unknown: 0 });
});

test('computeConnectivity finds orphans, deadends, and density', () => {
  const r = [
    rec('t/a', { outLinks: ['t/b', 't/b', 't/missing'] }), // dupes collapse; missing ignored
    rec('t/b', { outLinks: [] }),                           // deadend; has inbound from a
    rec('t/c', { outLinks: ['t/a'] }),                      // orphan (nothing links to c)
  ];
  const c = computeConnectivity(r);
  assert.deepEqual(c.orphans, ['t/c']);   // inbound: a=1(from c), b=1(from a), c=0
  assert.deepEqual(c.deadends, ['t/b']);  // only b has no existing-target outlinks
  assert.equal(c.linkDensity, 0.67);      // links a→b, c→a = 2 over 3 notes
});

test('computeGrowth groups by date, flags bulk days, counts undated', () => {
  const r = [
    rec('t/a', { addedDate: '2026-07-06' }), rec('t/b', { addedDate: '2026-07-06' }),
    rec('t/c', { addedDate: '2026-07-06' }), rec('t/d', { addedDate: '2026-07-06' }),
    rec('t/e', { addedDate: '2026-07-06' }),  // 5 on 07-06 → bulk (threshold 5)
    rec('g/f', { addedDate: '2026-07-13' }),  // 1 on 07-13
    rec('t/x'),                               // undated
  ];
  const g = computeGrowth(r);
  assert.equal(g.total, 6);
  assert.equal(g.undated, 1);
  assert.deepEqual(g.byDate[0], { date: '2026-07-06', count: 5, bulk: true });
  assert.deepEqual(g.byDate[1], { date: '2026-07-13', count: 1, bulk: false });
  assert.equal(g.byTopic.t, 5);
});

test('parseCheckProblems reads the problem count from check output', () => {
  assert.equal(parseCheckProblems('check ok: 225 concepts, 0 problems'), 0);
  assert.equal(parseCheckProblems('OKF check problems:\n  wiki/a.md -> bad\n  wiki/b.md -> bad'), 2);
  assert.equal(parseCheckProblems('unexpected output'), 0);
});

test('reconcileOrphans reports divergence, filesystem authoritative', () => {
  assert.equal(reconcileOrphans(3, 3), null);           // agree → no message
  assert.match(reconcileOrphans(3, 5), /fs=3 obsidian=5/); // disagree → message
  assert.match(reconcileOrphans(3, 5), /filesystem authoritative/i);
  assert.equal(reconcileOrphans(3, NaN), null);         // unparseable obsidian value → ignore
});
