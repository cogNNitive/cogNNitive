/**
 * scripts/console-export-runs.mjs, part of `export-console.mjs`.
 *
 * Procedure runs: graphs, folded state, capture templates, derived fields, slot bindings
 * and the domaiNN procedure entries.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, relative, resolve, dirname, isAbsolute } from 'node:path'
import { createHash } from 'node:crypto'
import { coreBlueprintOf, packageBlueprintsOf, procedureOriginOf } from './console-export-scan.mjs'
import { EMBED_TOTAL_CAP, embedRunArtifacts } from './console-export-embeds.mjs'

/* ── Procedure runs ────────────────────────────────────────────── */

/**
 * The procedure graphs and folded runs the console stepper shows (procedure-runner S2). The
 * graph and the state come from nn-core `procedureGraph` / `foldRun` through the payload
 * mirror, the same functions `procedure_state` calls; the browser only renders the result.
 *
 * One entry per procedure document: every exported `procedures` model, plus, in a whole-domaiNN
 * export, every other procedure a run names (read from its domain-relative path). A run whose
 * procedure cannot be read keeps an entry with a null graph and no state, so it is listed,
 * never dropped. Installed package references resolve within their bluepriNNt folder. Runs are the
 * `runs` instance models of the domaiNN, ordered by id.
 *
 * @param {{ root: string, models: Array<{ filePath: string, content: string, fm: any }>,
 *   payloadModels: Array<{ filePath: string, content: string, fm: any }>, wholeDomain: boolean,
 *   helper: any, compare: (a: string, b: string) => number }} input
 */
/**
 * What the capture step of a template procedure needs (the shipped `captureFields` reads it):
 * the template's field list, the placeholders its file uses, the fields it requires, its
 * collections, and the element the person fills. `null` when the run names no template or the
 * template cannot be read, so the step falls back to a plain "Mark done" instead of a form
 * that would collect values nothing renders.
 *
 * The template is named by the run's `template` parameter as `<model>@<element>`; the field
 * list comes from the target Concept's declarations, the placeholders from the file's own
 * `{{name}}` tokens. Only placeholders the Concept declares are offered: a token the Concept
 * does not declare is a render error, not a field to fill.
 *
 * @param {string} root domaiNN root
 * @param {{ params: Record<string, unknown> }} run the folded run
 * @param {any} helper the payload mirror
 * @param {(rel: string) => string | null} readModel the domain-relative reader
 */
export function captureTemplateOf(root, run, helper, readModel, schemaTexts = []) {
  const ref = run && run.params && run.params.template
  if (typeof ref !== 'string' || ref.trim() === '') return null
  const at = ref.lastIndexOf('@')
  if (at <= 0) return null
  const modelId = ref.slice(0, at)
  const slug = ref.slice(at + 1)
  const declaration = templateDeclarationOf(modelId, slug, helper, readModel, schemaTexts)
  if (!declaration) return null
  const required = declaration.required.filter((name) => declaration.fields.includes(name))
  const placeholders = declaration.placeholders.filter(
    (name) => declaration.fields.includes(name) || declaration.collections.includes(name),
  )
  const instance = run.params && typeof run.params.instance === 'string' ? run.params.instance : ''
  return {
    instance,
    fields: declaration.fields,
    placeholders,
    required,
    collections: declaration.collections,
  }
}

/** The Template element of one model, its target Concept's fields, and its file's tokens. */
function templateDeclarationOf(modelId, slug, helper, readModel, schemaTexts) {
  const catalog = readModel(`kNNowledge/${modelId}_NN.md`)
  if (catalog === null || catalog === undefined) return null
  const parsed = helper.parseKnowledge(catalog)
  const template = (parsed.elements.get('Template') || []).find((n) => n.slug === slug)
  if (!template) return null
  const target = String(template.fields.target_concept || '').trim()
  const file = String(template.fields.file || '').trim()
  if (target === '' || file === '') return null
  const collections = (parsed.elements.get('Collection') || [])
    .map((n) => String(n.name || '').trim())
    .filter(Boolean)
  // The target Concept's fields live in the schema the instance model resolves to, not in the
  // catalog that holds the Template: read them from the instance's own parent_spec document.
  const fields = conceptFieldNames(parsed, target, schemaTexts, helper)
  const text = readModel(file)
  if (text === null || text === undefined) return null
  return {
    fields,
    placeholders: placeholdersIn(text),
    required: inlineListOf(template.fields.required),
    collections,
  }
}

