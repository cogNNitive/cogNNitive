import { IMPORT_AS_SOURCE_COMMAND, migrateDomainCommand } from '../legacy/migrate-command.js'
import type { ParsedKnowledge } from '../types/index.js'
import { objectDeclarations, stepReferences } from './objects.js'
import type { GraphDiagnostic } from './types.js'

/**
 * The structure every procedure document keeps: exactly one `Procedure` element, which is the
 * procedure's header, and every `Step` nested under it. Kept apart from `procedureGraph`,
 * which only needs the steps, so a model that is not a procedure document can still be walked.
 */
export function procedureDocumentDiagnostics(model: ParsedKnowledge): GraphDiagnostic[] {
  const headers = model.elements.get('Procedure') ?? []
  const diagnostics: GraphDiagnostic[] = []
  const legacyWork = model.elements.get('Work') ?? []
  if (legacyWork.length > 0) {
    diagnostics.push({
      code: 'LEGACY_WORK_STEP',
      severity: 'error',
      detail: `Legacy "## NN Work:" / "### NN Work:" steps are no longer supported; rename them to "### NN Step:" (run \`${migrateDomainCommand('--procedure-steps --apply')}\` for standalone procedures with no run history, or \`${IMPORT_AS_SOURCE_COMMAND}\` for domains with run history).`,
    })
  }
  if (headers.length !== 1) {
    diagnostics.push({
      code: 'PROCEDURE_HEADER_COUNT',
      severity: 'error',
      detail: `A procedure document holds exactly one Procedure element; this one holds ${headers.length}.`,
    })
    return diagnostics
  }
  const header = headers[0]
  for (const step of model.elements.get('Step') ?? []) {
    const parent = step.parentElement
    const nested =
      parent !== undefined &&
      parent.concept === 'Procedure' &&
      (parent.slug ?? parent.name) === (header.slug ?? header.name)
    if (!nested)
      diagnostics.push({
        code: 'STEP_NOT_UNDER_PROCEDURE',
        severity: 'error',
        step: step.slug ?? '',
        detail: `Step "${step.name}" is not nested under the Procedure "${header.name}"; write it as a ### NN Step: heading below it.`,
      })
  }
  diagnostics.push(...outputDiagnostics(model, header!))
  return diagnostics
}

/**
 * An `output` is text because it may name a state, so the document check is what says that the
 * rest of it is an address of this document: never a wikilink, never an artifact nobody declares.
 */
function outputDiagnostics(
  model: ParsedKnowledge,
  header: { fields: Record<string, unknown> },
): GraphDiagnostic[] {
  const steps = model.elements.get('Step') ?? []
  const artifacts = new Set((model.elements.get('Artifact') ?? []).map((a) => a.slug ?? ''))
  const known = {
    objects: new Set(
      (['receives', 'creates'] as const).flatMap((mode) =>
        objectDeclarations(header.fields[mode], mode).objects.map((o) => o.name),
      ),
    ),
    steps: new Set(steps.map((s) => s.slug ?? '')),
  }
  return steps.flatMap((step) =>
    stepReferences(step.fields['output'], known)
      .rest.filter((item) => !item.startsWith('@') || !artifacts.has(item.slice(1)))
      .map((item) => ({
        code: 'INVALID_OUTPUT_REF' as const,
        severity: 'error' as const,
        step: step.slug ?? '',
        detail: item.includes('[[')
          ? `Step "${step.name}" writes its output as the wikilink "${item}", a removed form; write @<slug>.`
          : `Step "${step.name}" has output "${item}", which is neither an object of this procedure nor the @<slug> of one of its artifacts.`,
      })),
  )
}
