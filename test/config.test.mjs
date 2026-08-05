import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveOkfConfig } from '../lib/config.mjs';

test('no okf key resolves to exact v1.0.0 defaults', () => {
  assert.deepEqual(resolveOkfConfig(undefined), {
    statusValues: ['draft', 'stable', 'deprecated'],
    statusDefault: 'stable',
    reservedFiles: ['index.md'],
    allowCrossWikiLinks: false,
    archivalEnabled: true,
  });
});

test('a custom vocabulary without stable gets no silent default (absent counts unknown)', () => {
  const c = resolveOkfConfig({ statusValues: ['stub', 'learning', 'researched', 'solid'] });
  assert.deepEqual(c.statusValues, ['stub', 'learning', 'researched', 'solid']);
  assert.equal(c.statusDefault, null);
  assert.equal(c.archivalEnabled, false); // no `deprecated` state — archival checks are skipped
});

test('explicit statusDefault must be in the vocabulary', () => {
  assert.equal(resolveOkfConfig({ statusValues: ['a', 'b'], statusDefault: 'b' }).statusDefault, 'b');
  assert.throws(() => resolveOkfConfig({ statusValues: ['a', 'b'], statusDefault: 'c' }), /statusDefault/);
});

test('statusDefault null means absent counts as unknown even when stable exists', () => {
  assert.equal(resolveOkfConfig({ statusDefault: null }).statusDefault, null);
});

test('reservedFiles extends the exempt filenames', () => {
  assert.deepEqual(resolveOkfConfig({ reservedFiles: ['index.md', 'log.md'] }).reservedFiles,
    ['index.md', 'log.md']);
});

test('malformed values are rejected loudly, not silently defaulted', () => {
  assert.throws(() => resolveOkfConfig({ statusValues: [] }), /statusValues/);
  assert.throws(() => resolveOkfConfig({ statusValues: 'draft' }), /statusValues/);
  assert.throws(() => resolveOkfConfig({ reservedFiles: [42] }), /reservedFiles/);
  assert.throws(() => resolveOkfConfig({ allowCrossWikiLinks: 'yes' }), /allowCrossWikiLinks/);
  assert.throws(() => resolveOkfConfig([]), /must be an object/);
});
