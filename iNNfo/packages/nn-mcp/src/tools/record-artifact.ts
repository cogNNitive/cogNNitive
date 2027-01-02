/**
 * Recording a version of a file an object holds (object-lifecycle).
 *
 * The one way a file becomes a version: its bytes are written under a new name and ONE
 * changeset records it (origin, basis) and moves the object's `type:: file` field to it. A
 * changeset that does not apply leaves no file behind.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import {
  artifactPath,
  basisHash,
  loadChangeLog,
  nextArtifactVersion,
  normalizeContext,
  parseAddress,
  parseKnowledge,
  renderTemplate,
  resolveBlueprintSchema,
  sha256Hex,
  valueText,
  versionRecordOf,
  findObjectElement,
  VERSION_ORIGINS,
  type ChangeItem,
  type Concept,
  type ConceptField,
  type ElementNode,
  type ParsedKnowledge,
  type VersionBump,
} from '@cognnitive/nn-core'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { buildNodeDomainIndex } from '@cognnitive/nn-core/engine/domain-index'
import { resolveBlueprintForKnowledge } from '@cognnitive/nn-core/engine/knowledge-io'
import { domainObjectSource } from '@cognnitive/nn-core/engine/object-source'
import { isInsideRoot } from '@cognnitive/nn-core/engine/path-guard'
import { writeProposedChangeset } from '@cognnitive/nn-core/engine/propose-changeset'
import { fail } from './procedure-state.js'
import type { ToolError } from './procedure-state.js'
import { templateFormatOf } from './render-template.js'
import { loadTemplateDeclaration } from './template-agreement.js'
import { buildTemplateContext, modelReader, observeContext } from './template-context.js'

type VersionOrigin = (typeof VERSION_ORIGINS)[number]

export interface RecordArtifactResult {
  ok: true
  target: string
  origin: VersionOrigin
  path: string
  version: string
  sha256: string
  /** What the version was made from, unit -> sha256 of the value. */
  basis?: Record<string, string>
  changeset: string
  /** False when the current version is a person's: the field waits for them to move it. */
  current: boolean
  next?: string
}

