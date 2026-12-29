/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: scripts/lib/provenance-link.js (which uses the bundled provenanceLink.ts rule)
 * Regenerate: node scripts/build/build-preflight-primitives.mjs
 * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).
 */
// @ts-nocheck
"use strict";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// scripts/lib/github-client.js
var require_github_client = __commonJS({
  "scripts/lib/github-client.js"(exports2, module2) {
    var fs2 = require("fs");
    var path2 = require("path");
    var USER_AGENT = "actioNN-Skills-Updater";
    var RATE_LIMIT_HINT = "set GITHUB_TOKEN to raise the rate limit";
    var TOKEN_HOSTS = /* @__PURE__ */ new Set(["api.github.com", "raw.githubusercontent.com", "codeload.github.com"]);
    function authHeaders(url) {
      const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || process.env.WEB_RELEASE_TOKEN;
      if (!token || typeof url !== "string") return {};
      let parsed;
      try {
        parsed = new URL(url);
      } catch (_) {
        return {};
      }
      if (parsed.protocol !== "https:" || !TOKEN_HOSTS.has(parsed.hostname)) return {};
      return { Authorization: `Bearer ${token}` };
    }
    function headersFor(url) {
      return { "User-Agent": USER_AGENT, ...authHeaders(url) };
    }
    function rateLimited(status) {
      return status === 403 || status === 429;
    }
    async function apiRequest(url) {
      try {
        const res = await fetch(url, { headers: headersFor(url) });
        const body = await res.text();
        let data = null;
        try {
          data = JSON.parse(body);
        } catch (err) {
        }
        return { status: res.status, data };
      } catch (err) {
        return { status: 0, data: null, error: err.message };
      }
    }
    async function fetchString(url, redirectsLeft = 5) {
      let currentUrl = url;
      let left = redirectsLeft;
      for (; ; ) {
        const res = await fetch(currentUrl, { redirect: "manual", headers: headersFor(currentUrl) });
        if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
          if (left <= 0) throw new Error(`Too many redirects fetching ${currentUrl}`);
          currentUrl = new URL(res.headers.get("location"), currentUrl).toString();
          left -= 1;
          continue;
        }
        if (res.status !== 200) {
          throw new Error(`Failed to fetch ${currentUrl}, status: ${res.status}`);
        }
        return res.text();
      }
    }
    function fetchJson(url) {
      return fetchString(url).then((text) => JSON.parse(text));
    }
    async function downloadFile(url, destPath, options = {}) {
      const opts = typeof options === "number" ? { redirects: options } : options || {};
      const maxBytes = typeof opts.maxBytes === "number" ? opts.maxBytes : null;
      const dir = path2.dirname(destPath);
      if (!fs2.existsSync(dir)) {
        fs2.mkdirSync(dir, { recursive: true });
      }
      let currentUrl = url;
      let left = typeof opts.redirects === "number" ? opts.redirects : 5;
      for (; ; ) {
        const res = await fetch(currentUrl, { redirect: "manual", headers: headersFor(currentUrl) });
        if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
          if (left <= 0) throw new Error(`Too many redirects downloading ${currentUrl}`);
          currentUrl = new URL(res.headers.get("location"), currentUrl).toString();
          left -= 1;
          continue;
        }
        if (res.status !== 200) {
          throw new Error(`Failed to download ${currentUrl}, status: ${res.status}`);
        }
        const tooLarge = () => new Error(`${currentUrl} exceeds the ${maxBytes}-byte limit for this download`);
        try {
          const declared = Number(res.headers.get("content-length"));
          if (maxBytes !== null && Number.isFinite(declared) && declared > maxBytes) {
            if (res.body) await res.body.cancel().catch(() => {
            });
            throw tooLarge();
          }
          const out = fs2.openSync(destPath, "w");
          try {
            let total = 0;
            if (res.body) {
              for await (const chunk of res.body) {
                total += chunk.length;
                if (maxBytes !== null && total > maxBytes) throw tooLarge();
                fs2.writeSync(out, chunk);
              }
            }
          } finally {
            fs2.closeSync(out);
          }
        } catch (err) {
          if (fs2.existsSync(destPath)) {
            try {
              fs2.unlinkSync(destPath);
            } catch (_) {
            }
          }
          throw err;
        }
        return;
      }
    }
    async function resolveRef(repo, ref) {
      const tagRes = await apiRequest(`https://api.github.com/repos/${repo}/git/ref/tags/${ref}`);
      if (tagRes.status === 200 && tagRes.data && tagRes.data.object) {
        let sha = tagRes.data.object.sha;
        if (tagRes.data.object.type === "tag") {
          const peelRes = await apiRequest(`https://api.github.com/repos/${repo}/git/tags/${sha}`);
          if (rateLimited(peelRes.status)) {
            return {
              error: `rate limit hit peeling annotated tag '${ref}' in ${repo} (HTTP ${peelRes.status}); ${RATE_LIMIT_HINT}`
            };
          }
          if (peelRes.status !== 200 || !peelRes.data || !peelRes.data.object || !peelRes.data.object.sha) {
            return {
              error: `could not peel annotated tag '${ref}' in ${repo} (HTTP ${peelRes.status || peelRes.error || "network error"})`
            };
          }
          sha = peelRes.data.object.sha;
        }
        return { sha, kind: "tag" };
      }
      if (rateLimited(tagRes.status)) {
        return {
          error: `rate limit hit resolving ref '${ref}' in ${repo} (HTTP ${tagRes.status}); ${RATE_LIMIT_HINT}`
        };
      }
      const branchRes = await apiRequest(`https://api.github.com/repos/${repo}/git/ref/heads/${ref}`);
      if (branchRes.status === 200 && branchRes.data && branchRes.data.object) {
        return { sha: branchRes.data.object.sha, kind: "branch" };
      }
      if (rateLimited(branchRes.status)) {
        return {
          error: `rate limit hit resolving ref '${ref}' in ${repo} (HTTP ${branchRes.status}); ${RATE_LIMIT_HINT}`
        };
      }
      return { error: `ref '${ref}' not found as a tag or branch in ${repo}` };
    }
    module2.exports = {
      USER_AGENT,
      RATE_LIMIT_HINT,
      authHeaders,
      rateLimited,
      apiRequest,
      fetchString,
      fetchJson,
      downloadFile,
      resolveRef
    };
  }
});

