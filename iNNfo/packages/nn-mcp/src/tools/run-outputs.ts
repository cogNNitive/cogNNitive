import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isNNName } from '@cognnitive/nn-core'
import type { ChangeItem } from '@cognnitive/nn-core'
import { artifactPathCandidate, resolveArtifactPath } from './artifact-path.js'
import { fail } from './procedure-state.js'
import type { FoldedRun, ToolError } from './procedure-state.js'

/**
 * Private run outputs (runs spec, "Artifacts"): the deliverable a person writes for a
 * step's `file` output travels with the completion, as `requested_outputs` on a `complete`
 * Step Request or as the `outputs` argument of `procedure_record`. The runner keeps it private
 * to the run, at `runs/<run>/outputs/<slug>/<name>`, and records the artifact row in the
 * same atomic changeset as the completion. An artifact that declares `at` is written at that
 * path instead, its slots filled from the run params. Either path must pass the containment
 * rule of `resolveArtifactPath` (relative and inside the domaiNN), checked for every output
 * before anything is written, so nothing is written outside the domaiNN root. A `*_NN.md`
 * deliverable is allowed because a procedure may produce one, but only the one the run
 * creates: an existing model changes through a changeset, never through a run's write.
 */

/** The largest text one output may carry by default, in UTF-8 bytes. */
export const MAX_OUTPUT_BYTES = 256 * 1024

/**
 * The largest binary output (a rendered docx) one output may carry by default, in decoded
 * bytes. A document with a logo or two is a few hundred KiB even deflated, so it needs more
 * room than a text; the base64 it travels in is a third larger.
 */
export const MAX_BINARY_OUTPUT_BYTES = 1024 * 1024

/**
 * The environment variables that raise (or lower) the two limits. A limit is a default, not a
 * wall: a person whose deliverable is larger sets it for the nn-mcp server and restarts it.
 */
export const OUTPUT_LIMIT_ENV = {
  text: 'INNFO_MAX_OUTPUT_BYTES',
  binary: 'INNFO_MAX_BINARY_OUTPUT_BYTES',
} as const

/** The limit in force for a kind of output: the variable when it is a positive integer, else the default. */
export function outputLimit(
  kind: 'text' | 'binary',
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env[OUTPUT_LIMIT_ENV[kind]]?.trim()
  const value = raw !== undefined && /^[0-9]+$/.test(raw) ? Number(raw) : 0
  if (value > 0 && Number.isSafeInteger(value)) return value
  return kind === 'binary' ? MAX_BINARY_OUTPUT_BYTES : MAX_OUTPUT_BYTES
}

const kib = (bytes: number): string => `${(bytes / 1024).toFixed(bytes % 1024 === 0 ? 0 : 1)} KiB`

/**
 * The refusal of an output over its limit. It is written for the person as much as for the
 * agent: the step cannot complete until the output fits, so the agent must say so, offer the
 * ways out and let the person choose, instead of retrying or shrinking the deliverable alone.
 */
function tooLarge(slug: string, kind: 'text' | 'binary', bytes: number, limit: number) {
  const variable = OUTPUT_LIMIT_ENV[kind]
  const smaller =
    kind === 'binary'
      ? 'make the file smaller (for a docx, lighter images in the template; it is already deflated)'
      : 'make the text shorter, or split it across several outputs'
  return fail(
    'INVALID_OUTPUT',
    `Output "${slug}" is ${kib(bytes)} and a ${kind} output may hold at most ${kib(limit)}, so this step cannot complete and the run is blocked on it. ` +
      `Tell the person what happened and let them choose: (1) ${smaller}; ` +
      `(2) raise the limit by setting ${variable}=<bytes> (for example ${variable}=${limit * 4}) in the environment of the nn-mcp server, in its MCP configuration, and restarting it, then retry this step; ` +
      `the limit exists to keep a run's outputs, which live in the domaiNN and its history, from growing without notice. ` +
      'Do not shrink, crop or alter the deliverable without saying so.',
    { artifact: slug, bytes, limit, limit_env: variable },
  )
}

