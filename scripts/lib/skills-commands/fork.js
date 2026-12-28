/**
 * scripts/lib/skills-commands/fork.js
 *
 * The `fork` command of skills-manager.
 */

const { forkBlueprint } = require('../blueprint-publish.js')

/**
 * Forks an installed bluepriNNt as an owned one (`fork <installed-name> --as <new-name> --domain <dir>`).
 *
 * @param {{ positional: string[], as?: string|null, domain?: string|null }} args
 */
async function cmdFork(args) {
  const from = args.positional[0]
  if (!from || !args.as || !args.domain) {
    throw new Error('fork requires <installed-name> --as <new-name> --domain <dir>')
  }
  const result = forkBlueprint({ from, as: args.as, domain: args.domain })
  if (result.ok === false) throw new Error(result.code + ': ' + result.detail)
  console.log(
    '  forked ' + from + ' as ' + result.name + ' (owned, edited in place): ' + result.path,
  )
  return result
}

module.exports = {
  cmdFork,
}
