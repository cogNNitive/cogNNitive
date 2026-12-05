/**
 * test/console-fsa-write-failures.test.mjs
 *
 * writeChangeset documents `write-failed` as the reason for any failure: a quota or
 * permission error from getDirectoryHandle / createWritable / write / close must come back
 * as a reason, never as a rejection.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { consoleDir } from './helpers/console-boot.mjs'

const nnFsa = createRequire(import.meta.url)(join(consoleDir, 'nn-fsa.js'))

const quota = () => Object.assign(new Error('quota exceeded'), { name: 'QuotaExceededError' })

function handleWith({ dirFails = false, writableFails = false, writeFails = false }) {
  const changesDir = {
    async getFileHandle(_name, options = {}) {
      if (!options.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError', code: 8 })
      return {
        async createWritable() {
          if (writableFails) throw quota()
          return {
            write: async () => {
              if (writeFails) throw quota()
            },
            close: async () => {},
          }
        },
      }
    },
  }
  return {
    async getDirectoryHandle() {
      if (dirFails) throw quota()
      return changesDir
    },
    queryPermission: async () => 'granted',
  }
}

async function run(flags) {
  const store = { get: async () => handleWith(flags), set: async () => {} }
  const writer = nnFsa.createWriter({ win: { showDirectoryPicker() {} }, store })
  return writer.writeChangeset({ workspaceId: 'ws-1', reviewer: 'Ana', text: 'x', stamp: 'S1' })
}

for (const flag of ['dirFails', 'writableFails', 'writeFails']) {
  test(`writeChangeset returns write-failed when ${flag}`, async () => {
    const res = await run({ [flag]: true })
    assert.equal(res.ok, false)
    assert.equal(res.reason, 'write-failed')
    assert.equal(res.error.name, 'QuotaExceededError')
  })
}
