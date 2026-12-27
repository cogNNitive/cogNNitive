/**
 * The one spelling of the commands and repairs that legacy-shape diagnostics print.
 * Pure and browser-safe: strings only.
 */

/** `migrate-domain.js` at the installed skill path; a repository-relative path only exists in a checkout. */
export const MIGRATE_DOMAIN_COMMAND = 'node ~/.agents/skills/nn-update/scripts/migrate-domain.js'

/** The migration command for one mode (`--freeze-slugs`, `--import-as-source …`). */
export function migrateDomainCommand(mode: string): string {
  return `${MIGRATE_DOMAIN_COMMAND} --domain-dir <dir> ${mode}`
}

/** Creates a new domaiNN and imports the old one into it as a Source. */
export const IMPORT_AS_SOURCE_COMMAND = migrateDomainCommand(
  '--import-as-source --new-domain-dir <new-dir>',
)

/** The refusal of a retired field name. */
export function retiredFieldDetail(
  concept: string,
  element: string,
  field: string,
  replacement: string,
): string {
  return `${concept} "${element}" uses retired field "${field}::" instead of "${replacement}::". Run \`${IMPORT_AS_SOURCE_COMMAND}\`.`
}
