/**
 * actioNN/scripts/lib/cli-args.js
 *
 * Declarative flag table and argv parser for the skills-manager CLI.
 *
 * The seam this file establishes: parsing a command line needs no knowledge of
 * what the command does. Every orchestrator under the sub-200-line guard has the
 * same three responsibilities — parse argv, print usage, dispatch — and only the
 * last one is command-specific. Keeping the first two here means an orchestrator
 * shrinks without changing its CLI surface, and the next carve-out
 * (run-release.js, validate-manifest.js, scanner.js) can `require` this instead
 * of carrying its own copy.
 *
 * Zero dependencies. Requires Node >= 18.
 */

/**
 * Flag name to destination-key table. Shared by the parser and the usage text:
 * a flag cannot be documented without being parseable, and the reverse.
 * @type {Record<string, string>}
 */
const VALUE_FLAGS = {
  '--direction': 'direction',
  '--agent': 'agent',
  '--scope': 'scope',
  '--skills-dir': 'skillsDir',
  '--blueprints-dir': 'blueprintsDir',
  '--templates-dir': 'blueprintsDir',
  '--mcp-dir': 'mcpDir',
  '--console-dir': 'consoleDir',
  '--state': 'state',
  '--name': 'name',
  '--repo': 'repo',
  '--path': 'path',
  '--commit': 'commit',
  '--sha256': 'sha256',
  '--blueprint': 'blueprint',
  '--blueprint-file': 'blueprintFile',
  '--blueprint-url': 'blueprintUrl',
  '--domain': 'domain',
  '--out': 'out',
  '--as': 'as',
  // publish: the delivery target and, for a third-party host, the package address.
  '--to': 'to',
  '--address': 'address',
}

/** Boolean switches, with their accepted aliases, to the destination key each one sets. */
const BOOLEAN_FLAGS = {
  '--yes': 'yes',
  '-y': 'yes',
  '--replace': 'replace',
  '--third-party': 'thirdParty',
  // Explicit consent to replace a unit whose files differ from its recorded digests.
  '--force': 'force',
  // generate: print the archive's paths and write nothing.
  '--list': 'list',
  // publish: print what would be delivered and contact nothing.
  '--dry-run': 'dryRun',
  '--help': 'help',
  '-h': 'help',
}

/**
 * Returns a fresh args object holding every destination key at its default.
 * @returns {object}
 */
function createArgs() {
  return {
    positional: [],
    skillsDir: null,
    blueprintsDir: null,
    mcpDir: null,
    consoleDir: null,
    state: null,
    stateFile: null,
    yes: false,
    // archive installs: replace a unit from another origin; consent to a third-party channel
    replace: false,
    thirdParty: false,
    // install/update: replace a unit whose files differ from its recorded digests
    force: false,
    list: false,
    dryRun: false,
    help: false,
    direction: 'local-to-global',
    agent: 'auto',
    scope: 'global',
    // install-external flags
    name: null,
    repo: null,
    path: null,
    commit: null,
    sha256: null,
    // on-demand catalog install flag
    blueprint: null,
    blueprintFile: null,
    blueprintUrl: null,
    // publish / fork flags
    domain: null,
    out: null,
    as: null,
    to: null,
    address: null,
  }
}

/**
 * Parses CLI command line arguments into structured SkillManagerArgs.
 * @param {string[]} argv
 * @returns {{ positional: string[], skillsDir: string | null, blueprintsDir: string | null, mcpDir: string | null, consoleDir: string | null, state: string | null, stateFile: string | null, yes: boolean, replace: boolean, thirdParty: boolean, force: boolean, list: boolean, dryRun: boolean, help: boolean, direction: string, agent: string, scope: string, name: string | null, repo: string | null, path: string | null, commit: string | null, sha256: string | null, blueprint: string | null, blueprintFile: string | null, blueprintUrl: string | null, domain: string | null, out: string | null, as: string | null, to: string | null, address: string | null }}
 */
function parseArgs(argv) {
  const args = createArgs()
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (BOOLEAN_FLAGS[arg]) {
      args[BOOLEAN_FLAGS[arg]] = true
    } else if (VALUE_FLAGS[arg]) {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`Option ${arg} requires a value`)
      }
      args[VALUE_FLAGS[arg]] = value
      i++
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option: ${arg}`)
    } else {
      args.positional.push(arg)
    }
  }
  return args
}

/**
 * Model of what the CLI accepts, for usage text and coverage checks.
 * Views over the flag tables; there is no second copy to drift.
 */
const surface = {
  valueFlags: Object.keys(VALUE_FLAGS),
  booleanFlags: Object.keys(BOOLEAN_FLAGS),
  destinations: [...new Set(Object.values(VALUE_FLAGS))].sort(),
  commands: ['bootstrap', 'status', 'install', 'install-external', 'update', 'sync'],
}

module.exports = { parseArgs, createArgs, surface, VALUE_FLAGS, BOOLEAN_FLAGS }