/**
 * Every text that may hold a Concept's Field Definitions: the parsed models, plus the
 * bluepriNNt document each model resolves its `parent_spec` to. A domain's own bluepriNNt
 * keeps its Field Definitions in `specs/<name>_spec_NN.md`, which is not a model, so a
 * lookup that only read models found no fields at all.
 */
function schemaSourceTexts(root, models) {
  const out = models.map((m) => m.content)
  const seen = new Set()
  for (const m of models) {
    const name = String((m.fm && m.fm.parent_spec && m.fm.parent_spec.name) || '')
    const url = String((m.fm && m.fm.parent_spec && m.fm.parent_spec.url) || '')
    if (name === '' || seen.has(name)) continue
    seen.add(name)
    const candidates = [
      url.startsWith('specs/') ? url : '',
      `specs/${name}_spec_NN.md`,
      `specs/bluepriNNts/${name}/spec_NN.md`,
    ].filter(Boolean)
    for (const rel of candidates) {
      const abs = resolve(root, rel)
      if (relative(root, abs).startsWith('..')) continue
      try {
        const text = readFileSync(abs, 'utf-8')
        if (!out.includes(text)) out.push(text)
        break
      } catch {
        /* not there: try the next spelling */
      }
    }
  }
  return out
}

/**
 * The fields a Concept declares. A catalog that declares the Concept itself is authoritative;
 * otherwise the Concept is looked up in the schema the instance model names, which is where a
 * domain's own bluepriNNt keeps its Field Definitions.
 */
function conceptFieldNames(catalogParsed, concept, schemaTexts, helper) {
  const fromCatalog = fieldNamesIn(catalogParsed, concept)
  if (fromCatalog.length > 0) return fromCatalog
  for (const [i, text] of schemaTexts.entries()) {
    const names = fieldNamesIn(helper.parseKnowledge(text), concept)
    if (names.length > 0) return names
  }
  return []
}

/** The Field Definitions of one Concept in a parsed document, in declaration order. */
function fieldNamesIn(parsed, concept) {
  const out = []
  for (const field of parsed.elements.get('Field Definition') || []) {
    if (String(field.fields.concept || '').trim() !== concept) continue
    const name = String(field.name || '').trim()
    if (name && !out.includes(name)) out.push(name)
  }
  return out
}

/** Every `{{name}}` token of a template file, in first-seen order. */
function placeholdersIn(text) {
  const out = []
  const re = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g
  let m
  while ((m = re.exec(text))) if (!out.includes(m[1])) out.push(m[1])
  return out
}

/** An inline `[a, b]` field as a list; an already-parsed array passes through. */
function inlineListOf(value) {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean)
  const text = String(value ?? '').trim()
  if (text === '') return []
  return text
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((v) => v.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean)
}

/**
 * The procedure graphs and folded runs the console stepper shows (procedure-runner S2). The
 * graph and the state come from nn-core `procedureGraph` / `foldRun` through the payload
 * mirror, the same functions `procedure_state` calls; the browser only renders the result.
 *
 * One entry per procedure document: every exported `procedures` model, plus, in a whole-domaiNN
 * export, every other procedure a run names (read from its domain-relative path). A run whose
 * procedure lives in a bluepriNNt package (`bluepriNNt:<pkg>/<doc>`) or cannot be read keeps
 * an entry with a null graph and no state, so it is listed, never dropped. Runs are the
 * `runs` instance models of the domaiNN, ordered by id.
 *
 * A paused run carries who paused it, when and why (`state.pause`), read from the change log
 * the same way `procedure_state` reads it; without `changesets` the pause is null.
 *
 * @param {{ root: string, models: Array<{ filePath: string, content: string, fm: any }>,
 *   payloadModels: Array<{ filePath: string, content: string, fm: any }>, wholeDomain: boolean,
 *   helper: any, compare: (a: string, b: string) => number, changesets?: any[],
 *   catalogProcedures?: any[] }} input
 */
