/**
 * scripts/lib/skills-commands/bootstrap.js
 *
 * The `bootstrap` command of skills-manager.
 */

const fs = require('fs')
const path = require('path')
const { fetchString } = require('../github-client.js')
const { parseManifest } = require('../yaml-parser.js')
const { registerMcpAuto } = require('../mcp-config-adapter.js')
const {
  DEFAULT_MCP_DIR,
  DEFAULT_CONSOLE_DIR,
  getManifestUrl,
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
 * Executes complete, deterministic bootstrap:
 * 1. Installs/updates all manifest skills
 * 2. Installs/updates all manifest templates (all 10 Level 2 templates)
 * 3. Downloads all MCP bundles (e.g. nn-mcp) and their imported chunks
 * 4. Registers MCP server in the target agent's config (OpenCode, Claude, Antigravity, or auto)
 * 5. Saves state file cleanly without BOM
 * 6. Displays clean summary with available workflows
 *
 * @param {{
 *   skillsDir: string,
 *   blueprintsDir: string,
 *   mcpDir?: string,
 *   consoleDir?: string,
 *   stateFile: string,
 *   agent?: string,
 *   scope?: string,
 *   yes: boolean,
 *   manifestUrl?: string,
 * }} args
 * @returns {Promise<void>}
 */
async function cmdBootstrap(args) {
  const url = args.manifestUrl || getManifestUrl()
  console.log('=== cogNNitive Bootstrap ===')
  console.log(`Fetching manifest from: ${url}`)
  const manifestRaw = await fetchString(url)
  const manifest = parseManifest(manifestRaw)
  const state = loadState(args.stateFile)
  let installedOrUpdated = 0

  const mcpDir = args.mcpDir || DEFAULT_MCP_DIR
  const consoleDir = args.consoleDir || DEFAULT_CONSOLE_DIR
  fs.mkdirSync(args.skillsDir, { recursive: true })
  fs.mkdirSync(args.blueprintsDir, { recursive: true })
  fs.mkdirSync(mcpDir, { recursive: true })
  fs.mkdirSync(consoleDir, { recursive: true })

  const names = [
    ...manifest.skills.map((s) => `skill:${s.name}`),
    ...manifest.blueprints.map((t) => `template:${t.name}`),
    ...(manifest.consoleAssets || []).map((a) => `console:${path.basename(a.file || a.url)}`),
  ]

  const proceed = await consentOrAbort(
    'bootstrap cogNNitive ecosystem',
    names,
    `Bootstrapping ${manifest.skills.length} skills, ${manifest.blueprints.length} templates, MCP servers, and console assets.\n\n[a] Bootstrap now (Recommended)\n[b] Cancel\n`,
    args.yes,
  )
  if (!proceed) return

  // 1. Skills
  console.log(`\nInstalling/verifying ${manifest.skills.length} skill(s)...`)
  for (const skill of manifest.skills) {
    const entry = state.skills[skill.name]
    const dirPresent = fs.existsSync(path.join(args.skillsDir, skill.name))
    if (!dirPresent || !entry || entry.commit !== skill.commit) {
      await installSkillAtCommit(skill, args.skillsDir, state)
      installedOrUpdated++
      console.log(`  ✓ skill ${skill.name} (${skill.version}) @ ${skill.commit.slice(0, 7)}`)
    } else {
      console.log(`  ✓ skill ${skill.name} (${skill.version}) up-to-date`)
    }
  }

  // 2. Templates
  console.log(`\nInstalling/verifying ${manifest.blueprints.length} template(s)...`)
  for (const tmpl of manifest.blueprints) {
    const fileName = tmpl.name.endsWith('.md') ? tmpl.name : `${tmpl.name}.md`
    const tmplPresent =
      fs.existsSync(path.join(args.blueprintsDir, fileName)) ||
      fs.existsSync(path.join(args.blueprintsDir, tmpl.name))
    const entry = state.blueprints[tmpl.name]
    if (!tmplPresent || !entry || entry.commit !== tmpl.commit) {
      await installBlueprintAtCommit(tmpl, args.blueprintsDir, state, args.skillsDir)
      installedOrUpdated++
      console.log(`  ✓ template ${tmpl.name} (${tmpl.version}) @ ${tmpl.commit.slice(0, 7)}`)
    } else {
      console.log(`  ✓ template ${tmpl.name} (${tmpl.version}) up-to-date`)
    }
  }

  // 3. MCP servers — parseManifest already hoists skills[].mcp into manifest.mcp.
  const mcpList = manifest.mcp || []

  if (mcpList.length > 0) {
    console.log(`\nInstalling/verifying ${mcpList.length} MCP server(s)...`)
    for (const mcp of mcpList) {
      const bundleDest = path.join(mcpDir, `${mcp.name}.bundle.js`)
      const entry = state.mcp ? state.mcp[mcp.name] : null
      if (!fs.existsSync(bundleDest) || !entry || entry.commit !== mcp.commit) {
        await installMcpAtCommit(mcp, mcpDir, state)
        installedOrUpdated++
        console.log(`  ✓ bundle ${mcp.name} (${mcp.version}) @ ${mcp.commit.slice(0, 7)}`)
      } else {
        console.log(`  ✓ bundle ${mcp.name} (${mcp.version}) up-to-date`)
      }

      // 4. Auto-register in agent config
      const mcpRegistrations = registerMcpAuto({
        bundlePath: bundleDest,
        serverName: mcp.name,
        targetAgent: args.agent,
      })

      for (const reg of mcpRegistrations) {
        console.log(
          `  ✓ MCP registered for ${reg.agent}: ${reg.file} (${reg.updated ? 'configured' : 'already configured'})`,
        )
      }
    }
  }

  // 5. Console assets
  if (manifest.consoleAssets && manifest.consoleAssets.length > 0) {
    console.log(`\nInstalling/verifying ${manifest.consoleAssets.length} console asset(s)...`)
    for (const asset of manifest.consoleAssets) {
      const fileName = path.basename(asset.file || asset.url)
      const dest = path.join(consoleDir, fileName)
      const entry = state.console ? state.console[fileName] : null
      if (!fs.existsSync(dest) || !entry || entry.commit !== asset.commit) {
        await installConsoleAssetAtCommit(asset, consoleDir, state)
        installedOrUpdated++
        console.log(`  ✓ console ${fileName} (${asset.version}) @ ${asset.commit.slice(0, 7)}`)
      } else {
        console.log(`  ✓ console ${fileName} (${asset.version}) up-to-date`)
      }
    }
  }

  // 6. Project skills to agent directories (OpenCode, Claude Code, Antigravity)
  projectSkillsToAgents({
    canonicalSkillsDir: args.skillsDir,
    targetAgent: args.agent,
    scope: args.scope,
    state,
  })

  // 7. Save state
  saveState(args.stateFile, state)

  // 8. Summary and workflows
  console.log(
    installedOrUpdated > 0
      ? `\nBootstrap completed successfully! Installed/updated ${installedOrUpdated} component(s).`
      : `\nBootstrap completed successfully! All components already up-to-date.`,
  )
  if (manifest.workflows && manifest.workflows.length > 0) {
    console.log(`\nAvailable workflows:`)
    manifest.workflows.forEach((wf, idx) => {
      console.log(`  ${idx + 1}. ${wf.label} (${wf.skill}) — ${wf.description}`)
    })
  }
}

module.exports = {
  cmdBootstrap,
}
