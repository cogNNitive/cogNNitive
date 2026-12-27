/**
 * scripts/lib/skills-commands/install.js
 *
 * The `install` command of skills-manager.
 */

const fs = require('fs')
const path = require('path')
const { parseManifest } = require('../yaml-parser.js')
const { registerMcpAuto } = require('../mcp-config-adapter.js')
const {
  DEFAULT_MCP_DIR,
  DEFAULT_CONSOLE_DIR,
  fetchManifestString,
  loadState,
  saveState,
  installSkillAtCommit,
  installBlueprintAtCommit,
  installMcpAtCommit,
  installConsoleAssetAtCommit,
  consentOrAbort,
} = require('./shared.js')
const { projectSkillsToAgents } = require('./projection.js')

/**
 * Executes install command installing missing skills and templates with consent.
 * @param {{ skillsDir: string, blueprintsDir: string, consoleDir?: string, mcpDir?: string, stateFile: string, yes: boolean, agent?: string, scope?: string }} args
 * @returns {Promise<void>}
 */
async function cmdInstall(args) {
  const manifestRaw = await fetchManifestString()
  const { skills, blueprints, consoleAssets, mcp } = parseManifest(manifestRaw)
  const state = loadState(args.stateFile)
  const consoleDir = args.consoleDir || DEFAULT_CONSOLE_DIR
  const mcpDir = args.mcpDir || DEFAULT_MCP_DIR

  const toInstallSkills = skills.filter(
    (skill) => !fs.existsSync(path.join(args.skillsDir, skill.name)),
  )
  const toInstallBlueprints = blueprints.filter((template) => {
    const fileName = template.name.endsWith('.md') ? template.name : `${template.name}.md`
    return (
      !fs.existsSync(path.join(args.blueprintsDir, fileName)) &&
      !fs.existsSync(path.join(args.blueprintsDir, template.name))
    )
  })
  const toInstallConsole = (consoleAssets || []).filter((asset) => {
    const fileName = path.basename(asset.file || asset.url)
    return !fs.existsSync(path.join(consoleDir, fileName))
  })
  const toInstallMcp = (mcp || []).filter((server) => {
    return !fs.existsSync(path.join(mcpDir, `${server.name}.bundle.js`))
  })

  if (
    toInstallSkills.length === 0 &&
    toInstallBlueprints.length === 0 &&
    toInstallConsole.length === 0 &&
    toInstallMcp.length === 0
  ) {
    console.log('All skills, templates, and console assets present.')
    return
  }

  const names = [
    ...toInstallSkills.map((s) => `skill:${s.name}`),
    ...toInstallBlueprints.map((t) => `template:${t.name}`),
    ...toInstallConsole.map((a) => `console:${path.basename(a.file || a.url)}`),
    ...toInstallMcp.map((m) => `mcp:${m.name}`),
  ]

  const menu =
    `The following items are missing:\n` +
    (toInstallSkills.length > 0
      ? `Skills:\n  - ${toInstallSkills.map((s) => `${s.name} (${s.version})`).join('\n  - ')}\n`
      : '') +
    (toInstallBlueprints.length > 0
      ? `Templates:\n  - ${toInstallBlueprints.map((t) => `${t.name} (${t.version})`).join('\n  - ')}\n`
      : '') +
    (toInstallConsole.length > 0
      ? `Console assets:\n  - ${toInstallConsole.map((a) => `${path.basename(a.file || a.url)} (${a.version})`).join('\n  - ')}\n`
      : '') +
    (toInstallMcp.length > 0
      ? `MCP servers:\n  - ${toInstallMcp.map((m) => `${m.name} (${m.version})`).join('\n  - ')}\n`
      : '') +
    `\n[a] Install all missing (Recommended)\n[b] Skip\n`

  const proceed = await consentOrAbort(
    'install missing skills, templates, console assets, and MCP servers',
    names,
    menu,
    args.yes,
  )
  if (!proceed) return

  let failures = 0
  const embeddedSkillNames = []

  for (const skill of toInstallSkills) {
    try {
      await installSkillAtCommit(skill, args.skillsDir, state)
      console.log(
        `  installed skill ${skill.name} (${skill.version}) @ ${skill.commit.slice(0, 7)}`,
      )
    } catch (err) {
      failures++
      console.error(`  FAIL skill ${skill.name}: ${err.message}`)
    }
  }

  for (const template of toInstallBlueprints) {
    try {
      embeddedSkillNames.push(
        ...(await installBlueprintAtCommit(template, args.blueprintsDir, state, args.skillsDir)),
      )
      console.log(
        `  installed template ${template.name} (${template.version}) @ ${template.commit.slice(0, 7)}`,
      )
    } catch (err) {
      failures++
      if (err.projectedSkills) embeddedSkillNames.push(...err.projectedSkills)
      console.error(`  FAIL template ${template.name}: ${err.message}`)
    }
  }

  for (const asset of toInstallConsole) {
    try {
      await installConsoleAssetAtCommit(asset, consoleDir, state)
      console.log(
        `  installed console ${path.basename(asset.file || asset.url)} (${asset.version}) @ ${asset.commit.slice(0, 7)}`,
      )
    } catch (err) {
      failures++
      console.error(`  FAIL console ${path.basename(asset.file || asset.url)}: ${err.message}`)
    }
  }

  for (const server of toInstallMcp) {
    try {
      await installMcpAtCommit(server, mcpDir, state)
      registerMcpAuto({
        bundlePath: path.join(mcpDir, `${server.name}.bundle.js`),
        serverName: server.name,
        targetAgent: args.agent,
      })
      console.log(
        `  installed MCP ${server.name} (${server.version}) @ ${server.commit.slice(0, 7)}`,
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
    skillNames: [...toInstallSkills.map((s) => s.name), ...embeddedSkillNames],
  })

  saveState(args.stateFile, state)

  if (failures > 0) {
    console.error(`\n${failures} item(s) failed to install.`)
    process.exit(1)
  }
  console.log(
    `\nInstalled ${toInstallSkills.length} skill(s), ${toInstallBlueprints.length} template(s), ${toInstallConsole.length} console asset(s), and ${toInstallMcp.length} MCP server(s).`,
  )
}

module.exports = {
  cmdInstall,
}
