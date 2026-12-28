/**
 * scripts/lib/skills-commands-lib-dir.js
 *
 * The directory the skills-commands modules resolve repo-relative paths from. It must stay at
 * this level: run from source it is scripts/lib, and inside the esbuild bundle it is the
 * bundle's own directory.
 */

module.exports = __dirname
