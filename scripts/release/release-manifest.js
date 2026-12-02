/**
 * scripts/release/release-manifest.js
 *
 * Builds the manifest a release leg publishes, from the monorepo checkout and the mirror clone.
 *
 * Lives beside `run-release.js` because that orchestrator is capped at 200 physical lines, and
 * because it runs twice per leg: once before anything is pushed, so a manifest that cannot be
 * assembled (a retained entry with no pin, a version below the previous pin) fails the leg while
 * it has published nothing (#1228), and once more after the pushes, with the commit that was
 * really published.
 */

const fs = require('node:fs')
const path = require('node:path')
const { assembleManifest } = require('./assemble-manifest.js')
const { readEntryVersion } = require('../manifest/lib/entry-version.js')
const { parseFocusedYaml } = require('../lib/yaml-parser.js')

function parseSourceYaml(repoRoot) {
  const p = path.join(repoRoot, 'manifest', 'source.yaml')
  if (!fs.existsSync(p)) return { skills: [], blueprints: [], consoleAssets: [], workflows: [] }
  const doc = parseFocusedYaml(fs.readFileSync(p, 'utf8')) || {}
  return {
    version: doc.version || '1.0.0',
    entrypoint: doc.entrypoint || 'nn-router',
    skills: Array.isArray(doc.skills) ? doc.skills : [],
    blueprints: Array.isArray(doc.blueprints) ? doc.blueprints : [],
    consoleAssets: Array.isArray(doc.console_assets) ? doc.console_assets : [],
    workflows: Array.isArray(doc.workflows) ? doc.workflows : [],
  }
}

/**
 * @param {object} input
 * @param {string} input.repoRoot the monorepo checkout (the tag's tree)
 * @param {string} input.work the mirror clone
 * @param {string} input.tag
 * @param {string} input.version
 * @param {string} input.contentSha the commit the mirror tag names (or will name)
 * @param {(args: string[]) => string} input.git runs git in the mirror clone
 * @returns {{ manifestText: string, snapshotPath: string, prevManifestText: string, prevManifestPath: string }}
 * @throws {import('./assemble-manifest.js').AssembleManifestError}
 */
function buildReleaseManifest({ repoRoot, work, tag, version, contentSha, git }) {
  const prevManifestPath = path.join(work, 'docs', 'use', 'manifest.md')
  const prevManifestText = fs.existsSync(prevManifestPath)
    ? fs.readFileSync(prevManifestPath, 'utf8')
    : ''
  const readVersion = (entry) => {
    const pList =
      entry.section === 'skills'
        ? entry.path
          ? [entry.path, 'SKILL.md']
          : ['skills', entry.name || '', 'SKILL.md']
        : entry.section === 'blueprints'
          ? entry.path
            ? [entry.path]
            : ['iNNfo', 'specs', entry.name || '']
          : entry.section === 'mcp'
            ? ['iNNfo', 'packages', 'nn-mcp', 'package.json']
            : ['iNNfo', 'specs', 'bluepriNNts', 'console', 'package.json']
    const target = path.join(repoRoot, ...pList.filter(Boolean))
    return (
      (fs.existsSync(target)
        ? readEntryVersion({ section: entry.section, content: fs.readFileSync(target, 'utf8') })
        : null) || version
    )
  }
  const bodyPath = path.join(repoRoot, 'manifest', 'body.md')
  const { manifestText, snapshotPath } = assembleManifest({
    releaseTag: tag,
    contentSha,
    source: parseSourceYaml(repoRoot),
    prevManifestText,
    readVersion,
    resolveGitRef: (ref) => {
      try {
        return git(['rev-parse', `${ref}^{commit}`])
      } catch {
        return null
      }
    },
    body: fs.existsSync(bodyPath) ? fs.readFileSync(bodyPath, 'utf8') : undefined,
  })
  return { manifestText, snapshotPath, prevManifestText, prevManifestPath }
}

module.exports = { buildReleaseManifest, parseSourceYaml }
