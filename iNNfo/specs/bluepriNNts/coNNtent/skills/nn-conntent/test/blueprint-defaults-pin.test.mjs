/**
 * nn-conntent/test/blueprint-defaults-pin.test.mjs
 *
 * Guard for the shipped Video Defaults document (defects #1 and #2 of the
 * coNNtent blueprint package audit):
 *   - its `blueprint_version` and `parent_spec.name` follow the package version
 *     in `blueprint.json`, so the pin cannot drift for a whole release again;
 *   - it satisfies the two repository rules a level-3 model must meet: no
 *     `# NN index` section and the `_<blueprint>` file-name invariant.
 *
 * The pin is read from `blueprint.json` (the package manifest the release and
 * the catalog read), never from a second literal in this test.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE = path.resolve(HERE, '..', '..', '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(PACKAGE, 'blueprint.json'), 'utf8'));
const DEFAULTS_NAME = 'video-defaults_coNNtent_NN.md';
const DEFAULTS = path.join(PACKAGE, 'defaults', DEFAULTS_NAME);

test('the package ships the conforming defaults name and no stale copy', () => {
  assert.ok(fs.existsSync(DEFAULTS), `${DEFAULTS_NAME} ships in defaults/`);
  assert.equal(
    fs.existsSync(path.join(PACKAGE, 'defaults', 'video-defaults_NN.md')),
    false,
    'the non-conforming video-defaults_NN.md is not shipped',
  );
});

test('the shipped defaults pin follows the package version', () => {
  const text = fs.readFileSync(DEFAULTS, 'utf8');
  assert.match(text, new RegExp(`^blueprint_version: "${MANIFEST.version}"$`, 'm'));
  assert.match(text, new RegExp(`^  name: "coNNtent_${MANIFEST.version}"$`, 'm'));
});

test('the package manifest and the blueprint spec agree on the version', () => {
  const spec = fs.readFileSync(path.join(PACKAGE, 'spec_NN.md'), 'utf8');
  assert.match(spec, new RegExp(`^blueprint_version: "${MANIFEST.version}"$`, 'm'));
});

test('the shipped defaults carry no level-3 index section', () => {
  const text = fs.readFileSync(DEFAULTS, 'utf8');
  assert.doesNotMatch(text, /^# NN index$/m);
});
