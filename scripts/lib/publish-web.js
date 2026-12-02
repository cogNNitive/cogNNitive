/**
 * scripts/lib/publish-web.js
 *
 * Core publishing engine for distributing docs and release surfaces to cogNNitive-web.
 */

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { diffTrees, collectTree } = require('./publish-diff.js')
const { assertNotDestructive } = require('./publish-web-diff-guard.js')
const { assertNoSource } = require('./publish-web-guard.js')
const { buildGitAuthEnv, runGit, PublishError } = require('./publish-web-git.js')
const {
  DEFAULT_PRESERVE,
  isReleaseOwnedPath,
  replaceSiteTree,
  copyDistributionPath,
  assertNoReleaseOwnedInArtifact,
} = require('./publish-web-tree.js')
const { DISTRIBUTION_PATHS, RELEASE_STAMPED_PATHS } = require('../release/release-keys.js')
const { versionFilePaths } = require('../release/blueprint-versions.js')

/**
 * Runs the public-web publishing workflow.
 *
 * @param {object} config
 * @param {string} config.repoRoot
 * @param {string} [config.docsRoot]
 * @param {string} [config.targetRepo]
 * @param {string} [config.subdir]
 * @param {boolean} [config.skipDistribution]
 * @param {string[]} [config.distributionPaths]
 * @param {string} [config.token]
 * @param {boolean} [config.dryRun]
 * @param {number|string} [config.maxRemovals] override the destructive-diff ceiling (WEB_PUBLISH_MAX_REMOVALS)
 * @param {object} [options]
 * @param {string} [options.tmpRoot]
 * @param {string} [options.remoteUrl]
 * @param {object} [options.logger]
 */
