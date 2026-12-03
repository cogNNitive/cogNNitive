import { describe, it, expect } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { bannerVersionOf, dispatchTool, staleBuildNotice } from '../src/server.js'

/**
 * A package update replaces the bundle on disk while the process that is
 * serving it keeps the bytes it booted from, so the old behaviour answers and
 * every symptom reads as a product bug (an empty `procedures: []` after `nn
 * update`, UP-19). Every call compares the version baked into this process with
 * the one baked into the file it loaded and, when they differ, refuses with
 * RESTART_REQUIRED instead of answering from the old build.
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

describe('a dispatched call', () => {
  it('refuses with RESTART_REQUIRED, naming both versions, when the bundle moved on', async () => {
    const domain = await mkdtemp(join(tmpdir(), 'nn-mcp-stale-'))
    try {
      const result = await dispatchTool(
        'list_knowledge',
        { domain },
        staleBuildNotice('0.72.1', '0.72.2'),
      )
      expect(result.isError).toBe(true)
      expect(result.content).toHaveLength(1)
      const body = JSON.parse((result.content[0] as { text: string }).text)
      expect(body.ok).toBe(false)
      expect(body.code).toBe('RESTART_REQUIRED')
      expect(body.message).toContain('0.72.1')
      expect(body.message).toContain('0.72.2')
      expect(body.message).toContain('restart the MCP process')
    } finally {
      await rm(domain, { recursive: true, force: true })
    }
  })

  it('refuses before the handler runs, so the old build answers nothing (no empty procedures list)', async () => {
    const result = await dispatchTool('list_blueprint_procedures', { name: 'procedures' }, 'stale')
    const body = JSON.parse((result.content[0] as { text: string }).text)
    expect(body.code).toBe('RESTART_REQUIRED')
    expect(body).not.toHaveProperty('procedures')
  })

  it('answers normally on a matched build', async () => {
    const domain = await mkdtemp(join(tmpdir(), 'nn-mcp-stale-'))
    try {
      const result = await dispatchTool('list_knowledge', { domain }, null)
      expect(result.content).toHaveLength(1)
      expect(JSON.parse((result.content[0] as { text: string }).text)).toHaveProperty('version')
    } finally {
      await rm(domain, { recursive: true, force: true })
    }
  })

  it('still reports an unknown tool as unknown', async () => {
    const result = await dispatchTool('no_such_tool', {}, null)
    expect(result.isError).toBe(true)
    expect((result.content[0] as { text: string }).text).toContain('Unknown tool')
  })
})
