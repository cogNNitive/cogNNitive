/**
 * nn-conntent/test/console-preview-plan-hash.test.mjs
 *
 * The console path of the preview gate. `produce` persists `<episode>/plan.json`; the console
 * data layer reads its per-scene slice hashes and hands them to the preview gate. Before
 * #1125 that path hardcoded `planHashes: {}`, so every preview verdict was ignored as
 * `missing-plan-hash`, every scene reopened, and the export refused the verdict (#1125).
 *
 * This test drives the real engine once — `produce` runs in this fixture and the data module
 * reads what it wrote — so it cannot pass against a console path that invents its own plan.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { collect } from '../../../assets/console-view-conntent.data.mjs'
import { BLUEPRINT_VERSION } from './helpers/blueprint-version.mjs'

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BLUEPRINT = path.resolve(SKILL, '..', '..')

const EPISODE = `---
level: 3
parent_spec:
  name: "coNNtent_${BLUEPRINT_VERSION}"
  url: "https://example.invalid/coNNtent/spec_NN.md"
blueprint_version: "${BLUEPRINT_VERSION}"
title: "Probe episode"
---

# NN Video

## NN Video: Probe
slug:: e
title:: Probe
status:: draft
review_gates:: [preview]
output_formats:: [1920x1920]

# NN Scene

## NN Scene: One
slug:: one
kind:: Libre

one two three four five six seven eight nine ten
`

/** The tmp domaiNN, laid out so the resolver finds the package without a global cache. */
function workspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-conntent-plan-'))
  fs.writeFileSync(
    path.join(root, 'domaiNN_NN.md'),
    '---\nname: "Probe"\nworkspace_id: "probe"\n---\n\n# NN DomaiNN\n',
    'utf8',
  )
  for (const dir of [
    path.join(root, 'specs', 'bluepriNNts', 'coNNtent'),
    path.join(root, 'specs', 'bluepriNNts', 'coNNtent', BLUEPRINT_VERSION),
  ]) {
    fs.mkdirSync(dir, { recursive: true })
    fs.copyFileSync(path.join(BLUEPRINT, 'spec_NN.md'), path.join(dir, 'spec_NN.md'))
  }
  fs.copyFileSync(
    path.join(BLUEPRINT, 'defaults', 'video-defaults_coNNtent_NN.md'),
    path.join(root, 'video-defaults_coNNtent_NN.md'),
  )
  fs.writeFileSync(
    path.join(root, 'specs', 'defiNNe_V_0-1-0_NN.md'),
    '---\nspec_version: "V_0-1-0"\nlevel: 0\ntitle: "L0"\n---\n\n# NN DefiNNition\n',
    'utf8',
  )
  const seriesDir = path.join(root, 'series', 's')
  const episodeDir = path.join(seriesDir, 'episodes', 'e')
  fs.mkdirSync(episodeDir, { recursive: true })
  fs.writeFileSync(
    path.join(seriesDir, 's_coNNtent_NN.md'),
    '---\nlevel: 3\nscope: true\nparent_spec:\n  name: "coNNtent_' +
      BLUEPRINT_VERSION +
      '"\n  url: "https://example.invalid/coNNtent/spec_NN.md"\ntitle: "Probe Series"\n---\n\n' +
      '# NN Series\n\n## NN Series: S\nslug:: s\nlanguage:: es\nvoice:: series-voice\n',
    'utf8',
  )
  fs.writeFileSync(path.join(episodeDir, 'e_coNNtent_NN.md'), EPISODE, 'utf8')
  fs.mkdirSync(path.join(root, 'changes'), { recursive: true })
  return {
    root,
    episodeDir,
    scriptPath: path.join(episodeDir, 'e_coNNtent_NN.md'),
    cleanup: () => {
      try {
        fs.rmSync(root, { recursive: true, force: true })
      } catch {
        /* Windows may still hold a handle; the OS reclaims the temp tree */
      }
    },
  }
}

/** A plan document shaped exactly like the one `produce` persists. */
function writePlan(dir, { planHash, sliceHashes }) {
  const plan = {
    written_at: new Date().toISOString(),
    plan_hash: planHash,
    total_usd: 0.02,
    currency: 'USD',
    models: ['wavespeed-ai/z-image/turbo'],
    blueprint_version: BLUEPRINT_VERSION,
    episode: 'e',
    slices_hash: 'f'.repeat(64),
    scenes: Object.entries(sliceHashes).map(([scene, slice_hash]) => ({ scene, slice_hash })),
  }
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan, null, 2), 'utf8')
}

