import { readFile, writeFile, rename } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative } from 'node:path'
import {
  acquireLock,
  compactExecutionFacts,
  parseChangeset,
  serializeChangeset,
  displayStem,
  isNNName,
  type ChangesetDocument,
} from '@cognnitive/nn-core'
import { isInsideRoot } from '@cognnitive/nn-core/engine/path-guard'
import {
  proposeChangeset,
  type ProposeChangesetArgs,
  type ProposalError,
} from '@cognnitive/nn-core/engine/propose-changeset'
import {
  noteSynchronousRegeneration,
  settleRecordedFailure,
  workerIsLive,
} from './console-refresh.js'
import {
  regenerateConsole,
  type RegenerateOptions,
} from '@cognnitive/nn-core/engine/console-regeneration'

const RETRACTABLE_STATUSES = new Set(['proposed', 'conflict'])

export interface WithdrawChangesetInput {
  changeset: string
  reason?: string
  open?: boolean
}

export interface SupersedeChangesetInput {
  changeset: string
  /** Existing replacement changeset path (relative to domain root), or omit when passing `operations`. */
  by?: string
  /** Optional replacement operations to propose cleanly before marking the old changeset superseded. */
  operations?: unknown
  title?: string
  author?: string
  atomic?: boolean
  reason?: string
  open?: boolean
}

export interface LifecycleResult {
  success: boolean
  changeset?: string
  status?: 'withdrawn' | 'superseded'
  superseded_by?: string
  resolution?: string
  errors?: ProposalError[]
}

function resolveChangesetPath(rootDir: string, rawPath: string): string | null {
  const trimmed = rawPath.trim()
  if (!trimmed) return null
  const resolved = isAbsolute(trimmed) ? trimmed : join(rootDir, trimmed)
  if (!isInsideRoot(rootDir, resolved)) return null
  if (!isNNName(basename(resolved))) return null
  return resolved
}

async function persistFrontmatterTransition(
  resolvedPath: string,
  doc: ChangesetDocument,
): Promise<void> {
  const recordedTargets = new Map(doc.changes.map((c) => [c.id, c.target]))
  const text = serializeChangeset(compactExecutionFacts(doc, recordedTargets))
  const staging = join(dirname(resolvedPath), `${basename(resolvedPath)}.tmp-${process.pid}`)
  await writeFile(staging, text, 'utf-8')
  await rename(staging, resolvedPath)
}

/**
 * Transitions a `proposed` or `conflict` changeset to `withdrawn` under `changes/.lock` (U2-4).
 * Refuses `applied`, `partially_applied`, `rejected`, `withdrawn`, or `superseded` changesets.
 */
