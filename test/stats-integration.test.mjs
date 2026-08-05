import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { collectRecords, cliEnrich } from '../scripts/stats.mjs';
import { parseCheckProblems } from '../lib/stats.mjs';
import { loadOkfConfig } from '../lib/config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// A fake checker script for exercising checkHygiene()'s status+output matching (T1.4).
function fakeChecker(body) {
  const dir = mkdtempSync(join(tmpdir(), 'fake-checker-'));
  const path = join(dir, 'checker.mjs');
  writeFileSync(path, body);
  return { path, clean: () => rmSync(dir, { recursive: true, force: true }) };
}

test('collectRecords parity: concept count matches `check`, and the wiki is clean', () => {
  const check = spawnSync('node', [join(ROOT, 'check.mjs')], { encoding: 'utf8' });
  const combined = (check.stdout || '') + '\n' + (check.stderr || '');
  const m = /check ok: (\d+) concepts/.exec(combined);
  assert.ok(m, `expected a clean check; got: ${combined}`);
  assert.equal(collectRecords().length, Number(m[1])); // adapter's concept set == check's concept count
  assert.equal(parseCheckProblems(combined), 0);        // wiki currently clean
});

test('collectRecords maps frontmatter status end-to-end per the configured default', () => {
  // Exercises the real scripts/stats.mjs mapping against whatever wiki and okf config THIS
  // repo has (so the test also holds in downstream forks): a page with a `status:` key keeps
  // its value; a page without one takes the configured default (undefined when there is none).
  const cfg = loadOkfConfig(ROOT);
  const recs = collectRecords();
  assert.ok(recs.length > 0, 'expected at least one collected concept');
  for (const r of recs.slice(0, 25)) {
    const { data } = matter(readFileSync(join(ROOT, r.repoRel), 'utf8'));
    const expected = 'status' in data ? data.status : cfg.statusDefault ?? undefined;
    assert.equal(r.status, expected, r.key);
  }
});

test('stats refuses to report health when the checker path does not exist', () => {
  const res = spawnSync('node', [join(ROOT, 'scripts', 'stats.mjs')], {
    encoding: 'utf8',
    env: { ...process.env, CHECK_MJS_PATH: join(ROOT, 'does-not-exist.mjs') },
  });
  assert.equal(res.status, 1, `expected exit 1; stdout=${res.stdout} stderr=${res.stderr}`);
  assert.match(res.stderr, /refusing to report health/);
});

// T1.4: the hard-fail gate must key off exit status too, not just a substring match anywhere
// in the combined output — otherwise a checker that lies about its own result gets believed.

test('stats refuses a checker that exits 0 but prints a non-numeric "check ok"', () => {
  const fc = fakeChecker("console.log('check ok: unavailable'); process.exit(0);\n");
  const res = spawnSync('node', [join(ROOT, 'scripts', 'stats.mjs')], {
    encoding: 'utf8',
    env: { ...process.env, CHECK_MJS_PATH: fc.path },
  });
  fc.clean();
  assert.equal(res.status, 1, `expected exit 1; stdout=${res.stdout} stderr=${res.stderr}`);
  assert.match(res.stderr, /refusing to report health/);
});

test('stats refuses a checker whose exit status contradicts its own clean message', () => {
  const fc = fakeChecker("console.log('check ok: 5 concepts, 0 problems'); process.exit(1);\n");
  const res = spawnSync('node', [join(ROOT, 'scripts', 'stats.mjs')], {
    encoding: 'utf8',
    env: { ...process.env, CHECK_MJS_PATH: fc.path },
  });
  fc.clean();
  assert.equal(res.status, 1, `expected exit 1; stdout=${res.stdout} stderr=${res.stderr}`);
  assert.match(res.stderr, /refusing to report health/);
});

test('stats refuses a dirty checker whose output parses to zero problems (header-only)', () => {
  const fc = fakeChecker("console.log('OKF check problems:'); process.exit(1);\n");
  const res = spawnSync('node', [join(ROOT, 'scripts', 'stats.mjs')], {
    encoding: 'utf8',
    env: { ...process.env, CHECK_MJS_PATH: fc.path },
  });
  fc.clean();
  assert.equal(res.status, 1, `expected exit 1; stdout=${res.stdout} stderr=${res.stderr}`);
  assert.match(res.stderr, /refusing to report health/);
});

// T9.F1: the Obsidian CLI enrichment leaked the *currently open* vault's real content on a
// fresh clone (unrelated recents, bogus divergence). It is opt-in now; default off.

test('cliEnrich is a no-op by default, without even attempting to shell out', () => {
  delete process.env.BRAIN_STATS_OBSIDIAN_CLI;
  assert.equal(cliEnrich({ orphans: [] }), null);
});

test('a full stats run does not print Obsidian recents unless opted in', () => {
  const env = { ...process.env };
  delete env.BRAIN_STATS_OBSIDIAN_CLI;
  const res = spawnSync('node', [join(ROOT, 'scripts', 'stats.mjs')], { encoding: 'utf8', env });
  assert.equal(res.status, 0, `expected exit 0; stdout=${res.stdout} stderr=${res.stderr}`);
  assert.doesNotMatch(res.stdout, /Obsidian recents/);
});