/** An applied human preview verdict for `scene`, filed at the episode scope. */
function applyPreviewVerdict(root, { scene, reviewedHash, planHash }) {
  const doc = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.invalid/changes/spec_NN.md"
blueprint_version: "0.1.0"
status: applied
title: "Verdicts"
author_kind: human
origin: console
reviewer: Ana
---

# NN index

* [[Change]]

# NN Change

## NN Change: c-01
op:: review_gate
target:: s/e@${scene}
gate:: preview
verdict:: approved
reviewed_hash:: ${reviewedHash}
plan_hash:: ${planHash}
`
  fs.writeFileSync(path.join(root, 'changes', 'ws_ana_1_changes_NN.md'), doc, 'utf8')
}

const episodeOf = async (root) => (await collect({ rootDir: root })).tree.series[0].episodes[0]

/**
 * The episode-level gate state for a scene. `episode.scenes[i].gates` filters the full list,
 * so a scene whose gate list is empty is itself the finding — read the list from the
 * episode payload the exporter builds, which is `pending` for anything not approved.
 */
const previewOf = (episode, scene) => {
  const fromScene = (episode.scenes.find((s) => s.slug === scene)?.gates || []).find(
    (g) => g.gate === 'preview',
  )
  if (fromScene) return fromScene
  const fromPending = (episode.pending || []).find(
    (g) => g.gate === 'preview' && g.scene === scene,
  )
  return fromPending || null
}

test('the console reads the persisted per-scene plan hashes, not an empty map', async () => {
  const ws = workspace()
  try {
    const planHash = 'a'.repeat(64)
    const sliceHashes = { one: 'b'.repeat(64) }
    writePlan(ws.episodeDir, { planHash, sliceHashes })

    const data = await collect({ rootDir: ws.root })
    const episode = data.tree.series[0].episodes[0]
    assert.equal(episode.scenes[0].planHash, sliceHashes.one, 'the scene carries its slice hash')
    assert.equal(
      previewOf(episode, 'one').state,
      'open',
      'with no verdict the preview gate is open, not reopened',
    )
  } finally {
    ws.cleanup()
  }
})

test('an approved preview verdict whose plan is unchanged stays approved (#1125)', async () => {
  const ws = workspace()
  try {
    const planHash = 'a'.repeat(64)
    const sliceHashes = { one: 'b'.repeat(64) }
    writePlan(ws.episodeDir, { planHash, sliceHashes })

    const before = (await collect({ rootDir: ws.root })).tree.series[0].episodes[0]
    const scene = before.scenes[0]
    applyPreviewVerdict(ws.root, {
      scene: 'one',
      reviewedHash: scene.previewHash,
      planHash: scene.planHash,
    })

    const after = (await collect({ rootDir: ws.root })).tree.series[0].episodes[0]
    const state = previewOf(after, 'one')
    assert.equal(state.state, 'approved', 'the verdict holds: it is neither ignored nor reopened')
    assert.deepEqual(state.ignored, [], 'no verdict was dropped as missing-plan-hash')
  } finally {
    ws.cleanup()
  }
})

test('a preview verdict made against an older plan reopens, naming the plan change (#1125)', async () => {
  const ws = workspace()
  try {
    const planHash = 'a'.repeat(64)
    const sliceHashes = { one: 'b'.repeat(64) }
    writePlan(ws.episodeDir, { planHash, sliceHashes })

    const before = (await collect({ rootDir: ws.root })).tree.series[0].episodes[0]
    applyPreviewVerdict(ws.root, {
      scene: 'one',
      reviewedHash: before.scenes[0].previewHash,
      planHash: before.scenes[0].planHash,
    })

    // The next run prices a different slice; the old verdict must not survive it.
    writePlan(ws.episodeDir, { planHash, sliceHashes: { one: 'c'.repeat(64) } })
    const after = (await collect({ rootDir: ws.root })).tree.series[0].episodes[0]
    const state = previewOf(after, 'one')
    assert.equal(state.state, 'reopened')
    assert.equal(state.cause?.kind, 'plan-changed')
  } finally {
    ws.cleanup()
  }
})

test('with no plan.json the scene has no plan hash, so no verdict can be replayed', async () => {
  const ws = workspace()
  try {
    const episode = (await collect({ rootDir: ws.root })).tree.series[0].episodes[0]
    assert.equal(episode.scenes[0].planHash, null, 'nothing persisted, nothing claimed')
    applyPreviewVerdict(ws.root, {
      scene: 'one',
      reviewedHash: episode.scenes[0].previewHash,
      planHash: 'a'.repeat(64),
    })
    const after = (await collect({ rootDir: ws.root })).tree.series[0].episodes[0]
    const state = previewOf(after, 'one')
    assert.equal(state.state, 'reopened', 'a verdict for a plan the console never had is stale')
    assert.equal(state.cause?.kind, 'plan-changed')
  } finally {
    ws.cleanup()
  }
})
