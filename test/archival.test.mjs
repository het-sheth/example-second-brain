import test from 'node:test';
import assert from 'node:assert/strict';
import { supersededByViolation, isReserved } from '../lib/okf.mjs';

const ids = new Set(['gardening/composting-v2', 'gardening/mulching']);

test('resolving topic/slug target passes', () => {
  assert.equal(supersededByViolation({ value: 'gardening/composting-v2', conceptIds: ids }), null);
});
test('dangling target fails', () => {
  assert.match(supersededByViolation({ value: 'gardening/gone', conceptIds: ids }), /no such concept/);
});
test('bare slug is malformed — full topic/slug required', () => {
  assert.match(supersededByViolation({ value: 'composting-v2', conceptIds: ids }), /topic\/slug/);
});
test('absent key is fine', () => {
  assert.equal(supersededByViolation({ value: undefined, conceptIds: ids }), null);
});
test('a page superseding itself is a cycle', () => {
  const selfIds = new Set(['gardening/loop']);
  assert.match(
    supersededByViolation({ value: 'gardening/loop', key: 'gardening/loop', conceptIds: selfIds }),
    /cycle/
  );
});
test('a two-page supersession cycle is caught by walking the chain', () => {
  const cycleIds = new Set(['gardening/a', 'gardening/b']);
  const map = new Map([['gardening/a', 'gardening/b'], ['gardening/b', 'gardening/a']]);
  assert.match(
    supersededByViolation({ value: 'gardening/b', key: 'gardening/a', conceptIds: cycleIds, supersededByMap: map }),
    /cycle/
  );
});
test('log.md is no longer a reserved exemption (ruling S6)', () => {
  assert.equal(isReserved('log.md'), false);
  assert.equal(isReserved('index.md'), true);
});
