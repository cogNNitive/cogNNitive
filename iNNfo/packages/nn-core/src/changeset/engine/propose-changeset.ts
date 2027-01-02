import { execFileSync } from 'node:child_process'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { userInfo } from 'node:os'
import { basename, join, resolve } from 'node:path'
import {
  parseCitation,
  ENTRYPOINT_FILENAME,
  computeProposalSha,
  verifyProposalSha,
  parseChangeset,
  serializeChangeset,
  parseKnowledge,
  parseFrontmatter,
  validateDocument,
  findCanonicalBlueprint,
  getCanonicalSpecContent,
  acceptWarningsProblems,
  versionFactProblems,
  addModelProblems,
  loadChangeLog,
  touchedModels,
  canonicalUnitModelId,
  isChangeOp,
  isBumpLevel,
  BUMP_LEVELS,
  formatUtcStamp,
  slugify,
  createFsSourceResolver,
  loadSourceMoves,
  splitEvidence,
  isChangesetPath,
  isSidecarName,
  resolveCitation,
  setFieldsProblems,
  setFieldsEntries,
  addElementFieldsProblems,
  addElementFieldsEntries,
  elementSlugProblems,
  resolveBlueprintSchema,
  findDeclaredField,
  validateFieldValue,
  type BlueprintSchema,
} from '../../index.js'
import type { ChangeItem, ChangesetDocument, ConceptField, SpecDocument } from '../../index.js'
import { findKnowledgeFile, ModelIdError, resolveBlueprintWithCache } from './spec.js'
import { resolveBlueprintForKnowledge } from './knowledge-io.js'
import { canonicalizeTarget, modelIdAliases, modelIdOfTarget } from './model-id.js'
import { artifactTargetProblem } from './produce-artifact.js'
import {
  buildNextSteps,
  regenerateConsole,
  type ConsoleOutcome,
  type NextSteps,
  type RegenerateOptions,
} from './console-regeneration.js'
import { findDanglingReferrers, findDanglingReferrersForRemoval } from './move-referrers.js'
import { buildNodeDomainIndex } from './domain-index.js'
import { resolveModelCitation } from './model-citation.js'
import { addElementPlacement } from './change-args.js'
import { sha256Hex } from '../../sha256.js'

/**
 * The single writer of proposed changesets. Every code path that leaves a sealed
 * `status: proposed` changeset on disk goes through `writeProposedChangeset`:
 * `propose_changeset` and the single-operation synthesis `apply_change` uses for bare
 * intent calls.
 */

const CHANGES_SPEC_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md'
const CHANGESET_SPEC_VERSION = 'V_0-4-0'

/** The current `changes` bluepriNNt version, from the canonical registry. */
function changesBlueprintVersion(): string {
  return findCanonicalBlueprint('changes')!.version
}

/** A file-name segment: letters, digits, dot, dash and underscore only. */
function fileSegment(value: string, fallback: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '')
  return cleaned === '' ? fallback : cleaned
}

/**
 * `workspace_id` of the domain: the manifest `workspace_id`, or the slug of the domain
 * folder name when the manifest declares none.
 */
export async function resolveWorkspaceId(rootDir: string): Promise<string> {
  try {
    const manifest = await readFile(join(rootDir, ENTRYPOINT_FILENAME), 'utf-8')
    const frontmatter = (parseFrontmatter(manifest) ?? {}) as Record<string, unknown>
    const declared = frontmatter['workspace_id']
    if (typeof declared === 'string' && declared.trim() !== '') return declared.trim()
  } catch {
    // a missing or unreadable manifest falls back to the folder name
  }
  return slugify(basename(resolve(rootDir))) || 'domain'
}

export interface WriteProposedChangesetInput {
  changes: ChangeItem[]
  title?: string
  /** Default: `resolveDefaultAuthor(rootDir)`. */
  author?: string
  /** Overrides the manifest / folder derived `workspace_id`. */
  workspaceId?: string
  /** Provenance of every change in the file (`human`, `agent` or `engine`); sealed with the proposal. */
  authorKind?: 'human' | 'agent' | 'engine'
  /** Run context (`<run-id>@<step-slug>`, or a bare run id); sealed with the proposal. */
  run?: string
  /** Atomic changeset: any conflict writes nothing. Sealed with the proposal. */
  atomic?: boolean
  now?: Date
}

export interface WrittenChangeset {
  /** Workspace-relative path, e.g. `changes/acme_agent_20261014T120000Z_changes_NN.md`. */
  path: string
  absolutePath: string
  document: ChangesetDocument
}

/** Assigns ids `c-01`, `c-02`, ... in order and defaults each author. */
function numberChanges(changes: ChangeItem[], author: string): ChangeItem[] {
  return changes.map((change, index) => ({
    ...change,
    id: `c-${String(index + 1).padStart(2, '0')}`,
    author: change.author ?? author,
    // D2: evidence is mandatory. A caller that provides none gets the honest `unknown`
    // (accepted, flagged by validation); a provenance claim is never invented.
    evidence: change.evidence ?? 'unknown',
  }))
}

/** Builds the sealed, unwritten Level-3 changeset document for `changes`. */
export function buildProposedChangeset(
  changes: ChangeItem[],
  meta: {
    title?: string
    author: string
    workspaceId: string
    authorKind?: string
    run?: string
    atomic?: boolean
  },
): ChangesetDocument {
  const numbered = numberChanges(changes, meta.author)
  const provenance = meta.authorKind ? { author_kind: meta.authorKind } : undefined
  const atomic = meta.atomic !== false
  return {
    frontmatter: {
      spec_version: CHANGESET_SPEC_VERSION,
      level: 3,
      parent_spec: { name: 'changes', url: CHANGES_SPEC_URL },
      blueprint_version: changesBlueprintVersion(),
      status: 'proposed',
      proposal_sha: computeProposalSha(numbered, {
        ...(provenance ?? {}),
        ...(meta.run !== undefined ? { run: meta.run } : {}),
        atomic,
      }),
      ...(meta.title ? { title: meta.title } : {}),
      author: meta.author,
      ...provenance,
      ...(meta.run !== undefined ? { run: meta.run } : {}),
      atomic,
      workspace_id: meta.workspaceId,
    },
    changes: numbered,
  }
}

