/**
 * scripts/lib/skills-commands/update.js
 *
 * The `update` command of skills-manager.
 */

const fs = require('fs')
const path = require('path')
const { saveJsonAtomic } = require('../atomic-fs.js')
const { installBlueprintFromUrl } = require('../blueprint-file-install.js')
const { diffSkillDir } = require('../skill-content-hash.js')
const { parseManifest } = require('../yaml-parser.js')
const { registerMcpAuto } = require('../mcp-config-adapter.js')
const {
  readProvenance,
  localModificationRefusal,
  distributionUrlParts,
} = require('../blueprint-provenance.js')
const {
  assertBlueprintCompatibility,
  DEFAULT_MCP_DIR,
  DEFAULT_CONSOLE_DIR,
  fetchManifestString,
  loadState,
  saveState,
  installSkillAtCommit,
  installEmbeddedSkills,
  installBlueprintAtCommit,
  installMcpAtCommit,
  installConsoleAssetAtCommit,
  consentOrAbort,
  collectBlueprintVerdicts,
  DEFAULT_CATALOG_PATH,
  DEFAULT_CATALOG_URL,
  isUrl,
  loadBlueprintCatalog,
  blueprintPresent,
  untrackedInstalledBlueprints,
} = require('./shared.js')
const { projectSkillsToAgents } = require('./projection.js')

/**
 * Executes update command updating outdated skills and templates with consent.
 * @param {{ skillsDir: string, blueprintsDir: string, consoleDir?: string, mcpDir?: string, stateFile: string, positional: string[], yes: boolean, force?: boolean, agent?: string, scope?: string, catalogPath?: string, repo?: string, blueprint?: string | null }} args
 * @returns {Promise<void>}
 */
/**
 * Reconciles `state` against actual files on disk before/after `update`:
 * drops stale state entries whose directories/files were removed from disk, and
 * syncs recorded blueprint versions with on-disk provenance when changed out-of-band (U2-8).
 */
function reconcileStateWithDisk(state, dirs) {
  const { skillsDir, blueprintsDir, mcpDir, consoleDir } = dirs
  let changed = false

  if (skillsDir && state.skills) {
    for (const name of Object.keys(state.skills)) {
      if (!fs.existsSync(path.join(skillsDir, name))) {
        delete state.skills[name]
        changed = true
      }
    }
  }

  if (blueprintsDir && state.blueprints) {
    for (const [name, entry] of Object.entries(state.blueprints)) {
      if (!blueprintPresent(blueprintsDir, name)) {
        delete state.blueprints[name]
        changed = true
        continue
      }
      const prov = readProvenance(blueprintsDir, name)
      if (prov && prov.entry && prov.entry.version && entry.version !== prov.entry.version) {
        entry.version = prov.entry.version
        changed = true
      }
    }
  }

  if (mcpDir && state.mcp) {
    for (const name of Object.keys(state.mcp)) {
      if (!fs.existsSync(path.join(mcpDir, `${name}.bundle.js`))) {
        delete state.mcp[name]
        changed = true
      }
    }
  }

  if (consoleDir && state.console) {
    for (const fileName of Object.keys(state.console)) {
      if (!fs.existsSync(path.join(consoleDir, fileName))) {
        delete state.console[fileName]
        changed = true
      }
    }
  }

  if (skillsDir && state.cli) {
    for (const [cliName, entry] of Object.entries(state.cli)) {
      const owner = entry && entry.source_skill
      if (
        !owner ||
        !(state.skills && state.skills[owner]) ||
        !fs.existsSync(path.join(skillsDir, owner))
      ) {
        delete state.cli[cliName]
        changed = true
      }
    }
  }

  return changed
}

