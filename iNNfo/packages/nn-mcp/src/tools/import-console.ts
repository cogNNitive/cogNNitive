import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, isAbsolute, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createContext, runInContext } from 'node:vm'
import {
  consoleOutputPath,
  CONSOLE_PROVENANCE_TAMPERED,
  CONSOLE_SECRET_FILE,
  consoleSecretOfMeta,
  isConsoleSecret,
  parseChangeset,
  procedureIdOf,
  resolveConsoleBundlePath,
  resolveConsoleModulePath,
  verifyConsoleChangesetProvenance,
  verifyConsoleSnapshotProvenance,
} from '@cognnitive/nn-core'
import type { StepRequestRow } from '@cognnitive/nn-core'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { applyWithConsole } from '@cognnitive/nn-core/engine/console-regeneration'
import { refreshFailureWarning, requestConsoleRefresh } from './console-refresh.js'
import type { RegenerateOptions } from '@cognnitive/nn-core/engine/console-regeneration'
import { procedurePending } from './procedure-pending.js'
import { procedureRecord, procedureStart } from './procedure-record.js'
import { describeRun, fail, foldStoredRun, readRun, stepFills } from './procedure-state.js'
import type { ToolError } from './procedure-state.js'
import { isHandoffChoice } from './run-handoff.js'
import { checkHandoff, recordHandoff } from './run-handoff-record.js'
import type { HandoffChoice } from './run-handoff.js'

/**
 * `import_console`: the domain owner's agent turns a console HTML the recipient saved
 * ("Save Snapshot") into what the console would have downloaded, then optionally applies it.
 *
 * The saved file carries two slots: `nn-model` (the payload, deflate-raw + base64) and
 * `nn-drafts` (`{ drafts, uiState }`, plain JSON). Nothing here maps a draft to a change: the
 * changeset is composed by the console runtime's own `composeSavedExport`, the function its
 * "Download changes" button runs, loaded from the TRUSTED console bundle (the installed set,
 * `$INNFO_CONSOLE_DIR` or the dev checkout) and never from the file being imported, whose
 * scripts are untrusted input. The payload codec and the domain identity come from the shared
 * `export-console.mjs`, the module that wrote the console in the first place.
 *
 * Drafts of kind `run_start` are not changes: they ask for a new procedure run, which this
 * tool starts through `procedure_start` (only with `apply`).
 *
 * Refusals write nothing: INVALID_ARGUMENT, CONSOLE_NOT_FOUND, NOT_A_CONSOLE,
 * DOMAIN_MISMATCH, REVIEWER_REQUIRED, INVALID_DRAFT, REQUEST_CONFLICT, HANDOFF_CONFLICT, EXPORT_REFUSED, CHANGESET_EXISTS,
 * CONSOLE_ASSETS_NOT_FOUND. APPLY_FAILED reports an apply refusal after the changeset file
 * was written, exactly as apply_change leaves it.
 */

/** A draft asking the owner's agent to start a procedure run (console contract). */
export interface RunStartDraft {
  kind: 'run_start'
  id?: string
  /** Procedure id (e.g. `review`) or domain-relative procedure document path. */
  procedure: string
  /** Slot values, `slot name -> value`. */
  params?: Record<string, unknown>
  /** Optional run id, a lowercase slug. */
  run?: string
  /** Optional scope the procedure id is resolved from (default the domain root). */
  path?: string
  /** Optional `<run-id>@<step-slug>`: the Step Run row of the run that called this one. */
  caller?: string
}

/** A model change of a pasted changeset that import_console did not apply. */
export interface SkippedModelChange {
  id: string
  op: string
  target: string
}

/** A Step Request of a pasted changeset held back until its fields arrive (see `held_requests`). */
export interface HeldStepRequest {
  run: string
  request: string
  /** The step the request completes. */
  step: string
  reason: string
}

export interface ConsumedRequest {
  run: string
  request: string
  /**
   * What happened to the request: done, stale, rejected, or failed (still pending). `duplicate`
   * means the run already held this very request from an earlier import: nothing was written
   * for it, and `row_status` is what became of the row.
   */
  status: 'done' | 'stale' | 'rejected' | 'failed' | 'duplicate'
  /** With `duplicate`: the status of the row the run already holds. */
  row_status?: StepRequestRow['status']
  code?: string
  detail?: string
  /** Notes on a request that went through (DECISION_MISMATCH, CALL_NOT_RUN): said in the notice. */
  warnings?: Array<{ code: string; message: string }>
}

export interface RunStartReport {
  procedure: string
  run?: string
  ok: boolean
  /** The run asked for by this very draft already existed from an earlier import. */
  already_started?: true
  code?: string
  detail?: string
  /** Whose turn it is once the import is done (a run just started and its requests consumed). */
  turn?: 'person' | 'agent'
  /** The step that turn is on, by its title. */
  step?: string
  /** The console link that opens that step. */
  console_url?: string
}

/** A completed run's final handoff, as a saved console asks for it. */
export interface HandoffReport {
  run: string
  choice: HandoffChoice
  /**
   * recorded: this import wrote the choice. duplicate: the run already holds it. ready: it
   * would be recorded by an import with apply. refused: it cannot be recorded (see code).
   */
  status: 'recorded' | 'duplicate' | 'ready' | 'refused'
  code?: string
  detail?: string
}

export interface ImportConsoleResult {
  ok: true
  /** The saved console that was read. */
  source: string
  domain_id: string
  author: string
  /** How many drafts the file carried (changes plus run requests). */
  drafts: number
  /** How many Step Requests the runs already held from an earlier import (not written again). */
  duplicates: number
  /** Domain-relative changeset path, or null when no draft is a model change. */
  changeset: string | null
  /** Console provenance status of the imported snapshot (`verified` or `unverified`). */
  provenance: 'verified' | 'unverified'
  applied: boolean
  apply_status?: string
  applied_count?: number
  /** Step Requests consumed (apply + consume only). */
  requests: ConsumedRequest[]
  /**
   * Model changes a pasted changeset carried that were not applied (only with `changeset`):
   * attach the saved console file or use apply_change. Absent when the paste held none.
   */
  skipped_model_changes?: SkippedModelChange[]
  /**
   * Step Requests of a pasted changeset that were left out because the model changes the paste
   * skipped would have filled the fields their step completes. They are not written, consumed or
   * rejected: the saved console file imported afterwards applies them with those fields.
   */
  held_requests?: HeldStepRequest[]
  /** Runs the file asks for; started only with apply. */
  would_start: Array<Pick<RunStartDraft, 'procedure' | 'params' | 'run' | 'path' | 'caller'>>
  runs_started: RunStartReport[]
  /** The person's final choice per completed run; recorded only with apply. */
  handoffs: HandoffReport[]
  /**
   * Runs the consumed requests brought to their end (`canComplete`): closing a run is never a
   * request, so the agent records `finish`, and only then can the person choose the handoff.
   */
  ready_to_finish: string[]
  console?: unknown
  manifest?: unknown
  next_steps: {
    notice: string
    console_path?: string
    approve?: { reply: 'OK'; tool: 'import_console'; args: Record<string, unknown> }
  }
}

