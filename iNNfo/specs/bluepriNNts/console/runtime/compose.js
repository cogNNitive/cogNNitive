/**
 * The console runtime is one closure, kept as ordered fragments so each area has its own
 * file. Concatenating FRAGMENTS in this order yields the runtime source: the bundler
 * composes it into the bundle and `../nn-runtime.js` compiles it under Node. A fragment is a
 * slice of that closure, not a module: it shares every name with the others.
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const FRAGMENTS = [
  '00-core.js',
  '01-identity.js',
  '02-payload.js',
  '03-query.js',
  '04-tree.js',
  '05-chrome.js',
  '06-filter-bar.js',
  '07-concept-guide.js',
  '08-element-cards.js',
  '09-element-table.js',
  '10-matrices-registries.js',
  '11-tab-shell.js',
  '12-navigator.js',
  '13-alerts.js',
  '14-tabs-router.js',
  '15-sources-files.js',
  '16-review.js',
  '17-dialogs.js',
  '18-summary.js',
  '19-about.js',
  '20-neighbourhood.js',
  '21-schema.js',
  '22-documents.js',
  '23-pending-changes.js',
  '24-export.js',
  '25-save-snapshot.js',
  '26-domain-folder.js',
  '27-export-modal.js',
  '28-boot.js',
]

/** Composes the runtime source from the fragments under `consoleDir`. */
function composeRuntimeSource(consoleDir = path.join(__dirname, '..')) {
  return FRAGMENTS.map((file) => fs.readFileSync(path.join(consoleDir, 'runtime', file), 'utf8')).join('')
}

module.exports = { FRAGMENTS, composeRuntimeSource }
