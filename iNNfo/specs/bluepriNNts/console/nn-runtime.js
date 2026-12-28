/* global module: writable */
// Node entry of the console runtime (window.nnConsole). The source lives in runtime/*.js,
// one file per area; this compiles their concatenation as this module, so relative
// requires and line numbers match the composed runtime. The browser gets the same text from
// nn-console.bundle.js and never loads this file.
module._compile(require('./runtime/compose.js').composeRuntimeSource(), __filename)
