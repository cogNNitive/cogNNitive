#!/usr/bin/env node

/**
 * scripts/check/check-procedures-runnable.mjs
 *
 * Every shipped procedure document is well formed and runnable. Well formed is nn-core's
 * `procedureDocumentDiagnostics`: exactly one `Procedure` header with every `Step` nested
 * under it. Runnable is nn-core's `procedureGraph`, the parser the procedure runner itself
 * uses (`procedure_start`, `procedure_state`), reporting no error. A procedure that breaks
 * either (no header, a loose step, no `slug::`, a `next` to a step that is not one, two
 * starts, an unguarded loop) is listed with its file and its step, so it cannot ship broken.
 *
 * Discovery is shared with `check-procedures-version.mjs` (every `*_NN.md` directly under
 * a bluepriNNt's `procedures/` directory), narrowed to the `*_procedures_NN.md` documents
 * the runner loads. A run walks a whole document, so every document is checked whole.
 *
 * nn-core is imported from its built `dist/` (CI builds it before verify.js). The guard
 * FAILS; it never rewrites a procedure.
 *
 * Usage:
 *   node scripts/check/check-procedures-runnable.mjs          # check (default); exit 1 on failure
 *   node scripts/check/check-procedures-runnable.mjs --json   # machine-readable failures
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { discoverProcedureFiles } from './check-procedures-version.mjs'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..')
const BLUEPRINTS_ROOT = path.join(REPO_ROOT, 'iNNfo', 'specs', 'bluepriNNts')
const CORE_DIST = path.join(REPO_ROOT, 'iNNfo', 'packages', 'nn-core', 'dist', 'index.js')
const require = createRequire(import.meta.url)
const { isProcedureDocument } = /** @type {{ isProcedureDocument: (name: string) => boolean }} */ (
  require('../../skills/nn-preflight/scripts/lib/naming-contract.generated.cjs')
)

/** nn-core's parser and graph, from its built dist. */
export async function loadCore(distFile = CORE_DIST) {
  if (!fs.existsSync(distFile)) {
    throw new Error(
      `nn-core is not built (${path.relative(REPO_ROOT, distFile)} is missing): ` +
        'run `npm --workspace=@cognnitive/nn-core run build` first.',
    )
  }
  const core = await import(pathToFileURL(distFile).href)
  return {
    parseKnowledge: core.parseKnowledge,
    procedureGraph: core.procedureGraph,
    procedureDocumentDiagnostics: core.procedureDocumentDiagnostics,
  }
}

/**
 * True when a procedure document sits in a `tests/` folder: fixtures a suite copies into a
 * disposable domaiNN. They are not shipped procedures, so they are not gated as one.
 *
 * @param {string} blueprintsRoot
 * @param {string} file
 * @returns {boolean}
 */
export function isFixtureFolder(blueprintsRoot, file) {
  const rel = path.relative(blueprintsRoot, path.dirname(file)).split(path.sep).join('/')
  return rel.split('/').includes('tests')
}

/**
 * @param {{ blueprintsRoot?: string, core?: { parseKnowledge: Function, procedureGraph: Function, procedureDocumentDiagnostics: Function } }} [options]
 *   `core` is the nn-core pair from `loadCore()`; loaded from dist when omitted.
 * @returns {Promise<{ ok: boolean, checked: number, failures: Array<{target:string, step:string|null, code:string, detail:string}> }>}
 */