async function runPublish(config, options = {}) {
  const logger = options.logger || console
  const repoRoot = path.resolve(config.repoRoot)
  const docsRoot = config.docsRoot ? path.resolve(config.docsRoot) : path.join(repoRoot, 'docs')
  const targetRepo = config.targetRepo || 'cogNNitive/cogNNitive-web'
  const subdir = (config.subdir || 'docs').replace(/^\/+|\/+$/g, '')
  const skipDistribution = Boolean(config.skipDistribution)
  const distributionPaths = config.distributionPaths || DISTRIBUTION_PATHS
  const token = config.token
  const dryRun = Boolean(config.dryRun)

  const tmpRoot = options.tmpRoot || os.tmpdir()
  const remoteUrl = options.remoteUrl

  if (!fs.existsSync(docsRoot)) {
    throw new PublishError(
      `built docs not found at ${docsRoot} — run \`npm run build:docs\` first.`,
    )
  }

  if (!token && !dryRun && !remoteUrl) {
    throw new PublishError('WEB_PUBLISH_TOKEN is required (Contents: write on the target repo).')
  }

  // 1. Guard docsRoot BEFORE creating temp directories or touching network
  assertNoSource(repoRoot, [docsRoot])
  assertNoReleaseOwnedInArtifact(docsRoot)

  const work = fs.mkdtempSync(path.join(tmpRoot, 'publish-web-'))
  try {
    const { env: authEnv, secrets } = buildGitAuthEnv(token)
    const cloneUrl = remoteUrl || `https://github.com/${targetRepo}.git`

    logger.log(`publish-web: cloning ${targetRepo}...`)
    runGit(['clone', '--depth', '1', cloneUrl, work], {
      cwd: repoRoot,
      env: authEnv,
      secrets,
    })

    // Check clone .git/config for token safety
    const gitConfigPath = path.join(work, '.git', 'config')
    if (fs.existsSync(gitConfigPath) && token) {
      const configText = fs.readFileSync(gitConfigPath, 'utf8')
      if (configText.includes(token)) {
        throw new PublishError('Security violation: token leaked into .git/config')
      }
    }

    // 2. Site: diff and replace (filter out preserved/release-owned paths that replaceSiteTree keeps,
    //    so logs and the destructive-diff guard measure only real site removals, never CDN/manifest assets).
    const targetTree = path.join(work, subdir)
    const rawSiteDiff = diffTrees(
      docsRoot,
      fs.existsSync(targetTree) ? targetTree : path.join(work, '__absent__'),
    )
    const preservedSet = new Set(DEFAULT_PRESERVE)
    const effectiveRemoved = rawSiteDiff.removed.filter(
      (rel) => !preservedSet.has(rel) && !isReleaseOwnedPath(rel),
    )
    const siteDiff = {
      added: rawSiteDiff.added,
      modified: rawSiteDiff.modified,
      removed: effectiveRemoved,
      identical:
        rawSiteDiff.added.length === 0 &&
        rawSiteDiff.modified.length === 0 &&
        effectiveRemoved.length === 0,
    }

    // A publish that empties or guts the site is never legitimate. Checked against the
    // built artifact and the computed removals before `replaceSiteTree` deletes anything.
    const sourceFileCount = collectTree(docsRoot).size
    assertNotDestructive({
      siteDiff,
      sourceFileCount,
      maxRemovals: config.maxRemovals ?? process.env.WEB_PUBLISH_MAX_REMOVALS,
      subdir,
    })

    if (siteDiff.identical) {
      logger.log('publish-web: site artifact is byte-identical.')
    } else {
      logger.log(
        `publish-web: site → ${siteDiff.added.length} added, ${siteDiff.modified.length} modified, ${siteDiff.removed.length} removed.`,
      )
      replaceSiteTree(docsRoot, targetTree)
    }

    // 3. Distribution surface: copy verbatim
    if (!skipDistribution) {
      // The blueprint `versions.json` accumulators live inside `iNNfo/specs`, which this copy
      // replaces wholesale. Without carrying them across, every push to main would erase the
      // provenance the release pipeline writes, and every channel would answer `no-versions`.
      //
      // The catalog the release stamps is the same class of target-owned state: `stampCatalog`
      // writes the tag being published into it, so the monorepo copy is cosmetic and one tag
      // behind. A publish runs after the release legs in the same push, and copying that
      // cosmetic copy over the stamp made every release advertise the previous tag (#1233).
      const preserved = [...versionFilePaths(work), ...RELEASE_STAMPED_PATHS]
      let copiedCount = 0
      for (const rel of distributionPaths) {
        if (copyDistributionPath(repoRoot, rel, work, { preserve: preserved })) copiedCount++
      }
      logger.log(`publish-web: staged ${copiedCount} distribution path(s).`)
    }

    // 4. Guard staged distribution tree before committing/pushing
    const stagedSurfaces = skipDistribution ? [subdir] : [subdir, ...distributionPaths]
    assertNoSource(work, stagedSurfaces)

    if (dryRun) {
      logger.log('publish-web: DRY RUN — no commit/push performed.')
      return { dryRun: true, siteDiff }
    }

    runGit(['config', 'user.name', 'cogNNitive publish bot'], { cwd: work, env: authEnv, secrets })
    runGit(['config', 'user.email', 'publish@cognnitive.com'], { cwd: work, env: authEnv, secrets })

    const addPaths = skipDistribution ? [subdir] : [subdir, ...distributionPaths]
    runGit(['add', '--', ...addPaths], { cwd: work, env: authEnv, secrets })

    const staged = runGit(['diff', '--cached', '--name-only'], { cwd: work, env: authEnv, secrets })
    if (!staged) {
      logger.log('publish-web: nothing staged — no-op (no empty commit).')
      return { staged: false, siteDiff }
    }

    const stamp = new Date().toISOString()
    runGit(
      [
        'commit',
        '-m',
        `chore: publish from cogNNitive@${process.env.GITHUB_SHA || 'local'} (${stamp})`,
      ],
      { cwd: work, env: authEnv, secrets },
    )
    // release.yml pushes to the same main under a different concurrency group, so a push can lose the race.
    for (let attempt = 1; ; attempt++) {
      try {
        runGit(['push', 'origin', 'HEAD:main'], { cwd: work, env: authEnv, secrets })
        break
      } catch (err) {
        if (attempt >= 3) throw err
        try {
          runGit(['pull', '--rebase', 'origin', 'main'], { cwd: work, env: authEnv, secrets })
        } catch (rebaseErr) {
          // The target moved with different bytes on the same paths (the release
          // workflow publishes there too). A rebase cannot reconcile two publishes,
          // and resolving it by hand would push this run's stale tree over the newer
          // one, so leave the clone clean and report that nothing shipped.
          try {
            runGit(['rebase', '--abort'], { cwd: work, env: authEnv, secrets })
          } catch {
            // No rebase in progress: the pull failed before it started one.
          }
          throw new PublishError(
            'the target repository moved while this run was publishing and the rebase ' +
              'conflicts: nothing was published. Re-run once the concurrent publish has landed.',
            rebaseErr,
          )
        }
      }
    }

    logger.log('publish-web: pushed to', targetRepo)
    return { published: true, siteDiff }
  } finally {
    fs.rmSync(work, { recursive: true, force: true })
  }
}

module.exports = {
  DISTRIBUTION_PATHS,
  runPublish,
}
