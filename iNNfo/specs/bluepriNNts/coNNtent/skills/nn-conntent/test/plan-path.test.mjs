/**
 * nn-conntent/test/plan-path.test.mjs
 *
 * The plan is persisted at `<episode>/plan.json` (not `<slug>_plan.md`), rewritten each
 * run, and the engine recomputes it and never trusts its body (capability
 * conntent-folder-contract "One Plan And One Ledger Location"; design D-S5; task 1c.7).
 *
 * The fixture is produced BY THE ENGINE, never by this test: the previous version wrote
 * `plan.json` itself, so it stayed green while nothing in `scripts/` imported
 * `planPath` and no run ever persisted a plan (#1125).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PLAN_FILENAME, planPath, planBodyIsTrusted, writePlanFile } from '../scripts/lib/plan.mjs';

const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));

/**
 * A plan body shaped like the one `produce` persists: the `plan_hash` of the episode and
 * the per-scene slice hashes the console reads back.
 */
const planBody = () => ({
  plan_hash: 'a'.repeat(64),
  total_usd: 0.42,
  models: ['wavespeed-ai/z-image/turbo'],
  blueprint_version: 'V_0-21-0',
  scenes: [
    { scene: 'one', slice_hash: 'b'.repeat(64) },
    { scene: 'two', slice_hash: 'c'.repeat(64) },
  ],
});

test('the plan lives at <episode>/plan.json, not <slug>_plan.md', () => {
  const root = tmp('plan-path-');
  const ep = path.join(root, 'episode-dir');
  fs.mkdirSync(ep, { recursive: true });
  const p = planPath({ dir: ep });
  assert.equal(p, path.join(ep, PLAN_FILENAME));
  assert.equal(PLAN_FILENAME, 'plan.json');

  writePlanFile({ dir: ep, plan: planBody() });

  assert.ok(fs.existsSync(path.join(ep, 'plan.json')), 'the writer persisted plan.json');
  assert.equal(fs.existsSync(path.join(ep, 'x_plan.md')), false);
  fs.rmSync(root, { recursive: true, force: true });
});

test('the writer round-trips the plan, and a rewrite replaces it', () => {
  const root = tmp('plan-write-');
  const ep = path.join(root, 'e');
  fs.mkdirSync(ep, { recursive: true });

  const first = writePlanFile({ dir: ep, plan: planBody() });
  assert.equal(first.path, planPath({ dir: ep }));
  assert.deepEqual(first.plan.scenes.map((s) => s.scene), ['one', 'two']);

  const rewritten = writePlanFile({
    dir: ep,
    plan: { ...planBody(), plan_hash: 'd'.repeat(64), scenes: [] },
  });
  const onDisk = JSON.parse(fs.readFileSync(planPath({ dir: ep }), 'utf8'));
  assert.equal(onDisk.plan_hash, 'd'.repeat(64), 'a later run rewrites the plan');
  assert.deepEqual(onDisk.scenes, []);
  assert.equal(rewritten.plan.plan_hash, 'd'.repeat(64));

  // The write is atomic: a plan never leaves a half-written file behind.
  assert.deepEqual(
    fs.readdirSync(ep).filter((name) => name.endsWith('.tmp')),
    [],
    'no temp file is left behind',
  );
  fs.rmSync(root, { recursive: true, force: true });
});

test('the engine never trusts the persisted plan body', () => {
  // A stale hash in the file must not be treated as truth: the engine recomputes.
  const root = tmp('plan-body-');
  const ep = path.join(root, 'e');
  fs.mkdirSync(ep, { recursive: true });
  const p = planPath({ dir: ep });
  fs.writeFileSync(p, JSON.stringify({ plan_hash: 'stale', totalUsd: 999 }), 'utf8');
  assert.equal(planBodyIsTrusted(), false, 'the plan body is always recomputed, never trusted');
  fs.rmSync(root, { recursive: true, force: true });
});
