/**
 * scripts/console-export-status.mjs, part of `export-console.mjs`.
 *
 * Staleness and status of the exported consoles, the scope key and the --tree view.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { readdir, readFile, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, relative, basename, dirname } from 'node:path'
import {
  viewsLibOnce,
  computeSha256,
  payloadHelper,
  ensureAssets,
  loadViewsLib,
  uiCssPathFor,
  consolePackagesDir,
} from './console-export-assets.mjs'
import { hashSlice } from './console-export-scan.mjs'
import { extractModelMetaFromHtml } from './console-export-page.mjs'

/**
 * Every console HTML that can report model status: `domaiNN_console.html` plus the
 * stable file of every `artifacts/<key>_console/` folder. A console lists the models it
 * covers in `meta.models`; a folder without its stable file (old stamped leftovers) is inert.
 */
export async function statusConsoles(rootDir) {
  const out = []
  const read = async (relPath) => {
    try {
      const meta = extractModelMetaFromHtml(await readFile(join(rootDir, relPath), 'utf-8'))
      if (meta) out.push({ path: relPath, meta })
    } catch {
      /* an unreadable console is ignored, never crashes status */
    }
  }
  if (existsSync(join(rootDir, 'domaiNN_console.html'))) await read('domaiNN_console.html')
  let entries = []
  try {
    entries = await readdir(join(rootDir, 'artifacts'), { withFileTypes: true })
  } catch {
    entries = []
  }
  for (const e of entries) {
    if (!e.isDirectory() || !e.name.endsWith('_console')) continue
    const rel = `artifacts/${e.name}/${e.name}.html`
    if (existsSync(join(rootDir, rel))) await read(rel)
  }
  return out
}

/**
 * Status of one model against the newest console whose `meta.models` lists it (by
 * `filePath`), comparing the recorded `sha256` and `version`.
 */
export async function inspectModelStatus(model, rootDir, consoles) {
  const { compareCodeUnits } = await viewsLibOnce()
  const relPath = relative(rootDir, model.filePath).replace(/\\/g, '/')
  const fileName = basename(relPath)
  const lists = (c) =>
    Array.isArray(c.meta.models) &&
    c.meta.models.some((mm) => mm && (mm.filePath === fileName || mm.filePath === relPath))
  const listing = (consoles || [])
    .filter(lists)
    .sort((a, b) =>
      compareCodeUnits(String(b.meta.generated || ''), String(a.meta.generated || '')),
    )

  if (listing.length === 0) {
    return { status: 'uncompiled', targetHtmlPath: join(rootDir, 'domaiNN_console.html') }
  }
  const newest = listing[0]
  const targetHtmlPath = join(rootDir, newest.path)
  const entry = newest.meta.models.find((mm) => mm.filePath === fileName || mm.filePath === relPath)

  const currentVersion = String(model.fm.knowledge_version ?? 'V_0-1-0')
  if (entry.version && entry.version !== currentVersion) {
    return { status: 'version_mismatch', targetHtmlPath, embeddedMeta: newest.meta }
  }
  if (entry.sha256 && entry.sha256 === computeSha256(model.content)) {
    return { status: 'fresh', targetHtmlPath, embeddedMeta: newest.meta }
  }
  return { status: 'stale', targetHtmlPath, embeddedMeta: newest.meta }
}

/**
 * Why the domain console does not reflect the workspace, or null when it does: `missing`
 * for an absent file, `assets` when the page inlines an asset that changed since the export
 * (shell, bundle, stylesheet or a view script), `models` when a model entry differs in
 * count, identity, `knowledge_version` or content `sha256`.
 */
