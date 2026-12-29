/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: iNNfo/packages/nn-core/src/legacy
 * Regenerate: node scripts/build/build-preflight-primitives.mjs
 * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).
 */
// @ts-nocheck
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

// <stdin>
var stdin_exports = {};
__export(stdin_exports, {
  hasLegacyExecutionsDomain: () => hasLegacyExecutionsDomain,
  legacyExecutionsDetail: () => legacyExecutionsDetail,
  migrateDomainCommand: () => migrateDomainCommand
});
module.exports = __toCommonJS(stdin_exports);

// iNNfo/packages/nn-core/src/legacy/executions-layout.ts
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");

// iNNfo/packages/nn-core/src/legacy/migrate-command.ts
var MIGRATE_DOMAIN_COMMAND = "node ~/.agents/skills/nn-update/scripts/migrate-domain.js";
function migrateDomainCommand(mode) {
  return `${MIGRATE_DOMAIN_COMMAND} --domain-dir <dir> ${mode}`;
}
var IMPORT_AS_SOURCE_COMMAND = migrateDomainCommand(
  "--import-as-source --new-domain-dir <new-dir>"
);

// iNNfo/packages/nn-core/src/legacy/executions-layout.ts
var MIGRATION_DETAIL = `This domaiNN uses the retired executions/ layout (or Procedure Execution documents). Hard cutover replaced executions/ with runs/. Run \`${IMPORT_AS_SOURCE_COMMAND}\` to import sealed history into a fresh domaiNN.`;
var SPEC_FOLDER_DETAIL = "This domaiNN still carries the retired specs/bluepriNNts/executions/ folder; no run history is stored in it, so no migration is needed. Fix it in two steps: delete specs/bluepriNNts/executions/ (and executions/ if it exists and is empty), then run hydrate_blueprint blueprint_name=runs.";
function legacyExecutionsPaths(root) {
  return ["executions", "specs/bluepriNNts/executions"].filter(
    (path) => (0, import_node_fs.existsSync)((0, import_node_path.join)(root, path))
  );
}
function hasLegacyExecutionsDomain(root) {
  return legacyExecutionsPaths(root).length > 0;
}
function hasRecordedExecutions(root) {
  try {
    return (0, import_node_fs.readdirSync)((0, import_node_path.join)(root, "executions")).length > 0;
  } catch {
    return false;
  }
}
function legacyExecutionsDetail(root) {
  const specFolderOnly = (0, import_node_fs.existsSync)((0, import_node_path.join)(root, "specs", "bluepriNNts", "executions")) && !hasRecordedExecutions(root);
  return specFolderOnly ? SPEC_FOLDER_DETAIL : MIGRATION_DETAIL;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  hasLegacyExecutionsDomain,
  legacyExecutionsDetail,
  migrateDomainCommand
});
