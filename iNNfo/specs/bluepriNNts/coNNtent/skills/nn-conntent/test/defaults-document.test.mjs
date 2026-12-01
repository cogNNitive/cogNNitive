/**
 * nn-conntent/test/defaults-document.test.mjs
 *
 * The engine reads the Video Defaults document by its conforming name
 * (`video-defaults_coNNtent_NN.md`) first and still accepts the legacy
 * `video-defaults_NN.md` several shipped domains hold. This pins both halves:
 * a new domain gets the conforming name, an existing one keeps working, and the
 * conforming copy wins when a domain somehow holds both.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { findDefaultsDocument, loadCascadeBags } from '../scripts/lib/video-scope.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE = path.resolve(HERE, '..', '..', '..');

const DEFAULTS = (transition) => `---
level: 3
title: "Video Defaults"
---

# NN Video Defaults

## NN Video Defaults: Defaults
transition:: ${transition}
`;

function domain({ conforming, legacy } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-defaults-doc-'));
  fs.writeFileSync(path.join(root, 'domaiNN_NN.md'), '---\ntitle: d\n---\n\n# NN DomaiNN\n');
  if (conforming) {
    fs.writeFileSync(path.join(root, 'video-defaults_coNNtent_NN.md'), DEFAULTS(conforming));
  }
  if (legacy) {
    fs.writeFileSync(path.join(root, 'video-defaults_NN.md'), DEFAULTS(legacy));
  }
  const episode = path.join(root, 'series', 's', 'episodes', 'e');
  fs.mkdirSync(episode, { recursive: true });
  const script = path.join(episode, 'e_coNNtent_NN.md');
  fs.writeFileSync(script, '---\nlevel: 3\ntitle: e\n---\n\n# NN Video\n');
  return { root, script };
}

test('the shipped package defaults use the conforming name', () => {
  const found = findDefaultsDocument(path.join(PACKAGE, 'defaults'));
  assert.equal(path.basename(found), 'video-defaults_coNNtent_NN.md');
});

test('the conforming name is preferred and the legacy name is accepted', () => {
  const both = domain({ conforming: 'fade', legacy: 'wipe' });
  const legacyOnly = domain({ legacy: 'wipe' });
  const conformingOnly = domain({ conforming: 'fade' });
  try {
    assert.equal(
      path.basename(findDefaultsDocument(both.root)),
      'video-defaults_coNNtent_NN.md',
    );
    assert.equal(path.basename(findDefaultsDocument(legacyOnly.root)), 'video-defaults_NN.md');
    assert.equal(
      path.basename(findDefaultsDocument(conformingOnly.root)),
      'video-defaults_coNNtent_NN.md',
    );
    assert.equal(findDefaultsDocument(domain().root), null);
  } finally {
    for (const ws of [both, legacyOnly, conformingOnly]) {
      fs.rmSync(ws.root, { recursive: true, force: true });
    }
  }
});

test('the cascade reads a conforming domain defaults document', () => {
  const ws = domain({ conforming: 'fade' });
  try {
    const bags = loadCascadeBags(ws.script);
    assert.equal(bags.domain.transition, 'fade');
  } finally {
    fs.rmSync(ws.root, { recursive: true, force: true });
  }
});

test('the cascade still reads a legacy domain defaults document', () => {
  const ws = domain({ legacy: 'wipe' });
  try {
    const bags = loadCascadeBags(ws.script);
    assert.equal(bags.domain.transition, 'wipe');
  } finally {
    fs.rmSync(ws.root, { recursive: true, force: true });
  }
});
