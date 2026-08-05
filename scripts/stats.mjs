#!/usr/bin/env node
// Brain health telemetry snapshot. Headless (files + git); optional Obsidian-CLI enrichment.
// Usage: npm run stats [-- --snapshot] [-- --dashboard]
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, appendFileSync, realpathSync } from 'node:fs';
import { join, relative, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import matter from 'gray-matter';
import { extractWikilinks, resolveLinkTarget, isReserved, isReservedPath } from '../lib/okf.mjs';
import { localMdLinksIn } from '../check.mjs';
import { computeMaturity, computeConnectivity, computeGrowth, parseCheckProblems, reconcileOrphans } from '../lib/stats.mjs';
import { loadOkfConfig } from '../lib/config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = loadOkfConfig(ROOT);
const WIKI_DIR = join(ROOT, 'wiki');
const TEL_DIR = join(ROOT, '.telemetry');
const toPosix = (p) => p.split(/[\\/]/).join('/');
const rootRel = (file) => toPosix(relative(ROOT, file));

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith('.md')) out.push(p);
  }
  return out;
}

// "wiki/topic/slug.md" -> "topic/slug", or null if not a wiki concept path.
function repoRelToKey(repoRel) {
  const m = /^wiki\/(.+)\.md$/.exec(repoRel);
  return m ? m[1] : null;
}

// repoRel -> earliest git add date (YYYY-MM-DD). Relies on git's default rename detection
// (renames record as R, not A), so a moved file is not double-counted as new.
function gitAddDates() {
  const res = spawnSync('git', ['-C', ROOT, 'log', '--reverse', '--diff-filter=A',
    '--date=short', '--format=\x01%ad', '--name-only', '--', 'wiki'], { encoding: 'utf8' });
  const map = new Map();
  let date = null;
  for (const line of (res.stdout || '').split('\n')) {
    if (line.startsWith('\x01')) { date = line.slice(1); continue; }
    if (line.endsWith('.md') && !map.has(line)) map.set(line, date);
  }
  return map;
}

function resolveOutLinks(content, topic, repoRel) {
  const keys = [];
  for (const t of extractWikilinks(content, CONFIG)) keys.push(t.includes('/') ? t : `${topic}/${t}`);
  const fromDir = dirname(repoRel); // e.g. "wiki/tools"
  for (const href of localMdLinksIn(content)) {
    const target = resolveLinkTarget(fromDir, href); // -> "wiki/topic/slug.md" | null
    const key = target && repoRelToKey(target);
    if (key) keys.push(key);
  }
  return keys;
}

export function collectRecords() {
  const addDates = gitAddDates();
  const records = [];
  for (const file of walk(WIKI_DIR)) {
    const repoRel = rootRel(file);
    if (isReservedPath(repoRel)) continue;    // skip journal/ + _templates/
    if (isReserved(basename(file), CONFIG.reservedFiles)) continue; // reserved filenames — configurable (lib/config.mjs)
    const { data, content } = matter(readFileSync(file, 'utf8'));
    const topic = toPosix(relative(WIKI_DIR, file)).split('/')[0];
    records.push({
      key: repoRelToKey(repoRel), topic, repoRel,
      // v0.2: an ABSENT status key takes the configured default (stock vocabulary: stable);
      // with no default it stays undefined and computeMaturity counts it unknown. An explicit
      // `status:` with no value (YAML null) passes through as null → unknown/malformed.
      status: 'status' in data ? data.status : CONFIG.statusDefault ?? undefined,
      outLinks: resolveOutLinks(content, topic, repoRel),
      addedDate: addDates.get(repoRel) ?? null,
    });
  }
  return records;
}

// Broken/unresolved-link count, reusing the existing OKF check. Spawns a headless check
// and parses the problem count (0 when clean). CHECK_MJS_PATH is test-only: it lets tests
// point the spawned checker at a non-existent file to exercise the hard-fail path below.
//
// The output must match its exit status, not just contain a matching substring anywhere —
// otherwise a checker that printed "check ok: unavailable" (no digits) and exited 0, or one
// that printed a clean-looking message but exited non-zero, would be accepted and silently
// parsed as zero problems.
function checkHygiene() {
  const checkerPath = process.env.CHECK_MJS_PATH || join(ROOT, 'check.mjs');
  const res = spawnSync('node', [checkerPath], { encoding: 'utf8' });
  const out = (res.stdout || '') + '\n' + (res.stderr || '');
  const clean = res.status === 0 && /^check ok: \d+ concepts?, \d+ problems?$/m.test(out);
  const dirty = res.status === 1 && /^OKF check problems:/m.test(out);
  if (!clean && !dirty) {
    console.error('stats: checker produced unrecognized output — refusing to report health:\n' + out);
    process.exit(1);
  }
  const problems = parseCheckProblems(out);
  // A dirty exit whose output parses to zero problems (header-only, or a format drift the
  // parser no longer understands) is a contradiction, not a clean report — refuse it too.
  if (dirty && problems === 0) {
    console.error('stats: checker exited dirty but zero problems parsed — refusing to report health:\n' + out);
    process.exit(1);
  }
  return { problems };
}

