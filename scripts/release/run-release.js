/**
 * scripts/release/run-release.js
 *
 * Core orchestrator for tag-driven releases (AD-1). Strictly < 200 lines.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseReleaseTag } = require('./parse-release-tag.js');
const { decidePublish } = require('./publish-decision.js');
const { buildReleaseManifest } = require('./release-manifest.js');
const { RELEASE_TABLE } = require('./release-keys.js');
const { stageNnCoreApi } = require('./nn-core-api-cdn.js');
const { checkVersionAgreement } = require('./version-agreement.js');
const { buildGitAuthEnv, runGit } = require('../lib/publish-web-git.js');
const { copyDistributionPath } = require('../lib/publish-web-tree.js');
const { BLUEPRINTS_REL, VERSIONS_FILE, readVersionLists, recordBlueprintVersions, refreshStampedCatalog, stampCatalog } = require('./blueprint-versions.js');
const { validateManifestText } = require('../manifest/validate-manifest.js');

class ReleaseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ReleaseError';
  }
}

function pushWithRetry(workDir, args, authEnv, secrets, maxAttempts = 5) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      runGit(['push', ...args], { cwd: workDir, env: authEnv, secrets });
      return;
    } catch (err) {
      if (attempt >= maxAttempts) throw err;
      runGit(['fetch', 'origin', 'main'], { cwd: workDir, env: authEnv, secrets });
      try {
        runGit(['rebase', 'origin/main'], { cwd: workDir, env: authEnv, secrets });
      } catch (rebaseErr) {
        // Never retry from a half-applied rebase: leave the clone clean and fail loudly.
        try { runGit(['rebase', '--abort'], { cwd: workDir, env: authEnv, secrets }); } catch {}
        throw rebaseErr;
      }
    }
  }
}


async function runRelease(config, options = {}) {
  const logger = config.logger || options.logger || console;
  const repoRoot = path.resolve(config.repoRoot || process.cwd());
  const tag = config.tag;
  const targetRepo = config.targetRepo || 'cogNNitive/cogNNitive-web';
  const token = config.token || process.env.WEB_RELEASE_TOKEN;
  const dryRun = Boolean(config.dryRun);
  const tmpRoot = options.tmpRoot || config.tmpRoot || os.tmpdir();
  const remoteUrl = config.remoteUrl || options.remoteUrl;
  const validator = config.validator || options.validator || (async (text) => (await validateManifestText(text, 'stable')).ok);

  const { key, version } = parseReleaseTag(tag);
  const work = fs.mkdtempSync(path.join(tmpRoot, 'release-run-'));

  try {
    const { env: authEnv, secrets } = buildGitAuthEnv(token);
    logger.log(`run-release: cloning ${targetRepo}...`);
    runGit(['clone', remoteUrl || `https://github.com/${targetRepo}.git`, work], { cwd: repoRoot, env: authEnv, secrets });
    runGit(['config', 'user.name', 'cogNNitive release bot'], { cwd: work, env: authEnv, secrets });
    runGit(['config', 'user.email', 'release@cognnitive.com'], { cwd: work, env: authEnv, secrets });
    const git = (args) => runGit(args, { cwd: work, env: authEnv, secrets }).trim();

    // The accumulators live inside the tree `copyDistributionPath` replaces wholesale, so
    // they are read before staging and written back after the content commit.
    const blueprintVersions = key === 'blueprints' ? readVersionLists(work, logger) : null;

    const existingTags = git(['tag', '-l']).split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
    checkVersionAgreement({ releaseTag: tag, repoRoot, existingTags });

    // 1. Stage key paths
    const keyConfig = RELEASE_TABLE[key] || { repoPaths: [], sitePaths: [] };
    for (const rel of keyConfig.repoPaths) copyDistributionPath(repoRoot, rel, work);

    if (key === 'nn-mcp') {
      const src = path.join(repoRoot, 'iNNfo', 'packages', 'nn-mcp', 'bin', 'nn-mcp.bundle.js');
      if (fs.existsSync(src)) {
        const dst = path.join(work, 'docs', 'innfo', 'cdn', `nn-mcp-v${version}.bundle.js`);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
        fs.writeFileSync(path.join(work, 'docs', 'innfo', 'cdn', 'manifest.json'), JSON.stringify({ latest: version }, null, 2) + '\n');
      }
      // The nn-core public API rides this key (#1255): same tag, same CDN folder.
      stageNnCoreApi(repoRoot, path.join(work, 'docs', 'innfo', 'cdn'), version);
    }

    if (key === 'blueprints') stampCatalog(work, tag, logger);

    // 2. Diff against the tag and decide commit C. The versions.json accumulators are written by
    // the release into the tag's own tree and never exist in the monorepo, so they are not content:
    // comparing them made every re-run of a tagged blueprints leg look divergent (#1228).
    git(['add', '-A']);
    const tagExists = git(['tag', '-l']).split(/\r?\n/).filter(Boolean).includes(tag);
    let tagTreeMatches = true;
    if (tagExists) {
      try {
        const diff = git(['diff', '--cached', '--name-only', tag, '--', ...keyConfig.repoPaths, `:(exclude)${BLUEPRINTS_REL.split(path.sep).join('/')}/*/${VERSIONS_FILE}`]);
        tagTreeMatches = !diff.trim();
      } catch { tagTreeMatches = false; }
    }
    const decision = decidePublish({ tagExists, tagTreeMatches, headTreeMatches: !git(['diff', '--cached', '--name-only']) });

    // A tag that already holds this content resumes the leg: the mirror keeps its own main
    // (which may be ahead of the tag) and only the steps after the tag run again.
    if (decision.needCommit) {
      git(['commit', '-m', `release(${key}): publish ${tag}`]);
    } else if (tagExists) {
      git(['read-tree', '--reset', '-u', 'HEAD']);
      // A resume is not a no-op for the files the release stamps. The publish that follows every
      // leg copies the monorepo's cosmetic catalog over the stamped one, so a re-dispatch of an
      // already-published tag used to keep the stale published value forever; it is the supported
      // repair, so it has to rewrite the stamp (#1233).
      if (key === 'blueprints') {
        refreshStampedCatalog({ mirrorDir: work, tag, logger, dryRun, git, push: () => pushWithRetry(work, ['origin', 'main'], authEnv, secrets) });
      }
    }
    let contentSha = git(['rev-parse', tagExists ? `${tag}^{commit}` : 'HEAD']);

    // 3. Assemble before anything is pushed: a manifest that cannot be built fails the leg while
    // it has published nothing. The validator below needs the published commit, so it runs after.
    const manifestInput = { repoRoot, work, tag, version, git };
    buildReleaseManifest({ ...manifestInput, contentSha });

    if (decision.needCommit && !dryRun) {
      pushWithRetry(work, ['origin', 'main'], authEnv, secrets);
      contentSha = git(['rev-parse', 'HEAD']);
    }

    // A versions.json entry must name a commit whose tree carries that version, and the tag
    // has to point at the tree that includes the file: the record is a second commit.
    if (key === 'blueprints' && !dryRun && !tagExists) {
      contentSha = recordBlueprintVersions({ mirrorDir: work, tag, contentSha, existing: blueprintVersions, logger, git, push: () => pushWithRetry(work, ['origin', 'main'], authEnv, secrets) });
    }

    if (decision.needTag && !dryRun) {
      git(['tag', tag, contentSha]);
      pushWithRetry(work, ['origin', tag], authEnv, secrets);
    }

    // 4. Assemble with the published commit, validate, and publish manifest commit M
    const { manifestText, snapshotPath, prevManifestText, prevManifestPath } = buildReleaseManifest({ ...manifestInput, contentSha });
    if (!(await validator(manifestText, 'stable'))) throw new ReleaseError(`Staged manifest validation failed for ${tag}`);

    let manifestSha = contentSha;
    if (prevManifestText.trim() !== manifestText.trim()) {
      for (const p of [prevManifestPath, path.join(work, 'docs', 'update', 'manifest.md'), path.join(work, snapshotPath)]) {
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, manifestText, 'utf8');
      }
      git(['add', 'docs/use/manifest.md', 'docs/update/manifest.md', 'docs/use/manifests/']);
      if (git(['diff', '--cached', '--name-only'])) {
        git(['commit', '-m', `release(${key}): update manifest for ${tag}`]);
        if (!dryRun) pushWithRetry(work, ['origin', 'main'], authEnv, secrets);
        manifestSha = git(['rev-parse', 'HEAD']);
      }
    }

    fs.writeFileSync(path.join(repoRoot, '.release-manifest.md'), manifestText, 'utf8');

    return { tag, key, version, contentSha, manifestSha, action: decision.action, dryRun, manifestText };
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch {}
  }
}

module.exports = { runRelease, ReleaseError };
