/**
 * Shared types of the domain index (design section 8). Pure and browser-safe.
 */

import type { AddressErrorCode, ModelId, Unit } from '../address/index.js'
import type { ConceptStorage } from '../schema/storage.js'

/** One discovered model, as plain data. `path` is domain-relative POSIX. */
export interface DomainModelInput {
  path: string
  frontmatter: Record<string, unknown>
  elements: ReadonlyArray<{ concept: string; slug: string }>
  /**
   * The `status::` value of each concept's own elements, keyed by concept, lowercased.
   * The version aggregation reads the model's root concept entry to tell a terminal model
   * (a delivered episode, an archived record) from a working one.
   */
  statuses?: Readonly<Record<string, string>>
  matrices?: ReadonlyArray<{
    name: string
    cells: ReadonlyArray<{ row: string; col: string; value: string }>
    /** Table axis order when the cells alone do not yield it (see `MatrixData`). */
    rows?: ReadonlyArray<string>
    cols?: ReadonlyArray<string>
  }>
}

/** Declared concept storage of the bluepriNNt a model pins, or null when it cannot be resolved. */
export type StorageDeclarationsResolver = (parentSpec: {
  name: string
  url?: string
}) => ReadonlyMap<string, ConceptStorage> | null

export type LayoutCode =
  | 'PLACEMENT_MISMATCH'
  | 'INSTANCE_NAME_MISMATCH'
  | 'INSTANCE_SLUG_MISMATCH'
  | 'CONTAINER_MISSING'
  | 'DUPLICATE_MODEL_ID'
  | 'DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL'
  | 'MIXED_INSTANCE_MODEL'
  | 'MODEL_UNADDRESSABLE'
  | 'RESERVED_MODEL_ID'
  | 'MODEL_ID_INVALID'
  | 'INSTANCE_SHADOWS_ELEMENT_ASSETS'
  | 'BLUEPRINT_VERSION_SKEW'
  | 'PERSISTED_EMPTY_MATRIX_CELLS'
  | 'ANCESTOR_SPEC_MISSING'
  | 'LEGACY_EXECUTIONS_DOMAIN'
  | 'LEGACY_MANIFEST_SECTION'
  | 'LEGACY_WORK_STEP'
  | 'LEGACY_RUN_STATE'
  | 'LEGACY_STEP_REQUEST_STATUS'
  | 'LEGACY_SYNCHRONIZATION_STATE'
  | 'LEGACY_SOURCE_MODEL'
  | 'LEGACY_ARTIFACT_MODEL'

/** Message shape: `<CODE>: <subject> - <what is wrong>; <fix>`. */
export interface LayoutDiagnostic {
  code: LayoutCode
  severity: 'error' | 'warning'
  message: string
  /** Every path involved (never empty for a model-bound finding). */
  paths: string[]
  id?: string
  meta?: Record<string, unknown>
}

export type ModelStorage =
  | { kind: 'compact' }
  | { kind: 'instance'; concept: string; container: ModelId | null; slug: string }

/**
 * The declared lifecycle of a model's root concept: the field that carries it, the value
 * this model holds, and whether that value can never move again (`terminal`).
 *
 * The field is the one the bluepriNNt declares, whatever its name, so a Procedure Run
 * (`status`) and a Video (`status`) are read the same way. A concept that declares no
 * lifecycle, or more than one candidate, yields no `lifecycle` at all: silence in the schema
 * is never evidence that work is finished.
 */
export interface ModelLifecycle {
  /** The Field Definition that carries the lifecycle. */
  field: string
  /** This model's own value, or undefined when it carries none. */
  value: string | undefined
  /** True when the declared transitions of `value` are empty: the value can never move. */
  terminal: boolean
}

export interface IndexedModel {
  id: ModelId
  path: string
  blueprint: { name: string; version: string | null }
  storage: ModelStorage
  /** Present only when the model's root concept declares exactly one lifecycle field. */
  lifecycle?: ModelLifecycle
}

export type ResolutionCode =
  | 'REF_MODEL_NOT_FOUND'
  | 'REF_ELEMENT_NOT_FOUND'
  | 'REF_CONCEPT_MISMATCH'
  | 'REF_BLUEPRINT_MISMATCH'
  | 'ADDRESS_NOT_CANONICAL'
  | AddressErrorCode

export interface ResolutionProblem {
  code: ResolutionCode
  severity: 'error' | 'warning'
  message: string
}

/** What the referencing field accepts (`target_concepts`, `target_blueprint`); a mismatch only warns. */
export interface ResolveExpectation {
  concepts?: readonly string[]
  blueprint?: string
}

export interface ElementRef {
  concept: string
  slug: string
}

export type AddressResolution =
  | {
      ok: true
      model: IndexedModel
      /** The addressed element; for an instance model id alone, its instance root. */
      element: ElementRef | null
      unit: Unit | null
      warnings: ResolutionProblem[]
    }
  | { ok: false; problem: ResolutionProblem }

/** One instance of a concept, wherever it is stored (design A8). */
export interface CollectionMember {
  concept: string
  /** The model id for an instance root; `<model-id>@<slug>` for an element. */
  address: string
  slug: string
  modelId: ModelId
  path: string
  storage: 'distributed' | 'compact'
  /** Codes of the layout diagnostics that name this member's model; absent when clean. */
  flags?: LayoutCode[]
}
