/**
 * The `icon::` contract of a Concept Definition.
 *
 * The console draws a Concept's icon from the catalog in
 * `iNNfo/specs/bluepriNNts/console/nn-icons.js`. That file is generated from the
 * upstream Lucide set (`lucide-static`) by `scripts/generate/generate-nn-icons.mjs`, and the
 * same run emits `CONSOLE_ICONS` here as `icon-names.generated.ts`, so the accepted
 * set and the rendered map cannot drift apart.
 *
 * There is no second list and no placeholder: a name the catalog does not carry is
 * `INVALID_ICON`, and the diagnostic points at the catalog instead of printing it.
 * `tests/schema/icons.test.ts` guards that the two generated halves agree and that
 * every `icon::` the shipped bluepriNNts publish is accepted.
 */

import { CONSOLE_ICONS } from './icon-names.generated.js'

export { CONSOLE_ICONS }

/**
 * The accepted names: every name the generated console map carries, and nothing else.
 */
export const VALID_ICONS: ReadonlySet<string> = new Set(CONSOLE_ICONS)

export type IconDiagnosticCode = 'INVALID_ICON'

export interface IconDiagnostic {
  path: string
  message: string
  severity: 'error'
  code: IconDiagnosticCode
}

/** Minimal shape `validateIcons` needs; `Concept` satisfies it. */
export interface IconConcept {
  name: string
  icon?: string
}

/**
 * Where the catalog lives. Shared by the compile-time diagnostic and the
 * `add_concept` write path so both point at the same source.
 */
export const ICON_CATALOG_HINT =
  'the icon catalog is the Lucide set carried by iNNfo/specs/bluepriNNts/console/nn-icons.js ' +
  '(regenerate it with node scripts/generate/generate-nn-icons.mjs)'

/** The console lowercases a name before looking it up, so validation does too. */
export function normalizeIcon(name: string): string {
  return name.trim().toLowerCase()
}

/** Whether the generated catalog carries this name. */
export function isKnownIcon(name: string): boolean {
  return VALID_ICONS.has(normalizeIcon(name))
}

/**
 * Validates the `icon::` of every Concept in a composed schema: one the catalog does
 * not carry is an error naming the icon and pointing at the catalog.
 */
export function validateIcons(concepts: readonly IconConcept[]): IconDiagnostic[] {
  const diagnostics: IconDiagnostic[] = []
  for (const concept of concepts) {
    if (concept.icon === undefined || concept.icon.trim() === '') continue
    if (isKnownIcon(concept.icon)) continue
    diagnostics.push({
      code: 'INVALID_ICON',
      severity: 'error',
      path: `Concept Definition.${concept.name}.icon`,
      message: `INVALID_ICON: concept "${concept.name}" - icon "${concept.icon}" is not a known icon; ${ICON_CATALOG_HINT}`,
    })
  }
  return diagnostics
}
