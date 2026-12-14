/**
 * Reads the Synchronization elements of a sources catalog (`sources/sources_NN.md`).
 * Pure and browser-safe: text in, declarations and diagnostics out.
 */

import { SLUG_RE } from '../address/grammar.js'
import { parseKnowledge } from '../parser/index.js'
import type { ReferenceDiagnostic } from '../validator/references.js'

/** Canonical path of the sources catalog where Synchronization elements are declared. */
export const SOURCES_CATALOG_FILE = 'sources/sources_NN.md'

export interface Synchronization {
  alias: string
  origin: string
  kind: 'file' | 'folder'
  status: 'active' | 'paused'
}

const CONCEPT = 'Synchronization'
const MIGRATE_HINT =
  'node skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --import-as-source --new-domain-dir <new-dir>'

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/**
 * The declared synchronizations, in document order. An invalid or duplicate alias
 * is reported and never returned, so it can never name a mirror path. A missing
 * `status` means `active`; a `kind` other than `file` means `folder`.
 * A Synchronization carrying retired `state::` is refused with an actionable
 * legacy diagnostic instead of silently reading or falling back.
 */
export function readSynchronizations(catalog: string): {
  synchronizations: Synchronization[]
  diagnostics: ReferenceDiagnostic[]
} {
  const synchronizations: Synchronization[] = []
  const diagnostics: ReferenceDiagnostic[] = []
  const seen = new Set<string>()

  for (const el of parseKnowledge(catalog).elements.get(CONCEPT) ?? []) {
    if (el.fields['state'] !== undefined) {
      diagnostics.push({
        path: `elements.${CONCEPT}.${el.name}.fields.state`,
        message: `LEGACY_SYNCHRONIZATION_STATE: Synchronization "${el.name}" uses retired field "state::" instead of "status::". Run \`${MIGRATE_HINT}\`.`,
        severity: 'error',
        code: 'LEGACY_SYNCHRONIZATION_STATE',
        meta: { field: 'state' },
      })
      continue
    }
    const alias = text(el.fields['alias'])
    const path = `elements.${CONCEPT}.${el.name}.fields.alias`
    if (!SLUG_RE.test(alias)) {
      diagnostics.push({
        path,
        message: `SYNC_ALIAS_INVALID: alias "${alias}" of Synchronization "${el.name}" is not a folder-safe slug; use lowercase letters, digits and hyphens`,
        severity: 'error',
        code: 'SYNC_ALIAS_INVALID',
        meta: { field: 'alias' },
      })
      continue
    }
    if (seen.has(alias)) {
      diagnostics.push({
        path,
        message: `SYNC_ALIAS_DUPLICATE: alias "${alias}" of Synchronization "${el.name}" is already declared; aliases are unique within the domaiNN`,
        severity: 'error',
        code: 'SYNC_ALIAS_DUPLICATE',
        meta: { field: 'alias' },
      })
      continue
    }
    seen.add(alias)
    synchronizations.push({
      alias,
      origin: text(el.fields['origin_uri']),
      kind: text(el.fields['kind']) === 'file' ? 'file' : 'folder',
      status: text(el.fields['status']) === 'paused' ? 'paused' : 'active',
    })
  }
  return { synchronizations, diagnostics }
}
