/**
 * What a run renders (design D10): the template it names, the instance it was started on,
 * and the private output the bytes go to.
 *
 * The tool is a step tip: it writes the deliverable, then records it as the `Run Artifact`
 * the step declares, in the same changeset, so a failed commit leaves no file behind. It
 * never runs a shell command: an `engine` step would refuse a template path (and a DOCX is
 * binary), and the run's private outputs are the only place a render lands.
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import {
  normalizeContext,
  parseFrontmatter,
  parseKnowledge,
  renderTemplate as renderTemplateBytes,
  resolveBlueprintPackage,
  resolveBlueprintSchema,
  type ConceptField,
  type ElementNode,
  type ParsedKnowledge,
  type TemplateFormat,
} from '@cognnitive/nn-core'
import { buildNodeDomainIndex } from '@cognnitive/nn-core/engine/domain-index'
import { fail, foldStoredRun, readRun } from './procedure-state.js'
import type { ToolError } from './procedure-state.js'
import { buildTemplateContext, modelReader } from './template-context.js'
import { loadTemplateDeclaration } from './template-agreement.js'
import type { ReadTemplateDeclaration } from './template-agreement.js'
import { procedureRecord } from './procedure-record.js'

export interface RenderTemplateResult {
  ok: true
  run: string
  step: string
  artifact: string
  path: string
  rev: string
  context_rev: string
  bytes: number
  changeset: string
}

/** The format a template file names, from its extension. */
export function templateFormatOf(file: string): TemplateFormat | null {
  const ext = file.slice(file.lastIndexOf('.') + 1).toLowerCase()
  return ext === 'md' || ext === 'html' || ext === 'txt' || ext === 'docx' ? ext : null
}

/** `render_template`: read the run's template and instance, render, write the private
 * output and record it. The step declares the file output the render lands in. */
export async function renderTemplate(
  root: string,
  args: Record<string, unknown>,
): Promise<RenderTemplateResult | ToolError> {
  if (args === undefined || args === null)
    return fail('INVALID_ARGUMENT', 'render_template needs run and step.')
  const read = await readRun(root, args['run'])
  if (!read.ok) return read
  const folded = await foldStoredRun(root, read.run)
  if (!folded.ok) return folded
  const run = folded.folded
  if (run.run.closed)
    return fail('RUN_CLOSED', `Run "${run.run.id}" is closed; a closed run renders nothing.`)

  const step = typeof args['step'] === 'string' ? args['step'].trim() : ''
  if (step === '' || !run.graph.steps[step])
    return fail('UNKNOWN_STEP', `Step "${step}" is not a step of the run's procedure.`, {
      step,
      steps: Object.keys(run.graph.steps),
    })

  const loaded: { ok: true; declaration: ReadTemplateDeclaration } | ToolError =
    await loadTemplateDeclaration(root, run.run.params['template'], run.run.params)
  if (!loaded.ok) return loaded
  const declaration: ReadTemplateDeclaration = loaded.declaration

  const format = templateFormatOf(declaration.file)
  if (format === null)
    return fail(
      'TEMPLATE_FORMAT_UNSUPPORTED',
      `"${declaration.file}" is not one of md, html, txt or docx.`,
      { file: declaration.file },
    )

  const found:
    { ok: true; element: ElementNode; model: ParsedKnowledge; path: string } | ToolError =
    await instanceOf(root, run.run.params['instance'])
  if (!found.ok) return found
  const instance = found

  const spec = await readSpecOf(root, instance.path)
  // A model whose bluepriNNt the domaiNN cannot read still renders: the context is built
  // from what its elements carry, so a missing schema costs the reference fields, never the
  // render. A schema that does resolve contributes the Field Definitions it declares.
  const concepts = spec ? resolveBlueprintSchema(spec).schema.concepts : []
  const fieldsOf = (concept: string) => {
    const declared = concepts.find((c) => c.name.toLowerCase() === concept.toLowerCase())?.fields
    if (declared && declared.length > 0) return declared
    // A model whose bluepriNNt declares no Field Definitions still renders: the fields its
    // elements carry are the data a template reads, and refusing them would make a template
    // usable only inside a domaiNN that ships a compiled schema.
    const carried = new Set<string>()
    for (const node of instance.model.elements.get(concept) ?? [])
      for (const key of Object.keys(node.fields)) carried.add(key)
    return [...carried].map((name): ConceptField => ({ name, type: 'string', scope: 'concept' }))
  }

  const nodeIndex = await buildNodeDomainIndex(root)
  const built = await buildTemplateContext(
    {
      root,
      index: nodeIndex.index,
      targetConcept: declaration.targetConcept,
      fieldsOf,
      declaration,
      readModel: modelReader(root),
    },
    instance.element,
    instance.model,
  )
  if (!built.ok) return built

  const context = normalizeContext(built.context)
  const templateBytes = await readFile(join(root, ...declaration.file.split('/')))
  const templateSha = createHash('sha256').update(templateBytes).digest('hex')
  const bytes = await renderTemplateBytes(templateBytes, format, context)

  const artifact = run.graph.steps[step]!.outputs.find(
    (slug) => run.graph.artifacts[slug]?.kind === 'file',
  )
  if (!artifact)
    return fail(
      'INVALID_ARGUMENT',
      `Step "${step}" declares no file output to record the render in.`,
      {
        step,
      },
    )

  const written = await procedureRecord(root, {
    run: run.run.id,
    action: 'complete',
    step,
    actor: 'agent',
    // A render is private until the run is published: its bytes go under the run's own
    // outputs whatever the artifact's `at` says, and publishing is the only write to `at`.
    outputs: {
      [artifact]: {
        name: declaration.file.split('/').pop(),
        text: Buffer.from(bytes).toString('base64'),
        binary: true,
        private: true,
      },
    },
  })
  if (!written.ok) return written

  const row = written.state.artifacts[artifact]
  return {
    ok: true,
    run: run.run.id,
    step,
    artifact,
    path: row?.value ?? '',
    rev: row?.rev ?? '',
    context_rev: createHash('sha256')
      .update(
        JSON.stringify({
          template: templateSha,
          declaration: canonicalDeclaration(declaration),
          context,
        }),
      )
      .digest('hex'),
    bytes: bytes.length,
    changeset: written.changeset,
  }
}

