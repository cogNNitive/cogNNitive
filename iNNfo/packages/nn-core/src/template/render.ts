/**
 * The render engines, behind one entry point (design D3).
 *
 * A template is a file in one of four formats. md, html and txt are Mustache documents; a
 * docx is rendered in place by docxtemplater. Both read the same normalized context (plain
 * nested objects, an absent value already the empty string) and the same `{{ }}` delimiters,
 * so a template author writes one syntax whatever the deliverable is.
 *
 * Markdown and text are not escaped: their output is a document, not an HTML fragment.
 */

import Mustache from 'mustache'
import Docxtemplater from 'docxtemplater'
import { createRequire } from 'node:module'
import PizZip from 'pizzip'

import type { NormalizedContext } from './normalize.js'

/**
 * pizzip and docxtemplater resolve `fs`, `stream` and their own xml module through a
 * CommonJS `require` they expect to find as a free variable. In the single-file ESM bundle
 * nn-mcp ships, that name does not exist and loading any template throws before a render
 * happens (esbuild leaves such a call as the shim that throws "Dynamic require of fs is not
 * supported"). The module therefore carries its own resolver and installs it for the length
 * of one render, restoring whatever was there before.
 */
const nodeRequire = createRequire(import.meta.url)

const scope = globalThis as Record<string, unknown>

function withCommonJsRequire<T>(run: () => T): T {
  const previous = scope['require']
  scope['require'] = nodeRequire
  try {
    return run()
  } finally {
    if (previous === undefined) delete scope['require']
    else scope['require'] = previous
  }
}

export type TemplateFormat = 'md' | 'html' | 'txt' | 'docx'

const TEXT_FORMATS: ReadonlySet<TemplateFormat> = new Set(['md', 'html', 'txt'])

/**
 * The docxtemplater parser: dotted paths resolved against the current scope and then its
 * enclosing scopes, exactly as the spec promises (`{{ref.alias}}`, and a section's member
 * reading a field of the instance above it). `null`, an absent member and an empty string
 * are the empty string: never the string `undefined`.
 */
function dottedParser(tag: string): { get(scope: unknown): unknown | null } {
  const parts = tag.split('.')
  // docxtemplater walks the scope chain and keeps the first value that is not `null`, so a
  // member this scope lacks must answer `null`: answering `''` would stop the walk and hide
  // the instance field a section's member is allowed to read from its enclosing scope. The
  // empty string for a truly absent value comes from `nullGetter`, once the chain is spent.
  return {
    get(scope: unknown): unknown | null {
      let value: unknown = scope
      for (const key of parts) {
        if (value === null || value === undefined || typeof value !== 'object') return null
        value = (value as Record<string, unknown>)[key]
      }
      return value === null || value === undefined ? null : value
    },
  }
}

/**
 * Render one template file. The bytes are what a run keeps: a docx is a zip and is
 * returned as bytes; a text format is UTF-8. A format outside the four is an error, never a
 * silent fallback to text.
 */
export async function renderTemplate(
  bytes: Uint8Array,
  format: TemplateFormat,
  context: NormalizedContext,
): Promise<Uint8Array> {
  return withCommonJsRequire(() => renderSync(bytes, format, context))
}

/** The render itself, run inside the resolver `withCommonJsRequire` installs. */
function renderSync(
  bytes: Uint8Array,
  format: TemplateFormat,
  context: NormalizedContext,
): Uint8Array {
  if (TEXT_FORMATS.has(format)) {
    const template = new TextDecoder().decode(bytes)
    const rendered = Mustache.render(template, context, undefined, {
      escape: format === 'html' ? undefined : (value: string) => value,
    })
    return new TextEncoder().encode(rendered)
  }
  if (format !== 'docx')
    throw new Error(`renderTemplate: unsupported template format "${String(format)}"`)

  const zip = new PizZip(bytes)
  const doc = new Docxtemplater(zip, {
    delimiters: { start: '{{', end: '}}' },
    parser: dottedParser,
    nullGetter: () => '',
    paragraphLoop: true,
    linebreaks: true,
  })
  doc.render(context)
  // Deflated, as Word stores it: the default writes every part as is, which turns a template
  // of a few hundred KiB into a render the run refuses (a logo's PNG alone is over 100 KiB).
  return new Uint8Array(doc.getZip().generate({ type: 'uint8array', compression: 'DEFLATE' }))
}