/**
 * The bytes of a base64 `text`, or `null` when it is not base64. Node's decoder is lenient
 * (it skips unknown characters), so the string is checked against the alphabet and padded
 * first: a corrupt payload is refused, never written as garbage.
 */
function decodeBase64(text: string): Buffer | null {
  const compact = text.replace(/\s+/g, '')
  if (compact === '' || !/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) return null
  if (compact.length % 4 !== 0) return null
  return Buffer.from(compact, 'base64')
}

type Change = Omit<ChangeItem, 'id'>

/** One output ready to write: where it goes and the bytes its rev pins. */
export interface StagedOutput {
  slug: string
  /** Domain-relative POSIX path, the value the artifact row records. */
  path: string
  bytes: Buffer
  rev: string
}

/**
 * A file name kept to a plain basename: letters, digits, `.`, `_` and `-`, anything else
 * replaced by `-`, no leading dots. Empty falls back to `<slug>.md`.
 */
export function outputFileName(slug: string, name: string | undefined): string {
  const base = (name ?? '').split(/[\\/]/).pop() ?? ''
  const clean = base.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^\.+/, '')
  return clean === '' ? `${slug}.md` : clean
}

/**
 * The `{ slug: { name?, text } }` map as an object: given as one, or as its JSON text (the
 * one-line form a Step Request stores). Anything else is refused.
 */
function outputsMap(raw: unknown): { map: Record<string, unknown> } | ToolError {
  let value = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      return fail(
        'INVALID_OUTPUT',
        'outputs must be a JSON object: artifact slug -> { name?, text }.',
      )
    }
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    return fail('INVALID_OUTPUT', 'outputs must be an object: artifact slug -> { name?, text }.')
  return { map: value as Record<string, unknown> }
}

/**
 * The artifact row a recorded output takes: the same `set_fields` shape `action=artifact`
 * writes, with the step that recorded it.
 */
export const artifactRowChange = (
  run: string,
  slug: string,
  fields: Record<string, string>,
): Change => ({
  op: 'set_fields',
  target: `${run}@${slug}`,
  to: JSON.stringify(fields),
  evidence: 'decision',
})

/**
 * Validates the outputs a completion of `step` carries, all of them before anything is
 * written: every slug is an output of that step, of kind `file`, with a string text within
 * its limit (`outputLimit`). Returns the files to write, the artifact rows to record, and the run
 * with those rows applied, so the completion is planned against what it records.
 */
