#!/usr/bin/env node
/**
 * scripts/export-console.mjs — `nn export`
 *
 * Unified console artifact export (backlog: feature/console-artifact-export-cli).
 *
 * Scans a workspace for iNNfo Level-3 models and compiles ONE self-contained
 * console (bundle, CSS, views and JSON slots inlined) against the canonical
 * console shell (`iNNfo/specs/bluepriNNts/console/artifact_shell.html`), filling
 * the `nn-config` / `nn-schema` / `nn-model` slots from a direct model
 * scan (no runtime dependency on nn-core, whose raw `dist/` barrel is not
 * ESM-importable). There is no per-model console: every console is the domain
 * console, optionally scoped to a model subset or a single view.
 *
 * Usage:
 *   node scripts/export-console.mjs <workspaceRoot> --status
 *   node scripts/export-console.mjs <workspaceRoot> --tree
 *   node scripts/export-console.mjs <workspaceRoot> --list
 *   node scripts/export-console.mjs <workspaceRoot> --domain [--no-open]
 *   node scripts/export-console.mjs <workspaceRoot> --all [--no-open]
 *   node scripts/export-console.mjs <workspaceRoot> --stale [--no-open]
 *   node scripts/export-console.mjs <workspaceRoot> --filter <pattern> [--no-open]
 *   node scripts/export-console.mjs <workspaceRoot> <ModelNameSubstring> [--no-open]
 *
 * Output (single writer `writeConsole`, shared with the MCP):
 *   `--domain` (no selection) writes ONE fixed-name file at the domain root:
 *   <workspaceRoot>/domaiNN_console.html.
 *   A selection (`<ModelName>`, `--filter`, `--all`, `--stale`) writes ONE stable file
 *   <workspaceRoot>/artifacts/<scope>_console/<scope>_console.html; the scope key is
 *   the single model's stem or `<firstStem>-plus<N-1>-<hash6>`.
 *   Both are replaced through a temporary file and a rename, and only when their
 *   bytes move. A lone `--view` still writes a write-once family under
 *   `artifacts/<view>_view/` (or `artifacts/<view>-<scope>_view/`).
 * The domain console also carries an `nn-origin` slot naming the copy that exported it (root,
 * worktree kind, branch, HEAD, uncommitted count); `--no-origin` omits it, and artifact and
 * `--view` consoles never carry it.
 * After a write the console is opened in a browser (detached) unless `--no-open`.
 *
 * Importing this module has no side effect: the CLI runs only as the entry point.
 */

import { writeFile, mkdir } from 'node:fs/promises'
import { existsSync, realpathSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ConsoleExportError, ensureAssets, payloadHelper } from './console-export-assets.mjs'
import { createProcessWriter, createBufferedWriter } from './console-export-output.mjs'
import { loadModels } from './console-export-scan.mjs'
import {
  statusConsoles,
  inspectModelStatus,
  inspectDomainConsole,
  renderTree,
  domainConsoleStaleness,
} from './console-export-status.mjs'
import { writeConsole } from './console-export-write.mjs'
import {
  blueprintNameError,
  jsSingleQuoted,
  VIEW_TEMPLATES,
  scaffoldConsoleView,
} from './console-export-scaffold.mjs'

export { ConsoleExportError } from './console-export-assets.mjs'
export {
  coreBlueprintOf,
  procedureOriginOf,
  isPackageScopeEntry,
  packageBlueprintsOf,
} from './console-export-scan.mjs'
export {
  CONSOLE_MODEL_SLOT_TYPE,
  encodeConsoleModel,
  decodeConsoleModelText,
  readConsoleModel,
  domainIdSourcePath,
  CONSOLE_SECRET_FILE,
  consoleSecretOf,
  consoleRuntimeNonceOf,
  consoleOriginOf,
  originOfHtml,
} from './console-export-page.mjs'
export { openCommandFor, openCooldownMs } from './console-export-open.mjs'
export {
  captureTemplateOf,
  collectProcedureRuns,
  addRunDerivedFields,
  attachProcedureSlotBindings,
  domainProcedureEntries,
  slotDeclarationsOf,
} from './console-export-runs.mjs'
export { embedUserAvatars, embedRunArtifacts } from './console-export-embeds.mjs'
export { collectWorkspaceFiles } from './console-export-files.mjs'
export { writeFileAtomic, writeConsole } from './console-export-write.mjs'
export { scaffoldConsoleView } from './console-export-scaffold.mjs'

