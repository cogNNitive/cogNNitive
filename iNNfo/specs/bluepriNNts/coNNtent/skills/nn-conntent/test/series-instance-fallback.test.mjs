/**
 * nn-conntent/test/series-instance-fallback.test.mjs
 *
 * Defensive fallback for the `add_model` marker gap (defect #5 of the coNNtent
 * blueprint package audit): `isScopeDoc()` requires frontmatter `scope: true`,
 * and the documented authoring path did not write it, so every series authored
 * before the fix was invisible and the engine reported "available: Libre".
 *
 * The marker stays the primary rule. When no `scope: true` document exists, the
 * single `<series>_coNNtent_NN.md` Series instance model is the series document,
 * and the series root is the folder that holds it.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { findSeriesDocument, loadSeriesGrammar } from '../scripts/lib/kinds.mjs';
import { findSeriesRoot } from '../scripts/lib/video-scope.mjs';

const seriesDoc = (kind, { marker = false } = {}) => `---
level: 3
${marker ? 'scope: true\n' : ''}title: "Test series"
---

# NN Series

## NN Series: Test
slug:: test
language:: es

# NN Scene Kind

## NN Scene Kind: ${kind}
slug:: ${kind.toLowerCase()}
role:: hook
narration:: on
`;

const EPISODE = '---\nlevel: 3\ntitle: "Episode"\n---\n\n# NN Video\n';

function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-series-fallback-'));
  fs.writeFileSync(path.join(root, 'domaiNN_NN.md'), '---\ntitle: d\n---\n\n# NN DomaiNN\n');
  const series = path.join(root, 'series', 'test');
  fs.mkdirSync(series, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(series, name), text, 'utf8');
  }
  const episode = path.join(series, 'assets', 'ep');
  fs.mkdirSync(episode, { recursive: true });
  fs.writeFileSync(path.join(episode, 'ep_coNNtent_NN.md'), EPISODE, 'utf8');
  return { root, series, episode };
}

test('a marker-less Series instance model is the series document and its kinds load', () => {
  const ws = fixture({ 'test_coNNtent_NN.md': seriesDoc('Gancho') });
  try {
    assert.equal(findSeriesRoot(ws.episode), ws.series);
    assert.equal(path.basename(findSeriesDocument(ws.series)), 'test_coNNtent_NN.md');
    const grammar = loadSeriesGrammar(ws.episode);
    assert.deepEqual(Object.keys(grammar.kinds), ['Gancho']);
  } finally {
    fs.rmSync(ws.root, { recursive: true, force: true });
  }
});

test('a scope-marked document still wins over the instance-model fallback', () => {
  const ws = fixture({
    'test_coNNtent_NN.md': seriesDoc('Unmarked'),
    'test_marker_NN.md': seriesDoc('Marked', { marker: true }),
  });
  try {
    assert.equal(path.basename(findSeriesDocument(ws.series)), 'test_marker_NN.md');
    const grammar = loadSeriesGrammar(ws.episode);
    assert.deepEqual(Object.keys(grammar.kinds), ['Marked']);
  } finally {
    fs.rmSync(ws.root, { recursive: true, force: true });
  }
});

test('two instance models are ambiguous and define no series (a single one is required)', () => {
  const ws = fixture({
    'a_coNNtent_NN.md': seriesDoc('One'),
    'b_coNNtent_NN.md': seriesDoc('Two'),
  });
  try {
    assert.equal(findSeriesDocument(ws.series), null);
    const grammar = loadSeriesGrammar(ws.episode);
    assert.deepEqual(grammar.kinds, {});
    assert.equal(grammar.doc, null);
  } finally {
    fs.rmSync(ws.root, { recursive: true, force: true });
  }
});