// scripts/lib/atomic-fs.js
var require_atomic_fs = __commonJS({
  "scripts/lib/atomic-fs.js"(exports2, module2) {
    var fs2 = require("fs");
    var path2 = require("path");
    var { spawnSync } = require("child_process");
    function saveJsonAtomic(filePath, data, indent = 2) {
      const dir = path2.dirname(filePath);
      fs2.mkdirSync(dir, { recursive: true });
      const tmp = path2.join(
        dir,
        `.${path2.basename(filePath)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
      );
      try {
        fs2.writeFileSync(tmp, JSON.stringify(data, null, indent), "utf-8");
        fs2.renameSync(tmp, filePath);
      } catch (err) {
        try {
          if (fs2.existsSync(tmp)) fs2.unlinkSync(tmp);
        } catch (_) {
        }
        throw err;
      }
    }
    function copyDirAtomic(src, dest) {
      const parent = path2.dirname(dest);
      fs2.mkdirSync(parent, { recursive: true });
      const staged = path2.join(
        parent,
        `.${path2.basename(dest)}.new-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
      );
      fs2.rmSync(staged, { recursive: true, force: true });
      try {
        fs2.cpSync(src, staged, { recursive: true });
        fs2.renameSync(staged, dest);
      } catch (err) {
        fs2.rmSync(staged, { recursive: true, force: true });
        throw err;
      }
    }
    function replaceDirAtomic(src, dest) {
      const parent = path2.dirname(dest);
      fs2.mkdirSync(parent, { recursive: true });
      const name = path2.basename(dest);
      const id = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const staged = path2.join(parent, `.${name}.new-${id}`);
      const backup = path2.join(parent, `.${name}.bak-${id}`);
      fs2.rmSync(staged, { recursive: true, force: true });
      fs2.rmSync(backup, { recursive: true, force: true });
      const safeRename = (from, to) => {
        try {
          fs2.renameSync(from, to);
        } catch (err) {
          if (err.code === "EBUSY" || err.code === "EPERM") {
            throw new Error(
              `Directory "${to}" is currently locked by another process (VS Code, terminal, or antivirus).
Please close any open files or editors accessing that folder and retry.`
            );
          }
          throw err;
        }
      };
      try {
        fs2.cpSync(src, staged, { recursive: true });
        if (fs2.existsSync(dest)) {
          safeRename(dest, backup);
        }
        try {
          safeRename(staged, dest);
          const backupNodeModules = path2.join(backup, "node_modules");
          const destNodeModules = path2.join(dest, "node_modules");
          if (fs2.existsSync(backupNodeModules) && !fs2.existsSync(destNodeModules)) {
            try {
              safeRename(backupNodeModules, destNodeModules);
            } catch (_) {
              try {
                fs2.cpSync(backupNodeModules, destNodeModules, { recursive: true });
              } catch (_2) {
              }
            }
          }
          fs2.rmSync(backup, { recursive: true, force: true });
        } catch (err) {
          if (fs2.existsSync(backup) && !fs2.existsSync(dest)) {
            try {
              safeRename(backup, dest);
            } catch (_) {
            }
          }
          throw err;
        }
      } finally {
        fs2.rmSync(staged, { recursive: true, force: true });
      }
    }
    function extractTarball(tarFile, destDir) {
      fs2.mkdirSync(destDir, { recursive: true });
      const res = spawnSync("tar", ["-xzf", "-"], {
        cwd: destDir,
        input: fs2.readFileSync(tarFile),
        encoding: "utf-8"
      });
      if (res.status !== 0) {
        throw new Error(`tar extraction failed: ${(res.stderr || res.stdout || "").trim()}`);
      }
    }
    function copyDirRecursive(src, dest) {
      if (!fs2.existsSync(src)) return;
      const base = path2.basename(src);
      if (base === "node_modules" || base.startsWith(".")) return;
      if (fs2.statSync(src).isDirectory()) {
        fs2.mkdirSync(dest, { recursive: true });
        const entries = fs2.readdirSync(src);
        for (const entry of entries) {
          copyDirRecursive(path2.join(src, entry), path2.join(dest, entry));
        }
      } else {
        fs2.copyFileSync(src, dest);
      }
    }
    function mirrorDir(src, dest, isIncluded = () => true) {
      if (!fs2.existsSync(src)) return;
      fs2.mkdirSync(dest, { recursive: true });
      const destEntries = fs2.readdirSync(dest, { withFileTypes: true });
      for (const entry of destEntries) {
        if (!isIncluded(entry.name)) continue;
        const destPath = path2.join(dest, entry.name);
        const srcPath = path2.join(src, entry.name);
        if (!fs2.existsSync(srcPath)) {
          fs2.rmSync(destPath, { recursive: true, force: true });
        } else {
          const srcStat = fs2.statSync(srcPath);
          const isSrcDir = srcStat.isDirectory();
          const isDestDir = entry.isDirectory();
          if (isSrcDir !== isDestDir) {
            fs2.rmSync(destPath, { recursive: true, force: true });
          }
        }
      }
      const srcEntries = fs2.readdirSync(src, { withFileTypes: true });
      for (const entry of srcEntries) {
        if (!isIncluded(entry.name)) continue;
        const srcPath = path2.join(src, entry.name);
        const destPath = path2.join(dest, entry.name);
        if (entry.isDirectory()) {
          mirrorDir(srcPath, destPath, isIncluded);
        } else {
          fs2.copyFileSync(srcPath, destPath);
        }
      }
    }
    module2.exports = {
      saveJsonAtomic,
      copyDirAtomic,
      replaceDirAtomic,
      extractTarball,
      copyDirRecursive,
      mirrorDir
    };
  }
});

