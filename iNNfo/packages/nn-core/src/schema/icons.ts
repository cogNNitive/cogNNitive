/**
 * The `icon::` contract of a Concept Definition.
 *
 * The console draws a Concept's icon from the fixed map in
 * `iNNfo/specs/bluepriNNts/console/nn-icons.js`, and `getIconPaths` returns a
 * placeholder for any name absent from it. Nothing reported that, so a
 * bluepriNNt with an invented icon looked fine until someone opened the
 * console and saw a generic glyph. This module is the compile-time answer: a
 * name outside the known set is `INVALID_ICON`, and the message names both the
 * offending icon and the accepted ones.
 *
 * `CONSOLE_ICONS` must mirror the console map. `LEGACY_ICONS` is debt, not a
 * second contract: it holds the names already published by the shipped
 * bluepriNNts that the console map does not carry, so that adding this check
 * refuses a NEW invented name without invalidating a single existing document.
 * A name leaves this list when the console starts rendering it, never by being
 * quietly dropped. `tests/schema/icons.test.ts` guards both halves.
 */

/** Every icon the console map can render (`nn-icons.js`). */
export const CONSOLE_ICONS: readonly string[] = [
  'activity',
  'arrow-down',
  'arrow-left',
  'arrow-right',
  'arrow-up',
  'arrow-up-down',
  'bar-chart-2',
  'box',
  'boxes',
  'calendar',
  'check',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'chevron-up',
  'clipboard',
  'clipboard-check',
  'clock',
  'copy',
  'cpu',
  'database',
  'decision',
  'dollar-sign',
  'download',
  'edit',
  'event',
  'external-link',
  'eye',
  'eye-off',
  'file',
  'file-text',
  'filter',
  'folder',
  'folder-tree',
  'gauge',
  'git-branch',
  'hash',
  'info',
  'layers',
  'layout-dashboard',
  'link',
  'list-ordered',
  'maximize-2',
  'minimize-2',
  'minus',
  'more-vertical',
  'package',
  'pencil',
  'pie-chart',
  'play',
  'plus',
  'receipt',
  'refresh',
  'refresh-cw',
  'search',
  'settings',
  'shield',
  'skip',
  'skip-forward',
  'sparkles',
  'split',
  'table',
  'tag',
  'task',
  'terminal',
  'trash-2',
  'trending-down',
  'trending-up',
  'upload',
  'users',
  'workflow',
  'wrench',
  'x',
  'zoom-in',
  'zoom-out',
]

/**
 * Names the shipped bluepriNNts already declare that the console map does not
 * carry. They render a placeholder today; refusing them would invalidate the
 * published corpus, so they stay accepted until the console grows the glyph.
 */
export const LEGACY_ICONS: readonly string[] = [
  'alert-triangle',
  'award',
  'banknote',
  'bar-chart-3',
  'book-open',
  'bot',
  'building-2',
  'calculator',
  'check-square',
  'circle-alert',
  'circle-help',
  'clapperboard',
  'coins',
  'compass',
  'contact',
  'door-open',
  'ellipsis',
  'feather',
  'file-check',
  'file-cog',
  'file-input',
  'file-output',
  'file-symlink',
  'film',
  'flag',
  'flask-conical',
  'folder-kanban',
  'frame',
  'gavel',
  'gem',
  'gift',
  'git-commit',
  'git-commit-horizontal',
  'github',
  'globe',
  'goal',
  'heart',
  'image',
  'inbox',
  'key-round',
  'landmark',
  'layout',
  'layout-list',
  'lightbulb',
  'line-chart',
  'list-checks',
  'log-in',
  'map',
  'megaphone',
  'message-circle',
  'message-square',
  'messages-square',
  'mic',
  'microscope',
  'monitor-play',
  'mountain',
  'newspaper',
  'palette',
  'paperclip',
  'play-circle',
  'plug',
  'presentation',
  'radio-tower',
  'rocket',
  'route',
  'ruler',
  'scale',
  'scroll-text',
  'settings-2',
  'share-2',
  'shield-alert',
  'shopping-bag',
  'sliders',
  'sliders-horizontal',
  'store',
  'swords',
  'target',
  'telescope',
  'user',
  'user-check',
  'user-cog',
  'user-round',
  'users-round',
  'zap',
]

/** The accepted names: what the console renders plus the published debt. */
export const VALID_ICONS: ReadonlySet<string> = new Set([...CONSOLE_ICONS, ...LEGACY_ICONS])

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

/** The console lowercases a name before looking it up, so validation does too. */
export function normalizeIcon(name: string): string {
  return name.trim().toLowerCase()
}

/** Whether the console can draw this name today, or it is accepted debt. */
export function isKnownIcon(name: string): boolean {
  return VALID_ICONS.has(normalizeIcon(name))
}

/**
 * Validates the `icon::` of every Concept in a composed schema: one that no
 * renderer will draw is an error naming the icon and listing the accepted set.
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
      message:
        `INVALID_ICON: concept "${concept.name}" - icon "${concept.icon}" is not a known icon; ` +
        `the console renders: ${CONSOLE_ICONS.join(', ')}; ` +
        `already-published names are also accepted: ${LEGACY_ICONS.join(', ')}`,
    })
  }
  return diagnostics
}
