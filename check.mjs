#!/usr/bin/env node
// example-second-brain checker: validates wiki/**/*.md against the strict OKF profile.
// Markdown in wiki/ is canonical; this script only checks — it never renders or writes.
import { readFileSync, readdirSync, existsSync, realpathSync } from 'node:fs';
import { join, dirname, relative, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argv } from 'node:process';
import matter from 'gray-matter';
import { marked } from 'marked';
import {
  isReserved, isReservedPath, typeViolation,
  isLocalMd, resolveLinkTarget,
  scanWikilinks, frontmatterValueViolation, supersededByViolation,
} from './lib/okf.mjs';
import { loadOkfConfig } from './lib/config.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CONFIG = loadOkfConfig(ROOT);
const WIKI_DIR = join(ROOT, 'wiki');
const RAW_DIR = join(ROOT, 'raw');

const toPosix = (p) => p.split(/[\\/]/).join('/');
const rootRel = (file) => toPosix(relative(ROOT, file));
// Strip a leading UTF-8 BOM (charCode 0xFEFF) before testing — otherwise a BOM-prefixed
// reserved file (e.g. index.md saved by an editor that writes one) escapes this check entirely.
const stripBom = (raw) => (raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
const hasFrontmatter = (raw) => /^---\r?\n/.test(stripBom(raw));

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) out.push(...walk(p));
    else if (name.name.endsWith('.md')) out.push(p);
  }
  return out;
}

// --- link handling via marked tokens (skips code blocks/spans; parses parens correctly) ---

// Return local .md link hrefs found in a markdown string (images excluded — they are
// `image` tokens, not `link`). Exported for tests.
export function localMdLinksIn(md) {
  const out = [];
  const tokens = marked.lexer(md);
  marked.walkTokens(tokens, (tok) => {
    if (tok.type === 'link' && isLocalMd(tok.href)) out.push(tok.href);
  });
  return out;
}

// --- collect ----------------------------------------------------------------

function collect() {
  const concepts = [];
  const reserved = [];
  for (const file of walk(WIKI_DIR)) {
    const base = basename(file);
    const raw = readFileSync(file, 'utf8');
    const repoRel = rootRel(file);
    if (isReserved(base, CONFIG.reservedFiles) || isReservedPath(repoRel)) { reserved.push({ file, repoRel, base, raw }); continue; }
    const { data, content } = matter(raw);
    // Schema is exactly wiki/<topic>/<slug>.md (AGENTS.md) — a deeper nesting still walks and
    // parses, but `topic` (first dir component) and the true relative path diverge, so flag it
    // as a problem rather than silently computing a wrong/colliding key.
    const relParts = toPosix(relative(WIKI_DIR, file)).split('/');
    const topic = relParts[0];
    const slugPath = relParts.slice(1).join('/').replace(/\.md$/, '');
    concepts.push({ file, repoRel, topic, slug: basename(file, '.md'),
      key: `${topic}/${slugPath}`, nested: relParts.length > 2, data, content });
  }
  const rawDocs = walk(RAW_DIR).map((file) => {
    const base = basename(file);
    const raw = readFileSync(file, 'utf8');
    if (isReserved(base, CONFIG.reservedFiles)) return { file, repoRel: rootRel(file), base, raw, reserved: true };
    const { data } = matter(raw);
    return { file, repoRel: rootRel(file), data, reserved: false };
  });
  return { concepts, reserved, rawDocs };
}

// --- validate (OKF profile) -------------------------------------------------

