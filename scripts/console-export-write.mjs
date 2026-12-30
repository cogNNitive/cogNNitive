/**
 * scripts/console-export-write.mjs, part of `export-console.mjs`.
 *
 * Payload assembly: `writeConsole`, the single console writer shared by the CLI and the MCP.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, relative, basename, resolve, dirname } from 'node:path'
import { homedir } from 'node:os'
import {
  ConsoleExportError,
  ensureAssets,
  loadViewsLib,
  consolePackagesDir,
  uiCssPathFor,
  payloadHelper,
  frontmatterOf,
  computeSha256,
  repoRoot,
  req,
  BUNDLE_FILENAME,
  CSS_FILENAME,
} from './console-export-assets.mjs'
import { writeExportWarning } from './console-export-output.mjs'
import {
  parseConsoleCdnRef,
  blueprintVersionRows,
  changesetBlueprintUses,
  installationRecord,
} from './console-export-versions.mjs'
import {
  loadModels,
  buildExportDomainIndex,
  isPackageScopeEntry,
  hashSlice,
  familyMembers,
} from './console-export-scan.mjs'
import {
  domainIdSourcePath,
  declaredWorkspaceId,
  consoleRuntimeNonceOf,
  consoleSecretOf,
  loadProcedureFoldSlot,
  consoleOriginOf,
  extractModelMetaFromHtml,
  originOfHtml,
} from './console-export-page.mjs'
import {
  CHANGES_SUMMARY_FILE_PATH,
  changesSummarySha256,
  scopeLabelOf,
  scopeKeyOf,
} from './console-export-status.mjs'
import { isInsideRoot, renderConsole } from './console-export-rebase.mjs'
import { openConsole, openCooldownMs } from './console-export-open.mjs'
import {
  domainProcedureEntries,
  attachProcedureSlotBindings,
  collectProcedureRuns,
  addRunDerivedFields,
} from './console-export-runs.mjs'
import { embedUserAvatars } from './console-export-embeds.mjs'
import { collectWorkspaceFiles } from './console-export-files.mjs'

/**
 * Atomic replace: write `<file>.tmp`, then rename it over `file`.
 * On Windows, handles transient EPERM/EBUSY/EACCES locks with backoff retries (#188, Decision D23).
 * A copy fallback is deliberately refused: it abandons atomicity and can leave a half-written console.
 */
export async function writeFileAtomic(file, text, options = {}) {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  const maxRetries = options.maxRetries ?? 5
  const renameFn = options.rename ?? rename
  const sleepFn = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
  try {
    await writeFile(tmp, text, 'utf-8')
  } catch (err) {
    await rm(tmp, { force: true }).catch(() => {})
    throw err
  }
  let attempt = 0
  while (true) {
    try {
      await renameFn(tmp, file)
      return
    } catch (err) {
      const isLockError = err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES'
      if (isLockError && attempt < maxRetries) {
        attempt++
        await sleepFn(attempt * 25)
        continue
      }
      await rm(tmp, { force: true }).catch(() => {})
      throw err
    }
  }
}

/** Per-model `knowledge_version` + content `sha256` embedded in the console meta, keyed by model id. */
function versionsOf(modelSummaries) {
  const out = {}
  for (const s of modelSummaries) out[s.id] = { knowledge_version: s.version, sha256: s.sha256 }
  return out
}

// Change history is the heaviest part of the payload: every change becomes an
// element and every element carries its history. Embed it only while it stays
// under this budget; above it the console omits the history and shows a notice
// with a copyable agent prompt.
const CHANGES_EMBED_MAX_BYTES = 20 * 1024 * 1024

function injectChangesNotice(html, info) {
  const prompt = `This domain's console omits its change history because it is too large to embed (${info.count} changes, ${Math.round(info.bytes / 1e6)} MB). Use the agent to read the lineage and the change history for this domain (check_domain, read_lineage, query_units) and answer this: `
  const banner = `
<div id="nn-changes-omitted" style="position:fixed;right:16px;bottom:16px;z-index:99999;max-width:440px;background:#111827;color:#f9fafb;border:1px solid #374151;border-radius:10px;padding:12px 14px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)">
  <div style="flex:1">
    <strong>Change history omitted</strong><br>
    This console embeds no change history (${info.count} changes) to keep it responsive. The history is in <code>changes/</code>; ask the agent to query it.
    <div style="margin-top:8px;display:flex;gap:8px">
      <button id="nn-copy-changes-prompt" type="button" style="cursor:pointer;border:0;border-radius:6px;padding:6px 10px;background:#3b82f6;color:#fff;font:inherit">Copy prompt</button>
      <button id="nn-dismiss-changes-notice" type="button" style="cursor:pointer;border:1px solid #4b5563;border-radius:6px;padding:6px 10px;background:transparent;color:#e5e7eb;font:inherit">Dismiss</button>
    </div>
  </div>
</div>
<script>
(function(){
  var prompt = ${JSON.stringify(prompt)};
  var b = document.getElementById('nn-copy-changes-prompt');
  var d = document.getElementById('nn-dismiss-changes-notice');
  var n = document.getElementById('nn-changes-omitted');
  if (b) b.addEventListener('click', function(){
    var done = function(){ b.textContent = 'Copied'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(prompt).then(done, done);
    else { var t=document.createElement('textarea'); t.value=prompt; document.body.appendChild(t); t.select(); try{document.execCommand('copy')}catch(e){} t.remove(); done(); }
  });
  if (d && n) d.addEventListener('click', function(){ n.remove(); });
})();
</script>`
  return html.replace(/<\/body>/i, () => banner + '\n</body>')
}

/**
 * The single console writer, shared by the CLI and the MCP.
 *
 * Options: rootDir (domain root); scope ("domain" by default, { model: id } for one
 * model, or { selected: models } for the CLI multi-model selection); view (a lone view
 * export, written as a write-once family); open (default true); launcher (injected
 * opener, for tests); platform (default process.platform); log (progress lines,
 * default silent so the MCP never writes to stdout); warn (the
 * `WARNING: [export-console] …` stderr channel, default this process's stderr, which
 * is what the MCP gets); models (pre-scanned models);
 * stagingDir (write the page there instead of at its final path, for a caller that then
 * moves it into place); changes (false omits the changesets).
 *
 * A delivery page — a scope that carries `delivery`, an outFile under `deliveries/vN/`,
 * a stagingDir or a `*-delivery` view — carries no cost, budget, ledger or prompt
 * data, and it is immutable.
 *
 * Resolves to { path, relativePath, status ("written", "unchanged" or "error"), origin,
 * knowledgeVersions, opened, alreadyOpen?, openError?, error? }. A status of "error" is
 * a refused write, the delivery page already existing: it is the only case that sets
 * error, and nothing was written. Throws ConsoleExportError.
 */
