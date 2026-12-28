/**
 * How a run names the template it renders (design D5, D8).
 *
 * A procedure declares its template as a run parameter and the render step's output as
 * `runs/{run}/outputs/<slug>/`; the tool only needs to read the `Template` element
 * that the domaiNN already holds. This module is the one place that turns that element into
 * the declaration the render reads, so the validator, the render and the publish cannot
 * disagree about which file a template names.
 */
import { readFile } from 'node:fs/promises'
import {
  parseKnowledge,
  parseTemplateDeclaration,
  type ElementNode,
  type TemplateDeclaration,
} from '@cognnitive/nn-core'
import { fail } from './procedure-state.js'
import type { ToolError } from './procedure-state.js'

/** The declaration as a render reads it, plus the file as the author declared it. */
export interface ReadTemplateDeclaration extends TemplateDeclaration {
  /** The `file` field before its slots are filled: the canonical declaration names this. */
  declaredFile: string
}

const SLOT_RE = /\{([A-Za-z0-9_-]+)\}/g

/**
 * The declaration with `{slot}` placeholders in `file` filled from the run parameters.
 * A slot the run does not carry is refused here: a template path with a `{kind}` left in it
 * names no file, and rendering nothing is better than failing later with a missing file.
 */
export function readTemplateDeclaration(
  declaration: TemplateDeclaration,
  params: Record<string, unknown>,
): ReadTemplateDeclaration {
  const declaredFile = declaration.file
  const file = declaredFile.replace(SLOT_RE, (_match, slot: string) => {
    const value = params[slot]
    if (value === undefined || value === null || String(value).trim() === '')
      throw new Error(
        `TEMPLATE_SLOT_UNFILLED: the template file "${declaredFile}" names {${slot}}, which this run does not carry.`,
      )
    return String(value)
  })
  return { ...declaration, file, declaredFile }
}

/**
 * Reads the `Template` element a run names, from the domaiNN the run lives in.
 *
 * `reference` is the element address (`catalog@sheet`, the model id and the element slug)
 * taken from the run parameter the procedure declares. The element is read from its own
 * model, so the declaration is always the live one: a template edited since the run started
 * is a different file and a different hash, which the render records.
 */
export async function loadTemplateDeclaration(
  root: string,
  reference: unknown,
  params: Record<string, unknown>,
): Promise<{ ok: true; declaration: ReadTemplateDeclaration } | ToolError> {
  const address = typeof reference === 'string' ? reference.trim() : ''
  if (address === '')
    return fail(
      'TEMPLATE_NOT_DECLARED',
      'This run carries no template reference; start it with the template parameter.',
    )
  const { buildNodeDomainIndex } = await import('@cognnitive/nn-core/engine/domain-index')
  const nodeIndex = await buildNodeDomainIndex(root)
  const resolved = nodeIndex.index.resolve(address)
  if (!resolved.ok)
    return fail(
      'TEMPLATE_NOT_FOUND',
      `The run's template "${address}" does not resolve: ${resolved.problem.message}`,
      {
        template: address,
        code: resolved.problem.code,
      },
    )
  const file = nodeIndex.pathOf(resolved.model.id)
  if (!file)
    return fail(
      'TEMPLATE_NOT_FOUND',
      `The model holding template "${address}" has no addressable id.`,
      {
        template: address,
      },
    )
  const parsed = parseKnowledge(await readFile(file, 'utf-8'))
  const all = parsed.elements.entries().flatMap(([, nodes]) => nodes)
  const slug = resolved.element?.slug ?? address.split('@')[1] ?? ''
  const element = all.find(
    (el) => el.type.toLowerCase() === 'template' && (el.slug ?? el.name) === slug,
  )
  if (!element)
    return fail(
      'TEMPLATE_NOT_FOUND',
      `No Template element "${slug}" in the model "${resolved.model.id}".`,
      { template: address },
    )

  const declaration = parseTemplateDeclaration(element, all)
  if (Array.isArray(declaration))
    return fail(declaration[0]!.code, declaration.map((problem) => problem.message).join(' '), {
      template: address,
      problems: declaration,
    })

  try {
    return { ok: true, declaration: readTemplateDeclaration(declaration, params) }
  } catch (err) {
    return fail('TEMPLATE_SLOT_UNFILLED', (err as Error).message, { template: address })
  }
}

/** Every `Template` element of a model, for the readers that only need the names. */
export function templateElements(all: ReadonlyArray<ElementNode>): ElementNode[] {
  return all.filter((el) => el.type.toLowerCase() === 'template')
}