/**
 * Every flag the CLI accepts, spelled the way the usage line shows it. The usage line
 * and the unknown-flag error both read this list, so a flag cannot be accepted without
 * being announced. A bare positional is never a flag error: it is the workspace root or
 * a model-name substring.
 */
const CLI_FLAGS = [
  '--list',
  '--status',
  '--tree',
  '--all',
  '--stale',
  '--domain',
  '--view <id>',
  '--new-view <slug>',
  '--new-sheet <slug>',
  '--concept <name>',
  '--template <table|kpi|dashboard|blank>',
  '--blueprint <name>',
  '--title <text>',
  '--filter <pattern>',
  '--no-open',
  '--no-files',
  '--no-origin',
]

const KNOWN_FLAG_NAMES = CLI_FLAGS.map((flag) => flag.split(' ')[0])

const USAGE =
  `Usage: node scripts/export-console.mjs <workspaceRoot> ` +
  `${CLI_FLAGS.map((flag) => `[${flag}]`).join(' ')} [<ModelName>]`

/** Flags that take the next token as their value. */
const VALUE_FLAGS = new Set([
  '--view',
  '--new-view',
  '--new-sheet',
  '--concept',
  '--template',
  '--blueprint',
  '--title',
  '--filter',
])

function parseArgs(argv) {
  const args = {
    root: null,
    list: false,
    status: false,
    tree: false,
    all: false,
    stale: false,
    domain: false,
    view: null,
    newView: null,
    newSheet: null,
    concept: null,
    template: 'table',
    blueprint: null,
    title: null,
    filter: null,
    model: null,
    open: true,
    files: true,
    origin: true,
    errors: [],
  }
  const slice = argv.slice(2)
  for (let i = 0; i < slice.length; i++) {
    const a = slice[i]
    if (VALUE_FLAGS.has(a)) {
      const value = slice[i + 1]
      // A value never starts with "-": a flag there means this one lost its value, and
      // swallowing it would run the command with a default instead of refusing.
      if (value === undefined || value.startsWith('-')) {
        args.errors.push(a === '--view' ? '--view needs a view id.' : `${a} needs a value.`)
        continue
      }
      i += 1
      if (a === '--view') args.view = value
      else if (a === '--new-view') args.newView = value
      else if (a === '--new-sheet') args.newSheet = value
      else if (a === '--concept') args.concept = value
      else if (a === '--template') args.template = value
      else if (a === '--blueprint') args.blueprint = value
      else if (a === '--title') args.title = value
      else args.filter = value
    } else if (a === '--list') {
      args.list = true
    } else if (a === '--status') {
      args.status = true
    } else if (a === '--tree') {
      args.tree = true
    } else if (a === '--all') {
      args.all = true
    } else if (a === '--stale') {
      args.stale = true
    } else if (a === '--domain') {
      args.domain = true
    } else if (a === '--no-open') {
      args.open = false
    } else if (a === '--no-files') {
      args.files = false
    } else if (a === '--no-origin') {
      args.origin = false
    } else if (a.startsWith('-')) {
      // Only flag-shaped tokens are refused: a bare word is still the root or a model.
      args.errors.push(`unknown option "${a}". Accepted flags: ${KNOWN_FLAG_NAMES.join(', ')}.`)
    } else if (args.root === null) {
      args.root = a
    } else {
      args.model = a
    }
  }
  return args
}

/**
 * The CLI/worker body, without any `process.exit`. Resolves to
 * `{ exitCode, writtenFiles }`; throws `ConsoleExportError` for asset/model failures.
 * `argv` is the argument list after the script name (design D4 / console-export-cli spec).
 * Every line it prints goes through `options.out`, the export's writer
 * (`createProcessWriter`): the process writer by default, a buffered one when
 * `runExportConsole` calls it.
 * @param {string[]} argv
 * @param {{ open?: boolean, launcher?: Function, out?: { out: (line: string) => void, err: (line: string) => void, warn: (message: string) => void } }} [options]
 */
