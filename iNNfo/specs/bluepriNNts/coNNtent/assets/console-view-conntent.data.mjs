/**
 * coNNtent/assets/console-view-conntent.data.mjs
 *
 * Export-time facts for the unified `conntent` view (capability conntent-domain-console;
 * design D-C3; tasks 4b.1/4b.2). It calls the engine modules — layout, cascade, gates,
 * review-hash, library — and never re-implements them, so the console shows the same
 * effective value, source level and hash the engine uses.
 *
 * The exporter calls `collect({ rootDir, models })` and hands the JSON to the view as
 * `ctx.viewData`.
 */

import { readdir, readFile } from 'node:fs/promises'
import fs from 'node:fs'
import { join } from 'node:path'

import { loadKnowledgeModel } from '../skills/nn-conntent/scripts/lib/knowledge-model.mjs'
import { bagsToChain, loadCascadeBags, withScriptPresets } from '../skills/nn-conntent/scripts/lib/video-scope.mjs'
import { resolve as resolveScope } from '../skills/nn-conntent/scripts/lib/nn-core.generated.cjs'
import { createCascade, resolveFit } from '../skills/nn-conntent/scripts/lib/cascade.mjs'
import { kindBagOf, loadSeriesGrammar } from '../skills/nn-conntent/scripts/lib/kinds.mjs'
import { assignLayersToScenes, parseOutputFormats } from '../skills/nn-conntent/scripts/scene-compiler.mjs'
import { lowerEpisode, scriptSubjectsFromScenes } from '../skills/nn-conntent/scripts/lib/review-subject.mjs'
import { previewSubjectsFromScenes } from '../skills/nn-conntent/scripts/lib/preview-subject.mjs'
import { evaluateGate, readAppliedVerdicts, reopenCause } from '../skills/nn-conntent/scripts/lib/gates.mjs'
import { planHashesOf, readPlanFile } from '../skills/nn-conntent/scripts/lib/plan.mjs'
import { CacheManager } from '../skills/nn-conntent/scripts/cache-manager.mjs'
import { resolveDefaultCacheDir } from '../skills/nn-conntent/scripts/lib/video-guard.mjs'
import { ttsCachePathFor } from '../skills/nn-conntent/scripts/lib/avatar-jobs.mjs'
import { loadGuardWithVoices } from '../skills/nn-conntent/scripts/lib/guard-config.mjs'
import registry from '../skills/nn-conntent/scripts/lib/field-registry.generated.json' with { type: 'json' }

const EPISODE_DOC = /_coNNtent_NN\.md$/i
/** Extensions a scene still can be shown from, in the order we prefer them. */
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif'])
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov'])

async function listDir(dir) {
  try {
    return await readdir(dir, { withFileTypes: true })
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return []
    throw err
  }
}

/** Series folders under `series/`: a folder holding `<slug>_coNNtent_NN.md`. */
async function seriesDirs(rootDir) {
  const out = []
  for (const entry of await listDir(join(rootDir, 'series'))) {
    if (!entry.isDirectory()) continue
    const docs = (await listDir(join(rootDir, 'series', entry.name))).filter(
      (f) => f.isFile() && EPISODE_DOC.test(f.name),
    )
    if (docs.length > 0) out.push({ slug: entry.name, dir: join(rootDir, 'series', entry.name), docs })
  }
  return out.sort((a, b) => a.slug.localeCompare(b.slug))
}

/** Episode folders under `series/<s>/episodes/<slug>/`. */
async function episodeDirs(seriesDir) {
  const out = []
  for (const entry of await listDir(join(seriesDir, 'episodes'))) {
    if (!entry.isDirectory()) continue
    const dir = join(seriesDir, 'episodes', entry.name)
    const doc = (await listDir(dir)).find((f) => f.isFile() && EPISODE_DOC.test(f.name))
    if (doc) out.push({ slug: entry.name, dir, scriptPath: join(dir, doc.name) })
  }
  return out.sort((a, b) => a.slug.localeCompare(b.slug))
}