/**
 * Who wrote a changeset when the caller names nobody (changeset-real-author): the
 * `NN_AUTHOR` environment variable (set it in the MCP client config to name the agent),
 * else the domaiNN's git `user.name`, else the OS user name. Never the literal `agent`,
 * which made every changeset from every agent, session and human read the same.
 */
export function resolveDefaultAuthor(rootDir: string): string {
  const fromEnv = process.env.NN_AUTHOR?.trim()
  if (fromEnv) return fromEnv
  try {
    const fromGit = execFileSync('git', ['config', 'user.name'], {
      cwd: rootDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000,
    }).trim()
    if (fromGit) return fromGit
  } catch {
    // Not a git checkout, git missing, or no user.name: fall through.
  }
  try {
    const fromOs = userInfo().username.trim()
    if (fromOs) return fromOs
  } catch {
    // userInfo throws when the uid has no passwd entry.
  }
  return 'unknown'
}

export async function writeProposedChangeset(
  rootDir: string,
  input: WriteProposedChangesetInput,
): Promise<WrittenChangeset> {
  const author = input.author?.trim() || resolveDefaultAuthor(rootDir)
  const workspaceId = input.workspaceId?.trim() || (await resolveWorkspaceId(rootDir))
  const document = buildProposedChangeset(input.changes, {
    title: input.title,
    author,
    workspaceId,
    authorKind: input.authorKind,
    run: input.run,
    atomic: input.atomic,
  })
  const text = serializeChangeset(document)

  const changesDir = join(rootDir, 'changes')
  await mkdir(changesDir, { recursive: true })
  const stamp = formatUtcStamp(input.now ?? new Date())
  const prefix = `${fileSegment(workspaceId, 'domain')}_${fileSegment(author, 'agent')}_${stamp}`
  // Two checkouts of one domaiNN, by the same author, in the same second, write
  // different changesets with the same `<prefix>`. The id carries a short hash of the
  // content (the sealed text), so different proposals never share an id and rebase
  // never yields an add/add conflict; identical bytes still share the id (the same
  // proposal replayed on two checkouts). A second checkout already holding a
  // changeset with that content hash gets the naming contract's `-<seq>` suffix
  // (`_<stamp>-<hash>-2_changes_NN.md`), never a shifted second: the stamp stays real.
  const suffix = changesetIdSuffix(text)
  for (let seq = 1; seq <= MAX_CHANGESETS_PER_SECOND; seq++) {
    const tail = `${suffix}${seq > 1 ? `-${seq}` : ''}`
    const fileName = `${prefix}${tail}_changes_NN.md`
    const absolutePath = join(changesDir, fileName)
    try {
      // 'wx': never overwrite a changeset written in the same second.
      await writeFile(absolutePath, text, { encoding: 'utf-8', flag: 'wx' })
      return { path: `changes/${fileName}`, absolutePath, document }
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') throw err
      // A name that already holds these exact bytes is the same changeset written
      // by this or another checkout: reuse no path, move to the next suffix.
    }
  }
  throw new Error('Could not allocate a unique changeset file name in changes/')
}

/**
 * Short content-hash suffix of a changeset id: the first 8 hex chars of the sha256 of
 * the sealed text. Same text -> same suffix, so two checkouts recovering the same
 * proposal choose the same id; different text -> different suffix, so never a collision.
 */
function changesetIdSuffix(text: string): string {
  return sha256Hex(text).slice(0, 8)
}

/** Sanity bound on one author's changesets within one UTC second. */
const MAX_CHANGESETS_PER_SECOND = 10_000

export interface ProposalError {
  path: string
  message: string
  code: string
  /**
   * `MOVE_LEAVES_DANGLING_REFERENCES` only: the `update_field` changes that would
   * retarget every referrer, ready to merge into the proposal (design A10).
   */
  missing_referrer_updates?: ChangeItem[]
}

