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
  /** The procedure this step calls, when it is a call step. */
  call?: { slug: string; procedure?: string }
  /** `<run-id>@<step-slug>`: what a called run is started with as its `caller`. */
  stepAddress?: string
}

export interface ReturnToCallerInput {
  banner: string
  /** `<run-id>@<step-slug>`: the Step Run row of the run that called the finished one. */
  caller: string
  /** Deep link that opens the calling run at that step. */
  callerUrl: string
  /** Who performs the calling step; it decides whom the message addresses. */
  callerExecutor?: string
}

/**
 * The Markdown block an agent relays when a CALLED run completes: it names the calling step the
 * work goes back to. The called run ends on its own; the step that called it stays where it was
 * until someone records it, so this is the only pointer back.
 */
export function returnToCallerMessage(input: ReturnToCallerInput): string {
  if (input.callerExecutor === 'agent') {
    const [callerRun, callerStep] = input.caller.split('@')
    return [
      input.banner,
      '',
      `This run was called by **${input.caller}** and is complete. That step is an agent's: complete it now with \`procedure_record\` (run \`${callerRun}\`, step \`${callerStep}\`, action \`complete\`); there is nothing for the person to do.`,
    ].join('\n')
  }
  return [
    input.banner,
    '',
    `This run was called by **${input.caller}** and is complete. Go back to that step:`,
    '',
    '```',
    input.callerUrl,
    '```',
  ].join('\n')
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
  if (input.call) {
    const start = input.call.procedure
      ? `start it with \`procedure_start\` (procedure \`${input.call.procedure}\`${input.stepAddress ? `, caller \`${input.stepAddress}\`` : ''})`
      : 'open it from the step in the console'
    lines.push('', `This step calls **${input.call.slug}**: ${start}.`)
  }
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
