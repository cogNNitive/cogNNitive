/**
 * scripts/lib/skills-commands/install-external.js
 *
 * The `install-external` command of skills-manager.
 */

const {
  DEFAULT_SKILLS_DIR,
  loadState,
  saveState,
  installSkillAtCommit,
  consentOrAbort,
} = require('./shared.js')
const { projectSkillsToAgents } = require('./projection.js')

/** Third-party skill trust guidance, linked from the install notice when it matters. */
const THIRD_PARTY_SKILL_DOC_URL =
  'https://cognnitive.com/skills/documentation/#/skills/installing-third-party-skills'

/**
 * Builds the consent notice shown before installing a *referenced* external
 * skill. Deliberately brief and contextual: it names only this skill's
 * provenance and points at the trust guidance, without reciting attack types or
 * otherwise alarming the user. The full explanation lives in the linked page;
 * the why-now rationale belongs to the agent conversation, not this line.
 * Pure and exported so it can be unit-tested and kept in sync with the bundled
 * skills-manager.
 * @param {{ name: string, repo: string, path: string, commit: string, sha256?: string }} args
 * @returns {string}
 */
function buildExternalSkillNotice({ name, repo, path: skillPath, commit, sha256 }) {
  const shortCommit = String(commit).slice(0, 7)
  const integrity = sha256
    ? "pinned and verified against the author's sha256"
    : 'pinned by commit only (no sha256 to verify)'
  return (
    `Third-party skill — not from cogNNitive\n` +
    `\n` +
    `  name:      ${name}\n` +
    `  source:    ${repo}/${skillPath} @ ${shortCommit}\n` +
    `  integrity: ${integrity}\n` +
    `\n` +
    `cogNNitive has not reviewed this content. Before trusting a skill from a\n` +
    `third party, it is worth having a security skill check it first — a quick,\n` +
    `routine step. Why and how: ${THIRD_PARTY_SKILL_DOC_URL}\n` +
    `\n` +
    `[a] Install anyway   [b] Skip\n`
  )
}

/**
 * Installs a single *referenced* external skill (declared in a bluepriNNt
 * frontmatter `skills:` array) from its upstream repo at its pinned commit,
 * verifying the declared sha256 tree digest when present. Consent-gated: the
 * skill is third-party and NOT curated by cogNNitive.
 * @param {{ skillsDir: string, stateFile: string, name: string, repo: string, path: string, commit: string, sha256?: string, yes?: boolean, agent?: string, scope?: string }} args
 * @returns {Promise<void>}
 */
async function cmdInstallExternal(args) {
  const { name, repo, commit } = args
  const skillPath = args.path
  if (!name || !repo || !skillPath || !commit) {
    throw new Error('install-external requires --name, --repo, --path and --commit')
  }
  if (!/^[0-9a-f]{40}$/i.test(String(commit))) {
    throw new Error(`--commit '${commit}' is not a 40-char hex sha`)
  }

  const skillsDir = args.skillsDir || DEFAULT_SKILLS_DIR
  const state = loadState(args.stateFile)

  const menu = buildExternalSkillNotice({
    name,
    repo,
    path: skillPath,
    commit,
    sha256: args.sha256,
  })
  const proceed = await consentOrAbort(
    `install external skill ${name}`,
    [`external-skill:${name}`],
    menu,
    args.yes,
  )
  if (!proceed) return

  await installSkillAtCommit(
    { name, repo, path: skillPath, commit, sha256: args.sha256 },
    skillsDir,
    state,
  )
  projectSkillsToAgents({
    canonicalSkillsDir: skillsDir,
    targetAgent: args.agent || 'auto',
    scope: args.scope || 'global',
    state,
    skillNames: [name],
  })
  saveState(args.stateFile, state)
  console.log(`installed referenced external skill ${name} @ ${String(commit).slice(0, 7)}`)
}

module.exports = {
  cmdInstallExternal,
  buildExternalSkillNotice,
  THIRD_PARTY_SKILL_DOC_URL,
}
