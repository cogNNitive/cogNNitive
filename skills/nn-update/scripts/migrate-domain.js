#!/usr/bin/env node

/**
 * skills/nn-update/scripts/migrate-domain.js
 *
 * Domain utility CLI for iNNfo domains. There is no in-place migration of an old domain:
 * an old or broken domain is migrated by creating a NEW domain and importing the old one
 * as a Source.
 *
 * Modes:
 *   --freeze-slugs [--apply]                 freeze the element slugs of every Level 3 model
 *   --procedure-calls [--apply]              rewrite each `call:: <file>_NN.md` to the called
 *                                            document's Procedure slug (procedures V_0-10-0)
 *   --procedure-branches [--apply]           rewrite the retired `condition::` of every procedure
 *                                            document to a labelled `next::` on the branching step
 *                                            (outcome guards), an `input::` (artifact guards) or a
 *                                            body sentence (prose), procedures V_0-12-0
 *   --import-as-source --new-domain-dir <d>  scaffold a new domaiNN (planDomainScaffold, the same
 *                                            plan as the MCP init_domain tool) and import the old
 *                                            tree under sources/import/<old-domain-folder>/
 */

const fs = require('node:fs')
const path = require('node:path')
const { migrateProcedureText } = require('./lib/procedure-branches.js')

// Bundled core primitives (scripts/build-preflight-primitives.mjs), so the skill runs
// from an installed ~/.agents/skills/nn-update without the iNNfo/ source tree.
async function loadInnfoCore() {
  return require('./lib/nn-core.generated.cjs')
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag)
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : null
}

/**
 * Creates the NEW domaiNN from the shared `planDomainScaffold` plan (the same plan the
 * MCP `init_domain` tool writes) and imports the old domain tree into
 * `sources/import/<old-domain-folder>/`, the canonical raw-import location. The old tree
 * is never touched. Migrating its content is the agent's job: `add_model` /
 * `add_element` changes whose `evidence` cites the imported files, proposed with
 * `propose_changeset` and applied after review.
 */
async function runImportAsSource(legacyDir, newDomainDir, options = {}) {
  const srcDir = path.resolve(legacyDir)
  const targetDir = path.resolve(newDomainDir)

  if (!fs.existsSync(srcDir) || !fs.statSync(srcDir).isDirectory()) {
    throw new Error(`Source legacy domain directory not found: ${srcDir}`)
  }

  // The copy walks the old tree, so a target inside it would copy itself forever.
  const rel = path.relative(srcDir, targetDir)
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
    throw new Error(`The new domain directory must not be inside the old domain: ${targetDir}`)
  }

  if (fs.existsSync(targetDir) && fs.readdirSync(targetDir).length > 0) {
    throw new Error(`Target directory is not empty: ${targetDir}`)
  }

  const { planDomainScaffold } = await loadInnfoCore()
  const plan = planDomainScaffold({
    name: options.name || path.basename(targetDir),
    ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}),
  })

  fs.mkdirSync(targetDir, { recursive: true })
  for (const dir of plan.dirs) fs.mkdirSync(path.join(targetDir, dir), { recursive: true })
  for (const file of plan.files) {
    const target = path.join(targetDir, file.path)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(`${target}.tmp`, file.content, 'utf-8')
    fs.renameSync(`${target}.tmp`, target)
  }

  // Copy the old domain tree byte-identically under sources/import/<old-domain-folder>.
  // Only version control and installed dependencies are left out.
  function copyTree(src, dest) {
    const entries = fs.readdirSync(src, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue
      const srcFull = path.join(src, entry.name)
      const destFull = path.join(dest, entry.name)
      if (entry.isDirectory()) {
        fs.mkdirSync(destFull, { recursive: true })
        copyTree(srcFull, destFull)
      } else if (entry.isFile()) {
        fs.copyFileSync(srcFull, destFull)
      }
    }
  }

  const importDir = path.join(targetDir, 'sources', 'import', path.basename(srcDir))
  fs.mkdirSync(importDir, { recursive: true })
  copyTree(srcDir, importDir)

  console.log('════════════════════════════════════════════════════════════')
  console.log('           Import Legacy Domain as Read-Only Source         ')
  console.log('════════════════════════════════════════════════════════════')
  console.log(`New Canonical domaiNN created at: ${targetDir}`)
  console.log(`Legacy domain imported into:      ${importDir}`)
  console.log('Every file was copied except .git and node_modules.\n')
  console.log('Your legacy files remain unchanged as an archival source.')
  console.log('Next: derive add_model / add_element changes that cite the import through evidence,')
  console.log('propose them with propose_changeset, review the console, then apply_change.')
}