async function runMain(argv, options = {}) {
  const out = options.out ?? createProcessWriter()
  const args = parseArgs(['node', 'export-console.mjs', ...argv])
  if (options.launcher !== undefined) args.launcher = options.launcher
  if (typeof options.open === 'boolean') args.open = options.open
  if (args.errors.length > 0) {
    for (const message of args.errors) out.err(`Error: ${message}`)
    out.err(USAGE)
    return { exitCode: 2, writtenFiles: [] }
  }
  if (!args.root) {
    out.err(USAGE)
    return { exitCode: 2, writtenFiles: [] }
  }
  const root = resolve(args.root)

  if (args.newSheet) {
    if (args.newView || !args.concept || !args.concept.trim()) {
      out.err('Error: --new-sheet requires --concept and cannot be combined with --new-view.')
      return { exitCode: 2, writtenFiles: [] }
    }
    const slug = args.newSheet.trim().toLowerCase()
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug === 'generic') {
      throw new ConsoleExportError('Invalid or reserved sheet slug.', 'SHEETS_INVALID')
    }
    const blueprintError = await blueprintNameError(args.blueprint)
    if (blueprintError) throw new ConsoleExportError(blueprintError, 'SHEETS_INVALID')
    const targetDir = args.blueprint
      ? join(
          root,
          existsSync(join(root, 'iNNfo', 'specs', 'bluepriNNts')) ? 'iNNfo' : '',
          'specs',
          'bluepriNNts',
          args.blueprint,
          'assets',
        )
      : join(root, 'consoles', 'sheets')
    const targetPath = join(targetDir, args.blueprint ? `console-sheet-${slug}.js` : `${slug}.js`)
    if (existsSync(targetPath))
      throw new ConsoleExportError(
        `Sheet file already exists at ${targetPath}`,
        'SHEET_ALREADY_EXISTS',
      )
    const title =
      args.title ||
      slug
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')
    const code = `registerSheet({\n  title: '${jsSingleQuoted(title)}',\n  unit: 'element',\n  concept: '${jsSingleQuoted(args.concept.trim())}',\n  order: 50,\n  mount: function (ctx) {\n    var message = ctx.doc.createElement('p')\n    message.textContent = 'Add the ${jsSingleQuoted(title)} presentation here.'\n    ctx.container.appendChild(message)\n  },\n})\n`
    await mkdir(targetDir, { recursive: true })
    await writeFile(targetPath, code, { encoding: 'utf8', flag: 'wx' })
    out.out(`Created console sheet "${title}" (${slug}):\n  ${targetPath}`)
    return { exitCode: 0, writtenFiles: [targetPath] }
  }

  if (args.newView) {
    const template = VIEW_TEMPLATES.find((t) => t === args.template)
    if (!template) {
      out.err(
        `Error: unknown --template "${args.template}" (expected ${VIEW_TEMPLATES.join(' | ')}).`,
      )
      return { exitCode: 2, writtenFiles: [] }
    }
    const blueprintError = await blueprintNameError(args.blueprint)
    if (blueprintError) {
      out.err(`Error: ${blueprintError}`)
      out.err(USAGE)
      return { exitCode: 2, writtenFiles: [] }
    }
    const created = await scaffoldConsoleView({
      rootDir: root,
      slug: args.newView,
      template,
      blueprint: args.blueprint,
      title: args.title,
    })
    out.out(`Created console view "${created.title}" (${created.slug}):\n  ${created.targetPath}`)
    out.out(
      `To compile the console with this view, run:\n  node scripts/export-console.mjs ${relative(process.cwd(), root) || '.'} --domain`,
    )
    return { exitCode: 0, writtenFiles: [created.targetPath] }
  }
  if (args.view && args.domain) {
    out.err('Error: --view and --domain are mutually exclusive.')
    return { exitCode: 2, writtenFiles: [] }
  }
  const hasSelection = Boolean(args.all || args.stale || args.filter || args.model)
  if (args.domain && hasSelection) {
    out.err(
      'Error: --domain exports the whole domaiNN and cannot select models; drop the model name, --filter, --all or --stale.',
    )
    return { exitCode: 2, writtenFiles: [] }
  }
  await ensureAssets()
  const models = await loadModels(root, out.warn)

  const consoles = await statusConsoles(root)

  if (args.status) {
    out.out(`Status (${models.length} model(s)):`)
    for (const m of models) {
      const rel = relative(root, m.filePath).replace(/\\/g, '/')
      const info = await inspectModelStatus(m, root, consoles)
      out.out(`  ${rel} [${info.status}]`)
    }
    out.out(
      `Domain console: ${payloadHelper.consoleOutputPath('domain')} [${await inspectDomainConsole(models, root)}]`,
    )
    return { exitCode: 0, writtenFiles: [] }
  }

  if (args.tree) {
    await renderTree(models, root, consoles, out.out)
    return { exitCode: 0, writtenFiles: [] }
  }

  if (args.list) {
    out.out('Models:')
    for (const m of models) out.out(`  ${relative(root, m.filePath).replace(/\\/g, '/')}`)
    out.out(`(${models.length} models)`)
    return { exitCode: 0, writtenFiles: [] }
  }

  let candidateModels = models

  if (args.filter) {
    candidateModels = candidateModels.filter(
      (m) =>
        m.name.toLowerCase().includes(args.filter.toLowerCase()) ||
        m.filePath.toLowerCase().includes(args.filter.toLowerCase()),
    )
  }

  if (args.model) {
    candidateModels = candidateModels.filter(
      (m) =>
        m.name.toLowerCase().includes(args.model.toLowerCase()) ||
        m.filePath.toLowerCase().includes(args.model.toLowerCase()),
    )
  }

  // A view or stylesheet edit leaves every model entry fresh while the console still inlines
  // the old assets, so `--stale` has to ask about the console itself. Its only repair is a
  // full export: a scoped console would leave the domain page stale.
  const staleAssets = Boolean(
    args.stale &&
    !args.filter &&
    !args.model &&
    !args.view &&
    (await domainConsoleStaleness(models, root)) === 'assets',
  )

  // No scope option narrows the model set: --domain and a lone --view cover the
  // whole domaiNN. Any selection (a model name, --filter, --all, --stale) only
  // narrows candidateModels and produces ONE scoped console over the selected set,
  // unless the console's own assets are what changed.
  const wholeDomain = args.domain || (args.view && !hasSelection) || staleAssets

  let selected = []
  if (hasSelection) {
    if (args.stale) {
      for (const m of candidateModels) {
        if ((await inspectModelStatus(m, root, consoles)).status !== 'fresh') selected.push(m)
      }
      if (selected.length === 0 && !staleAssets) {
        out.out('All models are fresh. Nothing to export.')
        return { exitCode: 0, writtenFiles: [] }
      }
    } else {
      selected = candidateModels
    }
  }

  if (!wholeDomain && selected.length === 0) {
    out.err(
      'No models selected. Use --all, --stale, --domain, --filter <pattern>, or pass a model name/id substring.',
    )
    return { exitCode: 1, writtenFiles: [] }
  }

  const result = await writeConsole({
    rootDir: root,
    scope: wholeDomain ? 'domain' : { selected },
    view: args.view,
    open: args.open,
    launcher: args.launcher,
    files: args.files,
    origin: args.origin,
    models,
    log: out.out,
    warn: out.warn,
  })
  const written = result.status === 'written' ? 1 : 0
  const unchanged = result.status === 'unchanged' ? 1 : 0
  if ('openError' in result && result.openError) {
    out.warn(`could not open the console: ${result.openError}`)
  }
  out.out(
    `Exported ${written} console artifact(s)${unchanged > 0 ? ` (${unchanged} unchanged)` : ''}.`,
  )
  return { exitCode: 0, writtenFiles: result.status === 'written' ? [result.path] : [] }
}

