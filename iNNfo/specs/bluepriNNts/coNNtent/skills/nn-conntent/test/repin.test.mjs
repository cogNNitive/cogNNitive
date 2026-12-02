/**
 * nn-conntent/test/repin.test.mjs
 *
 * `produce --repin` moves an old blueprint pin through a `repin_blueprint` changeset
 * (the only supported way to repoint a model), never by patching frontmatter. This
 * pins the two atomic repins that land on the unversioned family `coNNtent` with the
 * installed `blueprint_version`, the dry-run render, the written proposal and the
 * applied result.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildRepinChanges, repin, REPIN_FAMILY } from '../scripts/lib/repin.mjs';
import { assertProducible, readEpisode } from '../scripts/lib/episode.mjs';
import { installedBlueprintVersion } from '../scripts/lib/pipeline.mjs';
import { executeChangesetApply } from '../scripts/lib/nn-core.generated.cjs';
import { parseFlags } from '../scripts/produce.mjs';

const SPEC_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/coNNtent/spec_NN.md';
const INSTALLED = installedBlueprintVersion();
/** The package's own spec, written into the fixture so resolution never needs the network. */
const PACKAGE_SPEC = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'spec_NN.md',
);

function domain() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-repin-'));
  fs.writeFileSync(
    path.join(root, 'domaiNN_NN.md'),
    '---\nlevel: 3\ntitle: "D"\nworkspace_id: "repin-test"\n---\n\n# NN DomaiNN\n',
    'utf8',
  );
  // A hydrated domain carries the package under specs/; the apply resolves the parent
  // blueprint from there, so the offline verification run never reaches the network.
  const pkgDir = path.join(root, 'specs', 'bluepriNNts', 'coNNtent');
  fs.mkdirSync(path.join(pkgDir, INSTALLED), { recursive: true });
  fs.copyFileSync(PACKAGE_SPEC, path.join(pkgDir, 'spec_NN.md'));
  fs.copyFileSync(PACKAGE_SPEC, path.join(pkgDir, INSTALLED, 'spec_NN.md'));
  const series = path.join(root, 'series', 's');
  const episode = path.join(series, 'episodes', 'e');
  fs.mkdirSync(episode, { recursive: true });
  fs.writeFileSync(
    path.join(series, 's_coNNtent_NN.md'),
    '---\nlevel: 3\ntitle: "S"\n---\n\n# NN Series\n\n## NN Series: S\nslug:: s\n',
    'utf8',
  );
  const script = path.join(episode, 'e_coNNtent_NN.md');
  fs.writeFileSync(
    script,
    `---
level: 3
parent_spec:
  name: "coNNtent"
  url: "${SPEC_URL}"
knowledge_version: "V_0-1-0"
blueprint_version: "V_0-35-0"
title: "e"
---

# NN Video
## NN Video: e
slug:: e
status:: draft
`,
    'utf8',
  );
  return { root, script, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('an old pin lands on the installed version and the unversioned family in two repins', () => {
  const changes = buildRepinChanges({
    modelId: 's/e',
    parentSpec: { name: 'coNNtent' },
    blueprintVersion: 'V_0-35-0',
    installedVersion: INSTALLED,
    specUrl: SPEC_URL,
  });
  assert.equal(changes.length, 2);
  assert.deepEqual(
    changes.map((c) => [c.op, c.target, c.from, c.to]),
    [
      ['repin_blueprint', 's/e', 'coNNtent', `coNNtent_${INSTALLED}`],
      ['repin_blueprint', 's/e', `coNNtent_${INSTALLED}`, REPIN_FAMILY],
    ],
  );
  assert.ok(changes.every((c) => c.blueprint_url === SPEC_URL));
  assert.ok(changes.every((c) => c.evidence === 'decision'));
  // The pair is not a cancellation; the returning hop says so where a reviewer reads it.
  assert.match(changes[1].notes, /versioned hop writes blueprint_version/);
});

test('an already family-named document only needs the pin moved; a current one needs nothing', () => {
  const versioned = buildRepinChanges({
    modelId: 's/e',
    parentSpec: { name: `coNNtent_${INSTALLED}` },
    blueprintVersion: INSTALLED,
    installedVersion: INSTALLED,
    specUrl: SPEC_URL,
  });
  assert.equal(versioned.length, 1);
  assert.equal(versioned[0].from, `coNNtent_${INSTALLED}`);
  assert.equal(versioned[0].to, REPIN_FAMILY);
  assert.equal(
    buildRepinChanges({
      modelId: 's/e',
      parentSpec: { name: REPIN_FAMILY },
      blueprintVersion: INSTALLED,
      installedVersion: INSTALLED,
      specUrl: SPEC_URL,
    }).length,
    0,
  );
});

test('a document with no parent_spec.name still moves its pin', () => {
  const changes = buildRepinChanges({
    modelId: 's/e',
    parentSpec: undefined,
    blueprintVersion: 'V_0-35-0',
    installedVersion: INSTALLED,
    specUrl: SPEC_URL,
  });
  assert.equal(changes.length, 2);
  assert.equal(changes[0].from, undefined);
});

test('--dry-run prints the sealed changeset and writes nothing', async () => {
  const ws = domain();
  const before = fs.readFileSync(ws.script, 'utf8');
  try {
    const out = await repin({ episodePath: ws.script, dryRun: true });
    assert.equal(out.status, 'written');
    assert.match(out.message, /Two atomic repins by design/, 'the dry-run output explains the pair');
    assert.match(out.text, /^status: proposed$/m);
    assert.match(out.text, /^proposal_sha: [0-9a-f]{64}$/m);
    assert.match(out.text, /op:: repin_blueprint/);
    assert.match(out.text, /target:: s\/e/);
    assert.match(out.text, /to:: coNNtent$/m);
    assert.equal(fs.readFileSync(ws.script, 'utf8'), before, 'the episode is untouched');
    assert.equal(fs.existsSync(path.join(ws.root, 'changes')), false, 'no proposal is written');
  } finally {
    ws.cleanup();
  }
});

test('without --dry-run it writes a proposal the engine applies, and the frontmatter is never patched', async () => {
  const ws = domain();
  const before = fs.readFileSync(ws.script, 'utf8');
  try {
    const out = await repin({ episodePath: ws.script, dryRun: false });
    assert.equal(out.status, 'written');
    assert.ok(fs.existsSync(out.file), 'a changeset lands under changes/');
    assert.equal(fs.readFileSync(ws.script, 'utf8'), before, 'writing the proposal does not touch the model');

    const result = await executeChangesetApply(ws.root, out.file);
    assert.equal(result.status, 'applied', JSON.stringify(result.errors || []));
    const after = fs.readFileSync(ws.script, 'utf8');
    assert.match(after, /^  name: "coNNtent"$/m);
    assert.match(after, new RegExp(`^blueprint_version: "${INSTALLED}"$`, 'm'));
    assert.doesNotThrow(() => assertProducible(readEpisode(ws.script), INSTALLED));
  } finally {
    ws.cleanup();
  }
});

test('produce parses --repin and --repin --dry-run', () => {
  assert.equal(parseFlags(['e', '--repin']).repin, true);
  assert.equal(parseFlags(['e', '--repin', '--dry-run']).repin, true);
  assert.equal(parseFlags(['e', '--repin', '--dry-run']).dryRun, true);
});
