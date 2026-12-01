/**
 * nn-conntent/test/skill-domain-setup.test.mjs
 *
 * Guard: SKILL.md and the Set up the Domain procedure document the domain Video
 * Defaults baseline consistently. The package document is the `blueprint` level
 * and applies on its own, so a fresh domain needs no copy. A model written outside
 * a changeset is MODEL_WITHOUT_RECORD and carries no lineage, so the documented
 * path never copies one; a domain override is a recorded change (design D16,
 * audit round 2).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillMd = fs.readFileSync(path.resolve(here, '..', 'SKILL.md'), 'utf8');
const setupProcedure = fs.readFileSync(
  path.resolve(here, '..', '..', '..', 'procedures', 'set_up_the_domain_procedures_NN.md'),
  'utf8',
);

test('SKILL.md names the package Video Defaults source and the domain-root name', () => {
  assert.match(skillMd, /Domain setup/i);
  assert.match(skillMd, /defaults\/video-defaults_coNNtent_NN\.md/);
  assert.match(skillMd, /video-defaults_coNNtent_NN\.md/);
});

test('SKILL.md lets the package baseline apply and forbids copying the model', () => {
  assert.match(skillMd, /needs no copy/i);
  assert.match(skillMd, /MODEL_WITHOUT_RECORD/);
  assert.doesNotMatch(
    skillMd,
    /cp <bluepriNNt package>\/defaults\//,
    'the skill must not tell the agent to copy a model document into a domain',
  );
});

test('the Set up the Domain procedure does not create a lineage-less defaults document', () => {
  assert.match(setupProcedure, /MODEL_WITHOUT_RECORD/);
  assert.doesNotMatch(setupProcedure, /copied unchanged from the package/);
  assert.doesNotMatch(
    setupProcedure,
    /add_model` for\s+`video-defaults_coNNtent/,
    'the defaults is not created by add_model in this procedure',
  );
});
