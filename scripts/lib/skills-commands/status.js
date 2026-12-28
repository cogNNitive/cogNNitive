/**
 * scripts/lib/skills-commands/status.js
 *
 * The `status` command of skills-manager.
 */

const fs = require('fs')
const path = require('path')
const { diffSkillDir } = require('../skill-content-hash.js')
const { fetchJson } = require('../github-client.js')
const { parseManifest } = require('../yaml-parser.js')
const { readProvenance } = require('../blueprint-provenance.js')
const {
  DEFAULT_MCP_DIR,
  DEFAULT_CONSOLE_DIR,
  fetchManifestString,
  loadState,
  collectBlueprintVerdicts,
  loadBlueprintCatalog,
  findCatalogEntry,
  blueprintPresent,
  untrackedInstalledBlueprints,
} = require('./shared.js')

// ---------------------------------------------------------------------------
// Diff previews via GitHub compare API
// ---------------------------------------------------------------------------

/**
 * Fetches concise summary of files changed between installed commit and target commit.
 * @param {object} item
 * @param {string | undefined} installedCommit
 * @returns {Promise<string>}
 */
async function fetchCompareSummary(item, installedCommit) {
  if (!installedCommit) return '(no installed commit recorded)'
  try {
    const url = `https://api.github.com/repos/${item.repo}/compare/${installedCommit}...${item.commit}`
    const data = await fetchJson(url)
    const prefix = item.path + '/'
    const files = (data.files || []).filter(
      (f) => f.filename && (f.filename.startsWith(prefix) || f.filename === item.path),
    )
    if (files.length === 0) return `0 files changed under ${item.path}`
    const first = files.slice(0, 3).map((f) => f.filename)
    const more = files.length > 3 ? ` (+${files.length - 3} more)` : ''
    return `${files.length} files changed: ${first.join(', ')}${more}`
  } catch (err) {
    return '(diff preview unavailable)'
  }
}

// ---------------------------------------------------------------------------
// Console helpers & Consent gate
// ---------------------------------------------------------------------------

/**
 * Renders one ref column of the status table.
 *
 * A pinned commit keeps the 7-character short form the table has always shown,
 * but a release tag is printed whole: clipping it to 7 characters made
 * `blueprints-v0.70.1` and `blueprints-v0.72.0` both read `bluepri`, so the pin
 * could not be read from `status` at all (#710). Columns size themselves to the
 * widest cell, so the full tag widens the table only when a tag is in play.
 *
 * @param {string|null|undefined} value Commit, release tag, or nothing.
 * @returns {string}
 */
function statusRef(value) {
  if (!value) return '-'
  const text = String(value)
  return /^[0-9a-f]{40}$/i.test(text) ? text.slice(0, 7) : text
}

/**
 * Prints formatted status table to console.
 * @param {Array<{ type: string, name: string, pinned: string, installed: string, status: string }>} rows
 * @returns {void}
 */
function printStatusTable(rows) {
  const headers = ['Type', 'Name', 'Pinned', 'Installed', 'Status']
  const cells = [headers, ...rows.map((r) => [r.type, r.name, r.pinned, r.installed, r.status])]
  const widths = headers.map((_, ci) => Math.max(...cells.map((r) => r[ci].length)))
  const format = (r) => r.map((c, ci) => c.padEnd(widths[ci])).join(' | ')
  console.log(format(headers))
  console.log(headers.map((_, ci) => '-'.repeat(widths[ci])).join(' | '))
  for (const row of rows)
    console.log(format([row.type, row.name, row.pinned, row.installed, row.status]))
}

/**
 * Executes status command comparing installed commits against pinned commits.
 * @param {{ skillsDir: string, blueprintsDir: string, consoleDir?: string, mcpDir?: string, stateFile: string, catalogPath?: string }} args
 * @returns {Promise<void>}
 */
