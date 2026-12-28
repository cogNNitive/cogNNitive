#!/usr/bin/env node
/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: scripts/skills-manager.js (+ scripts/lib/*)
 * Regenerate: node scripts/build-skills-manager-bundle.mjs
 * Drift-guarded by scripts/verify.js (build-skills-manager-bundle --check).
 *
 * Includes third-party code:
 *   - yaml (ISC - Copyright (c) Eemeli Aro <eemeli@gmail.com>)
 */
// @ts-nocheck
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// <define:__NN_ENGINE_FACTS__>
var define_NN_ENGINE_FACTS_default;
var init_define_NN_ENGINE_FACTS = __esm({
  "<define:__NN_ENGINE_FACTS__>"() {
    define_NN_ENGINE_FACTS_default = { engineVersion: "0.127.7", formatVersions: ["V_0-3-0", "V_0-5-0", "V_0-6-0", "V_0-7-0", "V_0-8-0", "V_0-9-0", "V_0-10-0", "V_0-11-0"] };
  }
});

// scripts/lib/atomic-fs.js
var require_atomic_fs = __commonJS({
  "scripts/lib/atomic-fs.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var { spawnSync } = require("child_process");
    function saveJsonAtomic(filePath, data, indent = 2) {
      const dir = path2.dirname(filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = path2.join(
        dir,
        `.${path2.basename(filePath)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
      );
      try {
        fs.writeFileSync(tmp, JSON.stringify(data, null, indent), "utf-8");
        fs.renameSync(tmp, filePath);
      } catch (err) {
        try {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch (_) {
        }
        throw err;
      }
    }
    function copyDirAtomic(src, dest) {
      const parent = path2.dirname(dest);
      fs.mkdirSync(parent, { recursive: true });
      const staged = path2.join(
        parent,
        `.${path2.basename(dest)}.new-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
      );
      fs.rmSync(staged, { recursive: true, force: true });
      try {
        fs.cpSync(src, staged, { recursive: true });
        fs.renameSync(staged, dest);
      } catch (err) {
        fs.rmSync(staged, { recursive: true, force: true });
        throw err;
      }
    }
    function replaceDirAtomic(src, dest) {
      const parent = path2.dirname(dest);
      fs.mkdirSync(parent, { recursive: true });
      const name = path2.basename(dest);
      const id = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const staged = path2.join(parent, `.${name}.new-${id}`);
      const backup = path2.join(parent, `.${name}.bak-${id}`);
      fs.rmSync(staged, { recursive: true, force: true });
      fs.rmSync(backup, { recursive: true, force: true });
      const safeRename = (from, to) => {
        try {
          fs.renameSync(from, to);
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
        fs.cpSync(src, staged, { recursive: true });
        if (fs.existsSync(dest)) {
          safeRename(dest, backup);
        }
        try {
          safeRename(staged, dest);
          const backupNodeModules = path2.join(backup, "node_modules");
          const destNodeModules = path2.join(dest, "node_modules");
          if (fs.existsSync(backupNodeModules) && !fs.existsSync(destNodeModules)) {
            try {
              safeRename(backupNodeModules, destNodeModules);
            } catch (_) {
              try {
                fs.cpSync(backupNodeModules, destNodeModules, { recursive: true });
              } catch (_2) {
              }
            }
          }
          fs.rmSync(backup, { recursive: true, force: true });
        } catch (err) {
          if (fs.existsSync(backup) && !fs.existsSync(dest)) {
            try {
              safeRename(backup, dest);
            } catch (_) {
            }
          }
          throw err;
        }
      } finally {
        fs.rmSync(staged, { recursive: true, force: true });
      }
    }
    function extractTarball(tarFile, destDir) {
      fs.mkdirSync(destDir, { recursive: true });
      const res = spawnSync("tar", ["-xzf", "-"], {
        cwd: destDir,
        input: fs.readFileSync(tarFile),
        encoding: "utf-8"
      });
      if (res.status !== 0) {
        throw new Error(`tar extraction failed: ${(res.stderr || res.stdout || "").trim()}`);
      }
    }
    function copyDirRecursive(src, dest) {
      if (!fs.existsSync(src)) return;
      const base = path2.basename(src);
      if (base === "node_modules" || base.startsWith(".")) return;
      if (fs.statSync(src).isDirectory()) {
        fs.mkdirSync(dest, { recursive: true });
        const entries = fs.readdirSync(src);
        for (const entry of entries) {
          copyDirRecursive(path2.join(src, entry), path2.join(dest, entry));
        }
      } else {
        fs.copyFileSync(src, dest);
      }
    }
    function mirrorDir(src, dest, isIncluded = () => true) {
      if (!fs.existsSync(src)) return;
      fs.mkdirSync(dest, { recursive: true });
      const destEntries = fs.readdirSync(dest, { withFileTypes: true });
      for (const entry of destEntries) {
        if (!isIncluded(entry.name)) continue;
        const destPath = path2.join(dest, entry.name);
        const srcPath = path2.join(src, entry.name);
        if (!fs.existsSync(srcPath)) {
          fs.rmSync(destPath, { recursive: true, force: true });
        } else {
          const srcStat = fs.statSync(srcPath);
          const isSrcDir = srcStat.isDirectory();
          const isDestDir = entry.isDirectory();
          if (isSrcDir !== isDestDir) {
            fs.rmSync(destPath, { recursive: true, force: true });
          }
        }
      }
      const srcEntries = fs.readdirSync(src, { withFileTypes: true });
      for (const entry of srcEntries) {
        if (!isIncluded(entry.name)) continue;
        const srcPath = path2.join(src, entry.name);
        const destPath = path2.join(dest, entry.name);
        if (entry.isDirectory()) {
          mirrorDir(srcPath, destPath, isIncluded);
        } else {
          fs.copyFileSync(srcPath, destPath);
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

// scripts/lib/github-client.js
var require_github_client = __commonJS({
  "scripts/lib/github-client.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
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
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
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
          const out = fs.openSync(destPath, "w");
          try {
            let total = 0;
            if (res.body) {
              for await (const chunk of res.body) {
                total += chunk.length;
                if (maxBytes !== null && total > maxBytes) throw tooLarge();
                fs.writeSync(out, chunk);
              }
            }
          } finally {
            fs.closeSync(out);
          }
        } catch (err) {
          if (fs.existsSync(destPath)) {
            try {
              fs.unlinkSync(destPath);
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

// skills/nn-preflight/scripts/lib/yaml-lite.js
var require_yaml_lite = __commonJS({
  "skills/nn-preflight/scripts/lib/yaml-lite.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    function parseScalar(text) {
      const t = text.trim();
      if (t === "") return null;
      if (t.startsWith("[") && t.endsWith("]")) {
        return t.slice(1, -1).split(",").map((p) => p.trim()).filter((p) => p !== "").map((p) => parseScalar(p));
      }
      if (t === "true") return true;
      if (t === "false") return false;
      if (t === "null") return null;
      if (t.startsWith('"') && t.endsWith('"') || t.startsWith("'") && t.endsWith("'")) {
        return t.slice(1, -1);
      }
      return t;
    }
    function parseMappingItem(lines, pos, indent) {
      const line = lines[pos];
      const match = line.text.match(/^([A-Za-z0-9_.\-]+)\s*:\s*(.*)$/);
      if (!match) return [null, null, pos + 1];
      const key = match[1];
      const rest = match[2];
      let next = pos + 1;
      let value;
      if (rest === "") {
        if (next < lines.length && lines[next].indent > indent) {
          ;
          [value, next] = parseBlock(lines, next, lines[next].indent);
        } else {
          value = null;
        }
      } else {
        value = parseScalar(rest);
      }
      return [key, value, next];
    }
    function parseSequence(lines, pos, indent) {
      const arr = [];
      while (pos < lines.length && lines[pos].indent === indent && lines[pos].text.startsWith("- ")) {
        const rest = lines[pos].text.slice(2).trim();
        let next = pos + 1;
        let item;
        if (rest === "") {
          if (next < lines.length && lines[next].indent > indent) {
            ;
            [item, next] = parseBlock(lines, next, lines[next].indent);
          } else {
            item = null;
          }
        } else {
          const mapMatch = rest.match(/^([A-Za-z0-9_.\-]+)\s*:\s*(.*)$/);
          if (mapMatch) {
            item = {};
            const key = mapMatch[1];
            const value = mapMatch[2];
            if (value === "") {
              if (next < lines.length && lines[next].indent > indent) {
                ;
                [item[key], next] = parseBlock(lines, next, lines[next].indent);
              } else {
                item[key] = null;
              }
            } else {
              item[key] = parseScalar(value);
            }
            if (next < lines.length && lines[next].indent > indent) {
              const itemIndent = lines[next].indent;
              while (next < lines.length && lines[next].indent === itemIndent && !lines[next].text.startsWith("- ")) {
                const [k, v, after] = parseMappingItem(lines, next, itemIndent);
                if (k === null) break;
                item[k] = v;
                next = after;
              }
            }
          } else {
            item = parseScalar(rest);
          }
        }
        arr.push(item);
        pos = next;
      }
      return [arr, pos];
    }
    function parseBlock(lines, pos, indent) {
      if (pos >= lines.length) return [{}, pos];
      if (lines[pos].text.startsWith("- ")) {
        return parseSequence(lines, pos, indent);
      }
      const obj = {};
      while (pos < lines.length && lines[pos].indent === indent && !lines[pos].text.startsWith("- ")) {
        const [key, value, next] = parseMappingItem(lines, pos, indent);
        if (key === null) break;
        obj[key] = value;
        pos = next;
      }
      return [obj, pos];
    }
    function parseFocusedYaml(text) {
      const lines = text.split(/\r?\n/).map((raw) => ({ indent: raw.match(/^[ \t]*/)[0].length, text: raw.trim() })).filter((l) => l.text !== "" && !l.text.startsWith("#"));
      const result = {};
      let pos = 0;
      while (pos < lines.length) {
        const [key, value, next] = parseMappingItem(lines, pos, 0);
        if (key === null) {
          pos++;
          continue;
        }
        result[key] = value;
        pos = next;
      }
      return result;
    }
    function parseFrontmatter(text) {
      const lines = text.split(/\r?\n/);
      const open = lines.findIndex((l) => l.trim() === "---");
      let close = -1;
      for (let i = open + 1; i < lines.length; i++) {
        if (lines[i].trim() === "---") {
          close = i;
          break;
        }
      }
      if (open === -1 || close === -1) {
        throw new Error("no YAML frontmatter (--- delimiters) found");
      }
      return lines.slice(open + 1, close).join("\n");
    }
    module2.exports = {
      parseScalar,
      parseMappingItem,
      parseSequence,
      parseBlock,
      parseFocusedYaml,
      parseFrontmatter
    };
  }
});

// scripts/lib/yaml-parser.js
var require_yaml_parser = __commonJS({
  "scripts/lib/yaml-parser.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var {
      parseScalar,
      parseMappingItem,
      parseSequence,
      parseBlock,
      parseFocusedYaml,
      parseFrontmatter
    } = require_yaml_lite();
    function parseManifest(text) {
      const doc = parseFocusedYaml(parseFrontmatter(text));
      const bootstrap = doc["agent-bootstrap"];
      if (!bootstrap || typeof bootstrap !== "object") {
        throw new Error("agent-bootstrap block not found in manifest");
      }
      if (!Array.isArray(bootstrap.skills)) {
        throw new Error("agent-bootstrap.skills is not a list");
      }
      const blueprints = Array.isArray(bootstrap.blueprints) ? bootstrap.blueprints : [];
      const workflows = Array.isArray(bootstrap.workflows) ? bootstrap.workflows : [];
      const mcp = [];
      if (Array.isArray(bootstrap.mcp)) mcp.push(...bootstrap.mcp);
      for (const skill of bootstrap.skills) {
        if (Array.isArray(skill.mcp)) mcp.push(...skill.mcp);
      }
      const seenMcpNames = /* @__PURE__ */ new Set();
      const dedupedMcp = mcp.filter((server) => {
        if (!server || !server.name || seenMcpNames.has(server.name)) return false;
        seenMcpNames.add(server.name);
        return true;
      });
      const consoleAssets = Array.isArray(bootstrap["console-assets"]) ? bootstrap["console-assets"] : [];
      return {
        version: bootstrap.version,
        entrypoint: bootstrap.entrypoint,
        skills: bootstrap.skills,
        blueprints,
        workflows,
        mcp: dedupedMcp,
        consoleAssets
      };
    }
    module2.exports = {
      parseScalar,
      parseMappingItem,
      parseSequence,
      parseBlock,
      parseFocusedYaml,
      parseFrontmatter,
      parseManifest
    };
  }
});

// skills/nn-preflight/scripts/lib/skill-content-hash.js
var require_skill_content_hash = __commonJS({
  "skills/nn-preflight/scripts/lib/skill-content-hash.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var crypto = require("crypto");
    var fs = require("fs");
    var path2 = require("path");
    function isExcluded(relPosix) {
      const parts = relPosix.split("/");
      return parts.includes("node_modules") || parts.some((p) => p.startsWith(".bak-"));
    }
    function walk(dir, rel, out) {
      let entries;
      try {
        entries = fs.readdirSync(path2.join(dir, rel), { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const relPosix = rel ? `${rel}/${entry.name}` : entry.name;
        if (isExcluded(relPosix)) continue;
        if (entry.isDirectory()) walk(dir, relPosix, out);
        else if (entry.isFile()) out.push(relPosix);
      }
    }
    function hashSkillDir(dir) {
      const files = {};
      if (!fs.existsSync(dir)) return files;
      const list = [];
      walk(dir, "", list);
      for (const rel of list.sort()) {
        try {
          files[rel] = crypto.createHash("sha256").update(fs.readFileSync(path2.join(dir, rel))).digest("hex");
        } catch {
        }
      }
      return files;
    }
    function diffSkillDir(dir, recorded) {
      const current = hashSkillDir(dir);
      const rec = recorded || {};
      const changed = [];
      const added = [];
      const removed = [];
      for (const [rel, hash] of Object.entries(current)) {
        if (!(rel in rec)) added.push(rel);
        else if (rec[rel] !== hash) changed.push(rel);
      }
      for (const rel of Object.keys(rec)) {
        if (!(rel in current)) removed.push(rel);
      }
      return {
        modified: changed.length + added.length + removed.length > 0,
        changed: changed.sort(),
        added: added.sort(),
        removed: removed.sort()
      };
    }
    module2.exports = { hashSkillDir, diffSkillDir };
  }
});

// scripts/lib/skill-content-hash.js
var require_skill_content_hash2 = __commonJS({
  "scripts/lib/skill-content-hash.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    module2.exports = require_skill_content_hash();
  }
});

// scripts/lib/zip-read.js
var require_zip_read = __commonJS({
  "scripts/lib/zip-read.js"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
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
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var os = require("os");
    var path2 = require("path");
    var crypto = require("crypto");
    var { fetchString, downloadFile } = require_github_client();
    var { saveJsonAtomic } = require_atomic_fs();
    var { MAX_ARCHIVE_BYTES } = require_zip_read();
    var LOCK_FILE = ".blueprint-lock.json";
    var LOCK_FORMAT_VERSION = 1;
    var MANIFEST_FILE = "blueprint.json";
    var MANIFEST_FIELDS = ["name", "version", "format_version", "distribution_url"];
    function isExcludedPackageMember(relPath) {
      return relPath.split(/[\\/]/).filter((s) => s !== "").some((s) => s.toLowerCase() === "samples");
    }
    function lockFilePath(blueprintsDir) {
      return path2.join(blueprintsDir, LOCK_FILE);
    }
    function readLock(blueprintsDir) {
      const file = lockFilePath(blueprintsDir);
      if (!fs.existsSync(file)) return { ok: true, reason: null, blueprints: {} };
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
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
      const lock = readLock(blueprintsDir);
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
      const lock = readLock(blueprintsDir);
      if (!lock.ok) return { ok: false, reason: lock.reason, entry: null };
      const entry = lock.blueprints[name];
      if (!entry || typeof entry !== "object") {
        return { ok: true, reason: null, entry: null };
      }
      return { ok: true, reason: null, entry };
    }
    function readBlueprintManifest(installedDir) {
      const file = path2.join(installedDir, MANIFEST_FILE);
      if (!fs.existsSync(file)) {
        return { ok: false, reason: `${file}: missing`, value: null };
      }
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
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
      if (!fs.existsSync(root)) return out;
      const walk = (current) => {
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
          const abs = path2.join(current, entry.name);
          const rel = path2.relative(root, abs).split(path2.sep).join("/");
          if (rel === LOCK_FILE) continue;
          if (entry.name.includes(".tmp-") || entry.name.includes(".staging-")) continue;
          if (isExcludedPackageMember(rel)) continue;
          if (entry.isDirectory()) {
            walk(abs);
          } else if (entry.isSymbolicLink()) {
            const target = fs.readlinkSync(abs);
            out[rel] = crypto.createHash("sha256").update(`symlink:${target}`).digest("hex");
          } else if (entry.isFile()) {
            out[rel] = crypto.createHash("sha256").update(fs.readFileSync(abs)).digest("hex");
          }
        }
      };
      walk(root);
      return out;
    }
    function diffBlueprintTree(installedDir, recordedDigests) {
      if (!installedDir || !fs.existsSync(installedDir) || !recordedDigests || typeof recordedDigests !== "object") {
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
      const lock = readLock(blueprintsDir);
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
      const root = deps.scratchRoot || os.tmpdir();
      fs.mkdirSync(root, { recursive: true });
      const scratch = fs.mkdtempSync(path2.join(root, "bp-digest-"));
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
        const archive = fs.readFileSync(dest);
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
        fs.rmSync(scratch, { recursive: true, force: true });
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
      LOCK_FILE,
      LOCK_FORMAT_VERSION,
      MANIFEST_FILE,
      MANIFEST_FIELDS,
      lockFilePath,
      readLock,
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

// scripts/lib/skill-tree-digest.js
var require_skill_tree_digest = __commonJS({
  "scripts/lib/skill-tree-digest.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var crypto = require("crypto");
    var fs = require("fs");
    var path2 = require("path");
    var SKIP_DIRS = /* @__PURE__ */ new Set(["node_modules", ".git"]);
    function walkFiles(rootDir) {
      const files = [];
      const stack = [""];
      while (stack.length > 0) {
        const rel = stack.pop();
        for (const entry of fs.readdirSync(path2.join(rootDir, rel), { withFileTypes: true })) {
          if (entry.name.startsWith(".")) continue;
          const child = rel ? path2.join(rel, entry.name) : entry.name;
          if (entry.isDirectory()) {
            if (SKIP_DIRS.has(entry.name)) continue;
            stack.push(child);
          } else if (entry.isFile()) {
            files.push(child.split(path2.sep).join("/"));
          }
        }
      }
      return files.sort();
    }
    function skillTreeDigest(rootDir) {
      const hash = crypto.createHash("sha256");
      for (const posixPath of walkFiles(rootDir)) {
        const fileHash = crypto.createHash("sha256").update(fs.readFileSync(path2.join(rootDir, posixPath.split("/").join(path2.sep)))).digest("hex");
        hash.update(`${posixPath}\0${fileHash}
`);
      }
      return hash.digest("hex");
    }
    module2.exports = { skillTreeDigest };
  }
});

// scripts/lib/yaml-lite.js
var require_yaml_lite2 = __commonJS({
  "scripts/lib/yaml-lite.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    module2.exports = require_yaml_lite();
  }
});

// scripts/lib/node-engine-check.js
var require_node_engine_check = __commonJS({
  "scripts/lib/node-engine-check.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("node:fs");
    var path2 = require("node:path");
    function normalizeRange(range) {
      return String(range).replace(/(\^|~|>=|<=|>|<|=)\s+(?=v?\d)/g, "$1");
    }
    function parseVersion(v) {
      const m = String(v).trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
      if (!m) return null;
      return [
        Number(m[1]),
        m[2] !== void 0 ? Number(m[2]) : 0,
        m[3] !== void 0 ? Number(m[3]) : 0
      ];
    }
    function compareVersions(a, b) {
      for (let i = 0; i < 3; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
      }
      return 0;
    }
    function satisfiesComparator(version, token) {
      const trimmed = token.trim();
      if (!trimmed) return true;
      const m = trimmed.match(/^(\^|~|>=|<=|>|<|=)?\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
      if (!m) return true;
      const op = m[1] || "=";
      const parts = [
        Number(m[2]),
        m[3] !== void 0 ? Number(m[3]) : 0,
        m[4] !== void 0 ? Number(m[4]) : 0
      ];
      const cmp = compareVersions(version, parts);
      switch (op) {
        case ">=":
          return cmp >= 0;
        case ">":
          return cmp > 0;
        case "<=":
          return cmp <= 0;
        case "<":
          return cmp < 0;
        case "=":
          return cmp === 0;
        case "^": {
          const upper = [parts[0] + 1, 0, 0];
          return compareVersions(version, parts) >= 0 && compareVersions(version, upper) < 0;
        }
        case "~": {
          const upper = [parts[0], parts[1] + 1, 0];
          return compareVersions(version, parts) >= 0 && compareVersions(version, upper) < 0;
        }
        default:
          return true;
      }
    }
    function satisfiesComparatorSet(version, set) {
      const tokens = set.trim().split(/\s+/).filter(Boolean);
      if (tokens.length === 0) return true;
      return tokens.every((t) => satisfiesComparator(version, t));
    }
    function satisfiesRange(versionStr, range) {
      const version = parseVersion(versionStr);
      if (!version) return false;
      const orSets = normalizeRange(range).split("||");
      return orSets.some((set) => satisfiesComparatorSet(version, set));
    }
    function isMajorOnly(versionStr) {
      return /^v?\d+$/.test(String(versionStr).trim());
    }
    function comparatorBounds(token) {
      const m = token.trim().match(/^(\^|~|>=|<=|>|<|=)?\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
      if (!m) return { lower: null, upper: null };
      const op = m[1] || "=";
      const parts = [
        Number(m[2]),
        m[3] !== void 0 ? Number(m[3]) : 0,
        m[4] !== void 0 ? Number(m[4]) : 0
      ];
      switch (op) {
        case "^":
          return { lower: parts, upper: [parts[0] + 1, 0, 0] };
        case "~":
          return { lower: parts, upper: [parts[0], parts[1] + 1, 0] };
        case ">=":
        case ">":
          return { lower: parts, upper: null };
        case "<=":
        case "<":
          return { lower: null, upper: parts };
        case "=":
        default:
          return { lower: parts, upper: parts };
      }
    }
    function setBounds(set) {
      let lower = null;
      let upper = null;
      for (const token of set.trim().split(/\s+/).filter(Boolean)) {
        const b = comparatorBounds(token);
        if (b.lower && (lower === null || compareVersions(b.lower, lower) > 0)) lower = b.lower;
        if (b.upper && (upper === null || compareVersions(b.upper, upper) < 0)) upper = b.upper;
      }
      return { lower, upper };
    }
    function rangeOverlapsMajor(range, major) {
      const majorLower = [major, 0, 0];
      const majorUpper = [major + 1, 0, 0];
      return normalizeRange(range).split("||").some((set) => {
        const { lower, upper } = setBounds(set);
        const overlapsBelow = upper === null || compareVersions(upper, majorLower) > 0;
        const overlapsAbove = lower === null || compareVersions(lower, majorUpper) < 0;
        return overlapsBelow && overlapsAbove;
      });
    }
    function ciVersionSatisfiesRange(ciVersion, range) {
      if (isMajorOnly(ciVersion)) {
        const version = parseVersion(ciVersion);
        return version ? rangeOverlapsMajor(range, version[0]) : false;
      }
      return satisfiesRange(ciVersion, range);
    }
    function extractCiNodeVersions(ciYamlText) {
      const versions = [];
      const re = /node-version:\s*['"]?([^\s'"]+)['"]?/g;
      let m;
      while (m = re.exec(ciYamlText)) {
        versions.push(m[1]);
      }
      return versions;
    }
    function readEngineNode(pkgJsonPath) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
        const engineNode = pkg.engines && pkg.engines.node;
        if (!engineNode) return null;
        return { name: pkg.name || path2.basename(path2.dirname(pkgJsonPath)), engineNode };
      } catch {
        return null;
      }
    }
    function listInstalledPackages(nodeModulesDir) {
      if (!fs.existsSync(nodeModulesDir)) return null;
      let entries;
      try {
        entries = fs.readdirSync(nodeModulesDir, { withFileTypes: true });
      } catch {
        return null;
      }
      const results = [];
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
        if (entry.name.startsWith("@")) {
          const scopeDir = path2.join(nodeModulesDir, entry.name);
          let subEntries;
          try {
            subEntries = fs.readdirSync(scopeDir, { withFileTypes: true });
          } catch {
            continue;
          }
          for (const sub of subEntries) {
            if (!sub.isDirectory()) continue;
            const info = readEngineNode(path2.join(scopeDir, sub.name, "package.json"));
            if (info) results.push(info);
          }
        } else {
          const info = readEngineNode(path2.join(nodeModulesDir, entry.name, "package.json"));
          if (info) results.push(info);
        }
      }
      return results;
    }
    function expandWorkspaces(repoRoot, patterns) {
      const dirs = [];
      for (const pattern of patterns || []) {
        if (pattern.endsWith("/*")) {
          const base = path2.join(repoRoot, ...pattern.slice(0, -2).split("/"));
          if (!fs.existsSync(base)) continue;
          let entries;
          try {
            entries = fs.readdirSync(base, { withFileTypes: true });
          } catch {
            continue;
          }
          for (const entry of entries) {
            if (entry.isDirectory()) dirs.push(path2.join(base, entry.name));
          }
        } else {
          dirs.push(path2.join(repoRoot, ...pattern.split("/")));
        }
      }
      return dirs;
    }
    function checkNodeEngines(repoRoot = process.cwd()) {
      const warnings = [];
      const errors = [];
      const ciPath = path2.join(repoRoot, ".github", "workflows", "ci.yml");
      if (!fs.existsSync(ciPath)) {
        warnings.push(`CI workflow not found at ${ciPath}; skipping node-engine check.`);
        return { ok: true, errors, warnings };
      }
      const ciText = fs.readFileSync(ciPath, "utf8");
      const ciVersionsRaw = extractCiNodeVersions(ciText);
      if (ciVersionsRaw.length === 0) {
        warnings.push(`No "node-version:" entries found in ${ciPath}; skipping node-engine check.`);
        return { ok: true, errors, warnings };
      }
      const uniqueCiVersions = [...new Set(ciVersionsRaw)];
      if (uniqueCiVersions.length > 1) {
        warnings.push(
          `CI "node-version:" values disagree with each other: ${uniqueCiVersions.join(", ")}`
        );
      }
      let pkgJson;
      try {
        pkgJson = JSON.parse(fs.readFileSync(path2.join(repoRoot, "package.json"), "utf8"));
      } catch (e) {
        errors.push(`Could not read root package.json: ${e.message}`);
        return { ok: false, errors, warnings };
      }
      const workspaceDirs = expandWorkspaces(repoRoot, pkgJson.workspaces);
      const scanDirs = [repoRoot, ...workspaceDirs];
      for (const dir of scanDirs) {
        const label = path2.relative(repoRoot, dir) || ".";
        const nodeModulesDir = path2.join(dir, "node_modules");
        const pkgs = listInstalledPackages(nodeModulesDir);
        if (pkgs === null) {
          warnings.push(`node_modules not found under ${label}; skipping (not installed).`);
          continue;
        }
        for (const pkg of pkgs) {
          for (const ciVersion of uniqueCiVersions) {
            if (!ciVersionSatisfiesRange(ciVersion, pkg.engineNode)) {
              errors.push(
                `${pkg.name} (under ${label}) declares engines.node "${pkg.engineNode}", which excludes CI-pinned Node ${ciVersion}.`
              );
            }
          }
        }
      }
      return { ok: errors.length === 0, errors, warnings };
    }
    module2.exports = { checkNodeEngines, satisfiesRange };
  }
});

// scripts/lib/engine-facts.js
var require_engine_facts = __commonJS({
  "scripts/lib/engine-facts.js"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var FORMAT_SPEC_RE = /^iNNfo_(V_(\d+)-(\d+)-(\d+))_NN\.md$/;
    function readEngineFacts(repoRoot) {
      const corePkgPath = path2.join(repoRoot, "iNNfo", "packages", "nn-core", "package.json");
      if (!fs.existsSync(corePkgPath)) {
        throw new Error(`engine facts: missing ${corePkgPath}`);
      }
      const engineVersion = JSON.parse(fs.readFileSync(corePkgPath, "utf-8")).version;
      if (!engineVersion) throw new Error(`engine facts: no version in ${corePkgPath}`);
      const specsDir = path2.join(repoRoot, "iNNfo", "specs");
      if (!fs.existsSync(specsDir)) throw new Error(`engine facts: missing ${specsDir}`);
      const formatVersions = fs.readdirSync(specsDir).map((f) => FORMAT_SPEC_RE.exec(f)).filter(Boolean).sort(
        (a, b) => Number(a[2]) - Number(b[2]) || Number(a[3]) - Number(b[3]) || Number(a[4]) - Number(b[4])
      ).map((m) => m[1]);
      if (formatVersions.length === 0) {
        throw new Error(`engine facts: no iNNfo_V_*_NN.md format specs in ${specsDir}`);
      }
      return { engineVersion, formatVersions };
    }
    function engineFacts() {
      if (typeof define_NN_ENGINE_FACTS_default !== "undefined") return define_NN_ENGINE_FACTS_default;
      return readEngineFacts(path2.resolve(__dirname, "..", ".."));
    }
    module2.exports = { readEngineFacts, engineFacts };
  }
});

// scripts/lib/skills-commands-lib-dir.js
var require_skills_commands_lib_dir = __commonJS({
  "scripts/lib/skills-commands-lib-dir.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    module2.exports = __dirname;
  }
});

// scripts/lib/skills-commands/shared.js
var require_shared = __commonJS({
  "scripts/lib/skills-commands/shared.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var os = require("os");
    var path2 = require("path");
    var http = require("http");
    var https = require("https");
    var readline = require("readline");
    var { spawnSync } = require("child_process");
    var {
      saveJsonAtomic,
      copyDirAtomic,
      replaceDirAtomic,
      extractTarball
    } = require_atomic_fs();
    var { skillTreeDigest } = require_skill_tree_digest();
    var { hashSkillDir } = require_skill_content_hash2();
    var { fetchString, downloadFile } = require_github_client();
    var { parseFocusedYaml, parseFrontmatter } = require_yaml_lite2();
    var {
      recordProvenance,
      readProvenance,
      readBlueprintManifest,
      digestTree,
      localDrift,
      localModificationRefusal,
      deleteProvenance,
      blueprintVerdict
    } = require_blueprint_provenance();
    var { satisfiesRange } = require_node_engine_check();
    var { engineFacts } = require_engine_facts();
    var LIB_DIR = require_skills_commands_lib_dir();
    function getEngineVersion() {
      return engineFacts().engineVersion;
    }
    function assertBlueprintCompatibility(blueprintName, srcPath) {
      let manifest = null;
      let manifestPath = null;
      if (fs.existsSync(srcPath)) {
        manifestPath = fs.statSync(srcPath).isDirectory() ? path2.join(srcPath, "blueprint.json") : path2.join(path2.dirname(srcPath), "blueprint.json");
        if (fs.existsSync(manifestPath)) {
          try {
            manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
          } catch (err) {
            throw new Error(`malformed blueprint.json in blueprint '${blueprintName}': ${err.message}`);
          }
        }
      }
      let specContent = null;
      if (fs.existsSync(srcPath)) {
        const specPath = fs.statSync(srcPath).isDirectory() ? path2.join(srcPath, "spec_NN.md") : srcPath;
        if (fs.existsSync(specPath) && !fs.statSync(specPath).isDirectory()) {
          try {
            specContent = fs.readFileSync(specPath, "utf-8");
          } catch {
          }
        }
      }
      let fm = null;
      if (specContent) {
        try {
          fm = parseFocusedYaml(parseFrontmatter(specContent));
        } catch {
        }
      }
      if (manifest && manifest.requires !== void 0) {
        const requires = manifest.requires;
        if (!requires || typeof requires !== "object" || typeof requires.engine !== "string" || !requires.engine.trim()) {
          throw new Error(
            `malformed requires in blueprint.json of blueprint '${blueprintName}': expected { "engine": "<range>" }, got ${JSON.stringify(requires)}.`
          );
        }
        const engineRange = requires.engine.trim();
        const currentEngine = getEngineVersion();
        if (!satisfiesRange(currentEngine, engineRange)) {
          throw new Error(
            `refusing to install blueprint '${blueprintName}': incompatible engine. Blueprint requires engine '${engineRange}', but current engine is ${currentEngine}. Upgrade engine to install.`
          );
        }
      }
      const formatVersion = manifest?.format_version ?? fm?.format_version ?? fm?.spec_version;
      if (formatVersion) {
        const norm = String(formatVersion).trim();
        const supported = engineFacts().formatVersions;
        if (!supported.includes(norm)) {
          throw new Error(
            `refusing to install blueprint '${blueprintName}': unsupported format_version '${norm}'. Supported versions are: ${supported.join(", ")}.`
          );
        }
      }
    }
    var DEFAULT_MANIFEST_URL = "https://cognnitive.com/use/manifest.md";
    var FALLBACK_MANIFEST_URL = "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/docs/use/manifest.md";
    var DEFAULT_SKILLS_DIR = path2.join(os.homedir(), ".agents", "skills");
    var DEFAULT_BLUEPRINTS_DIR = path2.join(os.homedir(), ".agents", "bluepriNNts");
    var DEFAULT_MCP_DIR = path2.join(os.homedir(), ".agents", "mcp");
    var DEFAULT_CONSOLE_DIR = path2.join(os.homedir(), ".agents", "console");
    var DEFAULT_STATE_FILE = path2.join(os.homedir(), ".agents", "bootstrap-state.json");
    function getManifestUrl() {
      return process.env.SM_MANIFEST_URL || DEFAULT_MANIFEST_URL;
    }
    async function fetchManifestString() {
      const primaryUrl = getManifestUrl();
      try {
        return await fetchString(primaryUrl);
      } catch (err) {
        if (!process.env.SM_MANIFEST_URL && primaryUrl !== FALLBACK_MANIFEST_URL) {
          try {
            return await fetchString(FALLBACK_MANIFEST_URL);
          } catch (fallbackErr) {
            throw new Error(
              `Failed to fetch manifest from ${primaryUrl} (${err.message}) and fallback ${FALLBACK_MANIFEST_URL} (${fallbackErr.message})`
            );
          }
        }
        throw err;
      }
    }
    function requestFor(url) {
      return url.startsWith("https:") ? https.request : http.request;
    }
    function emptyState() {
      return {
        manifest: getManifestUrl(),
        skills: {},
        blueprints: {},
        mcp: {},
        console: {},
        projections: {},
        cli: {}
      };
    }
    function loadState(file) {
      if (!fs.existsSync(file)) return emptyState();
      const raw = fs.readFileSync(file, "utf-8").replace(/^\uFEFF/, "");
      let data;
      try {
        data = JSON.parse(raw);
      } catch (err) {
        const copy = `${file}.corrupt-${(/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-")}`;
        fs.copyFileSync(file, copy);
        throw new Error(
          `State file ${file} is not valid JSON (${err.message}). A copy was saved to ${copy}. Fix or delete the state file, then run the command again.`
        );
      }
      return {
        manifest: data.manifest || getManifestUrl(),
        skills: data.skills || {},
        blueprints: data.blueprints || {},
        mcp: data.mcp || {},
        console: data.console || {},
        projections: data.projections || {},
        cli: data.cli || {}
      };
    }
    function saveState(file, state) {
      saveJsonAtomic(file, state, 2);
    }
    function runTar(args, cwd) {
      return spawnSync("tar", args, { cwd, encoding: "utf-8" });
    }
    function findRepoRoot(extractDir) {
      const dirs = fs.readdirSync(extractDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
      if (dirs.length !== 1) {
        throw new Error(`unexpected tarball layout: expected one root directory, found ${dirs.length}`);
      }
      return path2.join(extractDir, dirs[0]);
    }
    var tarballCacheDir = null;
    var tarballCache = /* @__PURE__ */ new Map();
    function getTarballCacheDir() {
      if (!tarballCacheDir) {
        tarballCacheDir = fs.mkdtempSync(path2.join(os.tmpdir(), "actioNN-tarballs-"));
        const dir = tarballCacheDir;
        process.once("exit", () => {
          try {
            fs.rmSync(dir, { recursive: true, force: true });
          } catch (_) {
          }
        });
      }
      return tarballCacheDir;
    }
    function resetTarballCache() {
      tarballCache.clear();
      if (tarballCacheDir) {
        try {
          fs.rmSync(tarballCacheDir, { recursive: true, force: true });
        } catch (_) {
        }
        tarballCacheDir = null;
      }
    }
    async function fetchRepoCommitTarball(item) {
      const key = `${item.repo}@${item.commit}`;
      if (tarballCache.has(key)) return tarballCache.get(key);
      const promise = (async () => {
        const dir = getTarballCacheDir();
        const safe = key.replace(/[^a-zA-Z0-9@._-]/g, "_");
        const tarball = path2.join(dir, `${safe}.tar.gz`);
        const url = `https://codeload.github.com/${item.repo}/tar.gz/${item.commit}`;
        await downloadFile(url, tarball);
        return tarball;
      })();
      tarballCache.set(key, promise);
      promise.catch(() => tarballCache.delete(key));
      return promise;
    }
    function ensureSkillNodeModules(skillDir) {
      if (process.env.SM_SKIP_NPM_INSTALL === "1") return;
      const pkgPath = path2.join(skillDir, "package.json");
      if (!fs.existsSync(pkgPath)) return;
      let pkg;
      try {
        pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      } catch (_) {
        return;
      }
      const deps = Object.keys(pkg.dependencies || {});
      const nodeModulesDir = path2.join(skillDir, "node_modules");
      const needsInstall = deps.length > 0 && (!fs.existsSync(nodeModulesDir) || deps.some((d) => !fs.existsSync(path2.join(nodeModulesDir, d))));
      if (!needsInstall) return;
      try {
        spawnSync("npm", ["install", "--omit=dev", "--no-audit", "--no-fund"], {
          cwd: skillDir,
          encoding: "utf-8",
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
          shell: true,
          timeout: 6e4,
          env: { ...process.env, CI: "1" }
        });
      } catch (_) {
      }
    }
    async function installSkillAtCommit(skill, skillsDir, state) {
      const tmpRoot = fs.mkdtempSync(path2.join(os.tmpdir(), "actioNN-skills-"));
      try {
        const tarball = await fetchRepoCommitTarball(skill);
        const extractDir = path2.join(tmpRoot, "x");
        extractTarball(tarball, extractDir);
        const repoRoot = findRepoRoot(extractDir);
        const src = path2.join(repoRoot, skill.path);
        if (!fs.existsSync(src)) {
          throw new Error(`path ${skill.path} not found in ${skill.repo} at ${skill.commit}`);
        }
        if (skill.sha256) {
          const actual = skillTreeDigest(src);
          if (actual !== String(skill.sha256)) {
            throw new Error(
              `integrity mismatch for ${skill.name}: expected sha256 ${skill.sha256}, got ${actual}`
            );
          }
        }
        const dest = path2.join(skillsDir, skill.name);
        fs.mkdirSync(skillsDir, { recursive: true });
        const existingNodeModules = path2.join(dest, "node_modules");
        const tempNodeModules = path2.join(tmpRoot, "saved_node_modules");
        let hasExistingNodeModules = false;
        if (fs.existsSync(existingNodeModules)) {
          try {
            fs.renameSync(existingNodeModules, tempNodeModules);
            hasExistingNodeModules = true;
          } catch (_) {
          }
        }
        if (fs.existsSync(dest)) {
          replaceDirAtomic(src, dest);
        } else {
          copyDirAtomic(src, dest);
        }
        if (hasExistingNodeModules && !fs.existsSync(path2.join(dest, "node_modules"))) {
          try {
            fs.renameSync(tempNodeModules, path2.join(dest, "node_modules"));
          } catch (_) {
          }
        }
        ensureSkillNodeModules(dest);
        state.skills[skill.name] = {
          commit: skill.commit,
          version: skill.version,
          updated_at: (/* @__PURE__ */ new Date()).toISOString(),
          files: hashSkillDir(dest)
        };
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    }
    function readDependsOn(skillText) {
      try {
        const fm = parseFocusedYaml(parseFrontmatter(skillText));
        return fm.depends_on || null;
      } catch (_) {
        return null;
      }
    }
    var DEPENDS_ON_KEYS = /* @__PURE__ */ new Set(["cli", "env", "binaries", "node", "optional_mcp"]);
    function validateDependsOn(dependsOn, pkg) {
      const errors = [];
      if (dependsOn == null) return errors;
      if (typeof dependsOn !== "object" || Array.isArray(dependsOn))
        return ["depends_on must be a mapping"];
      for (const key of Object.keys(dependsOn)) {
        if (!DEPENDS_ON_KEYS.has(key)) errors.push(`unknown depends_on key: ${key}`);
      }
      const deps = pkg && pkg.dependencies || {};
      for (const entry of dependsOn.cli || []) {
        if (!entry || !entry.name) {
          errors.push("cli entry missing name");
          continue;
        }
        if (Object.prototype.hasOwnProperty.call(entry, "version")) {
          errors.push(`cli '${entry.name}': version belongs in package.json only`);
        }
        const pinned = deps[entry.name];
        if (pinned === void 0) {
          errors.push(`cli '${entry.name}' is not in package.json dependencies`);
        } else if (!/^\d+\.\d+\.\d+([-+].*)?$/.test(String(pinned))) {
          errors.push(`cli '${entry.name}' must be pinned exactly in package.json (got '${pinned}')`);
        }
      }
      return errors;
    }
    function recordCliDeliveredSkills(dependsOn, skillDir, skillName, state) {
      const cliEntries = dependsOn && dependsOn.cli || [];
      const timeoutMs = Number(process.env.SM_CLI_SKILLS_TIMEOUT_MS) || 15e3;
      for (const item of cliEntries) {
        if (!item || !item.name || !item.agent_skills) continue;
        const binPosix = path2.join(skillDir, "node_modules", ".bin", item.name);
        const binWin = `${binPosix}.cmd`;
        const runOpts = {
          cwd: skillDir,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
          shell: false,
          timeout: timeoutMs,
          killSignal: "SIGTERM",
          env: {
            ...process.env,
            CI: "1",
            NONINTERACTIVE: "1",
            npm_config_yes: "true"
          }
        };
        if (process.platform === "win32" && fs.existsSync(binWin)) {
          try {
            spawnSync(
              process.env.ComSpec || "cmd.exe",
              ["/d", "/c", binWin, "skills", "update"],
              runOpts
            );
          } catch (_) {
          }
        } else if (fs.existsSync(binPosix)) {
          try {
            spawnSync(binPosix, ["skills", "update"], runOpts);
          } catch (_) {
          }
        }
        let version;
        try {
          version = JSON.parse(
            fs.readFileSync(path2.join(skillDir, "node_modules", item.name, "package.json"), "utf8")
          ).version;
        } catch (_) {
          version = void 0;
        }
        state.cli = state.cli || {};
        state.cli[item.name] = {
          version,
          source_skill: skillName,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        };
      }
    }
    function installEmbeddedSkills(pkgDir, skillsDir, template, state) {
      const embeddedRoot = path2.join(pkgDir, "skills");
      if (!fs.existsSync(embeddedRoot)) return [];
      const names = [];
      try {
        for (const entry of fs.readdirSync(embeddedRoot, { withFileTypes: true })) {
          if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name === "node_modules")
            continue;
          const src = path2.join(embeddedRoot, entry.name);
          const skillFile = path2.join(src, "SKILL.md");
          if (!fs.existsSync(skillFile)) continue;
          const dest = path2.join(skillsDir, entry.name);
          fs.mkdirSync(skillsDir, { recursive: true });
          if (fs.existsSync(dest)) replaceDirAtomic(src, dest);
          else copyDirAtomic(src, dest);
          const skillText = fs.readFileSync(skillFile, "utf8");
          const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(skillText);
          const versionMatch = frontmatter && /^version:\s*["']?([^"'\r\n]+?)["']?\s*$/m.exec(frontmatter[1]);
          ensureSkillNodeModules(dest);
          recordCliDeliveredSkills(readDependsOn(skillText), dest, entry.name, state);
          state.skills[entry.name] = {
            commit: template.commit,
            version: versionMatch ? versionMatch[1] : void 0,
            source_blueprint: template.name,
            updated_at: (/* @__PURE__ */ new Date()).toISOString(),
            files: hashSkillDir(dest)
          };
          names.push(entry.name);
        }
      } catch (err) {
        err.projectedSkills = names;
        throw err;
      }
      return names;
    }
    async function installBlueprintAtCommit(template, blueprintsDir, state, skillsDir, options = {}) {
      const isMdFile = template.path.endsWith(".md") || template.path.endsWith(".markdown");
      const fileName = template.name.endsWith(".md") ? template.name : `${template.name}.md`;
      const flatDestPath = path2.join(blueprintsDir, fileName);
      const pkgDestPath = path2.join(blueprintsDir, template.name);
      fs.mkdirSync(blueprintsDir, { recursive: true });
      let recordedPath = isMdFile ? flatDestPath : pkgDestPath;
      const pkgExistedBefore = fs.existsSync(pkgDestPath);
      if (pkgExistedBefore && fs.existsSync(pkgDestPath)) {
        const prov = readProvenance(blueprintsDir, template.name);
        const drift = prov.ok ? localDrift(pkgDestPath, prov.entry && prov.entry.digests, prov.entry && prov.entry.version) : null;
        if (drift) {
          const refusal = localModificationRefusal(template.name, drift);
          if (options.force !== true) throw new Error(refusal);
          console.log(`  replacing ${template.name}: ${drift.detail}`);
        }
      }
      const tmpRoot = fs.mkdtempSync(path2.join(os.tmpdir(), "actioNN-blueprints-"));
      try {
        const tarball = await fetchRepoCommitTarball(template);
        const extractDir = path2.join(tmpRoot, "x");
        extractTarball(tarball, extractDir);
        const repoRoot = findRepoRoot(extractDir);
        const src = path2.join(repoRoot, template.path);
        if (!fs.existsSync(src)) {
          throw new Error(
            `template path ${template.path} not found in ${template.repo} at ${template.commit}`
          );
        }
        assertBlueprintCompatibility(template.name, src);
        if (fs.statSync(src).isDirectory()) {
          if (fs.existsSync(pkgDestPath)) replaceDirAtomic(src, pkgDestPath);
          else copyDirAtomic(src, pkgDestPath);
          recordedPath = pkgDestPath;
        } else {
          const srcParentDir = path2.dirname(src);
          const hasPackageSubdirs = fs.existsSync(path2.join(srcParentDir, "procedures")) || fs.existsSync(path2.join(srcParentDir, "assets")) || path2.basename(srcParentDir).toLowerCase() === template.name.toLowerCase();
          if (hasPackageSubdirs) {
            if (fs.existsSync(pkgDestPath)) replaceDirAtomic(srcParentDir, pkgDestPath);
            else copyDirAtomic(srcParentDir, pkgDestPath);
            recordedPath = pkgDestPath;
          } else {
            fs.copyFileSync(src, flatDestPath);
            recordedPath = flatDestPath;
          }
        }
      } catch (err) {
        if (path2.basename(template.path) === "spec_NN.md") throw err;
        if (isMdFile) {
          const rawUrl = `https://raw.githubusercontent.com/${template.repo}/${template.commit}/${template.path}`;
          const tmpFlat = path2.join(tmpRoot, "flat.md");
          await downloadFile(rawUrl, tmpFlat);
          assertBlueprintCompatibility(template.name, tmpFlat);
          fs.copyFileSync(tmpFlat, flatDestPath);
          recordedPath = flatDestPath;
        } else {
          throw err;
        }
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
      const installedDir = recordedPath === pkgDestPath ? pkgDestPath : null;
      const shipped = installedDir ? readBlueprintManifest(installedDir) : { ok: false, value: null };
      const isSha = /^[0-9a-f]{40}$/i.test(String(template.commit || ""));
      recordProvenance(blueprintsDir, template.name, {
        version: shipped.ok && shipped.value.version || template.version || null,
        tag: isSha ? template.tag || template.ref || null : template.commit || null,
        commit: isSha ? template.commit : null,
        distribution_url: shipped.ok ? shipped.value.distribution_url : null,
        digests: installedDir ? digestTree(installedDir) : {}
      });
      let projected = [];
      if (skillsDir && recordedPath === pkgDestPath) {
        try {
          projected = installEmbeddedSkills(pkgDestPath, skillsDir, template, state);
        } catch (err) {
          if (!pkgExistedBefore) {
            fs.rmSync(pkgDestPath, { recursive: true, force: true });
            deleteProvenance(blueprintsDir, template.name);
          }
          throw err;
        }
      }
      state.blueprints[template.name] = {
        commit: template.commit,
        version: template.version,
        path: recordedPath,
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      return projected;
    }
    function readBundleVersion(bundlePath) {
      let fd;
      try {
        fd = fs.openSync(bundlePath, "r");
        const head = Buffer.alloc(2048);
        const read = fs.readSync(fd, head, 0, head.length, 0);
        const match = /^\s*\*\s*Version:\s*(\S+)\s*$/m.exec(head.subarray(0, read).toString("utf8"));
        return match ? match[1] : null;
      } catch {
        return null;
      } finally {
        if (fd !== void 0) fs.closeSync(fd);
      }
    }
    function mcpRestartNotice(id, from, to, bundlePath) {
      if (!from || !to || from === to) return null;
      return `  ! ${id} ${from} -> ${to} (${bundlePath})
    Reload: running ${id} servers that support reload switch to the new build on their next call; a client that answers RESTART_REQUIRED needs a restart.`;
    }
    async function installMcpAtCommit(mcp, mcpDir, state) {
      fs.mkdirSync(mcpDir, { recursive: true });
      const bundleDest = path2.join(mcpDir, `${mcp.name}.bundle.js`);
      const before = readBundleVersion(bundleDest);
      await downloadFile(mcp.url, bundleDest);
      if (fs.existsSync(bundleDest)) {
        const bundleContent = fs.readFileSync(bundleDest, "utf-8");
        const chunkMatches = [...bundleContent.matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)].map(
          (m) => m[1]
        );
        const baseUrl = mcp.url.substring(0, mcp.url.lastIndexOf("/"));
        for (const chunkFile of chunkMatches) {
          const chunkDest = path2.join(mcpDir, chunkFile);
          const chunkUrl = `${baseUrl}/${chunkFile}`;
          try {
            await downloadFile(chunkUrl, chunkDest);
          } catch (err) {
          }
        }
      }
      if (!state.mcp) state.mcp = {};
      state.mcp[mcp.name] = {
        commit: mcp.commit,
        version: mcp.version,
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      const notice = mcpRestartNotice(mcp.name, before, readBundleVersion(bundleDest), bundleDest);
      if (notice) console.log(notice);
      return notice;
    }
    async function installConsoleAssetAtCommit(asset, consoleDir, state) {
      fs.mkdirSync(consoleDir, { recursive: true });
      const fileName = path2.basename(asset.file || asset.url);
      const dest = path2.join(consoleDir, fileName);
      const url = asset.url || `https://raw.githubusercontent.com/${asset.repo}/${asset.commit}/${asset.file}`;
      await downloadFile(url, dest);
      if (!state.console) state.console = {};
      state.console[fileName] = {
        commit: asset.commit,
        version: asset.version,
        path: dest,
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      };
    }
    function promptChoice(promptText) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      return new Promise((resolve) => {
        rl.question(promptText, (answer) => {
          rl.close();
          resolve(answer.trim().toLowerCase());
        });
      });
    }
    function isConsent(answer) {
      return ["a", "y", "yes"].includes(answer);
    }
    async function consentOrAbort(label, names, menu, yes) {
      if (names.length === 0) return false;
      if (yes) return true;
      if (!process.stdin.isTTY) {
        console.log(`needs decision: ${label}: ${names.join(", ")}`);
        process.exit(2);
      }
      console.log(menu);
      const choice = await promptChoice("> ");
      if (!isConsent(choice)) {
        console.log("Aborted. No changes applied.");
        return false;
      }
      return true;
    }
    async function collectBlueprintVerdicts(blueprintsDir, names) {
      const verdicts = /* @__PURE__ */ new Map();
      for (const name of new Set([...names].filter(Boolean))) {
        const installedDir = path2.join(blueprintsDir, name);
        if (!fs.existsSync(installedDir) || !fs.statSync(installedDir).isDirectory()) continue;
        verdicts.set(name, await blueprintVerdict({ blueprintsDir, installedDir, name }));
      }
      return verdicts;
    }
    var DEFAULT_BLUEPRINT_REPO = "cogNNitive/cogNNitive-web";
    var DEFAULT_CATALOG_PATH = path2.join(
      LIB_DIR,
      "..",
      "..",
      "iNNfo",
      "specs",
      "bluepriNNts",
      "catalog.json"
    );
    var DEFAULT_CATALOG_URL = "https://cognnitive.com/innfo/blueprints/catalog.json";
    var FALLBACK_CATALOG_URL = "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/catalog.json";
    var isUrl = (value) => /^https?:\/\//i.test(String(value));
    async function readCatalog(source) {
      const raw = isUrl(source) ? await fetchString(source) : fs.readFileSync(source, "utf-8");
      return JSON.parse(raw);
    }
    async function loadBlueprintCatalog(override) {
      const explicit = override || process.env.COGNNITIVE_CATALOG || process.env.SM_CATALOG;
      if (explicit) return readCatalog(explicit);
      if (fs.existsSync(DEFAULT_CATALOG_PATH)) return readCatalog(DEFAULT_CATALOG_PATH);
      try {
        return await readCatalog(DEFAULT_CATALOG_URL);
      } catch (primaryErr) {
        try {
          return await readCatalog(FALLBACK_CATALOG_URL);
        } catch (fallbackErr) {
          throw new Error(
            `blueprint catalog unreachable: ${DEFAULT_CATALOG_URL} (${primaryErr.message}); fallback ${FALLBACK_CATALOG_URL} (${fallbackErr.message})`
          );
        }
      }
    }
    function findCatalogEntry(catalog, name) {
      if (!catalog) return null;
      const wanted = String(name).toLowerCase();
      for (const [key, entry] of Object.entries(catalog.blueprints || {})) {
        if (key.toLowerCase() === wanted) return entry;
        if (entry && entry.name && String(entry.name).toLowerCase() === wanted) return entry;
      }
      return null;
    }
    function blueprintInstallCommand(name) {
      return `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js install --blueprint ${name} --yes`;
    }
    function blueprintPresent(blueprintsDir, name) {
      const fileName = name.endsWith(".md") ? name : `${name}.md`;
      return fs.existsSync(path2.join(blueprintsDir, name)) || fs.existsSync(path2.join(blueprintsDir, fileName));
    }
    function untrackedInstalledBlueprints(blueprintsDir, state, manifestNames) {
      const trackedPaths = Object.values(state.blueprints || {}).map((entry) => entry && entry.path ? path2.basename(String(entry.path)) : null).filter(Boolean);
      const known = new Set(
        [...manifestNames, ...Object.keys(state.blueprints || {}), ...trackedPaths].map(
          (n) => String(n).toLowerCase()
        )
      );
      let entries;
      try {
        entries = fs.readdirSync(blueprintsDir, { withFileTypes: true });
      } catch (_) {
        return [];
      }
      const found = [];
      for (const entry of entries) {
        const lower = entry.name.toLowerCase();
        if (known.has(lower)) continue;
        if (entry.isFile() && lower.endsWith(".md")) {
          if (known.has(lower.slice(0, -3))) continue;
          found.push({ name: entry.name, declared: null, version: null, kind: "file" });
          continue;
        }
        if (!entry.isDirectory()) continue;
        let text;
        try {
          text = fs.readFileSync(path2.join(blueprintsDir, entry.name, "spec_NN.md"), "utf-8");
        } catch (_) {
          continue;
        }
        const field = (key) => {
          const m = new RegExp(`^${key}:\\s*["']?([^"'\\r\\n]+?)["']?\\s*$`, "m").exec(text);
          return m ? m[1] : null;
        };
        found.push({
          name: entry.name,
          declared: field("blueprint_name"),
          version: field("blueprint_version"),
          kind: "dir"
        });
      }
      return found.sort((a, b) => a.name.localeCompare(b.name));
    }
    module2.exports = {
      getManifestUrl,
      DEFAULT_MANIFEST_URL,
      FALLBACK_MANIFEST_URL,
      DEFAULT_SKILLS_DIR,
      DEFAULT_BLUEPRINTS_DIR,
      DEFAULT_MCP_DIR,
      DEFAULT_CONSOLE_DIR,
      DEFAULT_STATE_FILE,
      requestFor,
      emptyState,
      loadState,
      saveState,
      runTar,
      findRepoRoot,
      fetchRepoCommitTarball,
      resetTarballCache,
      installSkillAtCommit,
      installBlueprintAtCommit,
      assertBlueprintCompatibility,
      getEngineVersion,
      installEmbeddedSkills,
      ensureSkillNodeModules,
      recordCliDeliveredSkills,
      readDependsOn,
      validateDependsOn,
      installMcpAtCommit,
      mcpRestartNotice,
      installConsoleAssetAtCommit,
      promptChoice,
      isConsent,
      consentOrAbort,
      loadBlueprintCatalog,
      findCatalogEntry,
      untrackedInstalledBlueprints,
      blueprintInstallCommand,
      DEFAULT_BLUEPRINT_REPO,
      DEFAULT_CATALOG_PATH,
      fetchManifestString,
      collectBlueprintVerdicts,
      blueprintPresent,
      DEFAULT_CATALOG_URL,
      isUrl
    };
  }
});

// scripts/lib/skills-commands/status.js
var require_status = __commonJS({
  "scripts/lib/skills-commands/status.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var { diffSkillDir } = require_skill_content_hash2();
    var { fetchJson } = require_github_client();
    var { parseManifest } = require_yaml_parser();
    var { readProvenance } = require_blueprint_provenance();
    var {
      DEFAULT_MCP_DIR,
      DEFAULT_CONSOLE_DIR,
      fetchManifestString,
      loadState,
      collectBlueprintVerdicts,
      loadBlueprintCatalog,
      findCatalogEntry,
      blueprintPresent,
      untrackedInstalledBlueprints
    } = require_shared();
    async function fetchCompareSummary(item, installedCommit) {
      if (!installedCommit) return "(no installed commit recorded)";
      try {
        const url = `https://api.github.com/repos/${item.repo}/compare/${installedCommit}...${item.commit}`;
        const data = await fetchJson(url);
        const prefix = item.path + "/";
        const files = (data.files || []).filter(
          (f) => f.filename && (f.filename.startsWith(prefix) || f.filename === item.path)
        );
        if (files.length === 0) return `0 files changed under ${item.path}`;
        const first = files.slice(0, 3).map((f) => f.filename);
        const more = files.length > 3 ? ` (+${files.length - 3} more)` : "";
        return `${files.length} files changed: ${first.join(", ")}${more}`;
      } catch (err) {
        return "(diff preview unavailable)";
      }
    }
    function statusRef(value) {
      if (!value) return "-";
      const text = String(value);
      return /^[0-9a-f]{40}$/i.test(text) ? text.slice(0, 7) : text;
    }
    function printStatusTable(rows) {
      const headers = ["Type", "Name", "Pinned", "Installed", "Status"];
      const cells = [headers, ...rows.map((r) => [r.type, r.name, r.pinned, r.installed, r.status])];
      const widths = headers.map((_, ci) => Math.max(...cells.map((r) => r[ci].length)));
      const format = (r) => r.map((c, ci) => c.padEnd(widths[ci])).join(" | ");
      console.log(format(headers));
      console.log(headers.map((_, ci) => "-".repeat(widths[ci])).join(" | "));
      for (const row of rows)
        console.log(format([row.type, row.name, row.pinned, row.installed, row.status]));
    }
    async function cmdStatus(args) {
      const manifestRaw = await fetchManifestString();
      const { skills, blueprints, consoleAssets, mcp } = parseManifest(manifestRaw);
      const state = loadState(args.stateFile);
      const mcpDir = args.mcpDir || DEFAULT_MCP_DIR;
      const rows = [];
      const outdatedSkills = [];
      const outdatedBlueprints = [];
      const outdatedConsoleAssets = [];
      const outdatedMcp = [];
      const modifiedSkills = [];
      const blueprintDetails = [];
      const manifestNames = new Set(blueprints.map((t) => t.name));
      const untracked = untrackedInstalledBlueprints(args.blueprintsDir, state, manifestNames);
      const verdicts = await collectBlueprintVerdicts(args.blueprintsDir, [
        ...manifestNames,
        ...Object.keys(state.blueprints || {}),
        ...untracked.map((item) => item.name)
      ]);
      for (const skill of skills) {
        const dirPresent = fs.existsSync(path2.join(args.skillsDir, skill.name));
        const entry = state.skills[skill.name];
        let status;
        if (dirPresent) {
          if (!entry) status = "untracked";
          else if (entry.commit === skill.commit) status = "up-to-date";
          else status = "outdated";
        } else {
          status = entry ? "dir-missing" : "missing";
        }
        let modified = false;
        if (dirPresent && entry && entry.files) {
          try {
            modified = diffSkillDir(path2.join(args.skillsDir, skill.name), entry.files).modified;
          } catch (_) {
            modified = false;
          }
        }
        if (modified && status === "up-to-date") status = "modified locally";
        rows.push({
          type: "skill",
          name: skill.name,
          pinned: statusRef(skill.commit),
          installed: statusRef(entry && entry.commit),
          status
        });
        if (status === "outdated") outdatedSkills.push(skill);
        if (modified) modifiedSkills.push(skill.name);
      }
      for (const template of blueprints) {
        const fileName = template.name.endsWith(".md") ? template.name : `${template.name}.md`;
        const pathPresent = fs.existsSync(path2.join(args.blueprintsDir, fileName)) || fs.existsSync(path2.join(args.blueprintsDir, template.name));
        const entry = state.blueprints[template.name];
        const verdict = verdicts.get(template.name);
        let status;
        if (!pathPresent) {
          status = entry ? "file-missing" : "missing";
        } else if (verdict && verdict.recorded) {
          status = verdict.status;
        } else if (!entry) {
          status = "untracked";
        } else {
          status = entry.commit === template.commit ? "up-to-date" : "outdated";
        }
        rows.push({
          type: "template",
          name: template.name,
          pinned: verdict && verdict.published ? verdict.published : statusRef(template.commit),
          installed: verdict && verdict.installed ? verdict.installed : statusRef(entry && entry.commit),
          status
        });
        if (status === "outdated" || status === "update-available") outdatedBlueprints.push(template);
        if (verdict && verdict.detail && verdict.recorded)
          blueprintDetails.push(`${template.name}: ${verdict.detail}`);
      }
      for (const server of mcp || []) {
        const bundleName = `${server.name}.bundle.js`;
        const bundlePath = path2.join(mcpDir, bundleName);
        const pathPresent = fs.existsSync(bundlePath);
        const entry = state.mcp ? state.mcp[server.name] : null;
        let status;
        if (pathPresent) {
          if (!entry) status = "untracked";
          else if (entry.commit === server.commit) status = "up-to-date";
          else status = "outdated";
        } else {
          status = entry ? "bundle-missing" : "missing";
        }
        rows.push({
          type: "mcp",
          name: server.name,
          pinned: statusRef(server.commit),
          installed: statusRef(entry && entry.commit),
          status
        });
        if (status === "outdated") outdatedMcp.push(server);
      }
      const consoleDir = args.consoleDir || DEFAULT_CONSOLE_DIR;
      for (const asset of consoleAssets || []) {
        const fileName = path2.basename(asset.file || asset.url);
        const pathPresent = fs.existsSync(path2.join(consoleDir, fileName));
        const entry = state.console ? state.console[fileName] : null;
        let status;
        if (pathPresent) {
          if (!entry) status = "untracked";
          else if (entry.commit === asset.commit) status = "up-to-date";
          else status = "outdated";
        } else {
          status = entry ? "file-missing" : "missing";
        }
        rows.push({
          type: "console",
          name: fileName,
          pinned: statusRef(asset.commit),
          installed: statusRef(entry && entry.commit),
          status
        });
        if (status === "outdated") outdatedConsoleAssets.push(asset);
      }
      let catalog = null;
      try {
        catalog = await loadBlueprintCatalog(args.catalogPath);
      } catch (_) {
        catalog = null;
      }
      for (const [name, entry] of Object.entries(state.blueprints || {})) {
        if (manifestNames.has(name)) continue;
        if (!blueprintPresent(args.blueprintsDir, name)) continue;
        const verdict = verdicts.get(name);
        const catalogEntry = findCatalogEntry(catalog, name);
        const status = installedBlueprintStatus(verdict, catalogEntry, catalog);
        rows.push({
          type: "catalog",
          name,
          pinned: verdict && verdict.published ? verdict.published : statusRef(catalogEntry && catalogEntry.release_tag),
          installed: verdict && verdict.installed ? verdict.installed : statusRef(entry && entry.commit),
          status
        });
        if (verdict && verdict.detail) blueprintDetails.push(`${name}: ${verdict.detail}`);
      }
      for (const item of untracked) {
        const { name, version } = item;
        const verdict = verdicts.get(name);
        const catalogEntry = item.kind === "dir" ? findCatalogEntry(catalog, name) : null;
        const provenance = item.kind === "dir" ? readProvenance(args.blueprintsDir, name) : { entry: null };
        const offChannelLabel = offChannelStatus(provenance.entry && provenance.entry.source);
        const viaUrl = Boolean(provenance.entry && provenance.entry.source === "url");
        const status = offChannelLabel || installedBlueprintStatus(verdict, catalogEntry, catalog) + (viaUrl ? " (installed from URL, unofficial)" : "");
        rows.push({
          type: "catalog",
          name: untrackedDisplayName(item),
          pinned: verdict && verdict.published ? verdict.published : catalogEntry && catalogEntry.adopted ? String(catalogEntry.adopted) : "-",
          installed: verdict && verdict.installed ? verdict.installed : version || "-",
          status
        });
        if (verdict && verdict.detail && !offChannelLabel)
          blueprintDetails.push(`${untrackedDisplayName(item)}: ${verdict.detail}`);
      }
      printStatusTable(rows);
      if (blueprintDetails.length > 0) {
        console.log("\nbluepriNNt provenance:");
        for (const line of blueprintDetails) console.log(`  ${line}`);
      }
      const retired = rows.filter((r) => r.type === "catalog" && r.status === "retired");
      if (retired.length > 0) {
        console.log(
          `
${retired.length} installed bluepriNNt(s) are not in the catalog (retired). No update will ever touch them; nothing deletes them either. Remove them by hand from ${args.blueprintsDir} if no domaiNN uses them: ${retired.map((r) => r.name).join(", ")}`
        );
        process.exitCode = 1;
      }
      if (!catalog) {
        console.log(
          "\nThe bluepriNNt catalog could not be read, so catalog bluepriNNts were not compared (catalog-unavailable). Re-run status when the catalog is reachable."
        );
      }
      if (outdatedSkills.length > 0 || outdatedBlueprints.length > 0 || outdatedConsoleAssets.length > 0 || outdatedMcp.length > 0) {
        console.log("\nDiff previews for outdated items:");
        for (const skill of outdatedSkills) {
          const installed = state.skills[skill.name].commit;
          console.log(`  skill ${skill.name}: ${await fetchCompareSummary(skill, installed)}`);
          console.log(`    repair: update ${skill.name}`);
        }
        for (const template of outdatedBlueprints) {
          const installed = state.blueprints[template.name];
          const summary = await fetchCompareSummary(template, installed && installed.commit);
          console.log(`  template ${template.name}: ${summary}`);
          console.log(`    repair: update --blueprint ${template.name}`);
        }
        for (const asset of outdatedConsoleAssets) {
          const name = path2.basename(asset.file || asset.url);
          console.log(`  console ${name}: pinned ${statusRef(asset.commit)}`);
          console.log(`    repair: update ${name}`);
        }
        for (const server of outdatedMcp) {
          console.log(`  mcp ${server.name}: pinned ${statusRef(server.commit)}`);
          console.log(`    repair: update ${server.name}`);
        }
      }
      if (modifiedSkills.length > 0) {
        console.log(
          `
modified locally (hand-edited copy, version unchanged): ${modifiedSkills.join(", ")}`
        );
      }
    }
    function unmatchedCatalogStatus(catalog) {
      return catalog ? "retired" : "catalog-unavailable";
    }
    function installedBlueprintStatus(verdict, catalogEntry, catalog) {
      if (verdict && verdict.recorded) {
        if (verdict.status !== "no-versions" || catalogEntry) return verdict.status;
        return unmatchedCatalogStatus(catalog);
      }
      return catalogEntry ? "unknown" : unmatchedCatalogStatus(catalog);
    }
    function offChannelStatus(source) {
      if (source === "file") return "installed from file, no update source";
      return null;
    }
    function untrackedDisplayName(item) {
      if (!item.declared || item.declared.toLowerCase() === item.name.toLowerCase()) return item.name;
      return `${item.name} (declares ${item.declared})`;
    }
    module2.exports = {
      statusRef,
      fetchCompareSummary,
      printStatusTable,
      cmdStatus,
      unmatchedCatalogStatus
    };
  }
});

// scripts/lib/mcp-config-adapter.js
var require_mcp_config_adapter = __commonJS({
  "scripts/lib/mcp-config-adapter.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var os = require("os");
    var { saveJsonAtomic } = require_atomic_fs();
    function readJsonClean(filePath) {
      const content = fs.readFileSync(filePath, "utf-8").replace(/^\uFEFF/, "");
      return JSON.parse(content);
    }
    function writeJsonClean(filePath, data, indent = 2) {
      saveJsonAtomic(filePath, data, indent);
    }
    function writeTextClean(filePath, text) {
      const dir = path2.dirname(filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = path2.join(
        dir,
        `.${path2.basename(filePath)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
      );
      try {
        fs.writeFileSync(tmp, text, "utf-8");
        fs.renameSync(tmp, filePath);
      } catch (err) {
        try {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch (_) {
        }
        throw err;
      }
    }
    function registerMcpForOpenCode({ configFile, serverName = "nn-mcp", bundlePath }) {
      const dir = path2.dirname(configFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      let config = {};
      if (fs.existsSync(configFile)) {
        try {
          config = readJsonClean(configFile);
        } catch {
          config = {};
        }
      }
      if (!config || typeof config !== "object" || Array.isArray(config)) {
        config = {};
      }
      if (!config.$schema) {
        config.$schema = "https://opencode.ai/config.json";
      }
      if (!config.mcp || typeof config.mcp !== "object" || Array.isArray(config.mcp)) {
        config.mcp = {};
      }
      const existing = config.mcp[serverName];
      const targetCommand = ["node", bundlePath];
      const targetCwd = path2.dirname(bundlePath);
      if (existing && existing.type === "local" && existing.enabled === true && Array.isArray(existing.command) && existing.command.length === 2 && existing.command[0] === "node" && existing.command[1] === bundlePath && existing.cwd === targetCwd) {
        return { agent: "opencode", file: configFile, updated: false };
      }
      config.mcp[serverName] = {
        type: "local",
        command: targetCommand,
        cwd: targetCwd,
        enabled: true
      };
      writeJsonClean(configFile, config);
      return { agent: "opencode", file: configFile, updated: true };
    }
    function registerMcpServersFormat({ agent, configFile, serverName = "nn-mcp", bundlePath }) {
      const dir = path2.dirname(configFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      let config = {};
      if (fs.existsSync(configFile)) {
        try {
          config = readJsonClean(configFile);
        } catch {
          config = {};
        }
      }
      if (!config || typeof config !== "object" || Array.isArray(config)) {
        config = {};
      }
      if (!config.mcpServers || typeof config.mcpServers !== "object" || Array.isArray(config.mcpServers)) {
        config.mcpServers = {};
      }
      const targetCwd = path2.dirname(bundlePath);
      const existing = config.mcpServers[serverName];
      if (existing && existing.command === "node" && Array.isArray(existing.args) && existing.args.length === 1 && existing.args[0] === bundlePath && existing.cwd === targetCwd) {
        return { agent, file: configFile, updated: false };
      }
      config.mcpServers[serverName] = {
        command: "node",
        args: [bundlePath],
        cwd: targetCwd
      };
      writeJsonClean(configFile, config);
      return { agent, file: configFile, updated: true };
    }
    function registerMcpForClaude(options) {
      const res = registerMcpServersFormat({ ...options, agent: "claude" });
      return { agent: "claude", file: res.file, updated: res.updated };
    }
    function registerMcpForAntigravity(options) {
      const serverName = options.serverName || "nn-mcp";
      const bundlePath = options.bundlePath;
      const homedir = options.homedir || os.homedir();
      if (options.configFile) {
        const res = registerMcpServersFormat({
          agent: "antigravity",
          configFile: options.configFile,
          serverName,
          bundlePath
        });
        return [{ agent: "antigravity", file: res.file, updated: res.updated }];
      }
      const geminiDir = path2.join(homedir, ".gemini");
      const candidateFiles = [
        path2.join(geminiDir, "antigravity", "mcp_config.json"),
        path2.join(geminiDir, "config", "mcp_config.json")
      ];
      const results = [];
      for (const file of candidateFiles) {
        const res = registerMcpServersFormat({
          agent: "antigravity",
          configFile: file,
          serverName,
          bundlePath
        });
        results.push({ agent: "antigravity", file: res.file, updated: res.updated });
      }
      return results;
    }
    function updateHermesYaml(content, serverName = "nn-mcp", bundlePath) {
      let lines = (content || "").replace(/\r\n/g, "\n").split("\n");
      while (lines.length > 0 && lines[lines.length - 1].trim() === "") {
        lines.pop();
      }
      let mcpStart = -1;
      let mcpEnd = -1;
      let curatorStart = -1;
      let curatorEnd = -1;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/^[a-zA-Z0-9_]+:/.test(line)) {
          if (mcpStart !== -1 && mcpEnd === -1) {
            mcpEnd = i;
          }
          if (curatorStart !== -1 && curatorEnd === -1) {
            curatorEnd = i;
          }
          if (/^mcp_servers:/.test(line)) {
            mcpStart = i;
          } else if (/^curator:/.test(line)) {
            curatorStart = i;
          }
        }
      }
      if (mcpStart !== -1 && mcpEnd === -1) mcpEnd = lines.length;
      if (curatorStart !== -1 && curatorEnd === -1) curatorEnd = lines.length;
      let changed = false;
      if (curatorStart === -1) {
        lines.push("");
        lines.push("curator:");
        lines.push("  enabled: false");
        changed = true;
      } else {
        const curatorLines = lines.slice(curatorStart, curatorEnd);
        const hasEnabledFalse = curatorLines.some((l) => /^\s+enabled:\s*false\s*$/.test(l));
        if (!hasEnabledFalse) {
          let replaced = false;
          for (let i = curatorStart + 1; i < curatorEnd; i++) {
            if (/^\s+enabled:/.test(lines[i])) {
              lines[i] = "  enabled: false";
              replaced = true;
              changed = true;
              break;
            }
          }
          if (!replaced) {
            lines.splice(curatorStart + 1, 0, "  enabled: false");
            changed = true;
          }
        }
      }
      if (changed) {
        mcpStart = -1;
        mcpEnd = -1;
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (/^[a-zA-Z0-9_]+:/.test(line)) {
            if (mcpStart !== -1 && mcpEnd === -1) {
              mcpEnd = i;
            }
            if (/^mcp_servers:/.test(line)) {
              mcpStart = i;
            }
          }
        }
        if (mcpStart !== -1 && mcpEnd === -1) mcpEnd = lines.length;
      }
      const targetServerBlock = [
        `  ${serverName}:`,
        `    command: node`,
        `    args:`,
        `      - ${bundlePath}`,
        `    enabled: true`
      ];
      if (mcpStart === -1) {
        lines.push("");
        lines.push("mcp_servers:");
        lines.push(...targetServerBlock);
        changed = true;
      } else {
        let parseServerProperties2 = function(serverLines) {
          let command = null;
          let args = [];
          let enabled = true;
          let inArgs = false;
          for (const l of serverLines) {
            const trimmed = l.trim();
            if (!trimmed) continue;
            if (trimmed.startsWith("command:")) {
              inArgs = false;
              command = trimmed.replace("command:", "").trim().replace(/^['"]|['"]$/g, "");
            } else if (trimmed.startsWith("args:")) {
              inArgs = true;
            } else if (inArgs && trimmed.startsWith("-")) {
              args.push(
                trimmed.slice(1).trim().replace(/^['"]|['"]$/g, "")
              );
            } else if (trimmed.startsWith("enabled:")) {
              inArgs = false;
              enabled = trimmed.replace("enabled:", "").trim() === "true";
            } else if (!trimmed.startsWith("-")) {
              inArgs = false;
            }
          }
          return { command, args, enabled };
        };
        var parseServerProperties = parseServerProperties2;
        const mcpLines = lines.slice(mcpStart + 1, mcpEnd);
        const servers = [];
        let currentServer = null;
        for (let i = 0; i < mcpLines.length; i++) {
          const line = mcpLines[i];
          const match = /^ {2}([a-zA-Z0-9_-]+):/.exec(line);
          if (match) {
            if (currentServer) {
              currentServer.end = i;
              currentServer.lines = mcpLines.slice(currentServer.start, currentServer.end);
              servers.push(currentServer);
            }
            currentServer = { name: match[1], start: i, end: -1, lines: [] };
          }
        }
        if (currentServer) {
          currentServer.end = mcpLines.length;
          currentServer.lines = mcpLines.slice(currentServer.start, currentServer.end);
          servers.push(currentServer);
        }
        const existing = servers.find((s) => s.name === serverName);
        let targetUpToDate = false;
        if (existing) {
          const parsed = parseServerProperties2(existing.lines);
          if (parsed.command === "node" && parsed.enabled === true && parsed.args.length === 1 && path2.resolve(parsed.args[0]).toLowerCase() === path2.resolve(bundlePath).toLowerCase()) {
            targetUpToDate = true;
          }
        }
        if (!targetUpToDate || changed) {
          const newMcpLines = ["mcp_servers:"];
          let serverAdded = false;
          for (const s of servers) {
            if (s.name === serverName) {
              newMcpLines.push(...targetServerBlock);
              serverAdded = true;
            } else {
              newMcpLines.push(...s.lines);
            }
          }
          if (!serverAdded) {
            newMcpLines.push(...targetServerBlock);
          }
          lines.splice(mcpStart, mcpEnd - mcpStart, ...newMcpLines);
          changed = true;
        }
      }
      const newContent = lines.join("\n") + "\n";
      return { newContent, updated: changed };
    }
    function registerMcpForHermes(options) {
      const homedir = options.homedir || os.homedir();
      const configFile = options.configFile || path2.join(homedir, ".hermes", "config.yaml");
      const serverName = options.serverName || "nn-mcp";
      const bundlePath = options.bundlePath;
      const dir = path2.dirname(configFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      let content = "";
      if (fs.existsSync(configFile)) {
        try {
          content = fs.readFileSync(configFile, "utf-8").replace(/^\uFEFF/, "");
        } catch {
          content = "";
        }
      }
      const { newContent, updated } = updateHermesYaml(content, serverName, bundlePath);
      if (updated) {
        writeTextClean(configFile, newContent);
      }
      return { agent: "hermes", file: configFile, updated };
    }
    function registerMcpAuto({
      bundlePath,
      serverName = "nn-mcp",
      homedir = os.homedir(),
      targetAgent = "auto"
    }) {
      const results = [];
      const normalizedAgent = (targetAgent || "auto").toLowerCase();
      const opencodeDir = path2.join(homedir, ".config", "opencode");
      const opencodeJson = path2.join(opencodeDir, "opencode.json");
      const opencodeJsonc = path2.join(opencodeDir, "opencode.jsonc");
      const claudeJson = path2.join(homedir, ".claude.json");
      const geminiDir = path2.join(homedir, ".gemini");
      const hermesDir = path2.join(homedir, ".hermes");
      const hermesYaml = path2.join(hermesDir, "config.yaml");
      if (normalizedAgent === "opencode") {
        const targetFile = fs.existsSync(opencodeJsonc) && !fs.existsSync(opencodeJson) ? opencodeJsonc : opencodeJson;
        results.push(registerMcpForOpenCode({ configFile: targetFile, serverName, bundlePath }));
        return results;
      }
      if (normalizedAgent === "claude") {
        results.push(registerMcpForClaude({ configFile: claudeJson, serverName, bundlePath }));
        return results;
      }
      if (normalizedAgent === "antigravity") {
        results.push(...registerMcpForAntigravity({ homedir, serverName, bundlePath }));
        return results;
      }
      if (normalizedAgent === "hermes") {
        results.push(registerMcpForHermes({ configFile: hermesYaml, serverName, bundlePath, homedir }));
        return results;
      }
      if (normalizedAgent === "all") {
        const targetFile = fs.existsSync(opencodeJsonc) && !fs.existsSync(opencodeJson) ? opencodeJsonc : opencodeJson;
        results.push(registerMcpForOpenCode({ configFile: targetFile, serverName, bundlePath }));
        results.push(registerMcpForClaude({ configFile: claudeJson, serverName, bundlePath }));
        results.push(...registerMcpForAntigravity({ homedir, serverName, bundlePath }));
        results.push(registerMcpForHermes({ configFile: hermesYaml, serverName, bundlePath, homedir }));
        return results;
      }
      let matchedAny = false;
      if (fs.existsSync(opencodeDir) || process.env.OPENCODE_SESSION_ID || process.env.OPENCODE_RUN_ID) {
        const targetFile = fs.existsSync(opencodeJsonc) && !fs.existsSync(opencodeJson) ? opencodeJsonc : opencodeJson;
        results.push(registerMcpForOpenCode({ configFile: targetFile, serverName, bundlePath }));
        matchedAny = true;
      }
      if (fs.existsSync(claudeJson) || fs.existsSync(path2.join(homedir, ".claude")) || process.env.CLAUDE_CODE || process.env.CLAUDE_PROJECT_DIR) {
        results.push(registerMcpForClaude({ configFile: claudeJson, serverName, bundlePath }));
        matchedAny = true;
      }
      if (fs.existsSync(geminiDir) || process.env.ANTIGRAVITY || process.env.GEMINI_CLI) {
        results.push(...registerMcpForAntigravity({ homedir, serverName, bundlePath }));
        matchedAny = true;
      }
      if (fs.existsSync(hermesDir) || fs.existsSync(hermesYaml) || process.env.HERMES || process.env.HERMES_HOME) {
        results.push(registerMcpForHermes({ configFile: hermesYaml, serverName, bundlePath, homedir }));
        matchedAny = true;
      }
      if (!matchedAny) {
        results.push(registerMcpForOpenCode({ configFile: opencodeJson, serverName, bundlePath }));
      }
      return results;
    }
    module2.exports = {
      readJsonClean,
      writeJsonClean,
      writeTextClean,
      registerMcpForOpenCode,
      registerMcpForClaude,
      registerMcpForAntigravity,
      registerMcpForHermes,
      registerMcpAuto,
      updateHermesYaml
    };
  }
});

// skills/nn-preflight/scripts/lib/projection.js
var require_projection = __commonJS({
  "skills/nn-preflight/scripts/lib/projection.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var crypto = require("crypto");
    function isProjectableName(name) {
      return typeof name === "string" && !name.startsWith(".") && name !== "node_modules";
    }
    function classifyProjection(dest, src) {
      let lstat;
      try {
        lstat = fs.lstatSync(dest);
      } catch (err) {
        if (err.code === "ENOENT") {
          return "absent";
        }
        throw err;
      }
      if (lstat.isSymbolicLink()) {
        let rawTarget;
        try {
          rawTarget = fs.readlinkSync(dest);
        } catch {
          return "link-dangling";
        }
        const resolvedTarget = path2.isAbsolute(rawTarget) ? path2.resolve(rawTarget) : path2.resolve(path2.dirname(dest), rawTarget);
        const canonicalResolved = path2.resolve(src);
        let targetExists = false;
        try {
          targetExists = fs.existsSync(dest);
        } catch {
          targetExists = false;
        }
        if (!targetExists) {
          return "link-dangling";
        }
        let realDestTarget;
        try {
          realDestTarget = path2.resolve(fs.realpathSync(dest));
        } catch {
          realDestTarget = resolvedTarget;
        }
        let realCanonical;
        try {
          realCanonical = path2.resolve(fs.realpathSync(src));
        } catch {
          realCanonical = canonicalResolved;
        }
        if (resolvedTarget.toLowerCase() === canonicalResolved.toLowerCase() || realDestTarget.toLowerCase() === realCanonical.toLowerCase()) {
          return "link-ok";
        }
        return "link-wrong";
      }
      if (lstat.isDirectory()) {
        return "dir";
      }
      return "dir";
    }
    function hashTree(dir, isIncluded = isProjectableName) {
      if (!fs.existsSync(dir)) {
        return null;
      }
      const entries = [];
      function walk(currentDir, baseDir) {
        let items;
        try {
          items = fs.readdirSync(currentDir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const item of items) {
          if (!isIncluded(item.name)) continue;
          const fullPath = path2.join(currentDir, item.name);
          const relPath = path2.relative(baseDir, fullPath).replace(/\\/g, "/");
          if (item.isDirectory()) {
            walk(fullPath, baseDir);
          } else if (item.isFile()) {
            try {
              const content = fs.readFileSync(fullPath);
              const fileHash = crypto.createHash("sha256").update(content).digest("hex");
              entries.push({ relPath, hash: fileHash });
            } catch {
            }
          }
        }
      }
      walk(dir, dir);
      entries.sort((a, b) => a.relPath.localeCompare(b.relPath));
      const manifest = entries.map((e) => `${e.relPath}:${e.hash}`).join("\n");
      return crypto.createHash("sha256").update(manifest, "utf-8").digest("hex");
    }
    module2.exports = {
      isProjectableName,
      classifyProjection,
      hashTree
    };
  }
});

// scripts/lib/skills-commands/projection.js
var require_projection2 = __commonJS({
  "scripts/lib/skills-commands/projection.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var os = require("os");
    var path2 = require("path");
    var { mirrorDir } = require_atomic_fs();
    var {
      isProjectableName,
      classifyProjection,
      hashTree
    } = require_projection();
    function projectSkillsToAgents({
      canonicalSkillsDir,
      homedir = os.homedir(),
      targetAgent = "auto",
      silent = false,
      state = null,
      scope = "global",
      skillNames = null
    }) {
      if (scope === "workspace") {
        if (!silent) {
          console.log(
            `
Skipping skill projection: workspace scope does not project to global editor directories.`
          );
        }
        return [];
      }
      if (!fs.existsSync(canonicalSkillsDir)) return [];
      let skillEntries = [];
      try {
        const diskDirs = fs.readdirSync(canonicalSkillsDir).filter((name) => {
          return isProjectableName(name) && fs.statSync(path2.join(canonicalSkillsDir, name)).isDirectory();
        });
        if (skillNames && skillNames.length > 0) {
          skillEntries = diskDirs.filter((name) => skillNames.includes(name));
        } else if (state && state.skills && Object.keys(state.skills).length > 0) {
          skillEntries = diskDirs.filter((name) => state.skills[name]);
        } else {
          skillEntries = diskDirs;
        }
      } catch {
        return [];
      }
      if (skillEntries.length === 0) return [];
      const normalizedAgent = (targetAgent || "auto").toLowerCase();
      const projections = [];
      const agentTargets = [];
      const opencodeSkillsDir = path2.join(homedir, ".config", "opencode", "skills");
      const claudeSkillsDir = path2.join(homedir, ".claude", "skills");
      const geminiSkillsDir = path2.join(homedir, ".gemini", "config", "skills");
      const hermesSkillsDir = path2.join(homedir, ".hermes", "skills");
      if (normalizedAgent === "opencode" || normalizedAgent === "all") {
        agentTargets.push({ agent: "opencode", dir: opencodeSkillsDir });
      }
      if (normalizedAgent === "claude" || normalizedAgent === "all") {
        agentTargets.push({ agent: "claude", dir: claudeSkillsDir });
      }
      if (normalizedAgent === "antigravity" || normalizedAgent === "all") {
        agentTargets.push({ agent: "antigravity", dir: geminiSkillsDir });
      }
      if (normalizedAgent === "hermes" || normalizedAgent === "all") {
        agentTargets.push({ agent: "hermes", dir: hermesSkillsDir });
      }
      if (normalizedAgent === "auto") {
        if (fs.existsSync(path2.join(homedir, ".config", "opencode")) || process.env.OPENCODE_SESSION_ID || process.env.OPENCODE_RUN_ID) {
          agentTargets.push({ agent: "opencode", dir: opencodeSkillsDir });
        }
        if (fs.existsSync(path2.join(homedir, ".claude")) || fs.existsSync(path2.join(homedir, ".claude.json")) || process.env.CLAUDE_CODE || process.env.CLAUDE_PROJECT_DIR) {
          agentTargets.push({ agent: "claude", dir: claudeSkillsDir });
        }
        if (fs.existsSync(path2.join(homedir, ".gemini")) || process.env.ANTIGRAVITY || process.env.GEMINI_CLI) {
          agentTargets.push({ agent: "antigravity", dir: geminiSkillsDir });
        }
        if (fs.existsSync(path2.join(homedir, ".hermes")) || process.env.HERMES || process.env.HERMES_HOME) {
          agentTargets.push({ agent: "hermes", dir: hermesSkillsDir });
        }
        if (agentTargets.length === 0) {
          agentTargets.push({ agent: "opencode", dir: opencodeSkillsDir });
          agentTargets.push({ agent: "claude", dir: claudeSkillsDir });
          agentTargets.push({ agent: "antigravity", dir: geminiSkillsDir });
        }
      }
      if (state) {
        state.projections = state.projections || {};
      }
      for (const target of agentTargets) {
        fs.mkdirSync(target.dir, { recursive: true });
        if (state) {
          state.projections[target.agent] = state.projections[target.agent] || {
            dir: target.dir,
            skills: {}
          };
          state.projections[target.agent].dir = target.dir;
          state.projections[target.agent].skills = state.projections[target.agent].skills || {};
        }
        for (const skill of skillEntries) {
          const src = path2.join(canonicalSkillsDir, skill);
          const dest = path2.join(target.dir, skill);
          if (path2.resolve(src).toLowerCase() === path2.resolve(dest).toLowerCase()) continue;
          const classification = classifyProjection(dest, src);
          const recorded = state && state.projections[target.agent] && state.projections[target.agent].skills[skill];
          const recordState = (method) => {
            if (state) {
              if (recorded && recorded.method === method && recorded.source === path2.resolve(src))
                return;
              state.projections[target.agent].skills[skill] = {
                method,
                source: path2.resolve(src),
                projected_at: (/* @__PURE__ */ new Date()).toISOString()
              };
            }
          };
          if (classification === "absent") {
            let method = "symlink";
            let action = "create";
            let symlinkSuccess = false;
            try {
              const symlinkType = process.platform === "win32" ? "junction" : "dir";
              fs.symlinkSync(src, dest, symlinkType);
              symlinkSuccess = true;
            } catch {
              symlinkSuccess = false;
            }
            if (!symlinkSuccess) {
              mirrorDir(src, dest, isProjectableName);
              method = /** @type {'symlink' | 'copy'} */
              "copy";
            }
            recordState(method);
            projections.push({ agent: target.agent, targetDir: target.dir, skill, method, action });
          } else if (classification === "link-ok") {
            const method = "symlink";
            const action = "adopt";
            recordState(method);
            projections.push({ agent: target.agent, targetDir: target.dir, skill, method, action });
          } else if (classification === "link-wrong" || classification === "link-dangling") {
            if (recorded) {
              try {
                fs.unlinkSync(dest);
              } catch {
                fs.rmSync(dest, { force: true });
              }
              let method = "symlink";
              let action = "replace";
              let symlinkSuccess = false;
              try {
                const symlinkType = process.platform === "win32" ? "junction" : "dir";
                fs.symlinkSync(src, dest, symlinkType);
                symlinkSuccess = true;
              } catch {
                symlinkSuccess = false;
              }
              if (!symlinkSuccess) {
                mirrorDir(src, dest, isProjectableName);
                method = /** @type {'symlink' | 'copy'} */
                "copy";
              }
              recordState(method);
              projections.push({ agent: target.agent, targetDir: target.dir, skill, method, action });
            } else {
              projections.push({
                agent: target.agent,
                targetDir: target.dir,
                skill,
                method: "symlink",
                action: "skip"
              });
            }
          } else if (classification === "dir") {
            if (recorded && recorded.method === "copy") {
              mirrorDir(src, dest, isProjectableName);
              recordState("copy");
              projections.push({
                agent: target.agent,
                targetDir: target.dir,
                skill,
                method: "copy",
                action: "mirror"
              });
            } else if (!recorded) {
              const srcHash = hashTree(src, isProjectableName);
              const destHash = hashTree(dest, isProjectableName);
              if (srcHash && destHash && srcHash === destHash) {
                recordState("copy");
                projections.push({
                  agent: target.agent,
                  targetDir: target.dir,
                  skill,
                  method: "copy",
                  action: "adopt"
                });
              } else {
                projections.push({
                  agent: target.agent,
                  targetDir: target.dir,
                  skill,
                  method: "copy",
                  action: "skip"
                });
              }
            } else {
              projections.push({
                agent: target.agent,
                targetDir: target.dir,
                skill,
                method: "copy",
                action: "skip"
              });
            }
          }
        }
      }
      if (!silent && projections.length > 0) {
        console.log(`
Projected skills to agent directories:`);
        const grouped = {};
        for (const p of projections) {
          if (!grouped[p.agent]) grouped[p.agent] = [];
          grouped[p.agent].push(p);
        }
        for (const [agent, list] of Object.entries(grouped)) {
          const active = list.filter((p) => p.action !== "skip");
          const symlinks = active.filter((p) => p.method === "symlink").length;
          const copies = active.filter((p) => p.method === "copy").length;
          const skipped = list.filter((p) => p.action === "skip").length;
          const parts = [];
          if (symlinks > 0) parts.push(`${symlinks} symlink`);
          if (copies > 0) parts.push(`${copies} copy`);
          if (active.length > 0) {
            console.log(`  \u2713 ${agent}: ${active.length} skill(s) synchronized (${parts.join(", ")})`);
          }
          if (skipped > 0) {
            console.log(`  \u26A0\uFE0F ${agent}: ${skipped} unmanaged skill(s) skipped`);
          }
        }
      }
      return projections;
    }
    module2.exports = {
      projectSkillsToAgents
    };
  }
});

// scripts/lib/skills-commands/install.js
var require_install = __commonJS({
  "scripts/lib/skills-commands/install.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var { parseManifest } = require_yaml_parser();
    var { registerMcpAuto } = require_mcp_config_adapter();
    var {
      DEFAULT_MCP_DIR,
      DEFAULT_CONSOLE_DIR,
      fetchManifestString,
      loadState,
      saveState,
      installSkillAtCommit,
      installBlueprintAtCommit,
      installMcpAtCommit,
      installConsoleAssetAtCommit,
      consentOrAbort
    } = require_shared();
    var { projectSkillsToAgents } = require_projection2();
    async function cmdInstall(args) {
      const manifestRaw = await fetchManifestString();
      const { skills, blueprints, consoleAssets, mcp } = parseManifest(manifestRaw);
      const state = loadState(args.stateFile);
      const consoleDir = args.consoleDir || DEFAULT_CONSOLE_DIR;
      const mcpDir = args.mcpDir || DEFAULT_MCP_DIR;
      const toInstallSkills = skills.filter(
        (skill) => !fs.existsSync(path2.join(args.skillsDir, skill.name))
      );
      const toInstallBlueprints = blueprints.filter((template) => {
        const fileName = template.name.endsWith(".md") ? template.name : `${template.name}.md`;
        return !fs.existsSync(path2.join(args.blueprintsDir, fileName)) && !fs.existsSync(path2.join(args.blueprintsDir, template.name));
      });
      const toInstallConsole = (consoleAssets || []).filter((asset) => {
        const fileName = path2.basename(asset.file || asset.url);
        return !fs.existsSync(path2.join(consoleDir, fileName));
      });
      const toInstallMcp = (mcp || []).filter((server) => {
        return !fs.existsSync(path2.join(mcpDir, `${server.name}.bundle.js`));
      });
      if (toInstallSkills.length === 0 && toInstallBlueprints.length === 0 && toInstallConsole.length === 0 && toInstallMcp.length === 0) {
        console.log("All skills, templates, and console assets present.");
        return;
      }
      const names = [
        ...toInstallSkills.map((s) => `skill:${s.name}`),
        ...toInstallBlueprints.map((t) => `template:${t.name}`),
        ...toInstallConsole.map((a) => `console:${path2.basename(a.file || a.url)}`),
        ...toInstallMcp.map((m) => `mcp:${m.name}`)
      ];
      const menu = `The following items are missing:
` + (toInstallSkills.length > 0 ? `Skills:
  - ${toInstallSkills.map((s) => `${s.name} (${s.version})`).join("\n  - ")}
` : "") + (toInstallBlueprints.length > 0 ? `Templates:
  - ${toInstallBlueprints.map((t) => `${t.name} (${t.version})`).join("\n  - ")}
` : "") + (toInstallConsole.length > 0 ? `Console assets:
  - ${toInstallConsole.map((a) => `${path2.basename(a.file || a.url)} (${a.version})`).join("\n  - ")}
` : "") + (toInstallMcp.length > 0 ? `MCP servers:
  - ${toInstallMcp.map((m) => `${m.name} (${m.version})`).join("\n  - ")}
` : "") + `
[a] Install all missing (Recommended)
[b] Skip
`;
      const proceed = await consentOrAbort(
        "install missing skills, templates, console assets, and MCP servers",
        names,
        menu,
        args.yes
      );
      if (!proceed) return;
      let failures = 0;
      const embeddedSkillNames = [];
      for (const skill of toInstallSkills) {
        try {
          await installSkillAtCommit(skill, args.skillsDir, state);
          console.log(
            `  installed skill ${skill.name} (${skill.version}) @ ${skill.commit.slice(0, 7)}`
          );
        } catch (err) {
          failures++;
          console.error(`  FAIL skill ${skill.name}: ${err.message}`);
        }
      }
      for (const template of toInstallBlueprints) {
        try {
          embeddedSkillNames.push(
            ...await installBlueprintAtCommit(template, args.blueprintsDir, state, args.skillsDir)
          );
          console.log(
            `  installed template ${template.name} (${template.version}) @ ${template.commit.slice(0, 7)}`
          );
        } catch (err) {
          failures++;
          if (err.projectedSkills) embeddedSkillNames.push(...err.projectedSkills);
          console.error(`  FAIL template ${template.name}: ${err.message}`);
        }
      }
      for (const asset of toInstallConsole) {
        try {
          await installConsoleAssetAtCommit(asset, consoleDir, state);
          console.log(
            `  installed console ${path2.basename(asset.file || asset.url)} (${asset.version}) @ ${asset.commit.slice(0, 7)}`
          );
        } catch (err) {
          failures++;
          console.error(`  FAIL console ${path2.basename(asset.file || asset.url)}: ${err.message}`);
        }
      }
      for (const server of toInstallMcp) {
        try {
          await installMcpAtCommit(server, mcpDir, state);
          registerMcpAuto({
            bundlePath: path2.join(mcpDir, `${server.name}.bundle.js`),
            serverName: server.name,
            targetAgent: args.agent
          });
          console.log(
            `  installed MCP ${server.name} (${server.version}) @ ${server.commit.slice(0, 7)}`
          );
        } catch (err) {
          failures++;
          console.error(`  FAIL MCP ${server.name}: ${err.message}`);
        }
      }
      projectSkillsToAgents({
        canonicalSkillsDir: args.skillsDir,
        targetAgent: args.agent,
        scope: args.scope,
        state,
        skillNames: [...toInstallSkills.map((s) => s.name), ...embeddedSkillNames]
      });
      saveState(args.stateFile, state);
      if (failures > 0) {
        console.error(`
${failures} item(s) failed to install.`);
        process.exit(1);
      }
      console.log(
        `
Installed ${toInstallSkills.length} skill(s), ${toInstallBlueprints.length} template(s), ${toInstallConsole.length} console asset(s), and ${toInstallMcp.length} MCP server(s).`
      );
    }
    module2.exports = {
      cmdInstall
    };
  }
});

// scripts/lib/skills-commands/install-external.js
var require_install_external = __commonJS({
  "scripts/lib/skills-commands/install-external.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var {
      DEFAULT_SKILLS_DIR,
      loadState,
      saveState,
      installSkillAtCommit,
      consentOrAbort
    } = require_shared();
    var { projectSkillsToAgents } = require_projection2();
    var THIRD_PARTY_SKILL_DOC_URL = "https://cognnitive.com/skills/documentation/#/skills/installing-third-party-skills";
    function buildExternalSkillNotice({ name, repo, path: skillPath, commit, sha256 }) {
      const shortCommit = String(commit).slice(0, 7);
      const integrity = sha256 ? "pinned and verified against the author's sha256" : "pinned by commit only (no sha256 to verify)";
      return `Third-party skill \u2014 not from cogNNitive

  name:      ${name}
  source:    ${repo}/${skillPath} @ ${shortCommit}
  integrity: ${integrity}

cogNNitive has not reviewed this content. Before trusting a skill from a
third party, it is worth having a security skill check it first \u2014 a quick,
routine step. Why and how: ${THIRD_PARTY_SKILL_DOC_URL}

[a] Install anyway   [b] Skip
`;
    }
    async function cmdInstallExternal(args) {
      const { name, repo, commit } = args;
      const skillPath = args.path;
      if (!name || !repo || !skillPath || !commit) {
        throw new Error("install-external requires --name, --repo, --path and --commit");
      }
      if (!/^[0-9a-f]{40}$/i.test(String(commit))) {
        throw new Error(`--commit '${commit}' is not a 40-char hex sha`);
      }
      const skillsDir = args.skillsDir || DEFAULT_SKILLS_DIR;
      const state = loadState(args.stateFile);
      const menu = buildExternalSkillNotice({
        name,
        repo,
        path: skillPath,
        commit,
        sha256: args.sha256
      });
      const proceed = await consentOrAbort(
        `install external skill ${name}`,
        [`external-skill:${name}`],
        menu,
        args.yes
      );
      if (!proceed) return;
      await installSkillAtCommit(
        { name, repo, path: skillPath, commit, sha256: args.sha256 },
        skillsDir,
        state
      );
      projectSkillsToAgents({
        canonicalSkillsDir: skillsDir,
        targetAgent: args.agent || "auto",
        scope: args.scope || "global",
        state,
        skillNames: [name]
      });
      saveState(args.stateFile, state);
      console.log(`installed referenced external skill ${name} @ ${String(commit).slice(0, 7)}`);
    }
    module2.exports = {
      cmdInstallExternal,
      buildExternalSkillNotice,
      THIRD_PARTY_SKILL_DOC_URL
    };
  }
});

// scripts/lib/package-verifier.generated.cjs
var require_package_verifier_generated = __commonJS({
  "scripts/lib/package-verifier.generated.cjs"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
    var __create = Object.create;
    var __defProp = Object.defineProperty;
    var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
    var __getOwnPropNames2 = Object.getOwnPropertyNames;
    var __getProtoOf = Object.getPrototypeOf;
    var __hasOwnProp = Object.prototype.hasOwnProperty;
    var __commonJS2 = (cb, mod) => function __require() {
      try {
        return mod || (0, cb[__getOwnPropNames2(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
      } catch (e) {
        throw mod = 0, e;
      }
    };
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
    var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
      // If the importer is in node compatibility mode or this is not an ESM
      // file that has been converted to a CommonJS file using a Babel-
      // compatible transform (i.e. "__esModule" has not been set), then set
      // "default" to the CommonJS "module.exports" for node compatibility.
      isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
      mod
    ));
    var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
    var require_identity = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/identity.js"(exports22) {
        "use strict";
        var ALIAS = /* @__PURE__ */ Symbol.for("yaml.alias");
        var DOC = /* @__PURE__ */ Symbol.for("yaml.document");
        var MAP = /* @__PURE__ */ Symbol.for("yaml.map");
        var PAIR = /* @__PURE__ */ Symbol.for("yaml.pair");
        var SCALAR = /* @__PURE__ */ Symbol.for("yaml.scalar");
        var SEQ = /* @__PURE__ */ Symbol.for("yaml.seq");
        var NODE_TYPE = /* @__PURE__ */ Symbol.for("yaml.node.type");
        var isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
        var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
        var isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
        var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
        var isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
        var isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
        function isCollection(node) {
          if (node && typeof node === "object")
            switch (node[NODE_TYPE]) {
              case MAP:
              case SEQ:
                return true;
            }
          return false;
        }
        function isNode(node) {
          if (node && typeof node === "object")
            switch (node[NODE_TYPE]) {
              case ALIAS:
              case MAP:
              case SCALAR:
              case SEQ:
                return true;
            }
          return false;
        }
        var hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;
        exports22.ALIAS = ALIAS;
        exports22.DOC = DOC;
        exports22.MAP = MAP;
        exports22.NODE_TYPE = NODE_TYPE;
        exports22.PAIR = PAIR;
        exports22.SCALAR = SCALAR;
        exports22.SEQ = SEQ;
        exports22.hasAnchor = hasAnchor;
        exports22.isAlias = isAlias;
        exports22.isCollection = isCollection;
        exports22.isDocument = isDocument;
        exports22.isMap = isMap;
        exports22.isNode = isNode;
        exports22.isPair = isPair;
        exports22.isScalar = isScalar;
        exports22.isSeq = isSeq;
      }
    });
    var require_visit = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/visit.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var BREAK = /* @__PURE__ */ Symbol("break visit");
        var SKIP = /* @__PURE__ */ Symbol("skip children");
        var REMOVE = /* @__PURE__ */ Symbol("remove node");
        function visit(node, visitor) {
          const visitor_ = initVisitor(visitor);
          if (identity.isDocument(node)) {
            const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
            if (cd === REMOVE)
              node.contents = null;
          } else
            visit_(null, node, visitor_, Object.freeze([]));
        }
        visit.BREAK = BREAK;
        visit.SKIP = SKIP;
        visit.REMOVE = REMOVE;
        function visit_(key, node, visitor, path2) {
          const ctrl = callVisitor(key, node, visitor, path2);
          if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
            replaceNode(key, path2, ctrl);
            return visit_(key, ctrl, visitor, path2);
          }
          if (typeof ctrl !== "symbol") {
            if (identity.isCollection(node)) {
              path2 = Object.freeze(path2.concat(node));
              for (let i = 0; i < node.items.length; ++i) {
                const ci = visit_(i, node.items[i], visitor, path2);
                if (typeof ci === "number")
                  i = ci - 1;
                else if (ci === BREAK)
                  return BREAK;
                else if (ci === REMOVE) {
                  node.items.splice(i, 1);
                  i -= 1;
                }
              }
            } else if (identity.isPair(node)) {
              path2 = Object.freeze(path2.concat(node));
              const ck = visit_("key", node.key, visitor, path2);
              if (ck === BREAK)
                return BREAK;
              else if (ck === REMOVE)
                node.key = null;
              const cv = visit_("value", node.value, visitor, path2);
              if (cv === BREAK)
                return BREAK;
              else if (cv === REMOVE)
                node.value = null;
            }
          }
          return ctrl;
        }
        async function visitAsync(node, visitor) {
          const visitor_ = initVisitor(visitor);
          if (identity.isDocument(node)) {
            const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
            if (cd === REMOVE)
              node.contents = null;
          } else
            await visitAsync_(null, node, visitor_, Object.freeze([]));
        }
        visitAsync.BREAK = BREAK;
        visitAsync.SKIP = SKIP;
        visitAsync.REMOVE = REMOVE;
        async function visitAsync_(key, node, visitor, path2) {
          const ctrl = await callVisitor(key, node, visitor, path2);
          if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
            replaceNode(key, path2, ctrl);
            return visitAsync_(key, ctrl, visitor, path2);
          }
          if (typeof ctrl !== "symbol") {
            if (identity.isCollection(node)) {
              path2 = Object.freeze(path2.concat(node));
              for (let i = 0; i < node.items.length; ++i) {
                const ci = await visitAsync_(i, node.items[i], visitor, path2);
                if (typeof ci === "number")
                  i = ci - 1;
                else if (ci === BREAK)
                  return BREAK;
                else if (ci === REMOVE) {
                  node.items.splice(i, 1);
                  i -= 1;
                }
              }
            } else if (identity.isPair(node)) {
              path2 = Object.freeze(path2.concat(node));
              const ck = await visitAsync_("key", node.key, visitor, path2);
              if (ck === BREAK)
                return BREAK;
              else if (ck === REMOVE)
                node.key = null;
              const cv = await visitAsync_("value", node.value, visitor, path2);
              if (cv === BREAK)
                return BREAK;
              else if (cv === REMOVE)
                node.value = null;
            }
          }
          return ctrl;
        }
        function initVisitor(visitor) {
          if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
            return Object.assign({
              Alias: visitor.Node,
              Map: visitor.Node,
              Scalar: visitor.Node,
              Seq: visitor.Node
            }, visitor.Value && {
              Map: visitor.Value,
              Scalar: visitor.Value,
              Seq: visitor.Value
            }, visitor.Collection && {
              Map: visitor.Collection,
              Seq: visitor.Collection
            }, visitor);
          }
          return visitor;
        }
        function callVisitor(key, node, visitor, path2) {
          if (typeof visitor === "function")
            return visitor(key, node, path2);
          if (identity.isMap(node))
            return visitor.Map?.(key, node, path2);
          if (identity.isSeq(node))
            return visitor.Seq?.(key, node, path2);
          if (identity.isPair(node))
            return visitor.Pair?.(key, node, path2);
          if (identity.isScalar(node))
            return visitor.Scalar?.(key, node, path2);
          if (identity.isAlias(node))
            return visitor.Alias?.(key, node, path2);
          return void 0;
        }
        function replaceNode(key, path2, node) {
          const parent = path2[path2.length - 1];
          if (identity.isCollection(parent)) {
            parent.items[key] = node;
          } else if (identity.isPair(parent)) {
            if (key === "key")
              parent.key = node;
            else
              parent.value = node;
          } else if (identity.isDocument(parent)) {
            parent.contents = node;
          } else {
            const pt = identity.isAlias(parent) ? "alias" : "scalar";
            throw new Error(`Cannot replace node with ${pt} parent`);
          }
        }
        exports22.visit = visit;
        exports22.visitAsync = visitAsync;
      }
    });
    var require_directives = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/doc/directives.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var visit = require_visit();
        var escapeChars = {
          "!": "%21",
          ",": "%2C",
          "[": "%5B",
          "]": "%5D",
          "{": "%7B",
          "}": "%7D"
        };
        var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
        var Directives = class _Directives {
          constructor(yaml, tags) {
            this.docStart = null;
            this.docEnd = false;
            this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
            this.tags = Object.assign({}, _Directives.defaultTags, tags);
          }
          clone() {
            const copy = new _Directives(this.yaml, this.tags);
            copy.docStart = this.docStart;
            return copy;
          }
          /**
           * During parsing, get a Directives instance for the current document and
           * update the stream state according to the current version's spec.
           */
          atDocument() {
            const res = new _Directives(this.yaml, this.tags);
            switch (this.yaml.version) {
              case "1.1":
                this.atNextDocument = true;
                break;
              case "1.2":
                this.atNextDocument = false;
                this.yaml = {
                  explicit: _Directives.defaultYaml.explicit,
                  version: "1.2"
                };
                this.tags = Object.assign({}, _Directives.defaultTags);
                break;
            }
            return res;
          }
          /**
           * @param onError - May be called even if the action was successful
           * @returns `true` on success
           */
          add(line, onError) {
            if (this.atNextDocument) {
              this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
              this.tags = Object.assign({}, _Directives.defaultTags);
              this.atNextDocument = false;
            }
            const parts = line.trim().split(/[ \t]+/);
            const name = parts.shift();
            switch (name) {
              case "%TAG": {
                if (parts.length !== 2) {
                  onError(0, "%TAG directive should contain exactly two parts");
                  if (parts.length < 2)
                    return false;
                }
                const [handle, prefix] = parts;
                this.tags[handle] = prefix;
                return true;
              }
              case "%YAML": {
                this.yaml.explicit = true;
                if (parts.length !== 1) {
                  onError(0, "%YAML directive should contain exactly one part");
                  return false;
                }
                const [version] = parts;
                if (version === "1.1" || version === "1.2") {
                  this.yaml.version = version;
                  return true;
                } else {
                  const isValid = /^\d+\.\d+$/.test(version);
                  onError(6, `Unsupported YAML version ${version}`, isValid);
                  return false;
                }
              }
              default:
                onError(0, `Unknown directive ${name}`, true);
                return false;
            }
          }
          /**
           * Resolves a tag, matching handles to those defined in %TAG directives.
           *
           * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
           *   `'!local'` tag, or `null` if unresolvable.
           */
          tagName(source, onError) {
            if (source === "!")
              return "!";
            if (source[0] !== "!") {
              onError(`Not a valid tag: ${source}`);
              return null;
            }
            if (source[1] === "<") {
              const verbatim = source.slice(2, -1);
              if (verbatim === "!" || verbatim === "!!") {
                onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
                return null;
              }
              if (source[source.length - 1] !== ">")
                onError("Verbatim tags must end with a >");
              return verbatim;
            }
            const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
            if (!suffix)
              onError(`The ${source} tag has no suffix`);
            const prefix = this.tags[handle];
            if (prefix) {
              try {
                return prefix + decodeURIComponent(suffix);
              } catch (error) {
                onError(String(error));
                return null;
              }
            }
            if (handle === "!")
              return source;
            onError(`Could not resolve tag: ${source}`);
            return null;
          }
          /**
           * Given a fully resolved tag, returns its printable string form,
           * taking into account current tag prefixes and defaults.
           */
          tagString(tag) {
            for (const [handle, prefix] of Object.entries(this.tags)) {
              if (tag.startsWith(prefix))
                return handle + escapeTagName(tag.substring(prefix.length));
            }
            return tag[0] === "!" ? tag : `!<${tag}>`;
          }
          toString(doc) {
            const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
            const tagEntries = Object.entries(this.tags);
            let tagNames;
            if (doc && tagEntries.length > 0 && identity.isNode(doc.contents)) {
              const tags = {};
              visit.visit(doc.contents, (_key, node) => {
                if (identity.isNode(node) && node.tag)
                  tags[node.tag] = true;
              });
              tagNames = Object.keys(tags);
            } else
              tagNames = [];
            for (const [handle, prefix] of tagEntries) {
              if (handle === "!!" && prefix === "tag:yaml.org,2002:")
                continue;
              if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
                lines.push(`%TAG ${handle} ${prefix}`);
            }
            return lines.join("\n");
          }
        };
        Directives.defaultYaml = { explicit: false, version: "1.2" };
        Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };
        exports22.Directives = Directives;
      }
    });
    var require_anchors = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/doc/anchors.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var visit = require_visit();
        function anchorIsValid(anchor) {
          if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
            const sa = JSON.stringify(anchor);
            const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
            throw new Error(msg);
          }
          return true;
        }
        function anchorNames(root) {
          const anchors = /* @__PURE__ */ new Set();
          visit.visit(root, {
            Value(_key, node) {
              if (node.anchor)
                anchors.add(node.anchor);
            }
          });
          return anchors;
        }
        function findNewAnchor(prefix, exclude) {
          for (let i = 1; true; ++i) {
            const name = `${prefix}${i}`;
            if (!exclude.has(name))
              return name;
          }
        }
        function createNodeAnchors(doc, prefix) {
          const aliasObjects = [];
          const sourceObjects = /* @__PURE__ */ new Map();
          let prevAnchors = null;
          return {
            onAnchor: (source) => {
              aliasObjects.push(source);
              prevAnchors ?? (prevAnchors = anchorNames(doc));
              const anchor = findNewAnchor(prefix, prevAnchors);
              prevAnchors.add(anchor);
              return anchor;
            },
            /**
             * With circular references, the source node is only resolved after all
             * of its child nodes are. This is why anchors are set only after all of
             * the nodes have been created.
             */
            setAnchors: () => {
              for (const source of aliasObjects) {
                const ref = sourceObjects.get(source);
                if (typeof ref === "object" && ref.anchor && (identity.isScalar(ref.node) || identity.isCollection(ref.node))) {
                  ref.node.anchor = ref.anchor;
                } else {
                  const error = new Error("Failed to resolve repeated object (this should not happen)");
                  error.source = source;
                  throw error;
                }
              }
            },
            sourceObjects
          };
        }
        exports22.anchorIsValid = anchorIsValid;
        exports22.anchorNames = anchorNames;
        exports22.createNodeAnchors = createNodeAnchors;
        exports22.findNewAnchor = findNewAnchor;
      }
    });
    var require_applyReviver = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/doc/applyReviver.js"(exports22) {
        "use strict";
        function applyReviver(reviver, obj, key, val) {
          if (val && typeof val === "object") {
            if (Array.isArray(val)) {
              for (let i = 0, len = val.length; i < len; ++i) {
                const v0 = val[i];
                const v1 = applyReviver(reviver, val, String(i), v0);
                if (v1 === void 0)
                  delete val[i];
                else if (v1 !== v0)
                  val[i] = v1;
              }
            } else if (val instanceof Map) {
              for (const k of Array.from(val.keys())) {
                const v0 = val.get(k);
                const v1 = applyReviver(reviver, val, k, v0);
                if (v1 === void 0)
                  val.delete(k);
                else if (v1 !== v0)
                  val.set(k, v1);
              }
            } else if (val instanceof Set) {
              for (const v0 of Array.from(val)) {
                const v1 = applyReviver(reviver, val, v0, v0);
                if (v1 === void 0)
                  val.delete(v0);
                else if (v1 !== v0) {
                  val.delete(v0);
                  val.add(v1);
                }
              }
            } else {
              for (const [k, v0] of Object.entries(val)) {
                const v1 = applyReviver(reviver, val, k, v0);
                if (v1 === void 0)
                  delete val[k];
                else if (v1 !== v0)
                  val[k] = v1;
              }
            }
          }
          return reviver.call(obj, key, val);
        }
        exports22.applyReviver = applyReviver;
      }
    });
    var require_toJS = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/toJS.js"(exports22) {
        "use strict";
        var identity = require_identity();
        function toJS(value, arg, ctx) {
          if (Array.isArray(value))
            return value.map((v, i) => toJS(v, String(i), ctx));
          if (value && typeof value.toJSON === "function") {
            if (!ctx || !identity.hasAnchor(value))
              return value.toJSON(arg, ctx);
            const data = { aliasCount: 0, count: 1, res: void 0 };
            ctx.anchors.set(value, data);
            ctx.onCreate = (res2) => {
              data.res = res2;
              delete ctx.onCreate;
            };
            const res = value.toJSON(arg, ctx);
            if (ctx.onCreate)
              ctx.onCreate(res);
            return res;
          }
          if (typeof value === "bigint" && !ctx?.keep)
            return Number(value);
          return value;
        }
        exports22.toJS = toJS;
      }
    });
    var require_Node = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/Node.js"(exports22) {
        "use strict";
        var applyReviver = require_applyReviver();
        var identity = require_identity();
        var toJS = require_toJS();
        var NodeBase = class {
          constructor(type) {
            Object.defineProperty(this, identity.NODE_TYPE, { value: type });
          }
          /** Create a copy of this node.  */
          clone() {
            const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
            if (this.range)
              copy.range = this.range.slice();
            return copy;
          }
          /** A plain JavaScript representation of this node. */
          toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
            if (!identity.isDocument(doc))
              throw new TypeError("A document argument is required");
            const ctx = {
              anchors: /* @__PURE__ */ new Map(),
              doc,
              keep: true,
              mapAsMap: mapAsMap === true,
              mapKeyWarned: false,
              maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
            };
            const res = toJS.toJS(this, "", ctx);
            if (typeof onAnchor === "function")
              for (const { count, res: res2 } of ctx.anchors.values())
                onAnchor(res2, count);
            return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
          }
        };
        exports22.NodeBase = NodeBase;
      }
    });
    var require_Alias = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/Alias.js"(exports22) {
        "use strict";
        var anchors = require_anchors();
        var visit = require_visit();
        var identity = require_identity();
        var Node = require_Node();
        var toJS = require_toJS();
        var Alias = class extends Node.NodeBase {
          constructor(source) {
            super(identity.ALIAS);
            this.source = source;
            Object.defineProperty(this, "tag", {
              set() {
                throw new Error("Alias nodes cannot have tags");
              }
            });
          }
          /**
           * Resolve the value of this alias within `doc`, finding the last
           * instance of the `source` anchor before this node.
           */
          resolve(doc, ctx) {
            if (ctx?.maxAliasCount === 0)
              throw new ReferenceError("Alias resolution is disabled");
            let nodes;
            if (ctx?.aliasResolveCache) {
              nodes = ctx.aliasResolveCache;
            } else {
              nodes = [];
              visit.visit(doc, {
                Node: (_key, node) => {
                  if (identity.isAlias(node) || identity.hasAnchor(node))
                    nodes.push(node);
                }
              });
              if (ctx)
                ctx.aliasResolveCache = nodes;
            }
            let found = void 0;
            for (const node of nodes) {
              if (node === this)
                break;
              if (node.anchor === this.source)
                found = node;
            }
            if (found && ctx) {
              const { anchors: anchors2, doc: doc2, maxAliasCount } = ctx;
              let data = anchors2.get(found);
              if (!data) {
                toJS.toJS(found, null, ctx);
                data = anchors2.get(found);
              }
              if (data?.res === void 0) {
                const msg = "This should not happen: Alias anchor was not resolved?";
                throw new ReferenceError(msg);
              }
              if (maxAliasCount >= 0) {
                data.count += 1;
                if (data.aliasCount === 0)
                  data.aliasCount = getAliasCount(doc2, found, anchors2);
                if (data.count * data.aliasCount > maxAliasCount) {
                  const msg = "Excessive alias count indicates a resource exhaustion attack";
                  throw new ReferenceError(msg);
                }
              }
            }
            return found;
          }
          toJSON(_arg, ctx) {
            if (!ctx)
              return { source: this.source };
            const source = this.resolve(ctx.doc, ctx);
            if (!source) {
              const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
              throw new ReferenceError(msg);
            }
            return ctx.anchors.get(source).res;
          }
          toString(ctx, _onComment, _onChompKeep) {
            const src = `*${this.source}`;
            if (ctx) {
              anchors.anchorIsValid(this.source);
              if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
                const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
                throw new Error(msg);
              }
              if (ctx.implicitKey)
                return `${src} `;
            }
            return src;
          }
        };
        function getAliasCount(doc, node, anchors2) {
          if (identity.isAlias(node)) {
            const source = node.resolve(doc);
            const anchor = anchors2 && source && anchors2.get(source);
            return anchor ? anchor.count * anchor.aliasCount : 0;
          } else if (identity.isCollection(node)) {
            let count = 0;
            for (const item of node.items) {
              const c = getAliasCount(doc, item, anchors2);
              if (c > count)
                count = c;
            }
            return count;
          } else if (identity.isPair(node)) {
            const kc = getAliasCount(doc, node.key, anchors2);
            const vc = getAliasCount(doc, node.value, anchors2);
            return Math.max(kc, vc);
          }
          return 1;
        }
        exports22.Alias = Alias;
      }
    });
    var require_Scalar = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/Scalar.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var Node = require_Node();
        var toJS = require_toJS();
        var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";
        var Scalar = class extends Node.NodeBase {
          constructor(value) {
            super(identity.SCALAR);
            this.value = value;
          }
          toJSON(arg, ctx) {
            return ctx?.keep ? this.value : toJS.toJS(this.value, arg, ctx);
          }
          toString() {
            return String(this.value);
          }
        };
        Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
        Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
        Scalar.PLAIN = "PLAIN";
        Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
        Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";
        exports22.Scalar = Scalar;
        exports22.isScalarValue = isScalarValue;
      }
    });
    var require_createNode = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/doc/createNode.js"(exports22) {
        "use strict";
        var Alias = require_Alias();
        var identity = require_identity();
        var Scalar = require_Scalar();
        var defaultTagPrefix = "tag:yaml.org,2002:";
        function findTagObject(value, tagName, tags) {
          if (tagName) {
            const match = tags.filter((t) => t.tag === tagName);
            const tagObj = match.find((t) => !t.format) ?? match[0];
            if (!tagObj)
              throw new Error(`Tag ${tagName} not found`);
            return tagObj;
          }
          return tags.find((t) => t.identify?.(value) && !t.format);
        }
        function createNode(value, tagName, ctx) {
          if (identity.isDocument(value))
            value = value.contents;
          if (identity.isNode(value))
            return value;
          if (identity.isPair(value)) {
            const map = ctx.schema[identity.MAP].createNode?.(ctx.schema, null, ctx);
            map.items.push(value);
            return map;
          }
          if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
            value = value.valueOf();
          }
          const { aliasDuplicateObjects, onAnchor, onTagObj, schema, sourceObjects } = ctx;
          let ref = void 0;
          if (aliasDuplicateObjects && value && typeof value === "object") {
            ref = sourceObjects.get(value);
            if (ref) {
              ref.anchor ?? (ref.anchor = onAnchor(value));
              return new Alias.Alias(ref.anchor);
            } else {
              ref = { anchor: null, node: null };
              sourceObjects.set(value, ref);
            }
          }
          if (tagName?.startsWith("!!"))
            tagName = defaultTagPrefix + tagName.slice(2);
          let tagObj = findTagObject(value, tagName, schema.tags);
          if (!tagObj) {
            if (value && typeof value.toJSON === "function") {
              value = value.toJSON();
            }
            if (!value || typeof value !== "object") {
              const node2 = new Scalar.Scalar(value);
              if (ref)
                ref.node = node2;
              return node2;
            }
            tagObj = value instanceof Map ? schema[identity.MAP] : Symbol.iterator in Object(value) ? schema[identity.SEQ] : schema[identity.MAP];
          }
          if (onTagObj) {
            onTagObj(tagObj);
            delete ctx.onTagObj;
          }
          const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar.Scalar(value);
          if (tagName)
            node.tag = tagName;
          else if (!tagObj.default)
            node.tag = tagObj.tag;
          if (ref)
            ref.node = node;
          return node;
        }
        exports22.createNode = createNode;
      }
    });
    var require_Collection = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/Collection.js"(exports22) {
        "use strict";
        var createNode = require_createNode();
        var identity = require_identity();
        var Node = require_Node();
        function collectionFromPath(schema, path2, value) {
          let v = value;
          for (let i = path2.length - 1; i >= 0; --i) {
            const k = path2[i];
            if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
              const a = [];
              a[k] = v;
              v = a;
            } else {
              v = /* @__PURE__ */ new Map([[k, v]]);
            }
          }
          return createNode.createNode(v, void 0, {
            aliasDuplicateObjects: false,
            keepUndefined: false,
            onAnchor: () => {
              throw new Error("This should not happen, please report a bug.");
            },
            schema,
            sourceObjects: /* @__PURE__ */ new Map()
          });
        }
        var isEmptyPath = (path2) => path2 == null || typeof path2 === "object" && !!path2[Symbol.iterator]().next().done;
        var Collection = class extends Node.NodeBase {
          constructor(type, schema) {
            super(type);
            Object.defineProperty(this, "schema", {
              value: schema,
              configurable: true,
              enumerable: false,
              writable: true
            });
          }
          /**
           * Create a copy of this collection.
           *
           * @param schema - If defined, overwrites the original's schema
           */
          clone(schema) {
            const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
            if (schema)
              copy.schema = schema;
            copy.items = copy.items.map((it) => identity.isNode(it) || identity.isPair(it) ? it.clone(schema) : it);
            if (this.range)
              copy.range = this.range.slice();
            return copy;
          }
          /**
           * Adds a value to the collection. For `!!map` and `!!omap` the value must
           * be a Pair instance or a `{ key, value }` object, which may not have a key
           * that already exists in the map.
           */
          addIn(path2, value) {
            if (isEmptyPath(path2))
              this.add(value);
            else {
              const [key, ...rest] = path2;
              const node = this.get(key, true);
              if (identity.isCollection(node))
                node.addIn(rest, value);
              else if (node === void 0 && this.schema)
                this.set(key, collectionFromPath(this.schema, rest, value));
              else
                throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
            }
          }
          /**
           * Removes a value from the collection.
           * @returns `true` if the item was found and removed.
           */
          deleteIn(path2) {
            const [key, ...rest] = path2;
            if (rest.length === 0)
              return this.delete(key);
            const node = this.get(key, true);
            if (identity.isCollection(node))
              return node.deleteIn(rest);
            else
              throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
          }
          /**
           * Returns item at `key`, or `undefined` if not found. By default unwraps
           * scalar values from their surrounding node; to disable set `keepScalar` to
           * `true` (collections are always returned intact).
           */
          getIn(path2, keepScalar) {
            const [key, ...rest] = path2;
            const node = this.get(key, true);
            if (rest.length === 0)
              return !keepScalar && identity.isScalar(node) ? node.value : node;
            else
              return identity.isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
          }
          hasAllNullValues(allowScalar) {
            return this.items.every((node) => {
              if (!identity.isPair(node))
                return false;
              const n = node.value;
              return n == null || allowScalar && identity.isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
            });
          }
          /**
           * Checks if the collection includes a value with the key `key`.
           */
          hasIn(path2) {
            const [key, ...rest] = path2;
            if (rest.length === 0)
              return this.has(key);
            const node = this.get(key, true);
            return identity.isCollection(node) ? node.hasIn(rest) : false;
          }
          /**
           * Sets a value in this collection. For `!!set`, `value` needs to be a
           * boolean to add/remove the item from the set.
           */
          setIn(path2, value) {
            const [key, ...rest] = path2;
            if (rest.length === 0) {
              this.set(key, value);
            } else {
              const node = this.get(key, true);
              if (identity.isCollection(node))
                node.setIn(rest, value);
              else if (node === void 0 && this.schema)
                this.set(key, collectionFromPath(this.schema, rest, value));
              else
                throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
            }
          }
        };
        exports22.Collection = Collection;
        exports22.collectionFromPath = collectionFromPath;
        exports22.isEmptyPath = isEmptyPath;
      }
    });
    var require_stringifyComment = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/stringify/stringifyComment.js"(exports22) {
        "use strict";
        var stringifyComment = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
        function indentComment(comment, indent) {
          if (/^\n+$/.test(comment))
            return comment.substring(1);
          return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
        }
        var lineComment = (str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;
        exports22.indentComment = indentComment;
        exports22.lineComment = lineComment;
        exports22.stringifyComment = stringifyComment;
      }
    });
    var require_foldFlowLines = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/stringify/foldFlowLines.js"(exports22) {
        "use strict";
        var FOLD_FLOW = "flow";
        var FOLD_BLOCK = "block";
        var FOLD_QUOTED = "quoted";
        function foldFlowLines(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
          if (!lineWidth || lineWidth < 0)
            return text;
          if (lineWidth < minContentWidth)
            minContentWidth = 0;
          const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
          if (text.length <= endStep)
            return text;
          const folds = [];
          const escapedFolds = {};
          let end = lineWidth - indent.length;
          if (typeof indentAtStart === "number") {
            if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
              folds.push(0);
            else
              end = lineWidth - indentAtStart;
          }
          let split = void 0;
          let prev = void 0;
          let overflow = false;
          let i = -1;
          let escStart = -1;
          let escEnd = -1;
          if (mode === FOLD_BLOCK) {
            i = consumeMoreIndentedLines(text, i, indent.length);
            if (i !== -1)
              end = i + endStep;
          }
          for (let ch; ch = text[i += 1]; ) {
            if (mode === FOLD_QUOTED && ch === "\\") {
              escStart = i;
              switch (text[i + 1]) {
                case "x":
                  i += 3;
                  break;
                case "u":
                  i += 5;
                  break;
                case "U":
                  i += 9;
                  break;
                default:
                  i += 1;
              }
              escEnd = i;
            }
            if (ch === "\n") {
              if (mode === FOLD_BLOCK)
                i = consumeMoreIndentedLines(text, i, indent.length);
              end = i + indent.length + endStep;
              split = void 0;
            } else {
              if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
                const next = text[i + 1];
                if (next && next !== " " && next !== "\n" && next !== "	")
                  split = i;
              }
              if (i >= end) {
                if (split) {
                  folds.push(split);
                  end = split + endStep;
                  split = void 0;
                } else if (mode === FOLD_QUOTED) {
                  while (prev === " " || prev === "	") {
                    prev = ch;
                    ch = text[i += 1];
                    overflow = true;
                  }
                  const j = i > escEnd + 1 ? i - 2 : escStart - 1;
                  if (escapedFolds[j])
                    return text;
                  folds.push(j);
                  escapedFolds[j] = true;
                  end = j + endStep;
                  split = void 0;
                } else {
                  overflow = true;
                }
              }
            }
            prev = ch;
          }
          if (overflow && onOverflow)
            onOverflow();
          if (folds.length === 0)
            return text;
          if (onFold)
            onFold();
          let res = text.slice(0, folds[0]);
          for (let i2 = 0; i2 < folds.length; ++i2) {
            const fold = folds[i2];
            const end2 = folds[i2 + 1] || text.length;
            if (fold === 0)
              res = `
${indent}${text.slice(0, end2)}`;
            else {
              if (mode === FOLD_QUOTED && escapedFolds[fold])
                res += `${text[fold]}\\`;
              res += `
${indent}${text.slice(fold + 1, end2)}`;
            }
          }
          return res;
        }
        function consumeMoreIndentedLines(text, i, indent) {
          let end = i;
          let start = i + 1;
          let ch = text[start];
          while (ch === " " || ch === "	") {
            if (i < start + indent) {
              ch = text[++i];
            } else {
              do {
                ch = text[++i];
              } while (ch && ch !== "\n");
              end = i;
              start = i + 1;
              ch = text[start];
            }
          }
          return end;
        }
        exports22.FOLD_BLOCK = FOLD_BLOCK;
        exports22.FOLD_FLOW = FOLD_FLOW;
        exports22.FOLD_QUOTED = FOLD_QUOTED;
        exports22.foldFlowLines = foldFlowLines;
      }
    });
    var require_stringifyString = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/stringify/stringifyString.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        var foldFlowLines = require_foldFlowLines();
        var getFoldOptions = (ctx, isBlock) => ({
          indentAtStart: isBlock ? ctx.indent.length : ctx.indentAtStart,
          lineWidth: ctx.options.lineWidth,
          minContentWidth: ctx.options.minContentWidth
        });
        var containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
        function lineLengthOverLimit(str, lineWidth, indentLength) {
          if (!lineWidth || lineWidth < 0)
            return false;
          const limit = lineWidth - indentLength;
          const strLen = str.length;
          if (strLen <= limit)
            return false;
          for (let i = 0, start = 0; i < strLen; ++i) {
            if (str[i] === "\n") {
              if (i - start > limit)
                return true;
              start = i + 1;
              if (strLen - start <= limit)
                return false;
            }
          }
          return true;
        }
        function doubleQuotedString(value, ctx) {
          const json = JSON.stringify(value);
          if (ctx.options.doubleQuotedAsJSON)
            return json;
          const { implicitKey } = ctx;
          const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
          const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
          let str = "";
          let start = 0;
          for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
            if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
              str += json.slice(start, i) + "\\ ";
              i += 1;
              start = i;
              ch = "\\";
            }
            if (ch === "\\")
              switch (json[i + 1]) {
                case "u":
                  {
                    str += json.slice(start, i);
                    const code = json.substr(i + 2, 4);
                    switch (code) {
                      case "0000":
                        str += "\\0";
                        break;
                      case "0007":
                        str += "\\a";
                        break;
                      case "000b":
                        str += "\\v";
                        break;
                      case "001b":
                        str += "\\e";
                        break;
                      case "0085":
                        str += "\\N";
                        break;
                      case "00a0":
                        str += "\\_";
                        break;
                      case "2028":
                        str += "\\L";
                        break;
                      case "2029":
                        str += "\\P";
                        break;
                      default:
                        if (code.substr(0, 2) === "00")
                          str += "\\x" + code.substr(2);
                        else
                          str += json.substr(i, 6);
                    }
                    i += 5;
                    start = i + 1;
                  }
                  break;
                case "n":
                  if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
                    i += 1;
                  } else {
                    str += json.slice(start, i) + "\n\n";
                    while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                      str += "\n";
                      i += 2;
                    }
                    str += indent;
                    if (json[i + 2] === " ")
                      str += "\\";
                    i += 1;
                    start = i + 1;
                  }
                  break;
                default:
                  i += 1;
              }
          }
          str = start ? str + json.slice(start) : json;
          return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_QUOTED, getFoldOptions(ctx, false));
        }
        function singleQuotedString(value, ctx) {
          if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
            return doubleQuotedString(value, ctx);
          const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
          const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
          return ctx.implicitKey ? res : foldFlowLines.foldFlowLines(res, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
        }
        function quotedString(value, ctx) {
          const { singleQuote } = ctx.options;
          let qs;
          if (singleQuote === false)
            qs = doubleQuotedString;
          else {
            const hasDouble = value.includes('"');
            const hasSingle = value.includes("'");
            if (hasDouble && !hasSingle)
              qs = singleQuotedString;
            else if (hasSingle && !hasDouble)
              qs = doubleQuotedString;
            else
              qs = singleQuote ? singleQuotedString : doubleQuotedString;
          }
          return qs(value, ctx);
        }
        var blockEndNewlines;
        try {
          blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
        } catch {
          blockEndNewlines = /\n+(?!\n|$)/g;
        }
        function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
          const { blockQuote, commentString, lineWidth } = ctx.options;
          if (!blockQuote || /\n[\t ]+$/.test(value)) {
            return quotedString(value, ctx);
          }
          const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
          const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.Scalar.BLOCK_FOLDED ? false : type === Scalar.Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
          if (!value)
            return literal ? "|\n" : ">\n";
          let chomp;
          let endStart;
          for (endStart = value.length; endStart > 0; --endStart) {
            const ch = value[endStart - 1];
            if (ch !== "\n" && ch !== "	" && ch !== " ")
              break;
          }
          let end = value.substring(endStart);
          const endNlPos = end.indexOf("\n");
          if (endNlPos === -1) {
            chomp = "-";
          } else if (value === end || endNlPos !== end.length - 1) {
            chomp = "+";
            if (onChompKeep)
              onChompKeep();
          } else {
            chomp = "";
          }
          if (end) {
            value = value.slice(0, -end.length);
            if (end[end.length - 1] === "\n")
              end = end.slice(0, -1);
            end = end.replace(blockEndNewlines, `$&${indent}`);
          }
          let startWithSpace = false;
          let startEnd;
          let startNlPos = -1;
          for (startEnd = 0; startEnd < value.length; ++startEnd) {
            const ch = value[startEnd];
            if (ch === " ")
              startWithSpace = true;
            else if (ch === "\n")
              startNlPos = startEnd;
            else
              break;
          }
          let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
          if (start) {
            value = value.substring(start.length);
            start = start.replace(/\n+/g, `$&${indent}`);
          }
          const indentSize = indent ? "2" : "1";
          let header = (startWithSpace ? indentSize : "") + chomp;
          if (comment) {
            header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
            if (onComment)
              onComment();
          }
          if (!literal) {
            const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
            let literalFallback = false;
            const foldOptions = getFoldOptions(ctx, true);
            if (blockQuote !== "folded" && type !== Scalar.Scalar.BLOCK_FOLDED) {
              foldOptions.onOverflow = () => {
                literalFallback = true;
              };
            }
            const body = foldFlowLines.foldFlowLines(`${start}${foldedValue}${end}`, indent, foldFlowLines.FOLD_BLOCK, foldOptions);
            if (!literalFallback)
              return `>${header}
${indent}${body}`;
          }
          value = value.replace(/\n+/g, `$&${indent}`);
          return `|${header}
${indent}${start}${value}${end}`;
        }
        function plainString(item, ctx, onComment, onChompKeep) {
          const { type, value } = item;
          const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
          if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
            return quotedString(value, ctx);
          }
          if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
            return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
          }
          if (!implicitKey && !inFlow && type !== Scalar.Scalar.PLAIN && value.includes("\n")) {
            return blockString(item, ctx, onComment, onChompKeep);
          }
          if (containsDocumentMarker(value)) {
            if (indent === "") {
              ctx.forceBlockIndent = true;
              return blockString(item, ctx, onComment, onChompKeep);
            } else if (implicitKey && indent === indentStep) {
              return quotedString(value, ctx);
            }
          }
          const str = value.replace(/\n+/g, `$&
${indent}`);
          if (actualString) {
            const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
            const { compat, tags } = ctx.doc.schema;
            if (tags.some(test) || compat?.some(test))
              return quotedString(value, ctx);
          }
          return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
        }
        function stringifyString(item, ctx, onComment, onChompKeep) {
          const { implicitKey, inFlow } = ctx;
          const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
          let { type } = item;
          if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
            if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
              type = Scalar.Scalar.QUOTE_DOUBLE;
          }
          const _stringify = (_type) => {
            switch (_type) {
              case Scalar.Scalar.BLOCK_FOLDED:
              case Scalar.Scalar.BLOCK_LITERAL:
                return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
              case Scalar.Scalar.QUOTE_DOUBLE:
                return doubleQuotedString(ss.value, ctx);
              case Scalar.Scalar.QUOTE_SINGLE:
                return singleQuotedString(ss.value, ctx);
              case Scalar.Scalar.PLAIN:
                return plainString(ss, ctx, onComment, onChompKeep);
              default:
                return null;
            }
          };
          let res = _stringify(type);
          if (res === null) {
            const { defaultKeyType, defaultStringType } = ctx.options;
            const t = implicitKey && defaultKeyType || defaultStringType;
            res = _stringify(t);
            if (res === null)
              throw new Error(`Unsupported default string type ${t}`);
          }
          return res;
        }
        exports22.stringifyString = stringifyString;
      }
    });
    var require_stringify = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/stringify/stringify.js"(exports22) {
        "use strict";
        var anchors = require_anchors();
        var identity = require_identity();
        var stringifyComment = require_stringifyComment();
        var stringifyString = require_stringifyString();
        function createStringifyContext(doc, options) {
          const opt = Object.assign({
            blockQuote: true,
            commentString: stringifyComment.stringifyComment,
            defaultKeyType: null,
            defaultStringType: "PLAIN",
            directives: null,
            doubleQuotedAsJSON: false,
            doubleQuotedMinMultiLineLength: 40,
            falseStr: "false",
            flowCollectionPadding: true,
            indentSeq: true,
            lineWidth: 80,
            minContentWidth: 20,
            nullStr: "null",
            simpleKeys: false,
            singleQuote: null,
            trailingComma: false,
            trueStr: "true",
            verifyAliasOrder: true
          }, doc.schema.toStringOptions, options);
          let inFlow;
          switch (opt.collectionStyle) {
            case "block":
              inFlow = false;
              break;
            case "flow":
              inFlow = true;
              break;
            default:
              inFlow = null;
          }
          return {
            anchors: /* @__PURE__ */ new Set(),
            doc,
            flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
            indent: "",
            indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
            inFlow,
            options: opt
          };
        }
        function getTagObject(tags, item) {
          if (item.tag) {
            const match = tags.filter((t) => t.tag === item.tag);
            if (match.length > 0)
              return match.find((t) => t.format === item.format) ?? match[0];
          }
          let tagObj = void 0;
          let obj;
          if (identity.isScalar(item)) {
            obj = item.value;
            let match = tags.filter((t) => t.identify?.(obj));
            if (match.length > 1) {
              const testMatch = match.filter((t) => t.test);
              if (testMatch.length > 0)
                match = testMatch;
            }
            tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
          } else {
            obj = item;
            tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
          }
          if (!tagObj) {
            const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
            throw new Error(`Tag not resolved for ${name} value`);
          }
          return tagObj;
        }
        function stringifyProps(node, tagObj, { anchors: anchors$1, doc }) {
          if (!doc.directives)
            return "";
          const props = [];
          const anchor = (identity.isScalar(node) || identity.isCollection(node)) && node.anchor;
          if (anchor && anchors.anchorIsValid(anchor)) {
            anchors$1.add(anchor);
            props.push(`&${anchor}`);
          }
          const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
          if (tag)
            props.push(doc.directives.tagString(tag));
          return props.join(" ");
        }
        function stringify(item, ctx, onComment, onChompKeep) {
          if (identity.isPair(item))
            return item.toString(ctx, onComment, onChompKeep);
          if (identity.isAlias(item)) {
            if (ctx.doc.directives)
              return item.toString(ctx);
            if (ctx.resolvedAliases?.has(item)) {
              throw new TypeError(`Cannot stringify circular structure without alias nodes`);
            } else {
              if (ctx.resolvedAliases)
                ctx.resolvedAliases.add(item);
              else
                ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
              item = item.resolve(ctx.doc);
            }
          }
          let tagObj = void 0;
          const node = identity.isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
          tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
          const props = stringifyProps(node, tagObj, ctx);
          if (props.length > 0)
            ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
          const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : identity.isScalar(node) ? stringifyString.stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
          if (!props)
            return str;
          return identity.isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
        }
        exports22.createStringifyContext = createStringifyContext;
        exports22.stringify = stringify;
      }
    });
    var require_stringifyPair = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/stringify/stringifyPair.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var Scalar = require_Scalar();
        var stringify = require_stringify();
        var stringifyComment = require_stringifyComment();
        function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
          const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
          let keyComment = identity.isNode(key) && key.comment || null;
          if (simpleKeys) {
            if (keyComment) {
              throw new Error("With simple keys, key nodes cannot have comments");
            }
            if (identity.isCollection(key) || !identity.isNode(key) && typeof key === "object") {
              const msg = "With simple keys, collection cannot be used as a key value";
              throw new Error(msg);
            }
          }
          let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || identity.isCollection(key) || (identity.isScalar(key) ? key.type === Scalar.Scalar.BLOCK_FOLDED || key.type === Scalar.Scalar.BLOCK_LITERAL : typeof key === "object"));
          ctx = Object.assign({}, ctx, {
            allNullValues: false,
            implicitKey: !explicitKey && (simpleKeys || !allNullValues),
            indent: indent + indentStep
          });
          let keyCommentDone = false;
          let chompKeep = false;
          let str = stringify.stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
          if (!explicitKey && !ctx.inFlow && str.length > 1024) {
            if (simpleKeys)
              throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
            explicitKey = true;
          }
          if (ctx.inFlow) {
            if (allNullValues || value == null) {
              if (keyCommentDone && onComment)
                onComment();
              return str === "" ? "?" : explicitKey ? `? ${str}` : str;
            }
          } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
            str = `? ${str}`;
            if (keyComment && !keyCommentDone) {
              str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
            } else if (chompKeep && onChompKeep)
              onChompKeep();
            return str;
          }
          if (keyCommentDone)
            keyComment = null;
          if (explicitKey) {
            if (keyComment)
              str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
            str = `? ${str}
${indent}:`;
          } else {
            str = `${str}:`;
            if (keyComment)
              str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
          }
          let vsb, vcb, valueComment;
          if (identity.isNode(value)) {
            vsb = !!value.spaceBefore;
            vcb = value.commentBefore;
            valueComment = value.comment;
          } else {
            vsb = false;
            vcb = null;
            valueComment = null;
            if (value && typeof value === "object")
              value = doc.createNode(value);
          }
          ctx.implicitKey = false;
          if (!explicitKey && !keyComment && identity.isScalar(value))
            ctx.indentAtStart = str.length + 1;
          chompKeep = false;
          if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && identity.isSeq(value) && !value.flow && !value.tag && !value.anchor) {
            ctx.indent = ctx.indent.substring(2);
          }
          let valueCommentDone = false;
          const valueStr = stringify.stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
          let ws = " ";
          if (keyComment || vsb || vcb) {
            ws = vsb ? "\n" : "";
            if (vcb) {
              const cs = commentString(vcb);
              ws += `
${stringifyComment.indentComment(cs, ctx.indent)}`;
            }
            if (valueStr === "" && !ctx.inFlow) {
              if (ws === "\n" && valueComment)
                ws = "\n\n";
            } else {
              ws += `
${ctx.indent}`;
            }
          } else if (!explicitKey && identity.isCollection(value)) {
            const vs0 = valueStr[0];
            const nl0 = valueStr.indexOf("\n");
            const hasNewline = nl0 !== -1;
            const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
            if (hasNewline || !flow) {
              let hasPropsLine = false;
              if (hasNewline && (vs0 === "&" || vs0 === "!")) {
                let sp0 = valueStr.indexOf(" ");
                if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
                  sp0 = valueStr.indexOf(" ", sp0 + 1);
                }
                if (sp0 === -1 || nl0 < sp0)
                  hasPropsLine = true;
              }
              if (!hasPropsLine)
                ws = `
${ctx.indent}`;
            }
          } else if (valueStr === "" || valueStr[0] === "\n") {
            ws = "";
          }
          str += ws + valueStr;
          if (ctx.inFlow) {
            if (valueCommentDone && onComment)
              onComment();
          } else if (valueComment && !valueCommentDone) {
            str += stringifyComment.lineComment(str, ctx.indent, commentString(valueComment));
          } else if (chompKeep && onChompKeep) {
            onChompKeep();
          }
          return str;
        }
        exports22.stringifyPair = stringifyPair;
      }
    });
    var require_log = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/log.js"(exports22) {
        "use strict";
        var node_process = require("process");
        function debug(logLevel, ...messages) {
          if (logLevel === "debug")
            console.log(...messages);
        }
        function warn(logLevel, warning) {
          if (logLevel === "debug" || logLevel === "warn") {
            if (typeof node_process.emitWarning === "function")
              node_process.emitWarning(warning);
            else
              console.warn(warning);
          }
        }
        exports22.debug = debug;
        exports22.warn = warn;
      }
    });
    var require_merge = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/merge.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var Scalar = require_Scalar();
        var MERGE_KEY = "<<";
        var merge = {
          identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
          default: "key",
          tag: "tag:yaml.org,2002:merge",
          test: /^<<$/,
          resolve: () => Object.assign(new Scalar.Scalar(Symbol(MERGE_KEY)), {
            addToJSMap: addMergeToJSMap
          }),
          stringify: () => MERGE_KEY
        };
        var isMergeKey = (ctx, key) => (merge.identify(key) || identity.isScalar(key) && (!key.type || key.type === Scalar.Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
        function addMergeToJSMap(ctx, map, value) {
          const source = resolveAliasValue(ctx, value);
          if (identity.isSeq(source))
            for (const it of source.items)
              mergeValue(ctx, map, it);
          else if (Array.isArray(source))
            for (const it of source)
              mergeValue(ctx, map, it);
          else
            mergeValue(ctx, map, source);
        }
        function mergeValue(ctx, map, value) {
          const source = resolveAliasValue(ctx, value);
          if (!identity.isMap(source))
            throw new Error("Merge sources must be maps or map aliases");
          const srcMap = source.toJSON(null, ctx, Map);
          for (const [key, value2] of srcMap) {
            if (map instanceof Map) {
              if (!map.has(key))
                map.set(key, value2);
            } else if (map instanceof Set) {
              map.add(key);
            } else if (!Object.prototype.hasOwnProperty.call(map, key)) {
              Object.defineProperty(map, key, {
                value: value2,
                writable: true,
                enumerable: true,
                configurable: true
              });
            }
          }
          return map;
        }
        function resolveAliasValue(ctx, value) {
          return ctx && identity.isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
        }
        exports22.addMergeToJSMap = addMergeToJSMap;
        exports22.isMergeKey = isMergeKey;
        exports22.merge = merge;
      }
    });
    var require_addPairToJSMap = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/addPairToJSMap.js"(exports22) {
        "use strict";
        var log = require_log();
        var merge = require_merge();
        var stringify = require_stringify();
        var identity = require_identity();
        var toJS = require_toJS();
        function addPairToJSMap(ctx, map, { key, value }) {
          if (identity.isNode(key) && key.addToJSMap)
            key.addToJSMap(ctx, map, value);
          else if (merge.isMergeKey(ctx, key))
            merge.addMergeToJSMap(ctx, map, value);
          else {
            const jsKey = toJS.toJS(key, "", ctx);
            if (map instanceof Map) {
              map.set(jsKey, toJS.toJS(value, jsKey, ctx));
            } else if (map instanceof Set) {
              map.add(jsKey);
            } else {
              const stringKey = stringifyKey(key, jsKey, ctx);
              const jsValue = toJS.toJS(value, stringKey, ctx);
              if (stringKey in map)
                Object.defineProperty(map, stringKey, {
                  value: jsValue,
                  writable: true,
                  enumerable: true,
                  configurable: true
                });
              else
                map[stringKey] = jsValue;
            }
          }
          return map;
        }
        function stringifyKey(key, jsKey, ctx) {
          if (jsKey === null)
            return "";
          if (typeof jsKey !== "object")
            return String(jsKey);
          if (identity.isNode(key) && ctx?.doc) {
            const strCtx = stringify.createStringifyContext(ctx.doc, {});
            strCtx.anchors = /* @__PURE__ */ new Set();
            for (const node of ctx.anchors.keys())
              strCtx.anchors.add(node.anchor);
            strCtx.inFlow = true;
            strCtx.inStringifyKey = true;
            const strKey = key.toString(strCtx);
            if (!ctx.mapKeyWarned) {
              let jsonStr = JSON.stringify(strKey);
              if (jsonStr.length > 40)
                jsonStr = jsonStr.substring(0, 36) + '..."';
              log.warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
              ctx.mapKeyWarned = true;
            }
            return strKey;
          }
          return JSON.stringify(jsKey);
        }
        exports22.addPairToJSMap = addPairToJSMap;
      }
    });
    var require_Pair = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/Pair.js"(exports22) {
        "use strict";
        var createNode = require_createNode();
        var stringifyPair = require_stringifyPair();
        var addPairToJSMap = require_addPairToJSMap();
        var identity = require_identity();
        function createPair(key, value, ctx) {
          const k = createNode.createNode(key, void 0, ctx);
          const v = createNode.createNode(value, void 0, ctx);
          return new Pair(k, v);
        }
        var Pair = class _Pair {
          constructor(key, value = null) {
            Object.defineProperty(this, identity.NODE_TYPE, { value: identity.PAIR });
            this.key = key;
            this.value = value;
          }
          clone(schema) {
            let { key, value } = this;
            if (identity.isNode(key))
              key = key.clone(schema);
            if (identity.isNode(value))
              value = value.clone(schema);
            return new _Pair(key, value);
          }
          toJSON(_, ctx) {
            const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
            return addPairToJSMap.addPairToJSMap(ctx, pair, this);
          }
          toString(ctx, onComment, onChompKeep) {
            return ctx?.doc ? stringifyPair.stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
          }
        };
        exports22.Pair = Pair;
        exports22.createPair = createPair;
      }
    });
    var require_stringifyCollection = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/stringify/stringifyCollection.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var stringify = require_stringify();
        var stringifyComment = require_stringifyComment();
        function stringifyCollection(collection, ctx, options) {
          const flow = ctx.inFlow ?? collection.flow;
          const stringify2 = flow ? stringifyFlowCollection : stringifyBlockCollection;
          return stringify2(collection, ctx, options);
        }
        function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
          const { indent, options: { commentString } } = ctx;
          const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
          let chompKeep = false;
          const lines = [];
          for (let i = 0; i < items.length; ++i) {
            const item = items[i];
            let comment2 = null;
            if (identity.isNode(item)) {
              if (!chompKeep && item.spaceBefore)
                lines.push("");
              addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
              if (item.comment)
                comment2 = item.comment;
            } else if (identity.isPair(item)) {
              const ik = identity.isNode(item.key) ? item.key : null;
              if (ik) {
                if (!chompKeep && ik.spaceBefore)
                  lines.push("");
                addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
              }
            }
            chompKeep = false;
            let str2 = stringify.stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
            if (comment2)
              str2 += stringifyComment.lineComment(str2, itemIndent, commentString(comment2));
            if (chompKeep && comment2)
              chompKeep = false;
            lines.push(blockItemPrefix + str2);
          }
          let str;
          if (lines.length === 0) {
            str = flowChars.start + flowChars.end;
          } else {
            str = lines[0];
            for (let i = 1; i < lines.length; ++i) {
              const line = lines[i];
              str += line ? `
${indent}${line}` : "\n";
            }
          }
          if (comment) {
            str += "\n" + stringifyComment.indentComment(commentString(comment), indent);
            if (onComment)
              onComment();
          } else if (chompKeep && onChompKeep)
            onChompKeep();
          return str;
        }
        function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
          const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
          itemIndent += indentStep;
          const itemCtx = Object.assign({}, ctx, {
            indent: itemIndent,
            inFlow: true,
            type: null
          });
          let reqNewline = false;
          let linesAtValue = 0;
          const lines = [];
          for (let i = 0; i < items.length; ++i) {
            const item = items[i];
            let comment = null;
            if (identity.isNode(item)) {
              if (item.spaceBefore)
                lines.push("");
              addCommentBefore(ctx, lines, item.commentBefore, false);
              if (item.comment)
                comment = item.comment;
            } else if (identity.isPair(item)) {
              const ik = identity.isNode(item.key) ? item.key : null;
              if (ik) {
                if (ik.spaceBefore)
                  lines.push("");
                addCommentBefore(ctx, lines, ik.commentBefore, false);
                if (ik.comment)
                  reqNewline = true;
              }
              const iv = identity.isNode(item.value) ? item.value : null;
              if (iv) {
                if (iv.comment)
                  comment = iv.comment;
                if (iv.commentBefore)
                  reqNewline = true;
              } else if (item.value == null && ik?.comment) {
                comment = ik.comment;
              }
            }
            if (comment)
              reqNewline = true;
            let str = stringify.stringify(item, itemCtx, () => comment = null);
            reqNewline || (reqNewline = lines.length > linesAtValue || str.includes("\n"));
            if (i < items.length - 1) {
              str += ",";
            } else if (ctx.options.trailingComma) {
              if (ctx.options.lineWidth > 0) {
                reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
              }
              if (reqNewline) {
                str += ",";
              }
            }
            if (comment)
              str += stringifyComment.lineComment(str, itemIndent, commentString(comment));
            lines.push(str);
            linesAtValue = lines.length;
          }
          const { start, end } = flowChars;
          if (lines.length === 0) {
            return start + end;
          } else {
            if (!reqNewline) {
              const len = lines.reduce((sum, line) => sum + line.length + 2, 2);
              reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
            }
            if (reqNewline) {
              let str = start;
              for (const line of lines)
                str += line ? `
${indentStep}${indent}${line}` : "\n";
              return `${str}
${indent}${end}`;
            } else {
              return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
            }
          }
        }
        function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
          if (comment && chompKeep)
            comment = comment.replace(/^\n+/, "");
          if (comment) {
            const ic = stringifyComment.indentComment(commentString(comment), indent);
            lines.push(ic.trimStart());
          }
        }
        exports22.stringifyCollection = stringifyCollection;
      }
    });
    var require_YAMLMap = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/YAMLMap.js"(exports22) {
        "use strict";
        var stringifyCollection = require_stringifyCollection();
        var addPairToJSMap = require_addPairToJSMap();
        var Collection = require_Collection();
        var identity = require_identity();
        var Pair = require_Pair();
        var Scalar = require_Scalar();
        function findPair(items, key) {
          const k = identity.isScalar(key) ? key.value : key;
          for (const it of items) {
            if (identity.isPair(it)) {
              if (it.key === key || it.key === k)
                return it;
              if (identity.isScalar(it.key) && it.key.value === k)
                return it;
            }
          }
          return void 0;
        }
        var YAMLMap = class extends Collection.Collection {
          static get tagName() {
            return "tag:yaml.org,2002:map";
          }
          constructor(schema) {
            super(identity.MAP, schema);
            this.items = [];
          }
          /**
           * A generic collection parsing method that can be extended
           * to other node classes that inherit from YAMLMap
           */
          static from(schema, obj, ctx) {
            const { keepUndefined, replacer } = ctx;
            const map = new this(schema);
            const add = (key, value) => {
              if (typeof replacer === "function")
                value = replacer.call(obj, key, value);
              else if (Array.isArray(replacer) && !replacer.includes(key))
                return;
              if (value !== void 0 || keepUndefined)
                map.items.push(Pair.createPair(key, value, ctx));
            };
            if (obj instanceof Map) {
              for (const [key, value] of obj)
                add(key, value);
            } else if (obj && typeof obj === "object") {
              for (const key of Object.keys(obj))
                add(key, obj[key]);
            }
            if (typeof schema.sortMapEntries === "function") {
              map.items.sort(schema.sortMapEntries);
            }
            return map;
          }
          /**
           * Adds a value to the collection.
           *
           * @param overwrite - If not set `true`, using a key that is already in the
           *   collection will throw. Otherwise, overwrites the previous value.
           */
          add(pair, overwrite) {
            let _pair;
            if (identity.isPair(pair))
              _pair = pair;
            else if (!pair || typeof pair !== "object" || !("key" in pair)) {
              _pair = new Pair.Pair(pair, pair?.value);
            } else
              _pair = new Pair.Pair(pair.key, pair.value);
            const prev = findPair(this.items, _pair.key);
            const sortEntries = this.schema?.sortMapEntries;
            if (prev) {
              if (!overwrite)
                throw new Error(`Key ${_pair.key} already set`);
              if (identity.isScalar(prev.value) && Scalar.isScalarValue(_pair.value))
                prev.value.value = _pair.value;
              else
                prev.value = _pair.value;
            } else if (sortEntries) {
              const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
              if (i === -1)
                this.items.push(_pair);
              else
                this.items.splice(i, 0, _pair);
            } else {
              this.items.push(_pair);
            }
          }
          delete(key) {
            const it = findPair(this.items, key);
            if (!it)
              return false;
            const del = this.items.splice(this.items.indexOf(it), 1);
            return del.length > 0;
          }
          get(key, keepScalar) {
            const it = findPair(this.items, key);
            const node = it?.value;
            return (!keepScalar && identity.isScalar(node) ? node.value : node) ?? void 0;
          }
          has(key) {
            return !!findPair(this.items, key);
          }
          set(key, value) {
            this.add(new Pair.Pair(key, value), true);
          }
          /**
           * @param ctx - Conversion context, originally set in Document#toJS()
           * @param {Class} Type - If set, forces the returned collection type
           * @returns Instance of Type, Map, or Object
           */
          toJSON(_, ctx, Type) {
            const map = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
            if (ctx?.onCreate)
              ctx.onCreate(map);
            for (const item of this.items)
              addPairToJSMap.addPairToJSMap(ctx, map, item);
            return map;
          }
          toString(ctx, onComment, onChompKeep) {
            if (!ctx)
              return JSON.stringify(this);
            for (const item of this.items) {
              if (!identity.isPair(item))
                throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
            }
            if (!ctx.allNullValues && this.hasAllNullValues(false))
              ctx = Object.assign({}, ctx, { allNullValues: true });
            return stringifyCollection.stringifyCollection(this, ctx, {
              blockItemPrefix: "",
              flowChars: { start: "{", end: "}" },
              itemIndent: ctx.indent || "",
              onChompKeep,
              onComment
            });
          }
        };
        exports22.YAMLMap = YAMLMap;
        exports22.findPair = findPair;
      }
    });
    var require_map = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/common/map.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var YAMLMap = require_YAMLMap();
        var map = {
          collection: "map",
          default: true,
          nodeClass: YAMLMap.YAMLMap,
          tag: "tag:yaml.org,2002:map",
          resolve(map2, onError) {
            if (!identity.isMap(map2))
              onError("Expected a mapping for this tag");
            return map2;
          },
          createNode: (schema, obj, ctx) => YAMLMap.YAMLMap.from(schema, obj, ctx)
        };
        exports22.map = map;
      }
    });
    var require_YAMLSeq = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/nodes/YAMLSeq.js"(exports22) {
        "use strict";
        var createNode = require_createNode();
        var stringifyCollection = require_stringifyCollection();
        var Collection = require_Collection();
        var identity = require_identity();
        var Scalar = require_Scalar();
        var toJS = require_toJS();
        var YAMLSeq = class extends Collection.Collection {
          static get tagName() {
            return "tag:yaml.org,2002:seq";
          }
          constructor(schema) {
            super(identity.SEQ, schema);
            this.items = [];
          }
          add(value) {
            this.items.push(value);
          }
          /**
           * Removes a value from the collection.
           *
           * `key` must contain a representation of an integer for this to succeed.
           * It may be wrapped in a `Scalar`.
           *
           * @returns `true` if the item was found and removed.
           */
          delete(key) {
            const idx = asItemIndex(key);
            if (typeof idx !== "number")
              return false;
            const del = this.items.splice(idx, 1);
            return del.length > 0;
          }
          get(key, keepScalar) {
            const idx = asItemIndex(key);
            if (typeof idx !== "number")
              return void 0;
            const it = this.items[idx];
            return !keepScalar && identity.isScalar(it) ? it.value : it;
          }
          /**
           * Checks if the collection includes a value with the key `key`.
           *
           * `key` must contain a representation of an integer for this to succeed.
           * It may be wrapped in a `Scalar`.
           */
          has(key) {
            const idx = asItemIndex(key);
            return typeof idx === "number" && idx < this.items.length;
          }
          /**
           * Sets a value in this collection. For `!!set`, `value` needs to be a
           * boolean to add/remove the item from the set.
           *
           * If `key` does not contain a representation of an integer, this will throw.
           * It may be wrapped in a `Scalar`.
           */
          set(key, value) {
            const idx = asItemIndex(key);
            if (typeof idx !== "number")
              throw new Error(`Expected a valid index, not ${key}.`);
            const prev = this.items[idx];
            if (identity.isScalar(prev) && Scalar.isScalarValue(value))
              prev.value = value;
            else
              this.items[idx] = value;
          }
          toJSON(_, ctx) {
            const seq = [];
            if (ctx?.onCreate)
              ctx.onCreate(seq);
            let i = 0;
            for (const item of this.items)
              seq.push(toJS.toJS(item, String(i++), ctx));
            return seq;
          }
          toString(ctx, onComment, onChompKeep) {
            if (!ctx)
              return JSON.stringify(this);
            return stringifyCollection.stringifyCollection(this, ctx, {
              blockItemPrefix: "- ",
              flowChars: { start: "[", end: "]" },
              itemIndent: (ctx.indent || "") + "  ",
              onChompKeep,
              onComment
            });
          }
          static from(schema, obj, ctx) {
            const { replacer } = ctx;
            const seq = new this(schema);
            if (obj && Symbol.iterator in Object(obj)) {
              let i = 0;
              for (let it of obj) {
                if (typeof replacer === "function") {
                  const key = obj instanceof Set ? it : String(i++);
                  it = replacer.call(obj, key, it);
                }
                seq.items.push(createNode.createNode(it, void 0, ctx));
              }
            }
            return seq;
          }
        };
        function asItemIndex(key) {
          let idx = identity.isScalar(key) ? key.value : key;
          if (idx && typeof idx === "string")
            idx = Number(idx);
          return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
        }
        exports22.YAMLSeq = YAMLSeq;
      }
    });
    var require_seq = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/common/seq.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var YAMLSeq = require_YAMLSeq();
        var seq = {
          collection: "seq",
          default: true,
          nodeClass: YAMLSeq.YAMLSeq,
          tag: "tag:yaml.org,2002:seq",
          resolve(seq2, onError) {
            if (!identity.isSeq(seq2))
              onError("Expected a sequence for this tag");
            return seq2;
          },
          createNode: (schema, obj, ctx) => YAMLSeq.YAMLSeq.from(schema, obj, ctx)
        };
        exports22.seq = seq;
      }
    });
    var require_string = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/common/string.js"(exports22) {
        "use strict";
        var stringifyString = require_stringifyString();
        var string = {
          identify: (value) => typeof value === "string",
          default: true,
          tag: "tag:yaml.org,2002:str",
          resolve: (str) => str,
          stringify(item, ctx, onComment, onChompKeep) {
            ctx = Object.assign({ actualString: true }, ctx);
            return stringifyString.stringifyString(item, ctx, onComment, onChompKeep);
          }
        };
        exports22.string = string;
      }
    });
    var require_null = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/common/null.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        var nullTag = {
          identify: (value) => value == null,
          createNode: () => new Scalar.Scalar(null),
          default: true,
          tag: "tag:yaml.org,2002:null",
          test: /^(?:~|[Nn]ull|NULL)?$/,
          resolve: () => new Scalar.Scalar(null),
          stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
        };
        exports22.nullTag = nullTag;
      }
    });
    var require_bool = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/core/bool.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        var boolTag = {
          identify: (value) => typeof value === "boolean",
          default: true,
          tag: "tag:yaml.org,2002:bool",
          test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
          resolve: (str) => new Scalar.Scalar(str[0] === "t" || str[0] === "T"),
          stringify({ source, value }, ctx) {
            if (source && boolTag.test.test(source)) {
              const sv = source[0] === "t" || source[0] === "T";
              if (value === sv)
                return source;
            }
            return value ? ctx.options.trueStr : ctx.options.falseStr;
          }
        };
        exports22.boolTag = boolTag;
      }
    });
    var require_stringifyNumber = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/stringify/stringifyNumber.js"(exports22) {
        "use strict";
        function stringifyNumber({ format, minFractionDigits, tag, value }) {
          if (typeof value === "bigint")
            return String(value);
          const num = typeof value === "number" ? value : Number(value);
          if (!isFinite(num))
            return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
          let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
          if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
            let i = n.indexOf(".");
            if (i < 0) {
              i = n.length;
              n += ".";
            }
            let d = minFractionDigits - (n.length - i - 1);
            while (d-- > 0)
              n += "0";
          }
          return n;
        }
        exports22.stringifyNumber = stringifyNumber;
      }
    });
    var require_float = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/core/float.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        var stringifyNumber = require_stringifyNumber();
        var floatNaN = {
          identify: (value) => typeof value === "number",
          default: true,
          tag: "tag:yaml.org,2002:float",
          test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
          resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
          stringify: stringifyNumber.stringifyNumber
        };
        var floatExp = {
          identify: (value) => typeof value === "number",
          default: true,
          tag: "tag:yaml.org,2002:float",
          format: "EXP",
          test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
          resolve: (str) => parseFloat(str),
          stringify(node) {
            const num = Number(node.value);
            return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
          }
        };
        var float = {
          identify: (value) => typeof value === "number",
          default: true,
          tag: "tag:yaml.org,2002:float",
          test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
          resolve(str) {
            const node = new Scalar.Scalar(parseFloat(str));
            const dot = str.indexOf(".");
            if (dot !== -1 && str[str.length - 1] === "0")
              node.minFractionDigits = str.length - dot - 1;
            return node;
          },
          stringify: stringifyNumber.stringifyNumber
        };
        exports22.float = float;
        exports22.floatExp = floatExp;
        exports22.floatNaN = floatNaN;
      }
    });
    var require_int = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/core/int.js"(exports22) {
        "use strict";
        var stringifyNumber = require_stringifyNumber();
        var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
        var intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
        function intStringify(node, radix, prefix) {
          const { value } = node;
          if (intIdentify(value) && value >= 0)
            return prefix + value.toString(radix);
          return stringifyNumber.stringifyNumber(node);
        }
        var intOct = {
          identify: (value) => intIdentify(value) && value >= 0,
          default: true,
          tag: "tag:yaml.org,2002:int",
          format: "OCT",
          test: /^0o[0-7]+$/,
          resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
          stringify: (node) => intStringify(node, 8, "0o")
        };
        var int = {
          identify: intIdentify,
          default: true,
          tag: "tag:yaml.org,2002:int",
          test: /^[-+]?[0-9]+$/,
          resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
          stringify: stringifyNumber.stringifyNumber
        };
        var intHex = {
          identify: (value) => intIdentify(value) && value >= 0,
          default: true,
          tag: "tag:yaml.org,2002:int",
          format: "HEX",
          test: /^0x[0-9a-fA-F]+$/,
          resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
          stringify: (node) => intStringify(node, 16, "0x")
        };
        exports22.int = int;
        exports22.intHex = intHex;
        exports22.intOct = intOct;
      }
    });
    var require_schema = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/core/schema.js"(exports22) {
        "use strict";
        var map = require_map();
        var _null = require_null();
        var seq = require_seq();
        var string = require_string();
        var bool = require_bool();
        var float = require_float();
        var int = require_int();
        var schema = [
          map.map,
          seq.seq,
          string.string,
          _null.nullTag,
          bool.boolTag,
          int.intOct,
          int.int,
          int.intHex,
          float.floatNaN,
          float.floatExp,
          float.float
        ];
        exports22.schema = schema;
      }
    });
    var require_schema2 = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/json/schema.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        var map = require_map();
        var seq = require_seq();
        function intIdentify(value) {
          return typeof value === "bigint" || Number.isInteger(value);
        }
        var stringifyJSON = ({ value }) => JSON.stringify(value);
        var jsonScalars = [
          {
            identify: (value) => typeof value === "string",
            default: true,
            tag: "tag:yaml.org,2002:str",
            resolve: (str) => str,
            stringify: stringifyJSON
          },
          {
            identify: (value) => value == null,
            createNode: () => new Scalar.Scalar(null),
            default: true,
            tag: "tag:yaml.org,2002:null",
            test: /^null$/,
            resolve: () => null,
            stringify: stringifyJSON
          },
          {
            identify: (value) => typeof value === "boolean",
            default: true,
            tag: "tag:yaml.org,2002:bool",
            test: /^true$|^false$/,
            resolve: (str) => str === "true",
            stringify: stringifyJSON
          },
          {
            identify: intIdentify,
            default: true,
            tag: "tag:yaml.org,2002:int",
            test: /^-?(?:0|[1-9][0-9]*)$/,
            resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
            stringify: ({ value }) => intIdentify(value) ? value.toString() : JSON.stringify(value)
          },
          {
            identify: (value) => typeof value === "number",
            default: true,
            tag: "tag:yaml.org,2002:float",
            test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
            resolve: (str) => parseFloat(str),
            stringify: stringifyJSON
          }
        ];
        var jsonError = {
          default: true,
          tag: "",
          test: /^/,
          resolve(str, onError) {
            onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
            return str;
          }
        };
        var schema = [map.map, seq.seq].concat(jsonScalars, jsonError);
        exports22.schema = schema;
      }
    });
    var require_binary = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/binary.js"(exports22) {
        "use strict";
        var node_buffer = require("buffer");
        var Scalar = require_Scalar();
        var stringifyString = require_stringifyString();
        var binary = {
          identify: (value) => value instanceof Uint8Array,
          // Buffer inherits from Uint8Array
          default: false,
          tag: "tag:yaml.org,2002:binary",
          /**
           * Returns a Buffer in node and an Uint8Array in browsers
           *
           * To use the resulting buffer as an image, you'll want to do something like:
           *
           *   const blob = new Blob([buffer], { type: 'image/jpeg' })
           *   document.querySelector('#photo').src = URL.createObjectURL(blob)
           */
          resolve(src, onError) {
            if (typeof node_buffer.Buffer === "function") {
              return node_buffer.Buffer.from(src, "base64");
            } else if (typeof atob === "function") {
              const str = atob(src.replace(/[\n\r]/g, ""));
              const buffer = new Uint8Array(str.length);
              for (let i = 0; i < str.length; ++i)
                buffer[i] = str.charCodeAt(i);
              return buffer;
            } else {
              onError("This environment does not support reading binary tags; either Buffer or atob is required");
              return src;
            }
          },
          stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
            if (!value)
              return "";
            const buf = value;
            let str;
            if (typeof node_buffer.Buffer === "function") {
              str = buf instanceof node_buffer.Buffer ? buf.toString("base64") : node_buffer.Buffer.from(buf.buffer).toString("base64");
            } else if (typeof btoa === "function") {
              let s = "";
              for (let i = 0; i < buf.length; ++i)
                s += String.fromCharCode(buf[i]);
              str = btoa(s);
            } else {
              throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
            }
            type ?? (type = Scalar.Scalar.BLOCK_LITERAL);
            if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
              const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
              const n = Math.ceil(str.length / lineWidth);
              const lines = new Array(n);
              for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
                lines[i] = str.substr(o, lineWidth);
              }
              str = lines.join(type === Scalar.Scalar.BLOCK_LITERAL ? "\n" : " ");
            }
            return stringifyString.stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
          }
        };
        exports22.binary = binary;
      }
    });
    var require_pairs = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/pairs.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var Pair = require_Pair();
        var Scalar = require_Scalar();
        var YAMLSeq = require_YAMLSeq();
        function resolvePairs(seq, onError) {
          if (identity.isSeq(seq)) {
            for (let i = 0; i < seq.items.length; ++i) {
              let item = seq.items[i];
              if (identity.isPair(item))
                continue;
              else if (identity.isMap(item)) {
                if (item.items.length > 1)
                  onError("Each pair must have its own sequence indicator");
                const pair = item.items[0] || new Pair.Pair(new Scalar.Scalar(null));
                if (item.commentBefore)
                  pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
                if (item.comment) {
                  const cn = pair.value ?? pair.key;
                  cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
                }
                item = pair;
              }
              seq.items[i] = identity.isPair(item) ? item : new Pair.Pair(item);
            }
          } else
            onError("Expected a sequence for this tag");
          return seq;
        }
        function createPairs(schema, iterable, ctx) {
          const { replacer } = ctx;
          const pairs2 = new YAMLSeq.YAMLSeq(schema);
          pairs2.tag = "tag:yaml.org,2002:pairs";
          let i = 0;
          if (iterable && Symbol.iterator in Object(iterable))
            for (let it of iterable) {
              if (typeof replacer === "function")
                it = replacer.call(iterable, String(i++), it);
              let key, value;
              if (Array.isArray(it)) {
                if (it.length === 2) {
                  key = it[0];
                  value = it[1];
                } else
                  throw new TypeError(`Expected [key, value] tuple: ${it}`);
              } else if (it && it instanceof Object) {
                const keys = Object.keys(it);
                if (keys.length === 1) {
                  key = keys[0];
                  value = it[key];
                } else {
                  throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
                }
              } else {
                key = it;
              }
              pairs2.items.push(Pair.createPair(key, value, ctx));
            }
          return pairs2;
        }
        var pairs = {
          collection: "seq",
          default: false,
          tag: "tag:yaml.org,2002:pairs",
          resolve: resolvePairs,
          createNode: createPairs
        };
        exports22.createPairs = createPairs;
        exports22.pairs = pairs;
        exports22.resolvePairs = resolvePairs;
      }
    });
    var require_omap = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/omap.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var toJS = require_toJS();
        var YAMLMap = require_YAMLMap();
        var YAMLSeq = require_YAMLSeq();
        var pairs = require_pairs();
        var YAMLOMap = class _YAMLOMap extends YAMLSeq.YAMLSeq {
          constructor() {
            super();
            this.add = YAMLMap.YAMLMap.prototype.add.bind(this);
            this.delete = YAMLMap.YAMLMap.prototype.delete.bind(this);
            this.get = YAMLMap.YAMLMap.prototype.get.bind(this);
            this.has = YAMLMap.YAMLMap.prototype.has.bind(this);
            this.set = YAMLMap.YAMLMap.prototype.set.bind(this);
            this.tag = _YAMLOMap.tag;
          }
          /**
           * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
           * but TypeScript won't allow widening the signature of a child method.
           */
          toJSON(_, ctx) {
            if (!ctx)
              return super.toJSON(_);
            const map = /* @__PURE__ */ new Map();
            if (ctx?.onCreate)
              ctx.onCreate(map);
            for (const pair of this.items) {
              let key, value;
              if (identity.isPair(pair)) {
                key = toJS.toJS(pair.key, "", ctx);
                value = toJS.toJS(pair.value, key, ctx);
              } else {
                key = toJS.toJS(pair, "", ctx);
              }
              if (map.has(key))
                throw new Error("Ordered maps must not include duplicate keys");
              map.set(key, value);
            }
            return map;
          }
          static from(schema, iterable, ctx) {
            const pairs$1 = pairs.createPairs(schema, iterable, ctx);
            const omap2 = new this();
            omap2.items = pairs$1.items;
            return omap2;
          }
        };
        YAMLOMap.tag = "tag:yaml.org,2002:omap";
        var omap = {
          collection: "seq",
          identify: (value) => value instanceof Map,
          nodeClass: YAMLOMap,
          default: false,
          tag: "tag:yaml.org,2002:omap",
          resolve(seq, onError) {
            const pairs$1 = pairs.resolvePairs(seq, onError);
            const seenKeys = [];
            for (const { key } of pairs$1.items) {
              if (identity.isScalar(key)) {
                if (seenKeys.includes(key.value)) {
                  onError(`Ordered maps must not include duplicate keys: ${key.value}`);
                } else {
                  seenKeys.push(key.value);
                }
              }
            }
            return Object.assign(new YAMLOMap(), pairs$1);
          },
          createNode: (schema, iterable, ctx) => YAMLOMap.from(schema, iterable, ctx)
        };
        exports22.YAMLOMap = YAMLOMap;
        exports22.omap = omap;
      }
    });
    var require_bool2 = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/bool.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        function boolStringify({ value, source }, ctx) {
          const boolObj = value ? trueTag : falseTag;
          if (source && boolObj.test.test(source))
            return source;
          return value ? ctx.options.trueStr : ctx.options.falseStr;
        }
        var trueTag = {
          identify: (value) => value === true,
          default: true,
          tag: "tag:yaml.org,2002:bool",
          test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
          resolve: () => new Scalar.Scalar(true),
          stringify: boolStringify
        };
        var falseTag = {
          identify: (value) => value === false,
          default: true,
          tag: "tag:yaml.org,2002:bool",
          test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
          resolve: () => new Scalar.Scalar(false),
          stringify: boolStringify
        };
        exports22.falseTag = falseTag;
        exports22.trueTag = trueTag;
      }
    });
    var require_float2 = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/float.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        var stringifyNumber = require_stringifyNumber();
        var floatNaN = {
          identify: (value) => typeof value === "number",
          default: true,
          tag: "tag:yaml.org,2002:float",
          test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
          resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
          stringify: stringifyNumber.stringifyNumber
        };
        var floatExp = {
          identify: (value) => typeof value === "number",
          default: true,
          tag: "tag:yaml.org,2002:float",
          format: "EXP",
          test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
          resolve: (str) => parseFloat(str.replace(/_/g, "")),
          stringify(node) {
            const num = Number(node.value);
            return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
          }
        };
        var float = {
          identify: (value) => typeof value === "number",
          default: true,
          tag: "tag:yaml.org,2002:float",
          test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
          resolve(str) {
            const node = new Scalar.Scalar(parseFloat(str.replace(/_/g, "")));
            const dot = str.indexOf(".");
            if (dot !== -1) {
              const f = str.substring(dot + 1).replace(/_/g, "");
              if (f[f.length - 1] === "0")
                node.minFractionDigits = f.length;
            }
            return node;
          },
          stringify: stringifyNumber.stringifyNumber
        };
        exports22.float = float;
        exports22.floatExp = floatExp;
        exports22.floatNaN = floatNaN;
      }
    });
    var require_int2 = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/int.js"(exports22) {
        "use strict";
        var stringifyNumber = require_stringifyNumber();
        var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
        function intResolve(str, offset, radix, { intAsBigInt }) {
          const sign = str[0];
          if (sign === "-" || sign === "+")
            offset += 1;
          str = str.substring(offset).replace(/_/g, "");
          if (intAsBigInt) {
            switch (radix) {
              case 2:
                str = `0b${str}`;
                break;
              case 8:
                str = `0o${str}`;
                break;
              case 16:
                str = `0x${str}`;
                break;
            }
            const n2 = BigInt(str);
            return sign === "-" ? BigInt(-1) * n2 : n2;
          }
          const n = parseInt(str, radix);
          return sign === "-" ? -1 * n : n;
        }
        function intStringify(node, radix, prefix) {
          const { value } = node;
          if (intIdentify(value)) {
            const str = value.toString(radix);
            return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
          }
          return stringifyNumber.stringifyNumber(node);
        }
        var intBin = {
          identify: intIdentify,
          default: true,
          tag: "tag:yaml.org,2002:int",
          format: "BIN",
          test: /^[-+]?0b[0-1_]+$/,
          resolve: (str, _onError, opt) => intResolve(str, 2, 2, opt),
          stringify: (node) => intStringify(node, 2, "0b")
        };
        var intOct = {
          identify: intIdentify,
          default: true,
          tag: "tag:yaml.org,2002:int",
          format: "OCT",
          test: /^[-+]?0[0-7_]+$/,
          resolve: (str, _onError, opt) => intResolve(str, 1, 8, opt),
          stringify: (node) => intStringify(node, 8, "0")
        };
        var int = {
          identify: intIdentify,
          default: true,
          tag: "tag:yaml.org,2002:int",
          test: /^[-+]?[0-9][0-9_]*$/,
          resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
          stringify: stringifyNumber.stringifyNumber
        };
        var intHex = {
          identify: intIdentify,
          default: true,
          tag: "tag:yaml.org,2002:int",
          format: "HEX",
          test: /^[-+]?0x[0-9a-fA-F_]+$/,
          resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
          stringify: (node) => intStringify(node, 16, "0x")
        };
        exports22.int = int;
        exports22.intBin = intBin;
        exports22.intHex = intHex;
        exports22.intOct = intOct;
      }
    });
    var require_set = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/set.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var Pair = require_Pair();
        var YAMLMap = require_YAMLMap();
        var YAMLSet = class _YAMLSet extends YAMLMap.YAMLMap {
          constructor(schema) {
            super(schema);
            this.tag = _YAMLSet.tag;
          }
          add(key) {
            let pair;
            if (identity.isPair(key))
              pair = key;
            else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
              pair = new Pair.Pair(key.key, null);
            else
              pair = new Pair.Pair(key, null);
            const prev = YAMLMap.findPair(this.items, pair.key);
            if (!prev)
              this.items.push(pair);
          }
          /**
           * If `keepPair` is `true`, returns the Pair matching `key`.
           * Otherwise, returns the value of that Pair's key.
           */
          get(key, keepPair) {
            const pair = YAMLMap.findPair(this.items, key);
            return !keepPair && identity.isPair(pair) ? identity.isScalar(pair.key) ? pair.key.value : pair.key : pair;
          }
          set(key, value) {
            if (typeof value !== "boolean")
              throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
            const prev = YAMLMap.findPair(this.items, key);
            if (prev && !value) {
              this.items.splice(this.items.indexOf(prev), 1);
            } else if (!prev && value) {
              this.items.push(new Pair.Pair(key));
            }
          }
          toJSON(_, ctx) {
            return super.toJSON(_, ctx, Set);
          }
          toString(ctx, onComment, onChompKeep) {
            if (!ctx)
              return JSON.stringify(this);
            if (this.hasAllNullValues(true))
              return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
            else
              throw new Error("Set items must all have null values");
          }
          static from(schema, iterable, ctx) {
            const { replacer } = ctx;
            const set2 = new this(schema);
            if (iterable && Symbol.iterator in Object(iterable))
              for (let value of iterable) {
                if (typeof replacer === "function")
                  value = replacer.call(iterable, value, value);
                set2.items.push(Pair.createPair(value, null, ctx));
              }
            return set2;
          }
        };
        YAMLSet.tag = "tag:yaml.org,2002:set";
        var set = {
          collection: "map",
          identify: (value) => value instanceof Set,
          nodeClass: YAMLSet,
          default: false,
          tag: "tag:yaml.org,2002:set",
          createNode: (schema, iterable, ctx) => YAMLSet.from(schema, iterable, ctx),
          resolve(map, onError) {
            if (identity.isMap(map)) {
              if (map.hasAllNullValues(true))
                return Object.assign(new YAMLSet(), map);
              else
                onError("Set items must all have null values");
            } else
              onError("Expected a mapping for this tag");
            return map;
          }
        };
        exports22.YAMLSet = YAMLSet;
        exports22.set = set;
      }
    });
    var require_timestamp = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/timestamp.js"(exports22) {
        "use strict";
        var stringifyNumber = require_stringifyNumber();
        function parseSexagesimal(str, asBigInt) {
          const sign = str[0];
          const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
          const num = (n) => asBigInt ? BigInt(n) : Number(n);
          const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num(60) + num(p), num(0));
          return sign === "-" ? num(-1) * res : res;
        }
        function stringifySexagesimal(node) {
          let { value } = node;
          let num = (n) => n;
          if (typeof value === "bigint")
            num = (n) => BigInt(n);
          else if (isNaN(value) || !isFinite(value))
            return stringifyNumber.stringifyNumber(node);
          let sign = "";
          if (value < 0) {
            sign = "-";
            value *= num(-1);
          }
          const _60 = num(60);
          const parts = [value % _60];
          if (value < 60) {
            parts.unshift(0);
          } else {
            value = (value - parts[0]) / _60;
            parts.unshift(value % _60);
            if (value >= 60) {
              value = (value - parts[0]) / _60;
              parts.unshift(value);
            }
          }
          return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
        }
        var intTime = {
          identify: (value) => typeof value === "bigint" || Number.isInteger(value),
          default: true,
          tag: "tag:yaml.org,2002:int",
          format: "TIME",
          test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
          resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
          stringify: stringifySexagesimal
        };
        var floatTime = {
          identify: (value) => typeof value === "number",
          default: true,
          tag: "tag:yaml.org,2002:float",
          format: "TIME",
          test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
          resolve: (str) => parseSexagesimal(str, false),
          stringify: stringifySexagesimal
        };
        var timestamp = {
          identify: (value) => value instanceof Date,
          default: true,
          tag: "tag:yaml.org,2002:timestamp",
          // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
          // may be omitted altogether, resulting in a date format. In such a case, the time part is
          // assumed to be 00:00:00Z (start of day, UTC).
          test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
          resolve(str) {
            const match = str.match(timestamp.test);
            if (!match)
              throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
            const [, year, month, day, hour, minute, second] = match.map(Number);
            const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
            let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
            const tz = match[8];
            if (tz && tz !== "Z") {
              let d = parseSexagesimal(tz, false);
              if (Math.abs(d) < 30)
                d *= 60;
              date -= 6e4 * d;
            }
            return new Date(date);
          },
          stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
        };
        exports22.floatTime = floatTime;
        exports22.intTime = intTime;
        exports22.timestamp = timestamp;
      }
    });
    var require_schema3 = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/yaml-1.1/schema.js"(exports22) {
        "use strict";
        var map = require_map();
        var _null = require_null();
        var seq = require_seq();
        var string = require_string();
        var binary = require_binary();
        var bool = require_bool2();
        var float = require_float2();
        var int = require_int2();
        var merge = require_merge();
        var omap = require_omap();
        var pairs = require_pairs();
        var set = require_set();
        var timestamp = require_timestamp();
        var schema = [
          map.map,
          seq.seq,
          string.string,
          _null.nullTag,
          bool.trueTag,
          bool.falseTag,
          int.intBin,
          int.intOct,
          int.int,
          int.intHex,
          float.floatNaN,
          float.floatExp,
          float.float,
          binary.binary,
          merge.merge,
          omap.omap,
          pairs.pairs,
          set.set,
          timestamp.intTime,
          timestamp.floatTime,
          timestamp.timestamp
        ];
        exports22.schema = schema;
      }
    });
    var require_tags = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/tags.js"(exports22) {
        "use strict";
        var map = require_map();
        var _null = require_null();
        var seq = require_seq();
        var string = require_string();
        var bool = require_bool();
        var float = require_float();
        var int = require_int();
        var schema = require_schema();
        var schema$1 = require_schema2();
        var binary = require_binary();
        var merge = require_merge();
        var omap = require_omap();
        var pairs = require_pairs();
        var schema$2 = require_schema3();
        var set = require_set();
        var timestamp = require_timestamp();
        var schemas = /* @__PURE__ */ new Map([
          ["core", schema.schema],
          ["failsafe", [map.map, seq.seq, string.string]],
          ["json", schema$1.schema],
          ["yaml11", schema$2.schema],
          ["yaml-1.1", schema$2.schema]
        ]);
        var tagsByName = {
          binary: binary.binary,
          bool: bool.boolTag,
          float: float.float,
          floatExp: float.floatExp,
          floatNaN: float.floatNaN,
          floatTime: timestamp.floatTime,
          int: int.int,
          intHex: int.intHex,
          intOct: int.intOct,
          intTime: timestamp.intTime,
          map: map.map,
          merge: merge.merge,
          null: _null.nullTag,
          omap: omap.omap,
          pairs: pairs.pairs,
          seq: seq.seq,
          set: set.set,
          timestamp: timestamp.timestamp
        };
        var coreKnownTags = {
          "tag:yaml.org,2002:binary": binary.binary,
          "tag:yaml.org,2002:merge": merge.merge,
          "tag:yaml.org,2002:omap": omap.omap,
          "tag:yaml.org,2002:pairs": pairs.pairs,
          "tag:yaml.org,2002:set": set.set,
          "tag:yaml.org,2002:timestamp": timestamp.timestamp
        };
        function getTags(customTags, schemaName, addMergeTag) {
          const schemaTags = schemas.get(schemaName);
          if (schemaTags && !customTags) {
            return addMergeTag && !schemaTags.includes(merge.merge) ? schemaTags.concat(merge.merge) : schemaTags.slice();
          }
          let tags = schemaTags;
          if (!tags) {
            if (Array.isArray(customTags))
              tags = [];
            else {
              const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
              throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
            }
          }
          if (Array.isArray(customTags)) {
            for (const tag of customTags)
              tags = tags.concat(tag);
          } else if (typeof customTags === "function") {
            tags = customTags(tags.slice());
          }
          if (addMergeTag)
            tags = tags.concat(merge.merge);
          return tags.reduce((tags2, tag) => {
            const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
            if (!tagObj) {
              const tagName = JSON.stringify(tag);
              const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
              throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
            }
            if (!tags2.includes(tagObj))
              tags2.push(tagObj);
            return tags2;
          }, []);
        }
        exports22.coreKnownTags = coreKnownTags;
        exports22.getTags = getTags;
      }
    });
    var require_Schema = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/schema/Schema.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var map = require_map();
        var seq = require_seq();
        var string = require_string();
        var tags = require_tags();
        var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
        var Schema = class _Schema {
          constructor({ compat, customTags, merge, resolveKnownTags, schema, sortMapEntries, toStringDefaults }) {
            this.compat = Array.isArray(compat) ? tags.getTags(compat, "compat") : compat ? tags.getTags(null, compat) : null;
            this.name = typeof schema === "string" && schema || "core";
            this.knownTags = resolveKnownTags ? tags.coreKnownTags : {};
            this.tags = tags.getTags(customTags, this.name, merge);
            this.toStringOptions = toStringDefaults ?? null;
            Object.defineProperty(this, identity.MAP, { value: map.map });
            Object.defineProperty(this, identity.SCALAR, { value: string.string });
            Object.defineProperty(this, identity.SEQ, { value: seq.seq });
            this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
          }
          clone() {
            const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
            copy.tags = this.tags.slice();
            return copy;
          }
        };
        exports22.Schema = Schema;
      }
    });
    var require_stringifyDocument = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/stringify/stringifyDocument.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var stringify = require_stringify();
        var stringifyComment = require_stringifyComment();
        function stringifyDocument(doc, options) {
          const lines = [];
          let hasDirectives = options.directives === true;
          if (options.directives !== false && doc.directives) {
            const dir = doc.directives.toString(doc);
            if (dir) {
              lines.push(dir);
              hasDirectives = true;
            } else if (doc.directives.docStart)
              hasDirectives = true;
          }
          if (hasDirectives)
            lines.push("---");
          const ctx = stringify.createStringifyContext(doc, options);
          const { commentString } = ctx.options;
          if (doc.commentBefore) {
            if (lines.length !== 1)
              lines.unshift("");
            const cs = commentString(doc.commentBefore);
            lines.unshift(stringifyComment.indentComment(cs, ""));
          }
          let chompKeep = false;
          let contentComment = null;
          if (doc.contents) {
            if (identity.isNode(doc.contents)) {
              if (doc.contents.spaceBefore && hasDirectives)
                lines.push("");
              if (doc.contents.commentBefore) {
                const cs = commentString(doc.contents.commentBefore);
                lines.push(stringifyComment.indentComment(cs, ""));
              }
              ctx.forceBlockIndent = !!doc.comment;
              contentComment = doc.contents.comment;
            }
            const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
            let body = stringify.stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
            if (contentComment)
              body += stringifyComment.lineComment(body, "", commentString(contentComment));
            if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
              lines[lines.length - 1] = `--- ${body}`;
            } else
              lines.push(body);
          } else {
            lines.push(stringify.stringify(doc.contents, ctx));
          }
          if (doc.directives?.docEnd) {
            if (doc.comment) {
              const cs = commentString(doc.comment);
              if (cs.includes("\n")) {
                lines.push("...");
                lines.push(stringifyComment.indentComment(cs, ""));
              } else {
                lines.push(`... ${cs}`);
              }
            } else {
              lines.push("...");
            }
          } else {
            let dc = doc.comment;
            if (dc && chompKeep)
              dc = dc.replace(/^\n+/, "");
            if (dc) {
              if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
                lines.push("");
              lines.push(stringifyComment.indentComment(commentString(dc), ""));
            }
          }
          return lines.join("\n") + "\n";
        }
        exports22.stringifyDocument = stringifyDocument;
      }
    });
    var require_Document = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/doc/Document.js"(exports22) {
        "use strict";
        var Alias = require_Alias();
        var Collection = require_Collection();
        var identity = require_identity();
        var Pair = require_Pair();
        var toJS = require_toJS();
        var Schema = require_Schema();
        var stringifyDocument = require_stringifyDocument();
        var anchors = require_anchors();
        var applyReviver = require_applyReviver();
        var createNode = require_createNode();
        var directives = require_directives();
        var Document = class _Document {
          constructor(value, replacer, options) {
            this.commentBefore = null;
            this.comment = null;
            this.errors = [];
            this.warnings = [];
            Object.defineProperty(this, identity.NODE_TYPE, { value: identity.DOC });
            let _replacer = null;
            if (typeof replacer === "function" || Array.isArray(replacer)) {
              _replacer = replacer;
            } else if (options === void 0 && replacer) {
              options = replacer;
              replacer = void 0;
            }
            const opt = Object.assign({
              intAsBigInt: false,
              keepSourceTokens: false,
              logLevel: "warn",
              prettyErrors: true,
              strict: true,
              stringKeys: false,
              uniqueKeys: true,
              version: "1.2"
            }, options);
            this.options = opt;
            let { version } = opt;
            if (options?._directives) {
              this.directives = options._directives.atDocument();
              if (this.directives.yaml.explicit)
                version = this.directives.yaml.version;
            } else
              this.directives = new directives.Directives({ version });
            this.setSchema(version, options);
            this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
          }
          /**
           * Create a deep copy of this Document and its contents.
           *
           * Custom Node values that inherit from `Object` still refer to their original instances.
           */
          clone() {
            const copy = Object.create(_Document.prototype, {
              [identity.NODE_TYPE]: { value: identity.DOC }
            });
            copy.commentBefore = this.commentBefore;
            copy.comment = this.comment;
            copy.errors = this.errors.slice();
            copy.warnings = this.warnings.slice();
            copy.options = Object.assign({}, this.options);
            if (this.directives)
              copy.directives = this.directives.clone();
            copy.schema = this.schema.clone();
            copy.contents = identity.isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
            if (this.range)
              copy.range = this.range.slice();
            return copy;
          }
          /** Adds a value to the document. */
          add(value) {
            if (assertCollection(this.contents))
              this.contents.add(value);
          }
          /** Adds a value to the document. */
          addIn(path2, value) {
            if (assertCollection(this.contents))
              this.contents.addIn(path2, value);
          }
          /**
           * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
           *
           * If `node` already has an anchor, `name` is ignored.
           * Otherwise, the `node.anchor` value will be set to `name`,
           * or if an anchor with that name is already present in the document,
           * `name` will be used as a prefix for a new unique anchor.
           * If `name` is undefined, the generated anchor will use 'a' as a prefix.
           */
          createAlias(node, name) {
            if (!node.anchor) {
              const prev = anchors.anchorNames(this);
              node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
              !name || prev.has(name) ? anchors.findNewAnchor(name || "a", prev) : name;
            }
            return new Alias.Alias(node.anchor);
          }
          createNode(value, replacer, options) {
            let _replacer = void 0;
            if (typeof replacer === "function") {
              value = replacer.call({ "": value }, "", value);
              _replacer = replacer;
            } else if (Array.isArray(replacer)) {
              const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
              const asStr = replacer.filter(keyToStr).map(String);
              if (asStr.length > 0)
                replacer = replacer.concat(asStr);
              _replacer = replacer;
            } else if (options === void 0 && replacer) {
              options = replacer;
              replacer = void 0;
            }
            const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
            const { onAnchor, setAnchors, sourceObjects } = anchors.createNodeAnchors(
              this,
              // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
              anchorPrefix || "a"
            );
            const ctx = {
              aliasDuplicateObjects: aliasDuplicateObjects ?? true,
              keepUndefined: keepUndefined ?? false,
              onAnchor,
              onTagObj,
              replacer: _replacer,
              schema: this.schema,
              sourceObjects
            };
            const node = createNode.createNode(value, tag, ctx);
            if (flow && identity.isCollection(node))
              node.flow = true;
            setAnchors();
            return node;
          }
          /**
           * Convert a key and a value into a `Pair` using the current schema,
           * recursively wrapping all values as `Scalar` or `Collection` nodes.
           */
          createPair(key, value, options = {}) {
            const k = this.createNode(key, null, options);
            const v = this.createNode(value, null, options);
            return new Pair.Pair(k, v);
          }
          /**
           * Removes a value from the document.
           * @returns `true` if the item was found and removed.
           */
          delete(key) {
            return assertCollection(this.contents) ? this.contents.delete(key) : false;
          }
          /**
           * Removes a value from the document.
           * @returns `true` if the item was found and removed.
           */
          deleteIn(path2) {
            if (Collection.isEmptyPath(path2)) {
              if (this.contents == null)
                return false;
              this.contents = null;
              return true;
            }
            return assertCollection(this.contents) ? this.contents.deleteIn(path2) : false;
          }
          /**
           * Returns item at `key`, or `undefined` if not found. By default unwraps
           * scalar values from their surrounding node; to disable set `keepScalar` to
           * `true` (collections are always returned intact).
           */
          get(key, keepScalar) {
            return identity.isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
          }
          /**
           * Returns item at `path`, or `undefined` if not found. By default unwraps
           * scalar values from their surrounding node; to disable set `keepScalar` to
           * `true` (collections are always returned intact).
           */
          getIn(path2, keepScalar) {
            if (Collection.isEmptyPath(path2))
              return !keepScalar && identity.isScalar(this.contents) ? this.contents.value : this.contents;
            return identity.isCollection(this.contents) ? this.contents.getIn(path2, keepScalar) : void 0;
          }
          /**
           * Checks if the document includes a value with the key `key`.
           */
          has(key) {
            return identity.isCollection(this.contents) ? this.contents.has(key) : false;
          }
          /**
           * Checks if the document includes a value at `path`.
           */
          hasIn(path2) {
            if (Collection.isEmptyPath(path2))
              return this.contents !== void 0;
            return identity.isCollection(this.contents) ? this.contents.hasIn(path2) : false;
          }
          /**
           * Sets a value in this document. For `!!set`, `value` needs to be a
           * boolean to add/remove the item from the set.
           */
          set(key, value) {
            if (this.contents == null) {
              this.contents = Collection.collectionFromPath(this.schema, [key], value);
            } else if (assertCollection(this.contents)) {
              this.contents.set(key, value);
            }
          }
          /**
           * Sets a value in this document. For `!!set`, `value` needs to be a
           * boolean to add/remove the item from the set.
           */
          setIn(path2, value) {
            if (Collection.isEmptyPath(path2)) {
              this.contents = value;
            } else if (this.contents == null) {
              this.contents = Collection.collectionFromPath(this.schema, Array.from(path2), value);
            } else if (assertCollection(this.contents)) {
              this.contents.setIn(path2, value);
            }
          }
          /**
           * Change the YAML version and schema used by the document.
           * A `null` version disables support for directives, explicit tags, anchors, and aliases.
           * It also requires the `schema` option to be given as a `Schema` instance value.
           *
           * Overrides all previously set schema options.
           */
          setSchema(version, options = {}) {
            if (typeof version === "number")
              version = String(version);
            let opt;
            switch (version) {
              case "1.1":
                if (this.directives)
                  this.directives.yaml.version = "1.1";
                else
                  this.directives = new directives.Directives({ version: "1.1" });
                opt = { resolveKnownTags: false, schema: "yaml-1.1" };
                break;
              case "1.2":
              case "next":
                if (this.directives)
                  this.directives.yaml.version = version;
                else
                  this.directives = new directives.Directives({ version });
                opt = { resolveKnownTags: true, schema: "core" };
                break;
              case null:
                if (this.directives)
                  delete this.directives;
                opt = null;
                break;
              default: {
                const sv = JSON.stringify(version);
                throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
              }
            }
            if (options.schema instanceof Object)
              this.schema = options.schema;
            else if (opt)
              this.schema = new Schema.Schema(Object.assign(opt, options));
            else
              throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
          }
          // json & jsonArg are only used from toJSON()
          toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
            const ctx = {
              anchors: /* @__PURE__ */ new Map(),
              doc: this,
              keep: !json,
              mapAsMap: mapAsMap === true,
              mapKeyWarned: false,
              maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
            };
            const res = toJS.toJS(this.contents, jsonArg ?? "", ctx);
            if (typeof onAnchor === "function")
              for (const { count, res: res2 } of ctx.anchors.values())
                onAnchor(res2, count);
            return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
          }
          /**
           * A JSON representation of the document `contents`.
           *
           * @param jsonArg Used by `JSON.stringify` to indicate the array index or
           *   property name.
           */
          toJSON(jsonArg, onAnchor) {
            return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
          }
          /** A YAML representation of the document. */
          toString(options = {}) {
            if (this.errors.length > 0)
              throw new Error("Document with errors cannot be stringified");
            if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
              const s = JSON.stringify(options.indent);
              throw new Error(`"indent" option must be a positive integer, not ${s}`);
            }
            return stringifyDocument.stringifyDocument(this, options);
          }
        };
        function assertCollection(contents) {
          if (identity.isCollection(contents))
            return true;
          throw new Error("Expected a YAML collection as document contents");
        }
        exports22.Document = Document;
      }
    });
    var require_errors = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/errors.js"(exports22) {
        "use strict";
        var YAMLError = class extends Error {
          constructor(name, pos, code, message) {
            super();
            this.name = name;
            this.code = code;
            this.message = message;
            this.pos = pos;
          }
        };
        var YAMLParseError = class extends YAMLError {
          constructor(pos, code, message) {
            super("YAMLParseError", pos, code, message);
          }
        };
        var YAMLWarning = class extends YAMLError {
          constructor(pos, code, message) {
            super("YAMLWarning", pos, code, message);
          }
        };
        var prettifyError = (src, lc) => (error) => {
          if (error.pos[0] === -1)
            return;
          error.linePos = error.pos.map((pos) => lc.linePos(pos));
          const { line, col } = error.linePos[0];
          error.message += ` at line ${line}, column ${col}`;
          let ci = col - 1;
          let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
          if (ci >= 60 && lineStr.length > 80) {
            const trimStart = Math.min(ci - 39, lineStr.length - 79);
            lineStr = "\u2026" + lineStr.substring(trimStart);
            ci -= trimStart - 1;
          }
          if (lineStr.length > 80)
            lineStr = lineStr.substring(0, 79) + "\u2026";
          if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
            let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
            if (prev.length > 80)
              prev = prev.substring(0, 79) + "\u2026\n";
            lineStr = prev + lineStr;
          }
          if (/[^ ]/.test(lineStr)) {
            let count = 1;
            const end = error.linePos[1];
            if (end?.line === line && end.col > col) {
              count = Math.max(1, Math.min(end.col - col, 80 - ci));
            }
            const pointer = " ".repeat(ci) + "^".repeat(count);
            error.message += `:

${lineStr}
${pointer}
`;
          }
        };
        exports22.YAMLError = YAMLError;
        exports22.YAMLParseError = YAMLParseError;
        exports22.YAMLWarning = YAMLWarning;
        exports22.prettifyError = prettifyError;
      }
    });
    var require_resolve_props = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/resolve-props.js"(exports22) {
        "use strict";
        function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
          let spaceBefore = false;
          let atNewline = startOnNewline;
          let hasSpace = startOnNewline;
          let comment = "";
          let commentSep = "";
          let hasNewline = false;
          let reqSpace = false;
          let tab = null;
          let anchor = null;
          let tag = null;
          let newlineAfterProp = null;
          let comma = null;
          let found = null;
          let start = null;
          for (const token of tokens) {
            if (reqSpace) {
              if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
                onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
              reqSpace = false;
            }
            if (tab) {
              if (atNewline && token.type !== "comment" && token.type !== "newline") {
                onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
              }
              tab = null;
            }
            switch (token.type) {
              case "space":
                if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
                  tab = token;
                }
                hasSpace = true;
                break;
              case "comment": {
                if (!hasSpace)
                  onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
                const cb = token.source.substring(1) || " ";
                if (!comment)
                  comment = cb;
                else
                  comment += commentSep + cb;
                commentSep = "";
                atNewline = false;
                break;
              }
              case "newline":
                if (atNewline) {
                  if (comment)
                    comment += token.source;
                  else if (!found || indicator !== "seq-item-ind")
                    spaceBefore = true;
                } else
                  commentSep += token.source;
                atNewline = true;
                hasNewline = true;
                if (anchor || tag)
                  newlineAfterProp = token;
                hasSpace = true;
                break;
              case "anchor":
                if (anchor)
                  onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
                if (token.source.endsWith(":"))
                  onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
                anchor = token;
                start ?? (start = token.offset);
                atNewline = false;
                hasSpace = false;
                reqSpace = true;
                break;
              case "tag": {
                if (tag)
                  onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
                tag = token;
                start ?? (start = token.offset);
                atNewline = false;
                hasSpace = false;
                reqSpace = true;
                break;
              }
              case indicator:
                if (anchor || tag)
                  onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
                if (found)
                  onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
                found = token;
                atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
                hasSpace = false;
                break;
              case "comma":
                if (flow) {
                  if (comma)
                    onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
                  comma = token;
                  atNewline = false;
                  hasSpace = false;
                  break;
                }
              // else fallthrough
              default:
                onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
                atNewline = false;
                hasSpace = false;
            }
          }
          const last = tokens[tokens.length - 1];
          const end = last ? last.offset + last.source.length : offset;
          if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
            onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
          }
          if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
            onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
          return {
            comma,
            found,
            spaceBefore,
            comment,
            hasNewline,
            anchor,
            tag,
            newlineAfterProp,
            end,
            start: start ?? end
          };
        }
        exports22.resolveProps = resolveProps;
      }
    });
    var require_util_contains_newline = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/util-contains-newline.js"(exports22) {
        "use strict";
        function containsNewline(key) {
          if (!key)
            return null;
          switch (key.type) {
            case "alias":
            case "scalar":
            case "double-quoted-scalar":
            case "single-quoted-scalar":
              if (key.source.includes("\n"))
                return true;
              if (key.end) {
                for (const st of key.end)
                  if (st.type === "newline")
                    return true;
              }
              return false;
            case "flow-collection":
              for (const it of key.items) {
                for (const st of it.start)
                  if (st.type === "newline")
                    return true;
                if (it.sep) {
                  for (const st of it.sep)
                    if (st.type === "newline")
                      return true;
                }
                if (containsNewline(it.key) || containsNewline(it.value))
                  return true;
              }
              return false;
            default:
              return true;
          }
        }
        exports22.containsNewline = containsNewline;
      }
    });
    var require_util_flow_indent_check = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/util-flow-indent-check.js"(exports22) {
        "use strict";
        var utilContainsNewline = require_util_contains_newline();
        function flowIndentCheck(indent, fc, onError) {
          if (fc?.type === "flow-collection") {
            const end = fc.end[0];
            if (end.indent === indent && (end.source === "]" || end.source === "}") && utilContainsNewline.containsNewline(fc)) {
              const msg = "Flow end indicator should be more indented than parent";
              onError(end, "BAD_INDENT", msg, true);
            }
          }
        }
        exports22.flowIndentCheck = flowIndentCheck;
      }
    });
    var require_util_map_includes = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/util-map-includes.js"(exports22) {
        "use strict";
        var identity = require_identity();
        function mapIncludes(ctx, items, search) {
          const { uniqueKeys } = ctx.options;
          if (uniqueKeys === false)
            return false;
          const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || identity.isScalar(a) && identity.isScalar(b) && a.value === b.value;
          return items.some((pair) => isEqual(pair.key, search));
        }
        exports22.mapIncludes = mapIncludes;
      }
    });
    var require_resolve_block_map = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/resolve-block-map.js"(exports22) {
        "use strict";
        var Pair = require_Pair();
        var YAMLMap = require_YAMLMap();
        var resolveProps = require_resolve_props();
        var utilContainsNewline = require_util_contains_newline();
        var utilFlowIndentCheck = require_util_flow_indent_check();
        var utilMapIncludes = require_util_map_includes();
        var startColMsg = "All mapping items must start at the same column";
        function resolveBlockMap({ composeNode, composeEmptyNode }, ctx, bm, onError, tag) {
          const NodeClass = tag?.nodeClass ?? YAMLMap.YAMLMap;
          const map = new NodeClass(ctx.schema);
          if (ctx.atRoot)
            ctx.atRoot = false;
          let offset = bm.offset;
          let commentEnd = null;
          for (const collItem of bm.items) {
            const { start, key, sep: sep2, value } = collItem;
            const keyProps = resolveProps.resolveProps(start, {
              indicator: "explicit-key-ind",
              next: key ?? sep2?.[0],
              offset,
              onError,
              parentIndent: bm.indent,
              startOnNewline: true
            });
            const implicitKey = !keyProps.found;
            if (implicitKey) {
              if (key) {
                if (key.type === "block-seq")
                  onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
                else if ("indent" in key && key.indent !== bm.indent)
                  onError(offset, "BAD_INDENT", startColMsg);
              }
              if (!keyProps.anchor && !keyProps.tag && !sep2) {
                commentEnd = keyProps.end;
                if (keyProps.comment) {
                  if (map.comment)
                    map.comment += "\n" + keyProps.comment;
                  else
                    map.comment = keyProps.comment;
                }
                continue;
              }
              if (keyProps.newlineAfterProp || utilContainsNewline.containsNewline(key)) {
                onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
              }
            } else if (keyProps.found?.indent !== bm.indent) {
              onError(offset, "BAD_INDENT", startColMsg);
            }
            ctx.atKey = true;
            const keyStart = keyProps.end;
            const keyNode = key ? composeNode(ctx, key, keyProps, onError) : composeEmptyNode(ctx, keyStart, start, null, keyProps, onError);
            if (ctx.schema.compat)
              utilFlowIndentCheck.flowIndentCheck(bm.indent, key, onError);
            ctx.atKey = false;
            if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
              onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
            const valueProps = resolveProps.resolveProps(sep2 ?? [], {
              indicator: "map-value-ind",
              next: value,
              offset: keyNode.range[2],
              onError,
              parentIndent: bm.indent,
              startOnNewline: !key || key.type === "block-scalar"
            });
            offset = valueProps.end;
            if (valueProps.found) {
              if (implicitKey) {
                if (value?.type === "block-map" && !valueProps.hasNewline)
                  onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
                if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
                  onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
              }
              const valueNode = value ? composeNode(ctx, value, valueProps, onError) : composeEmptyNode(ctx, offset, sep2, null, valueProps, onError);
              if (ctx.schema.compat)
                utilFlowIndentCheck.flowIndentCheck(bm.indent, value, onError);
              offset = valueNode.range[2];
              const pair = new Pair.Pair(keyNode, valueNode);
              if (ctx.options.keepSourceTokens)
                pair.srcToken = collItem;
              map.items.push(pair);
            } else {
              if (implicitKey)
                onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
              if (valueProps.comment) {
                if (keyNode.comment)
                  keyNode.comment += "\n" + valueProps.comment;
                else
                  keyNode.comment = valueProps.comment;
              }
              const pair = new Pair.Pair(keyNode);
              if (ctx.options.keepSourceTokens)
                pair.srcToken = collItem;
              map.items.push(pair);
            }
          }
          if (commentEnd && commentEnd < offset)
            onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
          map.range = [bm.offset, offset, commentEnd ?? offset];
          return map;
        }
        exports22.resolveBlockMap = resolveBlockMap;
      }
    });
    var require_resolve_block_seq = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/resolve-block-seq.js"(exports22) {
        "use strict";
        var YAMLSeq = require_YAMLSeq();
        var resolveProps = require_resolve_props();
        var utilFlowIndentCheck = require_util_flow_indent_check();
        function resolveBlockSeq({ composeNode, composeEmptyNode }, ctx, bs, onError, tag) {
          const NodeClass = tag?.nodeClass ?? YAMLSeq.YAMLSeq;
          const seq = new NodeClass(ctx.schema);
          if (ctx.atRoot)
            ctx.atRoot = false;
          if (ctx.atKey)
            ctx.atKey = false;
          let offset = bs.offset;
          let commentEnd = null;
          for (const { start, value } of bs.items) {
            const props = resolveProps.resolveProps(start, {
              indicator: "seq-item-ind",
              next: value,
              offset,
              onError,
              parentIndent: bs.indent,
              startOnNewline: true
            });
            if (!props.found) {
              if (props.anchor || props.tag || value) {
                if (value?.type === "block-seq")
                  onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
                else
                  onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
              } else {
                commentEnd = props.end;
                if (props.comment)
                  seq.comment = props.comment;
                continue;
              }
            }
            const node = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
            if (ctx.schema.compat)
              utilFlowIndentCheck.flowIndentCheck(bs.indent, value, onError);
            offset = node.range[2];
            seq.items.push(node);
          }
          seq.range = [bs.offset, offset, commentEnd ?? offset];
          return seq;
        }
        exports22.resolveBlockSeq = resolveBlockSeq;
      }
    });
    var require_resolve_end = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/resolve-end.js"(exports22) {
        "use strict";
        function resolveEnd(end, offset, reqSpace, onError) {
          let comment = "";
          if (end) {
            let hasSpace = false;
            let sep2 = "";
            for (const token of end) {
              const { source, type } = token;
              switch (type) {
                case "space":
                  hasSpace = true;
                  break;
                case "comment": {
                  if (reqSpace && !hasSpace)
                    onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
                  const cb = source.substring(1) || " ";
                  if (!comment)
                    comment = cb;
                  else
                    comment += sep2 + cb;
                  sep2 = "";
                  break;
                }
                case "newline":
                  if (comment)
                    sep2 += source;
                  hasSpace = true;
                  break;
                default:
                  onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
              }
              offset += source.length;
            }
          }
          return { comment, offset };
        }
        exports22.resolveEnd = resolveEnd;
      }
    });
    var require_resolve_flow_collection = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/resolve-flow-collection.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var Pair = require_Pair();
        var YAMLMap = require_YAMLMap();
        var YAMLSeq = require_YAMLSeq();
        var resolveEnd = require_resolve_end();
        var resolveProps = require_resolve_props();
        var utilContainsNewline = require_util_contains_newline();
        var utilMapIncludes = require_util_map_includes();
        var blockMsg = "Block collections are not allowed within flow collections";
        var isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
        function resolveFlowCollection({ composeNode, composeEmptyNode }, ctx, fc, onError, tag) {
          const isMap = fc.start.source === "{";
          const fcName = isMap ? "flow map" : "flow sequence";
          const NodeClass = tag?.nodeClass ?? (isMap ? YAMLMap.YAMLMap : YAMLSeq.YAMLSeq);
          const coll = new NodeClass(ctx.schema);
          coll.flow = true;
          const atRoot = ctx.atRoot;
          if (atRoot)
            ctx.atRoot = false;
          if (ctx.atKey)
            ctx.atKey = false;
          let offset = fc.offset + fc.start.source.length;
          for (let i = 0; i < fc.items.length; ++i) {
            const collItem = fc.items[i];
            const { start, key, sep: sep2, value } = collItem;
            const props = resolveProps.resolveProps(start, {
              flow: fcName,
              indicator: "explicit-key-ind",
              next: key ?? sep2?.[0],
              offset,
              onError,
              parentIndent: fc.indent,
              startOnNewline: false
            });
            if (!props.found) {
              if (!props.anchor && !props.tag && !sep2 && !value) {
                if (i === 0 && props.comma)
                  onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
                else if (i < fc.items.length - 1)
                  onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
                if (props.comment) {
                  if (coll.comment)
                    coll.comment += "\n" + props.comment;
                  else
                    coll.comment = props.comment;
                }
                offset = props.end;
                continue;
              }
              if (!isMap && ctx.options.strict && utilContainsNewline.containsNewline(key))
                onError(
                  key,
                  // checked by containsNewline()
                  "MULTILINE_IMPLICIT_KEY",
                  "Implicit keys of flow sequence pairs need to be on a single line"
                );
            }
            if (i === 0) {
              if (props.comma)
                onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
            } else {
              if (!props.comma)
                onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
              if (props.comment) {
                let prevItemComment = "";
                loop: for (const st of start) {
                  switch (st.type) {
                    case "comma":
                    case "space":
                      break;
                    case "comment":
                      prevItemComment = st.source.substring(1);
                      break loop;
                    default:
                      break loop;
                  }
                }
                if (prevItemComment) {
                  let prev = coll.items[coll.items.length - 1];
                  if (identity.isPair(prev))
                    prev = prev.value ?? prev.key;
                  if (prev.comment)
                    prev.comment += "\n" + prevItemComment;
                  else
                    prev.comment = prevItemComment;
                  props.comment = props.comment.substring(prevItemComment.length + 1);
                }
              }
            }
            if (!isMap && !sep2 && !props.found) {
              const valueNode = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, sep2, null, props, onError);
              coll.items.push(valueNode);
              offset = valueNode.range[2];
              if (isBlock(value))
                onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
            } else {
              ctx.atKey = true;
              const keyStart = props.end;
              const keyNode = key ? composeNode(ctx, key, props, onError) : composeEmptyNode(ctx, keyStart, start, null, props, onError);
              if (isBlock(key))
                onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
              ctx.atKey = false;
              const valueProps = resolveProps.resolveProps(sep2 ?? [], {
                flow: fcName,
                indicator: "map-value-ind",
                next: value,
                offset: keyNode.range[2],
                onError,
                parentIndent: fc.indent,
                startOnNewline: false
              });
              if (valueProps.found) {
                if (!isMap && !props.found && ctx.options.strict) {
                  if (sep2)
                    for (const st of sep2) {
                      if (st === valueProps.found)
                        break;
                      if (st.type === "newline") {
                        onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                        break;
                      }
                    }
                  if (props.start < valueProps.found.offset - 1024)
                    onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
                }
              } else if (value) {
                if ("source" in value && value.source?.[0] === ":")
                  onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
                else
                  onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
              }
              const valueNode = value ? composeNode(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode(ctx, valueProps.end, sep2, null, valueProps, onError) : null;
              if (valueNode) {
                if (isBlock(value))
                  onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
              } else if (valueProps.comment) {
                if (keyNode.comment)
                  keyNode.comment += "\n" + valueProps.comment;
                else
                  keyNode.comment = valueProps.comment;
              }
              const pair = new Pair.Pair(keyNode, valueNode);
              if (ctx.options.keepSourceTokens)
                pair.srcToken = collItem;
              if (isMap) {
                const map = coll;
                if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
                  onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
                map.items.push(pair);
              } else {
                const map = new YAMLMap.YAMLMap(ctx.schema);
                map.flow = true;
                map.items.push(pair);
                const endRange = (valueNode ?? keyNode).range;
                map.range = [keyNode.range[0], endRange[1], endRange[2]];
                coll.items.push(map);
              }
              offset = valueNode ? valueNode.range[2] : valueProps.end;
            }
          }
          const expectedEnd = isMap ? "}" : "]";
          const [ce, ...ee] = fc.end;
          let cePos = offset;
          if (ce?.source === expectedEnd)
            cePos = ce.offset + ce.source.length;
          else {
            const name = fcName[0].toUpperCase() + fcName.substring(1);
            const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
            onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
            if (ce && ce.source.length !== 1)
              ee.unshift(ce);
          }
          if (ee.length > 0) {
            const end = resolveEnd.resolveEnd(ee, cePos, ctx.options.strict, onError);
            if (end.comment) {
              if (coll.comment)
                coll.comment += "\n" + end.comment;
              else
                coll.comment = end.comment;
            }
            coll.range = [fc.offset, cePos, end.offset];
          } else {
            coll.range = [fc.offset, cePos, cePos];
          }
          return coll;
        }
        exports22.resolveFlowCollection = resolveFlowCollection;
      }
    });
    var require_compose_collection = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/compose-collection.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var Scalar = require_Scalar();
        var YAMLMap = require_YAMLMap();
        var YAMLSeq = require_YAMLSeq();
        var resolveBlockMap = require_resolve_block_map();
        var resolveBlockSeq = require_resolve_block_seq();
        var resolveFlowCollection = require_resolve_flow_collection();
        function resolveCollection(CN, ctx, token, onError, tagName, tag) {
          const coll = token.type === "block-map" ? resolveBlockMap.resolveBlockMap(CN, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq.resolveBlockSeq(CN, ctx, token, onError, tag) : resolveFlowCollection.resolveFlowCollection(CN, ctx, token, onError, tag);
          const Coll = coll.constructor;
          if (tagName === "!" || tagName === Coll.tagName) {
            coll.tag = Coll.tagName;
            return coll;
          }
          if (tagName)
            coll.tag = tagName;
          return coll;
        }
        function composeCollection(CN, ctx, token, props, onError) {
          const tagToken = props.tag;
          const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
          if (token.type === "block-seq") {
            const { anchor, newlineAfterProp: nl } = props;
            const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
            if (lastProp && (!nl || nl.offset < lastProp.offset)) {
              const message = "Missing newline after block sequence props";
              onError(lastProp, "MISSING_CHAR", message);
            }
          }
          const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
          if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.YAMLSeq.tagName && expType === "seq") {
            return resolveCollection(CN, ctx, token, onError, tagName);
          }
          let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
          if (!tag) {
            const kt = ctx.schema.knownTags[tagName];
            if (kt?.collection === expType) {
              ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
              tag = kt;
            } else {
              if (kt) {
                onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
              } else {
                onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
              }
              return resolveCollection(CN, ctx, token, onError, tagName);
            }
          }
          const coll = resolveCollection(CN, ctx, token, onError, tagName, tag);
          const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
          const node = identity.isNode(res) ? res : new Scalar.Scalar(res);
          node.range = coll.range;
          node.tag = tagName;
          if (tag?.format)
            node.format = tag.format;
          return node;
        }
        exports22.composeCollection = composeCollection;
      }
    });
    var require_resolve_block_scalar = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/resolve-block-scalar.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        function resolveBlockScalar(ctx, scalar, onError) {
          const start = scalar.offset;
          const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
          if (!header)
            return { value: "", type: null, comment: "", range: [start, start, start] };
          const type = header.mode === ">" ? Scalar.Scalar.BLOCK_FOLDED : Scalar.Scalar.BLOCK_LITERAL;
          const lines = scalar.source ? splitLines(scalar.source) : [];
          let chompStart = lines.length;
          for (let i = lines.length - 1; i >= 0; --i) {
            const content = lines[i][1];
            if (content === "" || content === "\r")
              chompStart = i;
            else
              break;
          }
          if (chompStart === 0) {
            const value2 = header.chomp === "+" && lines.length > 0 ? "\n".repeat(Math.max(1, lines.length - 1)) : "";
            let end2 = start + header.length;
            if (scalar.source)
              end2 += scalar.source.length;
            return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
          }
          let trimIndent = scalar.indent + header.indent;
          let offset = scalar.offset + header.length;
          let contentStart = 0;
          for (let i = 0; i < chompStart; ++i) {
            const [indent, content] = lines[i];
            if (content === "" || content === "\r") {
              if (header.indent === 0 && indent.length > trimIndent)
                trimIndent = indent.length;
            } else {
              if (indent.length < trimIndent) {
                const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
                onError(offset + indent.length, "MISSING_CHAR", message);
              }
              if (header.indent === 0)
                trimIndent = indent.length;
              contentStart = i;
              if (trimIndent === 0 && !ctx.atRoot) {
                const message = "Block scalar values in collections must be indented";
                onError(offset, "BAD_INDENT", message);
              }
              break;
            }
            offset += indent.length + content.length + 1;
          }
          for (let i = lines.length - 1; i >= chompStart; --i) {
            if (lines[i][0].length > trimIndent)
              chompStart = i + 1;
          }
          let value = "";
          let sep2 = "";
          let prevMoreIndented = false;
          for (let i = 0; i < contentStart; ++i)
            value += lines[i][0].slice(trimIndent) + "\n";
          for (let i = contentStart; i < chompStart; ++i) {
            let [indent, content] = lines[i];
            offset += indent.length + content.length + 1;
            const crlf = content[content.length - 1] === "\r";
            if (crlf)
              content = content.slice(0, -1);
            if (content && indent.length < trimIndent) {
              const src = header.indent ? "explicit indentation indicator" : "first line";
              const message = `Block scalar lines must not be less indented than their ${src}`;
              onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
              indent = "";
            }
            if (type === Scalar.Scalar.BLOCK_LITERAL) {
              value += sep2 + indent.slice(trimIndent) + content;
              sep2 = "\n";
            } else if (indent.length > trimIndent || content[0] === "	") {
              if (sep2 === " ")
                sep2 = "\n";
              else if (!prevMoreIndented && sep2 === "\n")
                sep2 = "\n\n";
              value += sep2 + indent.slice(trimIndent) + content;
              sep2 = "\n";
              prevMoreIndented = true;
            } else if (content === "") {
              if (sep2 === "\n")
                value += "\n";
              else
                sep2 = "\n";
            } else {
              value += sep2 + content;
              sep2 = " ";
              prevMoreIndented = false;
            }
          }
          switch (header.chomp) {
            case "-":
              break;
            case "+":
              for (let i = chompStart; i < lines.length; ++i)
                value += "\n" + lines[i][0].slice(trimIndent);
              if (value[value.length - 1] !== "\n")
                value += "\n";
              break;
            default:
              value += "\n";
          }
          const end = start + header.length + scalar.source.length;
          return { value, type, comment: header.comment, range: [start, end, end] };
        }
        function parseBlockScalarHeader({ offset, props }, strict, onError) {
          if (props[0].type !== "block-scalar-header") {
            onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
            return null;
          }
          const { source } = props[0];
          const mode = source[0];
          let indent = 0;
          let chomp = "";
          let error = -1;
          for (let i = 1; i < source.length; ++i) {
            const ch = source[i];
            if (!chomp && (ch === "-" || ch === "+"))
              chomp = ch;
            else {
              const n = Number(ch);
              if (!indent && n)
                indent = n;
              else if (error === -1)
                error = offset + i;
            }
          }
          if (error !== -1)
            onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
          let hasSpace = false;
          let comment = "";
          let length = source.length;
          for (let i = 1; i < props.length; ++i) {
            const token = props[i];
            switch (token.type) {
              case "space":
                hasSpace = true;
              // fallthrough
              case "newline":
                length += token.source.length;
                break;
              case "comment":
                if (strict && !hasSpace) {
                  const message = "Comments must be separated from other tokens by white space characters";
                  onError(token, "MISSING_CHAR", message);
                }
                length += token.source.length;
                comment = token.source.substring(1);
                break;
              case "error":
                onError(token, "UNEXPECTED_TOKEN", token.message);
                length += token.source.length;
                break;
              /* istanbul ignore next should not happen */
              default: {
                const message = `Unexpected token in block scalar header: ${token.type}`;
                onError(token, "UNEXPECTED_TOKEN", message);
                const ts = token.source;
                if (ts && typeof ts === "string")
                  length += ts.length;
              }
            }
          }
          return { mode, indent, chomp, comment, length };
        }
        function splitLines(source) {
          const split = source.split(/\n( *)/);
          const first = split[0];
          const m = first.match(/^( *)/);
          const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
          const lines = [line0];
          for (let i = 1; i < split.length; i += 2)
            lines.push([split[i], split[i + 1]]);
          return lines;
        }
        exports22.resolveBlockScalar = resolveBlockScalar;
      }
    });
    var require_resolve_flow_scalar = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/resolve-flow-scalar.js"(exports22) {
        "use strict";
        var Scalar = require_Scalar();
        var resolveEnd = require_resolve_end();
        function resolveFlowScalar(scalar, strict, onError) {
          const { offset, type, source, end } = scalar;
          let _type;
          let value;
          const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
          switch (type) {
            case "scalar":
              _type = Scalar.Scalar.PLAIN;
              value = plainValue(source, _onError);
              break;
            case "single-quoted-scalar":
              _type = Scalar.Scalar.QUOTE_SINGLE;
              value = singleQuotedValue(source, _onError);
              break;
            case "double-quoted-scalar":
              _type = Scalar.Scalar.QUOTE_DOUBLE;
              value = doubleQuotedValue(source, _onError);
              break;
            /* istanbul ignore next should not happen */
            default:
              onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
              return {
                value: "",
                type: null,
                comment: "",
                range: [offset, offset + source.length, offset + source.length]
              };
          }
          const valueEnd = offset + source.length;
          const re = resolveEnd.resolveEnd(end, valueEnd, strict, onError);
          return {
            value,
            type: _type,
            comment: re.comment,
            range: [offset, valueEnd, re.offset]
          };
        }
        function plainValue(source, onError) {
          let badChar = "";
          switch (source[0]) {
            /* istanbul ignore next should not happen */
            case "	":
              badChar = "a tab character";
              break;
            case ",":
              badChar = "flow indicator character ,";
              break;
            case "%":
              badChar = "directive indicator character %";
              break;
            case "|":
            case ">": {
              badChar = `block scalar indicator ${source[0]}`;
              break;
            }
            case "@":
            case "`": {
              badChar = `reserved character ${source[0]}`;
              break;
            }
          }
          if (badChar)
            onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
          return unfoldLines(source);
        }
        function singleQuotedValue(source, onError) {
          if (source[source.length - 1] !== "'" || source.length === 1)
            onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
          return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
        }
        function unfoldLines(source) {
          const line = /(.*?)\r?\n/sy;
          let match = line.exec(source);
          if (!match)
            return source;
          let trimEnd, trimBoth;
          try {
            trimEnd = new RegExp("(?<![ 	])[ 	]+$");
            trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
          } catch {
            trimEnd = /[ \t]+$/;
            trimBoth = /^[ \t]+|[ \t]+$/g;
          }
          let res = match[1].replace(trimEnd, "");
          let sep2 = " ";
          let pos = line.lastIndex;
          while (match = line.exec(source)) {
            const lm = match[1].replace(trimBoth, "");
            if (lm === "") {
              if (sep2 === "\n")
                res += sep2;
              else
                sep2 = "\n";
            } else {
              res += sep2 + lm;
              sep2 = " ";
            }
            pos = line.lastIndex;
          }
          const last = /[ \t]*(.*)/sy;
          last.lastIndex = pos;
          match = last.exec(source);
          return res + sep2 + (match?.[1] ?? "");
        }
        function doubleQuotedValue(source, onError) {
          let res = "";
          for (let i = 1; i < source.length - 1; ++i) {
            const ch = source[i];
            if (ch === "\r" && source[i + 1] === "\n")
              continue;
            if (ch === "\n") {
              const { fold, offset } = foldNewline(source, i);
              res += fold;
              i = offset;
            } else if (ch === "\\") {
              let next = source[++i];
              const cc = escapeCodes[next];
              if (cc)
                res += cc;
              else if (next === "\n") {
                next = source[i + 1];
                while (next === " " || next === "	")
                  next = source[++i + 1];
              } else if (next === "\r" && source[i + 1] === "\n") {
                next = source[++i + 1];
                while (next === " " || next === "	")
                  next = source[++i + 1];
              } else if (next === "x" || next === "u" || next === "U") {
                const length = next === "x" ? 2 : next === "u" ? 4 : 8;
                res += parseCharCode(source, i + 1, length, onError);
                i += length;
              } else {
                const raw = source.substr(i - 1, 2);
                onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
                res += raw;
              }
            } else if (ch === " " || ch === "	") {
              const wsStart = i;
              let next = source[i + 1];
              while (next === " " || next === "	")
                next = source[++i + 1];
              if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
                res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
            } else {
              res += ch;
            }
          }
          if (source[source.length - 1] !== '"' || source.length === 1)
            onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
          return res;
        }
        function foldNewline(source, offset) {
          let fold = "";
          let ch = source[offset + 1];
          while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
            if (ch === "\r" && source[offset + 2] !== "\n")
              break;
            if (ch === "\n")
              fold += "\n";
            offset += 1;
            ch = source[offset + 1];
          }
          if (!fold)
            fold = " ";
          return { fold, offset };
        }
        var escapeCodes = {
          "0": "\0",
          // null character
          a: "\x07",
          // bell character
          b: "\b",
          // backspace
          e: "\x1B",
          // escape character
          f: "\f",
          // form feed
          n: "\n",
          // line feed
          r: "\r",
          // carriage return
          t: "	",
          // horizontal tab
          v: "\v",
          // vertical tab
          N: "\x85",
          // Unicode next line
          _: "\xA0",
          // Unicode non-breaking space
          L: "\u2028",
          // Unicode line separator
          P: "\u2029",
          // Unicode paragraph separator
          " ": " ",
          '"': '"',
          "/": "/",
          "\\": "\\",
          "	": "	"
        };
        function parseCharCode(source, offset, length, onError) {
          const cc = source.substr(offset, length);
          const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
          const code = ok ? parseInt(cc, 16) : NaN;
          try {
            return String.fromCodePoint(code);
          } catch {
            const raw = source.substr(offset - 2, length + 2);
            onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
            return raw;
          }
        }
        exports22.resolveFlowScalar = resolveFlowScalar;
      }
    });
    var require_compose_scalar = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/compose-scalar.js"(exports22) {
        "use strict";
        var identity = require_identity();
        var Scalar = require_Scalar();
        var resolveBlockScalar = require_resolve_block_scalar();
        var resolveFlowScalar = require_resolve_flow_scalar();
        function composeScalar(ctx, token, tagToken, onError) {
          const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar.resolveBlockScalar(ctx, token, onError) : resolveFlowScalar.resolveFlowScalar(token, ctx.options.strict, onError);
          const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
          let tag;
          if (ctx.options.stringKeys && ctx.atKey) {
            tag = ctx.schema[identity.SCALAR];
          } else if (tagName)
            tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
          else if (token.type === "scalar")
            tag = findScalarTagByTest(ctx, value, token, onError);
          else
            tag = ctx.schema[identity.SCALAR];
          let scalar;
          try {
            const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
            scalar = identity.isScalar(res) ? res : new Scalar.Scalar(res);
          } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
            scalar = new Scalar.Scalar(value);
          }
          scalar.range = range;
          scalar.source = value;
          if (type)
            scalar.type = type;
          if (tagName)
            scalar.tag = tagName;
          if (tag.format)
            scalar.format = tag.format;
          if (comment)
            scalar.comment = comment;
          return scalar;
        }
        function findScalarTagByName(schema, value, tagName, tagToken, onError) {
          if (tagName === "!")
            return schema[identity.SCALAR];
          const matchWithTest = [];
          for (const tag of schema.tags) {
            if (!tag.collection && tag.tag === tagName) {
              if (tag.default && tag.test)
                matchWithTest.push(tag);
              else
                return tag;
            }
          }
          for (const tag of matchWithTest)
            if (tag.test?.test(value))
              return tag;
          const kt = schema.knownTags[tagName];
          if (kt && !kt.collection) {
            schema.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
            return kt;
          }
          onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
          return schema[identity.SCALAR];
        }
        function findScalarTagByTest({ atKey, directives, schema }, value, token, onError) {
          const tag = schema.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema[identity.SCALAR];
          if (schema.compat) {
            const compat = schema.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema[identity.SCALAR];
            if (tag.tag !== compat.tag) {
              const ts = directives.tagString(tag.tag);
              const cs = directives.tagString(compat.tag);
              const msg = `Value may be parsed as either ${ts} or ${cs}`;
              onError(token, "TAG_RESOLVE_FAILED", msg, true);
            }
          }
          return tag;
        }
        exports22.composeScalar = composeScalar;
      }
    });
    var require_util_empty_scalar_position = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/util-empty-scalar-position.js"(exports22) {
        "use strict";
        function emptyScalarPosition(offset, before, pos) {
          if (before) {
            pos ?? (pos = before.length);
            for (let i = pos - 1; i >= 0; --i) {
              let st = before[i];
              switch (st.type) {
                case "space":
                case "comment":
                case "newline":
                  offset -= st.source.length;
                  continue;
              }
              st = before[++i];
              while (st?.type === "space") {
                offset += st.source.length;
                st = before[++i];
              }
              break;
            }
          }
          return offset;
        }
        exports22.emptyScalarPosition = emptyScalarPosition;
      }
    });
    var require_compose_node = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/compose-node.js"(exports22) {
        "use strict";
        var Alias = require_Alias();
        var identity = require_identity();
        var composeCollection = require_compose_collection();
        var composeScalar = require_compose_scalar();
        var resolveEnd = require_resolve_end();
        var utilEmptyScalarPosition = require_util_empty_scalar_position();
        var CN = { composeNode, composeEmptyNode };
        function composeNode(ctx, token, props, onError) {
          const atKey = ctx.atKey;
          const { spaceBefore, comment, anchor, tag } = props;
          let node;
          let isSrcToken = true;
          switch (token.type) {
            case "alias":
              node = composeAlias(ctx, token, onError);
              if (anchor || tag)
                onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
              break;
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar":
            case "block-scalar":
              node = composeScalar.composeScalar(ctx, token, tag, onError);
              if (anchor)
                node.anchor = anchor.source.substring(1);
              break;
            case "block-map":
            case "block-seq":
            case "flow-collection":
              try {
                node = composeCollection.composeCollection(CN, ctx, token, props, onError);
                if (anchor)
                  node.anchor = anchor.source.substring(1);
              } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                onError(token, "RESOURCE_EXHAUSTION", message);
              }
              break;
            default: {
              const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
              onError(token, "UNEXPECTED_TOKEN", message);
              isSrcToken = false;
            }
          }
          node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
          if (anchor && node.anchor === "")
            onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
          if (atKey && ctx.options.stringKeys && (!identity.isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
            const msg = "With stringKeys, all keys must be strings";
            onError(tag ?? token, "NON_STRING_KEY", msg);
          }
          if (spaceBefore)
            node.spaceBefore = true;
          if (comment) {
            if (token.type === "scalar" && token.source === "")
              node.comment = comment;
            else
              node.commentBefore = comment;
          }
          if (ctx.options.keepSourceTokens && isSrcToken)
            node.srcToken = token;
          return node;
        }
        function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
          const token = {
            type: "scalar",
            offset: utilEmptyScalarPosition.emptyScalarPosition(offset, before, pos),
            indent: -1,
            source: ""
          };
          const node = composeScalar.composeScalar(ctx, token, tag, onError);
          if (anchor) {
            node.anchor = anchor.source.substring(1);
            if (node.anchor === "")
              onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
          }
          if (spaceBefore)
            node.spaceBefore = true;
          if (comment) {
            node.comment = comment;
            node.range[2] = end;
          }
          return node;
        }
        function composeAlias({ options }, { offset, source, end }, onError) {
          const alias = new Alias.Alias(source.substring(1));
          if (alias.source === "")
            onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
          if (alias.source.endsWith(":"))
            onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
          const valueEnd = offset + source.length;
          const re = resolveEnd.resolveEnd(end, valueEnd, options.strict, onError);
          alias.range = [offset, valueEnd, re.offset];
          if (re.comment)
            alias.comment = re.comment;
          return alias;
        }
        exports22.composeEmptyNode = composeEmptyNode;
        exports22.composeNode = composeNode;
      }
    });
    var require_compose_doc = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/compose-doc.js"(exports22) {
        "use strict";
        var Document = require_Document();
        var composeNode = require_compose_node();
        var resolveEnd = require_resolve_end();
        var resolveProps = require_resolve_props();
        function composeDoc(options, directives, { offset, start, value, end }, onError) {
          const opts = Object.assign({ _directives: directives }, options);
          const doc = new Document.Document(void 0, opts);
          const ctx = {
            atKey: false,
            atRoot: true,
            directives: doc.directives,
            options: doc.options,
            schema: doc.schema
          };
          const props = resolveProps.resolveProps(start, {
            indicator: "doc-start",
            next: value ?? end?.[0],
            offset,
            onError,
            parentIndent: 0,
            startOnNewline: true
          });
          if (props.found) {
            doc.directives.docStart = true;
            if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
              onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
          }
          doc.contents = value ? composeNode.composeNode(ctx, value, props, onError) : composeNode.composeEmptyNode(ctx, props.end, start, null, props, onError);
          const contentEnd = doc.contents.range[2];
          const re = resolveEnd.resolveEnd(end, contentEnd, false, onError);
          if (re.comment)
            doc.comment = re.comment;
          doc.range = [offset, contentEnd, re.offset];
          return doc;
        }
        exports22.composeDoc = composeDoc;
      }
    });
    var require_composer = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/compose/composer.js"(exports22) {
        "use strict";
        var node_process = require("process");
        var directives = require_directives();
        var Document = require_Document();
        var errors = require_errors();
        var identity = require_identity();
        var composeDoc = require_compose_doc();
        var resolveEnd = require_resolve_end();
        function getErrorPos(src) {
          if (typeof src === "number")
            return [src, src + 1];
          if (Array.isArray(src))
            return src.length === 2 ? src : [src[0], src[1]];
          const { offset, source } = src;
          return [offset, offset + (typeof source === "string" ? source.length : 1)];
        }
        function parsePrelude(prelude) {
          let comment = "";
          let atComment = false;
          let afterEmptyLine = false;
          for (let i = 0; i < prelude.length; ++i) {
            const source = prelude[i];
            switch (source[0]) {
              case "#":
                comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
                atComment = true;
                afterEmptyLine = false;
                break;
              case "%":
                if (prelude[i + 1]?.[0] !== "#")
                  i += 1;
                atComment = false;
                break;
              default:
                if (!atComment)
                  afterEmptyLine = true;
                atComment = false;
            }
          }
          return { comment, afterEmptyLine };
        }
        var Composer = class {
          constructor(options = {}) {
            this.doc = null;
            this.atDirectives = false;
            this.prelude = [];
            this.errors = [];
            this.warnings = [];
            this.onError = (source, code, message, warning) => {
              const pos = getErrorPos(source);
              if (warning)
                this.warnings.push(new errors.YAMLWarning(pos, code, message));
              else
                this.errors.push(new errors.YAMLParseError(pos, code, message));
            };
            this.directives = new directives.Directives({ version: options.version || "1.2" });
            this.options = options;
          }
          decorate(doc, afterDoc) {
            const { comment, afterEmptyLine } = parsePrelude(this.prelude);
            if (comment) {
              const dc = doc.contents;
              if (afterDoc) {
                doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
              } else if (afterEmptyLine || doc.directives.docStart || !dc) {
                doc.commentBefore = comment;
              } else if (identity.isCollection(dc) && !dc.flow && dc.items.length > 0) {
                let it = dc.items[0];
                if (identity.isPair(it))
                  it = it.key;
                const cb = it.commentBefore;
                it.commentBefore = cb ? `${comment}
${cb}` : comment;
              } else {
                const cb = dc.commentBefore;
                dc.commentBefore = cb ? `${comment}
${cb}` : comment;
              }
            }
            if (afterDoc) {
              for (let i = 0; i < this.errors.length; ++i)
                doc.errors.push(this.errors[i]);
              for (let i = 0; i < this.warnings.length; ++i)
                doc.warnings.push(this.warnings[i]);
            } else {
              doc.errors = this.errors;
              doc.warnings = this.warnings;
            }
            this.prelude = [];
            this.errors = [];
            this.warnings = [];
          }
          /**
           * Current stream status information.
           *
           * Mostly useful at the end of input for an empty stream.
           */
          streamInfo() {
            return {
              comment: parsePrelude(this.prelude).comment,
              directives: this.directives,
              errors: this.errors,
              warnings: this.warnings
            };
          }
          /**
           * Compose tokens into documents.
           *
           * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
           * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
           */
          *compose(tokens, forceDoc = false, endOffset = -1) {
            for (const token of tokens)
              yield* this.next(token);
            yield* this.end(forceDoc, endOffset);
          }
          /** Advance the composer by one CST token. */
          *next(token) {
            if (node_process.env.LOG_STREAM)
              console.dir(token, { depth: null });
            switch (token.type) {
              case "directive":
                this.directives.add(token.source, (offset, message, warning) => {
                  const pos = getErrorPos(token);
                  pos[0] += offset;
                  this.onError(pos, "BAD_DIRECTIVE", message, warning);
                });
                this.prelude.push(token.source);
                this.atDirectives = true;
                break;
              case "document": {
                const doc = composeDoc.composeDoc(this.options, this.directives, token, this.onError);
                if (this.atDirectives && !doc.directives.docStart)
                  this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
                this.decorate(doc, false);
                if (this.doc)
                  yield this.doc;
                this.doc = doc;
                this.atDirectives = false;
                break;
              }
              case "byte-order-mark":
              case "space":
                break;
              case "comment":
              case "newline":
                this.prelude.push(token.source);
                break;
              case "error": {
                const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
                const error = new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
                if (this.atDirectives || !this.doc)
                  this.errors.push(error);
                else
                  this.doc.errors.push(error);
                break;
              }
              case "doc-end": {
                if (!this.doc) {
                  const msg = "Unexpected doc-end without preceding document";
                  this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
                  break;
                }
                this.doc.directives.docEnd = true;
                const end = resolveEnd.resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
                this.decorate(this.doc, true);
                if (end.comment) {
                  const dc = this.doc.comment;
                  this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
                }
                this.doc.range[2] = end.offset;
                break;
              }
              default:
                this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
            }
          }
          /**
           * Call at end of input to yield any remaining document.
           *
           * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
           * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
           */
          *end(forceDoc = false, endOffset = -1) {
            if (this.doc) {
              this.decorate(this.doc, true);
              yield this.doc;
              this.doc = null;
            } else if (forceDoc) {
              const opts = Object.assign({ _directives: this.directives }, this.options);
              const doc = new Document.Document(void 0, opts);
              if (this.atDirectives)
                this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
              doc.range = [0, endOffset, endOffset];
              this.decorate(doc, false);
              yield doc;
            }
          }
        };
        exports22.Composer = Composer;
      }
    });
    var require_cst_scalar = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/parse/cst-scalar.js"(exports22) {
        "use strict";
        var resolveBlockScalar = require_resolve_block_scalar();
        var resolveFlowScalar = require_resolve_flow_scalar();
        var errors = require_errors();
        var stringifyString = require_stringifyString();
        function resolveAsScalar(token, strict = true, onError) {
          if (token) {
            const _onError = (pos, code, message) => {
              const offset = typeof pos === "number" ? pos : Array.isArray(pos) ? pos[0] : pos.offset;
              if (onError)
                onError(offset, code, message);
              else
                throw new errors.YAMLParseError([offset, offset + 1], code, message);
            };
            switch (token.type) {
              case "scalar":
              case "single-quoted-scalar":
              case "double-quoted-scalar":
                return resolveFlowScalar.resolveFlowScalar(token, strict, _onError);
              case "block-scalar":
                return resolveBlockScalar.resolveBlockScalar({ options: { strict } }, token, _onError);
            }
          }
          return null;
        }
        function createScalarToken(value, context) {
          const { implicitKey = false, indent, inFlow = false, offset = -1, type = "PLAIN" } = context;
          const source = stringifyString.stringifyString({ type, value }, {
            implicitKey,
            indent: indent > 0 ? " ".repeat(indent) : "",
            inFlow,
            options: { blockQuote: true, lineWidth: -1 }
          });
          const end = context.end ?? [
            { type: "newline", offset: -1, indent, source: "\n" }
          ];
          switch (source[0]) {
            case "|":
            case ">": {
              const he = source.indexOf("\n");
              const head = source.substring(0, he);
              const body = source.substring(he + 1) + "\n";
              const props = [
                { type: "block-scalar-header", offset, indent, source: head }
              ];
              if (!addEndtoBlockProps(props, end))
                props.push({ type: "newline", offset: -1, indent, source: "\n" });
              return { type: "block-scalar", offset, indent, props, source: body };
            }
            case '"':
              return { type: "double-quoted-scalar", offset, indent, source, end };
            case "'":
              return { type: "single-quoted-scalar", offset, indent, source, end };
            default:
              return { type: "scalar", offset, indent, source, end };
          }
        }
        function setScalarValue(token, value, context = {}) {
          let { afterKey = false, implicitKey = false, inFlow = false, type } = context;
          let indent = "indent" in token ? token.indent : null;
          if (afterKey && typeof indent === "number")
            indent += 2;
          if (!type)
            switch (token.type) {
              case "single-quoted-scalar":
                type = "QUOTE_SINGLE";
                break;
              case "double-quoted-scalar":
                type = "QUOTE_DOUBLE";
                break;
              case "block-scalar": {
                const header = token.props[0];
                if (header.type !== "block-scalar-header")
                  throw new Error("Invalid block scalar header");
                type = header.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
                break;
              }
              default:
                type = "PLAIN";
            }
          const source = stringifyString.stringifyString({ type, value }, {
            implicitKey: implicitKey || indent === null,
            indent: indent !== null && indent > 0 ? " ".repeat(indent) : "",
            inFlow,
            options: { blockQuote: true, lineWidth: -1 }
          });
          switch (source[0]) {
            case "|":
            case ">":
              setBlockScalarValue(token, source);
              break;
            case '"':
              setFlowScalarValue(token, source, "double-quoted-scalar");
              break;
            case "'":
              setFlowScalarValue(token, source, "single-quoted-scalar");
              break;
            default:
              setFlowScalarValue(token, source, "scalar");
          }
        }
        function setBlockScalarValue(token, source) {
          const he = source.indexOf("\n");
          const head = source.substring(0, he);
          const body = source.substring(he + 1) + "\n";
          if (token.type === "block-scalar") {
            const header = token.props[0];
            if (header.type !== "block-scalar-header")
              throw new Error("Invalid block scalar header");
            header.source = head;
            token.source = body;
          } else {
            const { offset } = token;
            const indent = "indent" in token ? token.indent : -1;
            const props = [
              { type: "block-scalar-header", offset, indent, source: head }
            ];
            if (!addEndtoBlockProps(props, "end" in token ? token.end : void 0))
              props.push({ type: "newline", offset: -1, indent, source: "\n" });
            for (const key of Object.keys(token))
              if (key !== "type" && key !== "offset")
                delete token[key];
            Object.assign(token, { type: "block-scalar", indent, props, source: body });
          }
        }
        function addEndtoBlockProps(props, end) {
          if (end)
            for (const st of end)
              switch (st.type) {
                case "space":
                case "comment":
                  props.push(st);
                  break;
                case "newline":
                  props.push(st);
                  return true;
              }
          return false;
        }
        function setFlowScalarValue(token, source, type) {
          switch (token.type) {
            case "scalar":
            case "double-quoted-scalar":
            case "single-quoted-scalar":
              token.type = type;
              token.source = source;
              break;
            case "block-scalar": {
              const end = token.props.slice(1);
              let oa = source.length;
              if (token.props[0].type === "block-scalar-header")
                oa -= token.props[0].source.length;
              for (const tok of end)
                tok.offset += oa;
              delete token.props;
              Object.assign(token, { type, source, end });
              break;
            }
            case "block-map":
            case "block-seq": {
              const offset = token.offset + source.length;
              const nl = { type: "newline", offset, indent: token.indent, source: "\n" };
              delete token.items;
              Object.assign(token, { type, source, end: [nl] });
              break;
            }
            default: {
              const indent = "indent" in token ? token.indent : -1;
              const end = "end" in token && Array.isArray(token.end) ? token.end.filter((st) => st.type === "space" || st.type === "comment" || st.type === "newline") : [];
              for (const key of Object.keys(token))
                if (key !== "type" && key !== "offset")
                  delete token[key];
              Object.assign(token, { type, indent, source, end });
            }
          }
        }
        exports22.createScalarToken = createScalarToken;
        exports22.resolveAsScalar = resolveAsScalar;
        exports22.setScalarValue = setScalarValue;
      }
    });
    var require_cst_stringify = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/parse/cst-stringify.js"(exports22) {
        "use strict";
        var stringify = (cst) => "type" in cst ? stringifyToken(cst) : stringifyItem(cst);
        function stringifyToken(token) {
          switch (token.type) {
            case "block-scalar": {
              let res = "";
              for (const tok of token.props)
                res += stringifyToken(tok);
              return res + token.source;
            }
            case "block-map":
            case "block-seq": {
              let res = "";
              for (const item of token.items)
                res += stringifyItem(item);
              return res;
            }
            case "flow-collection": {
              let res = token.start.source;
              for (const item of token.items)
                res += stringifyItem(item);
              for (const st of token.end)
                res += st.source;
              return res;
            }
            case "document": {
              let res = stringifyItem(token);
              if (token.end)
                for (const st of token.end)
                  res += st.source;
              return res;
            }
            default: {
              let res = token.source;
              if ("end" in token && token.end)
                for (const st of token.end)
                  res += st.source;
              return res;
            }
          }
        }
        function stringifyItem({ start, key, sep: sep2, value }) {
          let res = "";
          for (const st of start)
            res += st.source;
          if (key)
            res += stringifyToken(key);
          if (sep2)
            for (const st of sep2)
              res += st.source;
          if (value)
            res += stringifyToken(value);
          return res;
        }
        exports22.stringify = stringify;
      }
    });
    var require_cst_visit = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/parse/cst-visit.js"(exports22) {
        "use strict";
        var BREAK = /* @__PURE__ */ Symbol("break visit");
        var SKIP = /* @__PURE__ */ Symbol("skip children");
        var REMOVE = /* @__PURE__ */ Symbol("remove item");
        function visit(cst, visitor) {
          if ("type" in cst && cst.type === "document")
            cst = { start: cst.start, value: cst.value };
          _visit(Object.freeze([]), cst, visitor);
        }
        visit.BREAK = BREAK;
        visit.SKIP = SKIP;
        visit.REMOVE = REMOVE;
        visit.itemAtPath = (cst, path2) => {
          let item = cst;
          for (const [field, index] of path2) {
            const tok = item?.[field];
            if (tok && "items" in tok) {
              item = tok.items[index];
            } else
              return void 0;
          }
          return item;
        };
        visit.parentCollection = (cst, path2) => {
          const parent = visit.itemAtPath(cst, path2.slice(0, -1));
          const field = path2[path2.length - 1][0];
          const coll = parent?.[field];
          if (coll && "items" in coll)
            return coll;
          throw new Error("Parent collection not found");
        };
        function _visit(path2, item, visitor) {
          let ctrl = visitor(item, path2);
          if (typeof ctrl === "symbol")
            return ctrl;
          for (const field of ["key", "value"]) {
            const token = item[field];
            if (token && "items" in token) {
              for (let i = 0; i < token.items.length; ++i) {
                const ci = _visit(Object.freeze(path2.concat([[field, i]])), token.items[i], visitor);
                if (typeof ci === "number")
                  i = ci - 1;
                else if (ci === BREAK)
                  return BREAK;
                else if (ci === REMOVE) {
                  token.items.splice(i, 1);
                  i -= 1;
                }
              }
              if (typeof ctrl === "function" && field === "key")
                ctrl = ctrl(item, path2);
            }
          }
          return typeof ctrl === "function" ? ctrl(item, path2) : ctrl;
        }
        exports22.visit = visit;
      }
    });
    var require_cst = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/parse/cst.js"(exports22) {
        "use strict";
        var cstScalar = require_cst_scalar();
        var cstStringify = require_cst_stringify();
        var cstVisit = require_cst_visit();
        var BOM = "\uFEFF";
        var DOCUMENT = "";
        var FLOW_END = "";
        var SCALAR = "";
        var isCollection = (token) => !!token && "items" in token;
        var isScalar = (token) => !!token && (token.type === "scalar" || token.type === "single-quoted-scalar" || token.type === "double-quoted-scalar" || token.type === "block-scalar");
        function prettyToken(token) {
          switch (token) {
            case BOM:
              return "<BOM>";
            case DOCUMENT:
              return "<DOC>";
            case FLOW_END:
              return "<FLOW_END>";
            case SCALAR:
              return "<SCALAR>";
            default:
              return JSON.stringify(token);
          }
        }
        function tokenType(source) {
          switch (source) {
            case BOM:
              return "byte-order-mark";
            case DOCUMENT:
              return "doc-mode";
            case FLOW_END:
              return "flow-error-end";
            case SCALAR:
              return "scalar";
            case "---":
              return "doc-start";
            case "...":
              return "doc-end";
            case "":
            case "\n":
            case "\r\n":
              return "newline";
            case "-":
              return "seq-item-ind";
            case "?":
              return "explicit-key-ind";
            case ":":
              return "map-value-ind";
            case "{":
              return "flow-map-start";
            case "}":
              return "flow-map-end";
            case "[":
              return "flow-seq-start";
            case "]":
              return "flow-seq-end";
            case ",":
              return "comma";
          }
          switch (source[0]) {
            case " ":
            case "	":
              return "space";
            case "#":
              return "comment";
            case "%":
              return "directive-line";
            case "*":
              return "alias";
            case "&":
              return "anchor";
            case "!":
              return "tag";
            case "'":
              return "single-quoted-scalar";
            case '"':
              return "double-quoted-scalar";
            case "|":
            case ">":
              return "block-scalar-header";
          }
          return null;
        }
        exports22.createScalarToken = cstScalar.createScalarToken;
        exports22.resolveAsScalar = cstScalar.resolveAsScalar;
        exports22.setScalarValue = cstScalar.setScalarValue;
        exports22.stringify = cstStringify.stringify;
        exports22.visit = cstVisit.visit;
        exports22.BOM = BOM;
        exports22.DOCUMENT = DOCUMENT;
        exports22.FLOW_END = FLOW_END;
        exports22.SCALAR = SCALAR;
        exports22.isCollection = isCollection;
        exports22.isScalar = isScalar;
        exports22.prettyToken = prettyToken;
        exports22.tokenType = tokenType;
      }
    });
    var require_lexer = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/parse/lexer.js"(exports22) {
        "use strict";
        var cst = require_cst();
        function isEmpty(ch) {
          switch (ch) {
            case void 0:
            case " ":
            case "\n":
            case "\r":
            case "	":
              return true;
            default:
              return false;
          }
        }
        var hexDigits = new Set("0123456789ABCDEFabcdef");
        var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
        var flowIndicatorChars = new Set(",[]{}");
        var invalidAnchorChars = new Set(" ,[]{}\n\r	");
        var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
        var Lexer = class {
          constructor() {
            this.atEnd = false;
            this.blockScalarIndent = -1;
            this.blockScalarKeep = false;
            this.buffer = "";
            this.flowKey = false;
            this.flowLevel = 0;
            this.indentNext = 0;
            this.indentValue = 0;
            this.lineEndPos = null;
            this.next = null;
            this.pos = 0;
          }
          /**
           * Generate YAML tokens from the `source` string. If `incomplete`,
           * a part of the last line may be left as a buffer for the next call.
           *
           * @returns A generator of lexical tokens
           */
          *lex(source, incomplete = false) {
            if (source) {
              if (typeof source !== "string")
                throw TypeError("source is not a string");
              this.buffer = this.buffer ? this.buffer + source : source;
              this.lineEndPos = null;
            }
            this.atEnd = !incomplete;
            let next = this.next ?? "stream";
            while (next && (incomplete || this.hasChars(1)))
              next = yield* this.parseNext(next);
          }
          atLineEnd() {
            let i = this.pos;
            let ch = this.buffer[i];
            while (ch === " " || ch === "	")
              ch = this.buffer[++i];
            if (!ch || ch === "#" || ch === "\n")
              return true;
            if (ch === "\r")
              return this.buffer[i + 1] === "\n";
            return false;
          }
          charAt(n) {
            return this.buffer[this.pos + n];
          }
          continueScalar(offset) {
            let ch = this.buffer[offset];
            if (this.indentNext > 0) {
              let indent = 0;
              while (ch === " ")
                ch = this.buffer[++indent + offset];
              if (ch === "\r") {
                const next = this.buffer[indent + offset + 1];
                if (next === "\n" || !next && !this.atEnd)
                  return offset + indent + 1;
              }
              return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
            }
            if (ch === "-" || ch === ".") {
              const dt = this.buffer.substr(offset, 3);
              if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
                return -1;
            }
            return offset;
          }
          getLine() {
            let end = this.lineEndPos;
            if (typeof end !== "number" || end !== -1 && end < this.pos) {
              end = this.buffer.indexOf("\n", this.pos);
              this.lineEndPos = end;
            }
            if (end === -1)
              return this.atEnd ? this.buffer.substring(this.pos) : null;
            if (this.buffer[end - 1] === "\r")
              end -= 1;
            return this.buffer.substring(this.pos, end);
          }
          hasChars(n) {
            return this.pos + n <= this.buffer.length;
          }
          setNext(state) {
            this.buffer = this.buffer.substring(this.pos);
            this.pos = 0;
            this.lineEndPos = null;
            this.next = state;
            return null;
          }
          peek(n) {
            return this.buffer.substr(this.pos, n);
          }
          *parseNext(next) {
            switch (next) {
              case "stream":
                return yield* this.parseStream();
              case "line-start":
                return yield* this.parseLineStart();
              case "block-start":
                return yield* this.parseBlockStart();
              case "doc":
                return yield* this.parseDocument();
              case "flow":
                return yield* this.parseFlowCollection();
              case "quoted-scalar":
                return yield* this.parseQuotedScalar();
              case "block-scalar":
                return yield* this.parseBlockScalar();
              case "plain-scalar":
                return yield* this.parsePlainScalar();
            }
          }
          *parseStream() {
            let line = this.getLine();
            if (line === null)
              return this.setNext("stream");
            if (line[0] === cst.BOM) {
              yield* this.pushCount(1);
              line = line.substring(1);
            }
            if (line[0] === "%") {
              let dirEnd = line.length;
              let cs = line.indexOf("#");
              while (cs !== -1) {
                const ch = line[cs - 1];
                if (ch === " " || ch === "	") {
                  dirEnd = cs - 1;
                  break;
                } else {
                  cs = line.indexOf("#", cs + 1);
                }
              }
              while (true) {
                const ch = line[dirEnd - 1];
                if (ch === " " || ch === "	")
                  dirEnd -= 1;
                else
                  break;
              }
              const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
              yield* this.pushCount(line.length - n);
              this.pushNewline();
              return "stream";
            }
            if (this.atLineEnd()) {
              const sp = yield* this.pushSpaces(true);
              yield* this.pushCount(line.length - sp);
              yield* this.pushNewline();
              return "stream";
            }
            yield cst.DOCUMENT;
            return yield* this.parseLineStart();
          }
          *parseLineStart() {
            const ch = this.charAt(0);
            if (!ch && !this.atEnd)
              return this.setNext("line-start");
            if (ch === "-" || ch === ".") {
              if (!this.atEnd && !this.hasChars(4))
                return this.setNext("line-start");
              const s = this.peek(3);
              if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
                yield* this.pushCount(3);
                this.indentValue = 0;
                this.indentNext = 0;
                return s === "---" ? "doc" : "stream";
              }
            }
            this.indentValue = yield* this.pushSpaces(false);
            if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
              this.indentNext = this.indentValue;
            return yield* this.parseBlockStart();
          }
          *parseBlockStart() {
            const [ch0, ch1] = this.peek(2);
            if (!ch1 && !this.atEnd)
              return this.setNext("block-start");
            if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
              const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
              this.indentNext = this.indentValue + 1;
              this.indentValue += n;
              return "block-start";
            }
            return "doc";
          }
          *parseDocument() {
            yield* this.pushSpaces(true);
            const line = this.getLine();
            if (line === null)
              return this.setNext("doc");
            let n = yield* this.pushIndicators();
            switch (line[n]) {
              case "#":
                yield* this.pushCount(line.length - n);
              // fallthrough
              case void 0:
                yield* this.pushNewline();
                return yield* this.parseLineStart();
              case "{":
              case "[":
                yield* this.pushCount(1);
                this.flowKey = false;
                this.flowLevel = 1;
                return "flow";
              case "}":
              case "]":
                yield* this.pushCount(1);
                return "doc";
              case "*":
                yield* this.pushUntil(isNotAnchorChar);
                return "doc";
              case '"':
              case "'":
                return yield* this.parseQuotedScalar();
              case "|":
              case ">":
                n += yield* this.parseBlockScalarHeader();
                n += yield* this.pushSpaces(true);
                yield* this.pushCount(line.length - n);
                yield* this.pushNewline();
                return yield* this.parseBlockScalar();
              default:
                return yield* this.parsePlainScalar();
            }
          }
          *parseFlowCollection() {
            let nl, sp;
            let indent = -1;
            do {
              nl = yield* this.pushNewline();
              if (nl > 0) {
                sp = yield* this.pushSpaces(false);
                this.indentValue = indent = sp;
              } else {
                sp = 0;
              }
              sp += yield* this.pushSpaces(true);
            } while (nl + sp > 0);
            const line = this.getLine();
            if (line === null)
              return this.setNext("flow");
            if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
              const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
              if (!atFlowEndMarker) {
                this.flowLevel = 0;
                yield cst.FLOW_END;
                return yield* this.parseLineStart();
              }
            }
            let n = 0;
            while (line[n] === ",") {
              n += yield* this.pushCount(1);
              n += yield* this.pushSpaces(true);
              this.flowKey = false;
            }
            n += yield* this.pushIndicators();
            switch (line[n]) {
              case void 0:
                return "flow";
              case "#":
                yield* this.pushCount(line.length - n);
                return "flow";
              case "{":
              case "[":
                yield* this.pushCount(1);
                this.flowKey = false;
                this.flowLevel += 1;
                return "flow";
              case "}":
              case "]":
                yield* this.pushCount(1);
                this.flowKey = true;
                this.flowLevel -= 1;
                return this.flowLevel ? "flow" : "doc";
              case "*":
                yield* this.pushUntil(isNotAnchorChar);
                return "flow";
              case '"':
              case "'":
                this.flowKey = true;
                return yield* this.parseQuotedScalar();
              case ":": {
                const next = this.charAt(1);
                if (this.flowKey || isEmpty(next) || next === ",") {
                  this.flowKey = false;
                  yield* this.pushCount(1);
                  yield* this.pushSpaces(true);
                  return "flow";
                }
              }
              // fallthrough
              default:
                this.flowKey = false;
                return yield* this.parsePlainScalar();
            }
          }
          *parseQuotedScalar() {
            const quote = this.charAt(0);
            let end = this.buffer.indexOf(quote, this.pos + 1);
            if (quote === "'") {
              while (end !== -1 && this.buffer[end + 1] === "'")
                end = this.buffer.indexOf("'", end + 2);
            } else {
              while (end !== -1) {
                let n = 0;
                while (this.buffer[end - 1 - n] === "\\")
                  n += 1;
                if (n % 2 === 0)
                  break;
                end = this.buffer.indexOf('"', end + 1);
              }
            }
            const qb = this.buffer.substring(0, end);
            let nl = qb.indexOf("\n", this.pos);
            if (nl !== -1) {
              while (nl !== -1) {
                const cs = this.continueScalar(nl + 1);
                if (cs === -1)
                  break;
                nl = qb.indexOf("\n", cs);
              }
              if (nl !== -1) {
                end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
              }
            }
            if (end === -1) {
              if (!this.atEnd)
                return this.setNext("quoted-scalar");
              end = this.buffer.length;
            }
            yield* this.pushToIndex(end + 1, false);
            return this.flowLevel ? "flow" : "doc";
          }
          *parseBlockScalarHeader() {
            this.blockScalarIndent = -1;
            this.blockScalarKeep = false;
            let i = this.pos;
            while (true) {
              const ch = this.buffer[++i];
              if (ch === "+")
                this.blockScalarKeep = true;
              else if (ch > "0" && ch <= "9")
                this.blockScalarIndent = Number(ch) - 1;
              else if (ch !== "-")
                break;
            }
            return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
          }
          *parseBlockScalar() {
            let nl = this.pos - 1;
            let indent = 0;
            let ch;
            loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
              switch (ch) {
                case " ":
                  indent += 1;
                  break;
                case "\n":
                  nl = i2;
                  indent = 0;
                  break;
                case "\r": {
                  const next = this.buffer[i2 + 1];
                  if (!next && !this.atEnd)
                    return this.setNext("block-scalar");
                  if (next === "\n")
                    break;
                }
                // fallthrough
                default:
                  break loop;
              }
            }
            if (!ch && !this.atEnd)
              return this.setNext("block-scalar");
            if (indent >= this.indentNext) {
              if (this.blockScalarIndent === -1)
                this.indentNext = indent;
              else {
                this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
              }
              do {
                const cs = this.continueScalar(nl + 1);
                if (cs === -1)
                  break;
                nl = this.buffer.indexOf("\n", cs);
              } while (nl !== -1);
              if (nl === -1) {
                if (!this.atEnd)
                  return this.setNext("block-scalar");
                nl = this.buffer.length;
              }
            }
            let i = nl + 1;
            ch = this.buffer[i];
            while (ch === " ")
              ch = this.buffer[++i];
            if (ch === "	") {
              while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
                ch = this.buffer[++i];
              nl = i - 1;
            } else if (!this.blockScalarKeep) {
              do {
                let i2 = nl - 1;
                let ch2 = this.buffer[i2];
                if (ch2 === "\r")
                  ch2 = this.buffer[--i2];
                const lastChar = i2;
                while (ch2 === " ")
                  ch2 = this.buffer[--i2];
                if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
                  nl = i2;
                else
                  break;
              } while (true);
            }
            yield cst.SCALAR;
            yield* this.pushToIndex(nl + 1, true);
            return yield* this.parseLineStart();
          }
          *parsePlainScalar() {
            const inFlow = this.flowLevel > 0;
            let end = this.pos - 1;
            let i = this.pos - 1;
            let ch;
            while (ch = this.buffer[++i]) {
              if (ch === ":") {
                const next = this.buffer[i + 1];
                if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
                  break;
                end = i;
              } else if (isEmpty(ch)) {
                let next = this.buffer[i + 1];
                if (ch === "\r") {
                  if (next === "\n") {
                    i += 1;
                    ch = "\n";
                    next = this.buffer[i + 1];
                  } else
                    end = i;
                }
                if (next === "#" || inFlow && flowIndicatorChars.has(next))
                  break;
                if (ch === "\n") {
                  const cs = this.continueScalar(i + 1);
                  if (cs === -1)
                    break;
                  i = Math.max(i, cs - 2);
                }
              } else {
                if (inFlow && flowIndicatorChars.has(ch))
                  break;
                end = i;
              }
            }
            if (!ch && !this.atEnd)
              return this.setNext("plain-scalar");
            yield cst.SCALAR;
            yield* this.pushToIndex(end + 1, true);
            return inFlow ? "flow" : "doc";
          }
          *pushCount(n) {
            if (n > 0) {
              yield this.buffer.substr(this.pos, n);
              this.pos += n;
              return n;
            }
            return 0;
          }
          *pushToIndex(i, allowEmpty) {
            const s = this.buffer.slice(this.pos, i);
            if (s) {
              yield s;
              this.pos += s.length;
              return s.length;
            } else if (allowEmpty)
              yield "";
            return 0;
          }
          *pushIndicators() {
            let n = 0;
            loop: while (true) {
              switch (this.charAt(0)) {
                case "!":
                  n += yield* this.pushTag();
                  n += yield* this.pushSpaces(true);
                  continue loop;
                case "&":
                  n += yield* this.pushUntil(isNotAnchorChar);
                  n += yield* this.pushSpaces(true);
                  continue loop;
                case "-":
                // this is an error
                case "?":
                // this is an error outside flow collections
                case ":": {
                  const inFlow = this.flowLevel > 0;
                  const ch1 = this.charAt(1);
                  if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
                    if (!inFlow)
                      this.indentNext = this.indentValue + 1;
                    else if (this.flowKey)
                      this.flowKey = false;
                    n += yield* this.pushCount(1);
                    n += yield* this.pushSpaces(true);
                    continue loop;
                  }
                }
              }
              break loop;
            }
            return n;
          }
          *pushTag() {
            if (this.charAt(1) === "<") {
              let i = this.pos + 2;
              let ch = this.buffer[i];
              while (!isEmpty(ch) && ch !== ">")
                ch = this.buffer[++i];
              return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
            } else {
              let i = this.pos + 1;
              let ch = this.buffer[i];
              while (ch) {
                if (tagChars.has(ch))
                  ch = this.buffer[++i];
                else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
                  ch = this.buffer[i += 3];
                } else
                  break;
              }
              return yield* this.pushToIndex(i, false);
            }
          }
          *pushNewline() {
            const ch = this.buffer[this.pos];
            if (ch === "\n")
              return yield* this.pushCount(1);
            else if (ch === "\r" && this.charAt(1) === "\n")
              return yield* this.pushCount(2);
            else
              return 0;
          }
          *pushSpaces(allowTabs) {
            let i = this.pos - 1;
            let ch;
            do {
              ch = this.buffer[++i];
            } while (ch === " " || allowTabs && ch === "	");
            const n = i - this.pos;
            if (n > 0) {
              yield this.buffer.substr(this.pos, n);
              this.pos = i;
            }
            return n;
          }
          *pushUntil(test) {
            let i = this.pos;
            let ch = this.buffer[i];
            while (!test(ch))
              ch = this.buffer[++i];
            return yield* this.pushToIndex(i, false);
          }
        };
        exports22.Lexer = Lexer;
      }
    });
    var require_line_counter = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/parse/line-counter.js"(exports22) {
        "use strict";
        var LineCounter = class {
          constructor() {
            this.lineStarts = [];
            this.addNewLine = (offset) => this.lineStarts.push(offset);
            this.linePos = (offset) => {
              let low = 0;
              let high = this.lineStarts.length;
              while (low < high) {
                const mid = low + high >> 1;
                if (this.lineStarts[mid] < offset)
                  low = mid + 1;
                else
                  high = mid;
              }
              if (this.lineStarts[low] === offset)
                return { line: low + 1, col: 1 };
              if (low === 0)
                return { line: 0, col: offset };
              const start = this.lineStarts[low - 1];
              return { line: low, col: offset - start + 1 };
            };
          }
        };
        exports22.LineCounter = LineCounter;
      }
    });
    var require_parser = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/parse/parser.js"(exports22) {
        "use strict";
        var node_process = require("process");
        var cst = require_cst();
        var lexer = require_lexer();
        function includesToken(list, type) {
          for (let i = 0; i < list.length; ++i)
            if (list[i].type === type)
              return true;
          return false;
        }
        function findNonEmptyIndex(list) {
          for (let i = 0; i < list.length; ++i) {
            switch (list[i].type) {
              case "space":
              case "comment":
              case "newline":
                break;
              default:
                return i;
            }
          }
          return -1;
        }
        function isFlowToken(token) {
          switch (token?.type) {
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar":
            case "flow-collection":
              return true;
            default:
              return false;
          }
        }
        function getPrevProps(parent) {
          switch (parent.type) {
            case "document":
              return parent.start;
            case "block-map": {
              const it = parent.items[parent.items.length - 1];
              return it.sep ?? it.start;
            }
            case "block-seq":
              return parent.items[parent.items.length - 1].start;
            /* istanbul ignore next should not happen */
            default:
              return [];
          }
        }
        function getFirstKeyStartProps(prev) {
          if (prev.length === 0)
            return [];
          let i = prev.length;
          loop: while (--i >= 0) {
            switch (prev[i].type) {
              case "doc-start":
              case "explicit-key-ind":
              case "map-value-ind":
              case "seq-item-ind":
              case "newline":
                break loop;
            }
          }
          while (prev[++i]?.type === "space") {
          }
          return prev.splice(i, prev.length);
        }
        function arrayPushArray(target, source) {
          if (source.length < 1e5)
            Array.prototype.push.apply(target, source);
          else
            for (let i = 0; i < source.length; ++i)
              target.push(source[i]);
        }
        function fixFlowSeqItems(fc) {
          if (fc.start.type === "flow-seq-start") {
            for (const it of fc.items) {
              if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
                if (it.key)
                  it.value = it.key;
                delete it.key;
                if (isFlowToken(it.value)) {
                  if (it.value.end)
                    arrayPushArray(it.value.end, it.sep);
                  else
                    it.value.end = it.sep;
                } else
                  arrayPushArray(it.start, it.sep);
                delete it.sep;
              }
            }
          }
        }
        var Parser = class {
          /**
           * @param onNewLine - If defined, called separately with the start position of
           *   each new line (in `parse()`, including the start of input).
           */
          constructor(onNewLine) {
            this.atNewLine = true;
            this.atScalar = false;
            this.indent = 0;
            this.offset = 0;
            this.onKeyLine = false;
            this.stack = [];
            this.source = "";
            this.type = "";
            this.lexer = new lexer.Lexer();
            this.onNewLine = onNewLine;
          }
          /**
           * Parse `source` as a YAML stream.
           * If `incomplete`, a part of the last line may be left as a buffer for the next call.
           *
           * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
           *
           * @returns A generator of tokens representing each directive, document, and other structure.
           */
          *parse(source, incomplete = false) {
            if (this.onNewLine && this.offset === 0)
              this.onNewLine(0);
            for (const lexeme of this.lexer.lex(source, incomplete))
              yield* this.next(lexeme);
            if (!incomplete)
              yield* this.end();
          }
          /**
           * Advance the parser by the `source` of one lexical token.
           */
          *next(source) {
            this.source = source;
            if (node_process.env.LOG_TOKENS)
              console.log("|", cst.prettyToken(source));
            if (this.atScalar) {
              this.atScalar = false;
              yield* this.step();
              this.offset += source.length;
              return;
            }
            const type = cst.tokenType(source);
            if (!type) {
              const message = `Not a YAML token: ${source}`;
              yield* this.pop({ type: "error", offset: this.offset, message, source });
              this.offset += source.length;
            } else if (type === "scalar") {
              this.atNewLine = false;
              this.atScalar = true;
              this.type = "scalar";
            } else {
              this.type = type;
              yield* this.step();
              switch (type) {
                case "newline":
                  this.atNewLine = true;
                  this.indent = 0;
                  if (this.onNewLine)
                    this.onNewLine(this.offset + source.length);
                  break;
                case "space":
                  if (this.atNewLine && source[0] === " ")
                    this.indent += source.length;
                  break;
                case "explicit-key-ind":
                case "map-value-ind":
                case "seq-item-ind":
                  if (this.atNewLine)
                    this.indent += source.length;
                  break;
                case "doc-mode":
                case "flow-error-end":
                  return;
                default:
                  this.atNewLine = false;
              }
              this.offset += source.length;
            }
          }
          /** Call at end of input to push out any remaining constructions */
          *end() {
            while (this.stack.length > 0)
              yield* this.pop();
          }
          get sourceToken() {
            const st = {
              type: this.type,
              offset: this.offset,
              indent: this.indent,
              source: this.source
            };
            return st;
          }
          *step() {
            const top = this.peek(1);
            if (this.type === "doc-end" && top?.type !== "doc-end") {
              while (this.stack.length > 0)
                yield* this.pop();
              this.stack.push({
                type: "doc-end",
                offset: this.offset,
                source: this.source
              });
              return;
            }
            if (!top)
              return yield* this.stream();
            switch (top.type) {
              case "document":
                return yield* this.document(top);
              case "alias":
              case "scalar":
              case "single-quoted-scalar":
              case "double-quoted-scalar":
                return yield* this.scalar(top);
              case "block-scalar":
                return yield* this.blockScalar(top);
              case "block-map":
                return yield* this.blockMap(top);
              case "block-seq":
                return yield* this.blockSequence(top);
              case "flow-collection":
                return yield* this.flowCollection(top);
              case "doc-end":
                return yield* this.documentEnd(top);
            }
            yield* this.pop();
          }
          peek(n) {
            return this.stack[this.stack.length - n];
          }
          *pop(error) {
            const token = error ?? this.stack.pop();
            if (!token) {
              const message = "Tried to pop an empty stack";
              yield { type: "error", offset: this.offset, source: "", message };
            } else if (this.stack.length === 0) {
              yield token;
            } else {
              const top = this.peek(1);
              if (token.type === "block-scalar") {
                token.indent = "indent" in top ? top.indent : 0;
              } else if (token.type === "flow-collection" && top.type === "document") {
                token.indent = 0;
              }
              if (token.type === "flow-collection")
                fixFlowSeqItems(token);
              switch (top.type) {
                case "document":
                  top.value = token;
                  break;
                case "block-scalar":
                  top.props.push(token);
                  break;
                case "block-map": {
                  const it = top.items[top.items.length - 1];
                  if (it.value) {
                    top.items.push({ start: [], key: token, sep: [] });
                    this.onKeyLine = true;
                    return;
                  } else if (it.sep) {
                    it.value = token;
                  } else {
                    Object.assign(it, { key: token, sep: [] });
                    this.onKeyLine = !it.explicitKey;
                    return;
                  }
                  break;
                }
                case "block-seq": {
                  const it = top.items[top.items.length - 1];
                  if (it.value)
                    top.items.push({ start: [], value: token });
                  else
                    it.value = token;
                  break;
                }
                case "flow-collection": {
                  const it = top.items[top.items.length - 1];
                  if (!it || it.value)
                    top.items.push({ start: [], key: token, sep: [] });
                  else if (it.sep)
                    it.value = token;
                  else
                    Object.assign(it, { key: token, sep: [] });
                  return;
                }
                /* istanbul ignore next should not happen */
                default:
                  yield* this.pop();
                  yield* this.pop(token);
              }
              if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
                const last = token.items[token.items.length - 1];
                if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
                  if (top.type === "document")
                    top.end = last.start;
                  else
                    top.items.push({ start: last.start });
                  token.items.splice(-1, 1);
                }
              }
            }
          }
          *stream() {
            switch (this.type) {
              case "directive-line":
                yield { type: "directive", offset: this.offset, source: this.source };
                return;
              case "byte-order-mark":
              case "space":
              case "comment":
              case "newline":
                yield this.sourceToken;
                return;
              case "doc-mode":
              case "doc-start": {
                const doc = {
                  type: "document",
                  offset: this.offset,
                  start: []
                };
                if (this.type === "doc-start")
                  doc.start.push(this.sourceToken);
                this.stack.push(doc);
                return;
              }
            }
            yield {
              type: "error",
              offset: this.offset,
              message: `Unexpected ${this.type} token in YAML stream`,
              source: this.source
            };
          }
          *document(doc) {
            if (doc.value)
              return yield* this.lineEnd(doc);
            switch (this.type) {
              case "doc-start": {
                if (findNonEmptyIndex(doc.start) !== -1) {
                  yield* this.pop();
                  yield* this.step();
                } else
                  doc.start.push(this.sourceToken);
                return;
              }
              case "anchor":
              case "tag":
              case "space":
              case "comment":
              case "newline":
                doc.start.push(this.sourceToken);
                return;
            }
            const bv = this.startBlockValue(doc);
            if (bv)
              this.stack.push(bv);
            else {
              yield {
                type: "error",
                offset: this.offset,
                message: `Unexpected ${this.type} token in YAML document`,
                source: this.source
              };
            }
          }
          *scalar(scalar) {
            if (this.type === "map-value-ind") {
              const prev = getPrevProps(this.peek(2));
              const start = getFirstKeyStartProps(prev);
              let sep2;
              if (scalar.end) {
                sep2 = scalar.end;
                sep2.push(this.sourceToken);
                delete scalar.end;
              } else
                sep2 = [this.sourceToken];
              const map = {
                type: "block-map",
                offset: scalar.offset,
                indent: scalar.indent,
                items: [{ start, key: scalar, sep: sep2 }]
              };
              this.onKeyLine = true;
              this.stack[this.stack.length - 1] = map;
            } else
              yield* this.lineEnd(scalar);
          }
          *blockScalar(scalar) {
            switch (this.type) {
              case "space":
              case "comment":
              case "newline":
                scalar.props.push(this.sourceToken);
                return;
              case "scalar":
                scalar.source = this.source;
                this.atNewLine = true;
                this.indent = 0;
                if (this.onNewLine) {
                  let nl = this.source.indexOf("\n") + 1;
                  while (nl !== 0) {
                    this.onNewLine(this.offset + nl);
                    nl = this.source.indexOf("\n", nl) + 1;
                  }
                }
                yield* this.pop();
                break;
              /* istanbul ignore next should not happen */
              default:
                yield* this.pop();
                yield* this.step();
            }
          }
          *blockMap(map) {
            const it = map.items[map.items.length - 1];
            switch (this.type) {
              case "newline":
                this.onKeyLine = false;
                if (it.value) {
                  const end = "end" in it.value ? it.value.end : void 0;
                  const last = Array.isArray(end) ? end[end.length - 1] : void 0;
                  if (last?.type === "comment")
                    end?.push(this.sourceToken);
                  else
                    map.items.push({ start: [this.sourceToken] });
                } else if (it.sep) {
                  it.sep.push(this.sourceToken);
                } else {
                  it.start.push(this.sourceToken);
                }
                return;
              case "space":
              case "comment":
                if (it.value) {
                  map.items.push({ start: [this.sourceToken] });
                } else if (it.sep) {
                  it.sep.push(this.sourceToken);
                } else {
                  if (this.atIndentedComment(it.start, map.indent)) {
                    const prev = map.items[map.items.length - 2];
                    const end = prev?.value?.end;
                    if (Array.isArray(end)) {
                      arrayPushArray(end, it.start);
                      end.push(this.sourceToken);
                      map.items.pop();
                      return;
                    }
                  }
                  it.start.push(this.sourceToken);
                }
                return;
            }
            if (this.indent >= map.indent) {
              const atMapIndent = !this.onKeyLine && this.indent === map.indent;
              const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
              let start = [];
              if (atNextItem && it.sep && !it.value) {
                const nl = [];
                for (let i = 0; i < it.sep.length; ++i) {
                  const st = it.sep[i];
                  switch (st.type) {
                    case "newline":
                      nl.push(i);
                      break;
                    case "space":
                      break;
                    case "comment":
                      if (st.indent > map.indent)
                        nl.length = 0;
                      break;
                    default:
                      nl.length = 0;
                  }
                }
                if (nl.length >= 2)
                  start = it.sep.splice(nl[1]);
              }
              switch (this.type) {
                case "anchor":
                case "tag":
                  if (atNextItem || it.value) {
                    start.push(this.sourceToken);
                    map.items.push({ start });
                    this.onKeyLine = true;
                  } else if (it.sep) {
                    it.sep.push(this.sourceToken);
                  } else {
                    it.start.push(this.sourceToken);
                  }
                  return;
                case "explicit-key-ind":
                  if (!it.sep && !it.explicitKey) {
                    it.start.push(this.sourceToken);
                    it.explicitKey = true;
                  } else if (atNextItem || it.value) {
                    start.push(this.sourceToken);
                    map.items.push({ start, explicitKey: true });
                  } else {
                    this.stack.push({
                      type: "block-map",
                      offset: this.offset,
                      indent: this.indent,
                      items: [{ start: [this.sourceToken], explicitKey: true }]
                    });
                  }
                  this.onKeyLine = true;
                  return;
                case "map-value-ind":
                  if (it.explicitKey) {
                    if (!it.sep) {
                      if (includesToken(it.start, "newline")) {
                        Object.assign(it, { key: null, sep: [this.sourceToken] });
                      } else {
                        const start2 = getFirstKeyStartProps(it.start);
                        this.stack.push({
                          type: "block-map",
                          offset: this.offset,
                          indent: this.indent,
                          items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                        });
                      }
                    } else if (it.value) {
                      map.items.push({ start: [], key: null, sep: [this.sourceToken] });
                    } else if (includesToken(it.sep, "map-value-ind")) {
                      this.stack.push({
                        type: "block-map",
                        offset: this.offset,
                        indent: this.indent,
                        items: [{ start, key: null, sep: [this.sourceToken] }]
                      });
                    } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                      const start2 = getFirstKeyStartProps(it.start);
                      const key = it.key;
                      const sep2 = it.sep;
                      sep2.push(this.sourceToken);
                      delete it.key;
                      delete it.sep;
                      this.stack.push({
                        type: "block-map",
                        offset: this.offset,
                        indent: this.indent,
                        items: [{ start: start2, key, sep: sep2 }]
                      });
                    } else if (start.length > 0) {
                      it.sep = it.sep.concat(start, this.sourceToken);
                    } else {
                      it.sep.push(this.sourceToken);
                    }
                  } else {
                    if (!it.sep) {
                      Object.assign(it, { key: null, sep: [this.sourceToken] });
                    } else if (it.value || atNextItem) {
                      map.items.push({ start, key: null, sep: [this.sourceToken] });
                    } else if (includesToken(it.sep, "map-value-ind")) {
                      this.stack.push({
                        type: "block-map",
                        offset: this.offset,
                        indent: this.indent,
                        items: [{ start: [], key: null, sep: [this.sourceToken] }]
                      });
                    } else {
                      it.sep.push(this.sourceToken);
                    }
                  }
                  this.onKeyLine = true;
                  return;
                case "alias":
                case "scalar":
                case "single-quoted-scalar":
                case "double-quoted-scalar": {
                  const fs = this.flowScalar(this.type);
                  if (atNextItem || it.value) {
                    map.items.push({ start, key: fs, sep: [] });
                    this.onKeyLine = true;
                  } else if (it.sep) {
                    this.stack.push(fs);
                  } else {
                    Object.assign(it, { key: fs, sep: [] });
                    this.onKeyLine = true;
                  }
                  return;
                }
                default: {
                  const bv = this.startBlockValue(map);
                  if (bv) {
                    if (bv.type === "block-seq") {
                      if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                        yield* this.pop({
                          type: "error",
                          offset: this.offset,
                          message: "Unexpected block-seq-ind on same line with key",
                          source: this.source
                        });
                        return;
                      }
                    } else if (atMapIndent) {
                      map.items.push({ start });
                    }
                    this.stack.push(bv);
                    return;
                  }
                }
              }
            }
            yield* this.pop();
            yield* this.step();
          }
          *blockSequence(seq) {
            const it = seq.items[seq.items.length - 1];
            switch (this.type) {
              case "newline":
                if (it.value) {
                  const end = "end" in it.value ? it.value.end : void 0;
                  const last = Array.isArray(end) ? end[end.length - 1] : void 0;
                  if (last?.type === "comment")
                    end?.push(this.sourceToken);
                  else
                    seq.items.push({ start: [this.sourceToken] });
                } else
                  it.start.push(this.sourceToken);
                return;
              case "space":
              case "comment":
                if (it.value)
                  seq.items.push({ start: [this.sourceToken] });
                else {
                  if (this.atIndentedComment(it.start, seq.indent)) {
                    const prev = seq.items[seq.items.length - 2];
                    const end = prev?.value?.end;
                    if (Array.isArray(end)) {
                      arrayPushArray(end, it.start);
                      end.push(this.sourceToken);
                      seq.items.pop();
                      return;
                    }
                  }
                  it.start.push(this.sourceToken);
                }
                return;
              case "anchor":
              case "tag":
                if (it.value || this.indent <= seq.indent)
                  break;
                it.start.push(this.sourceToken);
                return;
              case "seq-item-ind":
                if (this.indent !== seq.indent)
                  break;
                if (it.value || includesToken(it.start, "seq-item-ind"))
                  seq.items.push({ start: [this.sourceToken] });
                else
                  it.start.push(this.sourceToken);
                return;
            }
            if (this.indent > seq.indent) {
              const bv = this.startBlockValue(seq);
              if (bv) {
                this.stack.push(bv);
                return;
              }
            }
            yield* this.pop();
            yield* this.step();
          }
          *flowCollection(fc) {
            const it = fc.items[fc.items.length - 1];
            if (this.type === "flow-error-end") {
              let top;
              do {
                yield* this.pop();
                top = this.peek(1);
              } while (top?.type === "flow-collection");
            } else if (fc.end.length === 0) {
              switch (this.type) {
                case "comma":
                case "explicit-key-ind":
                  if (!it || it.sep)
                    fc.items.push({ start: [this.sourceToken] });
                  else
                    it.start.push(this.sourceToken);
                  return;
                case "map-value-ind":
                  if (!it || it.value)
                    fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
                  else if (it.sep)
                    it.sep.push(this.sourceToken);
                  else
                    Object.assign(it, { key: null, sep: [this.sourceToken] });
                  return;
                case "space":
                case "comment":
                case "newline":
                case "anchor":
                case "tag":
                  if (!it || it.value)
                    fc.items.push({ start: [this.sourceToken] });
                  else if (it.sep)
                    it.sep.push(this.sourceToken);
                  else
                    it.start.push(this.sourceToken);
                  return;
                case "alias":
                case "scalar":
                case "single-quoted-scalar":
                case "double-quoted-scalar": {
                  const fs = this.flowScalar(this.type);
                  if (!it || it.value)
                    fc.items.push({ start: [], key: fs, sep: [] });
                  else if (it.sep)
                    this.stack.push(fs);
                  else
                    Object.assign(it, { key: fs, sep: [] });
                  return;
                }
                case "flow-map-end":
                case "flow-seq-end":
                  fc.end.push(this.sourceToken);
                  return;
              }
              const bv = this.startBlockValue(fc);
              if (bv)
                this.stack.push(bv);
              else {
                yield* this.pop();
                yield* this.step();
              }
            } else {
              const parent = this.peek(2);
              if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
                yield* this.pop();
                yield* this.step();
              } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
                const prev = getPrevProps(parent);
                const start = getFirstKeyStartProps(prev);
                fixFlowSeqItems(fc);
                const sep2 = fc.end.splice(1, fc.end.length);
                sep2.push(this.sourceToken);
                const map = {
                  type: "block-map",
                  offset: fc.offset,
                  indent: fc.indent,
                  items: [{ start, key: fc, sep: sep2 }]
                };
                this.onKeyLine = true;
                this.stack[this.stack.length - 1] = map;
              } else {
                yield* this.lineEnd(fc);
              }
            }
          }
          flowScalar(type) {
            if (this.onNewLine) {
              let nl = this.source.indexOf("\n") + 1;
              while (nl !== 0) {
                this.onNewLine(this.offset + nl);
                nl = this.source.indexOf("\n", nl) + 1;
              }
            }
            return {
              type,
              offset: this.offset,
              indent: this.indent,
              source: this.source
            };
          }
          startBlockValue(parent) {
            switch (this.type) {
              case "alias":
              case "scalar":
              case "single-quoted-scalar":
              case "double-quoted-scalar":
                return this.flowScalar(this.type);
              case "block-scalar-header":
                return {
                  type: "block-scalar",
                  offset: this.offset,
                  indent: this.indent,
                  props: [this.sourceToken],
                  source: ""
                };
              case "flow-map-start":
              case "flow-seq-start":
                return {
                  type: "flow-collection",
                  offset: this.offset,
                  indent: this.indent,
                  start: this.sourceToken,
                  items: [],
                  end: []
                };
              case "seq-item-ind":
                return {
                  type: "block-seq",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [this.sourceToken] }]
                };
              case "explicit-key-ind": {
                this.onKeyLine = true;
                const prev = getPrevProps(parent);
                const start = getFirstKeyStartProps(prev);
                start.push(this.sourceToken);
                return {
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start, explicitKey: true }]
                };
              }
              case "map-value-ind": {
                this.onKeyLine = true;
                const prev = getPrevProps(parent);
                const start = getFirstKeyStartProps(prev);
                return {
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start, key: null, sep: [this.sourceToken] }]
                };
              }
            }
            return null;
          }
          atIndentedComment(start, indent) {
            if (this.type !== "comment")
              return false;
            if (this.indent <= indent)
              return false;
            return start.every((st) => st.type === "newline" || st.type === "space");
          }
          *documentEnd(docEnd) {
            if (this.type !== "doc-mode") {
              if (docEnd.end)
                docEnd.end.push(this.sourceToken);
              else
                docEnd.end = [this.sourceToken];
              if (this.type === "newline")
                yield* this.pop();
            }
          }
          *lineEnd(token) {
            switch (this.type) {
              case "comma":
              case "doc-start":
              case "doc-end":
              case "flow-seq-end":
              case "flow-map-end":
              case "map-value-ind":
                yield* this.pop();
                yield* this.step();
                break;
              case "newline":
                this.onKeyLine = false;
              // fallthrough
              case "space":
              case "comment":
              default:
                if (token.end)
                  token.end.push(this.sourceToken);
                else
                  token.end = [this.sourceToken];
                if (this.type === "newline")
                  yield* this.pop();
            }
          }
        };
        exports22.Parser = Parser;
      }
    });
    var require_public_api = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/public-api.js"(exports22) {
        "use strict";
        var composer = require_composer();
        var Document = require_Document();
        var errors = require_errors();
        var log = require_log();
        var identity = require_identity();
        var lineCounter = require_line_counter();
        var parser = require_parser();
        function parseOptions(options) {
          const prettyErrors = options.prettyErrors !== false;
          const lineCounter$1 = options.lineCounter || prettyErrors && new lineCounter.LineCounter() || null;
          return { lineCounter: lineCounter$1, prettyErrors };
        }
        function parseAllDocuments(source, options = {}) {
          const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
          const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
          const composer$1 = new composer.Composer(options);
          const docs = Array.from(composer$1.compose(parser$1.parse(source)));
          if (prettyErrors && lineCounter2)
            for (const doc of docs) {
              doc.errors.forEach(errors.prettifyError(source, lineCounter2));
              doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
            }
          if (docs.length > 0)
            return docs;
          return Object.assign([], { empty: true }, composer$1.streamInfo());
        }
        function parseDocument(source, options = {}) {
          const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
          const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
          const composer$1 = new composer.Composer(options);
          let doc = null;
          for (const _doc of composer$1.compose(parser$1.parse(source), true, source.length)) {
            if (!doc)
              doc = _doc;
            else if (doc.options.logLevel !== "silent") {
              doc.errors.push(new errors.YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
              break;
            }
          }
          if (prettyErrors && lineCounter2) {
            doc.errors.forEach(errors.prettifyError(source, lineCounter2));
            doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
          }
          return doc;
        }
        function parse(src, reviver, options) {
          let _reviver = void 0;
          if (typeof reviver === "function") {
            _reviver = reviver;
          } else if (options === void 0 && reviver && typeof reviver === "object") {
            options = reviver;
          }
          const doc = parseDocument(src, options);
          if (!doc)
            return null;
          doc.warnings.forEach((warning) => log.warn(doc.options.logLevel, warning));
          if (doc.errors.length > 0) {
            if (doc.options.logLevel !== "silent")
              throw doc.errors[0];
            else
              doc.errors = [];
          }
          return doc.toJS(Object.assign({ reviver: _reviver }, options));
        }
        function stringify(value, replacer, options) {
          let _replacer = null;
          if (typeof replacer === "function" || Array.isArray(replacer)) {
            _replacer = replacer;
          } else if (options === void 0 && replacer) {
            options = replacer;
          }
          if (typeof options === "string")
            options = options.length;
          if (typeof options === "number") {
            const indent = Math.round(options);
            options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
          }
          if (value === void 0) {
            const { keepUndefined } = options ?? replacer ?? {};
            if (!keepUndefined)
              return void 0;
          }
          if (identity.isDocument(value) && !_replacer)
            return value.toString(options);
          return new Document.Document(value, _replacer, options).toString(options);
        }
        exports22.parse = parse;
        exports22.parseAllDocuments = parseAllDocuments;
        exports22.parseDocument = parseDocument;
        exports22.stringify = stringify;
      }
    });
    var require_dist = __commonJS2({
      "../cogNNitive/node_modules/yaml/dist/index.js"(exports22) {
        "use strict";
        var composer = require_composer();
        var Document = require_Document();
        var Schema = require_Schema();
        var errors = require_errors();
        var Alias = require_Alias();
        var identity = require_identity();
        var Pair = require_Pair();
        var Scalar = require_Scalar();
        var YAMLMap = require_YAMLMap();
        var YAMLSeq = require_YAMLSeq();
        var cst = require_cst();
        var lexer = require_lexer();
        var lineCounter = require_line_counter();
        var parser = require_parser();
        var publicApi = require_public_api();
        var visit = require_visit();
        exports22.Composer = composer.Composer;
        exports22.Document = Document.Document;
        exports22.Schema = Schema.Schema;
        exports22.YAMLError = errors.YAMLError;
        exports22.YAMLParseError = errors.YAMLParseError;
        exports22.YAMLWarning = errors.YAMLWarning;
        exports22.Alias = Alias.Alias;
        exports22.isAlias = identity.isAlias;
        exports22.isCollection = identity.isCollection;
        exports22.isDocument = identity.isDocument;
        exports22.isMap = identity.isMap;
        exports22.isNode = identity.isNode;
        exports22.isPair = identity.isPair;
        exports22.isScalar = identity.isScalar;
        exports22.isSeq = identity.isSeq;
        exports22.Pair = Pair.Pair;
        exports22.Scalar = Scalar.Scalar;
        exports22.YAMLMap = YAMLMap.YAMLMap;
        exports22.YAMLSeq = YAMLSeq.YAMLSeq;
        exports22.CST = cst;
        exports22.Lexer = lexer.Lexer;
        exports22.LineCounter = lineCounter.LineCounter;
        exports22.Parser = parser.Parser;
        exports22.parse = publicApi.parse;
        exports22.parseAllDocuments = publicApi.parseAllDocuments;
        exports22.parseDocument = publicApi.parseDocument;
        exports22.stringify = publicApi.stringify;
        exports22.visit = visit.visit;
        exports22.visitAsync = visit.visitAsync;
      }
    });
    var packageManifest_exports = {};
    __export(packageManifest_exports, {
      PACKAGE_VERSION_RE: () => PACKAGE_VERSION_RE,
      toPublicManifest: () => toPublicManifest,
      validatePackageManifest: () => validatePackageManifest,
      verifyPackageContents: () => verifyPackageContents
    });
    module2.exports = __toCommonJS(packageManifest_exports);
    var import_promises = require("node:fs/promises");
    var import_node_path = require("node:path");
    var import_node_crypto = require("node:crypto");
    var import_yaml = __toESM(require_dist(), 1);
    var SPEC_FILENAME = "spec_NN.md";
    var SIDECAR_BLUEPRINT = "sidecar";
    var SIDECAR_SPEC_URL = `https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/${SIDECAR_BLUEPRINT}/${SPEC_FILENAME}`;
    function sha256Hex(bytes) {
      return (0, import_node_crypto.createHash)("sha256").update(bytes).digest("hex");
    }
    var PACKAGE_VERSION_RE = /^V_\d+-\d+-\d+$/;
    var SHA256_RE = /^[0-9a-f]{64}$/;
    var NAME_RE = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
    var DEPENDENCY_VERSION_RE = /^[\^~]?V_\d+-\d+-\d+$/;
    var isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
    var nonEmpty = (v) => typeof v === "string" && v.trim() !== "";
    function isPackagePath(p) {
      if (p === "" || p.includes("\\") || (0, import_node_path.isAbsolute)(p)) return false;
      if (p.startsWith("/") || /^[a-zA-Z]:/.test(p)) return false;
      return !p.split("/").some((seg) => seg === "" || seg === "." || seg === "..");
    }
    function validatePackageManifest(input) {
      const errors = [];
      if (!isObject(input)) return { ok: false, errors: ["manifest must be an object"] };
      const name = input["name"];
      if (!nonEmpty(name)) errors.push("name is required");
      else if (!NAME_RE.test(name))
        errors.push(`name "${name}" must contain only letters, digits, and hyphens`);
      for (const key of ["version", "format_version"]) {
        const value = input[key];
        if (!nonEmpty(value)) errors.push(`${key} is required`);
        else if (!PACKAGE_VERSION_RE.test(value)) errors.push(`${key} "${value}" must match V_x-y-z`);
      }
      const license = input["license"];
      if (license !== void 0 && !nonEmpty(license)) errors.push("license must be a non-empty string");
      const author = input["author"];
      if (author !== void 0) {
        if (!isObject(author) || !nonEmpty(author["name"])) errors.push("author must carry a name");
      }
      const pub = input["public"];
      if (pub !== void 0 && !isObject(pub)) errors.push("public must be an object");
      const origin = input["origin"];
      if (origin !== void 0) {
        if (!isObject(origin) || !nonEmpty(origin["domain"])) errors.push("origin must carry a domain");
      }
      const url = input["distribution_url"];
      if (url !== void 0) {
        const okUrl = typeof url === "string" && /^https?:\/\//.test(url);
        if (!okUrl) errors.push("distribution_url must be an http(s) URL");
      }
      const dependencies = input["dependencies"];
      if (dependencies !== void 0) {
        if (!Array.isArray(dependencies)) errors.push("dependencies must be an array");
        else {
          const seen = /* @__PURE__ */ new Set();
          for (const [index, entry] of dependencies.entries()) {
            if (!isObject(entry)) {
              errors.push(`dependencies[${index}] must be an object`);
              continue;
            }
            const depName = entry["name"];
            const version = entry["version"];
            const label = nonEmpty(depName) ? `dependencies[${index}] "${depName}"` : `dependencies[${index}]`;
            if (!nonEmpty(depName)) {
              errors.push(`${label} must carry a name`);
            } else if (!NAME_RE.test(depName)) {
              errors.push(`${label} must contain only letters, digits, and hyphens`);
            } else if (typeof name === "string" && depName === name) {
              errors.push(`${label} cannot depend on the package itself`);
            } else if (seen.has(depName)) {
              errors.push(`${label} is declared twice`);
            } else {
              seen.add(depName);
            }
            if (!nonEmpty(version)) {
              errors.push(`${label}.version is required`);
            } else if (!DEPENDENCY_VERSION_RE.test(version)) {
              errors.push(`${label}.version "${version}" must be V_x-y-z, ^V_x-y-z or ~V_x-y-z`);
            }
          }
        }
      }
      const contents = input["contents"];
      if (contents !== void 0) {
        if (!Array.isArray(contents)) errors.push("contents must be an array");
        else {
          const seen = /* @__PURE__ */ new Set();
          for (const [index, entry] of contents.entries()) {
            if (!isObject(entry)) {
              errors.push(`contents[${index}] must be an object`);
              continue;
            }
            const path2 = entry["path"];
            const sha = entry["sha256"];
            if (!nonEmpty(path2) || !isPackagePath(path2)) {
              errors.push(`contents[${index}].path must be package-relative`);
            } else if (seen.has(path2)) {
              errors.push(`contents[${index}].path "${path2}" is listed twice`);
            } else {
              seen.add(path2);
            }
            if (typeof sha !== "string" || !SHA256_RE.test(sha)) {
              errors.push(`contents[${index}].sha256 must be a 64-character hex digest`);
            }
          }
        }
      }
      if (errors.length > 0) return { ok: false, errors };
      return { ok: true, manifest: input };
    }
    function toPublicManifest(manifest) {
      const { origin: _origin, ...rest } = manifest;
      return rest;
    }
    async function listPackageFiles(root) {
      const entries = await (0, import_promises.readdir)(root, { recursive: true, withFileTypes: true });
      const files = [];
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const abs = (0, import_node_path.join)(entry.parentPath ?? root, entry.name);
        files.push((0, import_node_path.relative)(root, abs).split(import_node_path.sep).join("/"));
      }
      return files.sort();
    }
    var GENERATED_PACKAGE_FILES = /* @__PURE__ */ new Set(["blueprint.json", "README.md"]);
    async function verifyPackageContents(root, manifest) {
      if (!manifest.contents || manifest.contents.length === 0) {
        return { ok: false, problems: [{ path: ".", reason: "no-contents" }] };
      }
      const problems = [];
      const listed = /* @__PURE__ */ new Set();
      const base = (0, import_node_path.resolve)(root);
      for (const entry of manifest.contents) {
        const abs = (0, import_node_path.resolve)(base, entry.path);
        if (abs !== base && !abs.startsWith(base + import_node_path.sep)) {
          problems.push({ path: entry.path, reason: "missing" });
          continue;
        }
        listed.add(entry.path);
        let bytes;
        try {
          bytes = await (0, import_promises.readFile)(abs);
        } catch {
          problems.push({ path: entry.path, reason: "missing" });
          continue;
        }
        const actual = sha256Hex(bytes);
        if (actual !== entry.sha256) {
          problems.push({ path: entry.path, reason: "mismatch", expected: entry.sha256, actual });
        }
      }
      for (const file of await listPackageFiles(base)) {
        if (!listed.has(file) && !GENERATED_PACKAGE_FILES.has(file)) {
          problems.push({ path: file, reason: "unlisted" });
        }
      }
      if (problems.length > 0) return { ok: false, problems };
      return { ok: true, files: manifest.contents.length };
    }
  }
});

// scripts/lib/blueprint-file-install.js
var require_blueprint_file_install = __commonJS({
  "scripts/lib/blueprint-file-install.js"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
    var {
      existsSync,
      mkdirSync,
      mkdtempSync,
      renameSync,
      rmSync,
      statSync,
      readFileSync,
      writeFileSync
    } = require("node:fs");
    var { tmpdir } = require("node:os");
    var { dirname, join } = require("node:path");
    var { createHash } = require("node:crypto");
    var { readZip, MAX_ARCHIVE_BYTES } = require_zip_read();
    var {
      digestTree,
      recordProvenance,
      readProvenance,
      resolvePublished,
      isDigestEntry
    } = require_blueprint_provenance();
    var { fetchString, downloadFile } = require_github_client();
    var {
      validatePackageManifest,
      verifyPackageContents
    } = require_package_verifier_generated();
    var describeProblems = (problems) => problems.slice(0, 5).map((p) => p.path + " (" + p.reason + ")").join(", ");
    var URL_INSTALL_NOTICE = "this blueprint is NOT official from Cognitive. Cognitive is not liable for blueprints published by third parties.";
    var README = "README.md";
    var sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
    function describeRecord(record) {
      if (!record) return "a unit with no recorded provenance";
      if (record.source === "file") return "a unit installed from a file";
      if (record.source === "url") return `a unit installed from ${record.distribution_url || "a URL"}`;
      if (record.source === "channel") return `a unit installed from ${record.distribution_url}`;
      return `the catalog install of this unit (${record.tag || record.distribution_url || "no tag"})`;
    }
    function sameOrigin(record, source, distributionUrl) {
      return Boolean(record) && (record.source || null) === source && (record.distribution_url || null) === (distributionUrl || null);
    }
    async function installPackageBytes(bytes, options) {
      const { blueprintsDir, source } = options;
      const distributionUrl = options.distributionUrl || null;
      let entries;
      try {
        entries = readZip(bytes);
      } catch (err) {
        return { ok: false, code: "NOT_A_PACKAGE", detail: err.message };
      }
      const manifestEntry = entries.find((e) => e.path === "blueprint.json");
      if (!manifestEntry) {
        return { ok: false, code: "NO_MANIFEST", detail: "the archive carries no blueprint.json" };
      }
      let parsed;
      try {
        parsed = JSON.parse(manifestEntry.data.toString("utf-8"));
      } catch (err) {
        return { ok: false, code: "INVALID_MANIFEST", detail: "blueprint.json: " + err.message };
      }
      const validated = validatePackageManifest(parsed);
      if (!validated.ok) {
        return { ok: false, code: "INVALID_MANIFEST", detail: validated.errors.join("; ") };
      }
      const manifest = validated.manifest;
      if (options.expectedName && manifest.name !== options.expectedName) {
        return {
          ok: false,
          code: "NAME_MISMATCH",
          detail: `asked for ${JSON.stringify(options.expectedName)}, but the package's blueprint.json declares ${JSON.stringify(manifest.name)}; nothing was installed`
        };
      }
      const target = join(blueprintsDir, manifest.name);
      if (existsSync(target) && !options.replace) {
        const prior = readProvenance(blueprintsDir, manifest.name);
        const record = prior.ok ? prior.entry : null;
        if (!sameOrigin(record, source, distributionUrl)) {
          return {
            ok: false,
            code: "WOULD_REPLACE",
            detail: `${target} holds ${describeRecord(record)}; installing ${manifest.name} from ${source === "file" ? "a file" : distributionUrl} would replace it. Pass --replace to confirm.`
          };
        }
      }
      const listed = new Set((manifest.contents || []).map((c) => c.path));
      mkdirSync(blueprintsDir, { recursive: true });
      const staging = mkdtempSync(join(blueprintsDir, ".staging-"));
      try {
        for (const entry of entries) {
          if (entry.path === README && !listed.has(README)) continue;
          const dest = join(staging, entry.path);
          mkdirSync(dirname(dest), { recursive: true });
          writeFileSync(dest, entry.data);
        }
        const verified = await verifyPackageContents(staging, manifest);
        if (!verified.ok) {
          return {
            ok: false,
            code: "CONTENT_MISMATCH",
            detail: describeProblems(verified.problems)
          };
        }
        if (options.checkCompatible) {
          try {
            options.checkCompatible(manifest.name, staging);
          } catch (err) {
            return {
              ok: false,
              code: "INCOMPATIBLE",
              detail: err instanceof Error ? err.message : String(err)
            };
          }
        }
        const backup = target + ".bak-" + Date.now();
        const replacing = existsSync(target);
        if (replacing) renameSync(target, backup);
        try {
          renameSync(staging, target);
        } catch (err) {
          if (replacing) renameSync(backup, target);
          throw err;
        }
        let placed = null;
        try {
          if (options.afterPlace) placed = await options.afterPlace(manifest.name, target);
        } catch (err) {
          rmSync(target, { recursive: true, force: true });
          if (replacing) renameSync(backup, target);
          throw err;
        }
        if (replacing) rmSync(backup, { recursive: true, force: true });
        recordProvenance(blueprintsDir, manifest.name, {
          version: manifest.version,
          tag: null,
          commit: null,
          distribution_url: distributionUrl,
          digests: digestTree(target),
          source,
          archive_digest: options.archiveDigest || null
        });
        return {
          ok: true,
          name: manifest.name,
          version: manifest.version,
          files: verified.files,
          path: target,
          source,
          projected: placed && Array.isArray(placed.projected) && placed.projected || []
        };
      } finally {
        rmSync(staging, { recursive: true, force: true });
      }
    }
    async function installBlueprintFromFile({
      file,
      blueprintsDir,
      replace,
      checkCompatible,
      afterPlace
    }) {
      let bytes;
      try {
        const size = statSync(file).size;
        if (size > MAX_ARCHIVE_BYTES) {
          throw new Error(`archive is ${size} bytes, over the ${MAX_ARCHIVE_BYTES}-byte limit`);
        }
        bytes = readFileSync(file);
      } catch (err) {
        return { ok: false, code: "NOT_A_PACKAGE", detail: err.message };
      }
      return installPackageBytes(bytes, {
        blueprintsDir,
        source: "file",
        distributionUrl: null,
        replace,
        checkCompatible,
        afterPlace
      });
    }
    var LOOPBACK_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "[::1]"]);
    function isInstallableUrl(value) {
      if (typeof value !== "string" || value === "") return false;
      try {
        const parsed = new URL(value);
        if (parsed.protocol === "https:") return true;
        return parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname);
      } catch (_) {
        return false;
      }
    }
    async function installBlueprintFromUrl(options) {
      const { url, blueprintsDir, downloadsDir } = options;
      const source = options.source || "url";
      if (!isInstallableUrl(url)) {
        return {
          ok: false,
          code: "UNSUPPORTED_URL",
          detail: "install from a URL needs an https address (plain http only on localhost), got: " + String(url)
        };
      }
      const base = url.replace(/\/+$/, "");
      let hit = options.resolved;
      if (!hit) {
        const published = await resolvePublished(
          { distributionUrl: base, name: options.expectedName || "" },
          { fetchString, downloadFile, scratchRoot: downloadsDir || tmpdir() },
          { accept: isDigestEntry }
        );
        if (!published.ok && published.code === "PACKAGE_MISMATCH") {
          return { ok: false, code: "PACKAGE_MISMATCH", detail: String(published.reason), url };
        }
        if (!published.ok) {
          const firstRejected = published.rejected && published.rejected[0];
          if (firstRejected) {
            return {
              ok: false,
              code: firstRejected.code || "DOWNLOAD_FAILED",
              detail: `${firstRejected.reason} (versions.json entry ${firstRejected.version})`,
              download: firstRejected.download || null,
              url
            };
          }
          const listsVersions = /no entry carries a verifiable commit or digest|lists no parsable version/.test(
            String(published.reason)
          );
          return {
            ok: false,
            code: listsVersions ? "NOT_COMPLIANT" : "NO_VERSIONS",
            detail: listsVersions ? `${base}/versions.json: no entry declares both a file and a sha256 digest; a loose archive is installed with --blueprint-file, not from a URL` : `${base}/versions.json: a package address must publish it, and it must be readable (${published.reason})`,
            url
          };
        }
        hit = {
          entry: published.entry,
          archive: (
            /** @type {Buffer} */
            published.archive
          ),
          archiveUrl: published.archiveUrl,
          download: published.download
        };
      }
      const archiveDigest = "sha256:" + sha256(hit.archive || Buffer.alloc(0));
      if (!hit.archive || archiveDigest !== String(hit.entry.digest).toLowerCase()) {
        return {
          ok: false,
          code: "DIGEST_MISMATCH",
          detail: `${hit.archiveUrl || base} (${archiveDigest}) does not match the digest versions.json declares for ${hit.entry.version} (${String(hit.entry.digest).toLowerCase()})`,
          download: hit.download || null,
          url
        };
      }
      const result = await installPackageBytes(hit.archive, {
        blueprintsDir,
        source,
        distributionUrl: base,
        archiveDigest,
        expectedName: options.expectedName || null,
        replace: options.replace,
        checkCompatible: options.checkCompatible,
        afterPlace: options.afterPlace
      });
      if (!result.ok) {
        return {
          ok: false,
          code: String(result.code),
          detail: String(result.detail),
          download: hit.download || null,
          url
        };
      }
      return {
        ok: true,
        name: String(result.name),
        version: String(result.version),
        files: Number(result.files),
        path: String(result.path),
        source,
        projected: result.projected || [],
        download: hit.download || null,
        url,
        published_version: hit.entry.version,
        archive_url: hit.archiveUrl || null
      };
    }
    module2.exports = {
      installBlueprintFromFile,
      installBlueprintFromUrl,
      installPackageBytes,
      isInstallableUrl,
      URL_INSTALL_NOTICE
    };
  }
});

// scripts/lib/blueprint-channels.js
var require_blueprint_channels = __commonJS({
  "scripts/lib/blueprint-channels.js"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var os = require("os");
    var path2 = require("path");
    var { resolvePublished } = require_blueprint_provenance();
    var { fetchString, downloadFile } = require_github_client();
    var CHANNELS_FILE = "channels.json";
    function defaultChannelsFile(home = os.homedir()) {
      return path2.join(home, ".agents", CHANNELS_FILE);
    }
    var DEFAULT_CHANNELS = [
      {
        name: "official",
        distribution_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts"
      },
      {
        name: "blueprints",
        distribution_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive_blueprints/main"
      }
    ];
    var FORBIDDEN_CHANNEL_KEYS = ["version", "versions", "latest", "tag", "release_tag", "adopted"];
    var CHANNEL_OPTIONAL_KEYS = ["third_party"];
    var CHANNEL_URL_HELP = "a channel distribution_url must be a base address <origin>/<owner>/<repo>/<ref>, e.g. https://raw.githubusercontent.com/owner/repo/main/iNNfo/specs/bluepriNNts or https://raw.githubusercontent.com/owner/repo/main; a unit is resolved at <base>/<name>";
    function parseChannelEntry(entry, index, source = CHANNELS_FILE) {
      const where = `channels[${index}]`;
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${source}: ${where} must be an object with name and distribution_url`);
      }
      const raw = (
        /** @type {Record<string, unknown>} */
        entry
      );
      const forbidden = FORBIDDEN_CHANNEL_KEYS.filter((key) => raw[key] !== void 0);
      if (forbidden.length > 0) {
        throw new Error(
          `${source}: ${where} ("${typeof raw.name === "string" && raw.name ? raw.name : "unnamed"}") carries ${forbidden.join(", ")}. A channel never restates versions (D4): it is { name, distribution_url } and nothing else. The version belongs to the unit's own blueprint.json.`
        );
      }
      const allowed = ["name", "distribution_url", ...CHANNEL_OPTIONAL_KEYS];
      const unknown = Object.keys(raw).filter((key) => !allowed.includes(key));
      if (unknown.length > 0) {
        throw new Error(
          `${source}: ${where} carries unknown field(s) ${unknown.join(", ")}. A channel entry is { name, distribution_url${CHANNEL_OPTIONAL_KEYS.map((k) => `, ${k}?`).join("")} } and nothing else.`
        );
      }
      if (raw.third_party !== void 0 && typeof raw.third_party !== "boolean") {
        throw new Error(
          `${source}: ${where} ("${typeof raw.name === "string" && raw.name ? raw.name : "unnamed"}") third_party must be a boolean, got ${JSON.stringify(raw.third_party)}.`
        );
      }
      const name = typeof raw.name === "string" ? raw.name.trim() : "";
      if (!name) {
        throw new Error(`${source}: ${where} needs a non-empty name`);
      }
      const url = typeof raw.distribution_url === "string" ? raw.distribution_url.trim() : "";
      if (!url) {
        throw new Error(`${source}: ${where} ("${name}") needs a non-empty distribution_url`);
      }
      const segments = (() => {
        try {
          return new URL(url).pathname.split("/").filter(Boolean);
        } catch (_) {
          return [];
        }
      })();
      if (segments.length < 3) {
        throw new Error(
          `${source}: ${where} ("${name}") distribution_url is unusable \u2014 ${CHANNEL_URL_HELP}`
        );
      }
      const channel = { name, distribution_url: url };
      if (raw.third_party === true) channel.third_party = true;
      if (raw.third_party === false) channel.third_party = false;
      return channel;
    }
    function parseChannels(raw, source = CHANNELS_FILE) {
      const doc = raw;
      const list = Array.isArray(doc) ? doc : doc && Array.isArray(doc.channels) ? doc.channels : null;
      if (!list) {
        throw new Error(
          `${source}: expected { "channels": [ { "name": "...", "distribution_url": "..." } ] }`
        );
      }
      if (list.length === 0) {
        throw new Error(`${source}: declares no channels, so nothing can be resolved by name`);
      }
      const channels = list.map((entry, index) => parseChannelEntry(entry, index, source));
      const seen = /* @__PURE__ */ new Set();
      for (const channel of channels) {
        const key = channel.name.toLowerCase();
        if (seen.has(key)) {
          throw new Error(`${source}: duplicate channel name ${JSON.stringify(channel.name)}`);
        }
        seen.add(key);
      }
      return { channels };
    }
    function unitDistributionUrl(channel, name) {
      return `${String(channel.distribution_url).replace(/\/+$/, "")}/${String(name).trim()}`;
    }
    async function loadChannels(options = {}) {
      const env = options.env || process.env;
      const deps = { fetchString: options.deps && options.deps.fetchString || fetchString };
      const homeFile = defaultChannelsFile(options.home);
      const explicit = options.override || env.COGNNITIVE_CHANNELS;
      const candidate = explicit || options.file || (fs.existsSync(homeFile) ? homeFile : null);
      if (!candidate) {
        return { channels: DEFAULT_CHANNELS.map((c) => ({ ...c })), source: "built-in defaults" };
      }
      const isUrl = /^https?:\/\//i.test(candidate);
      let text;
      if (isUrl) {
        text = await deps.fetchString(candidate);
      } else {
        if (!fs.existsSync(candidate)) {
          throw new Error(`channels file not found: ${candidate}`);
        }
        text = fs.readFileSync(candidate, "utf-8");
      }
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (err) {
        throw new Error(`${candidate}: ${err instanceof Error ? err.message : String(err)}`);
      }
      return { ...parseChannels(parsed, candidate), source: candidate };
    }
    async function resolveBlueprintInChannels(request, deps = {}) {
      const resolvedDeps = {
        fetchString: deps.fetchString || fetchString,
        downloadFile: deps.downloadFile || downloadFile
      };
      const name = String(request.name || "").trim();
      if (!name) throw new Error("resolveBlueprintInChannels: a blueprint name is required");
      const consentThirdParty = request.consentThirdParty === true;
      const tried = [];
      for (const channel of request.channels || []) {
        const thirdParty = channel.third_party === true;
        if (thirdParty && !consentThirdParty) {
          tried.push({
            channel: channel.name,
            reason: "is a third-party channel and no explicit consent was given (install with --third-party), so nothing was fetched from it"
          });
          continue;
        }
        const distributionUrl = unitDistributionUrl(channel, name);
        const published = await resolvePublished({ distributionUrl, name }, resolvedDeps);
        if (published.ok && published.entry) {
          return {
            ok: true,
            channel,
            distribution_url: distributionUrl,
            entry: published.entry,
            // A digest hit carries the bytes it was verified against, so the installer installs
            // exactly those and never downloads the archive a second time.
            archive: published.archive || null,
            archive_url: published.archiveUrl || null,
            third_party: thirdParty,
            verified: !thirdParty,
            tried
          };
        }
        tried.push({ channel: channel.name, reason: published.reason });
      }
      return {
        ok: false,
        channel: null,
        distribution_url: null,
        entry: null,
        third_party: false,
        verified: false,
        tried
      };
    }
    module2.exports = {
      CHANNELS_FILE,
      CHANNEL_URL_HELP,
      DEFAULT_CHANNELS,
      FORBIDDEN_CHANNEL_KEYS,
      defaultChannelsFile,
      loadChannels,
      parseChannelEntry,
      parseChannels,
      resolveBlueprintInChannels,
      unitDistributionUrl
    };
  }
});

// scripts/lib/blueprint-dependencies.js
var require_blueprint_dependencies = __commonJS({
  "scripts/lib/blueprint-dependencies.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var RANGE_RE = /^([\^~]?)(V_(\d+)-(\d+)-(\d+))$/;
    function parseVersion(value) {
      const match = RANGE_RE.exec(String(value));
      if (!match) return null;
      return {
        version: match[2],
        major: Number(match[3]),
        minor: Number(match[4]),
        patch: Number(match[5])
      };
    }
    function parseRange(value) {
      const match = RANGE_RE.exec(String(value));
      if (!match) return null;
      return {
        operator: (
          /** @type {'' | '^' | '~'} */
          match[1]
        ),
        floor: {
          version: match[2],
          major: Number(match[3]),
          minor: Number(match[4]),
          patch: Number(match[5])
        }
      };
    }
    function satisfiesRange(installedVersion, range) {
      const installed = parseVersion(installedVersion);
      const parsed = parseRange(range);
      if (!installed || !parsed) return false;
      const { operator, floor } = parsed;
      if (installed.major !== floor.major) return false;
      if (operator === "") {
        return installed.minor === floor.minor && installed.patch === floor.patch;
      }
      if (operator === "^") {
        if (installed.minor > floor.minor) return true;
        if (installed.minor < floor.minor) return false;
        return installed.patch >= floor.patch;
      }
      return installed.minor === floor.minor && installed.patch >= floor.patch;
    }
    function declaredDependencies(manifest) {
      const raw = manifest && manifest.dependencies;
      if (!Array.isArray(raw)) return [];
      return raw.filter((entry) => entry && typeof entry === "object").map((entry) => ({ name: String(entry.name || ""), version: String(entry.version || "") })).filter((entry) => entry.name !== "");
    }
    function planDependencyInstall({ manifest, lock }) {
      const declared = declaredDependencies(manifest);
      const recorded = lock && lock.blueprints || {};
      const steps = declared.map((dependency) => {
        const entry = recorded[dependency.name];
        const installedVersion = entry && typeof entry === "object" && typeof entry.version === "string" ? entry.version : null;
        if (!installedVersion) {
          return { ...dependency, status: "missing", installedVersion: null };
        }
        const ok = satisfiesRange(installedVersion, dependency.version);
        return { ...dependency, status: ok ? "present" : "unsatisfied", installedVersion };
      });
      return { steps };
    }
    function findDependencyCycle(rootName, depsOf) {
      const seen = /* @__PURE__ */ new Set();
      const path2 = [];
      const walk = (name) => {
        const at = path2.indexOf(name);
        if (at !== -1) return [...path2.slice(at), name];
        if (seen.has(name)) return null;
        path2.push(name);
        for (const dependency of depsOf(name)) {
          const cycle = walk(dependency.name);
          if (cycle) return cycle;
        }
        path2.pop();
        seen.add(name);
        return null;
      };
      return walk(rootName);
    }
    module2.exports = {
      parseVersion,
      parseRange,
      satisfiesRange,
      declaredDependencies,
      planDependencyInstall,
      findDependencyCycle
    };
  }
});

// scripts/lib/skills-commands/install-blueprint.js
var require_install_blueprint = __commonJS({
  "scripts/lib/skills-commands/install-blueprint.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var os = require("os");
    var path2 = require("path");
    var { extractTarball } = require_atomic_fs();
    var {
      installBlueprintFromFile,
      installBlueprintFromUrl,
      URL_INSTALL_NOTICE
    } = require_blueprint_file_install();
    var { resolveRef } = require_github_client();
    var {
      readBlueprintManifest,
      readLock,
      distributionUrlParts
    } = require_blueprint_provenance();
    var { loadChannels, resolveBlueprintInChannels } = require_blueprint_channels();
    var {
      declaredDependencies,
      planDependencyInstall,
      findDependencyCycle,
      satisfiesRange: satisfiesVersionRange
    } = require_blueprint_dependencies();
    var {
      assertBlueprintCompatibility,
      DEFAULT_SKILLS_DIR,
      DEFAULT_BLUEPRINTS_DIR,
      loadState,
      saveState,
      findRepoRoot,
      fetchRepoCommitTarball,
      readDependsOn,
      installEmbeddedSkills,
      installBlueprintAtCommit,
      consentOrAbort,
      DEFAULT_BLUEPRINT_REPO,
      DEFAULT_CATALOG_PATH,
      loadBlueprintCatalog,
      findCatalogEntry
    } = require_shared();
    var { projectSkillsToAgents } = require_projection2();
    function pinPrefix(entry) {
      const commit = typeof entry.commit === "string" ? entry.commit : "";
      if (commit !== "") return commit.slice(0, 7);
      const digest = typeof entry.digest === "string" ? entry.digest.replace(/^sha256:/i, "") : "";
      return digest === "" ? "unknown" : digest.slice(0, 7);
    }
    async function describeBlueprintPackage(template) {
      const tmpRoot = fs.mkdtempSync(path2.join(os.tmpdir(), "actioNN-bp-menu-"));
      try {
        const tarball = await fetchRepoCommitTarball(template);
        const extractDir = path2.join(tmpRoot, "x");
        extractTarball(tarball, extractDir);
        const repoRoot = findRepoRoot(extractDir);
        const pkgDir = path2.join(repoRoot, path2.dirname(template.path));
        const out = { skills: [], npmDeps: [], cli: [], env: [], binaries: [], dependencies: [] };
        try {
          out.dependencies = declaredDependencies(
            JSON.parse(fs.readFileSync(path2.join(pkgDir, "blueprint.json"), "utf8"))
          );
        } catch (_) {
        }
        const skillsDir = path2.join(pkgDir, "skills");
        if (fs.existsSync(skillsDir)) {
          for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
            if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
            const skillFile = path2.join(skillsDir, entry.name, "SKILL.md");
            if (!fs.existsSync(skillFile)) continue;
            out.skills.push(entry.name);
            const dep = readDependsOn(fs.readFileSync(skillFile, "utf8"));
            if (dep) {
              for (const c of dep.cli || []) if (c && c.name) out.cli.push(c.name);
              for (const e of dep.env || []) if (e && e.name) out.env.push(e.name);
              for (const b of dep.binaries || []) out.binaries.push(b);
              const pkgJsonPath = path2.join(skillsDir, entry.name, "package.json");
              if (fs.existsSync(pkgJsonPath)) {
                try {
                  out.npmDeps.push(
                    ...Object.keys(JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")).dependencies || {})
                  );
                } catch (_) {
                }
              }
            }
          }
        }
        return out;
      } catch (_) {
        return null;
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    }
    function packageInstallHooks(args) {
      const skillsDir = args.skillsDir || DEFAULT_SKILLS_DIR;
      const state = loadState(args.stateFile);
      return {
        state,
        skillsDir,
        /** @param {string} name @param {string} dir */
        checkCompatible: (name, dir) => assertBlueprintCompatibility(name, dir),
        /** @param {string} name @param {string} dir */
        afterPlace: (name, dir) => ({
          projected: installEmbeddedSkills(dir, skillsDir, { name, commit: null }, state)
        })
      };
    }
    function finishPackageInstall(args, hooks, projected) {
      if (!projected || projected.length === 0) return "";
      projectSkillsToAgents({
        canonicalSkillsDir: hooks.skillsDir,
        targetAgent: args.agent,
        scope: args.scope,
        state: hooks.state,
        skillNames: projected
      });
      saveState(args.stateFile, hooks.state);
      return ` and projected ${projected.length} skill(s): ${projected.join(", ")}`;
    }
    async function cmdInstallBlueprintFile(args) {
      const file = args.blueprintFile;
      if (!file) throw new Error("install --blueprint-file requires a path to an archive");
      const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR;
      const hooks = packageInstallHooks(args);
      const result = await installBlueprintFromFile({
        file,
        blueprintsDir,
        replace: args.replace === true,
        checkCompatible: hooks.checkCompatible,
        afterPlace: hooks.afterPlace
      });
      if (!result.ok) {
        throw new Error(result.code + ": " + result.detail);
      }
      const projectedLine = finishPackageInstall(args, hooks, result.projected);
      console.log(
        "  installed blueprint " + result.name + " " + result.version + " from file (" + result.files + " file(s) verified)" + projectedLine
      );
      console.log("  status: installed from file, no update source");
      return result;
    }
    async function cmdInstallBlueprintUrl(args) {
      const url = args.blueprintUrl;
      if (!url) throw new Error("install --blueprint-url requires an http(s) URL to an archive");
      const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR;
      const hooks = packageInstallHooks(args);
      const result = await installBlueprintFromUrl({
        url,
        blueprintsDir,
        replace: args.replace === true,
        checkCompatible: hooks.checkCompatible,
        afterPlace: hooks.afterPlace
      });
      if (result.ok !== true) {
        throw new Error(result.code + ": " + result.detail);
      }
      const projectedLine = finishPackageInstall(args, hooks, result.projected);
      console.log(
        "  installed blueprint " + result.name + " " + result.version + " from " + url + " (" + result.files + " file(s) verified)" + projectedLine
      );
      console.log("  warning: " + URL_INSTALL_NOTICE);
      console.log(
        "  status: installed from URL, unofficial; update re-fetches " + url + " and compares its digest"
      );
      await installDeclaredDependencies({ ...args, name: result.name });
      return result;
    }
    function dependencyFailure(err, written) {
      const message = err && err.message ? err.message : String(err);
      return new Error(
        written.length > 0 ? `${message}; already installed: ${written.join(", ")}` : message
      );
    }
    function assertNoDependencyCycle(graph) {
      const cycle = findDependencyCycle(graph.root, (name) => graph.declared.get(name) || []);
      if (cycle) throw new Error(`dependency cycle: ${cycle.join(" -> ")}`);
    }
    async function expandDependencyGraph(args, graph, fromName, lock) {
      const declared = graph.declared.get(fromName) || [];
      const plan = planDependencyInstall({ manifest: { dependencies: declared }, lock });
      for (const step of plan.steps) {
        if (step.status === "present" || graph.nodes.has(step.name) || step.name === graph.root)
          continue;
        if (step.status === "unsatisfied" && args.force !== true) {
          throw new Error(
            `dependency '${step.name}' is installed at ${step.installedVersion}, which does not satisfy ${step.version}; pass --force to replace it`
          );
        }
        const resolved = await resolveBlueprintPlan(args, step.name);
        const pinned = resolved.plan.template.version;
        if (!satisfiesVersionRange(pinned, step.version)) {
          throw new Error(
            `dependency '${step.name}' resolves to ${pinned}, which does not satisfy ${step.version} declared by '${fromName}'`
          );
        }
        const node = {
          name: step.name,
          range: step.version,
          requiredBy: fromName,
          status: step.status === "unsatisfied" ? "unsatisfied" : "missing",
          installedVersion: step.installedVersion,
          peeked: false
        };
        graph.nodes.set(step.name, node);
        graph.order.push(step.name);
        const summary = resolved.digestPinned ? null : await describeBlueprintPackage(resolved.plan.template);
        if (summary) {
          node.peeked = true;
          graph.declared.set(step.name, summary.dependencies);
          assertNoDependencyCycle(graph);
          await expandDependencyGraph(args, graph, step.name, lock);
        }
      }
    }
    async function resolveDependencyGraph(args, rootName, rootDeclared, lock) {
      const graph = {
        root: rootName,
        declared: /* @__PURE__ */ new Map([[rootName, rootDeclared]]),
        nodes: /* @__PURE__ */ new Map(),
        order: []
      };
      assertNoDependencyCycle(graph);
      await expandDependencyGraph(args, graph, rootName, lock);
      return graph;
    }
    async function installDependencyGraph(args, graph, written) {
      const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR;
      const installed = [];
      for (let i = 0; i < graph.order.length; i++) {
        const name = graph.order[i];
        const node = (
          /** @type {DependencyNode} */
          graph.nodes.get(name)
        );
        try {
          if (node.status === "unsatisfied") {
            console.log(`  replacing ${name} at ${node.installedVersion}: --force`);
          }
          await cmdInstallBlueprint(
            /** @type {any} */
            {
              ...args,
              blueprint: name,
              // A dependency install asks its own consent: the menu the user answered was for the
              // package they named, not for everything it pulls in. `--force` is the same kind of
              // consent, so it is not inherited either.
              yes: args.yes === true,
              force: false,
              skipDependencies: true
            }
          );
          const lock = readLock(blueprintsDir);
          const entry = lock.ok ? lock.blueprints[name] : null;
          const version = entry && typeof entry.version === "string" ? entry.version : null;
          if (!version || !satisfiesVersionRange(version, node.range)) {
            throw new Error(
              `dependency '${name}' was installed at ${version || "an unknown version"}, which does not satisfy ${node.range} declared by '${node.requiredBy}'`
            );
          }
          installed.push(name);
          if (!node.peeked) {
            const manifest = readBlueprintManifest(path2.join(blueprintsDir, name));
            graph.declared.set(name, manifest.ok ? declaredDependencies(manifest.value) : []);
            assertNoDependencyCycle(graph);
            await expandDependencyGraph(args, graph, name, lock);
          }
        } catch (err) {
          throw dependencyFailure(err, [...written, ...installed]);
        }
      }
      if (installed.length > 0) {
        console.log(`  dependencies installed: ${installed.join(", ")}`);
      }
      return installed;
    }
    async function installDeclaredDependencies(args) {
      const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR;
      const lock = readLock(blueprintsDir);
      if (!lock.ok)
        throw dependencyFailure(new Error(lock.reason || "blueprint lock is unreadable"), [args.name]);
      const manifest = readBlueprintManifest(path2.join(blueprintsDir, args.name));
      if (!manifest.ok) return [];
      const declared = declaredDependencies(manifest.value);
      if (declared.length === 0) return [];
      let graph;
      try {
        graph = await resolveDependencyGraph(args, args.name, declared, lock);
      } catch (err) {
        throw dependencyFailure(err, [args.name]);
      }
      return installDependencyGraph(args, graph, [args.name]);
    }
    async function finishRootDependencies(args, rootName, graph) {
      if (args.skipDependencies === true) return;
      if (graph) {
        await installDependencyGraph(args, graph, [rootName]);
        return;
      }
      await installDeclaredDependencies({ ...args, name: rootName });
    }
    async function resolveBlueprintPlan(args, name) {
      const catalogPath = args.catalogPath;
      let entry = null;
      let catalogError = null;
      try {
        const catalog = await loadBlueprintCatalog(catalogPath);
        entry = findCatalogEntry(catalog, name);
      } catch (err) {
        catalogError = err;
      }
      let plan;
      let digestPinned = false;
      if (entry && entry.release_tag) {
        const repo = args.repo || DEFAULT_BLUEPRINT_REPO;
        const ref = entry.release_tag;
        const version = entry.adopted;
        const entryName = entry.name || name;
        let resolvedCommit = ref;
        try {
          const resolved = await resolveRef(repo, ref);
          if (resolved && "sha" in resolved && resolved.sha) resolvedCommit = resolved.sha;
        } catch (_) {
        }
        plan = {
          template: {
            name: entryName,
            repo,
            path: `iNNfo/specs/bluepriNNts/${entryName}/spec_NN.md`,
            version,
            tag: ref,
            ref,
            commit: resolvedCommit
          },
          header: [
            "Optional catalog blueprint (on demand):",
            `  - ${entryName} (${version}) from ${repo} @ ${ref}`,
            `  tier: ${entry.tier || "free"} \xB7 access: ${entry.access || "public"}`
          ]
        };
      }
      if (!plan) {
        const loaded = await loadChannels({
          file: args.channelsPath,
          home: args.home,
          env: process.env
        });
        const resolved = await resolveBlueprintInChannels(
          { name, channels: loaded.channels, consentThirdParty: args.thirdParty === true },
          { fetchString: args.fetchString }
        );
        if (!resolved.ok) {
          const tried = resolved.tried.map((t) => `${t.channel}: ${t.reason}`).join("; ");
          const why = entry && !entry.release_tag ? `blueprint '${name}' has no release_tag in the catalog (${catalogPath || DEFAULT_CATALOG_PATH}) and no channel carries it.` : `blueprint '${name}' is not in the catalog ` + (catalogError ? `(${catalogError.message})` : `(${catalogPath || DEFAULT_CATALOG_PATH})`) + ` and no channel carries it.`;
          throw new Error(`${why} channels (${loaded.source}): ${tried}`);
        }
        const hit = (
          /** @type {{ channel: { name: string, distribution_url: string }, distribution_url: string, entry: { version: string, tag: string | null, commit?: string, digest?: string, file?: string }, archive?: Buffer | null, archive_url?: string | null, third_party: boolean }} */
          resolved
        );
        digestPinned = !hit.entry.commit && Boolean(hit.entry.digest);
        const parts = digestPinned ? null : distributionUrlParts(hit.distribution_url);
        if (!digestPinned && !parts) {
          throw new Error(
            `blueprint '${name}' resolved in channel '${hit.channel.name}' but ${hit.distribution_url} cannot address a commit's tree`
          );
        }
        plan = {
          template: {
            name,
            repo: parts ? parts.repo : null,
            path: parts ? `${parts.blueprintPath}/spec_NN.md` : null,
            version: hit.entry.version,
            tag: hit.entry.tag,
            ref: hit.entry.commit,
            commit: hit.entry.commit
          },
          // A digest-pinned unit is installed by fetching the channel's own package address, so the
          // hit's channel and URL travel with the plan instead of being restated later.
          channel: hit.channel,
          distribution_url: hit.distribution_url,
          // The resolver already downloaded and hashed a digest-pinned archive: the install uses
          // those bytes, so the version the menu shows is the version that lands.
          hit,
          header: [
            "Optional channel blueprint (on demand):",
            // A commit-pinned hit reports its commit; a digest-pinned one has no commit to print.
            `  - ${name} (${hit.entry.version}) from ${parts ? parts.repo : hit.channel.name} @ ${pinPrefix(hit.entry)}`,
            `  channel: ${hit.channel.name} \xB7 ${hit.channel.distribution_url}` + (hit.third_party ? " \xB7 third-party channel, NOT official" : "")
          ]
        };
      }
      return { plan, entry, digestPinned };
    }
    async function cmdInstallBlueprint(args) {
      const name = args.blueprint;
      if (!name) throw new Error("install --blueprint requires a blueprint name");
      const catalogPath = args.catalogPath;
      const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR;
      const skillsDir = args.skillsDir || DEFAULT_SKILLS_DIR;
      const resolvedPlan = await resolveBlueprintPlan(args, name);
      const { plan, entry } = resolvedPlan;
      const digestPinned = resolvedPlan.digestPinned;
      const { template } = plan;
      const entryName = template.name;
      const embedded = Array.isArray(entry && entry.embedded_skills) ? entry.embedded_skills : [];
      const summary = digestPinned ? null : await describeBlueprintPackage(template);
      const summaryMenu = summary ? (summary.skills.length ? `  embedded skills: ${summary.skills.join(", ")}
` : "") + (summary.cli.length ? `  CLI: ${summary.cli.join(", ")} (agent skills)
` : "") + (summary.npmDeps.length ? `  npm deps: ${summary.npmDeps.join(", ")}
` : "") + (summary.binaries.length ? `  binaries: ${summary.binaries.join(", ")}
` : "") + (summary.env.length ? `  env keys: ${summary.env.join(", ")}
` : "") : embedded.length ? `  embedded skills: ${embedded.join(", ")}
` : "";
      const menu = `${plan.header.join("\n")}
` + summaryMenu + `
[a] Install
[b] Skip
`;
      const proceed = await consentOrAbort(
        `install catalog blueprint ${entryName}`,
        [`blueprint:${entryName}`],
        menu,
        args.yes
      );
      if (!proceed) return;
      let graph = null;
      if (summary && args.skipDependencies !== true) {
        const lock = readLock(blueprintsDir);
        if (!lock.ok) throw new Error(lock.reason || "blueprint lock is unreadable");
        graph = await resolveDependencyGraph(args, entryName, summary.dependencies, lock);
      }
      if (digestPinned) {
        const hooks = packageInstallHooks({ skillsDir, stateFile: args.stateFile });
        const installed = await installBlueprintFromUrl({
          url: plan.distribution_url,
          blueprintsDir,
          source: "channel",
          expectedName: name,
          replace: args.replace === true,
          resolved: {
            entry: plan.hit.entry,
            archive: plan.hit.archive,
            archiveUrl: plan.hit.archive_url
          },
          checkCompatible: hooks.checkCompatible,
          afterPlace: hooks.afterPlace
        });
        if (installed.ok !== true) {
          throw new Error(installed.code + ": " + installed.detail);
        }
        const projectedLine = finishPackageInstall(args, hooks, installed.projected);
        console.log(
          `installed blueprint ${installed.name} (${installed.version}) from channel '${plan.channel.name}' (${installed.files} file(s) verified)` + projectedLine
        );
        if (plan.hit.third_party) {
          console.log("  warning: third-party channel: " + URL_INSTALL_NOTICE);
        }
        console.log("  status: installed from channel, digest verified");
        await finishRootDependencies(args, installed.name, null);
        return;
      }
      const state = loadState(args.stateFile);
      let projected = [];
      try {
        projected = await installBlueprintAtCommit(template, blueprintsDir, state, skillsDir, {
          force: args.force === true
        });
      } catch (err) {
        if (err.projectedSkills) projected = err.projectedSkills;
        throw err;
      }
      projectSkillsToAgents({
        canonicalSkillsDir: skillsDir,
        targetAgent: args.agent,
        scope: args.scope,
        state,
        skillNames: projected.length > 0 ? projected : void 0
      });
      saveState(args.stateFile, state);
      console.log(
        `installed blueprint ${entryName} (${template.version}) @ ${template.ref}` + (projected.length ? ` and projected ${projected.length} skill(s): ${projected.join(", ")}` : "")
      );
      await finishRootDependencies(args, entryName, graph);
    }
    module2.exports = {
      cmdInstallBlueprint,
      cmdInstallBlueprintFile,
      cmdInstallBlueprintUrl,
      pinPrefix
    };
  }
});

// scripts/lib/blueprint-package.js
var require_blueprint_package = __commonJS({
  "scripts/lib/blueprint-package.js"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
    var { createHash } = require("node:crypto");
    var { readdir, readFile, stat, writeFile, mkdir } = require("node:fs/promises");
    var { join, relative, sep } = require("node:path");
    var sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
    var byPath = (a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
    var NOT_SHIPPED_DIRS = /* @__PURE__ */ new Set([
      "node_modules",
      ".git",
      ".cache",
      ".turbo",
      ".parcel-cache",
      "__pycache__",
      ".pytest_cache"
    ]);
    function isNotShipped(relPath) {
      return String(relPath).split(/[\\/]/).some((segment) => NOT_SHIPPED_DIRS.has(segment));
    }
    async function listFiles(dir) {
      const out = [];
      const walk = async (current) => {
        const entries = await readdir(current, { withFileTypes: true });
        for (const entry of entries) {
          const abs = join(current, entry.name);
          if (entry.isDirectory()) {
            if (!NOT_SHIPPED_DIRS.has(entry.name)) await walk(abs);
          } else if (entry.isFile()) out.push(relative(dir, abs).split(sep).join("/"));
        }
      };
      await walk(dir);
      return out.sort();
    }
    async function hashPackage(dir, opts = {}) {
      const exclude = new Set(opts.exclude ?? []);
      const files = (await listFiles(dir)).filter((f) => !exclude.has(f));
      const contents = [];
      for (const path2 of files) {
        contents.push({ path: path2, sha256: sha256(await readFile(join(dir, path2))) });
      }
      return contents;
    }
    var section = (title, body) => body ? `## ${title}

${body}

` : "";
    function toPublicManifest(manifest) {
      const { origin: _origin, ...rest } = manifest;
      return rest;
    }
    var INSTALL_COMMAND = "node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js";
    function renderReadme(manifest) {
      const pub = toPublicManifest(manifest);
      const copy = pub.public ?? {};
      const title = copy.tagline ? `# ${pub.name} ${pub.version}

${copy.tagline}

` : `# ${pub.name} ${pub.version}

`;
      const install = copy.install ? section(
        "Install",
        [
          copy.install,
          "```",
          `${INSTALL_COMMAND} install --blueprint-file ${archiveNameFor(pub.name, pub.version)}`,
          "```"
        ].join("\n")
      ) : "";
      const contents = (pub.contents ?? []).map((c) => `- \`${c.path}\``).join("\n");
      const license = pub.license ? `## License

${pub.license}${pub.author?.name ? ` \u2014 ${pub.author.name}` : ""}${pub.author?.url ? ` (${pub.author.url})` : ""}
` : "";
      return [
        title,
        section("What it solves", copy.problem),
        section("What it adds", copy.value),
        install,
        section("Usage", copy.usage),
        contents ? `## Contents

${contents}

` : "",
        license
      ].join("");
    }
    var PUBLISHED_VERSIONS_FILE = "versions.json";
    var VERSION_PATTERN = /^V_(\d+)-(\d+)-(\d+)$/;
    function packageSlug(name) {
      return String(name).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    }
    function archiveNameFor(name, version) {
      return `${packageSlug(name)}_${version}.zip`;
    }
    function renderPublishedTree(tree) {
      const name = String(tree?.name ?? "").trim();
      if (!name) throw new Error("published tree: needs the package name");
      const listed = Array.isArray(tree?.versions) ? tree.versions : [];
      const versions = listed.map((entry, index) => {
        const version = String(entry?.version ?? "").trim();
        const where = `published tree: versions[${index}]`;
        if (!VERSION_PATTERN.test(version)) {
          throw new Error(`${where}: version ${JSON.stringify(version)} is not V_<x>-<y>-<z>`);
        }
        const raw = String(entry?.digest ?? "").trim().replace(/^sha256:/i, "");
        if (!/^[0-9a-f]{64}$/i.test(raw)) {
          throw new Error(
            `${where} (${version}): needs digest "sha256:<64 hex>", got ${JSON.stringify(entry?.digest ?? null)}. A package that declares no digest cannot be curated.`
          );
        }
        const recorded = typeof entry?.file === "string" ? entry.file.trim() : "";
        const file = recorded || archiveNameFor(name, version);
        return { version, file, digest: `sha256:${raw.toLowerCase()}` };
      });
      const ordered = [...versions].sort((a, b) => {
        const left = VERSION_PATTERN.exec(a.version).slice(1).map(Number);
        const right = VERSION_PATTERN.exec(b.version).slice(1).map(Number);
        for (let i = 0; i < 3; i += 1) {
          if (left[i] !== right[i]) return left[i] - right[i];
        }
        return 0;
      });
      return {
        files: {
          [PUBLISHED_VERSIONS_FILE]: `${JSON.stringify({ name, versions: ordered }, null, 2)}
`
        }
      };
    }
    async function digestOfArchive(zipPath) {
      return sha256(await readFile(zipPath));
    }
    async function writePackageArtifacts(dir, opts = {}) {
      const manifestPath = join(dir, "blueprint.json");
      const readmePath = join(dir, opts.readmeName ?? "README.md");
      const manifest = JSON.parse(await readFile(manifestPath, "utf-8"));
      const authored = await hashPackage(dir, {
        exclude: [
          ...opts.exclude ?? [],
          "blueprint.json",
          relative(dir, readmePath).split(sep).join("/")
        ]
      });
      const paths = [...authored, { path: "README.md", sha256: "" }].sort(byPath);
      const readme = renderReadme({ ...manifest, contents: paths });
      const readmeDigest = sha256(Buffer.from(readme, "utf-8"));
      const contents = paths.map(
        (entry) => entry.sha256 === "" ? { path: entry.path, sha256: readmeDigest } : entry
      );
      const next = { ...manifest, contents };
      await writeFile(manifestPath, `${JSON.stringify(next, null, 2)}
`, "utf-8");
      await writeFile(readmePath, readme, "utf-8");
      return { manifest: next, readme };
    }
    var CRC_TABLE = (() => {
      const table = new Int32Array(256);
      for (let i = 0; i < 256; i += 1) {
        let c = i;
        for (let k = 0; k < 8; k += 1) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
        table[i] = c;
      }
      return table;
    })();
    function crc32(buf) {
      let c = -1;
      for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ c >>> 8;
      return (c ^ -1) >>> 0;
    }
    var DOS_DATE = 33;
    var DOS_TIME = 0;
    function createZip(entries) {
      const locals = [];
      const centrals = [];
      let offset = 0;
      for (const entry of entries) {
        const name = Buffer.from(entry.path, "utf-8");
        const data = entry.data;
        const crc = crc32(data);
        const local = Buffer.alloc(30 + name.length);
        local.writeUInt32LE(67324752, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0, 6);
        local.writeUInt16LE(0, 8);
        local.writeUInt16LE(DOS_TIME, 10);
        local.writeUInt16LE(DOS_DATE, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(name.length, 26);
        local.writeUInt16LE(0, 28);
        name.copy(local, 30);
        locals.push(local, data);
        const central = Buffer.alloc(46 + name.length);
        central.writeUInt32LE(33639248, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0, 8);
        central.writeUInt16LE(0, 10);
        central.writeUInt16LE(DOS_TIME, 12);
        central.writeUInt16LE(DOS_DATE, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(name.length, 28);
        central.writeUInt16LE(0, 30);
        central.writeUInt16LE(0, 32);
        central.writeUInt16LE(0, 34);
        central.writeUInt16LE(0, 36);
        central.writeUInt32LE(0, 38);
        central.writeUInt32LE(offset, 42);
        name.copy(central, 46);
        centrals.push(central);
        offset += local.length + data.length;
      }
      const directory = Buffer.concat(centrals);
      const end = Buffer.alloc(22);
      end.writeUInt32LE(101010256, 0);
      end.writeUInt16LE(0, 4);
      end.writeUInt16LE(0, 6);
      end.writeUInt16LE(entries.length, 8);
      end.writeUInt16LE(entries.length, 10);
      end.writeUInt32LE(directory.length, 12);
      end.writeUInt32LE(offset, 16);
      end.writeUInt16LE(0, 20);
      return Buffer.concat([...locals, directory, end]);
    }
    async function zipPackage(dir, outFile, opts = {}) {
      const exclude = new Set(opts.exclude ?? []);
      const files = (await listFiles(dir)).filter((f) => !exclude.has(f));
      const entries = [];
      for (const path2 of files) {
        entries.push({ path: path2, data: await readFile(join(dir, path2)) });
      }
      const zip = createZip(entries);
      await writeFile(outFile, zip);
      return { outFile, files: files.length, bytes: zip.length };
    }
    module2.exports = {
      INSTALL_COMMAND,
      listFiles,
      isNotShipped,
      hashPackage,
      toPublicManifest,
      renderReadme,
      renderPublishedTree,
      digestOfArchive,
      packageSlug,
      archiveNameFor,
      writePackageArtifacts,
      createZip,
      zipPackage,
      sha256
    };
  }
});

// scripts/lib/blueprint-repo-check.js
var require_blueprint_repo_check = __commonJS({
  "scripts/lib/blueprint-repo-check.js"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var { createHash } = require("crypto");
    var { execFileSync } = require("child_process");
    var INDEX = "versions.json";
    var sha256 = (bytes) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
    var git = (repoDir, args) => execFileSync("git", args, {
      cwd: repoDir,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"]
    });
    function packageDirs(repoDir) {
      return fs.readdirSync(repoDir, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path2.join(repoDir, e.name, INDEX))).map((e) => e.name).sort();
    }
    function indexAt(repoDir, ref, name) {
      try {
        return JSON.parse(git(repoDir, ["show", `${ref}:${name}/${INDEX}`]));
      } catch {
        return null;
      }
    }
    function packageDirsAt(repoDir, ref) {
      return git(repoDir, ["ls-tree", "-r", "--name-only", ref]).split(/\r?\n/).filter((f) => /^[^/]+\/versions\.json$/.test(f)).map((f) => f.split("/")[0]);
    }
    function changedPackages(repoDir, baseRef) {
      const names = new Set(packageDirs(repoDir));
      const changed = /* @__PURE__ */ new Set();
      for (const line of git(repoDir, ["diff", "--name-only", baseRef, "--"]).split(/\r?\n/)) {
        const top = line.split("/")[0];
        if (line.includes("/") && names.has(top)) changed.add(top);
      }
      return [...changed].sort();
    }
    function verifyRepo(repoDir, { baseRef }) {
      const errors = [];
      const changed = changedPackages(repoDir, baseRef);
      const present = new Set(packageDirs(repoDir));
      for (const name of [.../* @__PURE__ */ new Set([...present, ...packageDirsAt(repoDir, baseRef)])].sort()) {
        const index = present.has(name) ? JSON.parse(fs.readFileSync(path2.join(repoDir, name, INDEX), "utf8")) : {};
        const entries = Array.isArray(index.versions) ? index.versions : [];
        for (const entry of entries) {
          const file = path2.join(repoDir, name, entry.file);
          if (!fs.existsSync(file)) {
            errors.push(
              `${name}/${entry.file}: missing (listed in ${name}/${INDEX} as ${entry.version})`
            );
            continue;
          }
          const actual = sha256(fs.readFileSync(file));
          if (actual !== entry.digest)
            errors.push(
              `${name}/${entry.file}: digest ${actual} does not match the index (${entry.digest})`
            );
        }
        if (present.has(name) && changed.includes(name)) {
          if (index.name === void 0)
            errors.push(`${name}/${INDEX}: has no "name"; a package this PR changes must name itself`);
          else if (index.name !== name)
            errors.push(`${name}/${INDEX}: names "${index.name}" but lives in ${name}/`);
        }
        const before = indexAt(repoDir, baseRef, name);
        for (const old of before?.versions ?? []) {
          const now = entries.find((e) => e.version === old.version);
          if (!now) {
            errors.push(`${name} ${old.version}: removed from the index; a published version stays`);
          } else if (now.file !== old.file || now.digest !== old.digest) {
            errors.push(
              `${name} ${old.version}: the archive of an existing version changed; publish a new version instead`
            );
          }
        }
      }
      return { errors, changed };
    }
    module2.exports = { verifyRepo, changedPackages, packageDirs };
  }
});

// skills/nn-preflight/scripts/lib/naming-contract.generated.cjs
var require_naming_contract_generated = __commonJS({
  "skills/nn-preflight/scripts/lib/naming-contract.generated.cjs"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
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
    var index_exports = {};
    __export(index_exports, {
      ENTRYPOINT_FILENAME: () => ENTRYPOINT_FILENAME,
      IGNORED_DIRECTORIES: () => IGNORED_DIRECTORIES,
      SIDECAR_BLUEPRINT: () => SIDECAR_BLUEPRINT,
      SPEC_FILENAME: () => SPEC_FILENAME,
      blueprintNameOf: () => blueprintNameOf,
      canonicalModelId: () => canonicalModelId,
      changesetStampOf: () => changesetStampOf,
      checkInstanceName: () => checkInstanceName,
      checkNameInvariant: () => checkNameInvariant,
      checkPathBudget: () => checkPathBudget,
      compareMembers: () => compareMembers,
      coreBlueprintKey: () => coreBlueprintKey,
      displayStem: () => displayStem,
      ensureNNFilename: () => ensureNNFilename,
      familyOf: () => familyOf,
      formatMemberName: () => formatMemberName,
      formatNNName: () => formatNNName,
      formatUtcStamp: () => formatUtcStamp,
      instanceFileName: () => instanceFileName,
      isConsoleModel: () => isConsoleModel,
      isExcludedPath: () => isExcludedPath,
      isModelCandidate: () => isModelCandidate,
      isNNName: () => isNNName,
      isProcedureDocument: () => isProcedureDocument,
      isRegenerableView: () => isRegenerableView,
      isSidecarName: () => isSidecarName,
      isUnderRootSources: () => isUnderRootSources,
      nextStamp: () => nextStamp,
      parentSpecNameOf: () => parentSpecNameOf,
      parseName: () => parseName,
      procedureIdInScope: () => procedureIdInScope,
      procedureIdOf: () => procedureIdOf,
      rawPathOfSidecar: () => rawPathOfSidecar,
      roleOf: () => roleOf,
      sidecarPathOf: () => sidecarPathOf
    });
    module2.exports = __toCommonJS(index_exports);
    var CORE_BLUEPRINT_NATURE = {
      sources: { structure: "catalog", ownership: "derived", role: "catalog" },
      artifacts: { structure: "catalog", ownership: "derived", role: "catalog" },
      procedures: { structure: "catalog", ownership: "derived", role: "procedure" },
      changes: { structure: "members", ownership: "derived", role: "changeset" },
      runs: { structure: "members", ownership: "authored", role: "procedure-run" },
      sidecar: { structure: "members", ownership: "derived", role: "sidecar" }
    };
    function natureOfBlueprint(blueprintName) {
      return CORE_BLUEPRINT_NATURE[blueprintName];
    }
    function roleOfBlueprint(blueprintName) {
      return CORE_BLUEPRINT_NATURE[blueprintName]?.role;
    }
    var ENTRYPOINT_FILENAME = "domaiNN_NN.md";
    var SPEC_FILENAME = "spec_NN.md";
    var SIDECAR_BLUEPRINT = "sidecar";
    var NN_SUFFIX_RE = /_NN\.md$/i;
    var SIDECAR_PATH_RE = /^(.*\.[^./\\]+)_sidecar_NN\.md$/i;
    var STAMP_SUFFIX_RE = /^(.+)_(\d{8}T\d{6}Z)(?:-(\d+))?$/;
    var CHANGESET_STEM_SUFFIX_RE = /^(.+)_(\d{8}T\d{6}Z(?:[0-9a-f]{8})?(?:-\d+)?)$/;
    var CHANGESET_STAMP_RE = /^(\d{8}T\d{6}Z)/;
    var CHANGESET_SEQ_RE = /-(\d+)$/;
    function baseOf(path2) {
      const i = Math.max(path2.lastIndexOf("/"), path2.lastIndexOf("\\"));
      return i < 0 ? path2 : path2.slice(i + 1);
    }
    function parseName(basename) {
      if (NN_SUFFIX_RE.test(basename)) {
        const stem2 = basename.replace(NN_SUFFIX_RE, "");
        const sidecar = SIDECAR_PATH_RE.exec(basename);
        return sidecar ? { kind: "nn", basename, stem: stem2, sidecarOf: sidecar[1] } : { kind: "nn", basename, stem: stem2 };
      }
      const dot = basename.lastIndexOf(".");
      const hasExt = dot > 0;
      const stem = hasExt ? basename.slice(0, dot) : basename;
      const ext = hasExt ? basename.slice(dot + 1) : "";
      const m = STAMP_SUFFIX_RE.exec(stem);
      if (!m) return { kind: "file", basename, key: stem, ext };
      return {
        kind: "file",
        basename,
        key: m[1],
        ext,
        stamp: { stamp: m[2], seq: m[3] ? Number(m[3]) : 1 }
      };
    }
    function formatNNName(stem, blueprint) {
      const s = stem.toLowerCase();
      const bp = blueprint.toLowerCase();
      const conforms = s === bp || s.endsWith(`_${bp}`);
      return conforms ? `${stem}_NN.md` : `${stem}_${blueprint}_NN.md`;
    }
    function instanceFileName(folderSlug, blueprint) {
      return formatNNName(folderSlug, blueprint);
    }
    function checkInstanceName(path2, folderSlug, blueprint) {
      const expected = instanceFileName(folderSlug, blueprint);
      return baseOf(path2).toLowerCase() === expected.toLowerCase() ? null : { expected };
    }
    function formatMemberName(key, ext, stamp) {
      const suffix = stamp ? `_${stamp.stamp}${stamp.seq > 1 ? `-${stamp.seq}` : ""}` : "";
      return `${key}${suffix}${ext ? `.${ext}` : ""}`;
    }
    function sidecarPathOf(rawPath) {
      return `${rawPath}_sidecar_NN.md`;
    }
    function rawPathOfSidecar(sidecarPath) {
      const m = SIDECAR_PATH_RE.exec(sidecarPath);
      return m ? m[1] : null;
    }
    function displayStem(basename) {
      if (NN_SUFFIX_RE.test(basename)) return basename.replace(NN_SUFFIX_RE, "");
      return basename.replace(/\.md$/i, "");
    }
    var BLUEPRINT_SCOPE_PREFIX = "bluepriNNt:";
    function procedureIdOf(basename) {
      return displayStem(baseOf(basename)).replace(/_procedures$/i, "").toLowerCase().replace(/_/g, "-");
    }
    function procedureIdInScope(basename, scope) {
      const id = procedureIdOf(basename);
      return id === "usage" && scope.startsWith(BLUEPRINT_SCOPE_PREFIX) ? `${scope.slice(BLUEPRINT_SCOPE_PREFIX.length)}-usage` : id;
    }
    var IGNORED_DIRECTORIES = /* @__PURE__ */ new Set(["backups", "archive", "specs"]);
    function coreBlueprintKey(parentSpecName) {
      return (parentSpecName ?? "").trim().toLowerCase().split("_")[0];
    }
    function segmentsOf(path2) {
      return path2.replace(/\\/g, "/").split("/").filter((s) => s && s !== ".");
    }
    function roleOf(i) {
      const base = baseOf(i.path);
      const parsed = parseName(base);
      if (parsed.kind === "file") return i.hasSidecar ? "source" : "artifact";
      if (parsed.sidecarOf !== void 0) return "sidecar";
      const lower = base.toLowerCase();
      if (lower === ENTRYPOINT_FILENAME.toLowerCase()) return "entrypoint";
      if (lower === SPEC_FILENAME.toLowerCase()) return "spec";
      const bp = coreBlueprintKey(i.parentSpecName);
      const declared = roleOfBlueprint(bp);
      if (bp === "procedures" && declared === "procedure") {
        return parsed.stem.toLowerCase() === "procedures" ? "catalog" : "procedure";
      }
      return declared ?? "knowledge";
    }
    function isProcedureDocument(nameOrPath) {
      const parsed = parseName(baseOf(nameOrPath));
      return parsed.kind === "nn" && parsed.sidecarOf === void 0 && /_procedures$/i.test(parsed.stem);
    }
    function isExcludedPath(path2) {
      const segs = segmentsOf(path2);
      if (segs.length > 0 && IGNORED_DIRECTORIES.has(segs[0])) return true;
      return hasHiddenSegment(path2);
    }
    function hasHiddenSegment(path2) {
      return segmentsOf(path2).some(
        (s) => s === "archive" || s === "staging" || s.startsWith(".") && s !== ".."
      );
    }
    function isRegenerableView(path2) {
      const normalized = String(path2 ?? "").replace(/\\/g, "/").toLowerCase();
      if (!normalized) return false;
      const segs = normalized.split("/").filter((seg) => seg.length > 0);
      if (segs[0] !== "artifacts") return false;
      if (segs.length >= 3 && segs[1].endsWith("_console")) return true;
      return segs.length === 2 && /^impact_audit_report.*\.md$/.test(segs[1]);
    }
    function familyOf(path2) {
      const normalized = path2.replace(/\\/g, "/");
      const parsed = parseName(baseOf(normalized));
      if (parsed.kind !== "file") return null;
      const slash = normalized.lastIndexOf("/");
      return { dir: slash < 0 ? "" : normalized.slice(0, slash), key: parsed.key, ext: parsed.ext };
    }
    function changesetStampOf(nameOrPath) {
      const parsed = parseName(baseOf(nameOrPath));
      if (parsed.kind !== "nn" || parsed.sidecarOf !== void 0) return null;
      if (!/_changes$/i.test(parsed.stem)) return null;
      const m = CHANGESET_STEM_SUFFIX_RE.exec(parsed.stem.slice(0, -"_changes".length));
      if (!m) return null;
      const sm = CHANGESET_STAMP_RE.exec(m[2]);
      const qm = CHANGESET_SEQ_RE.exec(m[2]);
      return sm ? { stamp: sm[1], seq: qm ? Number(qm[1]) : 1 } : null;
    }
    function compareMembers(a, b) {
      const pa = parseName(baseOf(a));
      const pb = parseName(baseOf(b));
      const sa = pa.kind === "file" ? pa.stamp : void 0;
      const sb = pb.kind === "file" ? pb.stamp : void 0;
      if (!sa && !sb) return 0;
      if (!sa) return -1;
      if (!sb) return 1;
      if (sa.stamp !== sb.stamp) return sa.stamp < sb.stamp ? -1 : 1;
      return sa.seq - sb.seq;
    }
    var pad = (n, width = 2) => String(n).padStart(width, "0");
    function formatUtcStamp(at) {
      return `${pad(at.getUTCFullYear(), 4)}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}T${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}${pad(at.getUTCSeconds())}Z`;
    }
    function nextStamp(at, latest) {
      const now = formatUtcStamp(at);
      if (!latest || latest.stamp < now) return { stamp: now, seq: 1 };
      return { stamp: latest.stamp, seq: latest.seq + 1 };
    }
    var WIN32_PATH_LIMIT = 259;
    function checkPathBudget(absPath, platform) {
      if (platform === "win32" && absPath.length > WIN32_PATH_LIMIT) {
        return { ok: false, limit: WIN32_PATH_LIMIT, length: absPath.length };
      }
      return { ok: true };
    }
    function parentSpecNameOf(frontmatter) {
      const parentSpec = frontmatter["parent_spec"];
      if (!parentSpec) return void 0;
      if (typeof parentSpec === "object") {
        const name = parentSpec.name;
        return typeof name === "string" ? name : void 0;
      }
      return void 0;
    }
    function isUnderRootSources(path2) {
      return segmentsOf(path2)[0]?.toLowerCase() === "sources";
    }
    function isModelCandidate(f) {
      if (f.frontmatter["level"] !== 3) return false;
      if (!f.frontmatter["parent_spec"]) return false;
      if (isExcludedPath(f.path)) return false;
      if (isUnderRootSources(f.path)) return false;
      if (parseName(baseOf(f.path)).kind !== "nn") return false;
      const role = roleOf({ path: f.path, parentSpecName: parentSpecNameOf(f.frontmatter) });
      return role === "knowledge" || role === "procedure-run";
    }
    var ROOT_SOURCES_CONTENT_ROLES = /* @__PURE__ */ new Set([
      "knowledge",
      "procedure",
      "procedure-run"
    ]);
    function isConsoleModel(f) {
      const parentSpecName = parentSpecNameOf(f.frontmatter);
      const role = roleOf({ path: f.path, parentSpecName });
      if (isExcludedPath(f.path) && !(role === "procedure" && !hasHiddenSegment(f.path))) return false;
      if (ROOT_SOURCES_CONTENT_ROLES.has(role) && isUnderRootSources(f.path)) return false;
      if (ROOT_SOURCES_CONTENT_ROLES.has(role)) return true;
      return natureOfBlueprint(coreBlueprintKey(parentSpecName))?.structure === "catalog";
    }
    var VERSION_TOKEN_RE = /_V_\d+-\d+-\d+/i;
    var STRUCTURAL_STEM_RE = /^(?:iNNfo|defiNNition|defiNNe|meta-bluepriNNt)(?:_V_\d+-\d+-\d+)?$/i;
    function blueprintNameOf(parentSpecName) {
      return parentSpecName.trim().replace(/_V_\d+-\d+-\d+$/i, "");
    }
    function checkNameInvariant(path2, bp) {
      const base = baseOf(path2);
      const parsed = parseName(base);
      if (parsed.kind !== "nn") return null;
      const lower = base.toLowerCase();
      if (lower === ENTRYPOINT_FILENAME.toLowerCase() || lower === SPEC_FILENAME.toLowerCase())
        return null;
      if (STRUCTURAL_STEM_RE.test(parsed.stem)) return null;
      const hasVersion = VERSION_TOKEN_RE.test(parsed.stem);
      const stem = parsed.stem.replace(VERSION_TOKEN_RE, "");
      const blueprint = bp?.trim();
      if (!blueprint) return hasVersion ? { expected: `${stem}_NN.md` } : null;
      const s = stem.toLowerCase();
      const b = blueprint.toLowerCase();
      const conforms = !hasVersion && (s === b || s.endsWith(`_${b}`));
      return conforms ? null : { expected: formatNNName(stem, blueprint) };
    }
    function canonicalModelId(id, blueprint) {
      const bp = blueprintNameOf(blueprint);
      const probe = `${id.trim()}_NN.md`;
      const verdict = checkNameInvariant(probe, bp);
      if (!verdict) return id.trim();
      return verdict.expected.replace(/_NN\.md$/i, "");
    }
    function isNNName(nameOrPath) {
      return NN_SUFFIX_RE.test(baseOf(nameOrPath));
    }
    function isSidecarName(nameOrPath) {
      return SIDECAR_PATH_RE.test(nameOrPath);
    }
    function ensureNNFilename(name) {
      if (NN_SUFFIX_RE.test(name)) return name;
      return /_NN$/i.test(name) ? `${name}.md` : `${name}_NN.md`;
    }
  }
});

// scripts/lib/blueprint-publish.js
var require_blueprint_publish = __commonJS({
  "scripts/lib/blueprint-publish.js"(exports2, module2) {
    "use strict";
    init_define_NN_ENGINE_FACTS();
    var {
      cpSync,
      existsSync,
      mkdirSync,
      mkdtempSync,
      readdirSync,
      readFileSync,
      rmSync,
      writeFileSync
    } = require("node:fs");
    var { spawnSync } = require("node:child_process");
    var { tmpdir } = require("node:os");
    var { dirname, join, relative, resolve, sep } = require("node:path");
    var { pathToFileURL } = require("node:url");
    var {
      archiveNameFor,
      createZip,
      isNotShipped,
      listFiles,
      packageSlug,
      renderPublishedTree,
      sha256,
      writePackageArtifacts
    } = require_blueprint_package();
    var { installBlueprintFromFile, URL_INSTALL_NOTICE } = require_blueprint_file_install();
    var { verifyRepo } = require_blueprint_repo_check();
    var { readZip } = require_zip_read();
    var { readLock, readProvenance, writeLock } = require_blueprint_provenance();
    var { ensureNNFilename, parseName } = (
      /** @type {{ ensureNNFilename: (stem: string) => string, parseName: (name: string) => { kind: string, stem: string, sidecarOf?: string } }} */
      require_naming_contract_generated()
    );
    var BLUEPRINTS_DIR = join("specs", "bluepriNNts");
    var MANIFEST = "blueprint.json";
    var README = "README.md";
    var VERSIONS = "versions.json";
    var THROWAWAY_NAME = "generate-check";
    var AUTHOR = "nn-generate";
    var DOMAIN_MANIFEST = "domaiNN_NN.md";
    function defaultOutDir(domain, slug) {
      return join(dirname(resolve(domain)), "_packages", slug);
    }
    var SHIPPED_BY_DEFAULT = /* @__PURE__ */ new Set([
      "spec_NN.md",
      MANIFEST,
      README,
      "procedures",
      "skills",
      "assets"
    ]);
    function undeclaredPaths(owned, ship) {
      const declared = new Set(SHIPPED_BY_DEFAULT);
      for (const entry of Array.isArray(ship) ? ship : []) {
        if (typeof entry === "string" && entry.trim() !== "") {
          declared.add(entry.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, ""));
        }
      }
      return readdirSync(owned, { withFileTypes: true }).filter((entry) => !isNotShipped(entry.name) && !declared.has(entry.name)).map((entry) => entry.isDirectory() ? `${entry.name}/` : entry.name).sort();
    }
    function priorIndex(versionsFile, expectedName) {
      if (!existsSync(versionsFile)) return { ok: true, prior: [] };
      let index;
      try {
        index = JSON.parse(readFileSync(versionsFile, "utf-8"));
      } catch (err) {
        return { ok: false, detail: `${versionsFile}: ${err.message}` };
      }
      const prior = Array.isArray(index && index.versions) ? index.versions : [];
      const slug = packageSlug(expectedName);
      if (index && typeof index.name === "string" && index.name !== expectedName) {
        return { ok: false, detail: `${versionsFile} is the index of ${JSON.stringify(index.name)}` };
      }
      const foreign = prior.map((entry) => entry && typeof entry.file === "string" ? entry.file : "").filter((file) => file && !file.toLowerCase().startsWith(`${slug}_`));
      if (foreign.length > 0) {
        return {
          ok: false,
          detail: `${versionsFile} lists another package's archive: ${foreign.join(", ")}`
        };
      }
      return { ok: true, prior };
    }
    function resolveCatalogDir(clone, declaredName) {
      const dirs = readdirSync(clone, { withFileTypes: true }).filter((e) => e.isDirectory());
      const exact = dirs.find((e) => e.name === declaredName);
      if (exact) return exact.name;
      const lower = declaredName.toLowerCase();
      const existing = dirs.find((e) => e.name.toLowerCase() === lower);
      return existing ? existing.name : declaredName;
    }
    var fail = (code, detail, throwaway = null) => ({ ok: false, code, detail, throwaway });
    var FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;
    var META_SPEC_STEM_RE = /^(?:iNNfo|defiNNition)_V_\d+-\d+-\d+$/;
    function frontmatterOf(text) {
      const match = FRONTMATTER.exec(text);
      return match ? match[1] : "";
    }
    function scalar(front, key) {
      const match = new RegExp(`^${key}:\\s*"?([^"\\r\\n]*)"?\\s*$`, "m").exec(front);
      return match ? match[1].trim() : null;
    }
    function isMetaSpecFile(file) {
      const parsed = parseName(file);
      return parsed.kind === "nn" && !parsed.sidecarOf && META_SPEC_STEM_RE.test(parsed.stem);
    }
    function normalizeMetaSpecFile(candidate) {
      if (!candidate) return null;
      const clean = String(candidate).trim().replace(/^["']|["']$/g, "").split(/[?#]/)[0];
      const base = clean.split(/[\\/]/).pop() || "";
      if (isMetaSpecFile(base)) return base;
      if (META_SPEC_STEM_RE.test(base)) return ensureNNFilename(base);
      return null;
    }
    function metaSpecParentOf(specText) {
      const front = frontmatterOf(specText);
      if (!front) return null;
      const candidates = [];
      const lines = front.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const ps = /^parent_spec:\s*(.*)$/.exec(line);
        if (ps) {
          const rest = ps[1].trim();
          if (rest) {
            const inlineUrl = /\burl\s*:\s*["']?([^"',}\s]+)/.exec(rest);
            const inlineName = /\bname\s*:\s*["']?([^"',}\s]+)/.exec(rest);
            if (inlineUrl) candidates.push(inlineUrl[1]);
            if (inlineName) candidates.push(inlineName[1]);
            if (!inlineUrl && !inlineName) candidates.push(rest);
          } else {
            for (let j = i + 1; j < lines.length; j += 1) {
              const sub = lines[j];
              if (sub.trim() === "") continue;
              if (!/^\s+/.test(sub)) break;
              const kv = /^\s+(url|name):\s*"?([^"\r\n]*)"?\s*$/.exec(sub);
              if (kv) candidates.push(kv[2].trim());
            }
          }
        }
      }
      const parent = scalar(front, "parent");
      if (parent) candidates.push(parent);
      for (const candidate of candidates) {
        const file = normalizeMetaSpecFile(candidate);
        if (file) return file;
      }
      return null;
    }
    function includedBlueprintsOf(specText) {
      const front = frontmatterOf(specText);
      if (!front) return [];
      const names = [];
      const lines = front.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        if (!/^includes:\s*$/.test(lines[i])) continue;
        for (let j = i + 1; j < lines.length; j += 1) {
          const sub = lines[j];
          if (sub.trim() === "") continue;
          if (!/^\s+/.test(sub)) break;
          const match = /^\s+(?:-\s+)?name:\s*"?([^"\r\n]+?)"?\s*$/.exec(sub);
          if (match) {
            const inc = match[1].trim();
            if (inc && !/[\\/]|\.\./.test(inc) && !names.includes(inc)) names.push(inc);
          }
        }
      }
      return names;
    }
    function seedThrowawaySpecs(domain, throwaway, installedSpecText, declaredName) {
      const throwawaySpecs = join(throwaway, "specs");
      const domainSpecs = join(domain, "specs");
      const seenMeta = /* @__PURE__ */ new Set();
      const seedAncestors = (content, ownerLabel) => {
        let file = metaSpecParentOf(content);
        while (file && !seenMeta.has(file)) {
          seenMeta.add(file);
          const dest = join(throwawaySpecs, file);
          let nextContent;
          if (existsSync(dest)) {
            nextContent = readFileSync(dest, "utf-8");
          } else if (existsSync(join(domainSpecs, file))) {
            mkdirSync(throwawaySpecs, { recursive: true });
            cpSync(join(domainSpecs, file), dest);
            nextContent = readFileSync(dest, "utf-8");
          } else {
            const seeded = existsSync(throwawaySpecs) ? readdirSync(throwawaySpecs).filter((f) => isMetaSpecFile(f)).sort() : [];
            return fail(
              "PARENT_SPEC_UNAVAILABLE",
              `${ownerLabel} pins parent_spec ${file}, which init_domain did not seed (throwaway specs/: ${seeded.length > 0 ? seeded.join(", ") : "none"}) and ${domainSpecs} does not carry. Hydrate ${file} into ${domainSpecs} or update parent_spec in spec_NN.md.`,
              throwaway
            );
          }
          file = metaSpecParentOf(nextContent);
        }
        return null;
      };
      const rootFailure = seedAncestors(installedSpecText, declaredName);
      if (rootFailure) return rootFailure;
      const seenIncludes = /* @__PURE__ */ new Set([declaredName.toLowerCase()]);
      const queue = [...includedBlueprintsOf(installedSpecText)];
      while (queue.length > 0) {
        const incName = queue.shift();
        const key = incName.toLowerCase();
        if (seenIncludes.has(key)) continue;
        seenIncludes.add(key);
        const destDir = join(throwaway, BLUEPRINTS_DIR, incName);
        const srcDir = join(domain, BLUEPRINTS_DIR, incName);
        const flatFile = ensureNNFilename(incName);
        const flatDest = join(throwawaySpecs, flatFile);
        const flatSrc = join(domainSpecs, flatFile);
        let incSpecText = null;
        if (existsSync(join(destDir, "spec_NN.md"))) {
          incSpecText = readFileSync(join(destDir, "spec_NN.md"), "utf-8");
        } else if (existsSync(join(srcDir, "spec_NN.md"))) {
          cpSync(srcDir, destDir, {
            recursive: true,
            filter: (src) => !isNotShipped(relative(srcDir, src).split(sep).join("/"))
          });
          incSpecText = readFileSync(join(destDir, "spec_NN.md"), "utf-8");
        } else if (existsSync(flatDest)) {
          incSpecText = readFileSync(flatDest, "utf-8");
        } else if (existsSync(flatSrc)) {
          mkdirSync(throwawaySpecs, { recursive: true });
          cpSync(flatSrc, flatDest);
          incSpecText = readFileSync(flatDest, "utf-8");
        }
        if (incSpecText !== null) {
          const incFailure = seedAncestors(incSpecText, incName);
          if (incFailure) return incFailure;
          for (const nested of includedBlueprintsOf(incSpecText)) queue.push(nested);
        }
      }
      return null;
    }
    function distributedConcepts(specText) {
      const concepts = [];
      let current = null;
      for (const line of String(specText).split(/\r?\n/)) {
        const heading = /^## NN Concept Definition:\s*(.+?)\s*$/.exec(line);
        if (heading) {
          current = { name: heading[1], slug: null, storage: null, container: null };
          concepts.push(current);
          continue;
        }
        if (/^#{1,6}\s/.test(line)) {
          current = null;
          continue;
        }
        if (!current) continue;
        const marker = /^(slug|storage|container)::\s*(.*?)\s*$/.exec(line);
        if (marker) current[marker[1]] = marker[2].replace(/^"|"$/g, "");
      }
      return concepts.filter((c) => c.storage === "distributed").map((c) => ({
        name: c.name,
        slug: c.slug || packageSlug(c.name),
        container: c.container || null
      }));
    }
    function probeInstances(concepts) {
      const byName = new Map(concepts.map((c) => [c.name, c]));
      const targets = /* @__PURE__ */ new Map();
      const targetOf = (concept, seen = /* @__PURE__ */ new Set()) => {
        if (targets.has(concept.name)) return targets.get(concept.name);
        if (seen.has(concept.name))
          throw new Error(`concept ${concept.name}: its container chain loops`);
        seen.add(concept.name);
        let prefix = "";
        if (concept.container) {
          const container = byName.get(concept.container);
          if (!container) {
            throw new Error(
              `concept ${concept.name}: container ${concept.container} is not a distributed concept of this bluepriNNt`
            );
          }
          prefix = targetOf(container, seen) + "/";
        }
        const target = `${prefix}probe-${concept.slug}`;
        targets.set(concept.name, target);
        return target;
      };
      const instances = concepts.map((c) => ({ concept: c.name, target: targetOf(c) }));
      return instances.sort((a, b) => a.target.split("/").length - b.target.split("/").length);
    }
    function insideRepository(dir) {
      let current = resolve(dir);
      for (; ; ) {
        if (existsSync(join(current, ".git"))) return current;
        const parent = dirname(current);
        if (parent === current) return null;
        current = parent;
      }
    }
    async function loadEngine(mcpBundle) {
      if (!mcpBundle || !existsSync(mcpBundle)) {
        throw new Error(`nn-mcp bundle not found at ${mcpBundle}; install it or pass --mcp-dir`);
      }
      const mod = await import(pathToFileURL(resolve(mcpBundle)).href);
      if (typeof mod.dispatchTool !== "function") {
        throw new Error(`${mcpBundle} does not export dispatchTool; it is too old to generate with`);
      }
      return async (tool, args) => {
        const result = await mod.dispatchTool(tool, args);
        const text = result.content && result.content[0] && result.content[0].text || "";
        let body = null;
        try {
          body = JSON.parse(text);
        } catch (_) {
          body = null;
        }
        return { error: result.isError === true, body, text };
      };
    }
    function checkProblems(report) {
      const problems = [];
      for (const model of report.models || []) {
        for (const error of model.errors || []) {
          problems.push(`${model.filePath || model.id || "model"}: ${error.message || error.path}`);
        }
      }
      for (const section of ["provenance", "layout"]) {
        const part = report[section];
        if (!part) continue;
        for (const d of part.diagnostics || []) {
          if (d.severity === "error") problems.push(`${section}: ${d.message || d.code}`);
        }
        if (part.ok === false && problems.length === 0) problems.push(`${section}: not ok`);
      }
      return problems;
    }
    async function buildArchive(owned, manifest, declaredName) {
      const stage = mkdtempSync(join(tmpdir(), "nn-generate-stage-"));
      try {
        cpSync(owned, stage, {
          recursive: true,
          // node_modules, .git and caches are never copied: the installer resolves a skill's
          // dependencies from its package.json, and copying them first would only be thrown away.
          filter: (src) => {
            const rel = relative(owned, src).split(sep).join("/");
            return rel !== README && !isNotShipped(rel);
          }
        });
        const { origin: _origin, contents: _contents, ...rest } = manifest;
        writeFileSync(
          join(stage, MANIFEST),
          `${JSON.stringify({ ...rest, name: declaredName }, null, 2)}
`
        );
        await writePackageArtifacts(stage);
        const paths = await listFiles(stage);
        const bytes = createZip(paths.map((path2) => ({ path: path2, data: readFileSync(join(stage, path2)) })));
        return { paths, bytes };
      } finally {
        rmSync(stage, { recursive: true, force: true });
      }
    }
    async function generateBlueprint(options) {
      const name = options.name;
      if (!name) return fail("USAGE", "generate needs the name of an owned bluepriNNt");
      if (!options.domain) return fail("USAGE", "generate needs --domain <dir>");
      const domain = resolve(options.domain);
      const blueprintsDir = join(domain, BLUEPRINTS_DIR);
      const owned = join(blueprintsDir, name);
      const log = options.quiet ? () => {
      } : (line) => console.log(line);
      if (!existsSync(join(domain, DOMAIN_MANIFEST))) {
        return fail("NOT_A_DOMAIN", `${domain} holds no ${DOMAIN_MANIFEST}`);
      }
      if (!existsSync(join(owned, "spec_NN.md"))) {
        return fail("NOT_FOUND", `${owned} holds no spec_NN.md`);
      }
      let manifest;
      try {
        manifest = JSON.parse(readFileSync(join(owned, MANIFEST), "utf-8"));
      } catch (err) {
        return fail("NO_MANIFEST", `${join(owned, MANIFEST)}: ${err.message}`);
      }
      const declaredName = typeof manifest.name === "string" && manifest.name.trim() !== "" ? manifest.name.trim() : name;
      if (declaredName.toLowerCase() !== name.toLowerCase()) {
        return fail(
          "NAME_MISMATCH",
          `blueprint.json declares ${JSON.stringify(declaredName)} but the folder is ${JSON.stringify(name)}`
        );
      }
      const lock = readProvenance(blueprintsDir, declaredName);
      if (!lock.ok) return fail("LOCK_UNREADABLE", lock.reason);
      const fallbackLock = !lock.entry && name !== declaredName ? readProvenance(blueprintsDir, name) : lock;
      if (!fallbackLock.ok) return fail("LOCK_UNREADABLE", fallbackLock.reason);
      if (lock.entry || fallbackLock.entry) {
        return fail(
          "NOT_OWNED",
          `${declaredName} is installed in ${domain} (it has a .blueprint-lock.json entry), not owned by it. Generate it from the domaiNN that owns it, or fork it first.`
        );
      }
      const specText = readFileSync(join(owned, "spec_NN.md"), "utf-8");
      const specVersion = scalar(frontmatterOf(specText), "blueprint_version");
      if (specVersion && manifest.version && specVersion !== manifest.version) {
        return fail(
          "VERSION_MISMATCH",
          `blueprint.json declares ${manifest.version} but spec_NN.md declares blueprint_version ${specVersion}`
        );
      }
      const slug = packageSlug(declaredName);
      const version = manifest.version;
      const undeclared = undeclaredPaths(owned, manifest.ship);
      if (undeclared.length > 0) {
        return fail(
          "UNDECLARED_PACKAGE_PATH",
          `${owned} holds ${undeclared.join(", ")}, which a package does not carry. Move it out of the bluepriNNt folder, or list it under "ship" in blueprint.json.`
        );
      }
      const { paths, bytes: archiveBytes } = await buildArchive(owned, manifest, declaredName);
      if (options.list) {
        return { ok: true, list: true, name: declaredName, slug, version, paths, throwaway: null };
      }
      const outDir = resolve(options.out || defaultOutDir(domain, slug));
      const versionsFile = join(outDir, VERSIONS);
      const index = priorIndex(versionsFile, declaredName);
      if (index.ok === false) return fail("PACKAGE_MISMATCH", index.detail);
      let call;
      try {
        call = await loadEngine(options.mcpBundle);
      } catch (err) {
        return fail("MCP_UNAVAILABLE", err.message);
      }
      const archiveName = archiveNameFor(slug, version);
      const digest = sha256(archiveBytes);
      const existing = join(outDir, archiveName);
      if (existsSync(existing) && sha256(readFileSync(existing)) !== digest) {
        return fail(
          "VERSION_EXISTS",
          `${existing} is already published with other bytes; a published version never changes. Bump the version.`
        );
      }
      const base = mkdtempSync(join(options.tmpRoot || tmpdir(), "nn-generate-"));
      const repo = insideRepository(base);
      if (repo) {
        rmSync(base, { recursive: true, force: true });
        return fail("THROWAWAY_IN_REPOSITORY", `${base} is inside the git checkout ${repo}`);
      }
      const throwaway = join(base, THROWAWAY_NAME);
      log(`  throwaway domaiNN: ${throwaway}`);
      const init = await call("init_domain", { dir: throwaway, name: THROWAWAY_NAME });
      if (init.error) return fail("THROWAWAY_FAILED", `init_domain: ${init.text}`, throwaway);
      const candidate = join(base, archiveName);
      writeFileSync(candidate, archiveBytes);
      const installed = await installBlueprintFromFile({
        file: candidate,
        blueprintsDir: join(throwaway, BLUEPRINTS_DIR)
      });
      if (!installed.ok) {
        return fail("INSTALL_FAILED", `${installed.code}: ${installed.detail}`, throwaway);
      }
      const installedSpecText = readFileSync(join(installed.path, "spec_NN.md"), "utf-8");
      const seeded = seedThrowawaySpecs(domain, throwaway, installedSpecText, declaredName);
      if (seeded) return seeded;
      let instances;
      try {
        instances = probeInstances(distributedConcepts(installedSpecText));
      } catch (err) {
        return fail("INSTANCE_FAILED", err.message, throwaway);
      }
      if (instances.length > 0) {
        const blueprintUrl = `${BLUEPRINTS_DIR.split(sep).join("/")}/${declaredName}/spec_NN.md`;
        const proposed = await call("propose_changeset", {
          domain: throwaway,
          title: `generate ${declaredName}: one instance per distributed concept`,
          author: AUTHOR,
          operations: instances.map((i) => ({
            op: "add_model",
            target: i.target,
            concept: i.concept,
            blueprint_name: declaredName,
            blueprint_url: blueprintUrl,
            name: i.target.split("/").pop()
          }))
        });
        if (proposed.error || !proposed.body || !proposed.body.changeset) {
          return fail("INSTANCE_FAILED", `propose_changeset: ${proposed.text}`, throwaway);
        }
        const applied = await call("apply_change", {
          domain: throwaway,
          changeset: proposed.body.changeset
        });
        if (applied.error || !applied.body || applied.body.success !== true) {
          return fail("INSTANCE_FAILED", `apply_change: ${applied.text}`, throwaway);
        }
      }
      const checked = await call("check_domain", { domain: throwaway, offline: true });
      if (checked.error || !checked.body) {
        return fail("CHECK_FAILED", `check_domain: ${checked.text}`, throwaway);
      }
      const problems = checkProblems(checked.body);
      const invalid = checked.body.aggregate && checked.body.aggregate.invalid || 0;
      if (invalid > 0 || problems.length > 0) {
        return fail("CHECK_FAILED", problems.join("; ") || `${invalid} invalid model(s)`, throwaway);
      }
      mkdirSync(outDir, { recursive: true });
      writeFileSync(existing, archiveBytes);
      const tree = renderPublishedTree({
        name: declaredName,
        versions: [
          ...index.prior.filter((entry) => entry.version !== version),
          { version, digest: `sha256:${digest}` }
        ]
      });
      writeFileSync(versionsFile, tree.files[VERSIONS]);
      rmSync(base, { recursive: true, force: true });
      return {
        ok: true,
        name: declaredName,
        slug,
        version,
        archive: existing,
        digest,
        outDir,
        files: installed.files,
        throwaway,
        checks: { instances: instances.map((i) => i.target), invalid }
      };
    }
    var CURATED_REPO = "cogNNitive/cogNNitive_blueprints";
    var PACKAGING_PROCEDURE = "package_domain_as_blueprint_procedures_NN.md";
    var PUBLISH_TARGETS = ["curated", "third-party"];
    function runProcess(cmd, args, opts = {}) {
      const r = spawnSync(cmd, args, { cwd: opts.cwd, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
      return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", error: r.error };
    }
    function elementsOf(text) {
      const elements = [];
      let current = null;
      for (const line of String(text).split(/\r?\n/)) {
        const heading = /^## NN ([^:]+):\s*(.*)$/.exec(line);
        if (heading) {
          current = { concept: heading[1].trim(), name: heading[2].trim(), fields: {} };
          elements.push(current);
          continue;
        }
        if (/^#{1,6}\s/.test(line)) {
          current = null;
          continue;
        }
        const field = current && /^([a-z_]+)::\s*(.*?)\s*$/.exec(line);
        if (field) current.fields[field[1]] = field[2];
      }
      return elements;
    }
    function runParams(raw) {
      try {
        let value = JSON.parse(raw);
        if (typeof value === "string") value = JSON.parse(value);
        return value && typeof value === "object" ? value : {};
      } catch (_) {
        return {};
      }
    }
    function readGate(domain, name, digest) {
      const runsDir = join(domain, "runs");
      const missing = [];
      const runs = existsSync(runsDir) ? readdirSync(runsDir, { withFileTypes: true }).filter((e) => e.isDirectory()) : [];
      for (const entry of runs) {
        const dir = join(runsDir, entry.name);
        for (const file of readdirSync(dir).filter((f) => f.endsWith("_runs_NN.md"))) {
          const elements = elementsOf(readFileSync(join(dir, file), "utf-8"));
          const header = elements.find((e) => e.concept === "Procedure Run");
          if (!header) continue;
          const procedure = (header.fields.procedure || "").replace(/\\/g, "/");
          if (!procedure.endsWith(`/${PACKAGING_PROCEDURE}`)) continue;
          const params = runParams(header.fields.params || "");
          if (String(params.name || "").toLowerCase() !== name.toLowerCase()) continue;
          const run = header.fields.slug || entry.name;
          if (header.fields.status !== "completed") {
            missing.push(`run ${run} is ${header.fields.status || "not completed"}`);
            continue;
          }
          const step = (slug) => elements.find((e) => e.concept === "Step Run" && e.fields.slug === slug);
          const artifact = (slug) => elements.find(
            (e) => e.concept === "Run Artifact" && e.fields.slug === slug && e.fields.status === "validated"
          );
          const showcase = step("showcase-check");
          if (!showcase || showcase.fields.status !== "done" || !artifact("showcase-report")) {
            missing.push(`run ${run} recorded no passing showcase check`);
            continue;
          }
          const report = artifact("package-report");
          const reportFile = report && join(domain, report.fields.value || "");
          const text = reportFile && existsSync(reportFile) ? readFileSync(reportFile, "utf-8") : "";
          if (!text.toLowerCase().includes(digest)) {
            missing.push(
              `run ${run}: its package-report digest is not the candidate's sha256:${digest}`
            );
            continue;
          }
          return { ok: (
            /** @type {true} */
            true
          ), run };
        }
      }
      const what = missing.length > 0 ? missing.join("; ") : `no run of package-domain-as-blueprint for ${name} under ${runsDir}`;
      return {
        ok: false,
        detail: `${what}. Complete the package-domain-as-blueprint procedure for this candidate, showcase check included.`
      };
    }
    function readCandidate(options) {
      const domain = resolve(options.domain);
      const owned = join(domain, BLUEPRINTS_DIR, options.name);
      if (!existsSync(join(domain, DOMAIN_MANIFEST))) {
        return fail("NOT_A_DOMAIN", `${domain} holds no ${DOMAIN_MANIFEST}`);
      }
      let manifest;
      try {
        manifest = JSON.parse(readFileSync(join(owned, MANIFEST), "utf-8"));
      } catch (err) {
        return fail("NO_MANIFEST", `${join(owned, MANIFEST)}: ${err.message}`);
      }
      const declaredName = typeof manifest.name === "string" && manifest.name.trim() !== "" ? manifest.name.trim() : options.name;
      const slug = packageSlug(declaredName);
      const version = manifest.version;
      const outDir = resolve(options.out || defaultOutDir(domain, slug));
      const file = archiveNameFor(slug, version);
      const archive = join(outDir, file);
      if (!version || !existsSync(archive)) {
        return fail(
          "NO_CANDIDATE",
          `${outDir} holds no ${file}. Run generate for ${declaredName} ${version || "(no version)"} first.`
        );
      }
      const bytes = readFileSync(archive);
      const digest = sha256(bytes);
      let index = null;
      try {
        index = JSON.parse(readFileSync(join(outDir, VERSIONS), "utf-8"));
      } catch (_) {
        index = null;
      }
      const entry = (index && index.versions || []).find((v) => v && v.version === version);
      const recorded = entry ? String(entry.digest || "").replace(/^sha256:/i, "").toLowerCase() : "";
      if (recorded !== digest) {
        return fail(
          "DIGEST_MISMATCH",
          entry ? `${archive} is sha256:${digest} but ${join(outDir, VERSIONS)} records ${entry.digest}; restore it, or delete it and generate again.` : `${join(outDir, VERSIONS)} lists no ${version}; generate it again.`
        );
      }
      return {
        ok: (
          /** @type {true} */
          true
        ),
        domain,
        declaredName,
        slug,
        version,
        outDir,
        file,
        archive,
        bytes,
        digest
      };
    }
    function filesUnder(dir, rel = "") {
      const out = [];
      for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
        const path2 = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isDirectory()) out.push(...filesUnder(dir, path2));
        else out.push(path2);
      }
      return out;
    }
    async function publishBlueprint(options) {
      const log = options.log || ((line) => console.log(line));
      const exec = options.exec || runProcess;
      const repo = options.repo || CURATED_REPO;
      if (!options.name) return fail("USAGE", "publish needs the name of an owned bluepriNNt");
      if (!options.domain) return fail("USAGE", "publish needs --domain <dir>");
      if (!PUBLISH_TARGETS.includes(options.to)) {
        return fail("USAGE", "publish needs --to curated|third-party");
      }
      const candidate = readCandidate(options);
      if (candidate.ok === false) return candidate;
      const { declaredName, version, outDir, file, archive, bytes, digest } = candidate;
      const gate = readGate(candidate.domain, declaredName, digest);
      if (gate.ok === false) return fail("GATE_NOT_PASSED", gate.detail);
      if (options.to === "third-party") {
        log("  upload these files to the folder that serves the package:");
        log(archive);
        log(join(outDir, VERSIONS));
        if (options.address) log(`  package address: ${options.address}`);
        else {
          log(
            "  package address: the URL of the folder you upload them to; it depends on where you host it."
          );
        }
        log(`  warning: ${URL_INSTALL_NOTICE}`);
        return {
          ok: (
            /** @type {true} */
            true
          ),
          to: "third-party",
          upload: [archive, join(outDir, VERSIONS)]
        };
      }
      const branch = `publish/${declaredName}-${version}`;
      const title = `feat(${declaredName}): publish ${version}`;
      const tree = readZip(bytes).map((entry) => entry.path);
      if (options.dryRun) {
        log("  dry run: nothing cloned, pushed or opened");
        log(`  repository: ${repo}`);
        log(`  branch: ${branch} (from main)`);
        log(`  pull request: ${title}`);
        log("  commit:");
        log(`    ${declaredName}/${file}`);
        log(`    ${declaredName}/${VERSIONS} (appends ${version})`);
        for (const path2 of tree) log(`    ${declaredName}/${path2}`);
        return { ok: (
          /** @type {true} */
          true
        ), to: "curated", dryRun: true, branch, title };
      }
      const auth = exec("gh", ["auth", "status"]);
      if (auth.error || auth.status !== 0) {
        const why = auth.error ? auth.error.message : (auth.stderr || auth.stdout).trim();
        return fail("GH_UNAVAILABLE", `gh is not installed or not authenticated: ${why}`);
      }
      const listed = exec("gh", [
        "pr",
        "list",
        "--repo",
        repo,
        "--head",
        branch,
        "--state",
        "open",
        "--json",
        "url"
      ]);
      if (listed.status !== 0) return fail("GH_FAILED", `gh pr list: ${listed.stderr.trim()}`);
      const open = JSON.parse(listed.stdout || "[]");
      if (open.length > 0) {
        log(`  already open: ${open[0].url}`);
        return {
          ok: (
            /** @type {true} */
            true
          ),
          to: "curated",
          existing: true,
          url: open[0].url,
          branch
        };
      }
      const base = mkdtempSync(join(options.tmpRoot || tmpdir(), "nn-publish-"));
      const clone = join(base, "catalog");
      const step = (code, cmd, args) => {
        const r = exec(cmd, args);
        return r.error || r.status !== 0 ? fail(
          code,
          `${cmd} ${args.join(" ")}: ${(r.error ? r.error.message : r.stderr).trim()}`,
          base
        ) : null;
      };
      const cloned = step("CLONE_FAILED", "gh", ["repo", "clone", repo, clone]);
      if (cloned) return cloned;
      const branched = step("CLONE_FAILED", "git", [
        "-C",
        clone,
        "checkout",
        "-q",
        "-b",
        branch,
        "origin/main"
      ]);
      if (branched) return branched;
      const packageDir = resolveCatalogDir(clone, declaredName);
      const target = join(clone, packageDir);
      const index = priorIndex(join(target, VERSIONS), packageDir);
      if (index.ok === false) return fail("PACKAGE_MISMATCH", index.detail, base);
      if (index.prior.some((entry) => entry && entry.version === version)) {
        return fail(
          "VERSION_EXISTS",
          `${repo} already lists ${packageDir} ${version}; a published version never changes. Bump the version.`,
          base
        );
      }
      const current = existsSync(join(target, VERSIONS)) ? JSON.parse(readFileSync(join(target, VERSIONS), "utf-8")) : { name: packageDir, versions: [] };
      if (existsSync(target)) {
        for (const path2 of filesUnder(target)) {
          if (path2 === VERSIONS || !path2.includes("/") && path2.endsWith(".zip")) continue;
          rmSync(join(target, path2), { force: true });
        }
      }
      for (const entry of readZip(bytes)) {
        mkdirSync(dirname(join(target, entry.path)), { recursive: true });
        writeFileSync(join(target, entry.path), entry.data);
      }
      writeFileSync(join(target, file), bytes);
      const versions = Array.isArray(current.versions) ? current.versions : [];
      writeFileSync(
        join(target, VERSIONS),
        `${JSON.stringify(
          {
            ...current,
            name: packageDir,
            versions: [...versions, { version, file, digest: `sha256:${digest}` }]
          },
          null,
          2
        )}
`
      );
      const committed = step("COMMIT_FAILED", "git", ["-C", clone, "add", "-A", "--", packageDir]) || step("COMMIT_FAILED", "git", ["-C", clone, "commit", "-q", "-m", title]);
      if (committed) return committed;
      const checked = verifyRepo(clone, { baseRef: "origin/main" });
      if (checked.errors.length > 0) {
        for (const error of checked.errors) log(`  violation: ${error}`);
        return fail(
          "REPO_GATE_FAILED",
          `the repository gate reported ${checked.errors.length} violation(s); nothing was pushed`,
          base
        );
      }
      const pushed = step("PUSH_FAILED", "git", [
        "-C",
        clone,
        "push",
        "-q",
        "origin",
        `${branch}:refs/heads/${branch}`
      ]);
      if (pushed) return pushed;
      const body = `Publishes ${packageDir} ${version}: \`${packageDir}/${file}\` (sha256:${digest}), its \`${VERSIONS}\` entry and the refreshed \`${packageDir}/\` tree.

Gate: packaging run \`${gate.run}\` completed with a passing showcase check.

Opened by \`skills-manager.js publish\`.
`;
      const created = exec("gh", [
        "pr",
        "create",
        "--repo",
        repo,
        "--base",
        "main",
        "--head",
        branch,
        "--title",
        title,
        "--body",
        body
      ]);
      if (created.error || created.status !== 0) {
        return fail("PR_FAILED", `gh pr create: ${(created.stderr || "").trim()}`, base);
      }
      const url = created.stdout.trim().split(/\r?\n/).pop();
      rmSync(base, { recursive: true, force: true });
      log(`  pull request: ${url}`);
      return { ok: (
        /** @type {true} */
        true
      ), to: "curated", url, branch };
    }
    function forkBlueprint(options) {
      if (!options.from || !options.as)
        return fail("USAGE", "fork needs <installed-name> --as <new-name>");
      if (!options.domain) return fail("USAGE", "fork needs --domain <dir>");
      const blueprintsDir = join(resolve(options.domain), BLUEPRINTS_DIR);
      const source = join(blueprintsDir, options.from);
      const target = join(blueprintsDir, options.as);
      const lock = readLock(blueprintsDir);
      if (!lock.ok) return fail("LOCK_UNREADABLE", lock.reason);
      if (!existsSync(source) || !lock.blueprints[options.from]) {
        return fail(
          "NOT_INSTALLED",
          `${options.from} is not an installed bluepriNNt of this domaiNN (no lock entry); an owned one is edited in place`
        );
      }
      if (existsSync(target)) return fail("TARGET_EXISTS", `${target} already exists`);
      cpSync(source, target, { recursive: true });
      const manifestPath = join(target, MANIFEST);
      const prior = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf-8")) : {};
      const { contents: _contents, distribution_url: _url, origin: _origin, ...rest } = prior;
      writeFileSync(manifestPath, `${JSON.stringify({ ...rest, name: options.as }, null, 2)}
`);
      if (lock.blueprints[options.as]) {
        const { [options.as]: _dropped, ...kept } = lock.blueprints;
        writeLock(blueprintsDir, { blueprints: kept });
      }
      return { ok: (
        /** @type {true} */
        true
      ), name: options.as, from: options.from, path: target };
    }
    module2.exports = {
      packageSlug,
      defaultOutDir,
      distributedConcepts,
      probeInstances,
      generateBlueprint,
      publishBlueprint,
      forkBlueprint
    };
  }
});

// scripts/lib/skills-commands/generate.js
var require_generate = __commonJS({
  "scripts/lib/skills-commands/generate.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var path2 = require("path");
    var { generateBlueprint } = require_blueprint_publish();
    var { DEFAULT_MCP_DIR } = require_shared();
    async function cmdGenerate(args) {
      const name = args.positional[0];
      if (!name || !args.domain) throw new Error("generate requires <name> --domain <dir>");
      const result = await generateBlueprint({
        name,
        domain: args.domain,
        out: args.out || void 0,
        mcpBundle: path2.join(args.mcpDir || DEFAULT_MCP_DIR, "nn-mcp.bundle.js"),
        list: args.list === true
      });
      if (result.ok === false) {
        const kept = result.throwaway ? "\n  throwaway domaiNN kept at " + result.throwaway : "";
        throw new Error(result.code + ": " + result.detail + kept);
      }
      if ("list" in result) {
        for (const p of result.paths) console.log(p);
        return result;
      }
      console.log(
        "  generated " + result.name + " " + result.version + " (" + result.files + " file(s))"
      );
      console.log("  archive: " + result.archive);
      console.log("  digest: sha256:" + result.digest);
      console.log(
        "  checked: " + result.checks.instances.length + " distributed instance(s), check_domain clean"
      );
      return result;
    }
    module2.exports = {
      cmdGenerate
    };
  }
});

// scripts/lib/skills-commands/publish.js
var require_publish = __commonJS({
  "scripts/lib/skills-commands/publish.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var { publishBlueprint } = require_blueprint_publish();
    async function cmdPublish(args) {
      const name = args.positional[0];
      if (!name || !args.domain || !["curated", "third-party"].includes(args.to || "")) {
        throw new Error("publish requires <name> --domain <dir> --to curated|third-party");
      }
      if (args.force) {
        throw new Error("publish has no --force: the packaging procedure gate cannot be skipped");
      }
      const result = await publishBlueprint({
        name,
        domain: args.domain,
        to: args.to,
        out: args.out || void 0,
        address: args.address || void 0,
        dryRun: args.dryRun === true
      });
      if (result.ok === false) {
        const kept = result.throwaway ? "\n  scratch clone kept at " + result.throwaway : "";
        throw new Error(result.code + ": " + result.detail + kept);
      }
      return result;
    }
    module2.exports = {
      cmdPublish
    };
  }
});

// scripts/lib/skills-commands/fork.js
var require_fork = __commonJS({
  "scripts/lib/skills-commands/fork.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var { forkBlueprint } = require_blueprint_publish();
    async function cmdFork(args) {
      const from = args.positional[0];
      if (!from || !args.as || !args.domain) {
        throw new Error("fork requires <installed-name> --as <new-name> --domain <dir>");
      }
      const result = forkBlueprint({ from, as: args.as, domain: args.domain });
      if (result.ok === false) throw new Error(result.code + ": " + result.detail);
      console.log(
        "  forked " + from + " as " + result.name + " (owned, edited in place): " + result.path
      );
      return result;
    }
    module2.exports = {
      cmdFork
    };
  }
});

// scripts/lib/skills-commands/update.js
var require_update = __commonJS({
  "scripts/lib/skills-commands/update.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var { saveJsonAtomic } = require_atomic_fs();
    var { installBlueprintFromUrl } = require_blueprint_file_install();
    var { diffSkillDir } = require_skill_content_hash2();
    var { parseManifest } = require_yaml_parser();
    var { registerMcpAuto } = require_mcp_config_adapter();
    var {
      readProvenance,
      localModificationRefusal,
      distributionUrlParts
    } = require_blueprint_provenance();
    var {
      assertBlueprintCompatibility,
      DEFAULT_MCP_DIR,
      DEFAULT_CONSOLE_DIR,
      fetchManifestString,
      loadState,
      saveState,
      installSkillAtCommit,
      installEmbeddedSkills,
      installBlueprintAtCommit,
      installMcpAtCommit,
      installConsoleAssetAtCommit,
      consentOrAbort,
      collectBlueprintVerdicts,
      DEFAULT_CATALOG_PATH,
      DEFAULT_CATALOG_URL,
      isUrl,
      loadBlueprintCatalog,
      blueprintPresent,
      untrackedInstalledBlueprints
    } = require_shared();
    var { projectSkillsToAgents } = require_projection2();
    function reconcileStateWithDisk(state, dirs) {
      const { skillsDir, blueprintsDir, mcpDir, consoleDir } = dirs;
      let changed = false;
      if (skillsDir && state.skills) {
        for (const name of Object.keys(state.skills)) {
          if (!fs.existsSync(path2.join(skillsDir, name))) {
            delete state.skills[name];
            changed = true;
          }
        }
      }
      if (blueprintsDir && state.blueprints) {
        for (const [name, entry] of Object.entries(state.blueprints)) {
          if (!blueprintPresent(blueprintsDir, name)) {
            delete state.blueprints[name];
            changed = true;
            continue;
          }
          const prov = readProvenance(blueprintsDir, name);
          if (prov && prov.entry && prov.entry.version && entry.version !== prov.entry.version) {
            entry.version = prov.entry.version;
            changed = true;
          }
        }
      }
      if (mcpDir && state.mcp) {
        for (const name of Object.keys(state.mcp)) {
          if (!fs.existsSync(path2.join(mcpDir, `${name}.bundle.js`))) {
            delete state.mcp[name];
            changed = true;
          }
        }
      }
      if (consoleDir && state.console) {
        for (const fileName of Object.keys(state.console)) {
          if (!fs.existsSync(path2.join(consoleDir, fileName))) {
            delete state.console[fileName];
            changed = true;
          }
        }
      }
      if (skillsDir && state.cli) {
        for (const [cliName, entry] of Object.entries(state.cli)) {
          const owner = entry && entry.source_skill;
          if (!owner || !(state.skills && state.skills[owner]) || !fs.existsSync(path2.join(skillsDir, owner))) {
            delete state.cli[cliName];
            changed = true;
          }
        }
      }
      return changed;
    }
    async function cmdUpdate(args) {
      const manifestRaw = await fetchManifestString();
      const { skills, blueprints, consoleAssets, mcp } = parseManifest(manifestRaw);
      const state = loadState(args.stateFile);
      const updated = { skills: 0, blueprints: 0, console: 0, mcp: 0, catalog: 0 };
      let restartNotices = 0;
      let catalogMessage = null;
      if (args.blueprintsDir && fs.existsSync(args.blueprintsDir)) {
        const localCatalogPath = path2.join(args.blueprintsDir, "catalog.json");
        const source = args.catalogPath || process.env.COGNNITIVE_CATALOG || process.env.SM_CATALOG;
        const catalogSource = source || (!fs.existsSync(DEFAULT_CATALOG_PATH) ? DEFAULT_CATALOG_URL : null);
        if (catalogSource && path2.resolve(localCatalogPath) !== path2.resolve(DEFAULT_CATALOG_PATH) && (isUrl(catalogSource) || path2.resolve(catalogSource) !== path2.resolve(localCatalogPath))) {
          try {
            const catalog = await loadBlueprintCatalog(catalogSource);
            const serialized = JSON.stringify(catalog, null, 2);
            const current = fs.existsSync(localCatalogPath) ? fs.readFileSync(localCatalogPath, "utf-8") : null;
            const releaseTag = catalog.release_tag || Object.values(catalog.blueprints || {}).find((entry) => entry.release_tag)?.release_tag || "unknown";
            if (current === serialized) {
              catalogMessage = `catalog: unchanged @ ${releaseTag}`;
            } else {
              saveJsonAtomic(localCatalogPath, catalog);
              catalogMessage = `catalog: refreshed from ${catalogSource} @ ${releaseTag}`;
            }
          } catch (err) {
            console.error(`catalog: refresh unavailable from ${catalogSource}: ${err.message}`);
          }
        }
      }
      const stateAtStart = JSON.stringify(state);
      const consoleDir = args.consoleDir || DEFAULT_CONSOLE_DIR;
      const mcpDir = args.mcpDir || DEFAULT_MCP_DIR;
      const reconciled = reconcileStateWithDisk(state, {
        skillsDir: args.skillsDir,
        blueprintsDir: args.blueprintsDir,
        mcpDir,
        consoleDir
      });
      const forceReplace = args.force === true;
      const manifestNames = new Set(blueprints.map((t) => t.name));
      const untrackedUpdate = untrackedInstalledBlueprints(args.blueprintsDir, state, manifestNames);
      const verdicts = await collectBlueprintVerdicts(args.blueprintsDir, [
        ...manifestNames,
        ...Object.keys(state.blueprints || {}),
        ...untrackedUpdate.map((item) => item.name)
      ]);
      const isOutdatedSkill = (skill) => {
        const dirPresent = fs.existsSync(path2.join(args.skillsDir, skill.name));
        const entry = state.skills[skill.name];
        return dirPresent && (!entry || entry.commit !== skill.commit);
      };
      const isOutdatedBlueprint = (template) => {
        const fileName = template.name.endsWith(".md") ? template.name : `${template.name}.md`;
        const pathPresent = fs.existsSync(path2.join(args.blueprintsDir, fileName)) || fs.existsSync(path2.join(args.blueprintsDir, template.name));
        if (!pathPresent) return true;
        const verdict = verdicts.get(template.name);
        if (verdict && verdict.recorded)
          return verdict.status === "update-available" || verdict.status === "unknown" || forceReplace && verdict.status === "modified-locally";
        const entry = state.blueprints[template.name];
        return !entry || entry.commit !== template.commit;
      };
      const isOutdatedMcp = (server) => {
        const bundleDest = path2.join(mcpDir, `${server.name}.bundle.js`);
        const pathPresent = fs.existsSync(bundleDest);
        const entry = state.mcp ? state.mcp[server.name] : null;
        if (!pathPresent) return true;
        return !entry || entry.commit !== server.commit;
      };
      const consoleSetInstalled = (consoleAssets || []).some(
        (asset) => fs.existsSync(path2.join(consoleDir, path2.basename(asset.file || asset.url)))
      );
      const isOutdatedConsole = (asset) => {
        const fileName = path2.basename(asset.file || asset.url);
        const pathPresent = fs.existsSync(path2.join(consoleDir, fileName));
        if (!pathPresent) return consoleSetInstalled;
        const entry = state.console ? state.console[fileName] : null;
        return !entry || entry.commit !== asset.commit;
      };
      let selectedSkills = skills.filter(isOutdatedSkill);
      let selectedBlueprints = blueprints.filter(isOutdatedBlueprint);
      let selectedConsole = (consoleAssets || []).filter(isOutdatedConsole);
      let selectedMcp = (mcp || []).filter(isOutdatedMcp);
      if (args.positional.length > 0) {
        for (const pos of args.positional) {
          const verdict = verdicts.get(pos);
          if (verdict && verdict.status === "modified-locally" && !forceReplace) {
            const refusal = localModificationRefusal(pos, verdict.drift);
            console.error(refusal);
            throw new Error(refusal);
          }
        }
        selectedSkills = skills.filter((s) => args.positional.includes(s.name) && isOutdatedSkill(s));
        selectedBlueprints = blueprints.filter(
          (t) => args.positional.includes(t.name) && isOutdatedBlueprint(t)
        );
        selectedConsole = (consoleAssets || []).filter(
          (a) => args.positional.includes(path2.basename(a.file || a.url)) && isOutdatedConsole(a)
        );
        selectedMcp = (mcp || []).filter(
          (m) => (args.positional.includes(m.name) || args.positional.includes("mcp")) && isOutdatedMcp(m)
        );
      }
      if (args.blueprint) {
        const verdict = verdicts.get(args.blueprint);
        if (verdict && verdict.status === "modified-locally" && !forceReplace) {
          const refusal = localModificationRefusal(args.blueprint, verdict.drift);
          console.error(refusal);
          throw new Error(refusal);
        }
        selectedSkills = [];
        selectedBlueprints = blueprints.filter(
          (t) => t.name === args.blueprint && isOutdatedBlueprint(t)
        );
        selectedConsole = [];
        selectedMcp = [];
      }
      const selectedCatalog = [];
      for (const name of /* @__PURE__ */ new Set([
        ...Object.keys(state.blueprints || {}),
        ...untrackedUpdate.map((item) => item.name)
      ])) {
        if (manifestNames.has(name)) continue;
        if (args.positional.length > 0 && !args.positional.includes(name)) continue;
        if (args.blueprint && name !== args.blueprint) continue;
        const verdict = verdicts.get(name);
        if (!verdict) continue;
        if (!verdict.recorded) {
          selectedCatalog.push({ name, verdict });
          continue;
        }
        if (verdict.status !== "update-available" && verdict.status !== "unknown") {
          if (!(forceReplace && verdict.status === "modified-locally")) continue;
        }
        selectedCatalog.push({ name, verdict });
      }
      const modifiedSkills = selectedSkills.map((skill) => {
        const entry = state.skills[skill.name];
        const dir = path2.join(args.skillsDir, skill.name);
        if (!entry || !entry.files || !fs.existsSync(dir)) return null;
        let diff;
        try {
          diff = diffSkillDir(dir, entry.files);
        } catch (_) {
          diff = null;
        }
        if (!diff || !diff.modified) return null;
        return { name: skill.name, files: [...diff.changed, ...diff.added, ...diff.removed] };
      }).filter(Boolean);
      if (selectedSkills.length === 0 && selectedBlueprints.length === 0 && selectedConsole.length === 0 && selectedMcp.length === 0 && selectedCatalog.length === 0) {
        console.log("All skills, templates, and console assets up to date.");
        if (catalogMessage) console.log(catalogMessage);
        projectSkillsToAgents({
          canonicalSkillsDir: args.skillsDir,
          targetAgent: args.agent,
          scope: args.scope,
          state,
          skillNames: args.positional.length > 0 ? args.positional : void 0
        });
        if (JSON.stringify(state) !== stateAtStart) saveState(args.stateFile, state);
        return;
      }
      const names = [
        ...selectedSkills.map((s) => `skill:${s.name}`),
        ...selectedBlueprints.map((t) => `template:${t.name}`),
        ...selectedConsole.map((a) => `console:${path2.basename(a.file || a.url)}`),
        ...selectedMcp.map((m) => `mcp:${m.name}`),
        ...selectedCatalog.map((c) => `catalog:${c.name}`)
      ];
      const modifiedMenu = modifiedSkills.length > 0 ? `
Locally modified (overwritten only with consent):
` + modifiedSkills.map((m) => `  - ${m.name}: ${m.files.join(", ")}`).join("\n") + "\n" : "";
      const proceed = await consentOrAbort(
        "update skills, templates, console assets, and MCP servers",
        names,
        `Updating ${selectedSkills.length} skill(s), ${selectedBlueprints.length} template(s), ${selectedConsole.length} console asset(s), ${selectedMcp.length} MCP server(s), and ${selectedCatalog.length} catalog blueprint(s).
` + modifiedMenu + `
[a] Update all listed (Recommended)
[b] Skip
`,
        args.yes
      );
      if (!proceed) {
        if (catalogMessage) console.log(catalogMessage);
        return;
      }
      const skipSkills = /* @__PURE__ */ new Set();
      for (const m of modifiedSkills) {
        const ok = await consentOrAbort(
          `overwrite modified skill ${m.name}`,
          [`skill:${m.name}`],
          `Skill ${m.name} was edited by hand (version unchanged):
  ${m.files.join("\n  ")}

Overwrite with the catalog copy?

[a] Overwrite
[b] Keep my changes
`,
          args.yes
        );
        if (!ok) skipSkills.add(m.name);
      }
      const skillsToUpdate = selectedSkills.filter((s) => !skipSkills.has(s.name));
      let failures = 0;
      const embeddedSkillNames = [];
      for (const skill of skillsToUpdate) {
        try {
          await installSkillAtCommit(skill, args.skillsDir, state);
          updated.skills++;
          console.log(`  updated skill ${skill.name} -> ${skill.version} (${skill.commit.slice(0, 7)})`);
        } catch (err) {
          failures++;
          console.error(`  FAIL skill ${skill.name}: ${err.message}`);
        }
      }
      for (const template of selectedBlueprints) {
        try {
          embeddedSkillNames.push(
            ...await installBlueprintAtCommit(template, args.blueprintsDir, state, args.skillsDir, {
              force: forceReplace
            })
          );
          updated.blueprints++;
          console.log(
            `  updated template ${template.name} -> ${template.version} (${template.commit.slice(0, 7)})`
          );
        } catch (err) {
          failures++;
          if (err.projectedSkills) embeddedSkillNames.push(...err.projectedSkills);
          console.error(`  FAIL template ${template.name}: ${err.message}`);
        }
      }
      for (const { name, verdict } of selectedCatalog) {
        const recorded = readProvenance(args.blueprintsDir, name);
        if (recorded.entry && recorded.entry.source === "url") {
          const result = await installBlueprintFromUrl({
            url: recorded.entry.distribution_url,
            blueprintsDir: args.blueprintsDir,
            expectedName: name,
            checkCompatible: (unit, dir) => assertBlueprintCompatibility(unit, dir),
            afterPlace: (unit, dir) => ({
              projected: installEmbeddedSkills(
                dir,
                args.skillsDir,
                { name: unit, commit: null },
                state
              )
            })
          });
          if (result.ok !== true) {
            failures++;
            console.error(`  FAIL catalog blueprint ${name}: ${result.code}: ${result.detail}`);
            continue;
          }
          embeddedSkillNames.push(...result.projected);
          updated.catalog++;
          console.log(`  updated blueprint ${name} -> ${result.version} from ${result.url}`);
          continue;
        }
        const parts = distributionUrlParts(recorded.entry && recorded.entry.distribution_url);
        if (!parts || !verdict.commit) {
          console.log(
            `  skipped catalog blueprint ${name}: ${verdict.detail || "no verifiable published version"}`
          );
          continue;
        }
        const template = {
          name,
          repo: parts.repo,
          path: `${parts.blueprintPath}/spec_NN.md`,
          version: verdict.published,
          tag: verdict.tag || null,
          ref: verdict.tag || parts.ref,
          commit: verdict.commit
        };
        try {
          embeddedSkillNames.push(
            ...await installBlueprintAtCommit(template, args.blueprintsDir, state, args.skillsDir, {
              force: forceReplace
            })
          );
          updated.catalog++;
          console.log(
            `  updated catalog blueprint ${name} -> ${verdict.published} (${verdict.commit.slice(0, 7)})`
          );
        } catch (err) {
          failures++;
          if (err.projectedSkills) embeddedSkillNames.push(...err.projectedSkills);
          console.error(`  FAIL catalog blueprint ${name}: ${err.message}`);
        }
      }
      for (const asset of selectedConsole) {
        try {
          await installConsoleAssetAtCommit(asset, consoleDir, state);
          updated.console++;
          console.log(
            `  updated console ${path2.basename(asset.file || asset.url)} -> ${asset.version} (${asset.commit.slice(0, 7)})`
          );
        } catch (err) {
          failures++;
          console.error(`  FAIL console ${path2.basename(asset.file || asset.url)}: ${err.message}`);
        }
      }
      for (const server of selectedMcp) {
        try {
          if (await installMcpAtCommit(server, mcpDir, state)) restartNotices++;
          updated.mcp++;
          const bundleDest = path2.join(mcpDir, `${server.name}.bundle.js`);
          registerMcpAuto({
            bundlePath: bundleDest,
            serverName: server.name,
            targetAgent: args.agent
          });
          console.log(
            `  updated MCP ${server.name} -> ${server.version} (${server.commit.slice(0, 7)})`
          );
        } catch (err) {
          failures++;
          console.error(`  FAIL MCP ${server.name}: ${err.message}`);
        }
      }
      projectSkillsToAgents({
        canonicalSkillsDir: args.skillsDir,
        targetAgent: args.agent,
        scope: args.scope,
        state,
        // A positional filter names blueprint or skill entries; skills embedded in an updated blueprint have
        // their own directory names, so they must be added or they are never projected to the agents.
        skillNames: args.positional.length > 0 ? [...args.positional, ...embeddedSkillNames] : void 0
      });
      reconcileStateWithDisk(state, {
        skillsDir: args.skillsDir,
        blueprintsDir: args.blueprintsDir,
        mcpDir,
        consoleDir
      });
      saveState(args.stateFile, state);
      console.log(
        `
Update pass wrote ${updated.skills} skill(s), ${updated.blueprints} template(s), ${updated.console} console asset(s), ${updated.mcp} MCP server(s), and ${updated.catalog} catalog blueprint(s).`
      );
      if (restartNotices > 0) {
        console.log(
          "See the reload notice above: a client that answers RESTART_REQUIRED needs a restart."
        );
      }
      if (catalogMessage) console.log(catalogMessage);
      if (failures > 0) {
        console.error(`
${failures} item(s) failed to update.`);
        process.exit(1);
      }
    }
    module2.exports = {
      reconcileStateWithDisk,
      cmdUpdate
    };
  }
});

// scripts/lib/skills-commands/sync.js
var require_sync = __commonJS({
  "scripts/lib/skills-commands/sync.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var { copyDirRecursive } = require_atomic_fs();
    var { consentOrAbort } = require_shared();
    var LIB_DIR = require_skills_commands_lib_dir();
    async function cmdSync(args) {
      const localSkillsDir = args.localSkillsDir || path2.resolve(LIB_DIR, "../../skills");
      const direction = args.direction || "local-to-global";
      if (direction !== "local-to-global" && direction !== "global-to-local") {
        throw new Error(
          `Invalid sync direction: ${direction}. Expected local-to-global or global-to-local.`
        );
      }
      const srcDir = direction === "local-to-global" ? localSkillsDir : args.skillsDir;
      const destDir = direction === "local-to-global" ? args.skillsDir : localSkillsDir;
      console.log(`Sync direction: ${direction}`);
      console.log(`Source:      ${srcDir}`);
      console.log(`Destination: ${destDir}
`);
      if (!fs.existsSync(srcDir)) {
        throw new Error(`Source directory does not exist: ${srcDir}`);
      }
      const skillsToSync = fs.readdirSync(localSkillsDir).filter((name) => {
        return fs.statSync(path2.join(localSkillsDir, name)).isDirectory() && !name.startsWith(".");
      });
      const proceed = await consentOrAbort(
        "synchronize skills",
        skillsToSync,
        `This will synchronize the following skills:
${skillsToSync.map((s) => `  - ${s}`).join("\n")}

[a] Proceed with sync
[b] Skip
`,
        args.yes
      );
      if (!proceed) return;
      for (const skill of skillsToSync) {
        const srcSkill = path2.join(srcDir, skill);
        const destSkill = path2.join(destDir, skill);
        if (fs.existsSync(srcSkill)) {
          console.log(`Syncing ${skill}...`);
          copyDirRecursive(srcSkill, destSkill);
        }
      }
      console.log("\nSync completed successfully.");
    }
    module2.exports = {
      cmdSync
    };
  }
});

// scripts/lib/skills-commands/bootstrap.js
var require_bootstrap = __commonJS({
  "scripts/lib/skills-commands/bootstrap.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var fs = require("fs");
    var path2 = require("path");
    var { fetchString } = require_github_client();
    var { parseManifest } = require_yaml_parser();
    var { registerMcpAuto } = require_mcp_config_adapter();
    var {
      DEFAULT_MCP_DIR,
      DEFAULT_CONSOLE_DIR,
      getManifestUrl,
      loadState,
      saveState,
      installSkillAtCommit,
      installBlueprintAtCommit,
      installMcpAtCommit,
      installConsoleAssetAtCommit,
      consentOrAbort
    } = require_shared();
    var { projectSkillsToAgents } = require_projection2();
    async function cmdBootstrap(args) {
      const url = args.manifestUrl || getManifestUrl();
      console.log("=== cogNNitive Bootstrap ===");
      console.log(`Fetching manifest from: ${url}`);
      const manifestRaw = await fetchString(url);
      const manifest = parseManifest(manifestRaw);
      const state = loadState(args.stateFile);
      let installedOrUpdated = 0;
      const mcpDir = args.mcpDir || DEFAULT_MCP_DIR;
      const consoleDir = args.consoleDir || DEFAULT_CONSOLE_DIR;
      fs.mkdirSync(args.skillsDir, { recursive: true });
      fs.mkdirSync(args.blueprintsDir, { recursive: true });
      fs.mkdirSync(mcpDir, { recursive: true });
      fs.mkdirSync(consoleDir, { recursive: true });
      const names = [
        ...manifest.skills.map((s) => `skill:${s.name}`),
        ...manifest.blueprints.map((t) => `template:${t.name}`),
        ...(manifest.consoleAssets || []).map((a) => `console:${path2.basename(a.file || a.url)}`)
      ];
      const proceed = await consentOrAbort(
        "bootstrap cogNNitive ecosystem",
        names,
        `Bootstrapping ${manifest.skills.length} skills, ${manifest.blueprints.length} templates, MCP servers, and console assets.

[a] Bootstrap now (Recommended)
[b] Cancel
`,
        args.yes
      );
      if (!proceed) return;
      console.log(`
Installing/verifying ${manifest.skills.length} skill(s)...`);
      for (const skill of manifest.skills) {
        const entry = state.skills[skill.name];
        const dirPresent = fs.existsSync(path2.join(args.skillsDir, skill.name));
        if (!dirPresent || !entry || entry.commit !== skill.commit) {
          await installSkillAtCommit(skill, args.skillsDir, state);
          installedOrUpdated++;
          console.log(`  \u2713 skill ${skill.name} (${skill.version}) @ ${skill.commit.slice(0, 7)}`);
        } else {
          console.log(`  \u2713 skill ${skill.name} (${skill.version}) up-to-date`);
        }
      }
      console.log(`
Installing/verifying ${manifest.blueprints.length} template(s)...`);
      for (const tmpl of manifest.blueprints) {
        const fileName = tmpl.name.endsWith(".md") ? tmpl.name : `${tmpl.name}.md`;
        const tmplPresent = fs.existsSync(path2.join(args.blueprintsDir, fileName)) || fs.existsSync(path2.join(args.blueprintsDir, tmpl.name));
        const entry = state.blueprints[tmpl.name];
        if (!tmplPresent || !entry || entry.commit !== tmpl.commit) {
          await installBlueprintAtCommit(tmpl, args.blueprintsDir, state, args.skillsDir);
          installedOrUpdated++;
          console.log(`  \u2713 template ${tmpl.name} (${tmpl.version}) @ ${tmpl.commit.slice(0, 7)}`);
        } else {
          console.log(`  \u2713 template ${tmpl.name} (${tmpl.version}) up-to-date`);
        }
      }
      const mcpList = manifest.mcp || [];
      if (mcpList.length > 0) {
        console.log(`
Installing/verifying ${mcpList.length} MCP server(s)...`);
        for (const mcp of mcpList) {
          const bundleDest = path2.join(mcpDir, `${mcp.name}.bundle.js`);
          const entry = state.mcp ? state.mcp[mcp.name] : null;
          if (!fs.existsSync(bundleDest) || !entry || entry.commit !== mcp.commit) {
            await installMcpAtCommit(mcp, mcpDir, state);
            installedOrUpdated++;
            console.log(`  \u2713 bundle ${mcp.name} (${mcp.version}) @ ${mcp.commit.slice(0, 7)}`);
          } else {
            console.log(`  \u2713 bundle ${mcp.name} (${mcp.version}) up-to-date`);
          }
          const mcpRegistrations = registerMcpAuto({
            bundlePath: bundleDest,
            serverName: mcp.name,
            targetAgent: args.agent
          });
          for (const reg of mcpRegistrations) {
            console.log(
              `  \u2713 MCP registered for ${reg.agent}: ${reg.file} (${reg.updated ? "configured" : "already configured"})`
            );
          }
        }
      }
      if (manifest.consoleAssets && manifest.consoleAssets.length > 0) {
        console.log(`
Installing/verifying ${manifest.consoleAssets.length} console asset(s)...`);
        for (const asset of manifest.consoleAssets) {
          const fileName = path2.basename(asset.file || asset.url);
          const dest = path2.join(consoleDir, fileName);
          const entry = state.console ? state.console[fileName] : null;
          if (!fs.existsSync(dest) || !entry || entry.commit !== asset.commit) {
            await installConsoleAssetAtCommit(asset, consoleDir, state);
            installedOrUpdated++;
            console.log(`  \u2713 console ${fileName} (${asset.version}) @ ${asset.commit.slice(0, 7)}`);
          } else {
            console.log(`  \u2713 console ${fileName} (${asset.version}) up-to-date`);
          }
        }
      }
      projectSkillsToAgents({
        canonicalSkillsDir: args.skillsDir,
        targetAgent: args.agent,
        scope: args.scope,
        state
      });
      saveState(args.stateFile, state);
      console.log(
        installedOrUpdated > 0 ? `
Bootstrap completed successfully! Installed/updated ${installedOrUpdated} component(s).` : `
Bootstrap completed successfully! All components already up-to-date.`
      );
      if (manifest.workflows && manifest.workflows.length > 0) {
        console.log(`
Available workflows:`);
        manifest.workflows.forEach((wf, idx) => {
          console.log(`  ${idx + 1}. ${wf.label} (${wf.skill}) \u2014 ${wf.description}`);
        });
      }
    }
    module2.exports = {
      cmdBootstrap
    };
  }
});

// scripts/lib/skills-commands.js
var require_skills_commands = __commonJS({
  "scripts/lib/skills-commands.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var {
      copyDirAtomic,
      replaceDirAtomic,
      extractTarball,
      copyDirRecursive
    } = require_atomic_fs();
    var { fetchString, fetchJson, downloadFile } = require_github_client();
    var { parseManifest } = require_yaml_parser();
    var {
      statusRef,
      fetchCompareSummary,
      printStatusTable,
      cmdStatus,
      unmatchedCatalogStatus
    } = require_status();
    var { cmdInstall } = require_install();
    var {
      cmdInstallExternal,
      buildExternalSkillNotice,
      THIRD_PARTY_SKILL_DOC_URL
    } = require_install_external();
    var {
      cmdInstallBlueprint,
      cmdInstallBlueprintFile,
      cmdInstallBlueprintUrl,
      pinPrefix
    } = require_install_blueprint();
    var { cmdGenerate } = require_generate();
    var { cmdPublish } = require_publish();
    var { cmdFork } = require_fork();
    var { reconcileStateWithDisk, cmdUpdate } = require_update();
    var { cmdSync } = require_sync();
    var { cmdBootstrap } = require_bootstrap();
    var { projectSkillsToAgents } = require_projection2();
    var {
      getManifestUrl,
      DEFAULT_MANIFEST_URL,
      FALLBACK_MANIFEST_URL,
      DEFAULT_SKILLS_DIR,
      DEFAULT_BLUEPRINTS_DIR,
      DEFAULT_MCP_DIR,
      DEFAULT_CONSOLE_DIR,
      DEFAULT_STATE_FILE,
      requestFor,
      emptyState,
      loadState,
      saveState,
      runTar,
      findRepoRoot,
      fetchRepoCommitTarball,
      resetTarballCache,
      installSkillAtCommit,
      installBlueprintAtCommit,
      assertBlueprintCompatibility,
      getEngineVersion,
      installEmbeddedSkills,
      ensureSkillNodeModules,
      recordCliDeliveredSkills,
      readDependsOn,
      validateDependsOn,
      installMcpAtCommit,
      mcpRestartNotice,
      installConsoleAssetAtCommit,
      promptChoice,
      isConsent,
      consentOrAbort,
      loadBlueprintCatalog,
      findCatalogEntry,
      untrackedInstalledBlueprints,
      blueprintInstallCommand,
      DEFAULT_BLUEPRINT_REPO,
      DEFAULT_CATALOG_PATH
    } = require_shared();
    module2.exports = {
      get MANIFEST_URL() {
        return getManifestUrl();
      },
      DEFAULT_MANIFEST_URL,
      FALLBACK_MANIFEST_URL,
      DEFAULT_SKILLS_DIR,
      DEFAULT_BLUEPRINTS_DIR,
      DEFAULT_MCP_DIR,
      DEFAULT_CONSOLE_DIR,
      DEFAULT_STATE_FILE,
      getManifestUrl,
      statusRef,
      requestFor,
      fetchString,
      fetchJson,
      downloadFile,
      parseManifest,
      emptyState,
      loadState,
      saveState,
      runTar,
      extractTarball,
      findRepoRoot,
      copyDirAtomic,
      replaceDirAtomic,
      copyDirRecursive,
      fetchCompareSummary,
      fetchRepoCommitTarball,
      resetTarballCache,
      installSkillAtCommit,
      installBlueprintAtCommit,
      assertBlueprintCompatibility,
      getEngineVersion,
      installEmbeddedSkills,
      ensureSkillNodeModules,
      recordCliDeliveredSkills,
      reconcileStateWithDisk,
      readDependsOn,
      validateDependsOn,
      installMcpAtCommit,
      mcpRestartNotice,
      installConsoleAssetAtCommit,
      projectSkillsToAgents,
      printStatusTable,
      promptChoice,
      isConsent,
      consentOrAbort,
      cmdStatus,
      cmdInstall,
      cmdInstallExternal,
      buildExternalSkillNotice,
      THIRD_PARTY_SKILL_DOC_URL,
      cmdInstallBlueprint,
      cmdInstallBlueprintFile,
      cmdInstallBlueprintUrl,
      cmdGenerate,
      cmdPublish,
      cmdFork,
      pinPrefix,
      loadBlueprintCatalog,
      findCatalogEntry,
      untrackedInstalledBlueprints,
      unmatchedCatalogStatus,
      blueprintInstallCommand,
      DEFAULT_BLUEPRINT_REPO,
      DEFAULT_CATALOG_PATH,
      cmdUpdate,
      cmdSync,
      cmdBootstrap
    };
  }
});

// scripts/lib/cli-args.js
var require_cli_args = __commonJS({
  "scripts/lib/cli-args.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    var VALUE_FLAGS = {
      "--direction": "direction",
      "--agent": "agent",
      "--scope": "scope",
      "--skills-dir": "skillsDir",
      "--blueprints-dir": "blueprintsDir",
      "--mcp-dir": "mcpDir",
      "--console-dir": "consoleDir",
      "--state": "state",
      "--name": "name",
      "--repo": "repo",
      "--path": "path",
      "--commit": "commit",
      "--sha256": "sha256",
      "--blueprint": "blueprint",
      "--blueprint-file": "blueprintFile",
      "--blueprint-url": "blueprintUrl",
      "--domain": "domain",
      "--out": "out",
      "--as": "as",
      // publish: the delivery target and, for a third-party host, the package address.
      "--to": "to",
      "--address": "address"
    };
    var BOOLEAN_FLAGS = {
      "--yes": "yes",
      "-y": "yes",
      "--replace": "replace",
      "--third-party": "thirdParty",
      // Explicit consent to replace a unit whose files differ from its recorded digests.
      "--force": "force",
      // generate: print the archive's paths and write nothing.
      "--list": "list",
      // publish: print what would be delivered and contact nothing.
      "--dry-run": "dryRun",
      "--help": "help",
      "-h": "help"
    };
    function createArgs() {
      return {
        positional: [],
        skillsDir: null,
        blueprintsDir: null,
        mcpDir: null,
        consoleDir: null,
        state: null,
        stateFile: null,
        yes: false,
        // archive installs: replace a unit from another origin; consent to a third-party channel
        replace: false,
        thirdParty: false,
        // install/update: replace a unit whose files differ from its recorded digests
        force: false,
        list: false,
        dryRun: false,
        help: false,
        direction: "local-to-global",
        agent: "auto",
        scope: "global",
        // install-external flags
        name: null,
        repo: null,
        path: null,
        commit: null,
        sha256: null,
        // on-demand catalog install flag
        blueprint: null,
        blueprintFile: null,
        blueprintUrl: null,
        // publish / fork flags
        domain: null,
        out: null,
        as: null,
        to: null,
        address: null
      };
    }
    function parseArgs2(argv) {
      const args = createArgs();
      for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (BOOLEAN_FLAGS[arg]) {
          args[BOOLEAN_FLAGS[arg]] = true;
        } else if (VALUE_FLAGS[arg]) {
          const value = argv[i + 1];
          if (value === void 0 || value.startsWith("--")) {
            throw new Error(`Option ${arg} requires a value`);
          }
          args[VALUE_FLAGS[arg]] = value;
          i++;
        } else if (arg.startsWith("--")) {
          throw new Error(`Unknown option: ${arg}`);
        } else {
          args.positional.push(arg);
        }
      }
      return args;
    }
    var surface = {
      valueFlags: Object.keys(VALUE_FLAGS),
      booleanFlags: Object.keys(BOOLEAN_FLAGS),
      destinations: [...new Set(Object.values(VALUE_FLAGS))].sort(),
      commands: ["bootstrap", "status", "install", "install-external", "update", "sync"]
    };
    module2.exports = { parseArgs: parseArgs2, createArgs, surface, VALUE_FLAGS, BOOLEAN_FLAGS };
  }
});

// scripts/lib/cli-usage.js
var require_cli_usage = __commonJS({
  "scripts/lib/cli-usage.js"(exports2, module2) {
    init_define_NN_ENGINE_FACTS();
    function usage2() {
      console.log(`Usage:
  node scripts/skills-manager.js bootstrap [--scope <global|workspace>] [--agent <auto|all|opencode|claude|antigravity|hermes>] [--yes]
  node scripts/skills-manager.js status    [--skills-dir <dir>] [--blueprints-dir <dir>] [--state <file>]
  node scripts/skills-manager.js install   [--skills-dir <dir>] [--blueprints-dir <dir>] [--state <file>] [--blueprint <name> [--third-party]] [--yes]
  node scripts/skills-manager.js install   (--blueprint-file <zip> | --blueprint-url <url>) [--replace] [--skills-dir <dir>] [--blueprints-dir <dir>] [--state <file>]
  node scripts/skills-manager.js install-external --name <n> --repo <owner/repo> --path <skills/x> --commit <40-hex> [--sha256 <64-hex>] [--skills-dir <dir>] [--state <file>] [--yes]
  node scripts/skills-manager.js update    [item ...] [--skills-dir <dir>] [--blueprints-dir <dir>] [--state <file>] [--yes]
  node scripts/skills-manager.js sync      [--skills-dir <dir>] [--blueprints-dir <dir>] [--direction <local-to-global|global-to-local>] [--yes]
  node scripts/skills-manager.js generate <name> --domain <dir> [--out <dir>] [--list] [--mcp-dir <dir>]
  node scripts/skills-manager.js publish <name> --domain <dir> --to <curated|third-party> [--address <base-url>] [--out <dir>] [--dry-run]
  node scripts/skills-manager.js fork <installed-name> --as <new-name> --domain <dir>

Commands:
  bootstrap Full zero-touch ecosystem setup: skills, blueprints, MCP bundles, and agent registration.
  status    Compare installed commits (state file) against manifest pins.
  install   Install missing skills and blueprints at their pinned commit. \`--blueprint <name>\` installs one optional catalog blueprint on demand.
  install-external  Install a single referenced external skill (third-party) from its upstream repo at a pinned commit, verifying its sha256 tree digest when given.
  update    Update outdated skills and blueprints at their pinned commit.
  sync      Synchronize skill and blueprint files between local repository and global agent directory.
  generate  Package a bluepriNNt the domaiNN owns (specs/bluepriNNts/<name>/, no lock entry) as <slug>_<version>.zip.
            A package ships no samples. It is installed into a throwaway domaiNN, one instance of every
            distributed concept created and check_domain run; only then are the zip and versions.json written.
            On failure nothing is written and the throwaway domaiNN is kept for inspection.
  publish   Deliver the candidate generate wrote; it never builds. Gate: a completed package-domain-as-blueprint
            run under <domain>/runs/ whose package-report digest is the archive's and which recorded a
            passing showcase check (GATE_NOT_PASSED otherwise; no flag skips it). Also refuses NO_CANDIDATE,
            DIGEST_MISMATCH, VERSION_EXISTS and PACKAGE_MISMATCH.
            --to curated: needs gh (GH_UNAVAILABLE otherwise); clones cogNNitive/cogNNitive_blueprints, commits
            the archive, the appended versions.json entry and the extracted tree on publish/<slug>-<version>,
            runs the repository gate, pushes that branch and opens a pull request to main. Never pushes main,
            never merges, never edits catalog.json. A rerun while that pull request is open prints it.
            --to third-party: prints the files to upload and, with --address, the package address.
  fork      Copy an installed (locked) bluepriNNt as an owned one under a new name, edited in place.

Flags:
  --scope <scope>         Installation scope: global (default, ~/.agents/) or workspace (./.agents/)
  --agent <agent>         Target agent for MCP/Skills: auto (default), all, opencode, claude, antigravity, hermes
  --skills-dir <dir>      Skills directory (default: ~/.agents/skills)
  --blueprints-dir <dir>  Blueprints directory (default: ~/.agents/bluepriNNts)
  --mcp-dir <dir>         MCP bundle directory (default: ~/.agents/mcp)
  --console-dir <dir>     Console bundle directory (default: ~/.agents/console)
  --state <file>          State file (default: ~/.agents/bootstrap-state.json)
  --direction <dir>       Sync direction: local-to-global (default) or global-to-local
  --blueprint-file <zip>  Install one package from a local archive, verifying every declared sha256 before writing.
  --blueprint-url <url>   Install one package from a package address (https; http only on localhost): reads <url>/versions.json,
                          installs the highest version whose archive matches its sha256 digest. Not official; no update source.
  --replace               Let an archive install replace a unit installed from another origin (catalog, channel, other address).
  --third-party           Consent to resolving --blueprint <name> through a channel marked third_party (not official).
  --force                 Replace an installed bluepriNNt whose files differ from .blueprint-lock.json.
                          Without it the difference is refused as a possible hand edit.
  --domain <dir>          generate/publish/fork: the domaiNN that owns (generate, publish) or installed (fork) the bluepriNNt.
  --out <dir>             generate/publish: output folder (default: <parent of --domain>/_packages/<slug>/).
  --to <target>           publish: curated (pull request to the curated catalog) or third-party (upload list).
  --address <base-url>    publish --to third-party: the URL the folder will be served from; printed, never probed.
  --dry-run               publish: print the commit and pull request it would produce; clone, push and open nothing.
  --list                  generate: print every path the archive would carry, one per line, and write nothing.
  --as <name>             fork: name of the owned copy.
  --help, -h              Print this banner.
  --yes, -y               Skip the interactive consent prompt.

Where a bluepriNNt comes from:
  The catalog names the release tag of every bluepriNNt it carries. A unit the catalog
  does not carry \u2014 or one whose entry still has no release_tag, because the catalog is
  rewritten at publish time \u2014 is resolved through a CHANNEL: the published directory that
  holds the unit's own blueprint.json and versions.json.
  Sources, in this order: COGNNITIVE_CHANNELS (a path or URL), ~/.agents/channels.json,
  then the built-in official channel
  (https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts).
  A channels file is { "channels": [ { "name", "distribution_url" } ] }. A channel never
  restates a version: the version, tag and commit come from that directory's
  versions.json, and status reports what each installed unit came from.

Consent is mandatory. Without a TTY and without --yes, the script prints
"needs decision: ..." and exits 2 without applying anything.`);
    }
    module2.exports = { usage: usage2 };
  }
});

// scripts/skills-manager.js
init_define_NN_ENGINE_FACTS();
var path = require("path");
var commands = require_skills_commands();
var { parseArgs } = require_cli_args();
var { usage } = require_cli_usage();
async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`skills-manager: ${err.message}`);
    process.exit(1);
  }
  const command = args.positional.shift();
  if (args.help || command === "help") {
    usage();
    return;
  }
  if (!command || ![
    "bootstrap",
    "status",
    "install",
    "install-external",
    "update",
    "sync",
    "generate",
    "publish",
    "fork"
  ].includes(command)) {
    usage();
    process.exit(1);
  }
  const isWorkspaceScope = args.scope === "workspace";
  const defaultSkills = isWorkspaceScope ? "./.agents/skills" : commands.DEFAULT_SKILLS_DIR;
  const defaultBlueprints = isWorkspaceScope ? "./specs/bluepriNNts" : commands.DEFAULT_BLUEPRINTS_DIR;
  const defaultMcp = isWorkspaceScope ? "./.agents/mcp" : commands.DEFAULT_MCP_DIR;
  const defaultConsole = isWorkspaceScope ? "./.agents/console" : commands.DEFAULT_CONSOLE_DIR;
  const defaultState = isWorkspaceScope ? "./.agents/bootstrap-state.json" : commands.DEFAULT_STATE_FILE;
  const resolvedArgs = {
    positional: args.positional,
    skillsDir: path.resolve(args.skillsDir || defaultSkills),
    blueprintsDir: path.resolve(args.blueprintsDir || defaultBlueprints),
    mcpDir: path.resolve(args.mcpDir || defaultMcp),
    consoleDir: path.resolve(args.consoleDir || defaultConsole),
    stateFile: path.resolve(args.state || defaultState),
    yes: args.yes,
    replace: args.replace,
    thirdParty: args.thirdParty,
    force: args.force,
    direction: args.direction,
    agent: args.agent,
    scope: args.scope,
    name: args.name,
    repo: args.repo,
    path: args.path,
    commit: args.commit,
    sha256: args.sha256,
    blueprint: args.blueprint,
    blueprintFile: args.blueprintFile,
    blueprintUrl: args.blueprintUrl,
    domain: args.domain,
    out: args.out,
    as: args.as,
    list: args.list,
    to: args.to,
    address: args.address,
    dryRun: args.dryRun
  };
  try {
    if (command === "bootstrap") await commands.cmdBootstrap(resolvedArgs);
    else if (command === "status") await commands.cmdStatus(resolvedArgs);
    else if (command === "install" && resolvedArgs.blueprintFile)
      await commands.cmdInstallBlueprintFile(resolvedArgs);
    else if (command === "install" && resolvedArgs.blueprintUrl)
      await commands.cmdInstallBlueprintUrl(resolvedArgs);
    else if (command === "install" && resolvedArgs.blueprint)
      await commands.cmdInstallBlueprint(resolvedArgs);
    else if (command === "install") await commands.cmdInstall(resolvedArgs);
    else if (command === "install-external") await commands.cmdInstallExternal(resolvedArgs);
    else if (command === "update") await commands.cmdUpdate(resolvedArgs);
    else if (command === "generate") await commands.cmdGenerate(resolvedArgs);
    else if (command === "publish") await commands.cmdPublish(resolvedArgs);
    else if (command === "fork") await commands.cmdFork(resolvedArgs);
    else await commands.cmdSync(resolvedArgs);
  } catch (err) {
    console.error(`skills-manager: ${err.message}`);
    process.exit(1);
  }
}
module.exports = Object.defineProperties(
  {
    ...commands,
    parseArgs,
    usage,
    main
  },
  {
    MANIFEST_URL: {
      get() {
        return commands.getManifestUrl();
      },
      enumerable: true
    }
  }
);
if (require.main === module) {
  main();
}
