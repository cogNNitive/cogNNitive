/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: iNNfo/packages/nn-core/src/fs-noise.ts
 * Regenerate: node scripts/build/build-preflight-primitives.mjs
 * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).
 */
// @ts-nocheck
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// iNNfo/packages/nn-core/src/fs-noise.ts
var fs_noise_exports = {};
__export(fs_noise_exports, {
  isBackupDir: () => isBackupDir,
  isOsShellFile: () => isOsShellFile,
  isWorkspaceNoise: () => isWorkspaceNoise,
  osShellFileNames: () => osShellFileNames
});
module.exports = __toCommonJS(fs_noise_exports);
var OS_SHELL_FILES = /* @__PURE__ */ new Set(["desktop.ini", "thumbs.db", ".ds_store"]);
function isOsShellFile(name) {
  return OS_SHELL_FILES.has(name.toLowerCase());
}
function isBackupDir(name) {
  const lower = name.toLowerCase();
  return lower.startsWith("_sync-backup-") || lower.startsWith("_quarantine-");
}
function isWorkspaceNoise(name) {
  return isOsShellFile(name) || isBackupDir(name);
}
function osShellFileNames() {
  return [...OS_SHELL_FILES];
}
