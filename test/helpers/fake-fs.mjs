/**
 * An in-memory File System Access directory handle, just faithful enough for the console
 * app tests: nested directories, files with text, `create` flags, FSA-style name
 * checking (a name is one segment: no separator, never `..`) and permission state.
 */

function notFound(name) {
  const err = new Error(`"${name}" was not found`)
  err.name = 'NotFoundError'
  return err
}

function checkName(name) {
  if (!name || name === '..' || name === '.' || /[\/]/.test(name)) {
    throw new TypeError(`Name "${name}" is not allowed`)
  }
}

/**
 * @param {Record<string, any>} tree  name -> string (file) | object (directory)
 * @param {{ permission?: 'granted' | 'prompt' | 'denied', requestResult?: string, name?: string }} [opts]
 */
export function fakeDir(tree = {}, opts = {}) {
  const state = { permission: opts.permission ?? 'granted' }
  const make = (name, entries) => {
    const dir = {
      kind: 'directory',
      name,
      async getDirectoryHandle(child, options = {}) {
        checkName(child)
        const found = entries[child]
        if (found === undefined) {
          if (!options.create) throw notFound(child)
          entries[child] = {}
        } else if (typeof found === 'string') {
          const err = new Error(`"${child}" is a file`)
          err.name = 'TypeMismatchError'
          throw err
        }
        return make(child, entries[child])
      },
      async getFileHandle(child, options = {}) {
        checkName(child)
        if (entries[child] === undefined) {
          if (!options.create) throw notFound(child)
          entries[child] = ''
        }
        if (typeof entries[child] !== 'string') {
          const err = new Error(`"${child}" is a directory`)
          err.name = 'TypeMismatchError'
          throw err
        }
        return {
          kind: 'file',
          name: child,
          async getFile() {
            const text = entries[child]
            return {
              name: child,
              size: text.length,
              lastModified: 1_700_000_000_000,
              text: async () => text,
            }
          },
          async createWritable() {
            let buffer = ''
            return {
              async write(chunk) {
                buffer += chunk
              },
              async close() {
                entries[child] = buffer
              },
            }
          },
        }
      },
      async removeEntry(child) {
        checkName(child)
        if (entries[child] === undefined) throw notFound(child)
        delete entries[child]
      },
      async *values() {
        for (const [childName, value] of Object.entries(entries)) {
          yield typeof value === 'string'
            ? await dir.getFileHandle(childName)
            : await dir.getDirectoryHandle(childName)
        }
      },
      async *entries() {
        for await (const handle of dir.values()) yield [handle.name, handle]
      },
      async *keys() {
        yield* Object.keys(entries)
      },
      async isSameEntry(other) {
        return other === dir
      },
      async queryPermission() {
        return state.permission
      },
      async requestPermission() {
        if (state.permission === 'prompt') state.permission = opts.requestResult ?? 'granted'
        return state.permission
      },
    }
    // The raw tree stays reachable for assertions.
    dir._entries = entries
    return dir
  }
  const root = make(opts.name ?? 'domain', tree)
  root._state = state
  return root
}