export function collectProcedureRuns({
  root,
  models,
  payloadModels,
  wholeDomain,
  helper,
  compare,
  changesets,
  catalogProcedures,
}) {
  const pauseLog =
    Array.isArray(changesets) &&
    changesets.length > 0 &&
    typeof helper.buildChangeLogFromChangesets === 'function' &&
    typeof helper.runPauseOf === 'function'
      ? helper.buildChangeLogFromChangesets(changesets)
      : null
  // The live revision of an external input a run froze (a file's sha256, an element's latest
  // applied change), read by nn-core's own rule so `staleInputs` here matches `procedure_state`.
  // The change log is built once, on the first element address a run names.
  let revLog = null
  const inputRevSources = {
    element: (address) => {
      revLog ??= helper.buildChangeLogFromChangesets(Array.isArray(changesets) ? changesets : [])
      return helper.elementLiveRev(revLog, address)
    },
    file: (rel) => {
      if (!helper.isSafeRelativeId(rel) || !helper.isInsideRoot(root, rel)) return undefined
      const abs = join(root, ...rel.split('/'))
      if (!statSync(abs, { throwIfNoEntry: false })?.isFile()) return undefined
      return createHash('sha256').update(readFileSync(abs)).digest('hex')
    },
  }
  const currentRevsOf = (graph, id, record) =>
    helper.currentInputRevsOf(
      graph,
      { id, params: record.params, inputs: record.inputs },
      (value) => helper.externalInputRevOf(value, inputRevSources),
    )
  const relOf = (m) => relative(root, m.filePath).replace(/\\/g, '/')
  const blueprintOf = (m) => coreBlueprintOf(helper.parentSpecNameOf(m.fm))
  const entries = new Map()
  const embedBudget = { left: EMBED_TOTAL_CAP }
  const packages = packageBlueprintsOf(root)
  const packageProcedurePath = (reference) => {
    if (!reference.startsWith('bluepriNNt:') || reference.includes('\\')) return null
    const parts = reference.slice('bluepriNNt:'.length).split('/')
    if (parts.length !== 3 || parts[1] !== 'procedures') return null
    const parsed = helper.parseName(parts[2])
    if (parsed.kind !== 'nn' || !parsed.stem.endsWith('_procedures')) return null
    const name = [...packages.keys()].find((key) => key.toLowerCase() === parts[0].toLowerCase())
    if (!name) return null
    try {
      const base = realpathSync(join(root, 'specs', 'bluepriNNts'))
      const pkg = realpathSync(join(base, name))
      const file = realpathSync(join(pkg, parts[1], parts[2]))
      const packageRel = relative(base, pkg)
      const fileRel = relative(pkg, file)
      return packageRel &&
        !packageRel.startsWith('..') &&
        !isAbsolute(packageRel) &&
        fileRel &&
        !fileRel.startsWith('..') &&
        !isAbsolute(fileRel) &&
        statSync(file).isFile()
        ? file
        : null
    } catch {
      return null
    }
  }
  // Resolve a blueprint procedure of the catalog scope `bluepriNNt:<pkg>` to its document
  // inside specs/bluepriNNts/<pkg>/ (a hydrated or installed package folder).
  const blueprintDocPath = (scopeKey, doc) => {
    if (!scopeKey || !doc || doc.includes('\\') || isAbsolute(doc)) return null
    const parts = doc.split('/').filter((part) => part && part !== '.')
    if (!parts.length || parts.some((part) => part === '..')) return null
    const name = [...packages.keys()].find((key) => key.toLowerCase() === scopeKey.toLowerCase())
    if (!name) return null
    try {
      const base = realpathSync(join(root, 'specs', 'bluepriNNts'))
      const pkg = realpathSync(join(base, name))
      const file = realpathSync(join(pkg, ...parts))
      const packageRel = relative(base, pkg)
      const fileRel = relative(pkg, file)
      return packageRel &&
        !packageRel.startsWith('..') &&
        !isAbsolute(packageRel) &&
        fileRel &&
        !fileRel.startsWith('..') &&
        !isAbsolute(fileRel) &&
        statSync(file).isFile()
        ? file
        : null
    } catch {
      return null
    }
  }
  const addEntry = (file, content) => {
    let graph = null
    let title = file
    if (content !== null) {
      const parsed = helper.parseKnowledge(content)
      graph = helper.procedureGraph(parsed)
      title = (parsed.frontmatter && parsed.frontmatter.title) || file
    }
    const entry = {
      file,
      title,
      graph,
      slots: [],
      runs: [],
      origin: procedureOriginOf(file, packages),
    }
    if (content !== null)
      entry.slots = slotDeclarationsOf(helper.parseKnowledge(content).frontmatter)
    entries.set(file, entry)
    return entry
  }
  for (const m of payloadModels) {
    const file = relOf(m)
    if (
      helper.roleOf({ path: file, parentSpecName: helper.parentSpecNameOf(m.fm) }) === 'procedure'
    )
      addEntry(file, m.content)
  }
  // Blueprint procedures reach the Procedures view through the model's parent_spec catalog
  // (schema.procedures) even when the blueprint package is hydrated rather than a console
  // model of the domaiNN. Carry their document graph under the same blueprint-addressed file
  // the catalog resolves them by, so clicking one opens the Procedure sheet.
  for (const p of Array.isArray(catalogProcedures) ? catalogProcedures : []) {
    if (!p || p.status === 'shadowed') continue
    const scope = String((p.def && p.def.scope) || '')
    if (!scope.startsWith('bluepriNNt:')) continue
    const doc = String((p.def && p.def.doc) || p.path || '').replace(/^\.\//, '')
    if (!doc) continue
    const file = scope + '/' + doc
    if (entries.has(file)) continue
    const abs = blueprintDocPath(scope.slice('bluepriNNt:'.length), doc)
    if (!abs) continue
    addEntry(file, readFileSync(abs, 'utf-8'))
  }
  const runs = models
    .filter((m) => blueprintOf(m) === 'runs')
    .map((m) => ({ file: relOf(m), record: helper.runModelOf(helper.parseKnowledge(m.content)) }))
    .filter((r) => r.record !== null)
    .map((r) => ({ ...r, id: r.file.split('/').slice(-2, -1)[0] || r.file }))
    .sort((a, b) => compare(a.id, b.id))
  for (const { file, record, id } of runs) {
    if (pauseLog && record.state === 'paused') {
      const pause = helper.runPauseOf(pauseLog.all, id)
      if (pause) record.pause = pause
    }
    let entry = entries.get(record.procedure)
    if (!entry) {
      if (!wholeDomain) continue
      const abs = record.procedure.startsWith('bluepriNNt:')
        ? packageProcedurePath(record.procedure)
        : resolve(root, record.procedure)
      const inside =
        abs !== null &&
        record.procedure !== '' &&
        (record.procedure.startsWith('bluepriNNt:') || !relative(root, abs).startsWith('..'))
      entry = addEntry(
        record.procedure,
        inside && existsSync(abs) ? readFileSync(abs, 'utf-8') : null,
      )
    }
    const readDomainFile = (rel) => {
      const abs = resolve(root, rel)
      if (rel === '' || relative(root, abs).startsWith('..') || !existsSync(abs)) return null
      return readFileSync(abs, 'utf-8')
    }
    const capture = captureTemplateOf(
      root,
      record,
      helper,
      readDomainFile,
      schemaSourceTexts(root, models),
    )
    entry.runs.push({
      id,
      file,
      closed:
        record.state === 'completed' || record.state === 'failed' || record.state === 'cancelled',
      defRev: record.defRev,
      params: record.params,
      // `<run-id>@<step-slug>` of the calling run's Step Run row; undefined (so absent from the JSON) on a run started on its own.
      caller: record.caller,
      // The write counter a Step Request pins (`base_seq`): the console must send the seq the
      // person saw, or the runner reads the request as made against an older state.
      seq: record.seq,
      // The requests the run already holds, so a person sees what became of what they asked.
      requests: record.requests ?? {},
      // The rows the fold read: the base the console projects its unsent drafts onto.
      model: runRowsOf(record),
      // The run's files the reviewer reads, carried inside the console (it is emailed alone).
      embeds: entry.graph ? embedRunArtifacts(root, entry.graph, record, embedBudget) : {},
      state: entry.graph
        ? helper.foldRun(entry.graph, record, {
            defRev: record.defRev,
            runId: id,
            currentRevs: currentRevsOf(entry.graph, id, record),
            // The payload mirror is the console bundle's own exports, and it does not carry
            // crashProbe. A procedure whose run has an engine step still marked active was
            // never exercised before, so the call was never made; passing undefined keeps the
            // fold's own default (no staleness probe) instead of throwing mid-export.
            activeStepIsStale:
              typeof helper.crashProbe === 'function'
                ? (slug, row) => helper.crashProbe(row, { now: Date.now() })
                : undefined,
          })
        : null,
      // What the capture step asks the person for, when the run renders a template. The
      // Concept's Field Definitions live in the schema the instance model resolves to, so
      // every parsed model travels with it.
      ...(capture !== null ? { template: capture, instance: capture.instance } : {}),
      // The person's final choice, once an import recorded it beside the run: the console then
      // shows it as done instead of offering the choice again.
      ...handoffOf(resolve(root, dirname(file), 'handoff.json'), id),
    })
  }
  return [...entries.values()].sort((a, b) => compare(a.file, b.file))
}

/**
 * Derived, read-only fields for the elements of a run, so the filtered Runs view can show and
 * sort them like any stored field. Nothing here is written to a document:
 *
 * - `Procedure Run`: `current_step` (the name of the step the fold says the run is on),
 *   `started_at` (its first change) and `updated_at` (its last change, any row of the run).
 * - `Run Artifact`: `started_at` / `updated_at` over the changes that target that row.
 *
 * A run records no timestamp of its own: since the state-model change its history is the change
 * log of its model, so the dates are the `applied_at` of the changesets that target it
 * (`<run>` for its creation, `<run>@<slug>` for a row). File times are never used: they differ
 * on every checkout and would make the committed fixtures unreproducible. A run with no ledger
 * gets no dates. The element hash is left as it was, so a derived value never reads as an edit,
 * and `derivedFields` names what was derived so the console never offers to change it.
 *
 * @param {{ elements: any[], changesets: any[], procedureGraphs: any[] }} input
 */
export function addRunDerivedFields({ elements, changesets, procedureGraphs }) {
  /** run id -> name of the step the run is on */
  const stepOf = new Map()
  for (const entry of procedureGraphs || []) {
    for (const run of entry.runs || []) {
      const slug = run && run.state && run.state.currentStep
      if (!slug) continue
      const step = entry.graph && entry.graph.steps && entry.graph.steps[slug]
      stepOf.set(String(run.id), (step && step.name) || String(slug))
    }
  }

  /** run id -> { span: [first, last], rows: Map<slug, [first, last]> } */
  const ledger = new Map()
  const widen = (span, at) => {
    if (!span) return [at, at]
    return [at < span[0] ? at : span[0], at > span[1] ? at : span[1]]
  }
  for (const cs of changesets || []) {
    for (const c of cs.changes || []) {
      const at = c.applied_at || cs.appliedAt
      if (!at) continue
      const target = String(c.target || '')
      const i = target.indexOf('@')
      const run = (i < 0 ? target : target.slice(0, i)).trim()
      if (!run) continue
      const slug =
        i < 0
          ? ''
          : target
              .slice(i + 1)
              .split('&')[0]
              .trim()
      let bucket = ledger.get(run)
      if (!bucket) ledger.set(run, (bucket = { span: null, rows: new Map() }))
      bucket.span = widen(bucket.span, String(at))
      if (slug) bucket.rows.set(slug, widen(bucket.rows.get(slug), String(at)))
    }
  }

  for (const el of elements) {
    if (!el || !el.fields || typeof el.fields !== 'object') continue
    let span = null
    const derived = []
    if (el.concept === 'Procedure Run') {
      const run = String(el.slug || '')
      const step = stepOf.get(run)
      if (step) {
        el.fields.current_step = step
        derived.push('current_step')
      }
      span = (ledger.get(run) || {}).span
    } else if (el.concept === 'Run Artifact') {
      const bucket = ledger.get(String(el.modelId || ''))
      span = bucket && bucket.rows.get(String(el.slug || ''))
    }
    if (span) {
      el.fields.started_at = span[0]
      el.fields.updated_at = span[1]
      derived.push('started_at', 'updated_at')
    }
    if (derived.length) el.derivedFields = derived
  }
}

/**
 * Resolves each procedure entry's slot bindings through the domaiNN's scope chain and attaches
 * them to the entry's declarations (`procedure-slot-navigation`, console-payload-builder).
 *
 * The chain is the one `findScopeChain(root)` builds from the domaiNN root, loaded by the same
 * `loadChain`/`resolveProcedures` the runner uses, so the console reports the binding a run would
 * read instead of re-deriving it. A procedure the chain does not carry keeps its declarations:
 * a binding the chain would not report is never emitted. A document that cannot be read is
 * skipped, and `bindSlotEntries` then keeps its binding while naming no target. Read-only.
 *
 * @param {{ root: string, entries: any[], helper: any }} input
 * @returns {any[]} the entries, each with `slots` carrying `binding` where one resolved
 */
export function attachProcedureSlotBindings({ root, entries, helper }) {
  // Always hand back a new array: the caller owns the list it passed and may rewrite it in
  // place, so returning the same reference would let one clear the other.
  const untouched = () => entries.slice()
  if (entries.length === 0) return untouched()
  let resolution
  try {
    const found = helper.findScopeChain(root)
    if (!found || found.ok === false || !found.chain) return untouched()
    const loaded = helper.loadChain(found.chain)
    if (!loaded || loaded.ok === false) return untouched()
    resolution = helper.resolveProcedures(loaded.loaded)
  } catch {
    return untouched()
  }
  const byId = new Map((resolution.procedures || []).map((p) => [p.def.id, p]))
  const inputs = []
  for (const entry of entries) {
    // The package's own definition is the floor of the chain: resolve its slots against the
    // scope fills, so the console reports the binding the scoped listing would report. An entry
    // whose definition could not be read keeps its declarations and names no binding. The
    // chain resolves one definition per id, so a shadowed entry (same id, another source)
    // never runs and must not borrow the winner's bindings.
    if (entry.status === 'shadowed') continue
    const resolved = byId.get(entry.id)
    const slots = resolved?.def.slots ?? entry.def?.slots
    if (!slots) continue
    inputs.push({
      // The declarations were parsed from the procedure document by
      // `collectProcedureRuns`, so the binding sits beside the shape the form renders.
      path: entry.path,
      slots: slotDeclarationsOf({ slots: entry.slots ?? [] }),
      bindings: resolved?.bindings ?? {},
    })
  }
  if (inputs.length === 0) return untouched()
  return helper.bindSlotEntries(entries, inputs).slice()
}

/**
 * The entries a domaiNN own procedures contribute to the console catalog: the
 * `procedures/*_procedures_NN.md` documents each scope of the chain carries, resolved with the
 * precedence a run uses (model > nearest scope > ... > domain root > bluepriNNt package) and
 * mapped to the same `status` / `shadowed_by` shape `list_blueprint_procedures` reports.
 *
 * The per-model loop only reads the catalog a model's `parent_spec` ships, so a domain whose
 * models pin foreign bluepriNNts listed their procedures and never the domain own -- the domain
 * root is the scope that outranks that package. The chain is the one `findScopeChain(root)`
 * builds from the domaiNN root and `loadChain`/`loadScopeProcedures`/`resolveProcedures` load,
 * i.e. the same core the runner reads, so a fork or a scope fill is reported exactly as a run
 * would see it. A domain whose chain cannot be read contributes nothing: an entry the chain
 * would not resolve is never invented. Read-only.
 *
 * @param {{ root: string, helper: any }} input
 * @returns {any[]} one entry per definition: the selected one, then each it shadows
 */

export function domainProcedureEntries({ root, helper }) {
  const none = []
  if (
    !helper ||
    typeof helper.findScopeChain !== 'function' ||
    typeof helper.loadChain !== 'function' ||
    typeof helper.loadScopeProcedures !== 'function' ||
    typeof helper.resolveProcedures !== 'function' ||
    typeof helper.parseFrontmatter !== 'function'
  )
    return none
  let resolution
  let nodes
  try {
    const found = helper.findScopeChain(root)
    if (!found || found.ok === false || !found.chain) return none
    const loaded = helper.loadChain(found.chain)
    if (!loaded || loaded.ok === false) return none
    const scoped = helper.loadScopeProcedures(found.chain, loaded.loaded)
    nodes = scoped.loaded.nodes || []
    // The floor is the bluepriNNt package own `procedures/` folder, which every model catalog
    // already carries (see `proceduresOf` in core); passing it again would list each package
    // procedure twice and shadow it against itself.
    resolution = helper.resolveProcedures({ ...scoped.loaded, floor: null })
  } catch {
    return none
  }
  // A shadowed entry keeps its OWN document declarations and fork record, never the winner.
  const defs = new Map()
  for (const node of nodes)
    for (const def of node.procedures || []) defs.set(def.scope + '\u0000' + def.doc, def)
  const titleOf = (doc) => {
    try {
      const fm = helper.parseFrontmatter(readFileSync(resolve(root, doc), 'utf-8'))
      return typeof fm?.title === 'string' && fm.title ? fm.title : ''
    } catch {
      return ''
    }
  }
  const entryOf = (def, extra) => ({
    id: def.id,
    name: titleOf(def.doc) || def.id,
    path: def.doc,
    source_kind: def.scope === '' ? 'scope' : 'package',
    source: def.scope,
    doc: def.doc,
    slots: (def.slots || []).map((slot) => ({ ...slot })),
    ...(def.forkOf ? { fork_of: def.forkOf } : {}),
    ...extra,
  })
  const out = []
  for (const effective of resolution.procedures || []) {
    const { def } = effective
    out.push(entryOf(def, { status: 'selected' }))
    for (const lost of effective.shadowed || []) {
      const original = defs.get(lost.scope + '\u0000' + lost.doc) || {
        id: def.id,
        scope: lost.scope,
        doc: lost.doc,
        slots: [],
      }
      out.push(entryOf(original, { status: 'shadowed', shadowed_by: lost.by }))
    }
  }
  return out
}

/**
 * The slots a procedure declares in its frontmatter (`slots: [{ name, kind, required,
 * default }]`), normalized for the console's "Start a run" form. A bare string is a required
 * value slot. Anything without a name is dropped. The presentation keys the form reads
 * (`type`, `label`, `options`, `source: markdown-files`, `output: { directory, suffix }`) pass
 * through when well-formed; core's slot parsing ignores them, so they never affect a run.
 */
export function slotDeclarationsOf(frontmatter) {
  const list = frontmatter && Array.isArray(frontmatter.slots) ? frontmatter.slots : []
  const out = []
  for (const raw of list) {
    const decl = typeof raw === 'string' ? { name: raw } : raw
    if (!decl || typeof decl !== 'object') continue
    const name = typeof decl.name === 'string' ? decl.name.trim() : ''
    if (!name) continue
    out.push({
      name,
      kind: typeof decl.kind === 'string' && decl.kind.trim() ? decl.kind.trim() : 'value',
      required: decl.required !== false,
      // A typed slot keeps its default as declared (a number, a list); an untyped one is text.
      ...(decl.default !== undefined && decl.default !== null
        ? { default: decl.type ? decl.default : String(decl.default) }
        : {}),
      ...(typeof decl.description === 'string' ? { description: decl.description } : {}),
      ...(typeof decl.type === 'string' ? { type: decl.type } : {}),
      ...(typeof decl.label === 'string' ? { label: decl.label } : {}),
      ...(Array.isArray(decl.options)
        ? { options: decl.options.filter((option) => typeof option === 'string') }
        : {}),
      ...(decl.source === 'markdown-files' ? { source: decl.source } : {}),
      ...(decl.output &&
      typeof decl.output.directory === 'string' &&
      typeof decl.output.suffix === 'string'
        ? { output: { directory: decl.output.directory, suffix: decl.output.suffix } }
        : {}),
    })
  }
  return out
}

/** The run rows the console projects onto: the header and one row per step and artifact. */
/**
 * The handoff an import recorded for a run (`runs/<run>/handoff.json`, written by nn-mcp
 * `run-handoff-record.ts`), as `{ handoff }`, or `{}` when there is none or it is not a valid
 * record. Read-only, like the rest of the export.
 */
function handoffOf(path, run) {
  if (!existsSync(path)) return {}
  try {
    const o = JSON.parse(readFileSync(path, 'utf-8'))
    if (
      !o ||
      !['administrator', 'agent'].includes(o.choice) ||
      typeof o.by !== 'string' ||
      typeof o.at !== 'string'
    )
      return {}
    return { handoff: { run, choice: o.choice, by: o.by, at: o.at } }
  } catch {
    return {}
  }
}

function runRowsOf(record) {
  return {
    state: record.state,
    seq: record.seq,
    procedure: record.procedure,
    defRev: record.defRev,
    params: record.params,
    steps: record.steps ?? {},
    artifacts: record.artifacts ?? {},
    inputs: record.inputs ?? {},
  }
}
