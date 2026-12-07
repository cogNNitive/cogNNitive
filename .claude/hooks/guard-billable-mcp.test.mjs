import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { evaluateBillableMcpHook, matchBillableMcpTool } from './guard-billable-mcp.mjs'

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'guard-billable-mcp.mjs')

test('matches Claude and Antigravity billable provider MCP tool names', () => {
  assert.equal(matchBillableMcpTool('mcp__wavespeed__image_to_video'), 'wavespeed')
  assert.equal(matchBillableMcpTool('mcp__replicate__create_prediction'), 'replicate')
  assert.equal(matchBillableMcpTool('fal__flux_dev'), 'fal')
  assert.equal(matchBillableMcpTool('wavespeed:generate'), 'wavespeed')
  assert.equal(matchBillableMcpTool('mcp__nn-mcp__apply_change'), null)
  assert.equal(matchBillableMcpTool('Bash'), null)
})

test('blocks direct billable MCP calls unless NN_ALLOW_BILLABLE_MCP_ONCE=1 is set', () => {
  const blocked = evaluateBillableMcpHook(
    { tool_name: 'mcp__wavespeed__text_to_video', tool_input: { prompt: 'x' } },
    {},
  )
  assert.equal(blocked.allowed, false)
  assert.match(blocked.reason, /daily_budget/)
  assert.match(blocked.reason, /NN_ALLOW_BILLABLE_MCP_ONCE=1/)

  const allowedOnce = evaluateBillableMcpHook(
    { toolCall: { name: 'mcp__replicate__run' } },
    { NN_ALLOW_BILLABLE_MCP_ONCE: '1' },
  )
  assert.equal(allowedOnce.allowed, true)
  assert.equal(allowedOnce.exception, true)
})

test('CLI hook exits 2 on billable provider MCP and 0 on non-billable MCP tools', () => {
  const resBlock = spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: 'mcp__wavespeed__text_to_image', tool_input: {} }),
    encoding: 'utf8',
  })
  assert.equal(resBlock.status, 2)
  assert.match(resBlock.stderr, /BLOCKED/)

  const resAllow = spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: 'mcp__nn-mcp__propose_changeset', tool_input: {} }),
    encoding: 'utf8',
  })
  assert.equal(resAllow.status, 0)
})

test('matches billable providers behind plugin and connector server prefixes', () => {
  assert.equal(matchBillableMcpTool('mcp__plugin_fal_fal__run'), 'fal')
  assert.equal(matchBillableMcpTool('mcp__claude_ai_Replicate__create_prediction'), 'replicate')
  assert.equal(matchBillableMcpTool('mcp__plugin_elevenlabs-tts__speak'), 'elevenlabs')
  // A provider name that is only part of a longer word is not a match.
  assert.equal(matchBillableMcpTool('mcp__falcon__query'), null)
  assert.equal(matchBillableMcpTool('mcp__plugin_context7_context7__query_docs'), null)
})

test('CLI hook fails closed on an unparseable payload', () => {
  const res = spawnSync('node', [HOOK], { input: '{not json', encoding: 'utf8' })
  assert.equal(res.status, 2)
  assert.match(res.stderr, /could not parse/)
})
