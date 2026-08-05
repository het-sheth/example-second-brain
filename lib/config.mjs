// Optional per-repo OKF settings, read from package.json's `okf` key. Every key has a
// default matching v1.0.0 behavior, so a repo with no `okf` key sees zero change.
//
//   "okf": {
//     "statusValues": ["draft", "stable", "deprecated"],  // lifecycle vocabulary
//     "statusDefault": "stable",                          // what an ABSENT status means
//     "reservedFiles": ["index.md"],                      // filenames exempt from concept rules
//     "allowCrossWikiLinks": false                        // [[peer:topic/slug]] masked, not malformed
//   }
//
// `resolveOkfConfig` is pure (object in, object out) so tests exercise it directly;
// `loadOkfConfig` is the thin fs wrapper check.mjs and scripts use.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_STATUS_VALUES = ['draft', 'stable', 'deprecated'];
export const DEFAULT_RESERVED_FILES = ['index.md'];

const isStringArray = (v) => Array.isArray(v) && v.length > 0 && v.every((s) => typeof s === 'string' && s.trim() !== '');

export function resolveOkfConfig(okf = {}) {
  if (okf === null || typeof okf !== 'object' || Array.isArray(okf)) {
    throw new Error('package.json `okf` must be an object');
  }
  const statusValues = okf.statusValues === undefined ? DEFAULT_STATUS_VALUES : okf.statusValues;
  if (!isStringArray(statusValues)) throw new Error('`okf.statusValues` must be a non-empty array of strings');

  // What an ABSENT `status:` key means. Explicit `statusDefault` wins (and must be in the
  // vocabulary, or null to mean "absent counts as unknown"). When omitted: 'stable' if the
  // vocabulary contains it (the v0.2 "absent = stable" rule), otherwise null — a custom
  // vocabulary without 'stable' has no principled silent default.
  let statusDefault;
  if (okf.statusDefault === undefined) {
    statusDefault = statusValues.includes('stable') ? 'stable' : null;
  } else if (okf.statusDefault === null) {
    statusDefault = null;
  } else if (typeof okf.statusDefault === 'string' && statusValues.includes(okf.statusDefault)) {
    statusDefault = okf.statusDefault;
  } else {
    throw new Error('`okf.statusDefault` must be one of `okf.statusValues` or null');
  }

  const reservedFiles = okf.reservedFiles === undefined ? DEFAULT_RESERVED_FILES : okf.reservedFiles;
  if (!isStringArray(reservedFiles)) throw new Error('`okf.reservedFiles` must be a non-empty array of strings');

  const allowCrossWikiLinks = okf.allowCrossWikiLinks === undefined ? false : okf.allowCrossWikiLinks;
  if (typeof allowCrossWikiLinks !== 'boolean') throw new Error('`okf.allowCrossWikiLinks` must be a boolean');

  // Archival (`superseded_by` + `status: deprecated`) only makes sense when the vocabulary
  // actually has a `deprecated` state; without one the checks are skipped entirely.
  const archivalEnabled = statusValues.includes('deprecated');

  return { statusValues, statusDefault, reservedFiles, allowCrossWikiLinks, archivalEnabled };
}

export function loadOkfConfig(rootDir) {
  const pkgPath = join(rootDir, 'package.json');
  if (!existsSync(pkgPath)) return resolveOkfConfig();
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  return resolveOkfConfig(pkg.okf);
}
