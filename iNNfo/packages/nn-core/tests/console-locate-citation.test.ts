import { describe, it, expect } from 'vitest'
import * as citations from '../src/console/citations.js'
import * as fsLocator from '../src/console/fs-source-resolver.js'

type Located = Record<string, unknown>
type Locate = (
  raw: string,
  field: string,
  locator: (path: string, referring?: string) => { exists: boolean; movedTo?: string },
  basePath?: string,
) => Located

const locate = (): Locate => {
  const fn = (citations as unknown as { locateCitation?: Locate }).locateCitation
  expect(typeof fn, 'locateCitation is exported').toBe('function')
  return fn as Locate
}

describe('locateCitation', () => {
  it('never reads the file: a row citation into an existing CSV is path, anchor, exists', () => {
    const seen: string[] = []
    const locator = (path: string) => {
      seen.push(path)
      return { exists: true }
    }
    const got = locate()('sources/data.csv@row-7', 'evidence', locator, 'changes/b.md')
    expect(got).toEqual({
      path: 'sources/data.csv',
      href: 'sources/data.csv',
      anchor: 'row-7',
      exists: true,
      field: 'evidence',
      origin: 'document',
    })
    expect(seen).toEqual(['sources/data.csv'])
    for (const key of ['excerpt', 'sha256', 'version']) expect(got).not.toHaveProperty(key)
  })

  it('a missing file is DANGLING_FILE with the anchor kept', () => {
    const got = locate()('sources/gone.csv@row-1', 'sources', () => ({ exists: false }))
    expect(got).toMatchObject({
      path: 'sources/gone.csv',
      anchor: 'row-1',
      exists: false,
      error: 'DANGLING_FILE',
    })
  })

  it('a moved path reports movedFrom and the new path', () => {
    const got = locate()('sources/old.csv@row-1', 'sources', () => ({
      exists: true,
      movedTo: 'sources/new.csv',
    }))
    expect(got).toMatchObject({
      path: 'sources/new.csv',
      href: 'sources/new.csv',
      movedFrom: 'sources/old.csv',
      exists: true,
    })
  })

  it('an unparseable citation is MALFORMED', () => {
    const got = locate()('', 'sources', () => ({ exists: true }))
    expect(got).toMatchObject({ exists: false, error: 'MALFORMED' })
  })

  it('the evidence tokens decision and unknown are not files', () => {
    const fn = (
      citations as unknown as {
        locateEvidenceCitation?: (
          cell: string,
          exists: (path: string) => { exists: boolean },
        ) => unknown
      }
    ).locateEvidenceCitation
    expect(typeof fn, 'locateEvidenceCitation is exported').toBe('function')
    expect(fn!('decision', () => ({ exists: false }))).toMatchObject({
      path: 'decision',
      exists: true,
      origin: 'human',
    })
  })

  it('createFsSourceLocator exists and is a factory', () => {
    expect(typeof (fsLocator as Record<string, unknown>).createFsSourceLocator).toBe('function')
  })
})
