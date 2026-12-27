import { IMPORT_AS_SOURCE_COMMAND, migrateDomainCommand } from '../legacy/migrate-command.js'
import type { ParsedKnowledge } from '../types/index.js'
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
  return diagnostics
}
