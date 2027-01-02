/**
 * Public schema surface, split into focused modules and re-exported as a
 * barrel so every existing `from './schema'` / `from '../schema'` import
 * keeps working:
 *   - `./schema/extract`     — root-primitive extraction (Concept/Field/Marker/Matrix Definitions)
 *   - `./schema/compose`     — additive template composition (`includes`)
 *   - `./schema/metaschema`  — level-1 metaschema self-description checks
 */
export {
  CONCEPT_DEFINITION,
  FIELD_DEFINITION,
  MATRIX_DEFINITION,
  CONCEPT_EXTENSION,
  extractBlueprintSchema,
  extractBlueprintSchemaFromContent,
} from './extract.js'
export type { BlueprintSchema } from './extract.js'

export { resolveBlueprintSchema, canonicalizeDefinition, applyAliasToSchema } from './compose.js'
export type { IncludeResolver, ResolvedBlueprintSchema } from './compose.js'

export { findDeclaredField } from './declaredField.js'
export { validateFieldValue } from './field-values.js'
export {
  parseTransitions,
  transitionsProblems,
  parseConditions,
  conditionsProblems,
  CONDITIONS_INVALID,
  declaredTransitionsFor,
  buildDeclaredTransitions,
  TRANSITIONS_INVALID,
  TRANSITIONS_UNKNOWN_VALUE,
  TRANSITIONS_UNKNOWN_OPTION,
} from './transitions.js'
export type { FieldTransitions, DeclaredTransitions } from './transitions.js'

export {
  DEFAULT_WRITE_POLICY,
  WRITE_POLICIES,
  WRITE_POLICY_KEY,
  MODEL_CLOSED_KEY,
  isModelClosed,
  allowedOperations,
  parseWritePolicy,
  readWritePolicy,
  resolveWritePolicy,
  validateWritePolicy,
  writeOperationOf,
  writePolicyViolation,
} from './writePolicy.js'
export type {
  ConceptWritePolicy,
  WriteOperation,
  WritePolicy,
  WritePolicyDiagnostic,
  WritePolicyInput,
  WritePolicyResolution,
  WritePolicyViolation,
} from './writePolicy.js'

export {
  STORAGE_MODES,
  parsePlacement,
  readStorage,
  storageOf,
  validateStorage,
} from './storage.js'
export type {
  ConceptStorage,
  PlacementParse,
  PlacementSegment,
  StorageConcept,
  StorageDiagnostic,
  StorageDiagnosticCode,
  StorageMode,
} from './storage.js'

export { CONSOLE_ICONS, VALID_ICONS, isKnownIcon, normalizeIcon, validateIcons } from './icons.js'
export type { IconConcept, IconDiagnostic, IconDiagnosticCode } from './icons.js'

export {
  extractMetaschema,
  validateBlueprintAgainstMetaschema,
  checkElementsAgainstSchema,
  checkWidgetConfig,
} from './metaschema.js'
export type { SchemaCheckOptions } from './metaschema.js'

export {
  CANONICAL_BLUEPRINTS,
  findCanonicalBlueprint,
  getCanonicalSpecContent,
} from './canonical-registry.js'
export type { CanonicalBlueprint } from './canonical-registry.js'

export { parseNature } from './nature.js'
export type {
  BlueprintNature,
  BlueprintOwnership,
  BlueprintStructure,
  NatureDiagnostic,
  ParsedNature,
} from './nature.js'