/**
 * A playable segment of the last primary output (spec S8: `<slug>_<output_formats[0]>.mp4`,
 * timed by its own `hyperframes/<W>x<H>/manifest.json`); no media is generated or embedded.
 */
async function renderedScenes(rootDir, episodeDir, primary) {
  const clips = new Map()
  if (!primary) return clips
  const primaryPath = join(episodeDir, primary.file)
  if (!fs.existsSync(primaryPath)) return clips
  const relative = rootRelative(rootDir, primaryPath)
  if (!relative) return clips
  let manifest
  try {
    manifest = JSON.parse(await readFile(join(episodeDir, 'hyperframes', primary.format, 'manifest.json'), 'utf8'))
  } catch {
    return clips
  }
  const fps = Number(manifest.fps)
  if (!Number.isFinite(fps) || fps <= 0) return clips
  for (const scene of manifest.tracks?.scenes || []) {
    const start = Number(scene.fromFrame) / fps
    const end = start + Number(scene.durationInFrames) / fps
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) continue
    const slug = String(scene.id || '').replace(/^scene_/, '')
    if (slug) clips.set(slug, `${relative}#t=${start.toFixed(3)},${end.toFixed(3)}`)
  }
  return clips
}

/** Every cascade field's effective value and source at one position. */
function fieldsFor(cascade, scene, layer, bags) {
  const out = {}
  const at = cascade.at(scene, layer)
  for (const [name, def] of Object.entries(registry.fields || {})) {
    if (!def || !def.cascade) continue
    const resolved = at.get(name)
    out[name] = { value: resolved.value, source: resolved.source }
    if (bags && (name === 'components' || name === 'sounds')) {
      const union = resolveScope(bagsToChain(bags), name, 'union')
      if (union.present && Array.isArray(union.value)) {
        const origins = Object.fromEntries((union.explain?.entries || []).map((entry) => [entry.name, entry.from?.scope || null]))
        const levels = [...new Set(Object.values(origins))]
        out[name] = { value: union.value.map((entry) => entry.name + '=' + entry.value),
          source: levels.length === 1 ? levels[0] : 'mixed', origins }
      }
    }
    // `fit` is keyed per asset/canvas relation and merges per key (spec S2): the engine's
    // own resolver normalizes a scalar to both keys before the union.
    if (bags && name === 'fit') {
      const fit = resolveFit(bags)
      if (fit.value) {
        const levels = [...new Set(Object.values(fit.source))]
        // Per-key origins only when the keys come from different levels; otherwise
        // `source` already names the one level (keeps the payload text-sized).
        out[name] = levels.length === 1
          ? { value: ['native=' + fit.value.native, 'mismatch=' + fit.value.mismatch], source: levels[0] }
          : { value: ['native=' + fit.value.native, 'mismatch=' + fit.value.mismatch], source: 'mixed', origins: fit.source }
      }
    }
  }
  return out
}

/** A path inside the domaiNN, addressed relative to the console at the domaiNN root. */
function rootRelative(rootDir, absPath) {
  const rel = path_relative(rootDir, absPath)
  return rel ? rel.split('\\').join('/') : null
}

function path_relative(from, to) {
  const f = String(from).replace(/\\/g, '/').replace(/\/+$/, '')
  const t = String(to).replace(/\\/g, '/')
  if (!t.startsWith(f)) return null
  return t.slice(f.length + 1)
}