function snapshot(records, hygiene) {
  return {
    ts: new Date().toISOString(),
    source: 'files+git',
    maturity: computeMaturity(records, CONFIG),
    connectivity: computeConnectivity(records),
    growth: computeGrowth(records),
    hygiene,
  };
}

function formatReport(s) {
  const { maturity: m, connectivity: c, growth: g } = s;
  const L = [`Brain health — ${m.total} concepts`, '', 'Maturity:'];
  for (const k of [...CONFIG.statusValues, 'unknown'])
    L.push(`  ${k.padEnd(11)} ${m.byStatus[k]}`);
  L.push('', 'Connectivity:',
    `  orphans (no inbound):   ${c.orphans.length}`,
    `  deadends (no outbound): ${c.deadends.length}`,
    `  link density:           ${c.linkDensity} links/note`);
  L.push('', 'Hygiene:', `  broken/unresolved links: ${s.hygiene.problems}`);
  L.push('', `Growth: ${g.total} dated adds (${g.undated} undated)`);
  for (const d of g.byDate) L.push(`  ${d.date}  +${d.count}${d.bulk ? '  ⚡ bulk import' : ''}`);
  return L.join('\n');
}

function writeDashboard(s) {
  const { maturity: m, connectivity: c, growth: g } = s;
  const md = [
    '# Brain telemetry', '',
    '_Generated by `npm run stats -- --dashboard`. Do not edit by hand._', '',
    `- **Concepts:** ${m.total}`,
    `- **Maturity:** ${[...CONFIG.statusValues, 'unknown']
      .map((k) => `${m.byStatus[k]} ${k}`).join(' · ')}`,
    `- **Orphans:** ${c.orphans.length} · **Deadends:** ${c.deadends.length} · **Link density:** ${c.linkDensity}`,
    `- **Growth:** ${g.byDate.map((d) => `${d.date} +${d.count}${d.bulk ? ' ⚡' : ''}`).join(', ')}`,
    '',
  ].join('\n');
  const dir = join(WIKI_DIR, 'journal');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'brain-telemetry.md'), md);
}

// Best-effort Obsidian CLI enrichment. Off by default: the `obsidian` CLI reports on whatever
// vault is currently open in the app, not necessarily this repo's `wiki/` — a fresh clone with
// Obsidian open on an unrelated vault would print that vault's real recents and a bogus
// divergence number. Opt in with BRAIN_STATS_OBSIDIAN_CLI=1 once you've confirmed Obsidian has
// this repo's wiki/ open. See docs/telemetry-philosophy.md. Returns null if disabled, the CLI
// is missing, or the app is closed; never throws, never blocks the headless snapshot.
export function cliEnrich(connectivity) {
  if (process.env.BRAIN_STATS_OBSIDIAN_CLI !== '1') return null;
  try {
    const rec = spawnSync('obsidian', ['recents'], { encoding: 'utf8', timeout: 8000 });
    if (rec.status !== 0 || !rec.stdout) return null;
    const recents = rec.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
    const orph = spawnSync('obsidian', ['orphans', 'total'], { encoding: 'utf8', timeout: 8000 });
    const obsCount = orph.status === 0 ? parseInt((orph.stdout || '').trim(), 10) : NaN;
    return { recents, divergence: reconcileOrphans(connectivity.orphans.length, obsCount) };
  } catch {
    return null;
  }
}

function main() {
  const args = process.argv.slice(2);
  const records = collectRecords();
  const snap = snapshot(records, checkHygiene());
  console.log(formatReport(snap));
  const enrich = cliEnrich(snap.connectivity);
  if (enrich) {
    console.log(`\nObsidian recents (advisory): ${enrich.recents.slice(0, 5).join(', ') || '(none)'}`);
    if (enrich.divergence) console.log(`  [divergence] ${enrich.divergence}`);
  }
  mkdirSync(TEL_DIR, { recursive: true });
  writeFileSync(join(TEL_DIR, 'metrics.json'), JSON.stringify(snap, null, 2) + '\n');
  if (args.includes('--snapshot')) {
    const { maturity: m, connectivity: c } = snap;
    const row = { ts: snap.ts, concepts: m.total, byStatus: m.byStatus,
      orphans: c.orphans.length, deadends: c.deadends.length, linkDensity: c.linkDensity,
      problems: snap.hygiene.problems };
    appendFileSync(join(TEL_DIR, 'history.ndjson'), JSON.stringify(row) + '\n');
  }
  if (args.includes('--dashboard')) writeDashboard(snap);
}

const invokedDirectly = process.argv[1] &&
  realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) main();