interface Target {
  address: string
  model: string
  slug: string
  field: string
  /** The path the field holds now, `''` when it holds none. */
  held: string
  /** The Template its definition names. */
  template?: string
  element: ElementNode
  document: ParsedKnowledge
  concepts: readonly Concept[]
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** The `type:: file` field an address names, with its object. */
async function targetOf(
  root: string,
  index: Awaited<ReturnType<typeof buildNodeDomainIndex>>,
  address: string,
): Promise<{ ok: true; target: Target } | ToolError> {
  const parsed = parseAddress(address)
  if (
    parsed.kind !== 'unit' ||
    !parsed.model ||
    parsed.unit.kind !== 'element' ||
    !parsed.unit.field
  )
    return fail('INVALID_ARGUMENT', `target must be model@element&field; got "${address}".`)
  const path = index.pathOf(parsed.model)
  if (!path) return fail('MODEL_NOT_FOUND', `No model "${parsed.model}" in this domaiNN.`)
  const document = parseKnowledge(await readFile(path, 'utf-8'))
  const found = findObjectElement(document, parsed.unit.slug)
  if (!found)
    return fail('ELEMENT_NOT_FOUND', `No element "${parsed.unit.slug}" in "${parsed.model}".`)
  const { template, resolveInclude } = await resolveBlueprintForKnowledge(root, document)
  const concepts = template
    ? resolveBlueprintSchema(template.rawContent, resolveInclude).schema.concepts
    : []
  const wanted = parsed.unit.field.toLowerCase()
  const field = concepts
    .find((c) => c.name.toLowerCase() === found.concept.toLowerCase())
    ?.fields?.find((f) => f.name.toLowerCase() === wanted)
  if (field?.type !== 'file')
    return fail(
      'NOT_A_FILE_FIELD',
      `"${parsed.unit.field}" of ${found.concept} is not declared as a file field (type:: file).`,
    )
  const slug = found.element.slug ?? parsed.unit.slug
  return {
    ok: true,
    target: {
      address: `${parsed.model}@${slug}&${field.name}`,
      model: parsed.model,
      slug,
      field: field.name,
      held: valueText(found.element.fields[field.name]),
      ...(field.template ? { template: field.template } : {}),
      element: found.element,
      document,
      concepts,
    },
  }
}

/** Renders a template against the object, and lists the units the render really read. */
async function render(
  root: string,
  index: Awaited<ReturnType<typeof buildNodeDomainIndex>>,
  target: Target,
  template: string,
  params: Record<string, unknown>,
): Promise<
  { ok: true; bytes: Uint8Array; ext: string; units: string[]; file: string } | ToolError
> {
  const loaded = await loadTemplateDeclaration(root, template, params)
  if (!loaded.ok) return loaded
  const { declaration } = loaded
  const format = templateFormatOf(declaration.file)
  if (format === null)
    return fail(
      'TEMPLATE_FORMAT_UNSUPPORTED',
      `"${declaration.file}" is not one of md, html, txt or docx.`,
    )
  const source = join(root, ...declaration.file.split('/'))
  if (!isInsideRoot(root, source) || !existsSync(source))
    return fail('TEMPLATE_NOT_FOUND', `The template file "${declaration.file}" does not exist.`)
  const fieldsOf = (concept: string): readonly ConceptField[] =>
    target.concepts.find((c) => c.name.toLowerCase() === concept.toLowerCase())?.fields ?? []
  const built = await buildTemplateContext(
    {
      root,
      index: index.index,
      targetConcept: declaration.targetConcept,
      fieldsOf,
      declaration,
      readModel: modelReader(root),
      address: `${target.model}@${target.slug}`,
    },
    target.element,
    target.document,
  )
  if (!built.ok) return built
  const units = new Set<string>([declaration.file])
  const context = observeContext(
    normalizeContext(built.context),
    built.context,
    built.origins,
    units,
  )
  const bytes = await renderTemplate(await readFile(source), format, context)
  return { ok: true, bytes, ext: format, units: [...units], file: declaration.file }
}

/** `record_artifact`: write the next version of an object's file and record it. */
export async function recordArtifact(
  root: string,
  args: Record<string, unknown>,
): Promise<RecordArtifactResult | ToolError> {
  const input = args ?? {}
  const named = text(input['template'])
  const origin = (text(input['origin']) || (named ? 'template' : '')) as VersionOrigin
  if (!VERSION_ORIGINS.includes(origin))
    return fail('INVALID_ARGUMENT', `origin must be one of ${VERSION_ORIGINS.join(', ')}.`)
  if (origin !== 'template' && named !== '')
    return fail(
      'INVALID_ARGUMENT',
      'template names the Template to render (catalog@element) and goes with origin "template" only; any other origin takes file.',
    )
  const bump = (text(input['bump']) || 'minor') as VersionBump
  if (!['patch', 'minor', 'major'].includes(bump))
    return fail('INVALID_ARGUMENT', 'bump must be patch, minor or major.')
  const given = input['basis']
  if (given !== undefined && !(Array.isArray(given) && given.every((u) => text(u) !== '')))
    return fail(
      'INVALID_ARGUMENT',
      'basis is a list of units (model@element&field, or a file path).',
    )
  if (origin === 'authored' && given === undefined)
    return fail(
      'BASIS_REQUIRED',
      'An authored version names what it was written from: pass basis with the unit of every value used (model@element&field, model@element&#body or a file path), or [] when it used none.',
    )
  if (origin !== 'authored' && given !== undefined)
    return fail(
      'INVALID_ARGUMENT',
      'basis is given for an authored version only: a render finds its own, an edited version keeps the one it edits and a received one has none.',
    )

  const index = await buildNodeDomainIndex(root)
  const resolved = await targetOf(root, index, text(input['target']))
  if (!resolved.ok) return resolved
  const { target } = resolved
  const log = loadChangeLog(root)
  const current = target.held === '' ? undefined : versionRecordOf(log, target.held)
  if (origin === 'edited' && target.held === '')
    return fail('NO_CURRENT_VERSION', `"${target.address}" holds no file to edit.`)

  const source = domainObjectSource(root, index)
  let bytes: Uint8Array
  let ext: string
  let basis: Record<string, string> | undefined
  let evidence = text(input['evidence']) || 'decision'
  if (origin === 'template') {
    const template = named || target.template
    if (!template)
      return fail(
        'TEMPLATE_REQUIRED',
        `"${target.address}" declares no template; give the Template to render as template (catalog@element).`,
      )
    const params = input['params']
    const rendered = await render(
      root,
      index,
      target,
      template,
      params !== null && typeof params === 'object' ? (params as Record<string, unknown>) : {},
    )
    if (!rendered.ok) return rendered
    bytes = rendered.bytes
    ext = rendered.ext
    evidence = text(input['evidence']) || rendered.file
    basis = hashesOf(rendered.units)
  } else {
    // An edit made in place needs no file: the current one is what was edited.
    const file = text(input['file']) || (origin === 'edited' ? target.held : '')
    if (file === '') return fail('INVALID_ARGUMENT', `origin "${origin}" needs file.`)
    const absolute = join(root, ...file.split(/[\\/]/))
    if (!isInsideRoot(root, absolute))
      return fail('FILE_OUTSIDE_DOMAIN', `"${file}" is outside this domaiNN; copy it inside first.`)
    const read = await readFile(absolute).catch(() => null)
    if (read === null) return fail('FILE_NOT_FOUND', `"${file}" does not exist in this domaiNN.`)
    bytes = read
    ext = extname(file).slice(1).toLowerCase() || 'bin'
    if (origin === 'edited' && current?.artifactSha256 === sha256Hex(bytes))
      return fail('NOTHING_CHANGED', `"${file}" has the bytes of the current version.`)
    if (origin === 'edited' && current?.basis)
      basis = Object.fromEntries(
        Object.entries(current.basis).map(([unit, sha]) => [log.currentUnit(unit, current), sha]),
      )
    if (origin === 'authored') basis = hashesOf((given as string[]).map((u) => u.trim()))
  }
  function hashesOf(units: readonly string[]): Record<string, string> {
    return Object.fromEntries(units.map((unit) => [unit, basisHash(source, unit) ?? '']))
  }
  const unknown = Object.keys(basis ?? {}).filter((unit) => basis![unit] === '')
  if (unknown.length > 0)
    return fail('BASIS_NOT_FOUND', `Nothing in this domaiNN answers to ${unknown.join(', ')}.`, {
      units: unknown,
    })

  // A version recorded but never adopted keeps its name: the next one goes after it.
  let version = nextArtifactVersion(target.held === '' ? null : target.held, bump)
  let path = artifactPath(target, version, ext)
  while (existsSync(join(root, ...path.split('/')))) {
    version = nextArtifactVersion(path, bump)
    path = artifactPath(target, version, ext)
  }

  const needsPerson = current?.versionOrigin === 'received' || current?.versionOrigin === 'edited'
  const notes = text(input['notes'])
  const changes = [
    {
      op: 'produce_artifact',
      target: path,
      version_origin: origin,
      ...(basis ? { basis } : {}),
      evidence,
      ...(notes ? { notes } : {}),
    },
    ...(needsPerson
      ? []
      : [
          {
            op: 'update_field',
            target: target.address,
            ...(target.held === '' ? {} : { from: target.held }),
            to: path,
            evidence,
          },
        ]),
  ].map((change, i) => ({ id: `c-0${i + 1}`, ...change })) as ChangeItem[]

  const absolute = join(root, ...path.split('/'))
  await mkdir(dirname(absolute), { recursive: true })
  await writeFile(absolute, bytes, { flag: 'wx' })
  let changeset: string | undefined
  try {
    const written = await writeProposedChangeset(root, {
      changes,
      title: `Record ${path}`,
      authorKind: 'agent',
      ...(text(input['run']) ? { run: text(input['run']) } : {}),
    })
    changeset = written.path
    const applied = await applyChange(root, changeset)
    if (!applied.success) {
      await undo()
      return fail('APPLY_FAILED', `"${path}" was not recorded; nothing was kept.`, {
        errors: applied.errors ?? [],
      })
    }
  } catch (err) {
    await undo()
    return fail('APPLY_FAILED', `"${path}" was not recorded: ${(err as Error).message}`)
  }
  async function undo(): Promise<void> {
    await rm(absolute, { force: true })
    if (changeset) await rm(join(root, ...changeset.split('/')), { force: true })
  }

  return {
    ok: true,
    target: target.address,
    origin,
    path,
    version,
    sha256: sha256Hex(bytes),
    ...(basis ? { basis } : {}),
    changeset,
    current: !needsPerson,
    ...(needsPerson
      ? {
          next: `The current version is ${current!.versionOrigin}, so a person decides: ask them to set ${target.address} to "${path}" in the console.`,
        }
      : {}),
  }
}
