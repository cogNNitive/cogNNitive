/**
 * THE detector of the retired `executions/` layout, shared by nn-mcp and (through the
 * generated mirror) by nn-preflight. Node only.
 */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { IMPORT_AS_SOURCE_COMMAND } from './migrate-command.js'

const MIGRATION_DETAIL = `This domaiNN uses the retired executions/ layout (or Procedure Execution documents). Hard cutover replaced executions/ with runs/. Run \`${IMPORT_AS_SOURCE_COMMAND}\` to import sealed history into a fresh domaiNN.`

const SPEC_FOLDER_DETAIL =
  'This domaiNN still carries the retired specs/bluepriNNts/executions/ folder; no run history is stored in it, so no migration is needed. Fix it in two steps: delete specs/bluepriNNts/executions/ (and executions/ if it exists and is empty), then run hydrate_blueprint blueprint_name=runs.'

/** The retired folders `root` still carries, relative to it. */
export function legacyExecutionsPaths(root: string): string[] {
  return ['executions', 'specs/bluepriNNts/executions'].filter((path) =>
    existsSync(join(root, path)),
  )
}

/** True when `root` still carries legacy `executions/` or `specs/bluepriNNts/executions/`. */
export function hasLegacyExecutionsDomain(root: string): boolean {
  return legacyExecutionsPaths(root).length > 0
}

/** Whether `executions/` holds anything: recorded executions that a new domaiNN would import. */
function hasRecordedExecutions(root: string): boolean {
  try {
    return readdirSync(join(root, 'executions')).length > 0
  } catch {
    return false
  }
}

/**
 * What to tell a caller whose domaiNN is a LEGACY_EXECUTIONS_DOMAIN. The migration to a new
 * domaiNN is only worth proposing when `executions/` holds recorded executions; a leftover
 * `specs/bluepriNNts/executions/` folder alone is deleted and the runs package hydrated.
 */
export function legacyExecutionsDetail(root: string): string {
  const specFolderOnly =
    existsSync(join(root, 'specs', 'bluepriNNts', 'executions')) && !hasRecordedExecutions(root)
  return specFolderOnly ? SPEC_FOLDER_DETAIL : MIGRATION_DETAIL
}
