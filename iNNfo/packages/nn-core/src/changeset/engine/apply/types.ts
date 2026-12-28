/** Types of the changeset apply pipeline. */
import type {
  resolveBatchSlugs,
  evaluateBatchDeleteImpact,
  partitionChangeset,
  checkProvenance,
  loadChangeLog,
  ScopeNode,
  ParsedKnowledge,
  BlueprintSchema,
  ChangesetDocument,
  ChangeItem,
  ModelVersionTransition,
  ChangeStatus,
  BumpLevel,
  ChangeOp,
} from '../../../index.js'
import type { buildNodeDomainIndex } from '../domain-index.js'
import type { createPersistenceJournal } from '../apply-change-persistence.js'

export interface ApplyChangeResult {
  success: boolean
  changesetPath?: string
  changeset?: string
  status?: ChangeStatus | string
  models?: Record<string, ModelVersionTransition>
  appliedCount?: number
  conflictedCount?: number
  model?: ParsedKnowledge
  newPath?: string
  errors?: Array<{ path: string; message: string; code?: string }>
  warnings?: Array<{ path: string; message: string }>
  /** Ids of the models an `add_model` change created in this apply (fresh commits only). */
  createdModels?: string[]
  /** BluepriNNts an `add_model` change hydrated from the global store in this apply. */
  hydratedBlueprints?: Array<{ name: string; version: string }>
  /** Ids of the models a `remove_model` change removed in this apply (fresh commits only). */
  removedModels?: string[]
  /** Number of `review_gate` verdicts recorded by this apply (fresh commits only). */
  recordedVerdicts?: number
  /** Number of `accept_warnings` acknowledgements recorded by this apply (fresh commits only). */
  acceptedWarnings?: number
  /** SHA-256 digests computed for applied `produce_artifact` files (fresh commits only). */
  producedArtifacts?: Array<{ path: string; sha256: string }>
}

export interface ChangesetApplyOptions {
  /**
   * Validate the whole changeset exactly as an apply would — partition, preconditions in
   * running order, transitions, mutations and post-mutation validation — and stop before
   * the first write: no model, no changeset record, no rejection is persisted (UP-08).
   */
  dryRun?: boolean
}

/** The domaiNN scope chain above a path, for the write-policy cascade. */
export type WriteScopes = { ok: true; scopes: ScopeNode[] } | { ok: false; detail: string }

/** A model the changeset reads or creates, held in memory until Phase 2. */
export interface LoadedModelEntry {
  modelSlug: string
  filePath: string
  model: ParsedKnowledge
  baseVersion: string
  nextVersion: string
  mutated: boolean
  /** Created by an `add_model` change in this apply (never bumped). */
  created: boolean
  /** Highest level requested by a `bump_version` change; absent means the default patch bump. */
  bumpLevel?: BumpLevel
  /** Resolved bluepriNNt schema, cached per model (null = unresolvable). */
  schema?: BlueprintSchema | null
  /** `move_model`: the id this entry carries after the move. */
  movedTo?: string
  /** `move_model`: the file path this entry had before the move. */
  movedFrom?: string
  /** `move_model`: where the file will live once Phase 2 relocates it. */
  plannedPath?: string
  /** `remove_model`: the file is deleted in Phase 2 instead of written. */
  removed?: boolean
  /** `write_policy` of the bluepriNNt frontmatter, cached with `schema`. */
  blueprintWritePolicy?: unknown
  /** Why the bluepriNNt the model declares did not resolve; its write policy is unknown. */
  blueprintUnresolved?: string
  /** The domaiNN scope chain of the model (write-policy cascade), cached per model. */
  writeScopes?: ScopeNode[]
}

/**
 * Where each `add_model` writes and, for an instance model, which root element
 * its skeleton carries (design A9). A change without `concept`, or naming a
 * compact concept, has no plan and keeps the `kNNowledge/<id>_NN.md` path.
 */
export interface AddModelPlan {
  /** Workspace-relative folder with a trailing slash. */
  folder: string
  file: string
  /** Absolute path of the model file. */
  path: string
  /** Root element of a distributed instance model. */
  root?: { concept: string; slug: string; name?: string; scope?: { level: string } }
}

