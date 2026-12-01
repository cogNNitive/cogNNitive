/**
 * nn-conntent/test/blueprint-defaults-pin.test.mjs
 *
 * Guard for the shipped Video Defaults document (defects #1 and #2 of the
 * coNNtent blueprint package audit):
 *   - its `blueprint_version` follows the package version in `blueprint.json`,
 *     so the pin cannot drift for a whole release again;
 *   - its `parent_spec.name` is the unversioned family `coNNtent`, like every
 *     other model of the package. A versioned name makes the console resolve
 *     two view trees for one blueprint and fail with VIEWS_INVALID;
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
});

test('every shipped model names the unversioned coNNtent family', () => {
  // A versioned `parent_spec.name` splits the console's view discovery into two
  // trees (VIEWS_INVALID), so the family is the only name any model may carry.
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('_NN.md')) {
        const text = fs.readFileSync(full, 'utf8');
        const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
        const name = match && /^  name: "?([^"\r\n]+)"?$/m.exec(match[1]);
        if (!name) continue;
        if (/^coNNtent_V_/.test(name[1].trim())) {
          offenders.push(path.relative(PACKAGE, full));
        }
      }
    }
  };
  walk(PACKAGE);
  assert.deepEqual(offenders, [], 'no shipped model may name a versioned coNNtent parent_spec');
});

test('the package manifest and the blueprint spec agree on the version', () => {
  const spec = fs.readFileSync(path.join(PACKAGE, 'spec_NN.md'), 'utf8');
  assert.match(spec, new RegExp(`^blueprint_version: "${MANIFEST.version}"$`, 'm'));
});

test('the shipped defaults carry no level-3 index section', () => {
  const text = fs.readFileSync(DEFAULTS, 'utf8');
  assert.doesNotMatch(text, /^# NN index$/m);
});
