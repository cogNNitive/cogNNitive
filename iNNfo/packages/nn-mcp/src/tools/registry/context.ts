/** What every tool module shares: the registry entry type, the domaiNN root and the result helpers. */

import { isDomainRoot, findDomainRoot, envelope } from '@cognnitive/nn-core'
import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js'

export type ToolHandler = (args: Record<string, unknown>) => Promise<CallToolResult>

export interface ToolEntry {
  definition: Tool
  handler: ToolHandler
}

/**
 * Resolves the domaiNN root: `INNFO_DOMAIN_DIR` wins, else the nearest
 * `domaiNN_NN.md` found by walking up from `cwd` (so `specs/` lands inside the
 * domaiNN even when the server starts from a subdirectory), else `cwd` itself.
 * `.git` is never consulted: a domaiNN does not need a repository.
 */
export function resolveRootDir(cwd: string, env: NodeJS.ProcessEnv): string {
  return env.INNFO_DOMAIN_DIR ?? findDomainRoot(cwd) ?? cwd
}

/** Root directory for knowledge scanning and `specs/` placement. */
export const ROOT_DIR: string = resolveRootDir(process.cwd(), process.env)

/**
 * `resolveRootDir` falls back to `cwd` when it finds no domaiNN, so a server booted
 * in a directory that is not a domaiNN (the report saw `~/.agents/mcp`, and
 * `~/.agents` is a legitimate read source for bluepriNNts) would write into its own
 * working directory. Reads already refuse that root with `NO_DOMAIN_ROOT`; a write
 * refuses it here, before the handler runs, so nothing is created anywhere.
 *
 * `init_domain` is the one mutating tool that must run without a root: it creates one.
 */
/** A mutating call whose resolved root is not a domaiNN; carried to `dispatchTool`. */
export class NoDomainRootError extends Error {
  readonly payload: Record<string, unknown>

  constructor(root: string, tool: string) {
    const domain =
      `${root} holds no domaiNN_NN.md, so it is not a domaiNN and a mutating tool ` +
      `never writes there. Point the server at a domaiNN (or pass domain) before "${tool}" writes.`
    super(`NO_DOMAIN_ROOT: ${domain}`)
    this.name = 'NoDomainRootError'
    this.payload = { ok: false, code: 'NO_DOMAIN_ROOT', root, tool, detail: domain }
  }
}

/** Throws when a mutating tool resolved a root that is not a domaiNN. */
export function assertDomainRootForWrite(tool: string, root: string): void {
  if (!isDomainRoot(root)) throw new NoDomainRootError(root, tool)
}

/* ── Response helpers ────────────────────────────────────────── */

export function textResult(text: string): CallToolResult {
  return { content: [{ type: 'text', text }] }
}

export function errorResult(text: string): CallToolResult {
  return { content: [{ type: 'text', text }], isError: true }
}

/** changeset-review-gate: the one refusal an agent-facing tool returns for a verdict. */
const GATE_VERDICT_REFUSED = 'GATE_VERDICT_REFUSED'

export function verdictRefusedResult(detail: string): CallToolResult {
  return errorResult(
    JSON.stringify({
      ok: false,
      code: GATE_VERDICT_REFUSED,
      message: `${GATE_VERDICT_REFUSED}: a review_gate is a human verdict written by the console. ${detail}`,
    }),
  )
}

// The procedure runner tools: one envelope each; a refusal is an isError result carrying its code.
export async function runnerResult(
  kind: string,
  call: (root: string, args: Record<string, unknown>) => Promise<{ ok: boolean }>,
  args: Record<string, unknown>,
  /** Set for the writers of this family: a run or a handoff is written beside the domaiNN. */
  mutates = false,
): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  if (mutates) assertDomainRootForWrite(kind.replace('innfo-', ''), root)
  const result = await call(root, args)
  const text = JSON.stringify(envelope(kind, result as Record<string, unknown>), null, 2)
  return result.ok ? textResult(text) : errorResult(text)
}