/** The layers of one scene, in document order, with the pill data the view shows. */
function layersOf(sourceLayers, sceneSlug, episodeDir, rootDir, knowledgeId, sceneBags) {
  return (sourceLayers || [])
    .map((layer) => {
      const fields = layer.fields || {}
      const asset = fields.asset ? String(fields.asset) : ''
      const abs = asset ? join(episodeDir, asset) : null
      const ext = asset ? path_extname(asset) : ''
      const kind = IMAGE_EXT.has(ext) ? 'image' : VIDEO_EXT.has(ext) ? 'video' : fields.type ? String(fields.type) : ''
      const present = Boolean(abs && fs.existsSync(abs))
      return {
        elementId: knowledgeId + '@' + layer.slug,
        recordFields: { ...fields, name: layer.name, description: layer.description || '' },
        fields: fieldsFor(createCascade({ bags: { ...sceneBags, layer: fields } }), sceneSlug, layer.slug, { ...sceneBags, layer: fields }),
        slug: String(layer.slug || ''),
        name: String(layer.name || layer.slug || ''),
        type: fields.type ? String(fields.type) : '',
        style: fields.style ? String(fields.style) : '',
        text: fields.text ? String(fields.text) : '',
        asset,
        // The relative path the console can load, image or video, when the file exists.
        media: present ? rootRelative(rootDir, abs) : null,
        // Only an image can be a still; a video keeps its own thumbnail element.
        still: kind === 'image' && present ? rootRelative(rootDir, abs) : null,
        assetKind: kind,
        assetPresent: present,
      }
    })
}

function path_extname(p) {
  const m = /\.[^./\\]+$/.exec(String(p))
  return m ? m[0].toLowerCase() : ''
}

/** The fields whose origin a reviewer actually reads: render and delivery settings. */
const INHERIT_RELEVANT = new Set([
  'voice',
  'voice_model',
  'voice_speed',
  'voice_emotion',
  'language',
  'frame',
  'fit',
  'transition',
  'background_audio',
  'background_audio_volume',
  'character',
  'avatar_model',
  'avatar_resolution',
  'image_model',
  'image_size',
  'output_formats',
  'captions',
  'components',
])

