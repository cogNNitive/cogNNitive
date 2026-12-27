/**
 * scripts/lib/skills-commands/generate.js
 *
 * The `generate` command of skills-manager.
 */

const path = require('path')
const { generateBlueprint } = require('../blueprint-publish.js')
const { DEFAULT_MCP_DIR } = require('./shared.js')

/**
 * Generates the package of one bluepriNNt the domaiNN owns
 * (`generate <name> --domain <dir> [--out <dir>] [--list]`).
 *
 * The package is proven in a throwaway domaiNN before it is written (blueprint-publish.js);
 * the engine is the nn-mcp bundle in `--mcp-dir`. On failure the throwaway path is printed and
 * kept, and nothing reaches the output folder. `--list` prints every path the archive would
 * carry, one per line, and writes nothing.
 *
 * @param {{ positional: string[], domain?: string|null, out?: string|null, mcpDir?: string, list?: boolean }} args
 */
async function cmdGenerate(args) {
  const name = args.positional[0]
  if (!name || !args.domain) throw new Error('generate requires <name> --domain <dir>')
  const result = await generateBlueprint({
    name,
    domain: args.domain,
    out: args.out || undefined,
    mcpBundle: path.join(args.mcpDir || DEFAULT_MCP_DIR, 'nn-mcp.bundle.js'),
    list: args.list === true,
  })
  if (result.ok === false) {
    const kept = result.throwaway ? '\n  throwaway domaiNN kept at ' + result.throwaway : ''
    throw new Error(result.code + ': ' + result.detail + kept)
  }
  if ('list' in result) {
    for (const p of result.paths) console.log(p)
    return result
  }
  console.log(
    '  generated ' + result.name + ' ' + result.version + ' (' + result.files + ' file(s))',
  )
  console.log('  archive: ' + result.archive)
  console.log('  digest: sha256:' + result.digest)
  console.log(
    '  checked: ' + result.checks.instances.length + ' distributed instance(s), check_domain clean',
  )
  return result
}

module.exports = {
  cmdGenerate,
}
