/**
 * UP-10 (post-mortem 2026-12-02): an engine step's command is run through a shell, and
 * on Windows `~` is not expanded and a bare `.mjs` path is not executable. The command
 * line the runner spawns expands a leading `~` to the home directory and runs a script
 * path with the Node binary that runs the server.
 */
import { describe, it, expect } from 'vitest'
import { engineCommandLine } from './procedure-record'

const env = { home: 'C:\Users\ana', node: 'C:\Program Files\nodejs\node.exe' }

describe('engineCommandLine', () => {
  it('expands a leading ~ and runs a .mjs script with the server Node binary', () => {
    expect(engineCommandLine('~/.agents/skills/x/scripts/run.mjs --in a.md', env)).toBe(
      '"C:\Program Files\nodejs\node.exe" C:\Users\ana/.agents/skills/x/scripts/run.mjs --in a.md',
    )
  })

  it('expands ~ in an argument of node, and swaps node for the server binary', () => {
    expect(engineCommandLine('node ~/tools/build.js', env)).toBe(
      '"C:\Program Files\nodejs\node.exe" C:\Users\ana/tools/build.js',
    )
  })

  it('quotes an expanded path when the home directory holds a space', () => {
    expect(
      engineCommandLine('~/s/run.js', { home: 'C:\Users\Ana Ruiz', node: '/usr/bin/node' }),
    ).toBe('"/usr/bin/node" "C:\Users\Ana Ruiz/s/run.js"')
  })

  it('leaves any other command, and a ~ inside a word, untouched', () => {
    expect(engineCommandLine('python build.py --tag a~b', env)).toBe('python build.py --tag a~b')
    expect(engineCommandLine('echo done', env)).toBe('echo done')
  })
})