export function stageOutputs(
  root: string,
  f: FoldedRun,
  step: string,
  raw: unknown,
): { outputs: StagedOutput[]; changes: Change[]; run: FoldedRun['run'] } | ToolError {
  const parsed = outputsMap(raw)
  if ('ok' in parsed) return parsed
  const declared = f.graph.steps[step]!.outputs
  const outputs: StagedOutput[] = []
  for (const [slug, entry] of Object.entries(parsed.map)) {
    if (!declared.includes(slug))
      return fail('INVALID_OUTPUT', `"${slug}" is not an output of step "${step}".`, {
        step,
        artifact: slug,
        outputs: declared,
      })
    const kind = f.graph.artifacts[slug]?.kind
    if (kind !== 'file')
      return fail(
        'INVALID_OUTPUT',
        `Output "${slug}" is a ${kind} artifact; only a file output can be written from its text.`,
        { step, artifact: slug, kind },
      )
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry))
      return fail('INVALID_OUTPUT', `Output "${slug}" must be { name?, text }.`, { artifact: slug })
    const { name, text, binary, private: isPrivate } = entry as Record<string, unknown>
    if (typeof text !== 'string')
      return fail('INVALID_OUTPUT', `Output "${slug}" needs its text as a string.`, {
        artifact: slug,
      })
    if (name !== undefined && typeof name !== 'string')
      return fail('INVALID_OUTPUT', `Output "${slug}" names its file with a string.`, {
        artifact: slug,
      })
    // A binary deliverable (a rendered docx) travels as base64: JSON carries no bytes, and a
    // `text` interpreted as UTF-8 would corrupt every byte above 0x7f. `binary: true` is the
    // caller's assertion that the string is base64, checked here before anything is written.
    if (binary !== undefined && typeof binary !== 'boolean')
      return fail('INVALID_OUTPUT', `Output "${slug}" declares binary as a boolean.`, {
        artifact: slug,
      })
    const bytes = binary === true ? decodeBase64(text) : Buffer.from(text, 'utf8')
    if (bytes === null)
      return fail(
        'INVALID_OUTPUT',
        `Output "${slug}" declares binary: true but its text is not base64.`,
        { artifact: slug },
      )
    const form = binary === true ? 'binary' : 'text'
    const limit = outputLimit(form)
    if (bytes.length > limit) return tooLarge(slug, form, bytes.length, limit)
    const decl = f.graph.artifacts[slug]
    if (isPrivate !== undefined && typeof isPrivate !== 'boolean')
      return fail('INVALID_OUTPUT', `Output "${slug}" declares private as a boolean.`, {
        artifact: slug,
      })
    // `private: true` keeps the bytes in the run's own folder whatever the artifact's `at`
    // says. A render uses it: the published folder is reachable only by `publish_render`,
    // which is the one action allowed to put an approved document where a reader looks.
    const declaredAt =
      isPrivate !== true && decl?.at
        ? artifactPathCandidate({ ...decl, verify: undefined }, f.run)
        : undefined
    const resolved = resolveArtifactPath(
      root,
      slug,
      declaredAt ?? `runs/${f.run.id}/outputs/${slug}/${outputFileName(slug, name)}`,
    )
    if ('ok' in resolved) return resolved
    const path = resolved.path
    // A run writes the deliverable it declares; it never rewrites a model. `at` is untrusted
    // text, so containment alone still lets it name any `*_NN.md` in the domaiNN: the run
    // would replace a model's bytes and record the result as its own artifact, outside every
    // changeset. The Document SOP pilot needs a model it *creates*, so existing is the line.
    if (isNNName(path) && existsSync(join(root, ...path.split('/'))))
      return fail(
        'ARTIFACT_MODEL_OVERWRITE',
        `Artifact "${slug}" path "${path}" is an existing model; a run writes the deliverable it creates and never rewrites a model. Change the model through a changeset.`,
        { artifact: slug, path },
      )
    outputs.push({
      slug,
      path,
      bytes,
      rev: createHash('sha256').update(bytes).digest('hex'),
    })
  }
  const rows = outputs.map((o) => ({
    slug: o.slug,
    fields: { kind: 'file', status: 'validated', value: o.path, rev: o.rev, step },
  }))
  const artifacts = { ...f.run.artifacts }
  for (const { slug, fields } of rows)
    artifacts[slug] = { ...artifacts[slug], ...fields, kind: 'file', status: 'validated' }
  return {
    outputs,
    changes: rows.map(({ slug, fields }) => artifactRowChange(f.run.id, slug, fields)),
    run: { ...f.run, artifacts },
  }
}

/**
 * Writes staged outputs and returns how to undo exactly that: a file this call created is
 * removed, one it overwrote gets its earlier bytes back, so a failed commit leaves the run
 * folder as it found it.
 */
export async function writeOutputs(
  root: string,
  outputs: StagedOutput[],
): Promise<() => Promise<void>> {
  const undo: Array<() => Promise<void>> = []
  const rollback = async (): Promise<void> => {
    for (const step of undo.reverse()) await step().catch(() => undefined)
  }
  try {
    for (const o of outputs) {
      const abs = join(root, ...o.path.split('/'))
      const dir = dirname(abs)
      // The topmost folder this write creates (`outputs/` on a run's first output).
      let created: string | null = null
      for (let at = dir; !existsSync(at); at = dirname(at)) created = at
      const previous = existsSync(abs) ? await readFile(abs) : null
      await mkdir(dir, { recursive: true })
      if (created !== null) {
        const top = created
        undo.push(() => rm(top, { recursive: true, force: true }))
      }
      await writeFile(abs, o.bytes)
      undo.push(() => (previous === null ? rm(abs, { force: true }) : writeFile(abs, previous)))
    }
  } catch (err) {
    await rollback()
    throw err
  }
  return rollback
}
