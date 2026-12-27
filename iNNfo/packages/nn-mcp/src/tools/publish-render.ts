/**
 * Publishing a reviewed render (design D14).
 *
 * Approval alone copies nothing: publish is the explicit action that reads a CLOSED run, the
 * private file its review approved, and writes the deliverable to the Artifact's `at` under
 * the next `_V_x-y-z` name, recorded by a `produce_artifact` change whose evidence cites the
 * run and the template. A closed run is the citable record (M14): it freezes the instance
 * address, the render's sha256 and the approval, while the instance stays editable.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { splitSourceFieldValue } from '@cognnitive/nn-core'
import type { ChangeItem } from '@cognnitive/nn-core'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { fail, foldStoredRun, readRun } from './procedure-state.js'
import type { ToolError } from './procedure-state.js'
import { loadTemplateDeclaration } from './template-agreement.js'
import type { ReadTemplateDeclaration } from './template-agreement.js'
import { templateFormatOf } from './render-template.js'

export type PublishBump = 'patch' | 'minor' | 'major'

export interface PublishRenderResult {
  ok: true
  run: string
  artifact: string
  path: string
  published: string
  version: string
  changeset: string
}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

/** `sheet_V_1-0-0.md` → `{ stem: 'sheet', version: [1, 0, 0] }`; `null` for any other name. */
export function versionOf(
  file: string,
): { stem: string; version: [number, number, number] } | null {
  const match = /^(.*)_V_(\d+)-(\d+)-(\d+)\.[^.]+$/.exec(basename(file))
  if (!match) return null
  return {
    stem: match[1]!,
    version: [Number(match[2]), Number(match[3]), Number(match[4])],
  }
}

/** The next version of a file: the first publish is `V_1-0-0`, then the chosen bump. */
export function nextVersion(
  current: [number, number, number] | null,
  bump: PublishBump,
): [number, number, number] {
  if (current === null) return [1, 0, 0]
  const [major, minor, patch] = current
  if (bump === 'major') return [major + 1, 0, 0]
  if (bump === 'minor') return [major, minor + 1, 0]
  return [major, minor, patch + 1]
}

const versionToken = ([major, minor, patch]: [number, number, number]): string =>
  `V_${major}-${minor}-${patch}`

/** The highest already published version of `<stem>_V_x-y-z.<ext>` beside `directory`. */
async function highestPublished(directory: string, stem: string, ext: string) {
  let highest: [number, number, number] | null = null
  let entries: string[]
  try {
    entries = await readdir(directory)
  } catch {
    return highest
  }
  for (const name of entries) {
    const parsed = versionOf(name)
    if (!parsed || parsed.stem !== stem || !name.endsWith(`.${ext}`)) continue
    const [ma, mi, pa] = parsed.version
    if (
      highest === null ||
      ma > highest[0] ||
      (ma === highest[0] && mi > highest[1]) ||
      (ma === highest[0] && mi === highest[1] && pa > highest[2])
    )
      highest = [ma, mi, pa]
  }
  return highest
}

/**
 * `publish_render({ run, path?, bump? })`: copy the reviewed render to the deliverable's
 * published location and record how it was produced.
 */
