import { isAbsolute, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ProcedureGraph } from '@cognnitive/nn-core'

export interface PersonTurnInput {
  banner: string
  consoleUrl: string
  consoleFresh: boolean
  stepName: string
  root: string
  graph: Pick<ProcedureGraph, 'artifacts'>
  /** The run's artifact rows (`run.artifacts`): slug to its recorded value and status. */
  artifacts: Record<string, { value?: string; status?: string }>
}

const SHOWN: ReadonlySet<string> = new Set(['produced', 'validated'])

/**
 * The one Markdown block an agent relays verbatim when the turn passes to a person: the banner,
 * the console link in a fenced block (T3 Code drops the `#fragment` of a file: link written as
 * Markdown), a refresh note while the console is behind, and the run's file documents.
 */
export function personTurnMessage(input: PersonTurnInput): string {
  const lines = [
    input.banner,
    '',
    `It is your turn: **${input.stepName}**. Open it in the domain console:`,
    '',
    '```',
    input.consoleUrl,
    '```',
  ]
  if (!input.consoleFresh)
    lines.push(
      '',
      'The console is still refreshing: if it shows the previous step, reload it in a few seconds.',
    )
  const docs = Object.entries(input.graph.artifacts).flatMap(([slug, def]) => {
    const row = input.artifacts[slug]
    if (def.kind !== 'file' || !row?.value || !SHOWN.has(row.status ?? '')) return []
    const abs = isAbsolute(row.value) ? resolve(row.value) : join(input.root, row.value)
    return [`- ${def.name || slug}: ${pathToFileURL(abs).href}`]
  })
  if (docs.length > 0) lines.push('', 'Documents of this run:', ...docs)
  return lines.join('\n')
}
