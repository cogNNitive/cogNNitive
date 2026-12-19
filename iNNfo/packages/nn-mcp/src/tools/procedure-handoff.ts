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
  call?: { slug: string; procedure?: string; name?: string }
  /** The runs started from this step (`step.called_runs`, with whose turn each one waits on). */
  calledRuns?: ReadonlyArray<{ run: string; status: string; turn?: 'person' | 'agent' }>
}

export interface ReturnToCallerInput {
  banner: string
  /** `<run-id>@<step-slug>`: the Step Run row of the run that called the finished one. */
  caller: string
  /** Deep link that opens the calling run at that step. */
  callerUrl: string
  /** Who performs the calling step; it decides whom the message addresses. */
  callerExecutor?: string
  /** The calling step's title and its procedure's name: what a person calls it. */
  callerStepName?: string
  callerProcedureName?: string
}

/** The caller as a person reads it: procedure and step title first, the raw address after. */
function callerLabel(input: ReturnToCallerInput): string {
  const named = [input.callerProcedureName, input.callerStepName].filter(Boolean).join(' › ')
  return named ? `**${named}** (\`${input.caller}\`)` : `**${input.caller}**`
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
      `This run was called by ${callerLabel(input)} and is complete. That step is an agent's: complete it now with \`procedure_record\` (run \`${callerRun}\`, step \`${callerStep}\`, action \`complete\`); there is nothing for the person to do.`,
    ].join('\n')
  }
  return [
    input.banner,
    '',
    `This run was called by ${callerLabel(input)} and is complete. Go back to that step:`,
    '',
    '```',
    input.callerUrl,
    '```',
  ].join('\n')
}

/**
 * What a person's call step says about the call. The person is the only addressee: they start the
 * called procedure from the step in the console, so the line never carries an agent instruction.
 * A live called run (open or paused) is waited on; a completed one means the step can finish; a
 * cancelled or failed one is no call at all and the line offers it again.
 */
function callLine(
  call: NonNullable<PersonTurnInput['call']>,
  calledRuns: NonNullable<PersonTurnInput['calledRuns']>,
): string {
  // The person reads the procedure's display name (the console's "Run <name>" button); the call
  // slug and the procedure id stay beside it for whoever needs to start it by hand.
  const label = call.name ?? call.slug
  const ids = [
    call.name ? `call \`${call.slug}\`` : '',
    call.procedure ? `\`${call.procedure}\`` : '',
  ]
    .filter(Boolean)
    .join(', ')
  const head = `This step calls **${label}**`
  const live = liveCalledRun(calledRuns)
  if (live) {
    const turn = live.turn ? `, its turn: ${live.turn}` : ''
    return `${head}: waiting on **${live.run}** (${live.status}${turn}). Do not start it again.`
  }
  const done = calledRuns.find((r) => r.status === 'completed')
  if (done) return `${head}: called run **${done.run}** completed: finish this step.`
  const cancelled = calledRuns.filter((r) => r.status === 'cancelled')
  if (cancelled.length > 0)
    return `${head}: called run **${cancelled.map((r) => r.run).join(', ')}** was cancelled. Run ${label}${ids ? ` (${ids})` : ''} again from this step in the console, or cancel this run.`
  return `${head}${ids ? ` (${ids})` : ''}: open it from this step in the console (Run ${label}).`
}

const liveCalledRun = (calledRuns: NonNullable<PersonTurnInput['calledRuns']>) =>
  calledRuns.find((r) => r.status === 'open' || r.status === 'paused')

/**
 * The opening line of a person's handoff. It says whose turn it is: the person's in this step, or,
 * while a run this step called is open, the called run's (an agent's turn there is not the
 * person's, so the line never claims it).
 */
function openingLine(input: PersonTurnInput): string {
  const live = input.call ? liveCalledRun(input.calledRuns ?? []) : undefined
  if (!live) return `It is your turn: **${input.stepName}**. Open it in the domain console:`
  if (live.status === 'paused')
    return `**${input.stepName}** is waiting on its called run **${live.run}**, which is paused. Open it in the domain console:`
  if (live.turn === 'agent')
    return `**${input.stepName}** is waiting on its called run **${live.run}**, where it is the agent's turn, not yours yet. The step is in the domain console:`
  return `It is your turn in the called run **${live.run}** of **${input.stepName}**. Open it in the domain console:`
}

const SHOWN: ReadonlySet<string> = new Set(['produced', 'validated'])

/**
 * The one Markdown block an agent relays verbatim when the turn passes to a person: the banner,
 * the console link in a fenced block (T3 Code drops the `#fragment` of a file: link written as
 * Markdown), a refresh note while the console is behind, and the run's file documents.
 */
export function personTurnMessage(input: PersonTurnInput): string {
  const lines = [input.banner, '', openingLine(input), '', '```', input.consoleUrl, '```']
  if (input.call) lines.push('', callLine(input.call, input.calledRuns ?? []))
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
