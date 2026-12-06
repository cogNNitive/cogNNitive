#!/usr/bin/env node
/**
 * The pull-request gate of a bluepriNNt distribution repository (plan F5).
 *
 *   node scripts/blueprint-repo-verify.mjs --repo <cogNNitive_blueprints checkout> --base <ref>
 *     [--showcase <domaiNN path inside the repo>]
 *
 * 1. Repository rules (scripts/lib/blueprint-repo-check.js): every archive matches its index
 *    digest, a changed package names itself in versions.json, a published version is immutable.
 * 2. With --showcase, for the packages the PR changed: install the newest archive into a scratch
 *    store, hydrate it into a scratch copy of the showcase, run check_domain with an EMPTY global
 *    store (the showcase must stay self-contained) and regenerate its console.
 * Exits 1 when any rule fails or check_domain reports an error.
 */
import { createRequire } from 'node:module'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'

const require = createRequire(import.meta.url)
const { verifyRepo } = require('./lib/blueprint-repo-check.js')

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SKILLS_MANAGER = join(ROOT, 'skills', 'nn-skills-lifecycle', 'scripts', 'skills-manager.js')
const BUNDLE = pathToFileURL(
  join(ROOT, 'iNNfo', 'packages', 'nn-mcp', 'bin', 'nn-mcp.bundle.js'),
).href

const { values } = parseArgs({
  options: {
    repo: { type: 'string' },
    base: { type: 'string' },
    showcase: { type: 'string' },
  },
})
if (!values.repo || !values.base) {
  console.error(
    'usage: node scripts/blueprint-repo-verify.mjs --repo <dir> --base <ref> [--showcase <path>]',
  )
  process.exit(2)
}
const repo = resolve(values.repo)

/** Run one nn-mcp tool in its own process, so each call sees only the global store it is given. */
function runTool(tool, args, globalDir) {
  const code = `const m = await import(${JSON.stringify(BUNDLE)}); const r = await m.dispatchTool(${JSON.stringify(tool)}, ${JSON.stringify(args)}); process.stdout.write(r.content[0].text)`
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, INNFO_GLOBAL_DIR: globalDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return JSON.parse(out)
}

/** Every diagnostic object (`code` + `severity`) anywhere in a tool result. */
function diagnostics(value, found = []) {
  if (Array.isArray(value)) value.forEach((v) => diagnostics(v, found))
  else if (value && typeof value === 'object') {
    if (typeof value.code === 'string' && typeof value.severity === 'string') found.push(value)
    Object.values(value).forEach((v) => diagnostics(v, found))
  }
  return found
}

const newest = (index) =>
  [...(index.versions ?? [])].sort((a, b) => {
    const ka = (a.version.match(/\d+/g) ?? []).map(Number)
    const kb = (b.version.match(/\d+/g) ?? []).map(Number)
    for (let i = 0; i < Math.max(ka.length, kb.length); i++)
      if ((kb[i] ?? 0) !== (ka[i] ?? 0)) return (kb[i] ?? 0) - (ka[i] ?? 0)
    return 0
  })[0]

const { errors, changed } = verifyRepo(repo, { baseRef: values.base })
for (const e of errors) console.error(`::error::${e}`)
console.log(
  `repository rules: ${errors.length} violation(s); changed packages: ${changed.join(', ') || 'none'}`,
)
let failed = errors.length > 0

if (!failed && values.showcase && changed.length > 0) {
  const scratch = mkdtempSync(join(tmpdir(), 'bp-showcase-'))
  try {
    const store = join(scratch, 'store')
    const empty = join(scratch, 'empty')
    const domain = join(scratch, 'showcase')
    mkdirSync(empty, { recursive: true })
    cpSync(resolve(repo, values.showcase), domain, { recursive: true })

    for (const name of changed) {
      const entry = newest(JSON.parse(readFileSync(join(repo, name, 'versions.json'), 'utf8')))
      execFileSync(
        process.execPath,
        [
          SKILLS_MANAGER,
          'install',
          '--blueprint-file',
          join(repo, name, entry.file),
          '--blueprints-dir',
          store,
          '--skills-dir',
          join(scratch, 'skills'),
          '--state',
          join(scratch, 'state.json'),
          '--replace',
        ],
        { stdio: 'inherit' },
      )
      const hydrated = runTool('hydrate_blueprint', { domain, blueprint_name: name }, store)
      console.log(`hydrate ${name}: ${hydrated.message ?? JSON.stringify(hydrated)}`)
      if (hydrated.success === false) failed = true
    }

    const report = runTool('check_domain', { domain, offline: true }, empty)
    const found = diagnostics(report)
    const counts = {}
    for (const d of found)
      counts[`${d.severity} ${d.code}`] = (counts[`${d.severity} ${d.code}`] ?? 0) + 1
    console.log(`check_domain (empty store): ${JSON.stringify(counts)}`)
    for (const d of found.filter((d) => d.severity === 'error'))
      console.error(`::error::check_domain ${d.code}: ${d.message ?? ''}`)
    if (found.some((d) => d.severity === 'error')) failed = true

    runTool('regenerate_console', { domain }, empty)
    if (!existsSync(join(domain, 'domaiNN_console.html'))) {
      console.error('::error::regenerate_console wrote no domaiNN_console.html')
      failed = true
    } else console.log('console regenerated')
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

process.exit(failed ? 1 : 0)
