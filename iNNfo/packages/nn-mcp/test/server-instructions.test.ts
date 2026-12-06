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
