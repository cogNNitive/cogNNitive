/**
 * actioNN/scripts/lib/skills-commands.js
 *
 * Command implementations, consent gates, and state management for skills-manager.
 * Leverages shared libraries from scripts/lib: atomic-fs, github-client, yaml-parser.
 * One module per command lives in ./skills-commands/; this file only re-exports.
 * Zero external dependencies — native Node.js execution.
 */

const {
  copyDirAtomic,
  replaceDirAtomic,
  extractTarball,
  copyDirRecursive,
} = require('./atomic-fs.js')
const { fetchString, fetchJson, downloadFile } = require('./github-client.js')
const { parseManifest } = require('./yaml-parser.js')
const {
  statusRef,
  fetchCompareSummary,
  printStatusTable,
  cmdStatus,
  unmatchedCatalogStatus,
} = require('./skills-commands/status.js')
const { cmdInstall } = require('./skills-commands/install.js')
const {
  cmdInstallExternal,
  buildExternalSkillNotice,
  THIRD_PARTY_SKILL_DOC_URL,
} = require('./skills-commands/install-external.js')
const {
  cmdInstallBlueprint,
  cmdInstallBlueprintFile,
  cmdInstallBlueprintUrl,
  pinPrefix,
} = require('./skills-commands/install-blueprint.js')
const { cmdGenerate } = require('./skills-commands/generate.js')
const { cmdPublish } = require('./skills-commands/publish.js')
const { cmdFork } = require('./skills-commands/fork.js')
const { reconcileStateWithDisk, cmdUpdate } = require('./skills-commands/update.js')
const { cmdSync } = require('./skills-commands/sync.js')
const { cmdBootstrap } = require('./skills-commands/bootstrap.js')
const { projectSkillsToAgents } = require('./skills-commands/projection.js')
const {
  getManifestUrl,
  DEFAULT_MANIFEST_URL,
  FALLBACK_MANIFEST_URL,
  DEFAULT_SKILLS_DIR,
  DEFAULT_BLUEPRINTS_DIR,
  DEFAULT_MCP_DIR,
  DEFAULT_CONSOLE_DIR,
  DEFAULT_STATE_FILE,
  requestFor,
  emptyState,
  loadState,
  saveState,
  runTar,
  findRepoRoot,
  fetchRepoCommitTarball,
  resetTarballCache,
  installSkillAtCommit,
  installBlueprintAtCommit,
  assertBlueprintCompatibility,
  getEngineVersion,
  installEmbeddedSkills,
  ensureSkillNodeModules,
  recordCliDeliveredSkills,
  readDependsOn,
  validateDependsOn,
  installMcpAtCommit,
  mcpRestartNotice,
  installConsoleAssetAtCommit,
  promptChoice,
  isConsent,
  consentOrAbort,
  loadBlueprintCatalog,
  findCatalogEntry,
  untrackedInstalledBlueprints,
  blueprintInstallCommand,
  DEFAULT_BLUEPRINT_REPO,
  DEFAULT_CATALOG_PATH,
} = require('./skills-commands/shared.js')

module.exports = {
  get MANIFEST_URL() {
    return getManifestUrl()
  },
  DEFAULT_MANIFEST_URL,
  FALLBACK_MANIFEST_URL,
  DEFAULT_SKILLS_DIR,
  DEFAULT_BLUEPRINTS_DIR,
  DEFAULT_MCP_DIR,
  DEFAULT_CONSOLE_DIR,
  DEFAULT_STATE_FILE,
  getManifestUrl,
  statusRef,
  requestFor,
  fetchString,
  fetchJson,
  downloadFile,
  parseManifest,
  emptyState,
  loadState,
  saveState,
  runTar,
  extractTarball,
  findRepoRoot,
  copyDirAtomic,
  replaceDirAtomic,
  copyDirRecursive,
  fetchCompareSummary,
  fetchRepoCommitTarball,
  resetTarballCache,
  installSkillAtCommit,
  installBlueprintAtCommit,
  assertBlueprintCompatibility,
  getEngineVersion,
  installEmbeddedSkills,
  ensureSkillNodeModules,
  recordCliDeliveredSkills,
  reconcileStateWithDisk,
  readDependsOn,
  validateDependsOn,
  installMcpAtCommit,
  mcpRestartNotice,
  installConsoleAssetAtCommit,
  projectSkillsToAgents,
  printStatusTable,
  promptChoice,
  isConsent,
  consentOrAbort,
  cmdStatus,
  cmdInstall,
  cmdInstallExternal,
  buildExternalSkillNotice,
  THIRD_PARTY_SKILL_DOC_URL,
  cmdInstallBlueprint,
  cmdInstallBlueprintFile,
  cmdInstallBlueprintUrl,
  cmdGenerate,
  cmdPublish,
  cmdFork,
  pinPrefix,
  loadBlueprintCatalog,
  findCatalogEntry,
  untrackedInstalledBlueprints,
  unmatchedCatalogStatus,
  blueprintInstallCommand,
  DEFAULT_BLUEPRINT_REPO,
  DEFAULT_CATALOG_PATH,
  cmdUpdate,
  cmdSync,
  cmdBootstrap,
}