export interface ExtractPlan {
  changeId: string
  /** The compact model the element is cut from. */
  sourceId: string
  /** The element slug that becomes the instance root. */
  slug: string
  /** Concept of the extracted element; it must be distributed. */
  concept: string
  toId: string
  blueprintName: string
  blueprintUrl: string
  /** Workspace-relative folder with a trailing slash. */
  folder: string
  file: string
  /** Absolute path of the instance file. */
  path: string
}

export interface SourceMovePlan {
  changeId: string
  from: string
  to: string
  fromPath: string
  toPath: string
}

export interface MovePlan {
  changeId: string
  fromId: string
  toId: string
  concept: string
  blueprintName: string
  fromPath: string
  toPath: string
}

export interface RemovePlan {
  changeId: string
  id: string
  /** Absolute path of the model file that disappears. */
  path: string
}

export interface WritePolicyRequest {
  change: { id: string; op: ChangeOp; target: string }
  concepts: string[]
  schema: BlueprintSchema | undefined
  blueprintPolicy: unknown
  /** Set when the model's declared bluepriNNt did not resolve. */
  blueprintUnresolved?: string
  scopes: WriteScopes
  modelSlug: string
}

/** What the applied `accept_warnings` changes are counted against. */
export interface ProvenanceSnapshot {
  log: ReturnType<typeof loadChangeLog>
  diagnostics: ReturnType<typeof checkProvenance>['diagnostics']
}

/** The state the phases of one apply hand to each other. */
export interface ApplyContext {
  rootDir: string
  /** See `ChangesetApplyOptions.dryRun`. */
  dryRun: boolean
  resolvedChangesetPath: string
  changesetStem: string
  relChangesetPath: string
  changesDir: string
  rawChangeset: string
  csDoc: ChangesetDocument
  /** The target each change was proposed with. */
  recordedTargets: Map<string, string>
  writeBack: (doc: ChangesetDocument) => string
  /** `set_fields` sub-item id -> recorded change id. */
  parentOf: Map<string, string>
  recordedIdOf: (id: string) => string
  recordRejection: (
    errors: NonNullable<ApplyChangeResult['errors']>,
    changeId?: string,
    warnings?: ApplyChangeResult['warnings'],
    persist?: boolean,
  ) => Promise<ApplyChangeResult>
  rejectPhase1: (code: string, path: string, message: string) => ApplyChangeResult
  rejectProposal: (
    code: string,
    path: string,
    message: string,
    changeId?: string,
  ) => Promise<ApplyChangeResult>
  /** Files of the closed models cited as evidence, by citation, for `evidence_sha256`. */
  citedModelFiles: Map<string, string>
  addModelIndex: Map<string, number>
  existingAddModelIds: Set<string>
  blockedChanges: Map<string, { code: string; message: string }>
  hydratedBlueprints: Array<{ name: string; version: string }>
  addModelPlans: Map<string, AddModelPlan>
  plannedConcepts: Map<string, string>
  /** The domain index, built on first use. */
  nodeIndex: () => ReturnType<typeof buildNodeDomainIndex>
  extractPlans: Map<string, ExtractPlan>
  sourceMovePlans: Map<string, SourceMovePlan>
  movePlans: Map<string, MovePlan>
  removePlans: Map<string, RemovePlan>
  /** The changes as recorded in the file: one entry per `## NN Change` block. */
  recordedChanges: ChangeItem[]
  /** set_fields id -> its sub-item ids, in `to` order. */
  setFieldsParts: Map<string, string[]>
  loadedModels: Map<string, LoadedModelEntry>
  workspaceModels: Map<string, ParsedKnowledge>
  loadedModelAsts: Map<string, ParsedKnowledge>
  slugResolution: ReturnType<typeof resolveBatchSlugs>
  matrixCascades: ReturnType<typeof evaluateBatchDeleteImpact>['matrixCascades']
  cleanSubset: ChangeItem[]
  conflictedSubset: ChangeItem[]
  conflictDiagnostics: Awaited<ReturnType<typeof partitionChangeset>>['conflictDiagnostics']
  modelsTransitionMap: Record<string, ModelVersionTransition>
  /** Folders a `remove_model` could not prune because other files remain (UP-19). */
  removalLeftovers: Array<{ path: string; message: string }>
  /** Set by Phase 2, so a failed changeset write can undo the model writes. */
  journal?: ReturnType<typeof createPersistenceJournal>
}
