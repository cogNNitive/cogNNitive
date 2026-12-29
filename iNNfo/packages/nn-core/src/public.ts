/**
 * The public, versioned `nn-core` surface for bluepriNNts that vendor the engine.
 *
 * Build `scripts/build/build-nn-core-api.mjs` bundles this entry into the release artifact
 * `bin/nn-core-api.cjs` (+ `.d.ts` + `.sha256`), published beside `nn-mcp.bundle.js` under
 * the `nn-mcp` release key. A bluepriNNt skill vendors that single file instead of
 * downloading the engine source and reaching into internal paths.
 *
 * Every name below is a promise. `scripts/check/check-nn-core-public-api.mjs` compares the names
 * exported here with the committed snapshot `public-api.json` and fails on any difference,
 * so adding or removing an export is always a deliberate, reviewed act (`--update`).
 * Anything not listed here is internal and may move without notice.
 */

// --- parser / yaml ---------------------------------------------------------
export {
  parseYaml,
  parseFrontmatter,
  parseKnowledge,
  serializeKnowledge,
  slugify,
  uniqueSlugify,
} from './parser/index.js'

// --- model and validation --------------------------------------------------
export { validateDocument, validateKnowledge } from './validator/index.js'
export type {
  ParsedKnowledge,
  SpecDocument,
  ValidationError,
  ValidationResult,
} from './types/index.js'

// --- scope: the chain fold ---------------------------------------------------
export {
  findDomainRoot,
  isDomainRoot,
  buildScopeChain,
  findScopeChain,
  findInChain,
  loadChain,
  resolve,
  resolveProcedures,
  loadScopeProcedures,
  loadDirProcedures,
  elementChain,
  loadElementChain,
  loadElementChains,
  listScopeElements,
} from './scope/index.js'
export type { ScopeChain, ScopeChainResult, ChainLoad, Resolution } from './scope/index.js'

// --- changesets: parse, seal, serialize --------------------------------------
export { parseChangeset, serializeChangeset, computeProposalSha } from './changeset/index.js'
export type { ChangeItem, ChangesetDocument, ChangesetFrontmatter } from './changeset/index.js'

// --- changesets: propose and apply (the write path) --------------------------
export { executeChangesetApply } from './changeset/engine/apply-change.js'
export type { ApplyChangeResult, ChangesetApplyOptions } from './changeset/engine/apply-change.js'
export { writeProposedChangeset } from './changeset/engine/propose-changeset.js'
export type {
  WriteProposedChangesetInput,
  WrittenChangeset,
} from './changeset/engine/propose-changeset.js'