export interface ImportConsoleOptions {
  /** Console asset resolution and regeneration (tests). */
  env?: NodeJS.ProcessEnv
  home?: string
  devRoot?: string | null
  regenerate?: RegenerateOptions
}

const DRAFTS_SLOT = /<script type="application\/json" id="nn-drafts">([\s\S]*?)<\/script>/
const RUN_SLUG = /^[a-z0-9][a-z0-9-]*$/
/** `<run-id>@<step-slug>`: the address of the Step Run row that called a run. */
const CALLER_ADDRESS = /^[a-z0-9][a-z0-9-]*@[a-z0-9][a-z0-9-]*$/
/** The console `writeConsole` puts at the domain root; the default import source. */
const DEFAULT_CONSOLE_FILE = 'domaiNN_console.html'
/** The console's placeholder reviewer: the export treats it as "no identifier". */
const DEFAULT_REVIEWER = 'reviewer'

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined

interface ExportConsoleModule {
  readConsoleModel: (html: string) => { meta?: Json; elements?: unknown } | null
  domainIdSourcePath: (root: string) => string
}

interface SavedExport {
  ok: boolean
  changesetText?: string
  changesetFilename?: string
  errors?: string[]
}

/**
 * The domaiNN's console secret (`CONSOLE_SECRET_FILE`, minted by the first console export),
 * or '' when the domaiNN has none. Nothing is created here: an import never introduces the
 * trust anchor it verifies against.
 */
function readDomainConsoleSecret(root: string): string {
  try {
    const secret = readFileSync(join(root, CONSOLE_SECRET_FILE), 'utf-8').trim().toLowerCase()
    return isConsoleSecret(secret) ? secret : ''
  } catch {
    return ''
  }
}

async function loadExportModule(opts: ImportConsoleOptions): Promise<ExportConsoleModule | null> {
  const modulePath = resolveConsoleModulePath(opts)
  if (!modulePath) return null
  const mod = (await import(pathToFileURL(modulePath).href)) as Partial<ExportConsoleModule>
  if (typeof mod.readConsoleModel !== 'function' || typeof mod.domainIdSourcePath !== 'function')
    return null
  return mod as ExportConsoleModule
}

/**
 * Runs the console's own `composeSavedExport` from the trusted bundle in a fresh context.
 * Values cross the context boundary as JSON, so the runtime sees plain objects of its realm.
 */
async function composeWithConsole(
  bundlePath: string,
  input: {
    meta: Json
    drafts: unknown[]
    reviewer: string
    exportedAt?: string
    elements?: unknown[]
  },
): Promise<SavedExport> {
  const source = await readFile(bundlePath, 'utf-8')
  const quiet = { log() {}, info() {}, warn() {}, error() {}, debug() {} }
  const sandbox: Json = { console: quiet, __input: JSON.stringify(input) }
  sandbox['self'] = sandbox
  createContext(sandbox)
  runInContext(source, sandbox, { filename: bundlePath })
  const out = runInContext(
    'JSON.stringify(nnConsole.composeSavedExport(JSON.parse(__input)))',
    sandbox,
  ) as string
  return JSON.parse(out) as SavedExport
}

/**
 * The draft-store key the console was exported under (`meta.domainId`), without the scope
 * suffix a scoped console appends. `writeConsole` derives it as
 * `<folder name>-<first 8 hex of sha256(domainIdSourcePath(root))>`; the path half comes
 * from the shared module, so a moved checkout of the same project keeps its identity.
 */
function domainIdOf(root: string, mod: ExportConsoleModule): string {
  const hash = createHash('sha256').update(mod.domainIdSourcePath(root), 'utf8').digest('hex')
  return `${basename(resolve(root))}-${hash.slice(0, 8)}`
}