export async function domainConsoleStaleness(models, rootDir) {
  const file = join(rootDir, payloadHelper.consoleOutputPath('domain'))
  if (!existsSync(file)) return 'missing'
  let html
  let fileStat
  try {
    fileStat = await stat(file)
    html = await readFile(file, 'utf-8')
  } catch {
    return 'models'
  }
  // A view or a stylesheet edit leaves every model entry intact, so only the inlined
  // assets can tell that the page is out of date.
  let assetsMatch = true
  try {
    assetsMatch = await inlinedAssetsMatch(html, fileStat, rootDir, models)
  } catch {
    /* an asset that cannot be read is not evidence of staleness */
  }
  if (!assetsMatch) return 'assets'

  const embeddedMeta = extractModelMetaFromHtml(html)
  const embedded = embeddedMeta?.models
  if (!Array.isArray(embedded)) return 'models'
  // The synthetic changes summary is not a model document: it is compared by the hash of
  // the changeset records it was built from, so a changeset that touches no model still
  // makes the page stale. A page that omitted its changes (over the size limit)
  // never carried them, so there is nothing to compare.
  if (!embeddedMeta.changesOmitted) {
    const summary = embedded.find((e) => e && e.filePath === CHANGES_SUMMARY_FILE_PATH)
    const records = payloadHelper.loadChangesetRecords
      ? await payloadHelper.loadChangesetRecords(rootDir)
      : []
    if ((summary?.sha256 ?? null) !== changesSummarySha256(records)) return 'models'
  }
  const embeddedModels = embedded.filter((e) => e && e.filePath !== CHANGES_SUMMARY_FILE_PATH)
  if (embeddedModels.length !== models.length) return 'models'
  for (const m of models) {
    const relPath = relative(rootDir, m.filePath).replace(/\\/g, '/')
    const fileName = basename(relPath)
    const entry = embeddedModels.find((e) => e.filePath === fileName || e.filePath === relPath)
    if (!entry) return 'models'
    if ((entry.version ?? null) !== (m.fm.knowledge_version || null)) return 'models'
    if (entry.sha256 !== computeSha256(m.content)) return 'models'
  }
  return null
}

/**
 * The one `meta.models` entry that is not a model document: the exporter summarizes the
 * domain's changesets as a synthetic `<changes>` collection for the console's Changes
 * view. Its `sha256` is {@link changesSummarySha256} of the records it was built from.
 */
export const CHANGES_SUMMARY_FILE_PATH = '<changes>'

/**
 * Content identity of the `<changes>` summary: the sha256 of the changeset records
 * (`loadChangesetRecords`, read in sorted file order and carrying no volatile field), or
 * null when they hold no change, which is when the export adds no summary entry.
 */
export function changesSummarySha256(records) {
  const list = Array.isArray(records) ? records : []
  const count = list.reduce((n, cs) => n + (Array.isArray(cs.changes) ? cs.changes.length : 0), 0)
  return count > 0 ? computeSha256(JSON.stringify(list)) : null
}

/**
 * Freshness of the domain console: `uncompiled` when the file is absent, `fresh` when every
 * live model appears in the embedded `meta.models` with the same `knowledge_version` and
 * content `sha256` (and nothing else is embedded) and the page still inlines the current
 * assets, else `stale`.
 */
export async function inspectDomainConsole(models, rootDir) {
  const why = await domainConsoleStaleness(models, rootDir)
  if (why === 'missing') return 'uncompiled'
  return why ? 'stale' : 'fresh'
}

/**
 * True when the page still inlines the assets on disk: the stylesheet byte for byte, every
 * view at the sha256 its header comment records, and neither the bundle nor the shell newer
 * than the page (an install that replaced an asset the page predates).
 */