export async function checkProceduresRunnable({ blueprintsRoot = BLUEPRINTS_ROOT, core } = {}) {
  const { parseKnowledge, procedureGraph, procedureDocumentDiagnostics } =
    core ?? (await loadCore())
  const failures = []
  const files = discoverProcedureFiles(blueprintsRoot).filter(
    (f) => isProcedureDocument(path.basename(f)) && !isFixtureFolder(blueprintsRoot, f),
  )
  const graphs = new Map(
    files.map((file) => {
      const model = parseKnowledge(fs.readFileSync(file, 'utf8'))
      return [file, { model, graph: procedureGraph(model) }]
    }),
  )
  // The documents declaring each Procedure slug, per folder: a call names one of them
  // (issue #1502), so a slug two documents share names none.
  const slugsByFolder = new Map()
  for (const [file, { graph }] of graphs) {
    if (!graph.procedure || !graph.procedure.slug) continue
    const dir = path.dirname(file)
    if (!slugsByFolder.has(dir)) slugsByFolder.set(dir, new Map())
    const owners = slugsByFolder.get(dir)
    owners.set(graph.procedure.slug, [...(owners.get(graph.procedure.slug) ?? []), file])
  }
  // The same slugs per package (the first folder under the blueprints root): a call written
  // `<package>/<slug>` names a Procedure that package ships.
  const packageOf = (file) => path.relative(blueprintsRoot, file).split(path.sep)[0]
  const slugsByPackage = new Map()
  for (const [file, { graph }] of graphs) {
    if (!graph.procedure || !graph.procedure.slug) continue
    const pkg = packageOf(file)
    if (!slugsByPackage.has(pkg)) slugsByPackage.set(pkg, new Map())
    const owners = slugsByPackage.get(pkg)
    owners.set(graph.procedure.slug, [...(owners.get(graph.procedure.slug) ?? []), file])
  }
  for (const file of files) {
    const target = path.relative(blueprintsRoot, file).split(path.sep).join('/')
    const { model, graph } = graphs.get(file)
    for (const d of [...procedureDocumentDiagnostics(model), ...graph.diagnostics]) {
      if (d.severity !== 'error') continue
      failures.push({ target, step: d.step ?? null, code: d.code, detail: d.detail })
    }
    const folderSlugs = slugsByFolder.get(path.dirname(file)) ?? new Map()
    const ownSlug = graph.procedure?.slug
    if (ownSlug && folderSlugs.get(ownSlug).length > 1)
      failures.push({
        target,
        step: null,
        code: 'DUPLICATE_PROCEDURE_SLUG',
        detail: `Procedure slug "${ownSlug}" is declared by ${folderSlugs.get(ownSlug).length} documents of this folder; a call to it names none of them.`,
      })
    // A call names the Procedure slug of a document of the same folder, or `<package>/<slug>`
    // one that package ships; a `{slot}` call is bound by a scope, and a file name is already
    // reported by the graph.
    for (const step of Object.values(graph.steps)) {
      const call = step.call
      if (!call || /^\{[^}]+\}$/.test(call) || /\.md$/i.test(call)) continue
      const qualified = /^([^/{}\s]+)\/([^/{}\s]+)$/.exec(call)
      if (qualified) {
        const owners = slugsByPackage.get(qualified[1])
        if (!owners)
          failures.push({
            target,
            step: step.slug,
            code: 'CALL_PACKAGE_NOT_FOUND',
            detail: `Step "${step.slug}" calls "${call}", but there is no bluepriNNt package "${qualified[1]}".`,
          })
        else if (owners.get(qualified[2])?.length > 1)
          failures.push({
            target,
            step: step.slug,
            code: 'CALL_TARGET_AMBIGUOUS',
            detail: `Step "${step.slug}" calls "${call}", a Procedure slug more than one document of "${qualified[1]}" declares.`,
          })
        else if (!owners.has(qualified[2]))
          failures.push({
            target,
            step: step.slug,
            code: 'CALL_TARGET_NOT_FOUND',
            detail: `Step "${step.slug}" calls "${call}", but "${qualified[1]}" declares no Procedure "${qualified[2]}".`,
          })
        continue
      }
      if (folderSlugs.get(call)?.length > 1)
        failures.push({
          target,
          step: step.slug,
          code: 'CALL_TARGET_AMBIGUOUS',
          detail: `Step "${step.slug}" calls "${call}", a Procedure slug more than one document of this folder declares.`,
        })
      else if (!folderSlugs.has(call))
        failures.push({
          target,
          step: step.slug,
          code: 'CALL_TARGET_NOT_FOUND',
          detail: `Step "${step.slug}" calls "${call}", which is not the Procedure slug of a document of this folder.`,
        })
    }
  }
  return { ok: failures.length === 0, checked: files.length, failures }
}

// ── CLI ────────────────────────────────────────────────────────────────
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  const asJson = process.argv.includes('--json')
  let result
  try {
    result = await checkProceduresRunnable()
  } catch (err) {
    console.error(`❌ ${err.message}`)
    process.exit(1)
  }
  const { ok, checked, failures } = result

  if (asJson) {
    console.log(JSON.stringify({ ok, checked, failures }, null, 2))
  } else if (ok) {
    console.log(`✅ ${checked} shipped procedure document(s) are well formed and runnable.`)
  } else {
    console.error('❌ Unrunnable shipped procedures:')
    for (const f of failures) {
      console.error(`  - ${f.target}${f.step ? ` (step ${f.step})` : ''} [${f.code}] ${f.detail}`)
    }
    console.error(
      '\nA procedure document holds one `## NN Procedure:` header with every step nested',
    )
    console.error('under it as `### NN Step:`; every step carries `slug::`, `next::` names `@slug`')
    console.error(
      'addresses of steps of the same document, there is one start, and no unguarded loop.',
    )
  }

  process.exit(ok ? 0 : 1)
}
