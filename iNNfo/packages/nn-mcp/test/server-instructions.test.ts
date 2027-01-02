import { describe, it, expect } from 'vitest'
import { serverOptions, toolDefinitions } from '../src/server.js'

/**
 * The server-level contract: what an agent is told before it calls a single
 * tool. Tool annotations describe one call; the instructions describe the
 * whole surface and who owns the consequences.
 */
describe('nn-mcp tells an agent what it is about to touch', () => {
  it('declares server instructions instead of leaving the initialize result bare', () => {
    expect(typeof serverOptions.instructions).toBe('string')
    expect(serverOptions.instructions.length).toBeGreaterThan(0)
  })

  it('hands the review and the backup to the caller, and claims no warranty', () => {
    const text = serverOptions.instructions
    expect(text).toMatch(/review/i)
    expect(text).toMatch(/back ?up/i)
    expect(text).toMatch(/no warranty|as is/i)
  })

  it('names what actually changes, so the elast radius is not a mystery', () => {
    expect(serverOptions.instructions).toMatch(/workspace|domaiNN/i)
  })

  it('every tool declares whether it writes, so a client can gate on it', () => {
    expect(toolDefinitions.filter((t) => !t.annotations).map((t) => t.name)).toEqual([])
  })

  it('a destructive tool is never also advertised as read-only', () => {
    const contradictory = toolDefinitions
      .filter(
        (t) => t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint === true,
      )
      .map((t) => t.name)
    expect(contradictory).toEqual([])
  })
})

/**
 * A tool implemented but never registered is invisible to every agent session:
 * the procedure that depends on it stops at that step, and the unit tests still
 * pass because they import the function directly. #1537 was exactly that.
 */
describe('every implemented step tool is reachable through the MCP surface', () => {
  const names = toolDefinitions.map((t) => t.name)

  it.each(['render_template', 'publish_render', 'record_artifact'])('registers %s', (name) => {
    expect(names).toContain(name)
  })

  it('render_template takes the run and the step it renders', () => {
    const tool = toolDefinitions.find((t) => t.name === 'render_template')
    const schema = tool?.inputSchema as {
      required?: string[]
      properties?: Record<string, unknown>
    }
    expect(schema.required).toEqual(['run', 'step'])
    expect(Object.keys(schema.properties ?? {})).toEqual(
      expect.arrayContaining(['run', 'step', 'domain']),
    )
  })

  it('publish_render takes the run and an optional version bump', () => {
    const tool = toolDefinitions.find((t) => t.name === 'publish_render')
    const schema = tool?.inputSchema as {
      required?: string[]
      properties?: Record<string, { enum?: string[] }>
    }
    expect(schema.required).toEqual(['run'])
    expect(schema.properties?.bump?.enum).toEqual(['patch', 'minor', 'major'])
  })

  it('all write the workspace, so none is advertised as read-only', () => {
    for (const name of ['render_template', 'publish_render', 'record_artifact']) {
      const tool = toolDefinitions.find((t) => t.name === name)
      expect(tool?.annotations?.readOnlyHint).not.toBe(true)
    }
  })
})
