export * from './types/index.js'
export * from './layout.js'
export * from './template/index.js'
export { isInsideRoot, isSafeRelativeId, isDriveQualified, isDriveContained } from './path-guard.js'
export { isOsShellFile, isBackupDir, isWorkspaceNoise, osShellFileNames } from './fs-noise.js'

export {
  parseYaml,
  parseFrontmatter,
  parseKnowledge,
  serializeKnowledge,
  parseIndexBlock,
  parseMarkdownTable,
  getSectionType,
  slugify,
  uniqueSlugify,
  normalizeSeparators,
  deriveElementSlugs,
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
  validateFieldValue,
  checkWidgetConfig,
  resolveBlueprintSchema,
  canonicalizeDefinition,
  applyAliasToSchema,
  findDeclaredField,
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
  WRITE_POLICIES,
  WRITE_POLICY_KEY,
  MODEL_CLOSED_KEY,
  isModelClosed,
  resolveWritePolicy,
  writeOperationOf,
  writePolicyViolation,
  CANONICAL_BLUEPRINTS,
  findCanonicalBlueprint,
  getCanonicalSpecContent,
} from './schema/index.js'
export type {
  BlueprintSchema,
  SchemaCheckOptions,
  IncludeResolver,
  ResolvedBlueprintSchema,
  CanonicalBlueprint,
  WritePolicy,
  WritePolicyResolution,
  FieldTransitions,
  DeclaredTransitions,
} from './schema/index.js'

export {
  getSpecForLevel,
  getBlueprint,
  getFormatSpec,
  SpecResolutionError,
  BlueprintNotHydratedError,
  AncestorSpecNotCarriedError,
  resolveBlueprintPackage,
  normalizeVersion,
  isVersionDirName,
  parseSpecName,
  findSpecInPackageDir,
} from './resolver.js'
export type { SpecResolver } from './resolver.js'

export {
  validateKnowledge,
  validateDocument,
  validateFormatContent,
  validateFormatSyntax,
  validateReferences,
  validateElementFieldReferences,
  validateTaxonomyHierarchy,
  domainIndexOfResult,
  validateWorkspaceReferences,
  validateWorkspaceSources,
  validateCitations,
  checkRemovedMarkerConstructs,
} from './validator/index.js'
export type {
  ReferenceDiagnostic,
  DocumentValidation,
  SubmodelResolver,
  ValidateKnowledgeOptions,
  SourceResolver,
  SourceResolution,
  CitationSite,
  CitationDiagnostic,
} from './validator/index.js'

export {
  validatePackageManifest,
  toPublicManifest,
  verifyPackageContents,
  PACKAGE_VERSION_RE,
} from './validator/index.js'
export type {
  PackageManifest,
  PublicPackageManifest,
  PackageAuthor,
  PackageOrigin,
  PackagePublic,
  PackageContent,
  PackageDependency,
  PackageManifestResult,
  ContentProblem,
  VerifyContentsResult,
} from './validator/index.js'

