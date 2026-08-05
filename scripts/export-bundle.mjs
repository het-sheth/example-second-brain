#!/usr/bin/env node
// Link-normalized bundle export (npm run viz:export): writes a DERIVED copy of the wiki's
// concept pages to build/viz-bundle/, rewritten so a plain-markdown link parser — specifically
// the Google OKF reference visualizer, which only follows relative `](x.md)` links and knows
// nothing of wikilinks or repo-absolute paths — sees the wiki's real link graph:
//
//   [[slug]] / [[topic/slug]] / [[slug|Label]]  ->  [Label](./slug.md | ../topic/slug.md)
//                                                   (only when the target concept exists)
//   [x](/wiki/topic/slug.md)                    ->  [x](../topic/slug.md)
//   [[peer:topic/slug|Label]]                   ->  Label (masked — resolves in a peer, not here)
//
// Everything else is byte-preserved. Reserved files and reserved dirs (journal/, _templates/)
// are not exported — they are not concepts, and the journal is private. The bundle is derived
// output: never edit it, never link into it.
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { join, dirname, relative, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isReserved, isReservedPath, parseWikilink, WIKILINK_RE } from '../lib/okf.mjs';
import { loadOkfConfig } from '../lib/config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const toPosix = (p) => p.split(/[\\/]/).join('/');

// --- pure transform (exported for tests) --------------------------------------

// Relative href from a page in `fromTopic`'s directory to concept `key` ("topic/slug").
function relHref(fromTopic, key) {
  const [topic, slug] = key.split('/');
  return topic === fromTopic ? `./${slug}.md` : `../${topic}/${slug}.md`;
}

// Rewrite one non-code text segment. `conceptKeys` is the Set of existing "topic/slug" ids;
// `topic` is the containing page's topic (resolves bare [[slug]] forms).
function rewriteSegment(text, topic, conceptKeys) {
  // wikilinks first (their brackets would otherwise confuse nothing, but order keeps it simple)
  let out = text.replace(WIKILINK_RE, (whole, rawTarget, rawLabel) => {
    // Classify with cross tolerance ON regardless of repo config: the bundle must never leak
    // a colon wikilink to the visualizer, and a repo with the flag off fails `check` first.
    const w = parseWikilink(rawTarget, rawLabel, { allowCrossWikiLinks: true });
    if (w.kind === 'cross') return w.label || '(linked page)';
    if (w.kind === 'within') {
      const key = w.target.includes('/') ? w.target : `${topic}/${w.target}`;
      if (conceptKeys.has(key)) return `[${w.label || w.target}](${relHref(topic, key)})`;
    }
    return whole; // malformed or dangling — byte-preserve
  });
  // repo-absolute concept links -> relative (the visualizer skips leading-/ targets)
  out = out.replace(/\]\(\/wiki\/([^)#\s]+)\.md(#[^)]*)?\)/g, (whole, key, frag) =>
    conceptKeys.has(key) ? `](${relHref(topic, `${key}`)}${frag ?? ''})` : whole);
  return out;
}

// Apply `fn` to every stretch of `md` outside fenced code blocks and inline code spans,
// byte-preserving the code itself.
function mapNonCode(md, fn) {
  const lines = String(md).split('\n');
  const out = [];
  let fence = null; // the opening fence string when inside a block
  for (const line of lines) {
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
      out.push(line);
      continue;
    }
    if (m) { fence = m[1]; out.push(line); continue; }
    // outside a fence: transform between inline code spans
    let rest = line, acc = '';
    while (rest) {
      const span = /(`+)[\s\S]*?\1/.exec(rest);
      if (!span) { acc += fn(rest); break; }
      acc += fn(rest.slice(0, span.index)) + span[0];
      rest = rest.slice(span.index + span[0].length);
    }
    out.push(acc);
  }
  return out.join('\n');
}

export function transformForViz(md, { topic, conceptKeys }) {
  return mapNonCode(md, (text) => rewriteSegment(text, topic, conceptKeys));
}

// --- CLI ----------------------------------------------------------------------

export function exportBundle(root = ROOT, outDir = join(root, 'build', 'viz-bundle')) {
  const config = loadOkfConfig(root);
  const wikiDir = join(root, 'wiki');
  const concepts = [];
  if (existsSync(wikiDir)) {
    for (const topicEnt of readdirSync(wikiDir, { withFileTypes: true })) {
      if (!topicEnt.isDirectory()) continue;
      const repoTopicRel = `wiki/${topicEnt.name}`;
      if (isReservedPath(`${repoTopicRel}/x.md`)) continue; // journal/, _templates/
      for (const ent of readdirSync(join(wikiDir, topicEnt.name), { withFileTypes: true })) {
        if (!ent.isFile() || !ent.name.endsWith('.md')) continue;
        if (isReserved(ent.name, config.reservedFiles)) continue;
        concepts.push({ topic: topicEnt.name, slug: basename(ent.name, '.md'),
          file: join(wikiDir, topicEnt.name, ent.name) });
      }
    }
  }
  const conceptKeys = new Set(concepts.map((c) => `${c.topic}/${c.slug}`));
  rmSync(outDir, { recursive: true, force: true });
  for (const c of concepts) {
    const derived = transformForViz(readFileSync(c.file, 'utf8'), { topic: c.topic, conceptKeys });
    const dest = join(outDir, c.topic, `${c.slug}.md`);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, derived);
  }
  return { count: concepts.length, outDir };
}

const invokedDirectly = process.argv[1] &&
  realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  const { count, outDir } = exportBundle();
  console.log(`viz:export ok: ${count} concepts -> ${toPosix(relative(ROOT, outDir))}`);
}