export async function publishRender(
  root: string,
  args: Record<string, unknown>,
): Promise<PublishRenderResult | ToolError> {
  if (args === undefined || args === null)
    return fail('INVALID_ARGUMENT', 'publish_render needs run.')
  const read = await readRun(root, args['run'])
  if (!read.ok) return read
  const folded = await foldStoredRun(root, read.run)
  if (!folded.ok) return folded
  const run = folded.folded
  if (!run.run.closed)
    return fail(
      'RUN_OPEN',
      `Run "${run.run.id}" is not closed; a render is published only after its run is closed.`,
      { run: run.run.id },
    )

  const bump = (args['bump'] ?? 'patch') as PublishBump
  if (bump !== 'patch' && bump !== 'minor' && bump !== 'major')
    return fail('INVALID_ARGUMENT', 'bump is patch, minor or major.')

  const declared = Object.keys(run.graph.artifacts).filter(
    (slug) => run.graph.artifacts[slug]?.kind === 'file',
  )
  const artifact = typeof args['artifact'] === 'string' ? args['artifact'].trim() : declared[0]
  if (!artifact || !run.graph.artifacts[artifact])
    return fail('UNKNOWN_ARTIFACT', `"${artifact}" is not a file artifact of the run.`, {
      artifacts: declared,
    })
  const row = run.run.artifacts[artifact]
  const privatePath = typeof row?.value === 'string' ? row.value : ''
  if (privatePath === '' || row?.status !== 'validated')
    return fail(
      'RENDER_NOT_REVIEWED',
      `Artifact "${artifact}" has no validated render; render and review it first.`,
      { artifact },
    )

  const privateAbsolute = join(root, ...privatePath.split('/'))
  if (!existsSync(privateAbsolute))
    return fail('FILE_NOT_FOUND', `The reviewed render "${privatePath}" is no longer on disk.`, {
      artifact,
      path: privatePath,
    })
  const bytes = await readFile(privateAbsolute)
  const rev = sha256(bytes)
  if (rev !== row.rev)
    return fail(
      'REV_MISMATCH',
      `"${privatePath}" changed since it was reviewed (rev ${rev}); re-render and review it.`,
      { artifact, expected: row.rev, actual: rev },
    )

  const template: { ok: true; declaration: ReadTemplateDeclaration } | ToolError =
    await loadTemplateDeclaration(root, run.run.params['template'], run.run.params)
  if (!template.ok) return template
  const format = templateFormatOf(template.declaration.file)!
  const ext = format

  const destination = await resolveDestination(root, run.graph.artifacts[artifact]!.at, {
    ...run.run.params,
    run: run.run.id,
  })
  if (!destination.ok) return destination
  const stem = destination.stem
  const current = await highestPublished(dirname(destination.absolute), stem, ext)
  const version = nextVersion(
    current ?? versionOf(privatePath)?.version ?? null,
    current === null ? 'patch' : bump,
  )
  const published = `${stem}_${versionToken(version)}.${ext}`
  const publishedAbsolute = join(dirname(destination.absolute), published)
  if (existsSync(publishedAbsolute))
    return fail('DESTINATION_EXISTS', `"${published}" already exists; nothing was written.`, {
      path: published,
    })

  // Write-then-commit: the file lands first, and is removed again when the change does not
  // apply, so a published folder never holds a document no change records.
  await mkdir(dirname(publishedAbsolute), { recursive: true })
  await writeFile(publishedAbsolute, bytes)
  const relative = relativeTo(root, publishedAbsolute)
  const templatePath = template.declaration.file
  const renderedStep = Object.keys(run.graph.steps).find((step) =>
    run.graph.steps[step]!.outputs.includes(artifact),
  )
  const evidence: string[] = [
    ...(renderedStep ? [`${run.run.id}@${renderedStep}`] : []),
    templatePath,
  ]
  const change: ChangeItem = {
    id: 'c-01',
    op: 'produce_artifact',
    target: relative,
    evidence: `[${evidence.join(', ')}]`,
  } as unknown as ChangeItem

  try {
    const written = await applyChanges(root, relative, change, evidence)
    if (!written.ok) {
      await rmFile(publishedAbsolute)
      return written
    }
    return {
      ok: true,
      run: run.run.id,
      artifact,
      path: privatePath,
      published: relative,
      version: versionToken(version),
      changeset: written.changeset,
    }
  } catch (err) {
    await rmFile(publishedAbsolute)
    return fail('APPLY_FAILED', `The published change was not applied: ${(err as Error).message}`)
  }
}

/** The `at` of the deliverable with its slots filled: directory, stem and absolute path. */
async function resolveDestination(
  root: string,
  at: string | undefined,
  slots: Record<string, unknown>,
): Promise<{ ok: true; absolute: string; stem: string } | ToolError> {
  if (!at) return fail('INVALID_ARGUMENT', 'The deliverable declares no at; nothing to publish to.')
  const filled = at.replace(/\{([A-Za-z0-9_-]+)\}/g, (whole, slot: string) => {
    const value = slots[slot]
    return value === undefined || value === null ? whole : String(value)
  })
  if (/\{/.test(filled))
    return fail(
      'INVALID_ARGUMENT',
      `The deliverable's at "${at}" names a slot this call cannot fill.`,
    )
  const directory = dirname(join(root, ...filled.split('/')))
  const stem = basename(filled)
    .replace(/_V_\d+-\d+-\d+\.[^.]+$/, '')
    .replace(/\.[^.]+$/, '')
  return { ok: true, absolute: join(directory, stem), stem }
}

function relativeTo(root: string, absolute: string): string {
  const normalizedRoot = root
    .replace(/[\\/]+$/, '')
    .split(/[\\/]/)
    .join('/')
  return absolute
    .split(/[\\/]/)
    .join('/')
    .slice(normalizedRoot.length + 1)
}

async function rmFile(path: string): Promise<void> {
  try {
    const { rm } = await import('node:fs/promises')
    await rm(path, { force: true })
  } catch {
    /* the compensating delete never hides the original failure */
  }
}

/** One changeset holding the `produce_artifact` change, applied through the engine. */
async function applyChanges(
  root: string,
  relative: string,
  change: ChangeItem,
  evidence: string[],
): Promise<{ ok: true; changeset: string } | ToolError> {
  const { randomUUID } = await import('node:crypto')
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, 'Z')
  const name = `changes/publish_${stamp}_${randomUUID().slice(0, 8)}_changes_NN.md`
  const document = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.invalid/changes/spec_NN.md"
blueprint_version: "0.1.0"
status: proposed
title: "Publish ${relative}"
---

# NN Change

## NN Change: ${change.id}
op:: ${change.op}
target:: ${change.target}
evidence:: ${evidence.slice(0, 1).join(', ')}
`
  const absolute = join(root, ...name.split('/'))
  await mkdir(dirname(absolute), { recursive: true })
  await writeFile(absolute, document, 'utf-8')
  const applied = await applyChange(root, name)
  if (!applied.success || (applied.errors?.length ?? 0) > 0) {
    await rmFile(absolute)
    return fail('APPLY_FAILED', 'The published change was not applied.', {
      errors: applied.errors ?? [],
    })
  }
  return { ok: true, changeset: name }
}

void splitSourceFieldValue
void rename