// scripts/lib/zip-read.js
var require_zip_read = __commonJS({
  "scripts/lib/zip-read.js"(exports2, module2) {
    "use strict";
    var { inflateRawSync } = require("node:zlib");
    var EOCD_SIGNATURE = 101010256;
    var CENTRAL_SIGNATURE = 33639248;
    var LOCAL_SIGNATURE = 67324752;
    var MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
    var MAX_UNPACKED_BYTES = 256 * 1024 * 1024;
    function isSafePackagePath(p) {
      if (typeof p !== "string" || p === "") return false;
      if (p.includes("\\") || p.startsWith("/") || /^[a-zA-Z]:/.test(p)) return false;
      return !p.split("/").some((seg) => seg === "" || seg === "." || seg === "..");
    }
    function findEndOfCentralDirectory(buf) {
      const min = Math.max(0, buf.length - 22 - 65535);
      for (let i = buf.length - 22; i >= min; i -= 1) {
        if (buf.readUInt32LE(i) === EOCD_SIGNATURE) return i;
      }
      return -1;
    }
    function readZip(buf, limits = {}) {
      const maxArchive = limits.maxArchiveBytes ?? MAX_ARCHIVE_BYTES;
      const maxUnpacked = limits.maxUnpackedBytes ?? MAX_UNPACKED_BYTES;
      if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error("not a zip archive");
      if (buf.length > maxArchive) {
        throw new Error(`archive is ${buf.length} bytes, over the ${maxArchive}-byte limit`);
      }
      const eocd = findEndOfCentralDirectory(buf);
      if (eocd < 0) throw new Error("not a zip archive (no end of central directory)");
      const count = buf.readUInt16LE(eocd + 10);
      let offset = buf.readUInt32LE(eocd + 16);
      const entries = [];
      let unpacked = 0;
      const tooBig = () => new Error(`archive unpacks to more than ${maxUnpacked} bytes`);
      for (let i = 0; i < count; i += 1) {
        if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
          throw new Error("corrupt central directory");
        }
        const method = buf.readUInt16LE(offset + 10);
        const compressedSize = buf.readUInt32LE(offset + 20);
        const nameLength = buf.readUInt16LE(offset + 28);
        const extraLength = buf.readUInt16LE(offset + 30);
        const commentLength = buf.readUInt16LE(offset + 32);
        const localOffset = buf.readUInt32LE(offset + 42);
        const name = buf.toString("utf8", offset + 46, offset + 46 + nameLength);
        offset += 46 + nameLength + extraLength + commentLength;
        const isDirectory = name.endsWith("/");
        if (!isSafePackagePath(isDirectory ? name.slice(0, -1) : name)) {
          throw new Error(`unsafe path in archive: ${name}`);
        }
        if (isDirectory) continue;
        if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) {
          throw new Error(`corrupt entry: ${name}`);
        }
        const localNameLength = buf.readUInt16LE(localOffset + 26);
        const localExtraLength = buf.readUInt16LE(localOffset + 28);
        const dataStart = localOffset + 30 + localNameLength + localExtraLength;
        const raw = buf.subarray(dataStart, dataStart + compressedSize);
        let data;
        if (method === 0) {
          data = Buffer.from(raw);
        } else if (method === 8) {
          const budget = maxUnpacked - unpacked;
          try {
            data = inflateRawSync(raw, { maxOutputLength: Math.max(1, budget) });
          } catch (err) {
            if (err && (err.code === "ERR_BUFFER_TOO_LARGE" || err instanceof RangeError))
              throw tooBig();
            throw err;
          }
        } else {
          throw new Error(`unsupported compression method ${method} for ${name}`);
        }
        unpacked += data.length;
        if (unpacked > maxUnpacked) throw tooBig();
        entries.push({ path: name, data });
      }
      return entries;
    }
    module2.exports = { readZip, isSafePackagePath, MAX_ARCHIVE_BYTES, MAX_UNPACKED_BYTES };
  }
});

