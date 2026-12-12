/**
 * The template API (design D1–D4): one declaration, one normalized context, one render.
 *
 * Everything a run needs to turn a `Template` element plus one instance into the bytes of a
 * deliverable lives here, so the MCP tools, the validator and the console read the same
 * rules instead of re-deriving them.
 */
export {
  parseMatchPairs,
  parseTemplateDeclaration,
  templateCollectionsOf,
  templateDeclarationDiagnostics,
} from './declaration.js'
export type {
  TemplateCollection,
  TemplateDeclaration,
  TemplateDiagnostic,
  TemplateDiagnosticCode,
} from './declaration.js'
export { EMPTY_CONTEXT, isNormalizedContext, normalizeContext } from './normalize.js'
export type { NormalizedContext, RawTemplateContext } from './normalize.js'
export { renderTemplate } from './render.js'
export type { TemplateFormat } from './render.js'