/**
 * Scans a domain directory for Level 3 models and freezes any unfrozen element slugs.
 *
 * @param {string} domainDir
 * @param {{ dryRun?: boolean }} [options]
 * @returns {Promise<{ scanned: number, modified: number, frozenModels: Array<{ file: string, frozenCount: number, slugs: string[] }> }>}
 */
async function freezeDomainSlugs(domainDir, options = {}) {
  const dryRun = options.dryRun === true
  const { parseKnowledge, serializeKnowledge, freeze_slugs } = await loadInnfoCore()
  const ws = path.resolve(domainDir)
  const candidateDirs = [path.join(ws, 'kNNowledge'), path.join(ws, 'models'), ws]

  const markdownFiles = new Set()
  for (const d of candidateDirs) {
    if (fs.existsSync(d) && fs.statSync(d).isDirectory()) {
      const entries = fs.readdirSync(d, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith('.md')) {
          if (
            d === ws &&
            (entry.name.startsWith('domaiNN_') || entry.name.startsWith('workspace_'))
          ) {
            continue
          }
          markdownFiles.add(path.join(d, entry.name))
        }
      }
    }
  }

  let scanned = 0
  let modified = 0
  const frozenModels = []

  for (const file of markdownFiles) {
    const rel = path.relative(ws, file).replace(/\\/g, '/')
    let content
    try {
      content = fs.readFileSync(file, 'utf-8')
    } catch {
      continue
    }

    let parsed
    try {
      parsed = parseKnowledge(content)
    } catch {
      continue
    }

    const fm = parsed.frontmatter || {}
    const isLevel3 = fm.level === 3 || fm.role === 'knowledge' || Boolean(fm.parent_spec)
    if (!isLevel3) continue

    scanned++
    let unfrozenCount = 0
    for (const [, elements] of parsed.elements.entries()) {
      for (const el of elements) {
        if (!el.slugExplicit) {
          unfrozenCount++
        }
      }
    }

    if (unfrozenCount > 0) {
      freeze_slugs(parsed)
      const frozenSlugs = []
      for (const [, elements] of parsed.elements.entries()) {
        for (const el of elements) {
          if (el.slug) frozenSlugs.push(el.slug)
        }
      }
      modified++
      frozenModels.push({ file: rel, frozenCount: unfrozenCount, slugs: frozenSlugs })
      if (!dryRun) {
        const serialized = serializeKnowledge(parsed)
        fs.writeFileSync(file, serialized, 'utf-8')
      }
    }
  }

  return { scanned, modified, frozenModels }
}