async function cmdUpdate(args) {
  const manifestRaw = await fetchManifestString()
  const { skills, blueprints, consoleAssets, mcp } = parseManifest(manifestRaw)
  const state = loadState(args.stateFile)
  const updated = { skills: 0, blueprints: 0, console: 0, mcp: 0, catalog: 0 }
  let restartNotices = 0
  let catalogMessage = null
  if (args.blueprintsDir && fs.existsSync(args.blueprintsDir)) {
    const localCatalogPath = path.join(args.blueprintsDir, 'catalog.json')
    const source = args.catalogPath || process.env.COGNNITIVE_CATALOG || process.env.SM_CATALOG
    const catalogSource =
      source || (!fs.existsSync(DEFAULT_CATALOG_PATH) ? DEFAULT_CATALOG_URL : null)
    if (
      catalogSource &&
      path.resolve(localCatalogPath) !== path.resolve(DEFAULT_CATALOG_PATH) &&
      (isUrl(catalogSource) || path.resolve(catalogSource) !== path.resolve(localCatalogPath))
    ) {
      try {
        const catalog = await loadBlueprintCatalog(catalogSource)
        // Must match saveJsonAtomic byte for byte: JSON.stringify(data, null, 2) with no
        // trailing newline, so a second run reports `unchanged` instead of rewriting.
        const serialized = JSON.stringify(catalog, null, 2)
        const current = fs.existsSync(localCatalogPath)
          ? fs.readFileSync(localCatalogPath, 'utf-8')
          : null
        const releaseTag =
          catalog.release_tag ||
          Object.values(catalog.blueprints || {}).find((entry) => entry.release_tag)?.release_tag ||
          'unknown'
        if (current === serialized) {
          catalogMessage = `catalog: unchanged @ ${releaseTag}`
        } else {
          saveJsonAtomic(localCatalogPath, catalog)
          catalogMessage = `catalog: refreshed from ${catalogSource} @ ${releaseTag}`
        }
      } catch (err) {
        console.error(`catalog: refresh unavailable from ${catalogSource}: ${err.message}`)
      }
    }
  }
  // What `update` read, to tell a run that changed state from one that only looked at it.
  const stateAtStart = JSON.stringify(state)
  const consoleDir = args.consoleDir || DEFAULT_CONSOLE_DIR
  const mcpDir = args.mcpDir || DEFAULT_MCP_DIR
  const reconciled = reconcileStateWithDisk(state, {
    skillsDir: args.skillsDir,
    blueprintsDir: args.blueprintsDir,
    mcpDir,
    consoleDir,
  })
  // `--force` is the operator saying a file-level difference from the lock is an upgrade
  // to apply, not a hand edit to protect. It never replaces anything silently: the drift
  // is printed before the tree is written.
  const forceReplace = args.force === true

  // Provenance for every blueprint on disk, computed once. `update` reads it
  // instead of a catalog (S5); the network is touched only for units that carry a
  // recorded distribution_url, and this command is explicitly invoked (A5).
  const manifestNames = new Set(blueprints.map((t) => t.name))
  const untrackedUpdate = untrackedInstalledBlueprints(args.blueprintsDir, state, manifestNames)
  const verdicts = await collectBlueprintVerdicts(args.blueprintsDir, [
    ...manifestNames,
    ...Object.keys(state.blueprints || {}),
    ...untrackedUpdate.map((item) => item.name),
  ])

  const isOutdatedSkill = (skill) => {
    const dirPresent = fs.existsSync(path.join(args.skillsDir, skill.name))
    const entry = state.skills[skill.name]
    return dirPresent && (!entry || entry.commit !== skill.commit)
  }

  const isOutdatedBlueprint = (template) => {
    const fileName = template.name.endsWith('.md') ? template.name : `${template.name}.md`
    const pathPresent =
      fs.existsSync(path.join(args.blueprintsDir, fileName)) ||
      fs.existsSync(path.join(args.blueprintsDir, template.name))
    // Missing on disk means outdated, like an absent MCP bundle: update reinstalls it.
    if (!pathPresent) return true
    const verdict = verdicts.get(template.name)
    // Provenance is the answer when it exists: the unit says what it is and where
    // it came from, so the manifest pin is not consulted (S5). A recorded but
    // unknown verdict is selected too — it is the only way a unit can gain the
    // provenance it lacks. A unit whose files drifted is selected only with `--force`:
    // that flag is the consent to replace it.
    if (verdict && verdict.recorded)
      return (
        verdict.status === 'update-available' ||
        verdict.status === 'unknown' ||
        (forceReplace && verdict.status === 'modified-locally')
      )
    const entry = state.blueprints[template.name]
    return !entry || entry.commit !== template.commit
  }

  const isOutdatedMcp = (server) => {
    const bundleDest = path.join(mcpDir, `${server.name}.bundle.js`)
    const pathPresent = fs.existsSync(bundleDest)
    const entry = state.mcp ? state.mcp[server.name] : null
    if (!pathPresent) return true
    return !entry || entry.commit !== server.commit
  }

  // The console assets are one set (exporter, view lib, CSS, bundle, payload mirror).
  // Once any member is installed, update also installs the members a newer release added.
  const consoleSetInstalled = (consoleAssets || []).some((asset) =>
    fs.existsSync(path.join(consoleDir, path.basename(asset.file || asset.url))),
  )

  const isOutdatedConsole = (asset) => {
    const fileName = path.basename(asset.file || asset.url)
    const pathPresent = fs.existsSync(path.join(consoleDir, fileName))
    if (!pathPresent) return consoleSetInstalled
    const entry = state.console ? state.console[fileName] : null
    return !entry || entry.commit !== asset.commit
  }

  let selectedSkills = skills.filter(isOutdatedSkill)
  let selectedBlueprints = blueprints.filter(isOutdatedBlueprint)
  let selectedConsole = (consoleAssets || []).filter(isOutdatedConsole)
  let selectedMcp = (mcp || []).filter(isOutdatedMcp)

  if (args.positional.length > 0) {
    for (const pos of args.positional) {
      const verdict = verdicts.get(pos)
      if (verdict && verdict.status === 'modified-locally' && !forceReplace) {
        const refusal = localModificationRefusal(pos, verdict.drift)
        console.error(refusal)
        throw new Error(refusal)
      }
    }
    selectedSkills = skills.filter((s) => args.positional.includes(s.name) && isOutdatedSkill(s))
    selectedBlueprints = blueprints.filter(
      (t) => args.positional.includes(t.name) && isOutdatedBlueprint(t),
    )
    selectedConsole = (consoleAssets || []).filter(
      (a) => args.positional.includes(path.basename(a.file || a.url)) && isOutdatedConsole(a),
    )
    selectedMcp = (mcp || []).filter(
      (m) =>
        (args.positional.includes(m.name) || args.positional.includes('mcp')) && isOutdatedMcp(m),
    )
  }

  // `--blueprint <name>` is the repair line `status` prints: exactly one blueprint unit, and
  // never a skill, console asset or MCP server that happens to share the name. A blueprint is
  // a unit with its own name and version (decision 4, 2026-11-26).
  if (args.blueprint) {
    const verdict = verdicts.get(args.blueprint)
    if (verdict && verdict.status === 'modified-locally' && !forceReplace) {
      const refusal = localModificationRefusal(args.blueprint, verdict.drift)
      console.error(refusal)
      throw new Error(refusal)
    }
    selectedSkills = []
    selectedBlueprints = blueprints.filter(
      (t) => t.name === args.blueprint && isOutdatedBlueprint(t),
    )
    selectedConsole = []
    selectedMcp = []
  }

  // BluepriNNts the manifest does not list: provenance decides, and a unit with no
  // provenance is selected so `update` can record one instead of reporting
  // "up to date" for something it never checked (A4, A7).
  const selectedCatalog = []
  for (const name of new Set([
    ...Object.keys(state.blueprints || {}),
    ...untrackedUpdate.map((item) => item.name),
  ])) {
    if (manifestNames.has(name)) continue
    if (args.positional.length > 0 && !args.positional.includes(name)) continue
    if (args.blueprint && name !== args.blueprint) continue
    const verdict = verdicts.get(name)
    if (!verdict) continue
    if (!verdict.recorded) {
      // No provenance and no manifest pin: the unit can still be named, but its
      // version cannot be resolved from a catalog (S5), so it is skipped loudly
      // rather than reported as up to date.
      selectedCatalog.push({ name, verdict })
      continue
    }
    if (verdict.status !== 'update-available' && verdict.status !== 'unknown') {
      if (!(forceReplace && verdict.status === 'modified-locally')) continue
    }
    selectedCatalog.push({ name, verdict })
  }

  // Locally modified skills: name the differing files for the consent prompt.
  const modifiedSkills = selectedSkills
    .map((skill) => {
      const entry = state.skills[skill.name]
      const dir = path.join(args.skillsDir, skill.name)
      if (!entry || !entry.files || !fs.existsSync(dir)) return null
      let diff
      try {
        diff = diffSkillDir(dir, entry.files)
      } catch (_) {
        diff = null
      }
      if (!diff || !diff.modified) return null
      return { name: skill.name, files: [...diff.changed, ...diff.added, ...diff.removed] }
    })
    .filter(Boolean)

  if (
    selectedSkills.length === 0 &&
    selectedBlueprints.length === 0 &&
    selectedConsole.length === 0 &&
    selectedMcp.length === 0 &&
    selectedCatalog.length === 0
  ) {
    console.log('All skills, templates, and console assets up to date.')
    if (catalogMessage) console.log(catalogMessage)
    projectSkillsToAgents({
      canonicalSkillsDir: args.skillsDir,
      targetAgent: args.agent,
      scope: args.scope,
      state,
      skillNames: args.positional.length > 0 ? args.positional : undefined,
    })
    // Nothing was selected: the state file is written only when reconciling or projecting moved it.
    if (JSON.stringify(state) !== stateAtStart) saveState(args.stateFile, state)
    return
  }

  const names = [
    ...selectedSkills.map((s) => `skill:${s.name}`),
    ...selectedBlueprints.map((t) => `template:${t.name}`),
    ...selectedConsole.map((a) => `console:${path.basename(a.file || a.url)}`),
    ...selectedMcp.map((m) => `mcp:${m.name}`),
    ...selectedCatalog.map((c) => `catalog:${c.name}`),
  ]

  const modifiedMenu =
    modifiedSkills.length > 0
      ? `\nLocally modified (overwritten only with consent):\n` +
        modifiedSkills.map((m) => `  - ${m.name}: ${m.files.join(', ')}`).join('\n') +
        '\n'
      : ''

  const proceed = await consentOrAbort(
    'update skills, templates, console assets, and MCP servers',
    names,
    `Updating ${selectedSkills.length} skill(s), ${selectedBlueprints.length} template(s), ${selectedConsole.length} console asset(s), ${selectedMcp.length} MCP server(s), and ${selectedCatalog.length} catalog blueprint(s).\n` +
      modifiedMenu +
      `\n[a] Update all listed (Recommended)\n[b] Skip\n`,
    args.yes,
  )
  if (!proceed) {
    if (catalogMessage) console.log(catalogMessage)
    return
  }

  // A locally modified skill is overwritten only with explicit consent that names
  // the modified files; declining leaves that skill untouched.
  const skipSkills = new Set()
  for (const m of modifiedSkills) {
    const ok = await consentOrAbort(
      `overwrite modified skill ${m.name}`,
      [`skill:${m.name}`],
      `Skill ${m.name} was edited by hand (version unchanged):\n  ${m.files.join('\n  ')}\n\nOverwrite with the catalog copy?\n\n[a] Overwrite\n[b] Keep my changes\n`,
      args.yes,
    )
    if (!ok) skipSkills.add(m.name)
  }
  const skillsToUpdate = selectedSkills.filter((s) => !skipSkills.has(s.name))

  let failures = 0
  const embeddedSkillNames = []

  for (const skill of skillsToUpdate) {
    try {
      await installSkillAtCommit(skill, args.skillsDir, state)
      updated.skills++
      console.log(`  updated skill ${skill.name} -> ${skill.version} (${skill.commit.slice(0, 7)})`)
    } catch (err) {
      failures++
      console.error(`  FAIL skill ${skill.name}: ${err.message}`)
    }
  }

  for (const template of selectedBlueprints) {
    try {
      embeddedSkillNames.push(
        ...(await installBlueprintAtCommit(template, args.blueprintsDir, state, args.skillsDir, {
          force: forceReplace,
        })),
      )
      updated.blueprints++
      console.log(
        `  updated template ${template.name} -> ${template.version} (${template.commit.slice(0, 7)})`,
      )
    } catch (err) {
      failures++
      if (err.projectedSkills) embeddedSkillNames.push(...err.projectedSkills)
      console.error(`  FAIL template ${template.name}: ${err.message}`)
    }
  }

  for (const { name, verdict } of selectedCatalog) {
    // The install target comes from the unit's own provenance: the repository and
    // the in-repo path are read out of its distribution_url, and the tree is the
    // commit `versions.json` named and `blueprint.json` verified (C3, S5).
    const recorded = readProvenance(args.blueprintsDir, name)
    // A URL install updates from the address it came from: the same fetch, digest check and
    // placement as the first install, against the archive the URL publishes now (S5).
    if (recorded.entry && recorded.entry.source === 'url') {
      // The update's own state takes the projected skills: `cmdUpdate` saves it once at the end.
      const result = await installBlueprintFromUrl({
        url: recorded.entry.distribution_url,
        blueprintsDir: args.blueprintsDir,
        expectedName: name,
        checkCompatible: (unit, dir) => assertBlueprintCompatibility(unit, dir),
        afterPlace: (unit, dir) => ({
          projected: installEmbeddedSkills(
            dir,
            args.skillsDir,
            { name: unit, commit: null },
            state,
          ),
        }),
      })
      if (result.ok !== true) {
        failures++
        console.error(`  FAIL catalog blueprint ${name}: ${result.code}: ${result.detail}`)
        continue
      }
      embeddedSkillNames.push(...result.projected)
      updated.catalog++
      console.log(`  updated blueprint ${name} -> ${result.version} from ${result.url}`)
      continue
    }
    const parts = distributionUrlParts(recorded.entry && recorded.entry.distribution_url)
    if (!parts || !verdict.commit) {
      console.log(
        `  skipped catalog blueprint ${name}: ${verdict.detail || 'no verifiable published version'}`,
      )
      continue
    }
    const template = {
      name,
      repo: parts.repo,
      path: `${parts.blueprintPath}/spec_NN.md`,
      version: verdict.published,
      tag: verdict.tag || null,
      ref: verdict.tag || parts.ref,
      commit: verdict.commit,
    }
    try {
      embeddedSkillNames.push(
        ...(await installBlueprintAtCommit(template, args.blueprintsDir, state, args.skillsDir, {
          force: forceReplace,
        })),
      )
      updated.catalog++
      console.log(
        `  updated catalog blueprint ${name} -> ${verdict.published} (${verdict.commit.slice(0, 7)})`,
      )
    } catch (err) {
      failures++
      if (err.projectedSkills) embeddedSkillNames.push(...err.projectedSkills)
      console.error(`  FAIL catalog blueprint ${name}: ${err.message}`)
    }
  }

  for (const asset of selectedConsole) {
    try {
      await installConsoleAssetAtCommit(asset, consoleDir, state)
      updated.console++
      console.log(
        `  updated console ${path.basename(asset.file || asset.url)} -> ${asset.version} (${asset.commit.slice(0, 7)})`,
      )
    } catch (err) {
      failures++
      console.error(`  FAIL console ${path.basename(asset.file || asset.url)}: ${err.message}`)
    }
  }

  for (const server of selectedMcp) {
    try {
      if (await installMcpAtCommit(server, mcpDir, state)) restartNotices++
      updated.mcp++
      const bundleDest = path.join(mcpDir, `${server.name}.bundle.js`)
      registerMcpAuto({
        bundlePath: bundleDest,
        serverName: server.name,
        targetAgent: args.agent,
      })
      console.log(
        `  updated MCP ${server.name} -> ${server.version} (${server.commit.slice(0, 7)})`,
      )
    } catch (err) {
      failures++
      console.error(`  FAIL MCP ${server.name}: ${err.message}`)
    }
  }

  projectSkillsToAgents({
    canonicalSkillsDir: args.skillsDir,
    targetAgent: args.agent,
    scope: args.scope,
    state,
    // A positional filter names blueprint or skill entries; skills embedded in an updated blueprint have
    // their own directory names, so they must be added or they are never projected to the agents.
    skillNames:
      args.positional.length > 0 ? [...args.positional, ...embeddedSkillNames] : undefined,
  })

  reconcileStateWithDisk(state, {
    skillsDir: args.skillsDir,
    blueprintsDir: args.blueprintsDir,
    mcpDir,
    consoleDir,
  })
  saveState(args.stateFile, state)

  console.log(
    `\nUpdate pass wrote ${updated.skills} skill(s), ${updated.blueprints} template(s), ${updated.console} console asset(s), ${updated.mcp} MCP server(s), and ${updated.catalog} catalog blueprint(s).`,
  )
  if (restartNotices > 0) {
    console.log(
      'See the reload notice above: a client that answers RESTART_REQUIRED needs a restart.',
    )
  }
  if (catalogMessage) console.log(catalogMessage)
  if (failures > 0) {
    console.error(`\n${failures} item(s) failed to update.`)
    process.exit(1)
  }
}

module.exports = {
  reconcileStateWithDisk,
  cmdUpdate,
}
