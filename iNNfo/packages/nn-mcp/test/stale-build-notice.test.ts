import { describe, it, expect } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { bannerVersionOf, dispatchTool, staleBuildNotice, withStaleNotice } from '../src/server.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

/**
 * A package update replaces the bundle on disk while the process that is
 * serving it keeps the bytes it booted from, so the old behaviour answers and
 * every symptom reads as a product bug. The first successful call compares the
 * version baked into this process with the one baked into the file it loaded,
 * and appends one restart hint when they differ.
 *
 * The bundle is the only usable source: the flat install ships a
 * `package.json` that declares `0.0.0`, so reading it would call every install
 * stale.
 */

const BANNER = `/*!
 * nn-mcp.bundle.js - standalone Model Context Protocol server for cogNNitive.
 * Version: 0.72.2
 *
 * Includes third-party software:
 * - @modelcontextprotocol/sdk (MIT)
 */
`

describe('bannerVersionOf', () => {
  it('reads the version named by a bundle banner', () => {
    expect(bannerVersionOf(BANNER)).toBe('0.72.2')
  })

  it('reports null for a file without a banner (dist build, source file)', () => {
    expect(bannerVersionOf('export const server = 1\n')).toBeNull()
  })

  it('does not read a version out of arbitrary prose', () => {
    expect(bannerVersionOf('Version: 9.9.9\n')).toBeNull()
  })
})

describe('staleBuildNotice', () => {
  it('names both versions and the restart when the file moved on', () => {
    const notice = staleBuildNotice('0.72.1', '0.72.2')
    expect(notice).toContain('0.72.1')
    expect(notice).toContain('0.72.2')
    expect(notice).toContain('restart the MCP process')
  })

  it('is one line', () => {
    const notice = staleBuildNotice('0.72.1', '0.72.2')
    expect(notice?.split('\n')).toHaveLength(1)
  })

  it('says nothing when the served file is the running build', () => {
    expect(staleBuildNotice('0.72.2', '0.72.2')).toBeNull()
  })

  it('says nothing when either version is unknown', () => {
    expect(staleBuildNotice(null, '0.72.2')).toBeNull()
    expect(staleBuildNotice('0.72.2', null)).toBeNull()
  })
})

describe('withStaleNotice', () => {
  const payload: CallToolResult = {
    content: [{ type: 'text', text: '{"ok":true,"version":"innfo-list-knowledge@1"}' }],
  }

  it('appends the hint as a second block so the envelope stays parseable', () => {
    const result = withStaleNotice(payload, staleBuildNotice('0.72.1', '0.72.2'))
    expect(result.content).toHaveLength(2)
    expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual({
      ok: true,
      version: 'innfo-list-knowledge@1',
    })
    expect((result.content[1] as { text: string }).text).toContain('restart the MCP process')
  })

  it('returns the result untouched when there is nothing to say', () => {
    expect(withStaleNotice(payload, null)).toBe(payload)
  })
})

describe('a dispatched call', () => {
  it('carries the restart hint as its second block, never inside the envelope', async () => {
    const domain = await mkdtemp(join(tmpdir(), 'nn-mcp-stale-'))
    try {
      const result = await dispatchTool('list_knowledge', { domain }, 'restart hint')
      expect(result.content).toHaveLength(2)
      // The envelope is still the first block and still parses: no consumer breaks.
      const body = JSON.parse((result.content[0] as { text: string }).text)
      expect(body).toHaveProperty('version')
      expect((result.content[1] as { text: string }).text).toBe('restart hint')
    } finally {
      await rm(domain, { recursive: true, force: true })
    }
  })

  it('adds no second block on a matched build', async () => {
    const domain = await mkdtemp(join(tmpdir(), 'nn-mcp-stale-'))
    try {
      const result = await dispatchTool('list_knowledge', { domain }, null)
      expect(result.content).toHaveLength(1)
    } finally {
      await rm(domain, { recursive: true, force: true })
    }
  })

  it('never decorates an unknown tool', async () => {
    // The hint is taken only once a call produced a result, so this path must not
    // show it (and, on the real path, must not consume it either).
    const result = await dispatchTool('no_such_tool', {}, 'restart hint')
    expect(result.content).toHaveLength(1)
    expect(result.isError).toBe(true)
  })
})
