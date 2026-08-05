import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  esc, escAttr, summary, isReserved, isReservedPath, typeViolation,
  isLocalMd, resolveLinkTarget,
  parseWikilink, scanWikilinks, extractWikilinks,
} from '../lib/okf.mjs';

test('esc escapes HTML metacharacters', () => {
  assert.equal(esc('a & b < c > d'), 'a &amp; b &lt; c &gt; d');
});

test('escAttr also escapes double quotes for attribute context', () => {
  assert.equal(escAttr('a "b" & <c>'), 'a &quot;b&quot; &amp; &lt;c&gt;');
});

test('summary returns description or empty string', () => {
  assert.equal(summary({ description: 'd' }), 'd');
  assert.equal(summary({}), '');
});

test('isReserved matches OKF reserved filenames only', () => {
  assert.equal(isReserved('index.md'), true);
  assert.equal(isReserved('log.md'), false); // dropped in v0.2 (ruling S6)
  assert.equal(isReserved('welcome.md'), false);
});

test('isReservedPath exempts _templates and journal directories', () => {
  assert.equal(isReservedPath('wiki/_templates/daily.md'), true);
  assert.equal(isReservedPath('wiki/journal/2026-07-02.md'), true);
  assert.equal(isReservedPath('wiki/tools/okta.md'), false);
  assert.equal(isReservedPath('wiki/getting-started/index.md'), false);
  assert.equal(isReservedPath('raw/meetings/x.md'), false);
});

test('typeViolation enforces area -> type for concepts', () => {
  assert.equal(typeViolation({ area: 'raw', type: 'source' }), null);
  assert.equal(typeViolation({ area: 'wiki', type: 'concept' }), null);
  assert.equal(typeViolation({ area: 'wiki', type: 'pattern' }), null);
  assert.equal(typeViolation({ area: 'wiki', type: 'worked-example' }), null);
  assert.match(typeViolation({ area: 'raw', type: 'concept' }), /expected type "source"/);
  assert.match(typeViolation({ area: 'wiki', type: undefined }), /missing required `type`/);
  assert.match(typeViolation({ area: 'wiki', type: 'banana' }), /expected one of/);
});

test('isLocalMd recognizes local .md links only', () => {
  assert.equal(isLocalMd('./x.md'), true);
  assert.equal(isLocalMd('/wiki/t/y.md#sec'), true);
  assert.equal(isLocalMd('https://e.com/x.md'), false);
  assert.equal(isLocalMd('#anchor'), false);
  assert.equal(isLocalMd('img.png'), false);
});

test('isLocalMd rejects protocol-relative, mailto, and data URIs even when they end in .md', () => {
  assert.equal(isLocalMd('//host/path.md'), false);
  assert.equal(isLocalMd('mailto:x.md'), false);
  assert.equal(isLocalMd('data:text/markdown;base64,Zm9v.md'), false);
});

test('resolveLinkTarget resolves absolute and relative to repo root', () => {
  assert.equal(resolveLinkTarget('wiki/getting-started', '/wiki/getting-started/welcome.md'), 'wiki/getting-started/welcome.md');
  assert.equal(resolveLinkTarget('wiki/getting-started', './writing-concepts.md'), 'wiki/getting-started/writing-concepts.md');
  assert.equal(resolveLinkTarget('wiki/getting-started', '../other/z.md#frag'), 'wiki/other/z.md');
});

test('resolveLinkTarget returns null when the path escapes repo root', () => {
  assert.equal(resolveLinkTarget('wiki', '../../escape.md'), null);
});

// --- wikilinks --------------------------------------------------------------
// This template ships no site generator and no federation: a wikilink is either a within-wiki
// slug/topic-slug, or malformed. There is no third "resolves elsewhere" kind.

test('parseWikilink classifies within-wiki slug and topic/slug forms', () => {
  assert.deepEqual(parseWikilink('welcome'), { kind: 'within', target: 'welcome', label: '' });
  assert.deepEqual(parseWikilink('getting-started/welcome'),
    { kind: 'within', target: 'getting-started/welcome', label: '' });
  assert.equal(parseWikilink('welcome', 'Home').label, 'Home');
});

test('parseWikilink rejects a within-wiki target that is too deep', () => {
  assert.equal(parseWikilink('a/b/c').kind, 'malformed');
});

test('parseWikilink rejects a colon-bearing target (no federation to resolve it into)', () => {
  assert.equal(parseWikilink('peer:topic/slug').kind, 'malformed');
  assert.equal(parseWikilink(':agentic/overview').kind, 'malformed');
  assert.equal(parseWikilink('peer:').kind, 'malformed');
});

test('scanWikilinks tokenises every link in a body', () => {
  const md = 'see [[welcome]] and [[getting-started/page-anatomy|Anatomy]] plus [[a/b/c]]';
  const kinds = scanWikilinks(md).map((w) => w.kind);
  assert.deepEqual(kinds, ['within', 'within', 'malformed']);
});

test('extractWikilinks returns within-wiki targets only', () => {
  assert.deepEqual(
    extractWikilinks('[[welcome]] [[t/s]] [[a/b/c]]'),
    ['welcome', 't/s']
  );
});

// --- cross-wiki tolerance (opt-in via okf.allowCrossWikiLinks) ----------------

test('parseWikilink classifies peer:topic/slug as cross only when opted in', () => {
  assert.equal(parseWikilink('peer:topic/slug', 'L').kind, 'malformed');
  const w = parseWikilink('peer:topic/slug', 'L', { allowCrossWikiLinks: true });
  assert.deepEqual(w, { kind: 'cross', target: 'peer:topic/slug', label: 'L', peer: 'peer', ref: 'topic/slug' });
});

test('parseWikilink keeps bare-slug and peerless colon forms malformed when opted in', () => {
  assert.equal(parseWikilink('peer:bareslug', null, { allowCrossWikiLinks: true }).kind, 'malformed');
  assert.equal(parseWikilink(':topic/slug', null, { allowCrossWikiLinks: true }).kind, 'malformed');
});

test('extractWikilinks never returns cross targets (they resolve in a peer, not here)', () => {
  assert.deepEqual(
    extractWikilinks('a [[here]] and [[peer:t/s|L]]', { allowCrossWikiLinks: true }),
    ['here']
  );
});

test('isReserved honors a configured reservedFiles list', () => {
  assert.equal(isReserved('log.md', ['index.md', 'log.md']), true);
  assert.equal(isReserved('log.md'), false);
});
