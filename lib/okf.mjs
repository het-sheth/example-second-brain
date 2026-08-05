// Pure OKF-profile helpers shared by check.mjs and tests. No I/O, no deps.

export const WIKI_CONCEPT_TYPES = ['concept', 'pattern', 'worked-example'];
const RESERVED = ['index.md'];

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// For HTML attribute values: esc + escape double quotes.
export const escAttr = (s) => esc(s).replace(/"/g, '&quot;');

export const summary = (data) => data.description ?? '';

// `reservedFiles` is configurable via package.json `okf.reservedFiles` (lib/config.mjs);
// the default matches v1.0.0 behavior exactly.
export const isReserved = (base, reservedFiles = RESERVED) => reservedFiles.includes(base);

// Whole directories that are reserved like index.md: their files are neither concepts
// nor topic pages — exempt from the `type` requirement and from link/wikilink resolution.
// `_templates` = note scaffolding; `journal` = the dated private inbox (not published to site/).
const RESERVED_DIRS = ['_templates', 'journal'];
export const isReservedPath = (repoRel) => {
  const parts = String(repoRel).split('/');
  return parts[0] === 'wiki' && RESERVED_DIRS.includes(parts[1]);
};

// `area` is 'raw' | 'wiki'. Reserved files are filtered out by the caller, so this
// only ever validates concept documents.
export function typeViolation({ area, type }) {
  if (!type) return 'missing required `type`';
  if (area === 'raw') return type === 'source' ? null : 'expected type "source"';
  if (area === 'wiki') {
    return WIKI_CONCEPT_TYPES.includes(type)
      ? null
      : `expected one of ${WIKI_CONCEPT_TYPES.join(', ')}`;
  }
  return `unknown area "${area}"`;
}

// Frontmatter VALUE validation: an unquoted YAML special (`title: #x`, `description: [a`) parses
// to null/non-string instead of erroring. Absent (undefined) is fine — these fields are optional.
export function frontmatterValueViolation({ key, value }) {
  if (value === undefined) return null;
  if (value === null || typeof value !== 'string') {
    return `\`${key}\` parsed as ${value === null ? 'null' : typeof value} — quote the value (unquoted YAML special like \`#\` or \`:\`?)`;
  }
  if (value.trim() === '') {
    return `\`${key}\` is empty — remove the key or give it a real value`;
  }
  return null;
}

// Archival/supersession (S3, v0.2 lifecycle): the OLD page carries `status: deprecated` plus
// `superseded_by: <topic/slug>` (full form — bare slugs rejected so the target is unambiguous).
// `key` is the page's own "topic/slug" id; `supersededByMap` is Map<key, superseded_by> across
// every concept, used to walk the chain past the immediate target and catch a cycle (including
// the 1-node cycle of a page pointing at itself) rather than only checking existence.
export function supersededByViolation({ value, key, conceptIds, supersededByMap = new Map() }) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^[^/\s]+\/[^/\s]+$/.test(value)) {
    return '`superseded_by` must be "topic/slug" (full form)';
  }
  if (!conceptIds.has(value)) return `\`superseded_by: ${value}\` -> no such concept`;
  const seen = new Set([key]);
  let cur = value;
  while (cur !== undefined) {
    if (seen.has(cur)) return `\`superseded_by\` forms a cycle (back to \`${cur}\`)`;
    seen.add(cur);
    cur = supersededByMap.get(cur);
  }
  return null;
}

export const isLocalMd = (target) => {
  const t = String(target);
  if (t.startsWith('//')) return false; // protocol-relative (//host/path.md)
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return false; // any URI scheme, incl. mailto:/data: (no `//`)
  if (t.startsWith('#')) return false;
  return /\.md(#.*)?$/.test(t);
};

// Resolve a link target to a repo-root-relative posix path (no leading slash). Drops #frag.
// Bundle root = repo root: a leading '/' is relative to repo root. Returns null if the
// path escapes the repo root (a '..' with nothing left to pop).
export function resolveLinkTarget(fromDir, target) {
  const clean = target.split('#')[0];
  const startParts = clean.startsWith('/') ? [] : (fromDir ? fromDir.split('/') : []);
  const parts = startParts.concat(clean.replace(/^\//, '').split('/'));
  const stack = [];
  for (const part of parts) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      if (stack.length === 0) return null;
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

// --- wikilinks --------------------------------------------------------------
//
// One flavour by default, written `[[...]]` with an optional `|Label`: within-wiki, `[[slug]]`
// or `[[topic/slug]]`, resolving to a page in this wiki. This template ships no site generator
// and no federation, so there is nothing else for a wikilink to resolve into.
//
// A downstream whose pages also carry cross-wiki links (`[[peer:topic/slug]]`, peer name AND
// full topic/slug both required) can opt in via package.json `okf.allowCrossWikiLinks: true`:
// the link then classifies as `kind: 'cross'` — tolerated and masked to its label text, never
// resolved (this repo has no peer manifest to resolve it against).
//
// `WIKILINK_RE` is the one source of truth for tokenising `[[...]]`; `check` consumes it via
// `parseWikilink`.
export const WIKILINK_RE = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

const SLUG_SEG = '[A-Za-z0-9][A-Za-z0-9._-]*';
// within-wiki: `slug` or `topic/slug` (exactly one or two segments, kebab-ish).
const WITHIN_RE = new RegExp(`^${SLUG_SEG}(?:\\/${SLUG_SEG})?$`);
// cross-wiki: `peer:topic/slug` — peerless or bare-slug colon forms stay malformed.
const CROSS_RE = new RegExp(`^(${SLUG_SEG}):(${SLUG_SEG}\\/${SLUG_SEG})$`);

// Classify one wikilink's inner `target` (the part before any `|Label`).
// Returns one of:
//   { kind: 'within', target }             — [[slug]] / [[topic/slug]]
//   { kind: 'cross', target, peer, ref }   — [[peer:topic/slug]] (only when opted in)
//   { kind: 'malformed', target, reason }  — anything else (e.g. [[a/b/c]], [[peer:x]])
export function parseWikilink(rawTarget, label, { allowCrossWikiLinks = false } = {}) {
  const target = String(rawTarget).trim();
  const text = label != null ? String(label).trim() : '';
  if (WITHIN_RE.test(target)) return { kind: 'within', target, label: text };
  if (allowCrossWikiLinks) {
    const m = CROSS_RE.exec(target);
    if (m) return { kind: 'cross', target, label: text, peer: m[1], ref: m[2] };
    if (target.includes(':')) {
      return { kind: 'malformed', target, label: text, reason: 'cross-wiki wikilink must be peer:topic/slug (peer and full topic/slug required)' };
    }
  }
  return { kind: 'malformed', target, label: text, reason: 'wikilink target must be a slug or topic/slug' };
}

// Scan a markdown string for every `[[...]]` and classify each.
export function scanWikilinks(md, opts = {}) {
  const out = [];
  for (const m of String(md).matchAll(WIKILINK_RE)) out.push(parseWikilink(m[1], m[2], opts));
  return out;
}

// The within-wiki targets only (the only wikilinks that resolve inside this wiki).
export function extractWikilinks(md, opts = {}) {
  return scanWikilinks(md, opts).filter((w) => w.kind === 'within').map((w) => w.target);
}