/** Keys each operation requires, beyond `op` (add_model has its own check). */
function requiredKeyProblems(change: ChangeItem, label: string): string[] {
  const problems: string[] = []
  const need = (key: keyof ChangeItem, hint = ''): void => {
    const value = change[key]
    if (value === undefined || value === null || value === '') {
      problems.push(`${label}: ${change.op} requires "${key}"${hint}`)
    }
  }
  need('target')
  const target = change.target ?? ''
  const hasElement = target.includes('@') && target.split('@')[1].trim() !== ''
  switch (change.op) {
    case 'update_field':
      if (!target.includes('&')) {
        problems.push(
          `${label}: update_field needs target "model@element&field" plus "to". ` +
            `The {concept, name, to} shape belongs to add_element; for update_field use ` +
            `target: "<model>@<element>&<field>", to: "<value>".`,
        )
      }
      // An empty `to` is a clear: it removes the field line. Only a missing
      // `to` (undefined/null) is invalid.
      if (change.to === undefined || change.to === null) {
        problems.push(`${label}: update_field requires "to"`)
      }
      break
    case 'set_fields':
      // Payload shape (`to` / `from` objects, the description key) is checked by
      // `setFieldsProblems`, which carries the refusal codes.
      need('to', ' (a JSON object of field -> value)')
      break
    case 'add_element':
      // The concept may come from the target (`model@<parent>/<Concept>`, UP-06).
      if (!addElementPlacement(change).concept) need('concept')
      need('name')
      break
    case 'update_element_text':
      if (!hasElement || target.includes('&')) {
        problems.push(
          `${label}: update_element_text target must be model@element (the prose body, not a field)`,
        )
      }
      if (change.to === undefined || change.to === null) {
        problems.push(`${label}: update_element_text requires "to"`)
      }
      break
    case 'remove_element':
      if (!hasElement) problems.push(`${label}: remove_element target must be model@element`)
      break
    case 'rename_element':
      if (!hasElement) problems.push(`${label}: rename_element target must be model@element`)
      if (!change.name && !change.to) problems.push(`${label}: rename_element requires "name"`)
      break
    case 'rename_concept':
      if (!hasElement) problems.push(`${label}: rename_concept target must be model@concept`)
      if (!change.name && !change.to) problems.push(`${label}: rename_concept requires "name"`)
      break
    case 'update_matrix_cell':
      if (target.split('&').length < 3)
        problems.push(`${label}: update_matrix_cell target must be model@matrix&row&col`)
      need('to')
      break
    case 'add_matrix':
      if (!target.includes('matrix:'))
        problems.push(`${label}: add_matrix target must be model@matrix:<name>`)
      need('name', ' (the matrix name)')
      need('concept', ' (the row-axis concept)')
      need('to', ' (the column-axis concept)')
      break
    case 'comment':
      need('notes')
      break
    case 'move_source':
      // The previous path is `target` and the new one is `to`; the path checks and the
      // on-disk guards run later, once the shape is known.
      need('to', ' (the new path)')
      if (target.includes('@') || target.includes('&')) {
        problems.push(`${label}: move_source target must be the previous file path`)
      }
      break
    case 'freeze_slugs':
      if (target.includes('@') || target.includes('&')) {
        problems.push(`${label}: freeze_slugs target must be a bare model id`)
      }
      break
    case 'bump_version':
      if (target.includes('@') || target.includes('&')) {
        problems.push(`${label}: bump_version target must be a bare model id`)
      }
      if (!isBumpLevel(change.to)) {
        problems.push(`${label}: bump_version requires "to" to be one of ${BUMP_LEVELS.join(', ')}`)
      }
      break
    case 'move_model':
      if (target.includes('@') || target.includes('&') || /\.[a-z]+$/i.test(target)) {
        problems.push(`${label}: move_model target must be the old instance model id`)
      }
      if (!change.to)
        problems.push(`${label}: move_model requires "to" (the new instance model id)`)
      else if (change.to.includes('@') || change.to.includes('&') || change.to.includes('\\')) {
        problems.push(`${label}: move_model "to" must be the new instance model id`)
      }
      break
    case 'remove_model':
      if (target.includes('@') || target.includes('&') || /\.[a-z]+$/i.test(target)) {
        problems.push(`${label}: remove_model target must be the instance model id`)
      }
      // A destination would make it a move; a payload would make it an element change.
      for (const key of ['to', 'from', 'concept', 'name', 'slug', 'base_hash'] as const) {
        if (change[key] !== undefined) {
          problems.push(`${label}: remove_model must not carry "${key}"`)
        }
      }
      break
    case 'extract_instance':
      // `target` is the source element address; `to` is the instance id it becomes.
      if (!target.includes('@') || target.includes('&')) {
        problems.push(
          `${label}: extract_instance target must be <compact-id>@<slug> (the source element)`,
        )
      }
      if (!change.to)
        problems.push(`${label}: extract_instance requires "to" (the new instance model id)`)
      else if (!change.to.includes('/') || change.to.includes('@') || change.to.includes('\\')) {
        problems.push(`${label}: extract_instance "to" must be the new instance model id`)
      }
      need('blueprint_name')
      need('blueprint_url')
      break
    case 'accept_warnings':
      // Full structural validation runs via acceptWarningsProblems below.
      break
    default:
      break
  }
  return problems
}

/** The `changes` bluepriNNt as a template, from the embedded canonical copy (no network). */
function changesTemplate(): SpecDocument | null {
  const raw = getCanonicalSpecContent('changes')
  if (!raw) return null
  const parsed = parseKnowledge(raw)
  return {
    name: 'changes',
    level: 2,
    parentName: parsed.frontmatter.parent_spec?.name,
    parentUrl: parsed.frontmatter.parent_spec?.url,
    frontmatter: parsed.frontmatter as unknown as SpecDocument['frontmatter'],
    rawContent: raw,
  }
}

async function modelExists(rootDir: string, modelId: string): Promise<boolean> {
  try {
    return Boolean(await findKnowledgeFile(rootDir, modelId))
  } catch (err) {
    if (err instanceof ModelIdError) return true
    throw err
  }
}

async function checkModelTarget(
  rootDir: string,
  modelId: string,
): Promise<'FOUND' | 'NOT_FOUND' | ModelIdError> {
  try {
    const f = await findKnowledgeFile(rootDir, modelId)
    return f ? 'FOUND' : 'NOT_FOUND'
  } catch (err) {
    if (err instanceof ModelIdError) return err
    throw err
  }
}

/**
 * Validates field values proposed by `update_field`, `set_fields`, `add_element`, and
 * `update_concept_field` directly against each target model's resolved blueprint field
 * definitions (`validateFieldValue`), so invalid values fail at `propose_changeset` even
 * when earlier changes in the same batch conflict or create the model (U2-3).
 */
