/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: iNNfo/packages/nn-core/src/workspace/integrity/provenanceLink.ts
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

// iNNfo/packages/nn-core/src/workspace/integrity/provenanceLink.ts
var provenanceLink_exports = {};
__export(provenanceLink_exports, {
  lockRecords: () => lockRecords,
  originOf: () => originOf,
  provenanceInput: () => provenanceInput,
  resolveProvenance: () => resolveProvenance
});
module.exports = __toCommonJS(provenanceLink_exports);
var RECORD_FIELDS = ["version", "distribution_url", "source", "commit", "tag"];
function originOf(value) {
  if (typeof value !== "string" || value.trim() === "") return null;
  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const segments = parsed.pathname.split("/").filter(Boolean);
  while (segments.length > 0) {
    const last = segments[segments.length - 1];
    if (/\.[a-z0-9]+$/i.test(last) || /^V_\d+-\d+-\d+$/i.test(last)) segments.pop();
    else break;
  }
  return segments.length > 0 ? `${parsed.origin}/${segments.join("/")}` : parsed.origin;
}
function lockRecords(document) {
  const empty = () => ({ ok: true, reason: null, byOrigin: /* @__PURE__ */ new Map() });
  if (document === null || document === void 0) return empty();
  let parsed = document;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return { ok: false, reason: "the lock is not JSON", byOrigin: /* @__PURE__ */ new Map() };
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "the lock is not a JSON object", byOrigin: /* @__PURE__ */ new Map() };
  }
  const blueprints = parsed.blueprints;
  if (blueprints === void 0) return empty();
  if (!blueprints || typeof blueprints !== "object" || Array.isArray(blueprints)) {
    return { ok: false, reason: '"blueprints" is not an object', byOrigin: /* @__PURE__ */ new Map() };
  }
  const byOrigin = /* @__PURE__ */ new Map();
  for (const [name, value] of Object.entries(blueprints)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const raw = value;
    const distributionUrl = typeof raw.distribution_url === "string" ? raw.distribution_url : null;
    const origin = originOf(distributionUrl);
    if (!origin || byOrigin.has(origin)) continue;
    const record = {
      name,
      installed: typeof raw.version === "string" ? raw.version : null,
      distribution_url: distributionUrl
    };
    for (const field of RECORD_FIELDS) {
      if (field === "version" || field === "distribution_url") continue;
      const entry = raw[field];
      if (typeof entry === "string" && entry !== "") {
        if (field === "source") record.source = entry;
        else if (field === "commit") record.commit = entry;
        else if (field === "tag") record.tag = entry;
      }
    }
    byOrigin.set(origin, record);
  }
  return { ok: true, reason: null, byOrigin };
}
function underChannel(origin, channel) {
  const root = originOf(channel.distribution_url);
  if (!root) return false;
  return origin === root || origin.startsWith(`${root}/`);
}
function resolveProvenance(input) {
  const unreadable = input.locks.filter((lock) => !lock.ok).map((lock) => lock.reason ?? "unreadable");
  const origin = originOf(input.parentUrl);
  if (!origin) return { record: null, channel: null, thirdParty: false, unreadable };
  let record = null;
  for (const lock of input.locks) {
    const hit = lock.byOrigin.get(origin);
    if (hit) {
      record = hit;
      break;
    }
  }
  const channel = input.channels.find((c) => underChannel(origin, c)) ?? null;
  const firstParty = input.channels.some((c) => c.third_party !== true && underChannel(origin, c));
  const offChannel = record?.source === "url" || record?.source === "file";
  const thirdParty = offChannel || (channel ? channel.third_party === true : !firstParty);
  return { record, channel: channel?.name ?? null, thirdParty, unreadable };
}
function provenanceInput(link, published) {
  if (!link.record) return null;
  return {
    channel: link.channel,
    thirdParty: link.thirdParty,
    installed: link.record.installed,
    published: published ?? null
  };
}