export async function writeConsole(opts = {}) {
  const {
    rootDir,
    scope = 'domain',
    open = true,
    launcher,
    platform = process.platform,
    openCooldownMinutes,
    log = () => {},
    warn = writeExportWarning,
  } = opts
  const scopeObj = typeof scope === 'object' && scope !== null ? scope : {}
  let view = opts.view ?? null
  if (!view && typeof scopeObj.view === 'string' && scopeObj.view) view = scopeObj.view
  if (!rootDir) throw new ConsoleExportError('writeConsole needs a rootDir.', 'ROOT_REQUIRED')
  const root = resolve(rootDir)
  const { consoleDir, shellPath, bundlePath } = await ensureAssets()
  const shell = await readFile(shellPath, 'utf-8')
  const bundle = existsSync(bundlePath) ? await readFile(bundlePath, 'utf-8') : null

  const models = opts.models ?? (await loadModels(root, warn))

  const wholeDomain = scope === 'domain'
  let selected = []
  if (!wholeDomain) {
    if (Array.isArray(scope.selected)) {
      selected = scope.selected
    } else if (Array.isArray(scopeObj.models)) {
      const wanted = new Set(scopeObj.models.map(String))
      selected = models.filter(
        (m) =>
          wanted.has(String(m.name)) ||
          wanted.has(basename(m.filePath).replace(/\.[^/.]+$/, '')) ||
          (m.id !== undefined && wanted.has(String(m.id))),
      )
      if (selected.length === 0) {
        throw new ConsoleExportError(
          `No model in ${JSON.stringify(scopeObj.models)} found in ${root}.`,
          'MODEL_NOT_FOUND',
        )
      }
    } else if (typeof scope.model === 'string') {
      const wanted = scope.model
      selected = models.filter(
        (m) => m.name === wanted || basename(m.filePath).replace(/\.[^/.]+$/, '') === wanted,
      )
      if (selected.length === 0) {
        throw new ConsoleExportError(`No model "${wanted}" found in ${root}.`, 'MODEL_NOT_FOUND')
      }
    } else {
      throw new ConsoleExportError('Unsupported console scope.', 'SCOPE_INVALID')
    }
    if (selected.length === 0) {
      throw new ConsoleExportError('No models selected.', 'MODEL_NOT_FOUND')
    }
  }
  const scoped = !wholeDomain
  const payloadModels = wholeDomain ? models : selected

  const consoleCdnRef = parseConsoleCdnRef(bundle)
  if (!consoleCdnRef) {
    throw new ConsoleExportError(
      `Cannot derive console CDN pin: no "Version X.Y.Z." banner found in ${bundlePath}`,
      'CONSOLE_ASSETS_NOT_FOUND',
    )
  }

  // The shell ships a release-pinned CDN ref (e.g. @nn-console-v0.1.0) in its
  // default config and static <script> tags. Those tags are not injectSlots targets, so
  // normalize every occurrence to the ref derived from the vendored bundle banner —
  // otherwise a generated console loads a stale bundle version first (#95).
  const resolvedShell = shell.replace(/@(?:nn|innfo)-console-v\d+\.\d+\.\d+/g, `@${consoleCdnRef}`)

  // The single shell inlines its bundle, CSS and views, so every export — scoped or
  // whole-domaiNN — needs the sibling view lib and the CSS. A bad view or a missing
  // asset is reported before anything is written.
  const viewsLib = await loadViewsLib()
  // Where bluepriNNt packages (and their console views) live, resolved once.
  const packagesDir = consolePackagesDir(consoleDir)
  const uiCssPath = uiCssPathFor(consoleDir)
  if (!existsSync(uiCssPath)) {
    throw new ConsoleExportError(
      `${uiCssPath} not found; the console inlines its CSS.`,
      'CONSOLE_ASSETS_NOT_FOUND',
    )
  }
  const uiCss = await readFile(uiCssPath, 'utf-8')

  // Changeset lineage: read changes/*_changes_NN.md so each element can carry its
  // history in the model slot, and the domain payload carries the changes
  // collection (the console is static/offline and never reads the files).
  const changesets = payloadHelper.loadChangesetRecords
    ? await payloadHelper.loadChangesetRecords(root)
    : []
  const changesBytes = Buffer.byteLength(JSON.stringify(changesets), 'utf8')
  const changeCount = (Array.isArray(changesets) ? changesets : []).reduce(
    (n, cs) => n + (Array.isArray(cs.changes) ? cs.changes.length : 0),
    0,
  )
  const omitChanges = changesBytes > CHANGES_EMBED_MAX_BYTES
  // The ledger the payload embeds, sorted ONCE, newest first: an element's `changeRefs`
  // are positions into this array, so it is never reordered after the payload is built.
  const payloadChangesets = omitChanges
    ? []
    : changesets.slice().sort((a, b) => viewsLib.compareCodeUnits(String(b.path), String(a.path)))
  // The change log of the whole ledger, built once: the element refs, the model-record
  // audit and the provenance check all read this one log.
  const changeLog = payloadHelper.buildChangeLogFromChangesets
    ? payloadHelper.buildChangeLogFromChangesets(Array.isArray(changesets) ? changesets : [])
    : undefined

  let domainViews
  try {
    domainViews = await viewsLib.discoverViews({
      domainRoot: root,
      // The domain's changesets are not payload models, but the changes blueprint
      // ships the read-only Changes view: include its spec name when a domain has any.
      specNames: [
        ...payloadModels.map((m) => payloadHelper.parentSpecNameOf(m.fm)),
        ...(Array.isArray(changesets) && changesets.length > 0 ? ['changes'] : []),
      ].filter(Boolean),
      packagesDir,
      onWarning: warn,
    })
  } catch (err) {
    throw new ConsoleExportError(err.message, 'VIEWS_INVALID')
  }
  // The sheets of this export: the same folders as the views, read next to them so an id
  // a view already took is dropped before it reaches the page.
  let domainSheets = []
  try {
    domainSheets = await viewsLib.discoverSheets({
      domainRoot: root,
      specNames: [
        ...payloadModels.map((m) => payloadHelper.parentSpecNameOf(m.fm)),
        ...(Array.isArray(changesets) && changesets.length > 0 ? ['changes'] : []),
      ].filter(Boolean),
      packagesDir,
      views: domainViews,
    })
    domainSheets = await Promise.all(domainSheets.map((sheet) => viewsLib.readSheet(sheet)))
  } catch (err) {
    throw new ConsoleExportError(err.message, 'SHEETS_INVALID')
  }
  if (view) {
    const wanted = domainViews.find((v) => v.id === view)
    if (!wanted) {
      const ids = domainViews.map((v) => v.id)
      throw new ConsoleExportError(
        `unknown view "${view}"; available views: ${ids.length ? ids.join(', ') : '(none)'}`,
        'VIEW_UNKNOWN',
      )
    }
    domainViews = [wanted]
  }
  let preparedAssets
  try {
    preparedAssets = viewsLib.assertInlinable(resolvedShell, {
      bundle,
      css: uiCss,
      views: domainViews,
      sheets: domainSheets,
    })
  } catch (err) {
    throw new ConsoleExportError(err.message, 'VIEWS_INVALID')
  }

  // Views that ship a `console-view-<slug>.data.mjs` collect their facts here, at export
  // time (decision A12). The result reaches each view as `ctx.viewData`; nothing is read
  // from disk at runtime, so the console stays static and offline.
  let viewData
  try {
    viewData = await viewsLib.collectViewData({
      views: domainViews,
      rootDir: root,
      models: payloadModels,
    })
  } catch (err) {
    throw new ConsoleExportError(err.message, 'VIEW_DATA_INVALID')
  }

  const config = {
    needs: [
      'fulltext-search',
      'matrix-grids',
      'hash-routing',
      'reference-popup',
      'document-view',
      'feedback-export',
    ],
    runtime: {
      cdn: `https://cdn.jsdelivr.net/gh/cogNNitive/cogNNitive@${consoleCdnRef}/iNNfo/specs/bluepriNNts/console/nn-console.bundle.js`,
      fallback:
        'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/console/nn-console.bundle.js',
    },
  }
  // The whole-domaiNN console opens on the Domain tab; a single-model console keeps
  // Knowledge as its landing page.
  if (wholeDomain) config.defaultView = 'domain'

  // One locator per export: citations are located (path, anchor, existence), never read.
  const locator = payloadHelper.createFsSourceLocator
    ? payloadHelper.createFsSourceLocator(root)
    : undefined

  // Single shared schema path (nn-core) — the same helper the console payload
  // mirror uses, so every producer emits byte-identical slots.
  const resolveModelSchema = async (content) => {
    const fm = frontmatterOf(content)
    if (!fm?.parent_spec?.name) return { schema: undefined, procedures: [], catalog: null }
    try {
      const resolution = await payloadHelper.resolveConsoleSchema({
        rootDir: root,
        parentName: fm.parent_spec.name,
        parentUrl: fm.parent_spec.url,
      })
      for (const warning of resolution.warnings) {
        warn(warning)
      }
      return {
        schema: resolution.schema,
        procedures: resolution.procedures,
        catalog: resolution.catalog,
      }
    } catch (err) {
      warn(`Schema resolution failed: ${err?.message ?? err}`)
      return { schema: undefined, procedures: [], catalog: null }
    }
  }

  // Aggregate the scoped (or whole-domaiNN) payload. The single shell keys drafts,
  // review marks and relations by id, so element ids are qualified with the model id.
  const allElements = []
  const allMatrices = []
  const allConcepts = []
  const seenConcepts = new Set()
  const allFields = []
  // Marker and matrix definitions (widgetType, values) so the matrix-cell editor can
  // constrain a cell; first declaration per name wins, like concepts.
  const allMarkers = []
  const allMatrixDecls = []
  const seenMarkers = new Set()
  const seenMatrixDecls = new Set()
  const fieldIndex = new Map()
  const allProcedures = []
  const seenProcedureSources = new Set()
  const procedureWinners = new Map()
  /** @type {Array<Record<string, any>>} */
  const modelSummaries = []
  const blueprintUses = []
  const scopeModelIds = []
  // Distinct sources cited across every model in the domain (for `meta.domain.sourceCount`).
  const domainSources = new Set()
  // The changes bluepriNNt version every model payload was built against (identical across models).
  let changesBlueprintVersion = ''
  let blueprintCatalog = null

  // Each model's schema, resolved once in model order (the same warnings as before), so
  // the domain index can read the declared storage before any payload is built.
  const schemaResolutions = new Map()
  for (const m of payloadModels) schemaResolutions.set(m, await resolveModelSchema(m.content))
  const domainIndex = await buildExportDomainIndex(root, payloadModels, schemaResolutions)

  // A model no applied change names was written as a raw file and registered by
  // `sync_domain_manifest`, outside every changeset (#587): its elements carry no
  // history, so the console Changes tab opens empty. Report it on the warning
  // channel — the guard moves no exit code and no payload byte, and a recorded
  // model stays silent.
  if (payloadHelper.auditModelRecords && payloadHelper.buildChangeLogFromChangesets) {
    const exported = new Set(
      payloadModels.map((m) => relative(root, m.filePath).replace(/\\/g, '/')),
    )
    for (const diagnostic of payloadHelper.auditModelRecords(
      changeLog,
      domainIndex.models
        .filter((m) => exported.has(m.path))
        .map((m) => ({ modelId: m.id, path: m.path })),
    )) {
      warn(diagnostic.message)
    }
  }

  // Change counts per model part, aggregated once: the per-model loop must not rescan
  // every changeset. A model named by its stem, its id and its title in different
  // changes is counted once per change, never once per alias.
  const changeCountByModelPart = new Map()
  for (const cs of Array.isArray(changesets) ? changesets : []) {
    for (const c of Array.isArray(cs?.changes) ? cs.changes : []) {
      if (!c || !c.target) continue
      const target = String(c.target)
      const at = target.indexOf('@')
      const modelPart = (at === -1 ? target : target.slice(0, at)).trim().toLowerCase()
      if (modelPart === '') continue
      changeCountByModelPart.set(modelPart, (changeCountByModelPart.get(modelPart) || 0) + 1)
    }
  }

  for (const m of payloadModels) {
    const relPath = relative(root, m.filePath).replace(/\\/g, '/')
    const fileName = basename(relPath)
    const modelStem = fileName.replace(/\.[^/.]+$/, '')
    const modelSchemaResolution = schemaResolutions.get(m)
    if (modelSchemaResolution.catalog) {
      if (!blueprintCatalog) {
        blueprintCatalog = { models: {}, voices: {} }
      }
      Object.assign(blueprintCatalog.models, modelSchemaResolution.catalog.models || {})
      Object.assign(blueprintCatalog.voices, modelSchemaResolution.catalog.voices || {})
    }
    const indexModelId = domainIndex.byPath(relPath)?.id
    const stem = payloadHelper.displayStem(fileName)
    const mTitle = m.fm && (m.fm.title || m.fm.name)
    const baseStem = (stem || modelStem).replace(/_V_[0-9].*$/i, '')
    const modelKeys = new Set(
      [
        baseStem,
        stem,
        mTitle,
        fileName,
        modelStem,
        modelStem.replace(/_NN$/i, ''),
        modelStem.replace(/_NN$/i, '').replace(/_V_[0-9].*$/i, ''),
        relPath,
        relPath.replace(/\.[^/.]+$/, ''),
        relPath.replace(/(_NN)?\.[^/.]+$/, ''),
        relPath.replace(/(_NN)?\.[^/.]+$/, '').replace(/_V_[0-9].*$/i, ''),
        indexModelId,
        indexModelId && indexModelId.includes('/') ? indexModelId.split('/').pop() : null,
        indexModelId && indexModelId.includes('/')
          ? indexModelId
              .split('/')
              .pop()
              .replace(/_V_[0-9].*$/i, '')
          : null,
      ]
        .filter(Boolean)
        .map(function (v) {
          return String(v).toLowerCase()
        }),
    )
    const payload = payloadHelper.buildConsolePayload({
      content: m.content,
      path: relPath,
      locator,
      changesets: payloadChangesets,
      changeLog,
      schema: modelSchemaResolution.schema,
      procedures: modelSchemaResolution.procedures,
      // The domain index id: `<container>/<slug>` for a distributed instance, the stem
      // for a compact model. A model the index cannot address keeps the stem (#606).
      modelId: indexModelId,
      modelKeys,
    })
    if (payload && payload.model) {
      changesBlueprintVersion =
        (payload.model.meta && payload.model.meta.changesBlueprintVersion) ||
        changesBlueprintVersion
      for (const s of (payload.model.meta && payload.model.meta.sources) || []) {
        if (typeof s === 'string' && s) domainSources.add(s)
      }
      const mTitle =
        (payload.model.meta && (payload.model.meta.title || payload.model.meta.model)) || modelStem
      const mId = (payload.model.meta && payload.model.meta.modelId) || modelStem
      const modelConcepts = new Set()
      const conceptsByName = new Map(
        (payload.schema?.concepts || []).filter((c) => c?.name).map((c) => [c.name, c]),
      )
      // Element ids are only unique inside one model; the console keys drafts,
      // review marks and relations by id, so qualify them with the model id (the
      // model part of a changeset target), making the id the D5 element address.
      const qualifiedIds = new Map()
      if (Array.isArray(payload.model.elements)) {
        for (const el of payload.model.elements) {
          if (el) qualifiedIds.set(el.id, `${mId}@${el.id}`)
        }
        for (const el of payload.model.elements) {
          if (el) {
            el.id = qualifiedIds.get(el.id)
            if (Array.isArray(el.relations)) {
              for (const rel of el.relations) {
                if (rel && qualifiedIds.has(rel.target)) rel.target = qualifiedIds.get(rel.target)
              }
            }
            el.modelId = mId
            el.modelTitle = mTitle
            el.modelFile = relPath
            el.modelDir = dirname(relPath)
            const lifecycle = payloadHelper.lifecycleFieldOf(conceptsByName.get(el.concept)?.fields)
            const value = lifecycle && el.fields?.[lifecycle.name]
            const transitions = lifecycle && lifecycle.transitions[value]
            if (Array.isArray(transitions)) {
              el.lifecycle = { field: lifecycle.name, value, terminal: transitions.length === 0 }
            }
            const cName = el.concept || 'Element'
            const eName = el.name || el.id || ''
            el.location = `${fileName}@## ${cName}: ${eName}`
            allElements.push(el)
            if (el.concept) modelConcepts.add(el.concept)
          }
        }
      }
      if (Array.isArray(payload.model.matrices)) {
        for (const mat of payload.model.matrices) {
          if (mat) {
            mat.modelId = mId
            mat.modelTitle = mTitle
            mat.modelFile = relPath
            allMatrices.push(mat)
          }
        }
      }
      const blueprintName = payloadHelper.parentSpecNameOf(m.fm)
      const blueprintParsed = blueprintName ? viewsLib.parseSpecName(blueprintName) : null
      const blueprintFamily =
        blueprintParsed && blueprintParsed.base
          ? String(blueprintParsed.base)
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
          : null
      // Per-model change count comes from the domain's changesets (the only change
      // record), matched by the model part of each change's D5 target. A repeated
      // spelling (title equal to stem) is one key, so it is not counted twice.
      const modelKeys = new Set(
        [mTitle, mId, modelStem].map(function (v) {
          return String(v || '').toLowerCase()
        }),
      )
      const changeCount = Array.from(modelKeys).reduce(function (n, key) {
        return n + (changeCountByModelPart.get(key) || 0)
      }, 0)
      blueprintUses.push({
        modelId: mId,
        name: blueprintParsed ? blueprintParsed.base : null,
        url: (m.fm && m.fm.parent_spec && m.fm.parent_spec.url) || null,
      })
      const rawStorage = domainIndex.byPath(relPath)?.storage
      const isMisplaced = domainIndex.diagnostics.some(
        (d) => d.code === 'PLACEMENT_MISMATCH' && d.paths.includes(relPath),
      )
      const isMixed = domainIndex.diagnostics.some(
        (d) => d.code === 'MIXED_INSTANCE_MODEL' && d.paths.includes(relPath),
      )
      const storage = rawStorage ? { ...rawStorage } : { kind: 'compact' }
      if (isMisplaced) storage.placement = 'PLACEMENT_MISMATCH'
      if (isMixed) storage.problem = 'mixed'
      // The declared lifecycle of the model's root concept, as the domain index reads it:
      // which field carries it, the value this model holds and whether that value can never
      // move again. A view that hides finished records reads this, never a hard-coded
      // `status` and never a list of state names spelled here.
      const lifecycle = domainIndex.byPath(relPath)?.lifecycle

      modelSummaries.push({
        id: mId,
        title: mTitle,
        filePath: relPath,
        blueprint: blueprintParsed ? blueprintParsed.base : null,
        family: blueprintFamily,
        version: (m.fm && m.fm.knowledge_version) || null,
        sha256: (payload.model.meta && payload.model.meta.sha256) || computeSha256(m.content),
        citationsResolvedAt: (payload.model.meta && payload.model.meta.citationsResolvedAt) || null,
        sources: (payload.model.meta && payload.model.meta.sources) || [],
        changeCount: changeCount,
        ownership: (payload.model.meta && payload.model.meta.ownership) || 'authored',
        // Present only when the model's blueprint declares a `nature` collection:
        // the discriminator the console's Knowledge and Structure views split on.
        ...(payload.model.meta && payload.model.meta.structure
          ? { structure: payload.model.meta.structure }
          : {}),
        // Present only when the blueprint declares `nature.role`: the console selects
        // the models a view owns by this declaration, never by a blueprint literal.
        ...(payload.model.meta && payload.model.meta.role ? { role: payload.model.meta.role } : {}),
        conceptNames: Array.from(modelConcepts),
        // Every concept the model's bluepriNNt declares, with or without elements.
        declaredConcepts: Array.from(
          new Set(
            (payload && payload.schema && Array.isArray(payload.schema.concepts)
              ? payload.schema.concepts
              : []
            )
              .map((c) => (typeof c === 'string' ? c : c && c.name))
              .filter(Boolean),
          ),
        ),
        elementCount: Array.isArray(payload.model.elements) ? payload.model.elements.length : 0,
        storage,
        ...(lifecycle ? { lifecycle } : {}),
      })
      scopeModelIds.push(mId)
    }
    if (payload && payload.schema) {
      if (Array.isArray(payload.schema.concepts)) {
        for (const c of payload.schema.concepts) {
          if (c && c.name) {
            const key = `${(c.declaredBy && c.declaredBy.family) || ''}\u0000${String(c.name).toLowerCase()}`
            if (!seenConcepts.has(key)) {
              seenConcepts.add(key)
              allConcepts.push(c)
            }
          }
        }
      }
      // Declared field definitions: one entry per (concept, name), first wins like
      // concepts; a conflicting redeclaration by a later blueprint is warned about.
      for (const f of Array.isArray(payload.schema.fields) ? payload.schema.fields : []) {
        if (!f || !f.concept || !f.name) continue
        const key = `${String(f.concept).toLowerCase()}\u0000${String(f.name).toLowerCase()}`
        const kept = fieldIndex.get(key)
        if (!kept) {
          fieldIndex.set(key, f)
          allFields.push(f)
        } else if (JSON.stringify(kept) !== JSON.stringify(f)) {
          warn(
            `Field ${f.concept}.${f.name} is declared differently by more than one bluepriNNt; keeping the first declaration`,
          )
        }
      }
    }
    if (payload && payload.schema) {
      for (const [list, seen, out] of [
        [payload.schema.markers, seenMarkers, allMarkers],
        [payload.schema.matrices, seenMatrixDecls, allMatrixDecls],
      ]) {
        for (const d of Array.isArray(list) ? list : []) {
          const key =
            d && d.name
              ? `${(d.declaredBy && d.declaredBy.family) || ''}\u0000${String(d.name).toLowerCase()}`
              : ''
          if (!key || seen.has(key)) continue
          seen.add(key)
          out.push(d)
        }
      }
    }
    // Aggregate the blueprint procedure catalog (parent + includes) across the
    // exported models; the stepper reads `usage` first. A blueprint is aggregated
    // once (models sharing a parent_spec repeat the same catalog, which is not a
    // clash). When another blueprint (or an include) declares an id already taken,
    // the entry is kept and marked `shadowed` naming the winner's source, never
    // dropped (same `status` / `shadowed_by` shape as `list_blueprint_procedures`).
    const procSource = String(frontmatterOf(m.content)?.parent_spec?.name ?? '')
    if (!seenProcedureSources.has(procSource)) {
      seenProcedureSources.add(procSource)
      for (const p of modelSchemaResolution.procedures) {
        if (!p || !p.id) continue
        const winner = procedureWinners.get(p.id)
        if (winner === undefined) {
          procedureWinners.set(p.id, procSource)
          allProcedures.push({ ...p, status: 'selected' })
        } else {
          allProcedures.push({ ...p, status: 'shadowed', shadowed_by: winner })
        }
      }
    }
  }

  // The domaiNN's own procedures (`procedures/*_procedures_NN.md` at each scope) rank above
  // every bluepriNNt catalog: a run resolves them first, so they enter the catalog first and a
  // package procedure of the same id is the one reported as shadowed. `seenProcedureSources`
  // cannot dedupe them (they are files, not a `parent_spec`), and it never sees them at all:
  // the model loop only reads what each model's blueprint ships.
  //
  // A package scope is skipped whole: its documents come from the same chain the model loop
  // already read them through (`proceduresOf`), and they are the package's, not the domaiNN's.
  // Listing them here is what put each hydrated package procedure in the view twice (#1527),
  // once titled from its model and once as a bare `bluepriNNt:<pkg>/procedures/...` path.
  for (const entry of domainProcedureEntries({ root, helper: payloadHelper })) {
    if (isPackageScopeEntry(entry)) continue
    // A scope, not a `parent_spec`: the root is named for the domaiNN it belongs to.
    const source = entry.source === '' ? 'domaiNN' : entry.source
    // The chain already decided this definition lost to another (a fork, a nearer scope).
    if (entry.status === 'shadowed') {
      allProcedures.push({ ...entry, shadowed_by: entry.shadowed_by || source })
      continue
    }
    if (procedureWinners.has(entry.id)) {
      allProcedures.push({
        ...entry,
        status: 'shadowed',
        shadowed_by: procedureWinners.get(entry.id),
      })
      continue
    }
    procedureWinners.set(entry.id, source)
    allProcedures.push(entry)
  }

  // `procedure-slot-navigation`: every entry carries the binding its scope chain resolved for
  // each slot it declares. The chain is resolved once per procedure document through the same
  // core the runner reads; a document outside the chain, or one that cannot be read, keeps its
  // declarations without bindings rather than inventing them. Nothing is written to the domaiNN.
  //
  // `attachProcedureSlotBindings` always returns a new array, so `allProcedures` can be
  // rewritten in place from it.
  if (allProcedures.length > 0) {
    const withBindings = attachProcedureSlotBindings({
      root,
      entries: allProcedures,
      helper: payloadHelper,
    })
    allProcedures.splice(0, allProcedures.length, ...withBindings)
  }

  // Change B: the `changes` collection (structure: members) — one unit per `Change` across
  // every batch document, the batch being the grouping. Read-only.
  if (Array.isArray(payloadChangesets) && payloadChangesets.length > 0) {
    const CHANGES_MODEL_ID = 'changes'
    const CHANGES_MODEL_TITLE = 'Changes'
    // The one source of truth for the collection's declared nature, read from the
    // blueprint (the synthetic summary never goes through the per-model payload).
    const changesNature = payloadHelper.natureOfBlueprint
      ? payloadHelper.natureOfBlueprint(CHANGES_MODEL_ID)
      : undefined
    // The units themselves are NOT embedded: the browser builds them from the ledger at
    // decode (`nnUI.changeUnitsOf`), so each change ships once, in `changes`.
    const changeUnitCount = payloadChangesets.reduce(
      (n, cs) => n + (Array.isArray(cs.changes) ? cs.changes.length : 0),
      0,
    )
    if (changeUnitCount > 0) {
      modelSummaries.push({
        id: CHANGES_MODEL_ID,
        title: CHANGES_MODEL_TITLE,
        filePath: CHANGES_SUMMARY_FILE_PATH,
        blueprint: 'changes',
        family: 'changes',
        version: changesBlueprintVersion || null,
        // The loaded order, not the embedded (sorted) one: freshness compares this hash
        // with the one of a fresh `loadChangesetRecords`.
        sha256: changesSummarySha256(changesets),
        citationsResolvedAt: null,
        sources: [],
        changeCount: changeUnitCount,
        ownership: 'derived',
        // The `changes` summary is synthetic: it never goes through the per-model
        // payload, so its declared structure is read from the same one source.
        ...(changesNature ? { structure: changesNature.structure } : {}),
        conceptNames: ['Change'],
        elementCount: changeUnitCount,
        storage: { kind: 'compact' },
      })
      scopeModelIds.push(CHANGES_MODEL_ID)
    }
  }

  // Keep the owning blueprint on each element so every view uses the same identity.
  const modelsById = new Map(modelSummaries.map((model) => [model.id, model]))
  for (const element of allElements) {
    const owner = modelsById.get(element.modelId)
    if (owner?.blueprint) element.blueprint = owner.blueprint
    if (owner) element.scope = owner.structure ? 'structure' : 'content'
  }

  // A field may declare `options_from:: models:<capability>` or `options_from:: voices`: its
  // picklist is this domaiNN's own catalog (the Model/Voice elements the export already
  // carries), never a hard-coded tier list ("Picklists come from
  // the catalog"). Models are offered by `api_id` -- what the engine documents, the plan
  // stamps and the cost ledger records -- filtered by the capability the field consumes;
  // Voices by slug, the registry key the TTS layer resolves, and only when the voice has a
  // provider id. An empty picklist leaves the field as free text: a select with no options
  // is worse than a text box.
  function catalogOptionValues(concept, capability) {
    const wanted = String(capability || '').toLowerCase()
    const out = new Set()
    for (const el of allElements) {
      if (!el || String(el.concept) !== concept) continue
      const fields = el.fields || {}
      const slug = String(fields.slug || el.slug || el.name || '').trim()

      let refEntry = null
      if (concept === 'Model' && blueprintCatalog?.models) {
        refEntry = blueprintCatalog.models[slug]
        if (!refEntry) {
          // Fallback matching if version infix differs (e.g. minimax-speech-hd vs minimax-speech-2-8-hd)
          const norm = slug.replace(/[-_.]/g, '').toLowerCase()
          for (const [k, v] of Object.entries(blueprintCatalog.models)) {
            if (k.replace(/[-_.]/g, '').toLowerCase() === norm) {
              refEntry = v
              break
            }
            const kNoVer = k
              .replace(/-\d+(?:-\d+)*-/, '-')
              .replace(/[-_.]/g, '')
              .toLowerCase()
            const slugNoVer = slug
              .replace(/-\d+(?:-\d+)*-/, '-')
              .replace(/[-_.]/g, '')
              .toLowerCase()
            if (kNoVer === slugNoVer) {
              refEntry = v
              break
            }
          }
        }
      } else if (concept === 'Voice' && blueprintCatalog?.voices) {
        refEntry = blueprintCatalog.voices[slug]
      } else if (blueprintCatalog) {
        const cat = blueprintCatalog[concept.toLowerCase() + 's'] || blueprintCatalog[concept]
        if (cat) refEntry = cat[slug]
      }

      // Merge: reference base, domain element overlay wins
      const mergedFields = { ...(refEntry || {}), ...fields }

      if (concept === 'Model') {
        if (!(mergedFields.allowed === true || mergedFields.allowed === 'true')) continue
        if (wanted && String(mergedFields.capability || '').toLowerCase() !== wanted) continue
      }
      if (concept === 'Voice' && !mergedFields.voice_id) continue
      const value =
        concept === 'Model'
          ? mergedFields.api_id || mergedFields.slug || el.slug || el.name
          : el.slug || mergedFields.slug || el.name
      if (value) out.add(String(value))
    }
    return [...out].sort()
  }
  for (const f of allFields) {
    if (!f || !f.options_from) continue
    const [kind, capability] = String(f.options_from).split(':')
    const trimmed = kind.trim()
    const concept =
      trimmed.toLowerCase() === 'models'
        ? 'Model'
        : trimmed.toLowerCase() === 'voices'
          ? 'Voice'
          : trimmed.endsWith('s')
            ? trimmed.slice(0, -1)
            : trimmed
    if (!concept) continue
    const options = catalogOptionValues(concept, capability)
    if (options.length > 0) {
      f.type = 'select'
      f.options = options
    }
  }

  // Compute per-model provenance warning counts through nn-core's `checkProvenance`
  // (`includeArchived: true` so the console lets a human review and accept warnings on
  // archived, closed, and missing-file models too).
  let lineageSummary = null
  if (
    payloadHelper.checkProvenance &&
    payloadHelper.buildChangeLogFromChangesets &&
    payloadHelper.parseKnowledge
  ) {
    try {
      const log = changeLog
      const provModels = []
      for (const m of payloadModels) {
        const relPath = relative(root, m.filePath).replace(/\\/g, '/')
        const indexEntry = domainIndex.byPath(relPath)
        const modelId = indexEntry?.id || payloadHelper.displayStem(basename(relPath))
        try {
          provModels.push({
            modelId,
            model: payloadHelper.parseKnowledge(m.content),
            path: relPath,
            archived: indexEntry?.lifecycle?.terminal === true,
          })
        } catch {
          // Skip unparseable model documents.
        }
      }
      const provReport = payloadHelper.checkProvenance(log, provModels, { includeArchived: true })
      const byModel = new Map()
      const ensure = (id) => {
        const key = String(id || '').trim()
        if (!key) return null
        let bucket = byModel.get(key)
        if (!bucket) {
          bucket = { total: 0, codes: {}, acknowledged: 0 }
          byModel.set(key, bucket)
        }
        return bucket
      }
      for (const d of provReport.diagnostics || []) {
        const unit = String(d.unit || '')
        const at = unit.indexOf('@')
        let mId = at === -1 ? unit : unit.slice(0, at)
        if (!mId && d.message) {
          const mMatch = /of model "([^"]+)"/.exec(d.message)
          if (mMatch) mId = mMatch[1]
        }
        const bucket = ensure(mId)
        if (!bucket) continue
        bucket.total++
        bucket.codes[d.code] = (bucket.codes[d.code] || 0) + 1
      }
      for (const d of provReport.acknowledged || []) {
        const unit = String(d.unit || '')
        const at = unit.indexOf('@')
        let mId = at === -1 ? unit : unit.slice(0, at)
        if (!mId && d.message) {
          const mMatch = /of model "([^"]+)"/.exec(d.message)
          if (mMatch) mId = mMatch[1]
        }
        const bucket = ensure(mId)
        if (bucket) bucket.acknowledged++
      }
      const summaryById = new Map()
      for (const ms of modelSummaries) {
        if (!ms || ms.id === 'changes') continue
        const bucket = byModel.get(ms.id)
        if (bucket) {
          if (bucket.total > 0) {
            ms.lineageWarnings = { total: bucket.total, codes: bucket.codes }
          }
          if (bucket.acknowledged > 0) {
            ms.acknowledgedWarnings = bucket.acknowledged
          }
          summaryById.set(ms.id, {
            id: ms.id,
            title: ms.title || ms.id,
            archived: Boolean(ms.lifecycle && ms.lifecycle.terminal),
            total: bucket.total,
            codes: bucket.codes,
            acknowledged: bucket.acknowledged,
          })
        }
      }
      for (const [mId, bucket] of byModel) {
        if (summaryById.has(mId) || (bucket.total === 0 && bucket.acknowledged === 0)) continue
        summaryById.set(mId, {
          id: mId,
          title: mId,
          archived: false,
          total: bucket.total,
          codes: bucket.codes,
          acknowledged: bucket.acknowledged,
        })
      }
      const items = [...summaryById.values()].filter((x) => x.total > 0 || x.acknowledged > 0)
      if (items.length > 0) {
        lineageSummary = { models: items }
      }
    } catch (err) {
      warn(`lineage summary unavailable: ${err.message}`)
    }
  }

  // No fabricated domain version: the domain meta carries `generated` plus the real
  // per-model `knowledge_version` / `sha256` in `models[]` (D4). The draft store key
  // (`domainId`) is deliberately NOT content-derived, or drafts would vanish on every
  // edit; a scoped console appends `::scope:<hash8 of sorted model ids>` so different
  // scopes never share a draft store (the runtime appends `::view:<id>`).
  embedUserAvatars(root, allElements, warn)
  const baseDomainId = `${basename(root)}-${hashSlice(domainIdSourcePath(root), 8)}`
  const domainId = scoped
    ? `${baseDomainId}::scope:${hashSlice([...scopeModelIds].sort().join('\n'), 8)}`
    : baseDomainId
  // The domain's declared `workspace_id` names the changesets this console downloads, the
  // same name the runner gives its own (`<workspace_id>_<author>_<stamp>_changes_NN.md`).
  const workspaceId = scoped ? '' : declaredWorkspaceId(root)

  let filesData = null
  if (opts.files !== false && !opts.noFiles) {
    try {
      filesData = await collectWorkspaceFiles(root, {
        elements: allElements,
        changesets,
        onWarning: warn,
      })
    } catch (err) {
      warn(`error scanning files: ${err.message}`)
    }
  }

  const procedureGraphs = collectProcedureRuns({
    root,
    models,
    payloadModels,
    wholeDomain,
    helper: payloadHelper,
    compare: viewsLib.compareCodeUnits,
    changesets,
    catalogProcedures: allProcedures,
  })
  // The whole ledger, not `payloadChangesets`: a console that omits its Changes tab for size
  // still shows when a run started.
  addRunDerivedFields({ elements: allElements, changesets, procedureGraphs })

  // Local-only snapshot: never run the networked preflight during an export.
  let localPreflight = null
  if (wholeDomain) {
    const auditDirs = [
      join(repoRoot, 'skills', 'nn-preflight', 'scripts'),
      join(homedir(), '.agents', 'skills', 'nn-preflight', 'scripts'),
    ]
    const auditDir = auditDirs.find(
      (dir) =>
        existsSync(join(dir, 'preflight-check.js')) && existsSync(join(dir, 'domain-audit.js')),
    )
    try {
      if (!auditDir) throw new Error('Local preflight auditors are not installed')
      localPreflight = {
        scope: 'local-snapshot',
        items: [
          ...req(join(auditDir, 'preflight-check.js')).scanWorkspaceSources(root).items,
          ...req(join(auditDir, 'domain-audit.js')).auditDomain(root, {
            blueprintsDir: packagesDir,
          }).items,
        ],
      }
    } catch (err) {
      warn(`local diagnostics unavailable: ${err.message}`)
      localPreflight = {
        scope: 'local-snapshot',
        items: [{ status: 'unavailable', detail: 'Local diagnostics could not be collected.' }],
      }
    }
  }

  const domainPayload = {
    viewData,
    schema: {
      concepts: allConcepts,
      fields: allFields,
      markers: allMarkers,
      matrices: allMatrixDecls,
      procedures: allProcedures,
    },
    model: {
      meta: {
        title: basename(root) + ' Domain',
        model: basename(root),
        modelId: basename(root),
        domainId,
        ...(workspaceId ? { workspaceId } : {}),
        // The nonce names this console (address-independent, so it survives a move); the
        // secret is the HMAC key a console seals its human verdicts and drafts with.
        consoleNonce: consoleRuntimeNonceOf({ domainId, models: modelSummaries }),
        consoleSecret: consoleSecretOf(root),
        generated: undefined,
        changesBlueprintVersion,
        ...(localPreflight ? { preflight: localPreflight } : {}),
        ...(lineageSummary ? { lineageSummary } : {}),
        models: modelSummaries,
        domain: {
          title: basename(root) + ' Domain',
          address: 'domaiNN_NN.md',
          modelCount: modelSummaries.length,
          sourceCount: domainSources.size,
        },
        ...(omitChanges ? { changesOmitted: { count: changeCount, bytes: changesBytes } } : {}),
        ...(wholeDomain
          ? {
              versions: {
                ...blueprintVersionRows(
                  blueprintUses.concat(changesetBlueprintUses(root, changesets)),
                  consoleDir,
                  root,
                ),
                installation: installationRecord(root),
              },
            }
          : {}),
      },
      elements: allElements,
      matrices: allMatrices,
      // D2: the domain's changesets, newest first by file stamp. Read-only, never
      // written into a model.
      changes: payloadChangesets,
      ...(filesData ? { files: filesData } : {}),
      ...(procedureGraphs.length > 0 ? { procedureGraphs } : {}),
    },
  }

  // The conditional `changesOmitted` spread above closes the inferred meta type, so
  // widen it before adding the optional scope.
  /** @type {Record<string, unknown>} */
  const payloadMeta = domainPayload.model.meta
  const stagingDir =
    opts.stagingDir || opts.staging || scopeObj.stagingDir || scopeObj.staging || null
  const isDelivery =
    (typeof view === 'string' && view.endsWith('-delivery')) ||
    Boolean(scopeObj.delivery) ||
    Boolean(stagingDir) ||
    (typeof scopeObj.outFile === 'string' && /(?:^|\/)deliveries\/v\d+\//.test(scopeObj.outFile))

  // For delivery view, sanitize internal operating data (costs, budget, ledger, image prompts)
  if (isDelivery) {
    domainPayload.model.elements = domainPayload.model.elements.filter((el) => {
      const c = String(el.concept || '').toLowerCase()
      return !['ledger', 'cost', 'spend', 'budget'].some((k) => c.includes(k))
    })
    const STRIP_FIELD_RE =
      /^(cost|costs|budget|budgets|spend|ledger|prompt|image_prompt|prompts|negative_prompt)$/i
    for (const el of domainPayload.model.elements) {
      if (el.fields && typeof el.fields === 'object') {
        for (const k of Object.keys(el.fields)) {
          if (STRIP_FIELD_RE.test(k)) delete el.fields[k]
        }
      }
    }
    if (domainPayload.viewData) {
      const stripData = (obj) => {
        if (!obj || typeof obj !== 'object') return
        for (const k of Object.keys(obj)) {
          if (STRIP_FIELD_RE.test(k)) {
            delete obj[k]
          } else if (typeof obj[k] === 'object') {
            stripData(obj[k])
          }
        }
      }
      stripData(domainPayload.viewData)
    }
    if (domainPayload.model && domainPayload.model.meta) {
      const meta = /** @type {Record<string, any>} */ (domainPayload.model.meta)
      delete meta.preflight
      delete meta.ledger
      delete meta.costs
      delete meta.budget
    }
  }

  const readOnly = scopeObj.readOnly === true
  if (scoped) {
    const scopeMeta = { models: [...scopeModelIds].sort(), label: scopeLabelOf(selected) }
    if (view) scopeMeta.view = view
    if (readOnly) scopeMeta.readOnly = true
    payloadMeta.consoleScope = scopeMeta
  } else if (view || readOnly) {
    payloadMeta.consoleScope = {
      ...(view ? { view } : { view: '' }),
      ...(readOnly ? { readOnly: true } : {}),
    }
  }

  // Output location. A console (whole-domaiNN or model-scoped) owns ONE stable file
  // from the shared path builder; only a lone view export keeps a write-once family
  // (<view>_view/, <view>-<key>_view/).
  const scopeKey = scoped ? await scopeKeyOf(selected, root) : null
  let familyDir = null
  let familyKey = null
  let relativePath = null
  if (isDelivery) {
    familyDir = null
    familyKey = null
    if (typeof scopeObj.outFile === 'string' && scopeObj.outFile) {
      const abs = resolve(root, scopeObj.outFile)
      if (!isInsideRoot(abs, root)) {
        throw new ConsoleExportError(`outFile must resolve inside ${root}.`, 'OUTFILE_INVALID')
      }
      relativePath = relative(root, abs).replace(/\\/g, '/')
    } else {
      relativePath = payloadHelper.consoleOutputPath(
        scopeObj.delivery ? { delivery: scopeObj.delivery } : scope,
      )
    }
  } else if (view) {
    familyKey = scoped ? `${view}-${scopeKey}_view` : `${view}_view`
    familyDir = `artifacts/${familyKey}`
  } else {
    relativePath = payloadHelper.consoleOutputPath(wholeDomain ? 'domain' : { model: scopeKey })
  }
  // A caller may pin the exact file (for example the delivery HTML inside
  // deliveries/v<N>/); it must stay inside the domaiNN.
  if (typeof scopeObj.outFile === 'string' && scopeObj.outFile && !isDelivery) {
    const abs = resolve(root, scopeObj.outFile)
    if (!isInsideRoot(abs, root)) {
      throw new ConsoleExportError(`outFile must resolve inside ${root}.`, 'OUTFILE_INVALID')
    }
    familyDir = null
    familyKey = null
    relativePath = relative(root, abs).replace(/\\/g, '/')
  }

  const finalAbsPath = relativePath ? join(root, relativePath) : null
  // A delivery console is immutable, and this one rule governs both write shapes: a
  // staged export and one written straight to its final path. It runs before the page is
  // rendered, so a refused delivery costs nothing and leaves no staged copy behind.
  if (isDelivery && finalAbsPath && existsSync(finalAbsPath)) {
    return {
      path: finalAbsPath,
      relativePath,
      status: 'error',
      error: `Delivery console already exists at ${relativePath}; deliveries are immutable`,
      origin: null,
      knowledgeVersions: versionsOf(modelSummaries),
      opened: false,
    }
  }

  const outDirAbs = familyDir ? join(root, familyDir) : dirname(join(root, relativePath))
  // Bundle the fold once, before any render needs it; `buildHtml` runs several times.
  await loadProcedureFoldSlot()
  // The copy stamp belongs to the whole-domaiNN console only: an artifact or a lone-view
  // console is committed or published and must reproduce byte for byte in any checkout.
  const origin =
    opts.origin !== false && wholeDomain && !view && !isDelivery ? consoleOriginOf(root) : null
  let heldOrigin = null
  const buildHtml = (generated, stamp = origin) => {
    domainPayload.model.meta.generated = generated
    let rendered = renderConsole(resolvedShell, null, config, domainPayload, outDirAbs, root, stamp)
    if (omitChanges)
      rendered = injectChangesNotice(rendered, { count: changeCount, bytes: changesBytes })
    // The page theme is the shell's own `<html lang="en" data-theme="light">`: the inlined
    // stylesheet always contains the `data-theme=` literal, so patching the document after
    // inlining could never fire (backlog console-builder-d20).
    return viewsLib.inlineConsoleAssets(rendered, preparedAssets)
  }
  // Final size gate, before the first write of this run.
  const bytes = (text) => Buffer.byteLength(text, 'utf8')
  const slotBytes = (rendered, id) => {
    const match = new RegExp(`<script type="[^"]*" id="${id}">([\\s\\S]*?)</script>`).exec(rendered)
    return match ? bytes(match[1].trim()) : 0
  }

  // A domain declares its own thresholds in the manifest frontmatter; an
  // unusable declaration is reported and the shipped defaults stay.
  const manifestPath = join(root, 'domaiNN_NN.md')
  let manifestFrontmatter = null
  if (existsSync(manifestPath)) {
    try {
      manifestFrontmatter = frontmatterOf(await readFile(manifestPath, 'utf8'))
    } catch {
      manifestFrontmatter = null
    }
  }
  const sizeBudget = viewsLib.resolveSizeBudget(manifestFrontmatter)
  for (const problem of sizeBudget.problems) {
    warn(problem)
  }

  const budgetOf = (rendered, strategy = 'none') =>
    viewsLib.evaluateSizeBudget({
      bundle: bytes(preparedAssets.bundleScript) + bytes(preparedAssets.css),
      // What the payload costs in the page: the schema slot plus the compressed model slot.
      models: slotBytes(rendered, 'nn-schema') + slotBytes(rendered, 'nn-model'),
      // What it costs once the browser inflates it. The model slot is deflate-raw +
      // base64, so the file size alone cannot see a payload that compresses well and
      // explodes in memory; the gate takes the larger of the two.
      modelsRawBytes: bytes(JSON.stringify(domainPayload.model)),
      views:
        preparedAssets.viewScripts.reduce((sum, script) => sum + bytes(script), 0) +
        (preparedAssets.viewStyles || []).reduce((sum, style) => sum + bytes(style), 0),
      total: bytes(rendered),
      budget: sizeBudget,
      strategy,
    })

  let html = buildHtml(new Date().toISOString())
  let budget = budgetOf(html)

  // Degrade instead of refusing to write: the resolved citation payload goes first (the
  // raw field values survive). There is no history step: an element carries positions
  // into the embedded ledger, never a copy of its changes. The strategy the step applied
  // travels in the gate's message.
  let strategy = 'none'
  if (budget.status === 'fail') {
    const strippedCitations = viewsLib.stripConsoleCitations(domainPayload)
    if (strippedCitations > 0) {
      strategy = 'strip-citations'
      html = buildHtml(new Date().toISOString())
      budget = budgetOf(html, strategy)
      warn(
        `console exceeded ${sizeBudget.failBytes} B; ` +
          `exported degraded (${strategy}) — dropped the resolved citations of ${strippedCitations} elements` +
          ` (their raw field values are untouched).`,
      )
    }
  }
  if (budget.status === 'fail') throw new ConsoleExportError(budget.message, 'CONSOLE_TOO_LARGE')
  if (budget.status === 'warn') warn(budget.message)
  log(budget.breakdown)

  const inputs = payloadModels.map((m) => relative(root, m.filePath).replace(/\\/g, '/'))
  const knowledgeVersions = versionsOf(modelSummaries)
  let status
  let absPath
  let relPath

  if (!familyDir) {
    // Stable file: replaced through a temp file + rename, only when the bytes move.
    const stagingDirAbs = stagingDir ? resolve(root, stagingDir) : null
    absPath = stagingDirAbs ? join(stagingDirAbs, basename(relativePath)) : finalAbsPath
    relPath = relativePath

    let isUnchanged = false
    if (strategy === 'none' && existsSync(absPath)) {
      const previous = await readFile(absPath, 'utf-8')
      const previousGenerated = extractModelMetaFromHtml(previous)?.generated
      // Re-render with the previous generated stamp and the previous copy stamp: identical
      // bytes mean nothing changed. A new HEAD, branch or dirty count alone never forces a
      // write (the stamp records the export that produced this content), but another root does.
      const previousOrigin = originOfHtml(previous)
      if (
        previousGenerated &&
        (previousOrigin?.root ?? null) === (origin?.root ?? null) &&
        buildHtml(previousGenerated, previousOrigin) === previous
      ) {
        isUnchanged = true
        heldOrigin = previousOrigin
      }
    }
    if (isUnchanged) {
      status = 'unchanged'
      log(`= ${basename(absPath)} unchanged`)
    } else {
      await writeFileAtomic(absPath, html)
      heldOrigin = origin
      status = 'written'
      const detail = wholeDomain
        ? `${payloadModels.length} models, ${allElements.length} elements, ${domainViews.length} views`
        : `${allElements.length} elements`
      log(`✔ ${basename(absPath)} → ./${relPath} (${detail})`)
    }
    if (wholeDomain) {
      // Earlier exports wrote these beside the page; it inlines both now. Nothing is deleted.
      const leftovers = [BUNDLE_FILENAME, CSS_FILENAME].filter((name) =>
        existsSync(join(root, name)),
      )
      if (leftovers.length > 0) {
        warn(
          `${leftovers.join(' and ')} in the workspace root are leftover from an earlier export; domaiNN_console.html no longer uses them and they were not removed.`,
        )
      }
    }
  } else {
    // Lone view export: a write-once family member; assets are inlined, so no sibling file.
    const members = await familyMembers(root, familyDir, familyKey, 'html')
    const latest = payloadHelper.latestOfFamily(members)
    let isUnchanged = false
    if (latest) {
      const previous = await readFile(join(root, latest.path), 'utf-8')
      const previousGenerated = extractModelMetaFromHtml(previous)?.generated
      if (previousGenerated && buildHtml(previousGenerated) === previous) isUnchanged = true
    }
    if (isUnchanged) {
      status = 'unchanged'
      absPath = join(root, latest.path)
      relPath = latest.path
      log(`= ${basename(latest.path)} unchanged`)
    } else {
      const result = await payloadHelper.writeOnce(
        root,
        { dir: familyDir, key: familyKey, ext: 'html' },
        html,
        { inputs },
      )
      absPath = join(root, result.path)
      relPath = result.path
      if (result.status === 'deduplicated') {
        status = 'unchanged'
        log(`= ${basename(result.path)} unchanged`)
      } else {
        status = 'written'
        log(
          `✔ ${basename(result.path)} → ./${result.path} (view ${view}, ${allElements.length} elements)`,
        )
      }
    }
  }

  const opening = await openConsole(absPath, {
    open,
    launcher,
    platform,
    cooldownMs:
      openCooldownMinutes === undefined ? openCooldownMs() : openCooldownMinutes * 60 * 1000,
  })
  return {
    path: absPath,
    relativePath: relPath,
    status,
    origin: heldOrigin,
    knowledgeVersions,
    opened: opening.opened,
    ...(opening.alreadyOpen ? { alreadyOpen: true } : {}),
    ...(opening.openError ? { openError: opening.openError } : {}),
  }
}
