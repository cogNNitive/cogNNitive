/**
 * scripts/lib/skills-commands/publish.js
 *
 * The `publish` command of skills-manager.
 */

const { publishBlueprint } = require('../blueprint-publish.js')

/**
 * Delivers the candidate `generate` wrote
 * (`publish <name> --domain <dir> --to curated|third-party [--address <base-url>] [--out <dir>] [--dry-run]`).
 *
 * Never builds. The gate is a completed `package-domain-as-blueprint` run whose package-report
 * digest is the candidate's and which recorded a passing showcase check (blueprint-publish.js);
 * no flag skips it, so `--force` is refused rather than ignored.
 *
 * @param {{ positional: string[], domain?: string|null, out?: string|null, to?: string|null, address?: string|null, dryRun?: boolean, force?: boolean }} args
 */
async function cmdPublish(args) {
  const name = args.positional[0]
  if (!name || !args.domain || !['curated', 'third-party'].includes(args.to || '')) {
    throw new Error('publish requires <name> --domain <dir> --to curated|third-party')
  }
  if (args.force) {
    throw new Error('publish has no --force: the packaging procedure gate cannot be skipped')
  }
  const result = await publishBlueprint({
    name,
    domain: args.domain,
    to: args.to,
    out: args.out || undefined,
    address: args.address || undefined,
    dryRun: args.dryRun === true,
  })
  if (result.ok === false) {
    const kept = result.throwaway ? '\n  scratch clone kept at ' + result.throwaway : ''
    throw new Error(result.code + ': ' + result.detail + kept)
  }
  return result
}

module.exports = {
  cmdPublish,
}
