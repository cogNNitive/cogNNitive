/** Objects with state and the files they hold (openspec/decisions/object-procedure-model.md). */
export { parseExpression, unmetTests } from './conditions.js'
export type { Expression, ExpressionReader, ExpressionTest } from './conditions.js'
export { artifactPath, artifactVersion, nextArtifactVersion, versionRecordOf } from './versions.js'
export type { VersionBump } from './versions.js'
export { basisHash, collectionUnit, fieldUnit, findObjectElement, valueText } from './basis.js'
export type { ObjectSource } from './basis.js'
export {
  artifactState,
  changedSinceState,
  objectNotices,
  objectReader,
  stateFieldOf,
} from './notices.js'
export type { ObjectContext, ObjectNotice, ObjectNoticeCode, ObjectRef } from './notices.js'
