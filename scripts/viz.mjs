#!/usr/bin/env node
// npm run viz: export the link-normalized bundle, then render it with the Google OKF
// reference visualizer (GoogleCloudPlatform/knowledge-catalog, okf/src/reference_agent) into a
// self-contained build/viz.html. Everything runs locally; nothing leaves the machine.
//
// The visualizer is external Python tooling (Python >= 3.11). Point OKF_VIZ_PY at a python
// that can `import reference_agent`; the default assumes a venv inside a sibling clone at
// ~/clones/knowledge-catalog/okf/.venv.
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { exportBundle } from './export-bundle.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_PY = join(homedir(), 'clones', 'knowledge-catalog', 'okf', '.venv', 'bin', 'python');
const py = process.env.OKF_VIZ_PY || DEFAULT_PY;

const HOW_TO_GET_IT = `viz: the OKF reference visualizer is not available.
  Looked for python at: ${py}
  To install it:
    git clone https://github.com/GoogleCloudPlatform/knowledge-catalog ~/clones/knowledge-catalog
    cd ~/clones/knowledge-catalog/okf
    python3 -m venv .venv && .venv/bin/pip install -e .   # needs Python >= 3.11
  Or point OKF_VIZ_PY at any python that can \`import reference_agent\`.`;

const { count, outDir } = exportBundle(ROOT);
console.log(`viz:export ok: ${count} concepts -> ${relative(ROOT, outDir)}`);

if (!existsSync(py)) {
  console.error(HOW_TO_GET_IT);
  process.exit(1);
}
const name = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).name || 'wiki';
const out = join(ROOT, 'build', 'viz.html');
const res = spawnSync(py, ['-m', 'reference_agent', 'visualize',
  '--bundle', outDir, '--out', out, '--name', name], { stdio: 'inherit' });
if (res.status !== 0) {
  console.error(res.error?.code === 'ENOENT' ? HOW_TO_GET_IT
    : `viz: visualizer exited with status ${res.status} (is reference_agent installed in ${py}'s env?)`);
  process.exit(1);
}
console.log(`viz ok: ${relative(ROOT, out)}`);