/** The values a scene inherits, grouped by the level they come from. */
function inheritedSources(fields) {
  const out = []
  for (const [name, field] of Object.entries(fields || {})) {
    if (!INHERIT_RELEVANT.has(name)) continue
    if (!field || field.value === null || field.value === undefined || field.value === '') continue
    if (field.source === 'scene' || field.source === 'video' || field.source === 'layer') continue
    const def = registry.fields?.[name] || {}
    out.push({
      name,
      source: String(field.source),
      value: field.value,
      // The declared type drives the read-only widget the view renders.
      type: String(def.type || 'string'),
    })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * The episode's N outputs (spec S8), one per resolved `output_formats` entry, primary
 * first: the file name, its root-relative path once rendered, and the format's QA verdict
 * from the last `qa.json` (`passed`, `failed`, or null when QA has not judged it).
 */
async function episodeOutputs(rootDir, episodeDir, slug, formatsValue) {
  let formats = []
  try {
    formats = parseOutputFormats(formatsValue)
  } catch {
    return []
  }
  let checks = []
  try {
    checks = JSON.parse(await readFile(join(episodeDir, 'qa.json'), 'utf8')).checks || []
  } catch {
    /* no QA yet */
  }
  return formats.map(({ size }) => {
    const file = `${slug}_${size}.mp4`
    const abs = join(episodeDir, file)
    const own = checks.filter((c) => c && c.format === size)
    return {
      format: size,
      file,
      path: fs.existsSync(abs) ? rootRelative(rootDir, abs) : null,
      qa: own.length === 0 ? null : own.some((c) => c.status === 'fail') ? 'failed' : 'passed',
    }
  })
}

async function episodeFacts({ rootDir, series, episode, sourceHashes = {} }) {
  const model = loadKnowledgeModel(episode.scriptPath)
  const video = (model.elements?.Video || [])[0] || {}
  const fields = video.fields || {}
  const slug = String(fields.slug || video.slug || episode.slug)
  const modelId = `${series.slug}/${slug}`
  // The console payload addresses a distributed episode by its domain index id,
  // `<series>/<episode>`: the same id `produce` and apply_change resolve (#606).
  const knowledgeId = modelId
  const bags = withScriptPresets(loadCascadeBags(series.dir), model, episode.scriptPath)
  // The Video element's own fields are the innermost explicit level of the cascade.
  const videoBag = (model.elements?.Video || [])[0]?.fields || {}
  const cascadeBags = { ...bags, video: { ...(bags.video || {}), ...videoBag } }
  const cascade = createCascade({ model, scriptPath: episode.scriptPath, bags: cascadeBags })
  const grammar = loadSeriesGrammar(episode.dir)
  const language = cascade.at().get('language').value
  const reviewGates = cascade.at().get('review_gates').value
  const gateList = Array.isArray(reviewGates) ? reviewGates.map(String) : reviewGates ? [String(reviewGates)] : ['script', 'preview']

  const parsed = lowerEpisode({ model, bags, scriptDir: episode.dir })
  const scriptEntries = scriptSubjectsFromScenes(parsed.scenes || [], language, {}, sourceHashes)
  const verdicts = readAppliedVerdicts(rootDir, modelId)
  const persistedPlan = readPlanFile(episode.dir)
  const planHash = persistedPlan?.plan_hash ?? null

  const cacheManager = new CacheManager({ baseDir: resolveDefaultCacheDir(episode.dir), readOnly: true })
  // The same guard config every engine consumer uses, so the narration audio the view
  // offers is the cache entry `produce` will read (and not a look-alike key).
  const guardConfig = loadGuardWithVoices(episode.dir).config
  // The per-scene plan hashes `produce` persisted. Without them every preview verdict
  // reopened as `plan-hash-missing` and the export refused it (#1125). A scene the plan
  // does not cover keeps `null`, so its gate stays `open` instead of accepting a verdict.
  const previewEntries = previewSubjectsFromScenes(parsed.scenes || [], Object.fromEntries(scriptEntries.map((e) => [e.scene, e])), {
    cacheManager,
    config: {},
    models: {},
    bags,
    planHashes: planHashesOf(persistedPlan),
  })

  const snapshot = { scenes: {} }
  try {
    const raw = JSON.parse(await readFile(join(rootDir, '.cognnitive', 'video', 'reviews', `${series.slug}__${slug}.json`), 'utf8'))
    if (raw && raw.scenes) snapshot.scenes = raw.scenes
  } catch {
    /* no record: the cause is unknown, the state is the same */
  }

  const gates = []
  if (gateList.includes('script')) {
    for (const entry of scriptEntries) {
      const state = evaluateGate({ gate: 'script', scene: entry.scene, currentHash: entry.hash, verdicts })
      const previous = snapshot.scenes[entry.scene]?.script
      const cause = state.state === 'reopened' && previous ? reopenCause({ previous: previous.subject, current: entry.subject, sources: previous.sources }) : null
      gates.push({ gate: 'script', scene: entry.scene, ...state, cause: cause || state.cause })
    }
  }
  if (gateList.includes('preview')) {
    for (const entry of previewEntries) {
      const state = evaluateGate({ gate: 'preview', scene: entry.scene, currentHash: entry.hash, planHash: entry.planHash, verdicts })
      gates.push({ gate: 'preview', scene: entry.scene, ...state })
    }
  }
  if (gateList.includes('budget') || (!gateList.includes('preview') && planHash)) {
    gates.push({ gate: 'budget', scene: null, ...evaluateGate({ gate: 'budget', scene: null, currentHash: planHash || '', planHash: planHash || null, verdicts }) })
  }

  const outputs = await episodeOutputs(rootDir, episode.dir, slug, cascade.at().get('output_formats').value)
  const rendered = await renderedScenes(rootDir, episode.dir, outputs[0])
  const sourceScenes = model.elements?.Scene || []
  const layerBuckets = assignLayersToScenes(sourceScenes, model.elements?.Layer || [])
  const sceneViews = (parsed.scenes || []).map((scene) => {
    const sceneSlug = scene.slug || scene.id
    const entry = scriptEntries.find((e) => e.scene === sceneSlug)
    const preview = previewEntries.find((e) => e.scene === sceneSlug)
    const sceneEl = (model.elements?.Scene || []).find((s) => s.slug === sceneSlug) || {}
    const sceneBags = { ...cascadeBags, kind: kindBagOf(grammar, sceneEl.fields?.kind) || {}, scene: sceneEl.fields || {} }
    const sceneCascade = createCascade({ bags: sceneBags })
    const fields = fieldsFor(sceneCascade, sceneSlug, undefined, sceneBags)
    const layers = layersOf(layerBuckets[sourceScenes.indexOf(sceneEl)], sceneSlug, episode.dir, rootDir, knowledgeId, sceneBags)
    // The narration audio the reviewer hears is the exact TTS cache entry the engine will
    // use; the same builder as compile/avatar keeps the key identical.
    let audio = null
    try {
      const audioPath = ttsCachePathFor({ ...scene, id: sceneSlug }, {
        cacheManager,
        config: guardConfig,
        models: {},
        bags,
      })
      audio = audioPath && fs.existsSync(audioPath) ? rootRelative(rootDir, audioPath) : null
    } catch {
      audio = null
    }
    return {
      slug: sceneSlug,
      knowledgeId,
      elementId: knowledgeId + '@' + sceneSlug,
      editable: Boolean(sceneEl.slug),
      recordFields: { ...sceneEl.fields, name: sceneEl.name, description: sceneEl.description || '' },
      name: scene.name,
      kind: String(sceneEl.fields?.kind || ''),
      narration: scene.narration || '',
      scriptHash: entry ? entry.hash : null,
      previewHash: gateList.includes('preview') && preview ? preview.hash : null,
      planHash: preview ? preview.planHash || null : null,
      fields,
      sources: inheritedSources(fields),
      layers,
      still: (layers.find((l) => l.still) || {}).still || null,
      // Last rendered composition, falling back to an individual video layer.
      video: rendered.get(sceneSlug) || (layers.find((l) => l.assetKind === 'video' && l.media) || {}).media || null,
      videoLabel: rendered.has(sceneSlug) ? 'Last rendered scene' : 'Scene video asset',
      audio,
      gates: gates.filter((g) => g.scene === sceneSlug),
    }
  })

  // Deliveries: one record per `deliveries/v<N>/` folder, newest first. Display only --
  // nothing here deletes or supersedes a folder (conntent-domain-console, "Episode
  // Deliveries section").
  const episodeRel = rootRelative(rootDir, episode.dir)
  const deliveries = []
  for (const entry of await listDir(join(episode.dir, 'deliveries'))) {
    if (!entry.isDirectory() || !/^v\d+$/.test(entry.name)) continue
    const dir = join(episode.dir, 'deliveries', entry.name)
    const files = (await listDir(dir)).filter((f) => f.isFile()).map((f) => f.name).sort()
    const htmlName = files.find((name) => /_delivery\.html$/i.test(name)) || null
    const folder = `${episodeRel}/deliveries/${entry.name}`
    deliveries.push({
      version: entry.name,
      path: folder,
      files,
      html: htmlName ? `${folder}/${htmlName}` : null,
    })
  }
  deliveries.sort((a, b) => Number(b.version.slice(1)) - Number(a.version.slice(1)))

  return {
    slug,
    modelId,
    knowledgeId,
    elementId: knowledgeId + '@' + (video.slug || slug),
    recordFields: { ...video.fields, name: video.name, description: video.description || '' },
    fields: fieldsFor(cascade, undefined, undefined, cascadeBags),
    sceneKinds: ['Libre', ...Object.keys(grammar.kinds).filter((name) => name !== 'Libre')],
    availablePresets: [...new Set((bags.presetIndex?.sources || []).flatMap((source) =>
      (source.elements?.Preset || []).map((preset) => preset.name)))],
    title: String(fields.title || slug),
    status: String(fields.status || ''),
    language: language || null,
    translationOf: fields.translation_of ? String(fields.translation_of) : null,
    reviewGates: gateList,
    planHash,
    scenes: sceneViews,
    gates,
    pending: gates.filter((g) => g.state !== 'approved'),
    deliveries,
    latestDelivery: deliveries.length > 0 ? deliveries[0].version : null,
    outputs,
    thumbnail: fields.thumbnail ? String(fields.thumbnail) : null,
  }
}

export async function collect({ rootDir } = {}) {
  const root = String(rootDir || '.')
  const groups = []
  for (const s of await seriesDirs(root)) {
    const seriesDoc = s.docs[0] ? loadKnowledgeModel(join(s.dir, s.docs[0].name)) : null
    const seriesFields = (seriesDoc?.elements?.Series || [])[0]?.fields || {}
    groups.push({ series: s, seriesDoc, seriesFields, episodeDirs: await episodeDirs(s.dir) })
  }
  // Two passes: a translation's subject carries the original's scene hashes, and the
  // original is never itself a translation (spec `translation_of`). Everything else is
  // hashed once, untouched.
  const factsByKey = new Map()
  const pendingTranslations = []
  for (const group of groups) {
    for (const entry of group.episodeDirs) {
      const facts = await episodeFacts({ rootDir: root, series: group.series, episode: entry })
      const key = `${group.series.slug}/${entry.slug}`
      if (facts.translationOf) pendingTranslations.push({ group, entry, key })
      else factsByKey.set(key, facts)
    }
  }
  for (const { group, entry, key } of pendingTranslations) {
    const before = await episodeFacts({ rootDir: root, series: group.series, episode: entry })
    const ref = before.translationOf
    const originalKey = String(ref).includes('/') ? String(ref) : `${group.series.slug}/${ref}`
    const original = factsByKey.get(originalKey) || null
    const sourceHashes = original
      ? Object.fromEntries(original.scenes.map((scene) => [scene.slug, scene.scriptHash]))
      : {}
    const facts = await episodeFacts({ rootDir: root, series: group.series, episode: entry, sourceHashes })
    markStaleTranslation({ rootDir: root, seriesSlug: group.series.slug, facts, original })
    factsByKey.set(key, facts)
  }

  const series = groups.map((group) => ({
    slug: group.series.slug,
    title: String(group.seriesFields.title || group.seriesDoc?.frontmatter?.title || group.series.slug),
    episodes: group.episodeDirs.map(
      (entry) => factsByKey.get(`${group.series.slug}/${entry.slug}`) || null,
    ).filter(Boolean),
  }))
  const pending = series.flatMap((s) =>
    s.episodes.flatMap((e) => e.pending.map((gate) => ({ series: s.slug, episode: e.slug, ...gate }))),
  )
  return { tree: { domain: root, series }, pending, fieldDefinitions: registry.fields }
}

/**
 * Marks the scenes whose original changed since the translation was last approved. The
 * recorded hash is the original scene's hash the translation was reviewed with; a scene
 * without a record was never reviewed, so it cannot be stale. Display only: no gate opens.
 */
function markStaleTranslation({ rootDir, seriesSlug, facts, original }) {
  let snapshot = { scenes: {} }
  try {
    const raw = JSON.parse(fs.readFileSync(join(rootDir, '.cognnitive', 'video', 'reviews', `${seriesSlug}__${facts.slug}.json`), 'utf8'))
    if (raw && raw.scenes) snapshot.scenes = raw.scenes
  } catch {
    return
  }
  const staleScenes = []
  for (const scene of facts.scenes) {
    const recorded = snapshot.scenes[scene.slug]?.script?.subject?.source?.hash || null
    const current = original ? (original.scenes.find((s) => s.slug === scene.slug) || {}).scriptHash || null : null
    if (recorded && current && recorded !== current) {
      scene.stale = true
      staleScenes.push(scene.slug)
    }
  }
  if (staleScenes.length > 0) facts.staleScenes = staleScenes
}
