#!/usr/bin/env node
/**
 * PreToolUse guardrail (U2-7): prevents unguarded direct MCP calls to billable
 * media/generation providers (wavespeed, replicate, fal, elevenlabs, runway, kling, luma).
 *
 * Paid provider calls must run through the domain's budget-guarded script/runner so
 * `daily_budget`, cost tracking, and review gates apply. Only an explicit one-off chat
 * authorization (`NN_ALLOW_BILLABLE_MCP_ONCE=1`) bypasses the hook without raising
 * domain `daily_budget`.
 *
 * Handles both Claude Code (`tool_name`/`tool_input`) and Antigravity (`toolCall`) shapes.
 * Exit 2 blocks; exit 0 allows.
 */

export const DEFAULT_BILLABLE_PROVIDERS = [
  'wavespeed',
  'replicate',
  'fal',
  'elevenlabs',
  'runway',
  'kling',
  'luma',
]

export function billableProviders(env = process.env) {
  const extra = (env.NN_BILLABLE_MCP_PROVIDERS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  return new Set([...DEFAULT_BILLABLE_PROVIDERS, ...extra])
}

/**
 * Extracts `{ toolName, mcpServer }` across Claude Code and Antigravity hook payloads.
 */
export function normalizeHookPayload(payload) {
  if (!payload || typeof payload !== 'object') return {}
  if (typeof payload.tool_name === 'string') {
    return { toolName: payload.tool_name }
  }
  if (payload.toolCall && typeof payload.toolCall === 'object') {
    return { toolName: payload.toolCall.name }
  }
  return {}
}

/**
 * Returns the matched billable provider name if `toolName` directly targets a billable
 * MCP server (`mcp__<provider>__<tool>` or `<provider>__<tool>`), else `null`.
 */
export function matchBillableMcpTool(toolName, env = process.env) {
  if (typeof toolName !== 'string' || toolName.trim() === '') return null
  const providers = billableProviders(env)
  const lower = toolName.trim().toLowerCase()
  const mcpMatch = /^(?:mcp[_-]+)?([a-z0-9_-]+?)__/.exec(lower)
  if (mcpMatch && providers.has(mcpMatch[1])) return mcpMatch[1]
  // Also match server:tool or mcp_<server>_<tool>
  const colonMatch = /^([a-z0-9_-]+?):/.exec(lower)
  if (colonMatch && providers.has(colonMatch[1])) return colonMatch[1]
  return null
}

export function evaluateBillableMcpHook(payload, env = process.env) {
  const { toolName } = normalizeHookPayload(payload)
  const provider = matchBillableMcpTool(toolName, env)
  if (!provider) return { allowed: true }
  if (env.NN_ALLOW_BILLABLE_MCP_ONCE === '1') return { allowed: true, provider, exception: true }
  return {
    allowed: false,
    provider,
    reason:
      `BLOCKED: direct billable MCP tool call "${toolName}" (provider "${provider}") is disallowed.\n` +
      'Run generation through the domain budget-guarded pipeline (produce / daily_budget ledger) so spend caps and review gates apply. ' +
      'If an explicit one-off budget exception was confirmed in chat, set NN_ALLOW_BILLABLE_MCP_ONCE=1 for that single run without raising domain daily_budget.',
  }
}

const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').replace(/^.*\//, ''))

if (isMain) {
  let raw = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk) => {
    raw += chunk
  })
  process.stdin.on('end', () => {
    let payload
    try {
      payload = JSON.parse(raw)
    } catch {
      process.stderr.write(
        'guard-billable-mcp: could not parse hook payload; tool call NOT checked.\n',
      )
      process.exit(0)
    }
    const verdict = evaluateBillableMcpHook(payload, process.env)
    if (!verdict.allowed) {
      process.stderr.write(`${verdict.reason}\n`)
      process.exit(2)
    }
    process.exit(0)
  })
}
