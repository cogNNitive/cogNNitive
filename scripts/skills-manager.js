#!/usr/bin/env node

/**
 * actioNN/scripts/skills-manager.js
 *
 * Lockfile-lite manager for cogNNitive skills and Level 2 templates.
 * Lean CLI orchestrator handling argument parsing, usage help, and command dispatch.
 * Delegates core command logic, state management, and atomic FS to modular libraries.
 *
 * Zero dependencies. Requires Node >= 18.
 */

const path = require('path')
const commands = require('./lib/skills-commands.js')
const { parseArgs } = require('./lib/cli-args.js')
const { usage } = require('./lib/cli-usage.js')

/**
 * Main execution entry point for skills manager.
 * @returns {Promise<void>}
 */
async function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (err) {
    console.error(`skills-manager: ${err.message}`)
    process.exit(1)
  }

  const command = args.positional.shift()
  // `--help` and a bare `help` are the documented way to read the banner; they used to
  // be an "Unknown option" and a "usage + exit 1", so nobody could find the flags.
  if (args.help || command === 'help') {
    usage()
    return
  }
  if (
    !command ||
    ![
      'bootstrap',
      'status',
      'install',
      'install-external',
      'update',
      'sync',
      'generate',
      'publish',
      'fork',
    ].includes(command)
  ) {
    usage()
    process.exit(1)
  }

  const isWorkspaceScope = args.scope === 'workspace'
  const defaultSkills = isWorkspaceScope ? './.agents/skills' : commands.DEFAULT_SKILLS_DIR
  const defaultBlueprints = isWorkspaceScope
    ? './specs/bluepriNNts'
    : commands.DEFAULT_BLUEPRINTS_DIR
  const defaultMcp = isWorkspaceScope ? './.agents/mcp' : commands.DEFAULT_MCP_DIR
  const defaultConsole = isWorkspaceScope ? './.agents/console' : commands.DEFAULT_CONSOLE_DIR
  const defaultState = isWorkspaceScope
    ? './.agents/bootstrap-state.json'
    : commands.DEFAULT_STATE_FILE

  const resolvedArgs = {
    positional: args.positional,
    skillsDir: path.resolve(args.skillsDir || defaultSkills),
    blueprintsDir: path.resolve(args.blueprintsDir || defaultBlueprints),
    mcpDir: path.resolve(args.mcpDir || defaultMcp),
    consoleDir: path.resolve(args.consoleDir || defaultConsole),
    stateFile: path.resolve(args.state || defaultState),
    yes: args.yes,
    replace: args.replace,
    thirdParty: args.thirdParty,
    force: args.force,
    direction: args.direction,
    agent: args.agent,
    scope: args.scope,
    name: args.name,
    repo: args.repo,
    path: args.path,
    commit: args.commit,
    sha256: args.sha256,
    blueprint: args.blueprint,
    blueprintFile: args.blueprintFile,
    blueprintUrl: args.blueprintUrl,
    domain: args.domain,
    out: args.out,
    as: args.as,
    list: args.list,
    to: args.to,
    address: args.address,
    dryRun: args.dryRun,
  }

  try {
    if (command === 'bootstrap') await commands.cmdBootstrap(resolvedArgs)
    else if (command === 'status') await commands.cmdStatus(resolvedArgs)
    else if (command === 'install' && resolvedArgs.blueprintFile)
      await commands.cmdInstallBlueprintFile(resolvedArgs)
    else if (command === 'install' && resolvedArgs.blueprintUrl)
      await commands.cmdInstallBlueprintUrl(resolvedArgs)
    else if (command === 'install' && resolvedArgs.blueprint)
      await commands.cmdInstallBlueprint(resolvedArgs)
    else if (command === 'install') await commands.cmdInstall(resolvedArgs)
    else if (command === 'install-external') await commands.cmdInstallExternal(resolvedArgs)
    else if (command === 'update') await commands.cmdUpdate(resolvedArgs)
    else if (command === 'generate') await commands.cmdGenerate(resolvedArgs)
    else if (command === 'publish') await commands.cmdPublish(resolvedArgs)
    else if (command === 'fork') await commands.cmdFork(resolvedArgs)
    else await commands.cmdSync(resolvedArgs)
  } catch (err) {
    console.error(`skills-manager: ${err.message}`)
    process.exit(1)
  }
}

module.exports = Object.defineProperties(
  {
    ...commands,
    parseArgs,
    usage,
    main,
  },
  {
    MANIFEST_URL: {
      get() {
        return commands.getManifestUrl()
      },
      enumerable: true,
    },
  },
)

if (require.main === module) {
  main()
}
