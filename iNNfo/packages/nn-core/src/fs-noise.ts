/**
 * Filesystem noise the product never treats as content.
 *
 * Two kinds of entry sit in a workspace without being part of it:
 *
 * - OS shell files (`desktop.ini`, `Thumbs.db`, `.DS_Store`) that Explorer and
 *   Finder drop into any folder the user opens. They are why `init_domain`
 *   used to refuse a directory the user considered empty.
 * - Backup folders (`_sync-backup-*`, `_quarantine-*`) written by sync clients
 *   and the product's own quarantine step. A backup copy of a view is a second
 *   copy of the same documents, so a scan that descends into one reports every
 *   document twice.
 *
 * This is the ONE list. `nn-mcp` (through `init_domain`) and the skills
 * (`skills/nn-sources`, `skills/nn-preflight`) read these predicates instead of
 * each keeping its own copy of the names.
 */

/** OS shell files by lower-case name: Explorer, Finder and thumbnail caches. */
const OS_SHELL_FILES = new Set(['desktop.ini', 'thumbs.db', '.ds_store'])

/**
 * True for an OS shell file (case-insensitive — `DESKTOP.INI` is the same file
 * on Windows).
 */
export function isOsShellFile(name: string): boolean {
  return OS_SHELL_FILES.has(name.toLowerCase())
}

/**
 * True for a folder that holds a backup copy of the workspace rather than the
 * workspace: the sync clients' `_sync-backup-*` and the product's
 * `_quarantine-*`.
 */
export function isBackupDir(name: string): boolean {
  const lower = name.toLowerCase()
  return lower.startsWith('_sync-backup-') || lower.startsWith('_quarantine-')
}

/**
 * True for an entry a discovery walker must ignore entirely: an OS shell file
 * or a backup folder.
 *
 * This answers "is this noise", not "is this hidden": only the names above are
 * covered. A walker that also skips dotfiles must keep that rule of its own,
 * because `.git` and `.cache` are directories the product does read.
 */
export function isWorkspaceNoise(name: string): boolean {
  return isOsShellFile(name) || isBackupDir(name)
}

/** The OS shell file names, for callers that need to enumerate them. */
export function osShellFileNames(): string[] {
  return [...OS_SHELL_FILES]
}
