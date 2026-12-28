/**
 * scripts/console-export-scaffold.mjs, part of `export-console.mjs`.
 *
 * Scaffolding a new console view (`--new-view`).
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { viewsLibOnce, ConsoleExportError } from './console-export-assets.mjs'

/** @type {readonly ['table', 'kpi', 'dashboard', 'blank']} */
export const VIEW_TEMPLATES = ['table', 'kpi', 'dashboard', 'blank']

/**
 * A `--blueprint` value becomes one folder name under `specs/bluepriNNts`, so it must be a
 * single path segment: no separator, no `..`, no absolute path.
 * @returns {Promise<string | null>} the refusal message, or null when the name is usable.
 */
export async function blueprintNameError(blueprint) {
  if (blueprint === null || blueprint === undefined) return null
  const { SPEC_BASE_RE } = await viewsLibOnce()
  const text = String(blueprint)
  if (SPEC_BASE_RE.test(text)) return null
  return `Invalid --blueprint "${text}": expected one blueprint folder name, using letters, digits, "_" and "-" only.`
}

/**
 * A scaffolded title is display text, but it is written into source: inside a single-quoted
 * JS string and inside a block comment. Escape each in place — the template's quote style
 * is part of the pinned scaffold output, so it is never switched.
 */
export function jsSingleQuoted(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

/** A block comment has no escape character: split its terminator so it cannot end early. */
function inBlockComment(value) {
  return String(value).replace(/\*\//g, '*\\/')
}

/**
 * Scaffolds a new console view in a domain (`consoles/views/<slug>.js`)
 * or a blueprint (`<pkg>/assets/console-view-<slug>.js`).
 *
 * @param {{
 *   rootDir: string,
 *   slug: string,
 *   template?: 'table' | 'kpi' | 'dashboard' | 'blank',
 *   blueprint?: string | null,
 *   title?: string | null,
 * }} options
 */
export async function scaffoldConsoleView({
  rootDir,
  slug,
  template = 'table',
  blueprint = null,
  title = null,
}) {
  if (!slug || typeof slug !== 'string') {
    throw new ConsoleExportError('View slug is required (--new-view <slug>)', 'VIEWS_INVALID')
  }
  const cleanSlug = slug.trim().toLowerCase()
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(cleanSlug)) {
    throw new ConsoleExportError(
      `Invalid view slug "${cleanSlug}": must use lowercase alphanumeric characters and hyphens only.`,
      'VIEWS_INVALID',
    )
  }
  if (['explorer', 'structure', 'matrices', 'review', 'navigator'].includes(cleanSlug)) {
    throw new ConsoleExportError(`View slug "${cleanSlug}" is reserved.`, 'VIEWS_INVALID')
  }
  // Before any path is built: the blueprint name is a path segment, not free text.
  const blueprintError = await blueprintNameError(blueprint)
  if (blueprintError) throw new ConsoleExportError(blueprintError, 'VIEWS_INVALID')

  const viewTitle =
    title ||
    cleanSlug
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')

  let targetDir
  let filename
  if (blueprint) {
    const isRepo = existsSync(join(rootDir, 'iNNfo', 'specs', 'bluepriNNts'))
    targetDir = isRepo
      ? join(rootDir, 'iNNfo', 'specs', 'bluepriNNts', blueprint, 'assets')
      : join(rootDir, 'specs', 'bluepriNNts', blueprint, 'assets')
    filename = `console-view-${cleanSlug}.js`
  } else {
    targetDir = join(rootDir, 'consoles', 'views')
    filename = `${cleanSlug}.js`
  }

  const targetPath = join(targetDir, filename)
  if (existsSync(targetPath)) {
    throw new ConsoleExportError(`View file already exists at ${targetPath}`, 'VIEW_ALREADY_EXISTS')
  }

  await mkdir(targetDir, { recursive: true })

  let code
  if (template === 'kpi' || template === 'dashboard') {
    code = `/* ${blueprint ? `assets/${filename}` : `consoles/views/${filename}`} — ${inBlockComment(viewTitle)} dashboard
   Declarative dashboard view using nnUI.KpiGrid with canonical KU badges. */
registerView({
  title: '${jsSingleQuoted(viewTitle)}',
  icon: 'dashboard',
  order: 25,
  kind: 'editable',
  mount: function (ctx) {
    var doc = ctx.container.ownerDocument
    var elements = (ctx.payload && ctx.payload.model && ctx.payload.model.elements) || []

    var grid = nnUI.KpiGrid(
      {
        items: [
          { label: 'Total', value: elements.length, hint: 'Elementos en este dominio' },
        ],
      },
      { doc: doc },
    )
    ctx.container.appendChild(grid)
  },
})
`
  } else if (template === 'blank') {
    code = `/* ${blueprint ? `assets/${filename}` : `consoles/views/${filename}`} — ${inBlockComment(viewTitle)} view */
registerView({
  title: '${jsSingleQuoted(viewTitle)}',
  icon: 'layout',
  order: 50,
  kind: 'editable',
  mount: function (ctx) {
    var doc = ctx.container.ownerDocument
    var wrap = doc.createElement('div')
    wrap.className = 'empty-state'
    wrap.textContent = '${jsSingleQuoted(viewTitle)} view content.'
    ctx.container.appendChild(wrap)
  },
})
`
  } else {
    // Default: 'table'
    code = `/* ${blueprint ? `assets/${filename}` : `consoles/views/${filename}`} — ${inBlockComment(viewTitle)} table view
   Declarative table view using nnUI.DataTable with canonical KU badges. */
registerView({
  title: '${jsSingleQuoted(viewTitle)}',
  icon: 'layers',
  order: 20,
  kind: 'editable',
  mount: function (ctx) {
    var doc = ctx.container.ownerDocument
    var elements = (ctx.payload && ctx.payload.model && ctx.payload.model.elements) || []

    var table = nnUI.DataTable(
      {
        columns: [
          { key: 'name', label: 'Nombre', kind: 'element' },
          // Agrega aquí los campos de tu modelo que quieras mostrar en la tabla:
          // { key: 'mi_campo', label: 'Mi Campo', kind: 'field' },
        ],
        rows: elements,
        emptyText: 'No hay elementos para mostrar en esta vista.',
      },
      {
        doc: doc,
        onEdit: function (elementId) {
          ctx.modal.edit({ elementId: elementId })
        },
      },
    )
    ctx.container.appendChild(table)
  },
})
`
  }

  await writeFile(targetPath, code, 'utf8')
  return { targetPath, slug: cleanSlug, title: viewTitle, blueprint: Boolean(blueprint) }
}
