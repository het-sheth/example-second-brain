import test from 'node:test';
import assert from 'node:assert/strict';
import { frontmatterValueViolation } from '../lib/okf.mjs';

test('null title (unquoted # comment-eats the value) is caught', () => {
  // gray-matter parses `title: #x` to null — the classic trap
  assert.match(frontmatterValueViolation({ key: 'title', value: null }), /quote the value/);
});
test('non-string description is caught', () => {
  assert.match(frontmatterValueViolation({ key: 'description', value: 42 }), /quote the value/);
});
test('absent key stays optional', () => {
  assert.equal(frontmatterValueViolation({ key: 'title', value: undefined }), null);
});
test('plain string passes', () => {
  assert.equal(frontmatterValueViolation({ key: 'title', value: 'Hello' }), null);
});
test('empty string is caught', () => {
  assert.match(frontmatterValueViolation({ key: 'title', value: '' }), /is empty/);
});
test('whitespace-only string is caught', () => {
  assert.match(frontmatterValueViolation({ key: 'description', value: '   ' }), /is empty/);
});