/**
 * Programmatic, in-process console export entry point: runs the CLI body with its
 * output written to a buffer instead of this process's stdout/stderr, and never calls
 * `process.exit`. It passes a buffered writer to the body, so `console` and
 * `process.stdout`/`process.stderr` are left exactly as the caller bound them, and two
 * exports running in one process never receive each other's lines.
 * @param {string[]} [argv] - args after the script name, e.g. `[root, '--no-open']`.
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, open?: boolean, launcher?: Function }} [options]
 * @returns {Promise<{ exitCode: number, code: number, stdout: string, stderr: string, writtenFiles: string[] }>}
 */
export async function runExportConsole(argv = [], options = {}) {
  const capture = createBufferedWriter()
  try {
    const result = await runMain(argv, { ...options, out: capture })
    const { stdout, stderr } = capture.read()
    return {
      exitCode: result.exitCode,
      code: result.exitCode,
      stdout,
      stderr,
      writtenFiles: result.writtenFiles,
    }
  } catch (err) {
    capture.writeStderr(
      err instanceof ConsoleExportError
        ? `Error: ${err.message}\n`
        : `${err && err.stack ? err.stack : err}\n`,
    )
    const { stdout, stderr } = capture.read()
    return { exitCode: 1, code: 1, stdout, stderr, writtenFiles: [] }
  }
}

/** True when this module is the process entry point, so importing it never runs the CLI. */
function isEntryPoint() {
  if (!process.argv[1]) return false
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isEntryPoint()) {
  runMain(process.argv.slice(2)).then(
    ({ exitCode }) => process.exit(exitCode),
    (err) => {
      if (err instanceof ConsoleExportError) console.error(`Error: ${err.message}`)
      else console.error(err)
      process.exit(1)
    },
  )
}