async function inlinedAssetsMatch(html, fileStat, rootDir, models) {
  const { consoleDir, shellPath, bundlePath } = await ensureAssets()
  if (existsSync(bundlePath) && (await stat(bundlePath)).mtimeMs > fileStat.mtimeMs + 2000) {
    return false
  }
  if (existsSync(shellPath) && (await stat(shellPath)).mtimeMs > fileStat.mtimeMs + 2000) {
    return false
  }
  const viewsLib = await loadViewsLib()
  const css = await readFile(uiCssPathFor(consoleDir), 'utf-8')
  if (!html.includes(`<style>${viewsLib.escapeStyle(css)}</style>`)) return false

  const views = await viewsLib.discoverViews({
    domainRoot: rootDir,
    specNames: viewSpecNamesFor(models, html),
    packagesDir: consolePackagesDir(consoleDir),
    onWarning: () => {},
  })
  const recorded = viewsLib.parseViewsHeader(html)
  if (!recorded) return views.length === 0
  if (recorded.size !== views.length) return false
  const prefixLength = (recorded.values().next().value || '').length
  return views.every((v) => recorded.get(v.id) === v.sha256.slice(0, prefixLength))
}

/**
 * The view folders an export of these models reads: one per parent spec, plus the Changes
 * view when the page carries it (the export adds that spec name only with changesets).
 */
function viewSpecNamesFor(models, html) {
  const names = models.map((m) => payloadHelper.parentSpecNameOf(m.fm)).filter(Boolean)
  if (String(html).includes('bluepriNNt:changes/')) names.push('changes')
  return names
}

/**
 * Scope family key: one model `<stem>`; several `<firstStem>-plus<N-1>-<hash6>`.
 * The multi-model key is order-independent: both the prefix and the hashed list come from
 * the models sorted by their slash-normalized repository path, so any permutation of
 * `selected` names the same family (the raw OS-separator path order the caller may have
 * used never reaches the key).
 */
export async function scopeKeyOf(selected, rootDir) {
  if (selected.length === 1) return selected[0].name
  const { compareCodeUnits } = await viewsLibOnce()
  const ordered = selected
    .map((m) => ({ name: m.name, rel: relative(rootDir, m.filePath).replace(/\\/g, '/') }))
    .sort((a, b) => compareCodeUnits(a.rel, b.rel))
  const rels = ordered.map((entry) => entry.rel)
  return `${ordered[0].name}-plus${selected.length - 1}-${hashSlice(rels.join('\n'), 6)}`
}

/** Human-readable scope label: `A, B` for a couple, `<first> + N more` beyond. */
export function scopeLabelOf(selected) {
  const titles = selected.map((m) => String(m.fm.title || m.name))
  return titles.length <= 2 ? titles.join(', ') : `${titles[0]} + ${titles.length - 1} more`
}

export async function renderTree(models, root, consoles, out) {
  const groups = new Map()
  for (const m of models) {
    const rel = relative(root, m.filePath).replace(/\\/g, '/')
    const dir = dirname(rel)
    const dirKey = dir === '.' ? '.' : dir + '/'
    if (!groups.has(dirKey)) groups.set(dirKey, [])
    const statusInfo = await inspectModelStatus(m, root, consoles)
    groups.get(dirKey).push({ model: m, rel, statusInfo })
  }

  out(`Workspace: . (${models.length} Level-3 models)`)
  const dirKeys = Array.from(groups.keys())
  for (let i = 0; i < dirKeys.length; i++) {
    const dirKey = dirKeys[i]
    const isLastDir = i === dirKeys.length - 1
    const dirPrefix = isLastDir ? '└── ' : '├── '
    // The root group needs no directory line (the header already names `.`) and no
    // indent; every other group prints its line and indents its children.
    const atRoot = dirKey === '.'
    const childIndent = atRoot ? '' : isLastDir ? '    ' : '│   '
    if (!atRoot) out(`${dirPrefix}${dirKey}`)

    const items = groups.get(dirKey)
    for (let j = 0; j < items.length; j++) {
      const item = items[j]
      const isLastItem = j === items.length - 1
      const itemPrefix = isLastItem ? '└── ' : '├── '
      const fileIndent = isLastItem ? '    ' : '│   '
      out(`${childIndent}${itemPrefix}${basename(item.model.filePath)} [${item.statusInfo.status}]`)
      const targetRel = relative(root, item.statusInfo.targetHtmlPath).replace(/\\/g, '/')
      out(`${childIndent}${fileIndent}└── ${targetRel}`)
    }
  }
}
