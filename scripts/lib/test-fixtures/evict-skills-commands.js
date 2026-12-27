/**
 * scripts/lib/test-fixtures/evict-skills-commands.js
 *
 * Test-only: drops skills-commands and its per-command modules from the require cache, so the
 * next require destructures the (possibly patched) edge modules again.
 */

const path = require('path')

const INDEX = path.join(__dirname, '..', 'skills-commands.js')
const MODULES_DIR = path.join(__dirname, '..', 'skills-commands') + path.sep

module.exports = function evictSkillsCommands() {
  for (const key of Object.keys(require.cache)) {
    if (key === INDEX || key.startsWith(MODULES_DIR)) delete require.cache[key]
  }
}