export { parseAddress, formatAddress, isAddressError } from './address/index.js'
export type { Address, AddressError, AddressErrorCode, ModelId, Unit } from './address/index.js'
export {
  buildDomainIndex,
  fileLocalDiagnostics,
  matrixHygieneDiagnostics,
  placementForDeclarations,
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
  splitSourceFieldValue,
  levenshteinDistance,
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

export * from './identity.js'
export * from './metamodel.js'
export * from './recursiveParser/index.js'
export * from './fs-types.js'
export { OWNERSHIP_MARKER, reconcileManifest } from './workspace/reconcileManifest.js'
export type {
  DiscoveredCatalog,
  DiscoveredModel,
  ManifestChange,
} from './workspace/reconcileManifest.js'
export { CATALOG_KINDS, catalogKindOf, isReconcilableModel } from './workspace/discoverModels.js'
export type { CandidateFile, CatalogKind } from './workspace/discoverModels.js'
export {
  parseSemVer,
  compareVersions,
  gapKind,
  parsePinnedUrl,
  classifyAgainstCatalog,
} from './workspace/integrity/versionStatus.js'
export type {
  SemVerTriple,
  VersionStatus,
  VersionGap,
  VersionClassification,
  TemplateCatalog,
  TemplateCatalogEntry,
  TemplateCatalogVersion,
  UnitProvenance,
} from './workspace/integrity/versionStatus.js'
export {
  lockRecords,
  originOf,
  provenanceInput,
  resolveProvenance,
} from './workspace/integrity/provenanceLink.js'
export type {
  ChannelRef,
  LockIndex,
  ProvenanceLink,
  ProvenanceLockDocument,
  ProvenanceRecord,
} from './workspace/integrity/provenanceLink.js'
export {
  buildWorkspaceIntegrityReport,
  summarizeWorkspaceIntegrity,
} from './workspace/integrity/report.js'
export type {
  WorkspaceIntegrityPorts,
  WorkspaceModelRef,
  IntegrityDiagnostic,
  TemplateResolutionResult,
  ModelIntegrityReport,
  WorkspaceIntegrityReport,
  WorkspaceIntegrityAggregate,
  BuildWorkspaceIntegrityOptions,
  CatalogSource,
  FreshnessField,
  TemplateResolution,
} from './workspace/integrity/report.js'
export {
  listKnowledge,
  discoverDomainModels,
  resolveKnowledgeVersion,
  isDomainChangesDir,
  DOMAIN_CHANGES_DIR,
} from './helpers.js'
export type { KnowledgeInfo, DiscoveredDomainModel } from './helpers.js'
export type { DirSkipPolicy } from './fs-walk.js'
export {
  applyMutation,
  listMutationOperations,
  freeze_slugs,
  replayMutations,
  subtreeOf,
  updateReferenceString,
  updateWikiLinks,
  matchesElement,
} from './mutate.js'
export type { ExtractedSubtree, MutationResult, ReplayOperation, ReplayResult } from './mutate.js'
export { envelope, envelopeList, envelopeVersion, ENVELOPE_MAJOR } from './envelope.js'
export type { VersionedEnvelope } from './envelope.js'
export { Diagnostics } from './diagnostics.js'
export {
  loadBaseline,
  fingerprint,
  diffNewOnly,
  normalizeBaselinePath,
} from './validator/baseline.js'
export type { ValidationBaseline, BaselineEntry, BaselineDiff } from './validator/baseline.js'
export { deriveMatrixWidgetType } from './matrix.js'
export type { MatrixWidgetType } from './matrix.js'
export * from './console/index.js'
export * from './changelog/index.js'
export * from './changelog/load.js'
export { loadChangeLog, loadSourceMoves } from './changelog/node.js'
export { changesetIndexFile, readChangesDir } from './changeset/changeset-index.js'
export type { ChangesDirChangeset } from './changeset/changeset-index.js'
export { defaultCacheDir } from './cache-dir.js'
export { canonicalUnitModelId } from './changeset/resolved-target.js'
export * from './lineage/index.js'
export { readLineageSnapshot } from './lineage/fs-snapshot.js'

export * from './naming/index.js'
export * from './writeOnce/index.js'
export * from './cognitivize/index.js'
export * from './changeset/index.js'
export * from './objects/index.js'
export * from './scaffold/index.js'
export * from './scope/index.js'
export * from './procedure/index.js'
export * from './sync/index.js'
export {
  MIGRATE_DOMAIN_COMMAND,
  IMPORT_AS_SOURCE_COMMAND,
  migrateDomainCommand,
} from './legacy/migrate-command.js'
export {
  legacyExecutionsPaths,
  hasLegacyExecutionsDomain,
  legacyExecutionsDetail,
} from './legacy/executions-layout.js'
export { SOURCES_CATALOG_FILE } from './sync/index.js'