async function validateProposalFieldValues(
  rootDir: string,
  operations: ChangeItem[],
  aliases: Map<string, string>,
): Promise<ProposalError[]> {
  const errors: ProposalError[] = []
  const canonicalModelOf = (target: string): string =>
    modelIdOfTarget(canonicalizeTarget(target, aliases))

  const schemaByModel = new Map<string, BlueprintSchema | null>()
  const modelByKey = new Map<string, ReturnType<typeof parseKnowledge> | null>()
  const addedSpecByModel = new Map<string, { name?: string; url?: string }>()
  for (const op of operations) {
    if (op.op === 'add_model' && op.target) {
      addedSpecByModel.set(canonicalModelOf(op.target).toLowerCase(), {
        name: op.blueprint_name,
        url: op.blueprint_url,
      })
    }
  }

  const loadModelAndSchema = async (
    modelId: string,
  ): Promise<{
    schema: BlueprintSchema | null
    model: ReturnType<typeof parseKnowledge> | null
  }> => {
    const key = modelId.toLowerCase()
    if (schemaByModel.has(key)) {
      return { schema: schemaByModel.get(key) ?? null, model: modelByKey.get(key) ?? null }
    }
    let model: ReturnType<typeof parseKnowledge> | null = null
    let schema: BlueprintSchema | null = null
    const filePath = await findKnowledgeFile(rootDir, modelId).catch(() => null)
    if (filePath) {
      const raw = await readFile(filePath, 'utf-8').catch(() => null)
      if (raw !== null) {
        model = parseKnowledge(raw)
        try {
          const resolved = await resolveBlueprintForKnowledge(rootDir, model)
          if (resolved.template) {
            schema = resolveBlueprintSchema(
              resolved.template.rawContent,
              resolved.resolveInclude,
            ).schema
          }
        } catch {
          schema = null
        }
      }
    } else {
      const specRef = addedSpecByModel.get(key)
      if (specRef?.url) {
        try {
          const resolved = await resolveBlueprintWithCache(rootDir, specRef.url, specRef.name ?? '')
          if (resolved?.template) {
            schema = resolveBlueprintSchema(
              resolved.template.rawContent,
              resolved.resolveInclude,
            ).schema
          }
        } catch {
          schema = null
        }
      }
    }
    schemaByModel.set(key, schema)
    modelByKey.set(key, model)
    return { schema, model }
  }

  const coerceForSchema = (raw: unknown, def: ConceptField): unknown => {
    if (typeof raw !== 'string') return raw
    const trimmed = raw.trim()
    if (def.multiple && trimmed.startsWith('[') && trimmed.endsWith(']')) {
      const inner = trimmed.slice(1, -1).trim()
      if (inner === '') return []
      return inner.split(',').map((s) => s.trim().replace(/^["']|["']$/g, ''))
    }
    if (def.type === 'number' && trimmed !== '') {
      const n = Number(trimmed)
      if (Number.isFinite(n)) return n
    }
    if (def.type === 'boolean') {
      const lower = trimmed.toLowerCase()
      if (lower === 'true') return true
      if (lower === 'false') return false
    }
    return raw
  }

  const conceptOfElement = (
    model: ReturnType<typeof parseKnowledge> | null,
    ident: string,
  ): string | undefined => {
    if (!model) return undefined
    const needle = ident.trim().toLowerCase()
    const needleSlug = slugify(ident).toLowerCase()
    for (const [concept, list] of model.elements.entries()) {
      for (const el of list) {
        if (
          el.slug?.toLowerCase() === needle ||
          el.name.toLowerCase() === needle ||
          slugify(el.name).toLowerCase() === needleSlug
        ) {
          return concept
        }
      }
    }
    return undefined
  }

  const addedConcepts = new Map<string, string>()

  for (const [index, change] of operations.entries()) {
    const label = `operations[${index}]`
    if (
      change.op !== 'update_field' &&
      change.op !== 'set_fields' &&
      change.op !== 'add_element' &&
      change.op !== 'update_concept_field'
    ) {
      continue
    }
    const modelId = canonicalModelOf(change.target)
    const { schema, model } = await loadModelAndSchema(modelId)

    if (change.op === 'add_element') {
      const placement = addElementPlacement(change)
      const concept = placement.concept
      if (concept) {
        const elKey = `${modelId.toLowerCase()}@${(change.slug || slugify(change.name ?? '')).toLowerCase()}`
        addedConcepts.set(elKey, concept)
      }
      if (!schema || !concept || change.to === undefined) continue
      for (const entry of addElementFieldsEntries(change)) {
        if (entry.to === '') continue
        const def = findDeclaredField(schema, concept, entry.field) as ConceptField | undefined
        if (!def) continue
        const diags = validateFieldValue(
          def,
          coerceForSchema(entry.to, def),
          `${label}.to.${entry.field}`,
        ).filter((d) => d.severity === 'error')
        for (const d of diags) {
          errors.push({
            path: d.path,
            code: 'VALIDATION_FAILED',
            message: `${label}: ${d.message}`,
          })
        }
      }
      continue
    }

    if (!schema) continue

    if (change.op === 'update_concept_field') {
      const rest = change.target.split('@')[1] ?? ''
      const amp = rest.lastIndexOf('&')
      if (amp === -1) continue
      const conceptPart = rest
        .slice(0, amp)
        .replace(/^concept:/i, '')
        .trim()
      const field = rest.slice(amp + 1).trim()
      if (!conceptPart || !field || change.to === undefined || change.to === '') continue
      const def = findDeclaredField(schema, conceptPart, field) as ConceptField | undefined
      if (!def) continue
      const diags = validateFieldValue(def, coerceForSchema(change.to, def), `${label}.to`).filter(
        (d) => d.severity === 'error',
      )
      for (const d of diags) {
        errors.push({ path: d.path, code: 'VALIDATION_FAILED', message: `${label}: ${d.message}` })
      }
      continue
    }

    if (change.op === 'update_field') {
      const rest = change.target.split('@')[1] ?? ''
      const amp = rest.lastIndexOf('&')
      if (amp === -1) continue
      const elIdent = rest.slice(0, amp).trim()
      const field = rest.slice(amp + 1).trim()
      if (!elIdent || !field || change.to === undefined || change.to === '') continue
      const concept =
        addedConcepts.get(`${modelId.toLowerCase()}@${slugify(elIdent).toLowerCase()}`) ??
        addedConcepts.get(`${modelId.toLowerCase()}@${elIdent.toLowerCase()}`) ??
        conceptOfElement(model, elIdent)
      if (!concept) continue
      const def = findDeclaredField(schema, concept, field) as ConceptField | undefined
      if (!def) continue
      const diags = validateFieldValue(def, coerceForSchema(change.to, def), `${label}.to`).filter(
        (d) => d.severity === 'error',
      )
      for (const d of diags) {
        errors.push({ path: d.path, code: 'VALIDATION_FAILED', message: `${label}: ${d.message}` })
      }
      continue
    }

    if (change.op === 'set_fields') {
      const elIdent = (change.target.split('@')[1] ?? '').trim()
      if (!elIdent) continue
      const concept =
        addedConcepts.get(`${modelId.toLowerCase()}@${slugify(elIdent).toLowerCase()}`) ??
        addedConcepts.get(`${modelId.toLowerCase()}@${elIdent.toLowerCase()}`) ??
        conceptOfElement(model, elIdent)
      if (!concept) continue
      for (const entry of setFieldsEntries(change)) {
        if (entry.to === '') continue
        const def = findDeclaredField(schema, concept, entry.field) as ConceptField | undefined
        if (!def) continue
        const diags = validateFieldValue(
          def,
          coerceForSchema(entry.to, def),
          `${label}.to.${entry.field}`,
        ).filter((d) => d.severity === 'error')
        for (const d of diags) {
          errors.push({
            path: d.path,
            code: 'VALIDATION_FAILED',
            message: `${label}: ${d.message}`,
          })
        }
      }
    }
  }

  return errors
}

/**
 * Validates a proposal's operations before anything is written. Returns every problem
 * found; an empty list means the proposal may be written.
 */
export async function validateProposal(
  rootDir: string,
  operations: ChangeItem[],
): Promise<ProposalError[]> {
  const errors: ProposalError[] = []
  if (operations.length === 0) {
    return [
      {
        path: 'operations',
        code: 'EMPTY_PROPOSAL',
        message: 'A proposal needs at least one operation',
      },
    ]
  }

  const created = new Set<string>()
  const createdLater = new Map<string, number>()
  // A created model is addressed by its canonical id; the id the caller passed is an alias.
  const aliases = modelIdAliases(operations)
  const canonicalModelOf = (target: string): string =>
    modelIdOfTarget(canonicalizeTarget(target, aliases))
  operations.forEach((change, index) => {
    if (change.op === 'add_model' && change.target)
      createdLater.set(canonicalModelOf(change.target).toLowerCase(), index)
  })

  for (const [index, change] of operations.entries()) {
    const label = `operations[${index}]`
    if (!isChangeOp(change.op)) {
      errors.push({
        path: label,
        code: 'UNKNOWN_OPERATION',
        message: `${label}: "${String(change.op)}" is not a changeset operation`,
      })
      continue
    }
    const shape = [
      ...requiredKeyProblems(change, label),
      ...addModelProblems({ ...change, id: `c-${String(index + 1).padStart(2, '0')}` }),
      ...acceptWarningsProblems({ ...change, id: `c-${String(index + 1).padStart(2, '0')}` }),
      ...versionFactProblems({ ...change, id: `c-${String(index + 1).padStart(2, '0')}` }),
    ]
    for (const message of shape) errors.push({ path: label, code: 'INVALID_OPERATION', message })
    if (shape.length > 0 || !change.target) continue

    const slugProblems = elementSlugProblems({
      ...change,
      id: `c-${String(index + 1).padStart(2, '0')}`,
    })
    for (const problem of slugProblems) {
      errors.push({
        path: `${label}.slug`,
        code: problem.code,
        message: `${label}: ${problem.message}`,
      })
    }
    if (slugProblems.length > 0) continue

    if (change.op === 'set_fields' || change.op === 'add_element') {
      const problems =
        change.op === 'set_fields' ? setFieldsProblems(change) : addElementFieldsProblems(change)
      for (const problem of problems) {
        errors.push({ path: label, code: problem.code, message: `${label}: ${problem.message}` })
      }
      if (problems.length > 0) continue
    }

    if (change.op === 'update_field') {
      const field = change.target.split('&')[1] ?? ''
      if (field.trim().toLowerCase() === 'description') {
        errors.push({
          path: label,
          code: 'USE_UPDATE_ELEMENT_TEXT',
          message: `${label}: the element prose is not a field; use update_element_text on the bare element target`,
        })
        continue
      }
    }

    const modelId = canonicalModelOf(change.target)
    const key = modelId.toLowerCase()
    if (change.op === 'add_model') {
      if (created.has(key)) {
        errors.push({
          path: label,
          code: 'ADD_MODEL_DUPLICATE',
          message: `${label}: add_model for "${modelId}" appears more than once`,
        })
      } else if (await modelExists(rootDir, modelId)) {
        errors.push({
          path: label,
          code: 'MODEL_EXISTS',
          message: `MODEL_EXISTS: ${label}: model "${modelId}" already exists; add_model never overwrites a model`,
        })
      }
      created.add(key)
      continue
    }
    if (change.op === 'comment' && !change.target.includes('@')) continue
    // produce_artifact addresses a workspace path, never a model.
    if (change.op === 'produce_artifact') continue
    // move_source addresses two workspace paths, never a model (move-source-relink).
    if (change.op === 'move_source') continue
    if (created.has(key)) continue
    if ((createdLater.get(key) ?? -1) > index) {
      errors.push({
        path: label,
        code: 'ADD_MODEL_ORDER',
        message: `ADD_MODEL_ORDER: ${label} targets "${modelId}" before the add_model that creates it`,
      })
    } else {
      const status = await checkModelTarget(rootDir, modelId)
      if (status instanceof ModelIdError) {
        errors.push({ path: label, code: status.code, message: `${label}: ${status.message}` })
      } else if (status === 'NOT_FOUND') {
        if (change.op === 'accept_warnings') {
          const touched = touchedModels(loadChangeLog(rootDir))
          const canonical = canonicalUnitModelId(modelId).toLowerCase()
          const inLog = [...touched.keys()].some(
            (id) => canonicalUnitModelId(id).toLowerCase() === canonical,
          )
          if (inLog) continue
        }
        errors.push({
          path: label,
          code: 'MODEL_NOT_FOUND',
          message: `MODEL_NOT_FOUND: ${label}: no model "${modelId}" in this domain`,
        })
      }
    }
  }

  // Evidence citations must resolve now, not only at apply time (same rule as apply_change).
  // The changeset will live in `changes/`, so relative anchors resolve from there.
  const citationResolver = createFsSourceResolver(rootDir, {
    // A recorded move is the register: evidence that still spells the previous path of
    // a moved source resolves at the current one (move-source-relink).
    moves: loadSourceMoves(rootDir),
  })
  const futureChangesetPath = join(rootDir, 'changes', 'proposal_changes_NN.md')
  let citationIndex: Awaited<ReturnType<typeof buildNodeDomainIndex>> | null = null
  for (const [index, change] of operations.entries()) {
    if (!change.evidence) continue
    // `decision` and `unknown` are not citations: accepted without resolution, and
    // valid only alone (`splitEvidence` rejects a keyword beside another entry).
    let items: string[]
    try {
      items = splitEvidence(change.evidence)
    } catch (err) {
      errors.push({
        path: `operations[${index}].evidence`,
        code: 'EVIDENCE_KEYWORD_IN_LIST',
        message: err instanceof Error ? err.message : String(err),
      })
      continue
    }
    if (items.length === 0) continue
    if (items.length === 1 && (items[0] === 'decision' || items[0] === 'unknown')) continue
    for (const item of items) {
      // A model is citable only once closed (the same rule apply_change enforces).
      const ref = parseCitation(item)
      if (ref?.kind === 'model') {
        citationIndex ??= await buildNodeDomainIndex(rootDir)
        const cited = await resolveModelCitation(citationIndex, ref.filePath, ref.slug)
        if (!cited.ok) {
          errors.push({
            path: `operations[${index}].evidence`,
            code: cited.code,
            message: `${cited.code}: operations[${index}] cites "${item}", ${cited.detail}`,
          })
        }
        continue
      }
      const resolved = resolveCitation(item, 'evidence', citationResolver, futureChangesetPath)
      if (
        !resolved.exists ||
        resolved.error === 'UNKNOWN_ANCHOR' ||
        resolved.error === 'MALFORMED'
      ) {
        errors.push({
          path: `operations[${index}].evidence`,
          code: 'CITATION_UNRESOLVED',
          message: `CITATION_UNRESOLVED: operations[${index}] cites "${item}" which does not resolve (${resolved.error ?? 'NOT_FOUND'})`,
        })
      }
    }
  }
  // A move or a removal whose referrers are not retargeted in the same proposal is
  // reported with the update_field changes that would fix it (design A10, the
  // lineage-as-changes A9 payload pattern). Apply runs the same scan, so the proposal
  // never surprises it.
  if (errors.length === 0) {
    const retargets = new Map<string, string>()
    for (const change of operations) {
      if (change.op !== 'update_field' || change.to === undefined) continue
      retargets.set(change.target, change.to)
    }
    for (const [index, change] of operations.entries()) {
      if (change.op !== 'move_model' && change.op !== 'remove_model') continue
      if (!change.target) continue
      if (change.op === 'move_model' && !change.to) continue
      const fromPath = await findKnowledgeFile(rootDir, change.target).catch(() => null)
      if (!fromPath) continue
      const removing = change.op === 'remove_model'
      const dangling = removing
        ? await findDanglingReferrersForRemoval(
            rootDir,
            { id: change.target, path: fromPath },
            retargets,
          )
        : await findDanglingReferrers(
            rootDir,
            { fromId: change.target, toId: change.to!, fromPath },
            retargets,
          )
      if (dangling.length === 0) continue
      const code = removing
        ? 'REMOVE_LEAVES_DANGLING_REFERENCES'
        : 'MOVE_LEAVES_DANGLING_REFERENCES'
      const what = removing
        ? `removing "${change.target}" leaves`
        : `moving "${change.target}" to "${change.to}" leaves`
      const fix = removing
        ? 'retarget or clear each with an update_field change'
        : 'add the missing update_field changes'
      errors.push({
        path: `operations[${index}]`,
        code,
        message:
          `${code}: ${what} ` +
          `${dangling.length} reference(s) ${removing ? 'addressing it' : 'pointing at the old id'} (` +
          `${dangling.map((d) => d.unit).join(', ')}); ${fix}`,
        missing_referrer_updates: dangling.map((d): ChangeItem => ({
          id: '',
          op: 'update_field',
          target: d.unit,
          to: d.suggested,
          evidence: 'unknown',
        })),
      })
    }
  }
  if (errors.length > 0) return errors

  // produce_artifact: the target is a safe, existing workspace path that is not a
  // model, changeset or sidecar (artifact-production-change).
  for (const [index, change] of operations.entries()) {
    if (change.op !== 'produce_artifact') continue
    const rel = String(change.target).replace(/\\/g, '/')
    const segments = rel.split('/')
    const fileName = segments[segments.length - 1] ?? ''
    const label = `operations[${index}].target`
    if (
      rel.length === 0 ||
      rel.startsWith('/') ||
      /^[a-zA-Z]:/.test(rel) ||
      segments.includes('..') ||
      isChangesetPath(rel) ||
      isSidecarName(fileName) ||
      /(^|\/)kNNowledge\//i.test(rel)
    ) {
      errors.push({
        path: label,
        code: 'ARTIFACT_INVALID_PATH',
        message: `ARTIFACT_INVALID_PATH: "${rel}" is not a workspace artifact path`,
      })
      continue
    }
    const problem = await artifactTargetProblem(rootDir, rel)
    if (problem) {
      errors.push({
        path: label,
        code: problem.code,
        message: `${problem.code}: ${problem.message}`,
      })
    }
  }
  if (errors.length > 0) return errors

  // move_source: the previous path holds a file today and the destination is free —
  // the same guards apply enforces, so a typo is refused before the proposal is written
  // and no move record can describe a file that never existed.
  for (const [index, change] of operations.entries()) {
    if (change.op !== 'move_source') continue
    const label = `operations[${index}]`
    const from = String(change.target).trim()
    const to = String(change.to ?? '').trim()
    const source = await stat(join(rootDir, from)).then(
      (s) => s.isFile(),
      () => false,
    )
    if (!source) {
      errors.push({
        path: `${label}.target`,
        code: 'MOVE_SOURCE_MISSING_FILE',
        message:
          `MOVE_SOURCE_MISSING_FILE: "${from}" has no file on disk; a move is recorded for a file ` +
          `that exists, so a typo cannot manufacture one`,
      })
      continue
    }
    const occupied = await stat(join(rootDir, to)).then(
      () => true,
      () => false,
    )
    if (occupied) {
      errors.push({
        path: `${label}.to`,
        code: 'MOVE_SOURCE_DESTINATION_EXISTS',
        message: `MOVE_SOURCE_DESTINATION_EXISTS: "${to}" already exists; a move never overwrites a file`,
      })
    }
  }
  if (errors.length > 0) return errors

  errors.push(...(await validateProposalFieldValues(rootDir, operations, aliases)))
  if (errors.length > 0) return errors

  // The document that would be written must round-trip and validate as a Level-3 changeset.
  const document = buildProposedChangeset(operations, {
    title: 'Proposal',
    author: 'agent',
    workspaceId: 'domain',
  })
  const text = serializeChangeset(document)
  try {
    const reparsed = parseChangeset(text)
    // The seal covers every normative key, so equal seals mean the same changes.
    if (
      reparsed.changes.length !== document.changes.length ||
      computeProposalSha(reparsed.changes) !== computeProposalSha(document.changes) ||
      !verifyProposalSha(reparsed)
    ) {
      errors.push({
        path: 'operations',
        code: 'ROUNDTRIP_MISMATCH',
        message: 'The serialized proposal does not parse back to the same changes',
      })
    }
  } catch (err) {
    errors.push({
      path: 'operations',
      code: 'INVALID_OPERATION',
      message: err instanceof Error ? err.message : String(err),
    })
  }
  const template = changesTemplate()
  if (template) {
    const result = validateDocument(text, {
      fileName: 'proposal_changes_NN.md',
      template,
      resolveInclude: () => null,
    })
    for (const e of result.errors) {
      // A changeset is versioned by `blueprint_version` and identified by its seal; the
      // generic Level-3 `knowledge_version` identity check does not apply to it.
      if (e.path === 'format.fm-version' || e.path === 'frontmatter.knowledge_version') continue
      errors.push({
        path: e.path,
        code: 'CHANGESET_INVALID',
        message: `The proposal is not a valid changes document: ${e.message}`,
      })
    }
  }
  return errors
}

const STRING_KEYS = [
  'op',
  'target',
  'from',
  'to',
  'concept',
  'name',
  'slug',
  'author',
  'notes',
  'base_hash',
  'evidence',
  'blueprint_name',
  'blueprint_url',
  'knowledge_version',
  'version_origin',
] as const

/**
 * Narrows the agent's loosely typed `operations` to changeset items. Unknown keys are
 * dropped (the agent cannot smuggle execution annotations into a sealed proposal).
 */
export function normalizeOperations(raw: unknown): {
  operations: ChangeItem[]
  errors: ProposalError[]
} {
  const errors: ProposalError[] = []
  if (!Array.isArray(raw)) {
    return {
      operations: [],
      errors: [
        {
          path: 'operations',
          code: 'INVALID_OPERATION',
          message: 'operations must be an array of change objects',
        },
      ],
    }
  }
  const operations: ChangeItem[] = []
  raw.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      errors.push({
        path: `operations[${index}]`,
        code: 'INVALID_OPERATION',
        message: `operations[${index}] must be an object`,
      })
      return
    }
    const source = entry as Record<string, unknown>
    if (source['sources'] !== undefined) {
      errors.push({
        path: `operations[${index}]`,
        code: 'INVALID_OPERATION',
        message:
          `operations[${index}].sources is not a change key: a change derives from its "evidence" ` +
          `(a citation, or the literal "decision" / "unknown"), never from a "sources" list`,
      })
      return
    }
    const item: Record<string, unknown> = { id: `c-${String(index + 1).padStart(2, '0')}` }
    for (const key of STRING_KEYS) {
      let value = source[key]
      if (value === undefined || value === null) continue
      // A set_fields payload, or the initial fields of an add_element, may arrive as an
      // object (or a stray array); it is sealed as its one-line JSON text, and its
      // shape is validated afterwards.
      const fieldMapKey =
        (source['op'] === 'set_fields' && (key === 'to' || key === 'from')) ||
        (source['op'] === 'add_element' && key === 'to')
      if (fieldMapKey && typeof value === 'object') {
        value = JSON.stringify(value)
      }
      if (typeof value !== 'string') {
        errors.push({
          path: `operations[${index}]`,
          code: 'INVALID_OPERATION',
          message: `operations[${index}].${key} must be a string`,
        })
        continue
      }
      item[key] = value
    }
    for (const listKey of ['codes', 'change_ids'] as const) {
      const rawList = source[listKey]
      if (rawList === undefined || rawList === null) continue
      if (Array.isArray(rawList)) {
        if (!rawList.every((v) => typeof v === 'string')) {
          errors.push({
            path: `operations[${index}].${listKey}`,
            code: 'INVALID_OPERATION',
            message: `operations[${index}].${listKey} must be an array of strings`,
          })
          continue
        }
        item[listKey] = rawList.map((v) => v.trim()).filter(Boolean)
      } else if (typeof rawList === 'string') {
        const trimmed = rawList.trim().replace(/^\[|\]$/g, '')
        item[listKey] = trimmed
          ? trimmed
              .split(',')
              .map((v) => v.trim().replace(/^["']|["']$/g, ''))
              .filter(Boolean)
          : []
      } else {
        errors.push({
          path: `operations[${index}].${listKey}`,
          code: 'INVALID_OPERATION',
          message: `operations[${index}].${listKey} must be an array of strings`,
        })
      }
    }
    const basis = source['basis']
    if (basis !== undefined && basis !== null) {
      if (typeof basis !== 'object' || Array.isArray(basis)) {
        errors.push({
          path: `operations[${index}].basis`,
          code: 'INVALID_OPERATION',
          message: `operations[${index}].basis must be an object of unit -> sha256`,
        })
      } else item['basis'] = basis
    }
    const fields = source['fields']
    if (fields !== undefined && fields !== null) {
      // `fields` is not a change key: initial fields travel in add_element's `to`.
      errors.push({
        path: `operations[${index}]`,
        code: 'INVALID_OPERATION',
        message:
          `operations[${index}].fields is not a change key. ` +
          `An add_element carries its initial fields in "to" ({field: value}, the shape set_fields uses); ` +
          `an existing element takes one "set_fields" change (target model@element, to {field: value}) ` +
          `for the fields that share one evidence, or one "update_field" change per field whose evidence differs`,
      })
      return
    }
    const seed = source['seed']
    if (seed !== undefined && seed !== null) {
      errors.push({
        path: `operations[${index}].seed`,
        code: 'INVALID_OPERATION',
        message: `operations[${index}].seed is a retired argument; columns and rows are derived from the axis concepts' elements`,
      })
    }
    operations.push(item as unknown as ChangeItem)
  })
  return { operations, errors }
}

/** Codes of a dry apply that no later state of the domaiNN can fix. */
const PROPOSE_TIME_BLOCKERS = new Set([
  'TRANSITION_NOT_ALLOWED',
  'MUTATION_FAILED',
  'VALIDATION_FAILED',
])

const BLOCKER_MESSAGE_RE = /\b(TRANSITION_NOT_ALLOWED|MUTATION_FAILED|VALIDATION_FAILED)\b/

async function proposalBlockers(rootDir: string, changesetPath: string): Promise<ProposalError[]> {
  const { executeChangesetApply } = await import('./apply-change.js')
  const checked = await executeChangesetApply(rootDir, changesetPath, { dryRun: true })
  const out: ProposalError[] = []
  for (const e of checked.errors ?? []) {
    if (e.code !== undefined && PROPOSE_TIME_BLOCKERS.has(e.code)) {
      out.push({ path: e.path, code: e.code, message: e.message })
      continue
    }
    if (e.code === 'ATOMIC_CHANGESET_CONFLICT') {
      const nested = BLOCKER_MESSAGE_RE.exec(e.message)?.[1]
      if (nested && PROPOSE_TIME_BLOCKERS.has(nested)) {
        out.push({ path: e.path, code: nested, message: e.message })
      }
    }
  }
  return out
}

export interface ProposeChangesetArgs {
  operations: unknown
  title?: string
  author?: string
  /** All-or-nothing apply (default true). Set false to allow partial apply. */
  atomic?: boolean
  /** Open the regenerated console in a browser tab (default true). */
  open?: boolean
}

export interface ProposeChangesetResult {
  success: boolean
  changeset?: string
  status?: 'proposed'
  proposal_sha?: string
  changes?: number
  console?: ConsoleOutcome
  next_steps?: NextSteps
  errors?: ProposalError[]
}

/**
 * Writes a sealed `status: proposed` changeset for the agent's operations and
 * regenerates (and opens) the domain console. It validates first and writes nothing on
 * failure. It never applies the changeset: approval returns through `apply_change`.
 */
export async function proposeChangeset(
  rootDir: string,
  args: ProposeChangesetArgs,
  regenerate: RegenerateOptions = {},
): Promise<ProposeChangesetResult> {
  const { operations, errors: shapeErrors } = normalizeOperations(args.operations)
  if (shapeErrors.length > 0) return { success: false, errors: shapeErrors }
  const errors = await validateProposal(rootDir, operations)
  if (errors.length > 0) return { success: false, errors }

  const written = await writeProposedChangeset(rootDir, {
    changes: operations,
    title: args.title,
    author: args.author,
    atomic: args.atomic,
  })
  // UP-08: the sealed proposal is dry-applied before it is announced. A change that can
  // never apply as written — an undeclared state transition, a mutation the engine
  // refuses, a model that fails validation afterwards — is refused NOW, and the file is
  // removed, so no orphan `proposed` changeset is left in changes/. A precondition that a
  // later apply may still satisfy (a `from` an earlier proposal will write) is not judged.
  const blocking = await proposalBlockers(rootDir, written.path)
  if (blocking.length > 0) {
    await rm(join(rootDir, written.path), { force: true })
    return { success: false, errors: blocking }
  }
  const outcome = await regenerateConsole(rootDir, {
    ...regenerate,
    open: args.open ?? regenerate.open ?? false,
  })
  return {
    success: true,
    changeset: written.path,
    status: 'proposed',
    proposal_sha: written.document.frontmatter.proposal_sha,
    changes: written.document.changes.length,
    console: outcome,
    next_steps: buildNextSteps('proposal', { console: outcome, changeset: written.path }),
  }
}