function validate({ concepts, reserved, rawDocs }) {
  const problems = [];
  const conceptPaths = new Set(concepts.map((c) => c.repoRel)); // linkable targets

  // reserved files (index.md, in wiki/ or raw/) must have no frontmatter.
  // Directory-reserved files (_templates/ scaffolding, journal/ inbox) are exempt — templates
  // legitimately carry example frontmatter, and journal notes are freeform.
  for (const r of [...reserved, ...rawDocs.filter((d) => d.reserved)]) {
    if (isReservedPath(r.repoRel)) continue;
    if (!hasFrontmatter(r.raw)) continue;
    // SPEC 12: the bundle-root index.md is the ONE place frontmatter is permitted, and only to
    // declare okf_version. Every other index.md, and any other key here, stays rejected.
    if (r.repoRel === 'wiki/index.md') {
      const keys = Object.keys(matter(r.raw).data);
      if (keys.length === 1 && keys[0] === 'okf_version') continue;
      problems.push(`${r.repoRel} -> bundle-root index.md may declare only \`okf_version\``);
      continue;
    }
    problems.push(`${r.repoRel} -> reserved file (${r.base}) must have no frontmatter`);
  }
  // nested topic paths (wiki/<topic>/<sub>/<slug>.md) are not supported by this schema
  for (const c of concepts) {
    if (c.nested) problems.push(`${c.repoRel} -> nested topic paths are not supported (use wiki/<topic>/<slug>.md)`);
  }
  // concept type rules
  for (const c of concepts) {
    const v = typeViolation({ area: 'wiki', type: c.data.type });
    if (v) problems.push(`${c.key} -> ${v}`);
    for (const key of ['title', 'description']) {
      const vv = frontmatterValueViolation({ key, value: c.data[key] });
      if (vv) problems.push(`${c.key} -> ${vv}`);
    }
  }
  for (const d of rawDocs) {
    if (d.reserved) continue;
    const v = typeViolation({ area: 'raw', type: d.data.type });
    if (v) problems.push(`${d.repoRel} -> ${v}`);
  }
  // wiki concept body links must resolve to an existing wiki concept
  for (const c of concepts) {
    const fromDir = dirname(c.repoRel);
    for (const href of localMdLinksIn(c.content)) {
      const repoTarget = resolveLinkTarget(fromDir, href);
      if (repoTarget === null || !conceptPaths.has(repoTarget)) {
        problems.push(`${c.key} -> broken link ${href} (must point to an existing wiki concept)`);
      }
    }
  }

  // wikilinks: within-wiki must resolve to an existing concept; anything else is malformed.
  const conceptIds = new Set(concepts.map((c) => c.key)); // "topic/slug"
  // Archival checks only run when the configured status vocabulary has a `deprecated` state
  // (lib/config.mjs sets archivalEnabled); a custom vocabulary without one has no archival
  // lifecycle, so `superseded_by` is left to the repo's own conventions.
  if (CONFIG.archivalEnabled) {
    const supersededByMap = new Map(
      concepts.filter((c) => typeof c.data.superseded_by === 'string')
        .map((c) => [c.key, c.data.superseded_by])
    );
    for (const c of concepts) {
      const v = supersededByViolation({ value: c.data.superseded_by, key: c.key, conceptIds, supersededByMap });
      if (v) problems.push(`${c.key} -> ${v}`);
    }
  }
  for (const c of concepts) {
    for (const w of scanWikilinks(c.content, CONFIG)) {
      if (w.kind === 'malformed') {
        problems.push(`${c.key} -> malformed wikilink [[${w.target}]] (${w.reason})`);
      } else if (w.kind === 'within') {
        const id = w.target.includes('/') ? w.target : `${c.topic}/${w.target}`;
        if (!conceptIds.has(id)) problems.push(`${c.key} -> [[${w.target}]] (no such page)`);
      }
      // kind 'cross' (opt-in): tolerated as a masked link, never resolved — nothing to check.
    }
  }
  return problems;
}

// --- main -------------------------------------------------------------------

function main() {
  const collected = collect();
  const problems = validate(collected);
  if (problems.length) {
    console.error('OKF check problems:\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  console.log(`check ok: ${collected.concepts.length} concepts, ${problems.length} problems`);
}

// Run only when invoked directly (so tests can import helpers without side effects).
const invokedDirectly = argv[1] && realpathSync(resolve(argv[1])) === realpathSync(fileURLToPath(import.meta.url));
if (invokedDirectly) main();