/** The slug of the first Procedure element of a procedure document's text, or null. */
function procedureSlugOf(text) {
  const header = /^## NN Procedure:.*$/m.exec(text)
  if (!header) return null
  const rest = text.slice(header.index + header[0].length)
  const end = rest.search(/^#{1,3} NN /m)
  const block = end === -1 ? rest : rest.slice(0, end)
  const slug = /^slug::[ \t]*(\S+)[ \t]*$/m.exec(block)
  return slug ? slug[1] : null
}

/**
 * Rewrites every `call:: <file>_NN.md` of the domaiNN's own documents to the Procedure slug
 * of the called document of the same folder (procedures V_0-10-0, issue #1502). The edit is
 * line-level, so every other byte of the document stays as written. Hydrated packages under
 * `specs/` are refreshed by hydration and imported sources are never edited. A call whose
 * target is missing or declares no Procedure slug is reported and left untouched, and so is
 * a call whose slug another document of the same folder also declares: the slug would not
 * name one procedure.
 *
 * @param {string} domainDir
 * @param {{ dryRun?: boolean }} [options]
 */
async function rewriteProcedureCalls(domainDir, options = {}) {
  const dryRun = options.dryRun === true
  const ws = path.resolve(domainDir)
  const skip = new Set(['specs', 'sources', 'node_modules'])
  const files = []
  const walk = (dir, top) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const abs = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (top && skip.has(entry.name)) continue
        walk(abs, false)
      } else if (entry.isFile() && entry.name.endsWith('.md')) files.push(abs)
    }
  }
  walk(ws, true)

  // How many documents of each folder declare each Procedure slug.
  const slugCounts = new Map()
  for (const file of files) {
    const slug = procedureSlugOf(fs.readFileSync(file, 'utf-8'))
    if (!slug) continue
    const key = `${path.dirname(file)}\0${slug}`
    slugCounts.set(key, (slugCounts.get(key) ?? 0) + 1)
  }

  const rewritten = []
  const unresolved = []
  for (const file of files.sort()) {
    const rel = path.relative(ws, file).replace(/\\/g, '/')
    const text = fs.readFileSync(file, 'utf-8')
    const changes = []
    const next = text.replace(/^call::[ \t]*(\S+\.md)[ \t]*$/gm, (line, target) => {
      const targetFile = path.join(path.dirname(file), target)
      const slug = fs.existsSync(targetFile)
        ? procedureSlugOf(fs.readFileSync(targetFile, 'utf-8'))
        : null
      if (!slug) {
        unresolved.push({ file: rel, call: target, reason: 'missing' })
        return line
      }
      if ((slugCounts.get(`${path.dirname(targetFile)}\0${slug}`) ?? 0) > 1) {
        unresolved.push({ file: rel, call: target, reason: 'ambiguous', slug })
        return line
      }
      changes.push({ from: target, to: slug })
      return `call:: ${slug}`
    })
    if (changes.length === 0) continue
    rewritten.push({ file: rel, calls: changes })
    if (!dryRun) fs.writeFileSync(file, next, 'utf-8')
  }
  return { scanned: files.length, rewritten, unresolved }
}

/**
 * Rewrites standalone procedure documents from retired `Work` steps and `work-*` matrices
 * to `Step` and `step-*` matrices (issue #1535). Only edits non-ignored workspace procedure
 * documents (`*_procedures_NN.md`), leaving `specs/`, `sources/`, `runs/`, and `executions/`
 * untouched.
 *
 * @param {string} domainDir
 * @param {{ dryRun?: boolean }} [options]
 */
async function rewriteProcedureSteps(domainDir, options = {}) {
  const dryRun = options.dryRun === true
  const ws = path.resolve(domainDir)
  const skip = new Set(['specs', 'sources', 'runs', 'executions', 'node_modules'])
  const files = []
  const walk = (dir, top) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const abs = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (top && skip.has(entry.name)) continue
        walk(abs, false)
      } else if (entry.isFile() && entry.name.endsWith('_procedures_NN.md')) {
        files.push(abs)
      }
    }
  }
  walk(ws, true)

  const rewritten = []
  for (const file of files.sort()) {
    const rel = path.relative(ws, file).replace(/\\/g, '/')
    const text = fs.readFileSync(file, 'utf-8')
    const edits = []
    let next = text.replace(/^(#{1,6}) NN Work(:|\b)/gm, (line, hashes, suffix) => {
      const updated = `${hashes} NN Step${suffix}`
      edits.push({ from: line, to: updated })
      return updated
    })
    next = next.replace(/^# NN matrices:[ \t]*.*$/gm, (line) =>
      line.replace(/\bwork-(roles|tools|artifacts)\b/g, (m, kind) => {
        const updated = `step-${kind}`
        edits.push({ from: m, to: updated })
        return updated
      }),
    )
    next = next.replace(/\bwork-(roles|tools|artifacts) matrix\b/g, (m, kind) => {
      const updated = `step-${kind} matrix`
      edits.push({ from: m, to: updated })
      return updated
    })
    if (edits.length === 0 || next === text) continue
    rewritten.push({ file: rel, edits })
    if (!dryRun) fs.writeFileSync(file, next, 'utf-8')
  }
  return { scanned: files.length, rewritten }
}

