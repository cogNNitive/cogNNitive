#!/usr/bin/env node
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPrBoard, extractOwnerThread, formatPrBoard, summarizeChecks } from './pr-board.mjs'

test('extractOwnerThread reads owner-thread marker from PR body', () => {
  assert.equal(extractOwnerThread('Summary\n\nowner-thread: abc-123\n'), 'abc-123')
  assert.equal(extractOwnerThread('no owner line here'), null)
})

test('summarizeChecks distinguishes SUCCESS, FAILURE, PENDING and NO_CHECKS', () => {
  assert.equal(summarizeChecks([]), 'NO_CHECKS')
  assert.equal(
    summarizeChecks([
      { status: 'COMPLETED', conclusion: 'SUCCESS' },
      { status: 'COMPLETED', conclusion: 'SKIPPED' },
    ]),
    'SUCCESS',
  )
  assert.equal(
    summarizeChecks([
      { status: 'COMPLETED', conclusion: 'SUCCESS' },
      { status: 'IN_PROGRESS', conclusion: '' },
    ]),
    'PENDING',
  )
  assert.equal(
    summarizeChecks([
      { status: 'COMPLETED', conclusion: 'SUCCESS' },
      { status: 'COMPLETED', conclusion: 'FAILURE' },
    ]),
    'FAILURE',
  )
})

test('buildPrBoard separates hand-written blocking overlaps from mechanical generated overlaps', () => {
  const board = buildPrBoard(
    [
      {
        number: 101,
        title: 'PR A',
        headRefName: 't3/a',
        headRefOid: 'aaa',
        isDraft: false,
        mergeable: 'MERGEABLE',
        body: 'owner-thread: thread-a',
        files: [
          { path: 'scripts/foo.mjs' },
          { path: 'test/fixtures/testlab/domaiNN_console.html' },
        ],
        statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'SUCCESS' }],
      },
      {
        number: 102,
        title: 'PR B',
        headRefName: 'session/b',
        headRefOid: 'bbb',
        isDraft: true,
        mergeable: 'CONFLICTING',
        body: '',
        files: [
          { path: 'scripts/foo.mjs' },
          { path: 'test/fixtures/testlab/domaiNN_console.html' },
        ],
        statusCheckRollup: [],
      },
    ],
    { behindFn: (_base, sha) => (sha === 'aaa' ? 0 : 12) },
  )

  assert.equal(board.prs[0].ownerThread, 'thread-a')
  assert.equal(board.prs[0].behindBy, 0)
  assert.equal(board.prs[1].ownerThread, null)
  assert.equal(board.prs[1].behindBy, 12)
  assert.equal(board.prs[1].checks, 'NO_CHECKS')
  assert.deepEqual(board.blockingOverlaps, [{ file: 'scripts/foo.mjs', prs: [101, 102] }])
  assert.equal(board.mechanicalOverlaps.length, 1)

  const text = formatPrBoard(board)
  assert.match(text, /#101 \[READY\] SUCCESS/)
  assert.match(text, /#102 \[DRAFT\] NO_CHECKS.*behind:12.*owner:UNOWNED/)
  assert.match(text, /BLOCKING hand-written overlaps/)
})
