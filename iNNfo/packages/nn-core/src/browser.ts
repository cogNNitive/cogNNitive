export * from './types/index.js'
export {
  parseYaml,
  parseFrontmatter,
  parseKnowledge,
  serializeKnowledge,
  parseIndexBlock,
  parseMarkdownTable,
  getSectionType,
  normalizeSeparators,
  slugify,
} from './parser/index.js'
export {
  CONCEPT_DEFINITION,
  CONCEPT_EXTENSION,
  FIELD_DEFINITION,
  MATRIX_DEFINITION,
  extractBlueprintSchema,
  extractBlueprintSchemaFromContent,
  extractMetaschema,
  validateBlueprintAgainstMetaschema,
  checkElementsAgainstSchema,
  checkWidgetConfig,
  resolveBlueprintSchema,
  CANONICAL_BLUEPRINTS,
  findCanonicalBlueprint,
  getCanonicalSpecContent,
} from './schema/index.js'
export type {
  BlueprintSchema,
  SchemaCheckOptions,
  IncludeResolver,
  ResolvedBlueprintSchema,
} from './schema/index.js'
export {
  validateKnowledge,
  validateDocument,
  validateFormatContent,
  validateFormatSyntax,
  validateWorkspaceReferences,
  validateWorkspaceSources,
  validateCitations,
} from './validator/index.js'
export type {
  DocumentValidation,
  ReferenceDiagnostic,
  SourceResolver,
  CitationSite,
  CitationDiagnostic,
} from './validator/index.js'

export { parseAddress, formatAddress, isAddressError } from './address/index.js'
export type { Address, AddressError, AddressErrorCode, ModelId, Unit } from './address/index.js'
export {
  buildDomainIndex,
  fileLocalDiagnostics,
  matrixHygieneDiagnostics,
  versionSkew,
} from './domain/index.js'
export type {
  AddressResolution,
  CollectionMember,
  DomainIndex,
  DomainModelInput,
  IndexedModel,
  LayoutCode,
  LayoutDiagnostic,
  StorageDeclarationsResolver,
} from './domain/index.js'
export {
  parseCitation,
  parseCitationResult,
  resolveUnitPath,
  resolveUnitPathResult,
  slugifyHeading,
  extractHeadings,
  resolveHeadingSection,
} from './sourceRef.js'
export type {
  Citation,
  CitationResult,
  UnitPathResult,
  SourceRef,
  HeadingInfo,
  ResolvedHeadingSection,
} from './sourceRef.js'
export { serializeKnowledgeUnitRef, slugifyUnitHeading, normalizeName } from './sourceRef.js'
export type { KnowledgeUnit, HeaderUnit, RowUnit, PointerUnit } from './sourceRef.js'
export { assertNever } from './assertNever.js'
export { resolveJsonPointer, isJsonPointer } from './jsonPointer.js'
export type { JsonPointerResult } from './jsonPointer.js'
export { parseCsvTable } from './csvTable.js'
export type { CsvTable, CsvTableOptions } from './csvTable.js'
export { resolveUnit } from './unitResolve.js'
export type { ResolvedUnit } from './unitResolve.js'
export { parseKnowledgeQuery, runQuery } from './queryUnits.js'
export type {
  KnowledgeQuery,
  KnowledgeQueryFilter,
  FileSnapshot,
  QueryResult,
} from './queryUnits.js'
export { scanSections } from './querySections.js'
export type { SectionFields } from './querySections.js'
export { applyMutation, updateReferenceString } from './mutate.js'
export type { MutationResult } from './mutate.js'
export { deriveMatrixWidgetType } from './matrix.js'
export type { MatrixWidgetType } from './matrix.js'
export * from './identity.js'
export * from './metamodel.js'
export * from './fs-types.js'
export * from './layout.js'
export * from './recursiveParser/index.js'
export {
  OWNERSHIP_MARKER,
  reconcileManifest,
  type DiscoveredModel,
  type ManifestChange,
} from './workspace/reconcileManifest.js'
export { isReconcilableModel, type CandidateFile } from './workspace/discoverModels.js'
export {
  parseSemVer,
  compareVersions,
  gapKind,
  parsePinnedUrl,
  classifyAgainstCatalog,
  type SemVerTriple,
  type VersionStatus,
  type VersionGap,
  type VersionClassification,
  type TemplateCatalog,
  type TemplateCatalogEntry,
  type TemplateCatalogVersion,
  type UnitProvenance,
} from './workspace/integrity/versionStatus.js'
export {
  lockRecords,
  originOf,
  provenanceInput,
  resolveProvenance,
  type ProvenanceLink,
  type ProvenanceLockDocument,
  type ProvenanceRecord,
} from './workspace/integrity/provenanceLink.js'
export {
  buildWorkspaceIntegrityReport,
  summarizeWorkspaceIntegrity,
  type WorkspaceIntegrityPorts,
  type WorkspaceModelRef,
  type IntegrityDiagnostic,
  type TemplateResolutionResult,
  type ModelIntegrityReport,
  type WorkspaceIntegrityReport,
  type WorkspaceIntegrityAggregate,
  type BuildWorkspaceIntegrityOptions,
  type CatalogSource,
  type FreshnessField,
  type TemplateResolution,
  type UnitProvenance as WorkspaceUnitProvenance,
} from './workspace/integrity/report.js'
export { getSpecForLevel, getBlueprint, getFormatSpec, SpecResolutionError } from './resolver.js'
export type { SpecResolver } from './resolver.js'
export * from './changelog/index.js'
export * from './changelog/load.js'
export * from './lineage/index.js'

export * from './naming/index.js'
export * from './writeOnce/plan.js'
export type { Normalizer } from './cognitivize/sidecar.js'

// The procedure fold, for a console that projects a run's state from drafts it has not
// applied yet. `foldRun` is pure (graph + events + options), so the browser gets the same
// answer the exporter computes.
export { foldRun, procedureGraph } from './procedure/index.js'
export type {
  FoldOptions,
  Guard,
  ProcedureGraph,
  RunModel,
  RunState,
  RunStatus,
  StepState,
  StepStatus,
} from './procedure/index.js'