// scripts/lib/blueprint-provenance.js
var require_blueprint_provenance = __commonJS({
  "scripts/lib/blueprint-provenance.js"(exports2, module2) {
    "use strict";
    var fs2 = require("fs");
    var os2 = require("os");
    var path2 = require("path");
    var crypto = require("crypto");
    var { fetchString, downloadFile } = require_github_client();
    var { saveJsonAtomic } = require_atomic_fs();
    var { MAX_ARCHIVE_BYTES } = require_zip_read();
    var LOCK_FILE2 = ".blueprint-lock.json";
    var LOCK_FORMAT_VERSION = 1;
    var MANIFEST_FILE = "blueprint.json";
    var MANIFEST_FIELDS = ["name", "version", "format_version", "distribution_url"];
    function isExcludedPackageMember(relPath) {
      return relPath.split(/[\\/]/).filter((s) => s !== "").some((s) => s.toLowerCase() === "samples");
    }
    function lockFilePath(blueprintsDir) {
      return path2.join(blueprintsDir, LOCK_FILE2);
    }
    function readLock2(blueprintsDir) {
      const file = lockFilePath(blueprintsDir);
      if (!fs2.existsSync(file)) return { ok: true, reason: null, blueprints: {} };
      let parsed;
      try {
        parsed = JSON.parse(fs2.readFileSync(file, "utf-8"));
      } catch (err) {
        return { ok: false, reason: `${file}: ${err.message}`, blueprints: {} };
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, reason: `${file}: not a JSON object`, blueprints: {} };
      }
      if (parsed.blueprints !== void 0 && (typeof parsed.blueprints !== "object" || Array.isArray(parsed.blueprints))) {
        return { ok: false, reason: `${file}: "blueprints" is not an object`, blueprints: {} };
      }
      return { ok: true, reason: null, blueprints: parsed.blueprints || {} };
    }
    function writeLock(blueprintsDir, lock) {
      saveJsonAtomic(lockFilePath(blueprintsDir), {
        format_version: LOCK_FORMAT_VERSION,
        blueprints: lock.blueprints || {}
      });
    }
    function recordProvenance(blueprintsDir, name, entry) {
      const lock = readLock2(blueprintsDir);
      const commit = typeof entry.commit === "string" && /^[0-9a-f]{40}$/i.test(entry.commit) ? entry.commit.toLowerCase() : null;
      const record = {
        version: entry.version || null,
        tag: entry.tag || null,
        commit,
        distribution_url: entry.distribution_url || null,
        digests: entry.digests || {}
      };
      if (entry.source) record.source = entry.source;
      if (entry.archive_digest) record.archive_digest = String(entry.archive_digest).toLowerCase();
      lock.blueprints[name] = record;
      writeLock(blueprintsDir, lock);
      return record;
    }
    function readProvenance(blueprintsDir, name) {
      const lock = readLock2(blueprintsDir);
      if (!lock.ok) return { ok: false, reason: lock.reason, entry: null };
      const entry = lock.blueprints[name];
      if (!entry || typeof entry !== "object") {
        return { ok: true, reason: null, entry: null };
      }
      return { ok: true, reason: null, entry };
    }
    function readBlueprintManifest(installedDir) {
      const file = path2.join(installedDir, MANIFEST_FILE);
      if (!fs2.existsSync(file)) {
        return { ok: false, reason: `${file}: missing`, value: null };
      }
      let parsed;
      try {
        parsed = JSON.parse(fs2.readFileSync(file, "utf-8"));
      } catch (err) {
        return { ok: false, reason: `${file}: ${err.message}`, value: null };
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, reason: `${file}: not a JSON object`, value: null };
      }
      const missing = MANIFEST_FIELDS.filter(
        (field) => typeof parsed[field] !== "string" || parsed[field].trim() === ""
      );
      if (missing.length > 0) {
        return { ok: false, reason: `${file}: missing ${missing.join(", ")}`, value: null };
      }
      return { ok: true, reason: null, value: parsed };
    }
    function digestTree(dir) {
      const out = {};
      const root = path2.resolve(dir);
      if (!fs2.existsSync(root)) return out;
      const walk = (current) => {
        for (const entry of fs2.readdirSync(current, { withFileTypes: true })) {
          const abs = path2.join(current, entry.name);
          const rel = path2.relative(root, abs).split(path2.sep).join("/");
          if (rel === LOCK_FILE2) continue;
          if (entry.name.includes(".tmp-") || entry.name.includes(".staging-")) continue;
          if (isExcludedPackageMember(rel)) continue;
          if (entry.isDirectory()) {
            walk(abs);
          } else if (entry.isSymbolicLink()) {
            const target = fs2.readlinkSync(abs);
            out[rel] = crypto.createHash("sha256").update(`symlink:${target}`).digest("hex");
          } else if (entry.isFile()) {
            out[rel] = crypto.createHash("sha256").update(fs2.readFileSync(abs)).digest("hex");
          }
        }
      };
      walk(root);
      return out;
    }
    function diffBlueprintTree(installedDir, recordedDigests) {
      if (!installedDir || !fs2.existsSync(installedDir) || !recordedDigests || typeof recordedDigests !== "object") {
        return { modified: false, differing: [] };
      }
      const recordedKeys = Object.keys(recordedDigests);
      if (recordedKeys.length === 0) return { modified: false, differing: [] };
      const current = digestTree(installedDir);
      const differing = [];
      for (const rel of recordedKeys) {
        if (isExcludedPackageMember(rel)) continue;
        if (!(rel in current)) {
          differing.push(`${rel} (missing)`);
        } else if (current[rel] !== recordedDigests[rel]) {
          differing.push(`${rel} (modified)`);
        }
      }
      for (const rel of Object.keys(current)) {
        if (!(rel in recordedDigests)) {
          differing.push(`${rel} (added)`);
        }
      }
      differing.sort();
      return {
        modified: differing.length > 0,
        differing
      };
    }
    function localDrift(installedDir, recordedDigests, recordedVersion) {
      const diff = diffBlueprintTree(installedDir, recordedDigests);
      if (!diff.modified) return null;
      const shipped = readBlueprintManifest(installedDir);
      const declared = shipped.ok && typeof shipped.value.version === "string" ? shipped.value.version : null;
      const recorded = typeof recordedVersion === "string" ? recordedVersion : null;
      const versionNote = declared && recorded && declared !== recorded ? `the copy declares ${declared} while the lock recorded ${recorded}: ` : "";
      return {
        declared,
        recorded,
        differing: diff.differing,
        detail: `${versionNote}${diff.differing.join(", ")}`
      };
    }
    function localModificationRefusal(name, drift) {
      const moved = drift.declared && drift.recorded && drift.declared !== drift.recorded ? ` The copy declares ${drift.declared} while the lock recorded ${drift.recorded}, which is what an install that stopped before recording its digests leaves behind.` : "";
      return `refusing to update blueprint '${name}': locally modified (${drift.differing.join(", ")}).${moved} Update will not overwrite hand edits; re-run with --force to replace it.`;
    }
    function deleteProvenance(blueprintsDir, name) {
      const lock = readLock2(blueprintsDir);
      if (!lock.ok || !lock.blueprints[name]) return false;
      delete lock.blueprints[name];
      writeLock(blueprintsDir, lock);
      return true;
    }
    function parseVersion(value) {
      if (typeof value !== "string") return null;
      const match = /^V_(\d+)-(\d+)-(\d+)$/i.exec(value.trim());
      if (!match) return null;
      return [Number(match[1]), Number(match[2]), Number(match[3])];
    }
    function compareVersions(left, right) {
      const a = parseVersion(left);
      const b = parseVersion(right);
      if (!a || !b) return null;
      for (let i = 0; i < 3; i += 1) {
        if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
      }
      return 0;
    }
    function distributionUrlParts(url) {
      if (typeof url !== "string" || url.trim() === "") return null;
      let parsed;
      try {
        parsed = new URL(url.trim());
      } catch (_) {
        return null;
      }
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (segments.length < 4) return null;
      return {
        origin: parsed.origin,
        repo: `${segments[0]}/${segments[1]}`,
        ref: segments[2],
        blueprintPath: segments.slice(3).join("/")
      };
    }
    function commitUrlFor(url, commit) {
      const parts = distributionUrlParts(url);
      if (!parts || !/^[0-9a-f]{40}$/i.test(String(commit || ""))) return null;
      return `${parts.origin}/${parts.repo}/${String(commit).toLowerCase()}/${parts.blueprintPath}`;
    }
    function publishedVersionOf(item) {
      if (!item || typeof item !== "object" || typeof item.version !== "string") return null;
      const version = item.version.trim();
      if (version === "") return null;
      const tag = typeof item.tag === "string" && item.tag.trim() !== "" ? item.tag : null;
      if (/^[0-9a-f]{40}$/i.test(String(item.commit || ""))) {
        return { version, tag, commit: String(item.commit).toLowerCase() };
      }
      if (/^sha256:[0-9a-f]{64}$/i.test(String(item.digest || "")) && typeof item.file === "string" && item.file.trim() !== "") {
        return {
          version,
          tag,
          digest: String(item.digest).toLowerCase(),
          file: item.file.trim()
        };
      }
      return null;
    }
    async function fetchPublishedVersions(distributionUrl, deps) {
      const url = `${String(distributionUrl).replace(/\/+$/, "")}/versions.json`;
      let text;
      try {
        text = await deps.fetchString(url);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const statusMatch = /status: (\d{3})/.exec(message);
        if (statusMatch && statusMatch[1] === "404") {
          return { ok: false, versions: [], reason: `${url}: versions.json is not published (404)` };
        }
        return { ok: false, versions: [], reason: `${url}: ${message}` };
      }
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (err) {
        return {
          ok: false,
          versions: [],
          reason: `${url}: ${err instanceof Error ? err.message : String(err)}`
        };
      }
      const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.versions) ? parsed.versions : null;
      if (!list) {
        return {
          ok: false,
          versions: [],
          reason: `${url}: expected { "versions": [ { version, tag, commit } ] }`
        };
      }
      const versions = list.map(publishedVersionOf).filter(Boolean);
      if (versions.length === 0) {
        return {
          ok: false,
          versions: [],
          reason: `${url}: no entry carries a verifiable commit or digest`
        };
      }
      return { ok: true, versions, reason: null };
    }
    async function verifyCommit(candidate, deps) {
      const base = commitUrlFor(candidate.distributionUrl, candidate.entry.commit);
      if (!base) {
        return {
          ok: false,
          reason: `${candidate.distributionUrl}: cannot address a commit's tree (expected <origin>/<owner>/<repo>/<ref>/<blueprint path>)`
        };
      }
      const url = `${base}/${MANIFEST_FILE}`;
      let text;
      try {
        text = await deps.fetchString(url);
      } catch (err) {
        return { ok: false, reason: `${url}: ${err instanceof Error ? err.message : String(err)}` };
      }
      let manifest;
      try {
        manifest = JSON.parse(text);
      } catch (err) {
        return { ok: false, reason: `${url}: ${err instanceof Error ? err.message : String(err)}` };
      }
      if (!manifest || typeof manifest !== "object") {
        return { ok: false, reason: `${url}: not a JSON object` };
      }
      if (manifest.version !== candidate.entry.version) {
        return {
          ok: false,
          reason: `${url}: declares version ${JSON.stringify(manifest.version)} but versions.json lists ${JSON.stringify(candidate.entry.version)}`
        };
      }
      if (manifest.name !== candidate.name) {
        return {
          ok: false,
          reason: `${url}: declares name ${JSON.stringify(manifest.name)} but the installed unit is ${JSON.stringify(candidate.name)}`
        };
      }
      return { ok: true, reason: null };
    }
    async function verifyPublishedEntry(candidate, deps) {
      const entry = candidate.entry || {};
      if (!entry.commit) {
        return verifyDigestEntry(candidate, deps);
      }
      return verifyCommit(candidate, deps);
    }
    function archiveUrlFor(distributionUrl, file) {
      const base = String(distributionUrl).replace(/\/+$/, "");
      return new URL(file, base + "/").toString();
    }
    async function verifyDigestEntry(candidate, deps) {
      const base = String(candidate.distributionUrl).replace(/\/+$/, "");
      let archiveUrl;
      try {
        archiveUrl = archiveUrlFor(base, candidate.entry.file);
      } catch (err) {
        return {
          ok: false,
          code: "DOWNLOAD_FAILED",
          reason: `${base}: ${err instanceof Error ? err.message : String(err)}`
        };
      }
      const declared = String(candidate.entry.digest).toLowerCase();
      if (deps.knownDigest && String(deps.knownDigest).toLowerCase() === declared) {
        return { ok: true, reason: null, archive: null, archiveUrl };
      }
      if (!deps.downloadFile) {
        return {
          ok: false,
          code: "DOWNLOAD_FAILED",
          reason: `${archiveUrl}: cannot verify a digest without a downloader`
        };
      }
      const root = deps.scratchRoot || os2.tmpdir();
      fs2.mkdirSync(root, { recursive: true });
      const scratch = fs2.mkdtempSync(path2.join(root, "bp-digest-"));
      const dest = path2.join(scratch, "package.zip");
      try {
        try {
          await deps.downloadFile(archiveUrl, dest, { maxBytes: MAX_ARCHIVE_BYTES });
        } catch (err) {
          return {
            ok: false,
            code: "DOWNLOAD_FAILED",
            reason: `${archiveUrl}: ${err instanceof Error ? err.message : String(err)}`,
            download: dest
          };
        }
        const archive = fs2.readFileSync(dest);
        const actual = "sha256:" + crypto.createHash("sha256").update(archive).digest("hex");
        if (actual !== declared) {
          return {
            ok: false,
            code: "DIGEST_MISMATCH",
            reason: `${archiveUrl}: hashes to ${actual}, but versions.json declares ${candidate.entry.digest}`,
            download: dest
          };
        }
        return { ok: true, reason: null, archive, archiveUrl, download: dest };
      } finally {
        fs2.rmSync(scratch, { recursive: true, force: true });
      }
    }
    function archiveBelongsTo(entry, name) {
      const file = entry && typeof entry.file === "string" ? entry.file.trim() : "";
      const slug = String(name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      if (!file || !slug || !entry.version) return true;
      const suffix = `_${entry.version}.zip`;
      if (!file.endsWith(suffix)) return true;
      return file.slice(0, -suffix.length).toLowerCase() === slug;
    }
    async function resolvePublished(target, deps, options = {}) {
      const fetched = await fetchPublishedVersions(target.distributionUrl, deps);
      if (!fetched.ok) return { ok: false, reason: fetched.reason, entry: null };
      const accept = typeof options.accept === "function" ? options.accept : () => true;
      const accepted = fetched.versions.filter((entry) => accept(entry));
      const foreign = accepted.filter((entry) => !archiveBelongsTo(entry, target.name)).map((entry) => String(entry.file).trim());
      const ordered = accepted.filter((entry) => archiveBelongsTo(entry, target.name)).map((entry) => ({ entry, parts: parseVersion(entry.version) })).filter((item) => item.parts).sort((a, b) => {
        for (let i = 0; i < 3; i += 1) {
          if (a.parts[i] !== b.parts[i]) return b.parts[i] - a.parts[i];
        }
        return 0;
      });
      if (ordered.length === 0 && foreign.length > 0) {
        return {
          ok: false,
          code: "PACKAGE_MISMATCH",
          reason: `${target.distributionUrl}: versions.json lists only archives of another package (${foreign.join(", ")})`,
          entry: null
        };
      }
      if (ordered.length === 0) {
        return {
          ok: false,
          reason: `${target.distributionUrl}: versions.json lists no parsable version`,
          entry: null
        };
      }
      const rejected = [];
      const verifyDeps = { ...deps, knownDigest: options.knownDigest || null };
      for (const item of ordered) {
        const verified = await verifyPublishedEntry(
          { distributionUrl: target.distributionUrl, name: target.name, entry: item.entry },
          verifyDeps
        );
        if (verified.ok) {
          return {
            ok: true,
            reason: null,
            entry: item.entry,
            archive: verified.archive || null,
            archiveUrl: verified.archiveUrl || null,
            download: verified.download || null
          };
        }
        rejected.push({
          version: item.entry.version,
          code: verified.code || null,
          reason: String(verified.reason),
          download: verified.download
        });
      }
      return {
        ok: false,
        reason: `no published version could be verified \u2014 ${rejected.map((r) => `${r.version}: ${r.reason}`).join("; ")}`,
        entry: null,
        rejected
      };
    }
    var OFF_CHANNEL_SOURCES = /* @__PURE__ */ new Set(["file"]);
    function isDigestEntry(entry) {
      return Boolean(entry) && !entry.commit && /^sha256:[0-9a-f]{64}$/i.test(String(entry.digest || "")) && typeof entry.file === "string" && entry.file.trim() !== "";
    }
    var acceptFor = (entry) => entry.source === "url" ? { accept: isDigestEntry } : {};
    async function blueprintVerdict(target, deps = {}) {
      const resolvedDeps = {
        fetchString: deps.fetchString || fetchString,
        downloadFile: deps.downloadFile || downloadFile
      };
      const provenance = readProvenance(target.blueprintsDir, target.name);
      if (!provenance.ok) {
        return {
          status: "lock-unreadable",
          recorded: false,
          installed: null,
          published: null,
          commit: null,
          tag: null,
          detail: `the provenance lock could not be read: ${provenance.reason}`
        };
      }
      if (!provenance.entry) {
        return {
          status: "unknown",
          recorded: false,
          installed: null,
          published: null,
          commit: null,
          tag: null,
          detail: `no provenance recorded for ${target.name} (installed before provenance was recorded); run: install --blueprint ${target.name} --yes or update --blueprint ${target.name}`
        };
      }
      const entry = provenance.entry;
      const installed = typeof entry.version === "string" ? entry.version : null;
      const recordedTag = typeof entry.tag === "string" ? entry.tag : null;
      const localDiff = localDrift(target.installedDir, entry.digests, installed);
      if (localDiff) {
        let publishedVersion = null;
        let publishedCommit = entry.commit || null;
        let publishedTag = recordedTag;
        if (entry.distribution_url && !OFF_CHANNEL_SOURCES.has(entry.source)) {
          try {
            const resolved2 = await resolvePublished(
              { distributionUrl: entry.distribution_url, name: target.name },
              resolvedDeps,
              { ...acceptFor(entry), knownDigest: entry.archive_digest || null }
            );
            if (resolved2.ok && resolved2.entry) {
              publishedVersion = resolved2.entry.version;
              publishedCommit = resolved2.entry.commit;
              publishedTag = resolved2.entry.tag || recordedTag;
            }
          } catch (_) {
          }
        }
        return {
          status: "modified-locally",
          recorded: true,
          installed,
          published: publishedVersion,
          commit: publishedCommit,
          tag: publishedTag,
          detail: `the installed unit has been modified locally: ${localDiff.detail}; update is refused to protect local edits`,
          differing: localDiff.differing,
          drift: localDiff
        };
      }
      if (OFF_CHANNEL_SOURCES.has(entry.source)) {
        return {
          status: "unknown",
          recorded: true,
          installed,
          published: null,
          commit: entry.commit || null,
          tag: recordedTag,
          detail: `installed from ${entry.source === "url" ? "a URL" : "a file"}; there is no update source to check ${target.name} against`
        };
      }
      if (!entry.distribution_url) {
        return {
          status: "unknown",
          recorded: true,
          installed,
          published: null,
          commit: entry.commit || null,
          tag: recordedTag,
          detail: `the installed copy declares no distribution_url (no ${MANIFEST_FILE} beside spec_NN.md), so there is nothing to check ${target.name} against`
        };
      }
      const resolved = await resolvePublished(
        { distributionUrl: entry.distribution_url, name: target.name },
        resolvedDeps,
        { ...acceptFor(entry), knownDigest: entry.archive_digest || null }
      );
      if (!resolved.ok) {
        const status = /versions\.json is not published|lists no parsable version|expected \{ "versions"/.test(
          String(resolved.reason)
        ) ? "no-versions" : /could be verified|declares (version|name)|not a JSON object|cannot address a commit/.test(
          String(resolved.reason)
        ) ? "unverifiable" : "unreachable";
        return {
          status,
          recorded: true,
          installed,
          published: null,
          commit: entry.commit || null,
          tag: recordedTag,
          detail: resolved.reason
        };
      }
      const published = resolved.entry;
      const comparison = installed ? compareVersions(installed, published.version) : null;
      const executable = "update --blueprint " + target.name;
      if (entry.source === "url" && entry.archive_digest && published.digest) {
        const same = String(published.digest).toLowerCase() === String(entry.archive_digest);
        if (same) {
          return {
            status: "current",
            recorded: true,
            installed,
            published: published.version,
            commit: null,
            tag: recordedTag,
            detail: null
          };
        }
        if (comparison === null || comparison <= 0) {
          return {
            status: "update-available",
            recorded: true,
            installed,
            published: published.version,
            commit: null,
            tag: recordedTag,
            detail: `installed ${installed}, ${entry.distribution_url} now publishes ${published.version} with digest ${published.digest} (installed archive ${entry.archive_digest}); run: ${executable}`
          };
        }
      }
      if (comparison === null) {
        return {
          status: "unverifiable",
          recorded: true,
          installed,
          published: published.version,
          commit: entry.commit || null,
          tag: recordedTag,
          detail: installed ? `the installed version ${JSON.stringify(installed)} is not a V_x-y-z version, so it cannot be compared with ${published.version}` : `the installed copy records no version, so it cannot be compared with ${published.version}; run: ${executable}`
        };
      }
      if (comparison < 0) {
        return {
          status: "update-available",
          recorded: true,
          installed,
          published: published.version,
          commit: published.commit,
          tag: published.tag,
          detail: `installed ${installed}, published ${published.version} (${published.tag || published.commit.slice(0, 7)}); run: ${executable}`
        };
      }
      if (comparison > 0) {
        return {
          status: "ahead",
          recorded: true,
          installed,
          published: published.version,
          commit: entry.commit || null,
          tag: recordedTag,
          detail: `installed ${installed} is newer than the highest published version (${published.version}) at ${entry.distribution_url}`
        };
      }
      return {
        status: "current",
        recorded: true,
        installed,
        published: published.version,
        commit: entry.commit || null,
        tag: recordedTag,
        detail: null
      };
    }
    module2.exports = {
      LOCK_FILE: LOCK_FILE2,
      LOCK_FORMAT_VERSION,
      MANIFEST_FILE,
      MANIFEST_FIELDS,
      lockFilePath,
      readLock: readLock2,
      writeLock,
      recordProvenance,
      readProvenance,
      readBlueprintManifest,
      digestTree,
      diffBlueprintTree,
      localDrift,
      localModificationRefusal,
      deleteProvenance,
      parseVersion,
      compareVersions,
      distributionUrlParts,
      commitUrlFor,
      fetchPublishedVersions,
      verifyCommit,
      verifyDigestEntry,
      archiveUrlFor,
      resolvePublished,
      blueprintVerdict,
      isDigestEntry
    };
  }
});

