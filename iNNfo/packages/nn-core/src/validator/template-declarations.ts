/**
 * `Template` declarations are read when the domaiNN is checked, not only when something
 * renders: a template whose declaration is broken must be reported at the moment it is
 * saved, by the tool the author already runs (design D9).
 */

import type { Concept, ParsedKnowledge } from '../types/index.js'
import type { Diagnostics } from '../diagnostics.js'
import {
  parseTemplateDeclaration,
  templateDeclarationDiagnostics,
} from '../template/declaration.js'

/**
 * Every `Template` element of the model, whatever its section, validated with its
 * `Collection` children. A blueprint that declares no `Template` Concept has no template
 * to check, so a document from such a blueprint is silent here.
 */
export function checkTemplateDeclarations(
  model: ParsedKnowledge,
  concepts: readonly Concept[],
  d: Diagnostics,
): void {
  if (!concepts.some((c) => c.name.toLowerCase() === 'template')) return

  const all = model.elements.entries().flatMap(([, nodes]) => nodes)
  for (const element of all) {
    if (element.type.toLowerCase() !== 'template') continue
    for (const problem of templateDeclarationDiagnostics(element, all)) {
      d.add({
        path: element.name,
        severity: problem.severity,
        code: problem.code,
        message: problem.message,
        meta: { template: problem.template, element: element.name },
      })
    }
  }
}
