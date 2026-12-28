/**
 * scripts/console-export-output.mjs, part of `export-console.mjs`.
 *
 * The one output writer and warning channel of the export.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

/* ── Output ────────────────────────────────────────────────────── */

/**
 * The export prints through ONE writer, `{ out(line), err(line), warn(message) }`, so
 * each caller decides where its lines land: `createProcessWriter()` writes exactly what
 * `console.log` / `console.error` / `process.stderr.write` write today (the CLI), and
 * `createBufferedWriter()` collects them (the programmatic entry point). One line per
 * call, no formatting: `out`/`err` write `line` plus a newline, which is what
 * `console.log(line)` writes, and `warn` owns the one warning prefix.
 *
 * This file must stay self-contained: the installer distributes it flat next to
 * `console-views.mjs` and the console assets, with no `scripts/lib` around it.
 */

const WARNING_PREFIX = 'WARNING: [export-console] '

/**
 * The export's one warning channel (`process.stderr.write`). Every scan diagnostic and
 * every `writeConsole` warning goes through an `onWarning`/`warn` sink that defaults to
 * this one, so the MCP, which passes neither, keeps printing where it always did.
 */
export function writeExportWarning(message) {
  process.stderr.write(`${WARNING_PREFIX}${message}\n`)
}

/** The CLI's writer: the export prints exactly as it would through the globals. */
export function createProcessWriter() {
  return {
    out: (line) => console.log(line),
    err: (line) => console.error(line),
    warn: writeExportWarning,
  }
}

/**
 * A writer that collects the export's lines in memory. `writeStderr` appends text that
 * already carries its own line breaks: an error message or a stack trace.
 */
export function createBufferedWriter() {
  let stdout = ''
  let stderr = ''
  return {
    out: (line) => {
      stdout += `${line}\n`
    },
    err: (line) => {
      stderr += `${line}\n`
    },
    warn: (message) => {
      stderr += `${WARNING_PREFIX}${message}\n`
    },
    writeStderr: (text) => {
      stderr += text
    },
    read: () => ({ stdout, stderr }),
  }
}