// skills/nn-preflight/scripts/lib/provenance-link.generated.cjs
var require_provenance_link_generated = __commonJS({
  "skills/nn-preflight/scripts/lib/provenance-link.generated.cjs"(exports2, module2) {
    "use strict";
    var __defProp = Object.defineProperty;
    var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
    var __getOwnPropNames2 = Object.getOwnPropertyNames;
    var __hasOwnProp = Object.prototype.hasOwnProperty;
    var __export = (target, all) => {
      for (var name in all)
        __defProp(target, name, { get: all[name], enumerable: true });
    };
    var __copyProps = (to, from, except, desc) => {
      if (from && typeof from === "object" || typeof from === "function") {
        for (let key of __getOwnPropNames2(from))
          if (!__hasOwnProp.call(to, key) && key !== except)
            __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
      }
      return to;
    };
    var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
    var provenanceLink_exports = {};
    __export(provenanceLink_exports, {
      lockRecords: () => lockRecords2,
      originOf: () => originOf,
      provenanceInput: () => provenanceInput2,
      resolveProvenance: () => resolveProvenance2
    });
    module2.exports = __toCommonJS(provenanceLink_exports);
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
    function lockRecords2(document) {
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
    function resolveProvenance2(input) {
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
    function provenanceInput2(link, published) {
      if (!link.record) return null;
      return {
        channel: link.channel,
        thirdParty: link.thirdParty,
        installed: link.record.installed,
        published: published ?? null
      };
    }
  }
});

// scripts/lib/provenance-link.js
var fs = require("fs");
var os = require("os");
var path = require("path");
var { readLock, LOCK_FILE } = require_blueprint_provenance();
var { lockRecords, resolveProvenance, provenanceInput } = (
  /** @type {any} */
  require_provenance_link_generated()
);
function defaultBlueprintsDir(home = os.homedir()) {
  return path.join(home, ".agents", "bluepriNNts");
}
function lockCandidates(options = {}) {
  const candidates = [];
  const workspaceRoot = options.workspaceDir ? path.resolve(options.workspaceDir) : null;
  if (workspaceRoot) {
    candidates.push({ dir: path.join(workspaceRoot, "specs", "bluepriNNts"), label: "workspace" });
  }
  const machineDir = options.blueprintsDir ? path.resolve(options.blueprintsDir) : defaultBlueprintsDir(options.home);
  if (!workspaceRoot || path.resolve(machineDir) !== path.resolve(candidates[0].dir)) {
    candidates.push({ dir: machineDir, label: "machine" });
  }
  return candidates;
}
function readLocks(options = {}) {
  return lockCandidates(options).map(({ dir, label }) => {
    const file = path.join(dir, LOCK_FILE);
    let index;
    if (!fs.existsSync(file)) {
      index = lockRecords(void 0);
    } else {
      const read = readLock(dir);
      index = read.ok ? lockRecords({ blueprints: read.blueprints }) : { ok: false, reason: read.reason, byOrigin: /* @__PURE__ */ new Map() };
    }
    return { ...index, label, file };
  });
}
function provenanceForModel(input) {
  const locks = input.locks || [];
  const link = resolveProvenance({
    parentUrl: input.parentUrl ?? null,
    locks,
    channels: input.channels || []
  });
  return { ...link, provenance: provenanceInput(link, input.published ?? null) };
}
module.exports = {
  defaultBlueprintsDir,
  lockCandidates,
  provenanceForModel,
  readLocks
};