export async function withdrawChangeset(
  rootDir: string,
  input: WithdrawChangesetInput,
  regenerate: RegenerateOptions = {},
): Promise<LifecycleResult> {
  const resolved = resolveChangesetPath(rootDir, input.changeset ?? '')
  if (!resolved) {
    return {
      success: false,
      errors: [
        {
          path: String(input.changeset ?? ''),
          code: 'INVALID_CHANGESET_PATH',
          message: 'Changeset path must resolve to an *_NN.md file inside the domain root',
        },
      ],
    }
  }

  const relPath = relative(rootDir, resolved).replace(/\\/g, '/')
  const lock = await acquireLock(rootDir, displayStem(basename(resolved)))
  try {
    let raw: string
    try {
      raw = await readFile(resolved, 'utf-8')
    } catch (err) {
      return {
        success: false,
        errors: [
          {
            path: relPath,
            code: 'CHANGESET_NOT_FOUND',
            message: `Failed to read changeset "${relPath}": ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
      }
    }

    const doc = parseChangeset(raw)
    if (!RETRACTABLE_STATUSES.has(doc.frontmatter.status)) {
      return {
        success: false,
        changeset: relPath,
        errors: [
          {
            path: relPath,
            code: 'CHANGESET_NOT_RETRACTABLE',
            message: `CHANGESET_NOT_RETRACTABLE: "${relPath}" is "${doc.frontmatter.status}"; only proposed or conflict changesets can be withdrawn`,
          },
        ],
      }
    }

    const resolution = input.reason?.trim() || 'Withdrawn before apply'
    doc.frontmatter.status = 'withdrawn'
    doc.frontmatter.resolution = resolution
    await persistFrontmatterTransition(resolved, doc)

    if (regenerate.writer || input.open !== undefined) {
      const lockWasLive = workerIsLive(rootDir)
      const outcome = await regenerateConsole(rootDir, {
        ...regenerate,
        open: input.open ?? regenerate.open ?? false,
      }).catch(() => undefined)
      settleRecordedFailure(rootDir, outcome?.status)
      noteSynchronousRegeneration(rootDir, regenerate, lockWasLive)
    }

    return {
      success: true,
      changeset: relPath,
      status: 'withdrawn',
      resolution,
    }
  } finally {
    await lock.release()
  }
}

/**
 * Transitions a `proposed` or `conflict` changeset to `superseded` pointing at a replacement
 * changeset (`by` path, or a newly proposed replacement from `operations`) (U2-4).
 */
export async function supersedeChangeset(
  rootDir: string,
  input: SupersedeChangesetInput,
  regenerate: RegenerateOptions = {},
): Promise<LifecycleResult> {
  const resolved = resolveChangesetPath(rootDir, input.changeset ?? '')
  if (!resolved) {
    return {
      success: false,
      errors: [
        {
          path: String(input.changeset ?? ''),
          code: 'INVALID_CHANGESET_PATH',
          message: 'Changeset path must resolve to an *_NN.md file inside the domain root',
        },
      ],
    }
  }

  let replacementRel = input.by
    ? relative(rootDir, resolveChangesetPath(rootDir, input.by) ?? '').replace(/\\/g, '/')
    : ''
  if (!input.by && input.operations === undefined) {
    return {
      success: false,
      errors: [
        {
          path: 'by',
          code: 'INVALID_ARGUMENT',
          message:
            'supersede_changeset requires either "by" (replacement changeset path) or "operations" (new proposal)',
        },
      ],
    }
  }

  const relPath = relative(rootDir, resolved).replace(/\\/g, '/')

  if (input.by) {
    const repResolved = resolveChangesetPath(rootDir, input.by)
    if (!repResolved) {
      return {
        success: false,
        errors: [
          {
            path: input.by,
            code: 'INVALID_CHANGESET_PATH',
            message:
              'Replacement changeset path must resolve to an *_NN.md file inside the domain root',
          },
        ],
      }
    }
    replacementRel = relative(rootDir, repResolved).replace(/\\/g, '/')
    if (replacementRel === relPath) {
      return {
        success: false,
        errors: [
          {
            path: 'by',
            code: 'INVALID_ARGUMENT',
            message: 'A changeset cannot supersede itself',
          },
        ],
      }
    }
    const repRaw = await readFile(repResolved, 'utf-8').catch(() => null)
    if (repRaw === null) {
      return {
        success: false,
        errors: [
          {
            path: replacementRel,
            code: 'CHANGESET_NOT_FOUND',
            message: `Replacement changeset "${replacementRel}" not found`,
          },
        ],
      }
    }
    parseChangeset(repRaw)
  } else {
    const proposed = await proposeChangeset(
      rootDir,
      {
        operations: input.operations,
        title: input.title,
        author: input.author,
        atomic: input.atomic,
        open: false,
      } satisfies ProposeChangesetArgs,
      regenerate,
    )
    if (!proposed.success || !proposed.changeset) {
      return {
        success: false,
        errors: proposed.errors,
      }
    }
    replacementRel = proposed.changeset
  }

  const lock = await acquireLock(rootDir, displayStem(basename(resolved)))
  try {
    let raw: string
    try {
      raw = await readFile(resolved, 'utf-8')
    } catch (err) {
      return {
        success: false,
        errors: [
          {
            path: relPath,
            code: 'CHANGESET_NOT_FOUND',
            message: `Failed to read changeset "${relPath}": ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
      }
    }

    const doc = parseChangeset(raw)
    if (!RETRACTABLE_STATUSES.has(doc.frontmatter.status)) {
      return {
        success: false,
        changeset: relPath,
        errors: [
          {
            path: relPath,
            code: 'CHANGESET_NOT_RETRACTABLE',
            message: `CHANGESET_NOT_RETRACTABLE: "${relPath}" is "${doc.frontmatter.status}"; only proposed or conflict changesets can be superseded`,
          },
        ],
      }
    }

    const resolution = input.reason?.trim() || `Superseded by ${replacementRel}`
    doc.frontmatter.status = 'superseded'
    doc.frontmatter.superseded_by = replacementRel
    doc.frontmatter.resolution = resolution
    await persistFrontmatterTransition(resolved, doc)

    if (regenerate.writer || input.open !== undefined) {
      const lockWasLive = workerIsLive(rootDir)
      const outcome = await regenerateConsole(rootDir, {
        ...regenerate,
        open: input.open ?? regenerate.open ?? false,
      }).catch(() => undefined)
      settleRecordedFailure(rootDir, outcome?.status)
      noteSynchronousRegeneration(rootDir, regenerate, lockWasLive)
    }

    return {
      success: true,
      changeset: relPath,
      status: 'superseded',
      superseded_by: replacementRel,
      resolution,
    }
  } finally {
    await lock.release()
  }
}