async function cmdStatus(args) {
  const manifestRaw = await fetchManifestString()
  const { skills, blueprints, consoleAssets, mcp } = parseManifest(manifestRaw)
  const state = loadState(args.stateFile)
  const mcpDir = args.mcpDir || DEFAULT_MCP_DIR

  const rows = []
  const outdatedSkills = []
  const outdatedBlueprints = []
  const outdatedConsoleAssets = []
  const outdatedMcp = []
  const modifiedSkills = []
  const blueprintDetails = []

  const manifestNames = new Set(blueprints.map((t) => t.name))
  const untracked = untrackedInstalledBlueprints(args.blueprintsDir, state, manifestNames)
  const verdicts = await collectBlueprintVerdicts(args.blueprintsDir, [
    ...manifestNames,
    ...Object.keys(state.blueprints || {}),
    ...untracked.map((item) => item.name),
  ])

  for (const skill of skills) {
    const dirPresent = fs.existsSync(path.join(args.skillsDir, skill.name))
    const entry = state.skills[skill.name]
    let status
    if (dirPresent) {
      if (!entry) status = 'untracked'
      else if (entry.commit === skill.commit) status = 'up-to-date'
      else status = 'outdated'
    } else {
      status = entry ? 'dir-missing' : 'missing'
    }
    let modified = false
    if (dirPresent && entry && entry.files) {
      try {
        modified = diffSkillDir(path.join(args.skillsDir, skill.name), entry.files).modified
      } catch (_) {
        modified = false
      }
    }
    if (modified && status === 'up-to-date') status = 'modified locally'
    rows.push({
      type: 'skill',
      name: skill.name,
      pinned: statusRef(skill.commit),
      installed: statusRef(entry && entry.commit),
      status,
    })
    if (status === 'outdated') outdatedSkills.push(skill)
    if (modified) modifiedSkills.push(skill.name)
  }

  for (const template of blueprints) {
    const fileName = template.name.endsWith('.md') ? template.name : `${template.name}.md`
    const pathPresent =
      fs.existsSync(path.join(args.blueprintsDir, fileName)) ||
      fs.existsSync(path.join(args.blueprintsDir, template.name))
    const entry = state.blueprints[template.name]
    const verdict = verdicts.get(template.name)
    let status
    if (!pathPresent) {
      status = entry ? 'file-missing' : 'missing'
    } else if (verdict && verdict.recorded) {
      // A recorded provenance is the answer: the unit says what it is and where
      // it came from, so a catalog or a manifest pin is not consulted (S5).
      status = verdict.status
    } else if (!entry) {
      status = 'untracked'
    } else {
      // No provenance yet: the manifest pin is all that is known, and it is stated
      // as a pin comparison — of immutable commits, not of versions.
      status = entry.commit === template.commit ? 'up-to-date' : 'outdated'
    }
    rows.push({
      type: 'template',
      name: template.name,
      pinned: verdict && verdict.published ? verdict.published : statusRef(template.commit),
      installed:
        verdict && verdict.installed ? verdict.installed : statusRef(entry && entry.commit),
      status,
    })
    if (status === 'outdated' || status === 'update-available') outdatedBlueprints.push(template)
    // A manifest-pinned unit with no recorded provenance already reads as a pin
    // comparison; repeating "no provenance" for every core blueprint would bury
    // the rows that do need an explanation.
    if (verdict && verdict.detail && verdict.recorded)
      blueprintDetails.push(`${template.name}: ${verdict.detail}`)
  }

  for (const server of mcp || []) {
    const bundleName = `${server.name}.bundle.js`
    const bundlePath = path.join(mcpDir, bundleName)
    const pathPresent = fs.existsSync(bundlePath)
    const entry = state.mcp ? state.mcp[server.name] : null
    let status
    if (pathPresent) {
      if (!entry) status = 'untracked'
      else if (entry.commit === server.commit) status = 'up-to-date'
      else status = 'outdated'
    } else {
      status = entry ? 'bundle-missing' : 'missing'
    }
    rows.push({
      type: 'mcp',
      name: server.name,
      pinned: statusRef(server.commit),
      installed: statusRef(entry && entry.commit),
      status,
    })
    if (status === 'outdated') outdatedMcp.push(server)
  }

  const consoleDir = args.consoleDir || DEFAULT_CONSOLE_DIR
  for (const asset of consoleAssets || []) {
    const fileName = path.basename(asset.file || asset.url)
    const pathPresent = fs.existsSync(path.join(consoleDir, fileName))
    const entry = state.console ? state.console[fileName] : null
    let status
    if (pathPresent) {
      if (!entry) status = 'untracked'
      else if (entry.commit === asset.commit) status = 'up-to-date'
      else status = 'outdated'
    } else {
      status = entry ? 'file-missing' : 'missing'
    }
    rows.push({
      type: 'console',
      name: fileName,
      pinned: statusRef(asset.commit),
      installed: statusRef(entry && entry.commit),
      status,
    })
    if (status === 'outdated') outdatedConsoleAssets.push(asset)
  }

  // Installed bluepriNNts the manifest does not list: provenance decides. A unit
  // with no recorded provenance is `unknown`, never `up-to-date` (A4). The catalog
  // is consulted only to tell a retired orphan from a live one.
  let catalog = null
  try {
    catalog = await loadBlueprintCatalog(args.catalogPath)
  } catch (_) {
    catalog = null
  }
  for (const [name, entry] of Object.entries(state.blueprints || {})) {
    if (manifestNames.has(name)) continue
    // A record whose folder is gone is not an installed unit: the user removed it by
    // hand, as the retired message below tells them to. Status stays read-only, so it
    // skips the record instead of pruning it; `retired` would otherwise outlive the
    // removal that is supposed to clear it, and the exit code with it.
    if (!blueprintPresent(args.blueprintsDir, name)) continue
    const verdict = verdicts.get(name)
    const catalogEntry = findCatalogEntry(catalog, name)
    const status = installedBlueprintStatus(verdict, catalogEntry, catalog)
    rows.push({
      type: 'catalog',
      name,
      pinned:
        verdict && verdict.published
          ? verdict.published
          : statusRef(catalogEntry && catalogEntry.release_tag),
      installed:
        verdict && verdict.installed ? verdict.installed : statusRef(entry && entry.commit),
      status,
    })
    if (verdict && verdict.detail) blueprintDetails.push(`${name}: ${verdict.detail}`)
  }

  // BluepriNNt packages present on disk that nothing records: same rule. A flat
  // file is never a package, so it has no provenance to read.
  for (const item of untracked) {
    const { name, version } = item
    const verdict = verdicts.get(name)
    const catalogEntry = item.kind === 'dir' ? findCatalogEntry(catalog, name) : null
    const provenance =
      item.kind === 'dir' ? readProvenance(args.blueprintsDir, name) : { entry: null }
    // A package that arrived as one archive has no channel to compare against: a file or URL
    // install says so instead of borrowing a catalog verdict (S12, S17). Copied without
    // provenance never carries a source, so it keeps its own status.
    const offChannelLabel = offChannelStatus(provenance.entry && provenance.entry.source)
    const viaUrl = Boolean(provenance.entry && provenance.entry.source === 'url')
    // A URL install is checked at its own address, so it carries a real verdict; the suffix is the
    // only place `status` repeats that the package is not official (S16).
    const status =
      offChannelLabel ||
      installedBlueprintStatus(verdict, catalogEntry, catalog) +
        (viaUrl ? ' (installed from URL, unofficial)' : '')
    rows.push({
      type: 'catalog',
      name: untrackedDisplayName(item),
      pinned:
        verdict && verdict.published
          ? verdict.published
          : catalogEntry && catalogEntry.adopted
            ? String(catalogEntry.adopted)
            : '-',
      installed: verdict && verdict.installed ? verdict.installed : version || '-',
      status,
    })
    if (verdict && verdict.detail && !offChannelLabel)
      blueprintDetails.push(`${untrackedDisplayName(item)}: ${verdict.detail}`)
  }

  printStatusTable(rows)

  if (blueprintDetails.length > 0) {
    console.log('\nbluepriNNt provenance:')
    for (const line of blueprintDetails) console.log(`  ${line}`)
  }
  const retired = rows.filter((r) => r.type === 'catalog' && r.status === 'retired')
  if (retired.length > 0) {
    console.log(
      `\n${retired.length} installed bluepriNNt(s) are not in the catalog (retired). No update will ever touch them; nothing deletes them either. Remove them by hand from ${args.blueprintsDir} if no domaiNN uses them: ${retired.map((r) => r.name).join(', ')}`,
    )
    // Installed units that no authoritative source can verify are not a healthy
    // profile: the caller must be able to tell, from the exit code alone, that a
    // status run found work it cannot repair. `retired` is that state: the unit is
    // on disk, its address publishes nothing, and the catalog does not list it.
    // `catalog-unavailable` is excluded on purpose — that is a failed read, not a
    // unit that no source accounts for.
    process.exitCode = 1
  }
  if (!catalog) {
    console.log(
      '\nThe bluepriNNt catalog could not be read, so catalog bluepriNNts were not compared (catalog-unavailable). Re-run status when the catalog is reachable.',
    )
  }

  if (
    outdatedSkills.length > 0 ||
    outdatedBlueprints.length > 0 ||
    outdatedConsoleAssets.length > 0 ||
    outdatedMcp.length > 0
  ) {
    console.log('\nDiff previews for outdated items:')
    // Every kind of outdated row ends with the command that repairs it. A row that says
    // "outdated" and stops leaves the reader with no next step (decision 4, 2026-11-26);
    // that rule was applied to blueprints only, so a skill said it and a console asset or an
    // MCP server was not even listed. `update <name>` selects exactly one unit of that kind,
    // which is what each of these loops holds.
    for (const skill of outdatedSkills) {
      const installed = state.skills[skill.name].commit
      console.log(`  skill ${skill.name}: ${await fetchCompareSummary(skill, installed)}`)
      console.log(`    repair: update ${skill.name}`)
    }
    for (const template of outdatedBlueprints) {
      const installed = state.blueprints[template.name]
      const summary = await fetchCompareSummary(template, installed && installed.commit)
      console.log(`  template ${template.name}: ${summary}`)
      console.log(`    repair: update --blueprint ${template.name}`)
    }
    for (const asset of outdatedConsoleAssets) {
      const name = path.basename(asset.file || asset.url)
      console.log(`  console ${name}: pinned ${statusRef(asset.commit)}`)
      console.log(`    repair: update ${name}`)
    }
    for (const server of outdatedMcp) {
      console.log(`  mcp ${server.name}: pinned ${statusRef(server.commit)}`)
      console.log(`    repair: update ${server.name}`)
    }
  }

  if (modifiedSkills.length > 0) {
    console.log(
      `\nmodified locally (hand-edited copy, version unchanged): ${modifiedSkills.join(', ')}`,
    )
  }
}

