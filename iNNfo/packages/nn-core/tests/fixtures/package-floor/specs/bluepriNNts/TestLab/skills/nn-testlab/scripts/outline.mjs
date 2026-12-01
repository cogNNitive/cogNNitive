#!/usr/bin/env node
// Fixture CLI of the embedded nn-testlab skill. Node builtins only, so a projected copy runs
// outside the monorepo; with no argument it prints its usage banner and exits non-zero.
const [book] = process.argv.slice(2)
if (!book) {
  console.error('usage: node outline.mjs <book-folder>')
  process.exit(2)
}
console.log(`outline ${book}`)