/**
 * The declaration as it gets hashed: the author's declaration, its `file` still naming a
 * slot, so two runs of the same template agree on it and a run value never changes it.
 */
export function canonicalDeclaration(declaration: {
  declaredFile?: string
  file: string
  targetConcept: string
  required: string[]
  templateVersion: string
  collections: Array<{ name: string; concept: string; match: unknown[]; sort?: string }>
}): Record<string, unknown> {
  return {
    file: declaration.declaredFile ?? declaration.file,
    targetConcept: declaration.targetConcept,
    required: [...declaration.required].sort(),
    templateVersion: declaration.templateVersion,
    collections: declaration.collections.map((c) => ({
      name: c.name,
      concept: c.concept,
      match: c.match,
      ...(c.sort !== undefined ? { sort: c.sort } : {}),
    })),
  }
}

/** The instance element a run was started on: `<model>@<element>`. */
export async function instanceOf(
  root: string,
  reference: unknown,
): Promise<{ ok: true; element: ElementNode; model: ParsedKnowledge; path: string } | ToolError> {
  const address = typeof reference === 'string' ? reference.trim() : ''
  if (address === '')
    return fail(
      'TEMPLATE_INSTANCE_MISSING',
      'This run carries no instance; start it with the instance parameter (model@element).',
    )
  const index = await buildNodeDomainIndex(root)
  const resolved = index.index.resolve(address)
  if (!resolved.ok)
    return fail('TEMPLATE_INSTANCE_MISSING', `The run's instance "${address}" does not resolve.`, {
      instance: address,
      code: resolved.problem.code,
    })
  const path = index.pathOf(resolved.model.id)
  if (!path) return fail('TEMPLATE_INSTANCE_MISSING', `"${address}" names no readable model.`)
  const model = parseKnowledge(await readFile(path, 'utf-8'))
  const slug = (resolved.element?.slug ?? address.split('@')[1] ?? '').toLowerCase()
  const element = model.elements
    .entries()
    .flatMap(([concept, els]) => els.map((el) => ({ concept, el })))
    .find(
      ({ concept, el }) =>
        (
          el.slug ?? `${concept.toLowerCase()}.${el.name.toLowerCase().replace(/\s+/g, '-')}`
        ).toLowerCase() === slug || el.name.trim().toLowerCase() === slug,
    )?.el
  if (!element)
    return fail('TEMPLATE_INSTANCE_MISSING', `No element "${slug}" in "${resolved.model.id}".`, {
      instance: address,
    })
  return { ok: true, element, model, path }
}

/**
 * The bluepriNNt a model pins, read from the domaiNN's own copies or the package tier.
 *
 * `modelPath` is the path the domain index reports, which is absolute, or a domaiNN-relative
 * path. A relative `parent_spec.url` is domaiNN-relative too, as everywhere else in the
 * toolchain, so a model at any depth resolves the same copy.
 */
export async function readSpecOf(root: string, modelPath: string): Promise<string | null> {
  try {
    const absolute = isAbsolute(modelPath) ? modelPath : join(root, ...modelPath.split(/[\\/]/))
    const parsed = parseFrontmatter(await readFile(absolute, 'utf-8')) as {
      parent_spec?: { name?: string; url?: string }
    } | null
    const name = parsed?.parent_spec?.name
    const url = parsed?.parent_spec?.url
    if (!name) return null
    if (url && !/^https?:/i.test(url)) {
      const relative = url.replace(/^\.\//, '').split('/')
      return await readFile(join(root, ...relative), 'utf-8')
    }
    const pkg = await resolveBlueprintPackage(root, name).catch(() => null)
    return pkg ? await readFile(pkg.specFilePath, 'utf-8') : null
  } catch {
    return null
  }
}