/**
 * Status of an installed bluepriNNt that has no catalog entry. The two causes
 * must not share a word: `retired` is a permanent orphan (the catalog was read
 * and does not list it, so no `update` will ever touch it), while
 * `catalog-unavailable` is transient (the catalog could not be read, so nothing
 * on disk can be judged).
 * @param {object | null} catalog
 * @returns {'retired' | 'catalog-unavailable'}
 */
function unmatchedCatalogStatus(catalog) {
  return catalog ? 'retired' : 'catalog-unavailable'
}

/**
 * The status of an installed bluepriNNt the manifest does not list.
 *
 * A recorded provenance is the answer while it can still see its own source: it
 * names the version and where it came from, so the catalog is not consulted for a
 * version (C3/S5). `no-versions` is the one outcome that is not an answer — the
 * address the unit records publishes nothing — so a unit whose source is gone AND
 * which the catalog does not list is `retired`: the release extracted it, and no
 * `update` will ever touch it again. The catalog never supplies a version; it only
 * separates that permanent orphan from a publisher that is simply late, which is
 * why a live catalog entry keeps the verdict instead of turning it into `retired`.
 *
 * @param {{ status: string, recorded: boolean }|undefined} verdict
 * @param {object|null} catalogEntry
 * @param {object|null} catalog
 * @returns {string}
 */
