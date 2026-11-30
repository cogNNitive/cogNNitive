/**
 * nn-conntent/scripts/lib/plan.mjs
 *
 * The plan identity: the cost estimator stamps `plan_hash` (sha256 of the normalized
 * script text, the chosen models and the resolved unit prices) and the estimated total
 * onto the first line of the plan document. `produce --approve <plan_hash>` compares
 * that hash, so a price change or a model change invalidates a stale approval by
 * construction.
 *
 * There is no approval file: the decision lives in the Episode's `status::` and in the
 * console verdicts, and nothing on disk can be hand-edited into consent.
 *
 * `plan.json` IS persisted (see `writePlanFile`), but only as a record of what the run
 * priced: the console reads it to compare a preview verdict against the episode hash and
 * the per-scene slice hashes, and the engine recomputes it on every run.
 *
 * Zero external dependencies. ESM module.
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { normalizeModelId } from './video-guard.mjs'
import { canonicalJson, sha256Hex } from './canonical.mjs'

/** The persisted plan location: `<episode>/plan.json` (design D-S5; conntent-run-facts). */
export const PLAN_FILENAME = 'plan.json'
export const planPath = ({ dir }) => path.join(dir, PLAN_FILENAME)

/**
 * Persist the plan before any spend: `<episode>/plan.json`, rewritten every run.
 *
 * The body is a record, never an approval (see `planBodyIsTrusted`): `produce` writes it so
 * the console can read the episode `plan_hash` and the per-scene slice hashes a preview
 * verdict is compared against (#1125). Without the file the console fed the preview gate
 * `planHashes: {}`, so every verdict reopened as `plan-hash-missing` and the export refused
 * it.
 *
 * The write is atomic (temp file + rename in the same directory), so a reader never sees a
 * half-written plan.
 *
 * @param {{ dir: string, plan: Record<string, unknown> }} input
 * @returns {{ path: string, plan: Record<string, unknown> }}
 */
export function writePlanFile({ dir, plan }) {
  if (!dir) throw new Error('plan: writePlanFile needs the episode directory')
  const target = planPath({ dir })
  const body = { written_at: new Date().toISOString(), ...plan }
  fs.mkdirSync(dir, { recursive: true })
  const temp = `${target}.${process.pid}.tmp`
  fs.writeFileSync(temp, JSON.stringify(body, null, 2) + '\n', 'utf8')
  fs.renameSync(temp, target)
  return { path: target, plan: body }
}

/**
 * Reads the persisted plan back. A missing, unreadable or plan-less file reads as `null`:
 * the caller keeps whatever it knows and the engine recomputes regardless.
 * @param {string} dir
 * @returns {{ plan_hash: string|null, total_usd: number|null, models: string[],
 *   blueprint_version: string|null, scenes: Array<{ scene: string, slice_hash: string }> } | null}
 */
