'use strict'

/**
 * scripts/release/nn-core-api-cdn.js
 *
 * Publishes the nn-core public-API bundle (`scripts/build/build-nn-core-api.mjs`, #1255) to the CDN
 * folder, beside `nn-mcp-v<version>.bundle.js`. It rides the existing `nn-mcp` release key, so
 * it shares that tag's version and introduces no key and no credential.
 *
 *   docs/innfo/cdn/nn-core-api-v<version>.cjs
 *   docs/innfo/cdn/nn-core-api-v<version>.d.ts
 *   docs/innfo/cdn/nn-core-api-v<version>.cjs.sha256     (`sha256sum -c` works on the pair)
 *
 * Both callers, `run-release.js` (the release leg) and `stage-mcp-bundle.mjs` (the CI `site`
 * job), go through here so the CDN layout lives in one place.
 */

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const SOURCE_DIR = ['iNNfo', 'packages', 'nn-core', 'bin']
const SOURCE = Object.freeze({
  bundle: 'nn-core-api.cjs',
  types: 'nn-core-api.d.ts',
  digest: 'nn-core-api.cjs.sha256',
})

/** @param {string} version */
function nnCoreApiCdnNames(version) {
  return {
    bundle: `nn-core-api-v${version}.cjs`,
    types: `nn-core-api-v${version}.d.ts`,
    digest: `nn-core-api-v${version}.cjs.sha256`,
  }
}

/**
 * Copies the committed API files into `cdnDir` under their versioned names.
 *
 * Returns the names it wrote, or an empty list when the repository carries no bundle (a key
 * leg on a tree that predates it). Throws, writing nothing, when the committed digest does not
 * match the committed bundle: a digest published beside the wrong bytes is worse than none.
 *
 * @param {string} repoRoot
 * @param {string} cdnDir
 * @param {string} version
 * @returns {string[]}
 */
function stageNnCoreApi(repoRoot, cdnDir, version) {
  const dir = path.join(repoRoot, ...SOURCE_DIR)
  const present = Object.values(SOURCE).filter((name) => fs.existsSync(path.join(dir, name)))
  if (present.length === 0) return []
  if (present.length !== Object.keys(SOURCE).length) {
    throw new Error(
      `nn-core API bundle is incomplete in ${SOURCE_DIR.join('/')}: found ${present.join(', ')}. ` +
        'Rebuild it with `node scripts/build/build-nn-core-api.mjs`.',
    )
  }

  const bundle = fs.readFileSync(path.join(dir, SOURCE.bundle))
  const hex = crypto.createHash('sha256').update(bundle).digest('hex')
  const recorded = fs.readFileSync(path.join(dir, SOURCE.digest), 'utf8').trim().split(/\s+/)[0]
  if (recorded !== hex) {
    throw new Error(
      `nn-core API sha256 mismatch: ${SOURCE.digest} records ${recorded} but ${SOURCE.bundle} hashes to ${hex}.`,
    )
  }

  const names = nnCoreApiCdnNames(version)
  fs.mkdirSync(cdnDir, { recursive: true })
  fs.writeFileSync(path.join(cdnDir, names.bundle), bundle)
  fs.copyFileSync(path.join(dir, SOURCE.types), path.join(cdnDir, names.types))
  fs.writeFileSync(path.join(cdnDir, names.digest), `${hex}  ${names.bundle}\n`)
  return [names.bundle, names.types, names.digest]
}

module.exports = { nnCoreApiCdnNames, stageNnCoreApi }