function installedBlueprintStatus(verdict, catalogEntry, catalog) {
  if (verdict && verdict.recorded) {
    if (verdict.status !== 'no-versions' || catalogEntry) return verdict.status
    return unmatchedCatalogStatus(catalog)
  }
  return catalogEntry ? 'unknown' : unmatchedCatalogStatus(catalog)
}

/**
 * Status label for a package that arrived as one archive instead of through a channel.
 *
 * `file` is a local archive (S12) and `url` one fetched from the author's address (S17).
 * Both say the package is off-channel — there is no update source to compare it against —
 * and the URL one adds that it is not ours: a URL is published by whoever owns it, and this
 * label is the only place the install gets to say so a second time, in `status`.
 *
 * @param {string | null | undefined} source
 * @returns {string | null}
 */
function offChannelStatus(source) {
  if (source === 'file') return 'installed from file, no update source'
  return null
}

/**
 * Display name of an untracked install: the on-disk name, plus the declared
 * name when the two disagree, so a stray copy reads as one.
 * @param {{ name: string, declared: string | null }} item
 */
function untrackedDisplayName(item) {
  if (!item.declared || item.declared.toLowerCase() === item.name.toLowerCase()) return item.name
  return `${item.name} (declares ${item.declared})`
}

module.exports = {
  statusRef,
  fetchCompareSummary,
  printStatusTable,
  cmdStatus,
  unmatchedCatalogStatus,
}