/**
 * Rewrites the retired `condition::` line of the domaiNN's own procedure documents (see
 * `lib/procedure-branches.js`). Hydrated packages under `specs/`, imported `sources/`, `runs/` and
 * `executions/` are never edited; a condition the rewrite cannot place is reported and its line
 * removed only when it moved somewhere.
 *
 * @param {string} domainDir
 * @param {{ dryRun?: boolean }} [options]
 */
async function rewriteProcedureBranches(domainDir, options = {}) {
  const dryRun = options.dryRun === true
  const ws = path.resolve(domainDir)
  const skip = new Set(['specs', 'sources', 'runs', 'executions', 'node_modules'])
  const files = []
  const walk = (dir, top) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const abs = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (top && skip.has(entry.name)) continue
        walk(abs, false)
      } else if (entry.isFile() && entry.name.endsWith('_procedures_NN.md')) files.push(abs)
    }
  }
  walk(ws, true)

  const rewritten = []
  for (const file of files.sort()) {
    const rel = path.relative(ws, file).replace(/\\/g, '/')
    const text = fs.readFileSync(file, 'utf-8')
    if (!/^condition::/m.test(text)) continue
    const result = migrateProcedureText(text)
    if (result.text === text) continue
    const { text: next, ...report } = result
    rewritten.push({ file: rel, ...report })
    if (!dryRun) fs.writeFileSync(file, next, 'utf-8')
  }
  return { scanned: files.length, rewritten }
}

const USAGE =
  'Usage: node migrate-domain.js --domain-dir <dir> (--freeze-slugs [--apply] [--json] | --procedure-calls [--apply] [--json] | --procedure-steps [--apply] [--json] | --procedure-branches [--apply] [--json] | --import-as-source --new-domain-dir <dir> [--name <title>] [--workspace-id <id>])'

/** Every option the CLI accepts; anything else starting with "--" is rejected. */
const OPTIONS_WITH_VALUE = new Set([
  '--domain-dir',
  '--workspace-dir',
  '--new-domain-dir',
  '--name',
  '--workspace-id',
])
const OPTIONS_FLAG = new Set([
  '--freeze-slugs',
  '--procedure-calls',
  '--procedure-steps',
  '--procedure-branches',
  '--import-as-source',
  '--json',
])

/**
 * Returns the first unknown option in `argv`, or null. `--apply` is only valid with
 * `--freeze-slugs`, `--procedure-calls`, or `--procedure-steps` (the write switch of those modes).
 *
 * @param {string[]} argv
 * @returns {string | null}
 */
function findUnknownOption(argv) {
  const isFreeze =
    argv.includes('--freeze-slugs') ||
    argv.includes('--procedure-calls') ||
    argv.includes('--procedure-steps') ||
    argv.includes('--procedure-branches')
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg.startsWith('--')) continue
    if (OPTIONS_WITH_VALUE.has(arg)) {
      i++
      continue
    }
    if (OPTIONS_FLAG.has(arg)) continue
    if (arg === '--apply' && isFreeze) continue
    return arg
  }
  return null
}