export function readPlanFile(dir) {
  let raw
  try {
    raw = JSON.parse(fs.readFileSync(planPath({ dir }), 'utf8'))
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object') return null
  const scenes = Array.isArray(raw.scenes)
    ? raw.scenes
        .filter((entry) => entry && typeof entry.scene === 'string' && entry.slice_hash)
        .map((entry) => ({ scene: entry.scene, slice_hash: String(entry.slice_hash) }))
    : []
  return {
    plan_hash: typeof raw.plan_hash === 'string' ? raw.plan_hash : null,
    total_usd: Number.isFinite(raw.total_usd) ? raw.total_usd : null,
    models: Array.isArray(raw.models) ? raw.models.map(String) : [],
    blueprint_version:
      typeof raw.blueprint_version === 'string' ? raw.blueprint_version : null,
    scenes,
  }
}

/**
 * The per-scene plan hashes a preview verdict is compared against: `scene slug -> slice
 * hash`, read from the persisted plan. An absent scene has no entry, so the gate stays
 * `open` for it and no verdict can be replayed against a plan that never covered it.
 * @param {{ scenes: Array<{ scene: string, slice_hash: string }> }} plan
 * @returns {Record<string, string>}
 */
export function planHashesOf(plan) {
  return Object.fromEntries((plan?.scenes || []).map((entry) => [entry.scene, entry.slice_hash]))
}

/**
 * The engine never trusts a persisted plan body: it recomputes every run. This is a
 * declarative companion (always false) that documents the invariant.
 */
export const planBodyIsTrusted = () => false

/**
 * Canonical JSON of the chosen models: undefined/null dropped, keys sorted.
 * @param {Record<string, string | null | undefined>} models
 * @returns {string}
 */
function canonicalModels(models = {}) {
  const out = {}
  for (const key of Object.keys(models).sort()) {
    if (models[key] !== undefined && models[key] !== null) out[key] = normalizeModelId(models[key])
  }
  return JSON.stringify(out)
}

/**
 * Canonical JSON of the resolved unit prices, so a price change invalidates an approval.
 * @param {Record<string, string | number | null | undefined>} prices
 * @returns {string}
 */
function canonicalPrices(prices = {}) {
  const out = {}
  for (const key of Object.keys(prices || {}).sort()) {
    const value = prices[key]
    if (value === undefined || value === null) continue
    out[key] = String(value)
  }
  return JSON.stringify(out)
}

/**
 * @param {string} scriptContent
 * @param {Record<string, string | null | undefined>} [models] Explicitly chosen models (image/tts/avatar).
 * @param {Record<string, string | number | null | undefined>} [prices] Resolved unit prices.
 * @returns {string} Hex sha256
 */
export function computePlanHash(scriptContent, models = {}, prices = {}) {
  const normalized = String(scriptContent)
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter(
      (line) =>
        !/^\s*(status|delivered_version|review)::/i.test(line) &&
        !/^\s*knowledge_version:\s*/i.test(line),
    )
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .trim()
  return crypto
    .createHash('sha256')
    .update(normalized)
    .update('\n:::\n')
    .update(canonicalModels(models))
    .update('\n:::\n')
    .update(canonicalPrices(prices))
    .digest('hex')
}

/**
 * The machine-readable stamp: an HTML comment that MUST be the first line of the plan.
 * @param {{ planHash: string, totalUsd: number, models: string[] }} s
 * @returns {string}
 */
export function formatStamp({ planHash, totalUsd, models }) {
  return (
    '<!-- plan_hash: ' +
    planHash +
    ' total_usd: ' +
    totalUsd +
    ' models: ' +
    models.join(',') +
    ' -->'
  )
}

const STAMP_RE =
  /^<!-- plan_hash: ([0-9a-f]{64}) total_usd: ([0-9]+(?:\.[0-9]+)?) models: ([^\r\n]*?) -->/

/**
 * Reads the stamp from the first line of a generated plan. Nothing else in the
 * document is trusted. A malformed or non-finite total yields nulls.
 * @param {string} markdown
 * @returns {{ planHash: string | null, totalUsd: number | null, models: string[] | null }}
 */
export function parsePlanMarkdown(markdown) {
  const m = STAMP_RE.exec(String(markdown).replace(/^\uFEFF/, ''))
  const total = m ? Number(m[2]) : NaN
  if (!m || !Number.isFinite(total)) return { planHash: null, totalUsd: null, models: null }
  return { planHash: m[1], totalUsd: total, models: m[3] ? m[3].split(',') : [] }
}

/* ── Per-scene slices (design D-P1, X3; capability conntent-run-facts) ───────── */

/** The fields of one plan item that carry its price identity. */
function canonicalItem(item = {}) {
  return {
    kind: item.kind ?? null,
    model: item.model ?? null,
    cache_key: item.cache_key ?? null,
    units: item.units ?? 0,
    unit_price:
      item.unit_price === undefined || item.unit_price === null ? null : String(item.unit_price),
    price_date: item.price_date ?? null,
  }
}

/**
 * The plan slice hash of one scene. Cached items stay in `items` with their price, so a
 * cache change only alters the hash through `cache_key`.
 * @param {string} scene
 * @param {Array<Record<string, unknown>>} items
 * @returns {string}
 */
export function planSliceHash(scene, items = []) {
  return sha256Hex(canonicalJson({ scene: String(scene), items: items.map(canonicalItem) }))
}

/**
 * Build the slices of a plan from resolved scenes (`{ scene, items }`). The order is the
 * document order; only the episode hash sorts them.
 * @param {Array<{ scene: string, items?: Array<Record<string, unknown>> }>} scenes
 */
export function buildPlanSlices(scenes = []) {
  return scenes.map((entry) => ({
    scene: String(entry.scene),
    items: entry.items || [],
    slice_hash: planSliceHash(entry.scene, entry.items || []),
  }))
}

/**
 * The `plan.json` body for one estimate: the episode hash, what it was priced with, and one
 * slice per scene so the console can compare a preview verdict against the plan (#1125).
 * @param {{ episode: string, estimate: object }} input
 */
export function buildPlanDocument({ episode, estimate }) {
  // Keyed by the SLUG, never the lowered `id` (`scene_one`): the preview gate looks a scene
  // up by the slug it shares with the console, so a slice filed under the id is dead weight.
  const scenes = (estimate.scenes || []).map((scene) => {
    const name = String(scene.sceneSlug || scene.scene || scene.sceneId || scene.sceneNumber)
    return { scene: name, slice_hash: planSliceHash(name, scene.planSliceItems || []) }
  })
  return {
    plan_hash: estimate.planHash,
    total_usd: estimate.summary?.grandTotalCost ?? null,
    currency: estimate.summary?.currency || 'USD',
    models: estimate.planModels || [],
    blueprint_version: estimate.blueprintVersion ?? null,
    episode: String(episode),
    slices_hash: episodePlanHash({
      episode,
      blueprintVersion: estimate.blueprintVersion ?? null,
      slices: scenes,
    }),
    scenes,
  }
}

/**
 * The episode `plan_hash`: canonical `{episode, blueprint_version, slices[]}` with the
 * slices sorted by scene, so a one-scene edit changes only that slice and the episode hash.
 * @param {{ episode: string, blueprintVersion?: string|null, slices?: Array<{ scene: string, slice_hash: string }> }} input
 */
export function episodePlanHash({ episode, blueprintVersion, slices = [] }) {
  const sorted = [...slices].sort((a, b) => (a.scene < b.scene ? -1 : a.scene > b.scene ? 1 : 0))
  return sha256Hex(
    canonicalJson({
      episode: String(episode),
      blueprint_version: blueprintVersion === undefined ? null : blueprintVersion,
      slices: sorted.map((slice) => ({ scene: String(slice.scene), slice_hash: slice.slice_hash })),
    }),
  )
}