const FRONTMATTER_BLOCK = /^---\r?\n([\s\S]*?)\r?\n---/
const INACTIVE_CHANGESET_STATUS = /^status:\s*['"]?(?:withdrawn|superseded|rejected)['"]?\s*$/m

/**
 * The run requests filed in the domaiNN changes folder by a direct save, oldest first.
 * Withdrawn, superseded, rejected, malformed or unreadable files are skipped: the console
 * slot stays authoritative and a broken changeset must never fail an import that would
 * otherwise work.
 */
async function runRequestsFromChanges(root: string): Promise<Json[]> {
  const dir = join(root, 'changes')
  if (!existsSync(dir)) return []
  let names: string[]
  try {
    names = (await readdir(dir)).filter((n) => n.endsWith('_changes_NN.md')).sort()
  } catch {
    return []
  }
  const out: Json[] = []
  for (const name of names) {
    try {
      const markdown = await readFile(join(dir, name), 'utf-8')
      const fm = FRONTMATTER_BLOCK.exec(markdown.trimStart())?.[1]
      if (fm && INACTIVE_CHANGESET_STATUS.test(fm)) continue
      out.push(...runRequestsOfChangeset(markdown))
    } catch {
      // Unreadable: skip it rather than fail the whole import.
    }
  }
  return out
}

/**
 * The run requests a changeset carries in its NN Run Request blocks, in file order.
 * A direct save files them there so a procedure can be advanced with no agent present;
 * the console writes one block per request, with kind::, procedure::, params::,
 * run::, path::, created_at:: (a start) or run::, choice:: (a handoff).
 */
export function runRequestsOfChangeset(markdown: string): Json[] {
  const out: Json[] = []
  const blocks = markdown.split(/^## NN Run Request: /m).slice(1)
  for (const raw of blocks) {
    const body = raw.split(/^## /m)[0] ?? raw
    const lines = body.split(/\r?\n/)
    const id = (lines[0] ?? '').trim()
    const fields: Record<string, string> = {}
    for (const line of lines.slice(1)) {
      const m = /^([a-z_]+):: (.*)$/.exec(line.trim())
      if (m) fields[m[1]!] = m[2]!
    }
    const kind = fields['kind']
    if (kind !== 'run_start' && kind !== 'run_handoff') continue
    if (kind === 'run_handoff') {
      out.push({
        ...(id ? { id } : {}),
        kind,
        run: fields['run'] ?? '',
        choice: fields['choice'] ?? '',
      })
      continue
    }
    const request: Json = { ...(id ? { id } : {}), kind, procedure: fields['procedure'] ?? '' }
    const rawParams = fields['params']
    if (rawParams) {
      try {
        const parsed: unknown = JSON.parse(rawParams)
        if (isObject(parsed)) request['params'] = parsed
      } catch {
        // A malformed params line is left out: validateRunStart reports the missing shape.
      }
    }
    if (fields['run']) request['run'] = fields['run']
    if (fields['path']) request['path'] = fields['path']
    if (fields['caller']) request['caller'] = fields['caller']
    if (fields['created_at']) request['created_at'] = fields['created_at']
    out.push(request)
  }
  return out
}

function validateRunStart(d: Json): string | null {
  if (!text(d['procedure'])) return 'a run_start draft names its procedure'
  if (d['params'] !== undefined && d['params'] !== null && !isObject(d['params']))
    return 'run_start params must be an object of slot values'
  if (d['run'] !== undefined && d['run'] !== null && d['run'] !== '') {
    if (typeof d['run'] !== 'string' || !RUN_SLUG.test(d['run']))
      return 'run_start run must be a lowercase slug'
  }
  if (d['path'] !== undefined && d['path'] !== null && typeof d['path'] !== 'string')
    return 'run_start path must be a string'
  if (
    d['caller'] !== undefined &&
    d['caller'] !== null &&
    d['caller'] !== '' &&
    (typeof d['caller'] !== 'string' || !CALLER_ADDRESS.test(d['caller']))
  )
    return 'run_start caller must be a <run-id>@<step-slug> address'
  return null
}

const isStepRequest = (d: Json): boolean =>
  d['kind'] === 'new' && d['concept'] === 'Step Request' && !!text(d['knowledge_id'])

/**
 * The drafts a pasted `_changes_NN.md` stands for, the shapes the console slot holds: its NN Run
 * Request blocks, and its Step Request additions. Anything else is a model change: it is listed
 * in `skipped` and goes through apply_change or the saved console file.
 */
function draftsOfPastedChangeset(
  markdown: string,
): { drafts: Json[]; skipped: SkippedModelChange[]; author?: string } | ToolError {
  let doc: ReturnType<typeof parseChangeset>
  try {
    doc = parseChangeset(markdown)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (msg.startsWith('Invalid changeset op'))
      return fail(
        'INVALID_DRAFT',
        `${msg}: only run requests and Step Requests can be imported from a pasted changeset; model changes go through apply_change or the saved console file. Nothing was imported.`,
      )
    return fail(
      'INVALID_ARGUMENT',
      `changeset is not a readable changeset document: ${e instanceof Error ? e.message : String(e)}`,
    )
  }
  const drafts: Json[] = [...runRequestsOfChangeset(markdown)]
  const skipped: SkippedModelChange[] = []
  for (const c of doc.changes) {
    const run = c.target.split('@')[0]?.trim() ?? ''
    // A model change (a `fills::` update_field, an edited field) is not the procedure-run part
    // of the paste: it is reported back, never applied from pasted text and never a reason to
    // drop the Step Requests and run requests that travel with it.
    if (c.op !== 'add_element' || c.concept !== 'Step Request') {
      skipped.push({ id: c.id, op: c.op, target: c.target })
      continue
    }
    if (!run || !text(c.name) || !text(c.to))
      return fail(
        'INVALID_DRAFT',
        `Change "${c.id}": a Step Request names its run (target), its name and its content (to).`,
        { draft: c.id },
      )
    drafts.push({
      id: c.id,
      kind: 'new',
      concept: 'Step Request',
      element: c.name,
      element_slug: c.name,
      knowledge_id: run,
      proposed: c.to,
    })
  }
  const fmAuthor = (doc.frontmatter as unknown as Json)['author']
  return { drafts, skipped, ...(typeof fmAuthor === 'string' ? { author: fmAuthor } : {}) }
}

export async function importConsole(
  root: string,
  args: Record<string, unknown>,
  opts: ImportConsoleOptions = {},
): Promise<ImportConsoleResult | ToolError> {
  const given = text(args['path'])
  const pastedText = text(args['changeset'])
  if (given && pastedText)
    return fail(
      'INVALID_ARGUMENT',
      'Pass path (a saved console) or changeset (pasted text), not both.',
    )
  let pasted: { drafts: Json[]; skipped: SkippedModelChange[]; author?: string } | undefined
  if (pastedText) {
    const parsed = draftsOfPastedChangeset(pastedText)
    if ('ok' in parsed) return parsed
    pasted = parsed
  }
  // Without a path the domaiNN's own console is the source: a console saved in place keeps
  // the path it was opened from, so "the document is updated, import the changes" needs no
  // argument. A console saved anywhere else still passes its path.
  const file = given
    ? isAbsolute(given)
      ? given
      : resolve(root, given)
    : join(root, DEFAULT_CONSOLE_FILE)
  if (!existsSync(file))
    return fail(
      'CONSOLE_NOT_FOUND',
      given
        ? `No file at ${file}.`
        : pasted
          ? `No console at ${file}; regenerate it with regenerate_console, then import the changeset again.`
          : `No saved console at ${file}; pass path to the file the person saved.`,
    )
  const html = await readFile(file, 'utf-8')

  const apply = args['apply'] === true
  const consume = args['consume'] === true
  if (consume && !apply)
    return fail(
      'INVALID_ARGUMENT',
      'consume needs apply: a request is consumed after its row exists.',
    )

  const mod = await loadExportModule(opts)
  const bundlePath = resolveConsoleBundlePath(opts)
  if (!mod || !bundlePath)
    return fail(
      'CONSOLE_ASSETS_NOT_FOUND',
      'Console assets not found (export-console.mjs and nn-console.bundle.js in INNFO_CONSOLE_DIR, ~/.agents/console or the cogNNitive dev checkout).',
    )

  // 1. The file is a console of THIS domaiNN.
  const model = mod.readConsoleModel(html)
  const meta = model && isObject(model.meta) ? model.meta : null
  if (!meta) return fail('NOT_A_CONSOLE', `${file} has no readable nn-model slot.`)
  let slot: Json = pasted ? { drafts: pasted.drafts } : {}
  const rawSlot = pasted ? undefined : DRAFTS_SLOT.exec(html)?.[1]?.trim()
  if (rawSlot) {
    try {
      const parsed: unknown = JSON.parse(rawSlot)
      if (!isObject(parsed)) throw new Error('not an object')
      slot = parsed
    } catch {
      return fail('NOT_A_CONSOLE', `${file} holds a corrupt nn-drafts slot.`)
    }
  }
  const consoleDomain = String(meta['domainId'] ?? '').split('::')[0]!
  const domainId = domainIdOf(root, mod)
  if (!consoleDomain || consoleDomain.toLowerCase() !== domainId.toLowerCase())
    return fail(
      'DOMAIN_MISMATCH',
      consoleDomain
        ? `The console belongs to domaiNN "${consoleDomain}", not to "${domainId}".`
        : 'The console carries no domaiNN identity (meta.domainId).',
      { console_domain: consoleDomain || null, domain_id: domainId },
    )

  // 2. Who signs it, and what it carries.
  const uiState = isObject(slot['uiState']) ? slot['uiState'] : {}
  const author = text(args['author']) ?? text(pasted ? pasted.author : uiState['reviewer'])
  if (!author || author === DEFAULT_REVIEWER)
    return fail(
      'REVIEWER_REQUIRED',
      'The saved console names no reviewer; pass author with the name of the person who sent it.',
    )
  const drafts = (Array.isArray(slot['drafts']) ? slot['drafts'] : []).filter(isObject)
  // The trust anchor is the domaiNN's own secret, never the one the imported file carries:
  // a console sealed with another secret is a decision no engine can vouch for (unverified).
  const domainSecret = readDomainConsoleSecret(root)
  // A pasted changeset carries no console seal: nothing to verify, nothing to vouch for it.
  const snapshotProvenance = pasted
    ? { status: 'unverified' as const }
    : verifyConsoleSnapshotProvenance({
        meta,
        uiState,
        drafts,
        ...(domainSecret ? { secret: domainSecret } : {}),
      })
  if (snapshotProvenance.status === 'invalid')
    return fail(snapshotProvenance.code, snapshotProvenance.message)
  const runStarts: RunStartDraft[] = []
  const derivedRuns = new Set<string>()
  const changesetRuns = new Set<string>()
  const handoffAsks: Array<{ run: string; choice: HandoffChoice }> = []
  const changeDrafts: Json[] = []
  // A direct save writes its run requests into changesets (changes/<file>_changes_NN.md)
  // rather than into this console slot, so the person can advance a procedure with no agent
  // present. They join the slot's requests here, in file order, and the loop below treats
  // both exactly alike. A run already asked for by the slot is de-duplicated below.
  const fromChangesets = await runRequestsFromChanges(root)
  const changesetDrafts = new Set<Json>(fromChangesets)
  for (const d of [...drafts, ...fromChangesets]) {
    if (d['kind'] === 'run_handoff') {
      const run = text(d['run'])
      if (!run || !RUN_SLUG.test(run) || !isHandoffChoice(d['choice']))
        return fail(
          'INVALID_DRAFT',
          `Draft "${String(d['id'] ?? '?')}": a run_handoff draft names its run and a choice of administrator or agent.`,
          { draft: d['id'] ?? null },
        )
      // The same run asked twice in one file keeps the last choice, as the console does.
      const at = handoffAsks.findIndex((h) => h.run === run)
      if (at >= 0) handoffAsks.splice(at, 1)
      handoffAsks.push({ run, choice: d['choice'] })
      continue
    }
    if (d['kind'] !== 'run_start') {
      changeDrafts.push(d)
      continue
    }
    const problem = validateRunStart(d)
    if (problem)
      return fail('INVALID_DRAFT', `Draft "${String(d['id'] ?? '?')}": ${problem}.`, {
        draft: d['id'] ?? null,
      })
    const procedure = text(d['procedure'])!
    runStarts.push({
      kind: 'run_start',
      procedure,
      ...(isObject(d['params']) ? { params: d['params'] } : {}),
      ...(text(d['run']) ? { run: text(d['run'])! } : {}),
      ...(text(d['path']) ? { path: text(d['path'])! } : {}),
      ...(text(d['caller']) ? { caller: text(d['caller'])! } : {}),
    })
    // A request that names no run gets one derived from the draft itself, so importing the
    // same saved file again finds the run it already started instead of starting another.
    const last = runStarts[runStarts.length - 1]!
    if (!last.run) derivedRuns.add((last.run = derivedRunId(procedure, d)))
    if (changesetDrafts.has(d) && last.run) changesetRuns.add(last.run)
  }
  // The console slot and a changeset can name the same request: a direct save and a Send
  // both covering one run start. The first starts the run; each repeat is kept aside so
  // apply reports it as already_started instead of starting a second run.
  const seenRuns = new Set<string>()
  const uniqueStarts: RunStartDraft[] = []
  const duplicateStarts: RunStartDraft[] = []
  for (const r of runStarts) {
    const id = r.run ?? ''
    if (!id || !seenRuns.has(id)) {
      if (id) seenRuns.add(id)
      uniqueStarts.push(r)
    } else {
      duplicateStarts.push(r)
    }
  }
  runStarts.length = 0
  runStarts.push(...uniqueStarts)
  // A paste that skipped model changes cannot complete a step whose `fills::` those changes
  // would have filled: such a request is held back, neither written nor consumed, so the saved
  // console file imported next applies the fields and the completion together.
  const heldRequests: HeldStepRequest[] = []
  if (pasted && pasted.skipped.length > 0) {
    const held = await holdFillRequests(root, changeDrafts)
    heldRequests.push(...held.held)
    changeDrafts.splice(0, changeDrafts.length, ...held.kept)
  }
  const provisionalRuns = new Set(
    changeDrafts
      .filter(isStepRequest)
      .map((d) => text(d['knowledge_id']))
      .filter((id): id is string => !!id),
  )
  const wouldStart = runStarts.map(({ procedure, params, run, path, caller }) => ({
    procedure,
    ...(params ? { params } : {}),
    ...(run ? { run } : {}),
    ...(path ? { path } : {}),
    ...(caller ? { caller } : {}),
  }))

  // 2b. Reconcile with what the runs already hold: a saved console keeps its drafts after they
  // were imported (the recipient's browser profile never forgets one), so the same request
  // comes back in every later save. Those are skipped; a name taken by a different request
  // refuses the whole import before anything is written.
  const reconciled = await reconcileRequests(root, changeDrafts)
  if (reconciled.conflicts.length > 0)
    return fail(
      'REQUEST_CONFLICT',
      `A Step Request of that name already exists with other content: ${reconciled.conflicts
        .map((c) => `${c.request} of ${c.run}`)
        .join(', ')}. Nothing was imported.`,
      { conflicts: reconciled.conflicts },
    )

  // 2c. The final handoff of a completed run: a run that was already handed off another way
  // refuses the whole import; one that is not completed (or not there) is refused alone.
  const handoffs: HandoffReport[] = []
  for (const h of handoffAsks) {
    const checked = await checkHandoff(root, h.run, h.choice)
    if (checked.ok) handoffs.push({ ...h, status: checked.recorded ? 'duplicate' : 'ready' })
    else if (checked.code === 'HANDOFF_CONFLICT')
      return fail('HANDOFF_CONFLICT', `${checked.detail} Nothing was imported.`, {
        run: h.run,
        recorded: checked['recorded'],
      })
    else handoffs.push({ ...h, status: 'refused', code: checked.code, detail: checked.detail })
  }
  const seen = new Set(reconciled.duplicates.map((d) => d.draft))
  // Only model changes belong in the composed changeset: run_start and run_handoff are
  // actions executed below, never model mutations, so re-importing the same HTML stays
  // byte-compatible and idempotent.
  const freshDrafts = changeDrafts.filter((d) => !seen.has(d))

  // 3. The changeset the console's "Download changes" composes from the same slots.
  let changeset: string | null = null
  let changesetText: string | null = null
  if (freshDrafts.length > 0) {
    const savedAt = text(uiState['savedAt'])
    const composed = await composeWithConsole(bundlePath, {
      meta,
      drafts: freshDrafts,
      reviewer: author,
      // The saved console's own elements: element-scoped drafts resolve their targets against
      // them exactly as in the live page, and are refused when none is passed.
      ...(Array.isArray(model?.elements) ? { elements: model.elements } : {}),
      ...(savedAt ? { exportedAt: savedAt } : {}),
    })
    if (!composed.ok || !composed.changesetText || !composed.changesetFilename)
      return fail('EXPORT_REFUSED', 'The console refused to export these drafts.', {
        errors: composed.errors ?? [],
      })
    const name = composed.changesetFilename
    if (basename(name) !== name || !name.endsWith('_changes_NN.md'))
      return fail('EXPORT_REFUSED', `The console named an unexpected changeset file "${name}".`)
    changeset = `changes/${name}`
    changesetText = composed.changesetText
    const target = join(root, 'changes', name)
    // The same saved file composes the same bytes: a second import reuses the proposal. A
    // file that differs (it was applied, or someone edited it) is never overwritten.
    if (existsSync(target) && (await readFile(target, 'utf-8')) !== changesetText)
      return fail('CHANGESET_EXISTS', `${changeset} already exists with other content.`, {
        changeset,
      })
  }

  let provenance: 'verified' | 'unverified' =
    snapshotProvenance.status === 'verified' ? 'verified' : 'unverified'
  if (changeset && changesetText) {
    // The changeset's own seal is the verdict that matters (it carries the human decision).
    // The engine composed it here under the console's secret, so it is checked only when that
    // secret is this domaiNN's: another secret is a decision no one vouches for, not tampering.
    const consoleSecret = consoleSecretOfMeta(meta)
    if (!pasted && domainSecret && consoleSecret === domainSecret) {
      const sealed = verifyConsoleChangesetProvenance(parseChangeset(changesetText), changeset, {
        secret: domainSecret,
      })
      if (sealed.status === 'invalid')
        return fail(CONSOLE_PROVENANCE_TAMPERED, sealed.message, { changeset })
      provenance = sealed.status === 'verified' ? 'verified' : 'unverified'
    } else {
      provenance = 'unverified'
    }
    await mkdir(join(root, 'changes'), { recursive: true })
    const target = join(root, changeset)
    if (!existsSync(target)) await writeFile(target, changesetText, 'utf-8')
  }

  const base = {
    ok: true as const,
    source: pasted ? 'pasted changeset' : file,
    domain_id: domainId,
    author,
    drafts: drafts.length,
    duplicates: reconciled.duplicates.length,
    changeset,
    provenance,
    would_start: wouldStart,
    ...(pasted && pasted.skipped.length > 0 ? { skipped_model_changes: pasted.skipped } : {}),
    ...(heldRequests.length > 0 ? { held_requests: heldRequests } : {}),
  }
  const handoffNotes = (list: HandoffReport[]): string[] =>
    list.map((h) =>
      h.status === 'refused'
        ? `Run ${h.run} was not handed off: ${h.code}.`
        : h.status === 'duplicate'
          ? `Run ${h.run} was already handed off as "${h.choice}".`
          : h.status === 'ready'
            ? `It chooses to hand run ${h.run} off as "${h.choice}".`
            : `Run ${h.run} was handed off as "${h.choice}" (recorded with the run; nothing was added to the models).`,
    )
  const skipped = [
    ...(reconciled.duplicates.length > 0
      ? [
          `${reconciled.duplicates.length} Step Request(s) were already imported from an earlier save and are not written again.`,
        ]
      : []),
    ...(pasted && pasted.skipped.length > 0
      ? [
          `${pasted.skipped.length} model change(s) in the pasted changeset were not applied (${pasted.skipped.map((c) => c.id).join(', ')}): a pasted changeset imports only run requests and Step Requests. Attach the saved console file (import_console with path) or use apply_change to apply them.`,
        ]
      : []),
    ...heldRequests.map(
      (h) =>
        `Step request ${h.request} of ${h.run} was held, not applied and not rejected: ${h.reason} Import the saved console file (import_console with path) to apply the fields and complete the step together.`,
    ),
  ]

  if (!apply) {
    const lines = [
      changeset
        ? `The console changes were written to ${changeset} (not applied).`
        : 'The console carries no new model change.',
      ...skipped,
      ...wouldStart.map(
        (r) => `It asks to start a run of "${r.procedure}"${r.run ? ` as ${r.run}` : ''}.`,
      ),
      ...handoffNotes(handoffs),
      'Reply OK to apply it, consume its step requests and start its runs.',
    ]
    return {
      ...base,
      applied: false,
      requests: [],
      runs_started: [],
      handoffs,
      ready_to_finish: [],
      next_steps: {
        notice: lines.map((l, i) => `${i + 1}. ${l}`).join('\n'),
        approve: {
          reply: 'OK',
          tool: 'import_console',
          args: pasted
            ? { changeset: pastedText, apply: true, consume: true }
            : { path: file, apply: true, consume: true },
        },
      },
    }
  }

  // 4. Create runs needed by their draft requests, apply and consume, then start other runs.
  let applyStatus: string | undefined
  let appliedCount: number | undefined
  let applyFailure: ToolError | undefined
  const requests: ConsumedRequest[] = []
  const started: RunStartReport[] = []
  const handed: HandoffReport[] = []
  const readyToFinish: string[] = []
  const openAfterFields: string[] = []
  const outcome = await applyWithConsole(
    root,
    async () => {
      const createdModels: string[] = []
      const startRequestedRun = async (r: RunStartDraft): Promise<void> => {
        const res = await procedureStart(root, {
          procedure: r.procedure,
          params: r.params ?? {},
          ...(r.run ? { run: r.run } : {}),
          ...(r.path ? { path: r.path } : {}),
          ...(r.caller ? { caller: r.caller } : {}),
          actor: author,
        })
        if (
          !res.ok &&
          res.code === 'RUN_EXISTS' &&
          r.run &&
          (derivedRuns.has(r.run) || changesetRuns.has(r.run) || provisionalRuns.has(r.run))
        ) {
          // The run id was derived from this very draft or came from a persistent direct-save
          // changeset in changes/: if that run exists for the same procedure, treat replay as
          // already_started rather than failing every later import.
          const existing = await readRun(root, r.run)
          if (
            existing.ok &&
            (derivedRuns.has(r.run) ||
              (procedureIdOf(existing.run.procedure) === procedureIdOf(r.procedure) &&
                Object.entries(r.params ?? {}).every(
                  ([key, value]) =>
                    JSON.stringify(existing.run.params[key]) === JSON.stringify(value),
                )))
          ) {
            started.push({ procedure: r.procedure, run: r.run, ok: true, already_started: true })
            return
          }
        }
        if (res.ok) {
          started.push({ procedure: r.procedure, run: res.run, ok: true })
          createdModels.push(res.run)
        } else
          started.push({
            procedure: r.procedure,
            ...(r.run ? { run: r.run } : {}),
            ok: false,
            code: res.code,
            detail: res.detail,
          })
      }
      for (const r of runStarts.filter((item) => item.run && provisionalRuns.has(item.run)))
        await startRequestedRun(r)
      const failedProvisional = started.find(
        (item) => item.run && provisionalRuns.has(item.run) && !item.ok,
      )
      if (failedProvisional) {
        applyFailure = fail(
          'APPLY_FAILED',
          `The requested run ${failedProvisional.run} could not be started; its answers were not applied.`,
          { run: failedProvisional.run, reason: failedProvisional.code },
        )
        return { success: false }
      }
      if (changeset) {
        const applied = await applyChange(root, changeset)
        applyStatus = applied.status
        appliedCount = applied.appliedCount
        if (
          !applied.success ||
          (applied.status !== 'applied' && applied.status !== 'partially_applied')
        ) {
          applyFailure = fail('APPLY_FAILED', `${changeset} was not applied.`, {
            changeset,
            status: applied.status,
            errors: applied.errors ?? [],
          })
          return { success: false }
        }
        createdModels.push(...(applied.createdModels ?? []))
      }
      if (consume) {
        const held = new Map(reconciled.duplicates.map((d) => [d.draft, d]))
        for (const d of changeDrafts.filter(isStepRequest)) {
          const run = text(d['knowledge_id'])!
          const request = text(d['element_slug']) ?? text(d['element']) ?? ''
          const dup = held.get(d)
          // A request the run holds and nobody consumed yet (an earlier import skipped consume)
          // is consumed now; one that was already resolved stays as it is.
          if (dup && dup.rowStatus !== 'pending')
            requests.push({ run, request, status: 'duplicate', row_status: dup.rowStatus })
          else requests.push(await consumeRequest(root, run, request, author))
        }
        readyToFinish.push(...(await runsReadyToFinish(root, requests)))
      }
      openAfterFields.push(...(await stepsLeftOpenAfterFields(root, changeDrafts, requests)))
      for (const r of runStarts.filter((item) => !item.run || !provisionalRuns.has(item.run)))
        await startRequestedRun(r)
      for (const dup of duplicateStarts) {
        if (dup.run && started.some((s) => s.ok && s.run === dup.run)) {
          started.push({ procedure: dup.procedure, run: dup.run, ok: true, already_started: true })
        }
      }
      // The final choices come last: they record a decision about a run that is already complete.
      for (const h of handoffs) {
        if (h.status === 'refused') {
          handed.push(h)
          continue
        }
        const rec = await recordHandoff(root, h.run, h.choice, author)
        handed.push(
          rec.ok
            ? { run: h.run, choice: h.choice, status: rec.written ? 'recorded' : 'duplicate' }
            : { ...h, status: 'refused', code: rec.code, detail: rec.detail },
        )
      }
      return { success: true, status: 'applied', createdModels }
    },
    {
      requestRefresh: (dir) => requestConsoleRefresh(dir, undefined, opts.regenerate ?? {}),
      ...opts.regenerate,
    },
  )
  if (applyFailure) return applyFailure

  const scheduleWarning = outcome['console_warning'] as string | undefined
  // A failure the background worker recorded earlier still describes the console on disk.
  const earlierFailure = refreshFailureWarning(root)
  const consoleWarning = scheduleWarning ?? earlierFailure
  const consolePath = join(root, consoleOutputPath('domain'))
  await sayWhoseTurn(root, started)
  const lines = [
    changeset
      ? `The console changes were applied: ${changeset}.`
      : 'The console carried no new model change.',
    ...skipped,
    ...requests.map(requestNotice),
    ...started.map((s) =>
      s.ok
        ? s.already_started
          ? `Run ${s.run} of "${s.procedure}" was already started by an earlier import.`
          : `Run ${s.run} of "${s.procedure}" started.${turnSentence(s)}`
        : `Run of "${s.procedure}" not started: ${s.code}.`,
    ),
    ...openAfterFields,
    ...readyToFinish.map(
      (r) =>
        `Run ${r} reached its end: record procedure_record action=finish outcome=completed, then its person can choose the handoff in the regenerated console.`,
    ),
    ...handoffNotes(handed),
    ...(outcome['console_regenerating']
      ? [
          `The domain console is being regenerated in the background; open ${consolePath} once it has finished.`,
          ...(earlierFailure ? [earlierFailure] : []),
        ]
      : consoleWarning
        ? [consoleWarning]
        : []),
  ]
  return {
    ...base,
    applied: true,
    ...(applyStatus ? { apply_status: applyStatus } : {}),
    ...(appliedCount !== undefined ? { applied_count: appliedCount } : {}),
    requests,
    runs_started: started,
    handoffs: handed,
    ready_to_finish: readyToFinish,
    ...(outcome['console_regenerating'] ? { console_regenerating: true } : {}),
    ...(consoleWarning ? { console_warning: consoleWarning } : {}),
    ...(outcome['manifest'] ? { manifest: outcome['manifest'] } : {}),
    next_steps: {
      notice: lines.map((l, i) => `${i + 1}. ${l}`).join('\n'),
      ...(outcome['console_regenerating'] ? { console_path: consolePath } : {}),
    },
  }
}

/**
 * One import-notice line for a consumed request. A request that did not go through says why in
 * the runner's own words (`detail`), so the notice is enough to act on without reading
 * `requests[]`.
 */
function requestNotice(r: ConsumedRequest): string {
  const base = `Step request ${r.request} of ${r.run}: ${r.status}`
  const warned = (r.warnings ?? []).map((w) => ` ${w.message}`).join('')
  return r.detail && r.status !== 'done' && r.status !== 'duplicate'
    ? `${base}. ${r.detail}`
    : `${base}.${warned}`
}

/**
 * The run id a `run_start` draft without one gets: the procedure's own id plus a short hash of
 * the draft (its store id and creation time, which the browser profile never repeats, with the
 * request itself). The same draft always names the same run.
 */
function derivedRunId(procedure: string, d: Json): string {
  const identity = JSON.stringify([
    d['id'] ?? null,
    d['created_at'] ?? null,
    procedure,
    d['params'] ?? null,
    d['path'] ?? null,
  ])
  const hash = createHash('sha256').update(identity, 'utf8').digest('hex').slice(0, 8)
  return `${procedureIdOf(procedure)}-${hash}`
}

interface HeldRequest {
  draft: Json
  rowStatus: StepRequestRow['status']
}

/**
 * Compares the Step Request drafts of a save with the rows their runs already hold. A draft
 * whose name exists with the same action, step, outcome, note and base_seq is the same
 * request imported before (`duplicates`); a name that exists with anything else is a
 * `conflict`. A run that does not exist is left to the ordinary import to report.
 */
async function reconcileRequests(
  root: string,
  drafts: Json[],
): Promise<{ duplicates: HeldRequest[]; conflicts: Array<{ run: string; request: string }> }> {
  const duplicates: HeldRequest[] = []
  const conflicts: Array<{ run: string; request: string }> = []
  const runs = new Map<string, Record<string, StepRequestRow> | null>()
  for (const d of drafts.filter(isStepRequest)) {
    const run = text(d['knowledge_id'])!
    const request = text(d['element_slug']) ?? text(d['element']) ?? ''
    if (!runs.has(run)) {
      const read = await readRun(root, run)
      runs.set(run, read.ok ? read.run.requests : null)
    }
    const row = runs.get(run)?.[request]
    if (!row) continue
    if (sameRequest(d, row)) duplicates.push({ draft: d, rowStatus: row.status })
    else conflicts.push({ run, request })
  }
  return { duplicates, conflicts }
}

/**
 * Splits the Step Request drafts of a paste whose model changes were skipped: a `complete`
 * request whose step `fills::` fields still hold no value would be rejected FILLS_INCOMPLETE
 * (the fields travel in the changes the paste did not apply), so it is held. Every later
 * request of the same run is held with it, because the requests of a run apply in order. A
 * request of a run or step that cannot be read stays with the rest and gets its ordinary verdict.
 */
async function holdFillRequests(
  root: string,
  drafts: Json[],
): Promise<{ kept: Json[]; held: HeldStepRequest[] }> {
  const kept: Json[] = []
  const held: HeldStepRequest[] = []
  const blocked = new Set<string>()
  for (const d of drafts) {
    if (!isStepRequest(d)) {
      kept.push(d)
      continue
    }
    const run = text(d['knowledge_id'])!
    const request = text(d['element_slug']) ?? text(d['element']) ?? ''
    if (blocked.has(run)) {
      held.push({
        run,
        request,
        step: stepOfRequest(d) ?? '',
        reason: `it follows a request of ${run} that waits for its fields.`,
      })
      continue
    }
    const empty = await emptyFillsOf(root, run, d)
    if (!empty) {
      kept.push(d)
      continue
    }
    blocked.add(run)
    held.push({
      run,
      request,
      step: empty.step,
      reason: `step "${empty.step}" fills ${empty.fields.join(', ')}, which hold no value yet and whose values are in the changes this pasted changeset does not apply.`,
    })
  }
  return { kept, held }
}

const stepOfRequest = (draft: Json): string | undefined => {
  try {
    const parsed: unknown =
      typeof draft['proposed'] === 'string' ? JSON.parse(draft['proposed']) : draft['proposed']
    return isObject(parsed) ? text(parsed['step']) : undefined
  } catch {
    return undefined
  }
}

/** The empty `fills::` fields of the step a `complete` request names; undefined when there are none. */
async function emptyFillsOf(
  root: string,
  run: string,
  draft: Json,
): Promise<{ step: string; fields: string[] } | undefined> {
  let fields: Json
  try {
    const parsed: unknown =
      typeof draft['proposed'] === 'string' ? JSON.parse(draft['proposed']) : draft['proposed']
    if (!isObject(parsed)) return undefined
    fields = parsed
  } catch {
    return undefined
  }
  if (text(fields['action']) !== 'complete') return undefined
  const read = await readRun(root, run)
  if (!read.ok || read.run.closed) return undefined
  const folded = await foldStoredRun(root, read.run)
  if (!folded.ok) return undefined
  const step = text(fields['step']) ?? folded.folded.state.currentStep ?? undefined
  if (!step || !folded.folded.graph.steps[step]) return undefined
  const empty = (await stepFills(folded.folded, step)).filter((f) => !f.filled)
  if (empty.length === 0) return undefined
  return { step, fields: empty.map((f) => `"${f.artifact}.${f.field}"`) }
}

function sameRequest(draft: Json, row: StepRequestRow): boolean {
  let fields: Json
  try {
    const parsed: unknown =
      typeof draft['proposed'] === 'string' ? JSON.parse(draft['proposed']) : draft['proposed']
    if (!isObject(parsed)) return false
    fields = parsed
  } catch {
    return false
  }
  const same = (a: unknown, b: unknown): boolean =>
    (a === undefined || a === null || a === '' ? undefined : String(a).trim()) ===
    (b === undefined || b === null || b === '' ? undefined : String(b).trim())
  return (
    same(fields['action'], row.action) &&
    same(fields['step'], row.step) &&
    same(fields['requested_outcome'], row.outcome) &&
    same(fields['requested_value'], row.value) &&
    sameOutputs(fields['requested_outputs'], row.outputs) &&
    same(fields['base_seq'], row.baseSeq)
  )
}

/**
 * Two `requested_outputs` are the same when they hold the same map. Both sides are JSON text
 * (the draft's one-line form, the row as the run model stores it), so each is parsed and
 * serialized again before comparing; text that does not parse is compared as written.
 */
function sameOutputs(draft: unknown, row: string | undefined): boolean {
  const canonical = (v: unknown): string | undefined => {
    if (v === undefined || v === null || v === '') return undefined
    if (typeof v !== 'string') return JSON.stringify(v)
    try {
      return JSON.stringify(JSON.parse(v))
    } catch {
      return v
    }
  }
  return canonical(draft) === canonical(row)
}

/** The runs a consumed request touched that are now open with nothing left to walk. */
async function runsReadyToFinish(root: string, requests: ConsumedRequest[]): Promise<string[]> {
  const runs = [...new Set(requests.filter((r) => r.status === 'done').map((r) => r.run))].sort()
  const ready: string[] = []
  for (const run of runs) {
    const read = await readRun(root, run)
    if (!read.ok || read.run.closed) continue
    const folded = await foldStoredRun(root, read.run)
    if (folded.ok && folded.folded.state.canComplete) ready.push(run)
  }
  return ready
}

/**
 * Whose turn a run just started is on, once the import consumed its requests: the person's or the
 * agent's, on which step, with the console link that opens it. Written onto the report, so the
 * notice and `runs_started` say the same.
 */
async function sayWhoseTurn(root: string, started: RunStartReport[]): Promise<void> {
  for (const s of started) {
    if (!s.ok || s.already_started || !s.run) continue
    const read = await readRun(root, s.run)
    if (!read.ok || read.run.closed) continue
    const folded = await foldStoredRun(root, read.run)
    if (!folded.ok) continue
    const view = await describeRun(folded.folded)
    const step = view.step
    if (!step) continue
    s.turn = step['executor'] === 'human' ? 'person' : 'agent'
    s.step = String(step['name'])
    s.console_url = view.console_url
  }
}

const turnSentence = (s: RunStartReport): string =>
  s.turn === undefined
    ? ''
    : s.turn === 'person'
      ? ` It is the person's turn: "${s.step}". Open it in the console: ${s.console_url}`
      : ` It is the agent's turn: "${s.step}". Read it with procedure_state and record it with procedure_record; the person can follow it here: ${s.console_url}`

/**
 * A saved console that carried the fields a person's step fills but no request to complete the
 * step leaves the step open: the fields are saved, the completion was never asked for (a request a
 * paste held back is not remembered, so the saved file has to carry it). The notice says so, so the
 * person is not left waiting on a step that is still theirs.
 */
async function stepsLeftOpenAfterFields(
  root: string,
  drafts: Json[],
  consumed: ConsumedRequest[],
): Promise<string[]> {
  const runs = new Set<string>()
  for (const d of drafts) {
    if (isStepRequest(d)) continue
    const id = text(d['knowledge_id']) ?? text(d['element_id'])?.split('@')[0]
    if (id) runs.add(id)
  }
  const lines: string[] = []
  for (const run of runs) {
    if (consumed.some((r) => r.run === run)) continue
    const read = await readRun(root, run)
    if (!read.ok || read.run.closed) continue
    const folded = await foldStoredRun(root, read.run)
    if (!folded.ok) continue
    const step = folded.folded.state.currentStep
    const def = step ? folded.folded.graph.steps[step] : undefined
    if (!step || !def || def.executor !== 'human') continue
    const fills = await stepFills(folded.folded, step)
    if (fills.length === 0 || fills.some((f) => !f.filled)) continue
    const queue = await procedurePending(root, { run })
    if (queue.ok && queue.requests.some((r) => r.status === 'pending' && r.step === step)) continue
    lines.push(
      `Run ${run}: step "${def.name}" now has all its fields, but it is not completed, because no request to complete it came with this import. The person presses Mark as done in the console and saves it again.`,
    )
  }
  return lines
}

/** Consumes one request through procedure_record and reads back what became of it. */
async function consumeRequest(
  root: string,
  run: string,
  request: string,
  actor: string,
): Promise<ConsumedRequest> {
  const res = await procedureRecord(root, { run, request, actor })
  if (res.ok) {
    const warnings = (res as { warnings?: Array<{ code: string; message: string }> }).warnings
    return { run, request, status: 'done', ...(warnings?.length ? { warnings } : {}) }
  }
  const queue = await procedurePending(root, { run })
  const row = queue.ok ? queue.requests.find((r) => r.id === request) : undefined
  const status = row?.status === 'stale' || row?.status === 'rejected' ? row.status : 'failed'
  return { run, request, status, code: res.code, detail: res.detail }
}