async function main() {
  const unknown = findUnknownOption(process.argv.slice(2))
  if (unknown) {
    console.error(`Error: unknown option: ${unknown}`)
    console.error(USAGE)
    process.exit(1)
  }

  const isJson = process.argv.includes('--json')
  const isApply = process.argv.includes('--apply')
  const domainDirArg = getArg('--domain-dir') || getArg('--workspace-dir')
  const importAsSourceArg = process.argv.includes('--import-as-source')
  const newDomainDirArg = getArg('--new-domain-dir')

  if (!domainDirArg) {
    console.error(USAGE)
    process.exit(1)
  }

  const ws = path.resolve(domainDirArg)
  if (!fs.existsSync(ws) || !fs.statSync(ws).isDirectory()) {
    console.error(`Error: Domain directory not found: ${ws}`)
    process.exit(1)
  }

  // Freeze slugs flow
  if (process.argv.includes('--freeze-slugs')) {
    const dryRun = !isApply
    const result = await freezeDomainSlugs(ws, { dryRun })
    if (isJson) {
      console.log(JSON.stringify(result, null, 2))
    } else {
      console.log(dryRun ? 'Domain Slug Freezing (DRY RUN):' : 'Domain Slug Freezing (APPLIED):')
      console.log(`  Scanned: ${result.scanned} models`)
      console.log(`  Models with unfrozen slugs: ${result.modified}`)
      for (const m of result.frozenModels) {
        console.log(`    ${m.file}: froze ${m.frozenCount} slugs (${m.slugs.join(', ')})`)
      }
      if (dryRun && result.modified > 0) {
        console.log('\nRun with --apply to freeze slugs in place.')
      }
    }
    return
  }

  // Procedure calls flow (procedures V_0-10-0)
  if (process.argv.includes('--procedure-calls')) {
    const dryRun = !isApply
    const result = await rewriteProcedureCalls(ws, { dryRun })
    if (isJson) {
      console.log(JSON.stringify(result, null, 2))
    } else {
      console.log(dryRun ? 'Procedure Calls (DRY RUN):' : 'Procedure Calls (APPLIED):')
      console.log(`  Scanned: ${result.scanned} documents`)
      for (const r of result.rewritten) {
        for (const c of r.calls) console.log(`    ${r.file}: call:: ${c.from} -> ${c.to}`)
      }
      for (const u of result.unresolved) {
        const why =
          u.reason === 'ambiguous'
            ? `Procedure slug "${u.slug}" is declared by more than one document of the folder`
            : 'missing, or no Procedure slug'
        console.log(`    UNRESOLVED ${u.file}: call:: ${u.call} (${why})`)
      }
      if (dryRun && result.rewritten.length > 0) {
        console.log('\nRun with --apply to rewrite the calls in place.')
      }
    }
    return
  }

  // Procedure steps flow (Work -> Step, work-* matrices -> step-* matrices)
  if (process.argv.includes('--procedure-steps')) {
    const dryRun = !isApply
    const result = await rewriteProcedureSteps(ws, { dryRun })
    if (isJson) {
      console.log(JSON.stringify(result, null, 2))
    } else {
      console.log(dryRun ? 'Procedure Steps (DRY RUN):' : 'Procedure Steps (APPLIED):')
      console.log(`  Scanned: ${result.scanned} procedure documents`)
      for (const r of result.rewritten) {
        console.log(`    ${r.file}: ${r.edits.length} replacement(s)`)
      }
      if (dryRun && result.rewritten.length > 0) {
        console.log('\nRun with --apply to rewrite Work steps to Step in place.')
      }
    }
    return
  }

  // Procedure branches flow (procedures V_0-12-0: `condition::` is retired)
  if (process.argv.includes('--procedure-branches')) {
    const dryRun = !isApply
    const result = await rewriteProcedureBranches(ws, { dryRun })
    if (isJson) {
      console.log(JSON.stringify(result, null, 2))
    } else {
      console.log(dryRun ? 'Procedure Branches (DRY RUN):' : 'Procedure Branches (APPLIED):')
      console.log(`  Scanned: ${result.scanned} documents`)
      for (const r of result.rewritten) {
        console.log(`    ${r.file}`)
        for (const o of r.outcomes) console.log(`      ${o.from}: next:: ${o.token} → @${o.to}`)
        for (const p of r.preconditions) console.log(`      ${p.step}: input:: @${p.artifact}`)
        for (const p of r.prose) console.log(`      ${p.step}: body sentence "${p.text}"`)
        for (const u of r.unresolved)
          console.log(`      UNRESOLVED ${u.step}: condition:: ${u.condition} (${u.reason})`)
      }
      if (dryRun && result.rewritten.length > 0) {
        console.log('\nRun with --apply to rewrite the documents in place.')
      }
    }
    return
  }

  // Import as source flow
  if (importAsSourceArg) {
    if (!newDomainDirArg) {
      console.error('Error: --new-domain-dir <dir> is required when using --import-as-source.')
      process.exit(1)
    }
    await runImportAsSource(ws, newDomainDirArg, {
      name: getArg('--name') || undefined,
      workspaceId: getArg('--workspace-id') || undefined,
    })
    return
  }

  console.error(USAGE)
  process.exit(1)
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}

module.exports = {
  main,
  freezeDomainSlugs,
  rewriteProcedureCalls,
  rewriteProcedureSteps,
  rewriteProcedureBranches,
  findUnknownOption,
}
