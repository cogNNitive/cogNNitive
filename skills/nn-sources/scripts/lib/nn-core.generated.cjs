/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: iNNfo/packages/nn-core/src/trannsformPrimitives.ts
 * Regenerate: node scripts/build/build-core-mirrors.mjs
 * Drift-guarded by scripts/verify.js (core-mirror --check).
 *
 * Includes third-party code:
 *   - yaml (ISC - Copyright (c) Eemeli Aro <eemeli@gmail.com>)
 */
// @ts-nocheck
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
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
    for (let key of __getOwnPropNames(from))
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

// node_modules/yaml/dist/nodes/identity.js
var require_identity = __commonJS({
  "node_modules/yaml/dist/nodes/identity.js"(exports2) {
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
    exports2.ALIAS = ALIAS;
    exports2.DOC = DOC;
    exports2.MAP = MAP;
    exports2.NODE_TYPE = NODE_TYPE;
    exports2.PAIR = PAIR;
    exports2.SCALAR = SCALAR;
    exports2.SEQ = SEQ;
    exports2.hasAnchor = hasAnchor;
    exports2.isAlias = isAlias;
    exports2.isCollection = isCollection;
    exports2.isDocument = isDocument;
    exports2.isMap = isMap;
    exports2.isNode = isNode;
    exports2.isPair = isPair;
    exports2.isScalar = isScalar;
    exports2.isSeq = isSeq;
  }
});

// node_modules/yaml/dist/visit.js
var require_visit = __commonJS({
  "node_modules/yaml/dist/visit.js"(exports2) {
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
    function visit_(key, node, visitor, path6) {
      const ctrl = callVisitor(key, node, visitor, path6);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path6, ctrl);
        return visit_(key, ctrl, visitor, path6);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path6 = Object.freeze(path6.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = visit_(i, node.items[i], visitor, path6);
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
          path6 = Object.freeze(path6.concat(node));
          const ck = visit_("key", node.key, visitor, path6);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = visit_("value", node.value, visitor, path6);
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
    async function visitAsync_(key, node, visitor, path6) {
      const ctrl = await callVisitor(key, node, visitor, path6);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path6, ctrl);
        return visitAsync_(key, ctrl, visitor, path6);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path6 = Object.freeze(path6.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = await visitAsync_(i, node.items[i], visitor, path6);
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
          path6 = Object.freeze(path6.concat(node));
          const ck = await visitAsync_("key", node.key, visitor, path6);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = await visitAsync_("value", node.value, visitor, path6);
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
    function callVisitor(key, node, visitor, path6) {
      if (typeof visitor === "function")
        return visitor(key, node, path6);
      if (identity.isMap(node))
        return visitor.Map?.(key, node, path6);
      if (identity.isSeq(node))
        return visitor.Seq?.(key, node, path6);
      if (identity.isPair(node))
        return visitor.Pair?.(key, node, path6);
      if (identity.isScalar(node))
        return visitor.Scalar?.(key, node, path6);
      if (identity.isAlias(node))
        return visitor.Alias?.(key, node, path6);
      return void 0;
    }
    function replaceNode(key, path6, node) {
      const parent = path6[path6.length - 1];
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
    exports2.visit = visit;
    exports2.visitAsync = visitAsync;
  }
});

// node_modules/yaml/dist/doc/directives.js
var require_directives = __commonJS({
  "node_modules/yaml/dist/doc/directives.js"(exports2) {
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
    exports2.Directives = Directives;
  }
});

// node_modules/yaml/dist/doc/anchors.js
var require_anchors = __commonJS({
  "node_modules/yaml/dist/doc/anchors.js"(exports2) {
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
    exports2.anchorIsValid = anchorIsValid;
    exports2.anchorNames = anchorNames;
    exports2.createNodeAnchors = createNodeAnchors;
    exports2.findNewAnchor = findNewAnchor;
  }
});

// node_modules/yaml/dist/doc/applyReviver.js
var require_applyReviver = __commonJS({
  "node_modules/yaml/dist/doc/applyReviver.js"(exports2) {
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
    exports2.applyReviver = applyReviver;
  }
});

// node_modules/yaml/dist/nodes/toJS.js
var require_toJS = __commonJS({
  "node_modules/yaml/dist/nodes/toJS.js"(exports2) {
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
    exports2.toJS = toJS;
  }
});

// node_modules/yaml/dist/nodes/Node.js
var require_Node = __commonJS({
  "node_modules/yaml/dist/nodes/Node.js"(exports2) {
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
    exports2.NodeBase = NodeBase;
  }
});

// node_modules/yaml/dist/nodes/Alias.js
var require_Alias = __commonJS({
  "node_modules/yaml/dist/nodes/Alias.js"(exports2) {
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
    exports2.Alias = Alias;
  }
});

// node_modules/yaml/dist/nodes/Scalar.js
var require_Scalar = __commonJS({
  "node_modules/yaml/dist/nodes/Scalar.js"(exports2) {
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
    exports2.Scalar = Scalar;
    exports2.isScalarValue = isScalarValue;
  }
});

// node_modules/yaml/dist/doc/createNode.js
var require_createNode = __commonJS({
  "node_modules/yaml/dist/doc/createNode.js"(exports2) {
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
    exports2.createNode = createNode;
  }
});

// node_modules/yaml/dist/nodes/Collection.js
var require_Collection = __commonJS({
  "node_modules/yaml/dist/nodes/Collection.js"(exports2) {
    "use strict";
    var createNode = require_createNode();
    var identity = require_identity();
    var Node = require_Node();
    function collectionFromPath(schema, path6, value) {
      let v = value;
      for (let i = path6.length - 1; i >= 0; --i) {
        const k = path6[i];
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
    var isEmptyPath = (path6) => path6 == null || typeof path6 === "object" && !!path6[Symbol.iterator]().next().done;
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
      addIn(path6, value) {
        if (isEmptyPath(path6))
          this.add(value);
        else {
          const [key, ...rest] = path6;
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
      deleteIn(path6) {
        const [key, ...rest] = path6;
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
      getIn(path6, keepScalar) {
        const [key, ...rest] = path6;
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
      hasIn(path6) {
        const [key, ...rest] = path6;
        if (rest.length === 0)
          return this.has(key);
        const node = this.get(key, true);
        return identity.isCollection(node) ? node.hasIn(rest) : false;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path6, value) {
        const [key, ...rest] = path6;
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
    exports2.Collection = Collection;
    exports2.collectionFromPath = collectionFromPath;
    exports2.isEmptyPath = isEmptyPath;
  }
});

// node_modules/yaml/dist/stringify/stringifyComment.js
var require_stringifyComment = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyComment.js"(exports2) {
    "use strict";
    var stringifyComment = (str2) => str2.replace(/^(?!$)(?: $)?/gm, "#");
    function indentComment(comment, indent) {
      if (/^\n+$/.test(comment))
        return comment.substring(1);
      return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
    }
    var lineComment = (str2, indent, comment) => str2.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str2.endsWith(" ") ? "" : " ") + comment;
    exports2.indentComment = indentComment;
    exports2.lineComment = lineComment;
    exports2.stringifyComment = stringifyComment;
  }
});

// node_modules/yaml/dist/stringify/foldFlowLines.js
var require_foldFlowLines = __commonJS({
  "node_modules/yaml/dist/stringify/foldFlowLines.js"(exports2) {
    "use strict";
    var FOLD_FLOW = "flow";
    var FOLD_BLOCK = "block";
    var FOLD_QUOTED = "quoted";
    function foldFlowLines(text2, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
      if (!lineWidth || lineWidth < 0)
        return text2;
      if (lineWidth < minContentWidth)
        minContentWidth = 0;
      const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
      if (text2.length <= endStep)
        return text2;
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
        i = consumeMoreIndentedLines(text2, i, indent.length);
        if (i !== -1)
          end = i + endStep;
      }
      for (let ch; ch = text2[i += 1]; ) {
        if (mode === FOLD_QUOTED && ch === "\\") {
          escStart = i;
          switch (text2[i + 1]) {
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
            i = consumeMoreIndentedLines(text2, i, indent.length);
          end = i + indent.length + endStep;
          split = void 0;
        } else {
          if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
            const next = text2[i + 1];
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
                ch = text2[i += 1];
                overflow = true;
              }
              const j = i > escEnd + 1 ? i - 2 : escStart - 1;
              if (escapedFolds[j])
                return text2;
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
        return text2;
      if (onFold)
        onFold();
      let res = text2.slice(0, folds[0]);
      for (let i2 = 0; i2 < folds.length; ++i2) {
        const fold = folds[i2];
        const end2 = folds[i2 + 1] || text2.length;
        if (fold === 0)
          res = `
${indent}${text2.slice(0, end2)}`;
        else {
          if (mode === FOLD_QUOTED && escapedFolds[fold])
            res += `${text2[fold]}\\`;
          res += `
${indent}${text2.slice(fold + 1, end2)}`;
        }
      }
      return res;
    }
    function consumeMoreIndentedLines(text2, i, indent) {
      let end = i;
      let start = i + 1;
      let ch = text2[start];
      while (ch === " " || ch === "	") {
        if (i < start + indent) {
          ch = text2[++i];
        } else {
          do {
            ch = text2[++i];
          } while (ch && ch !== "\n");
          end = i;
          start = i + 1;
          ch = text2[start];
        }
      }
      return end;
    }
    exports2.FOLD_BLOCK = FOLD_BLOCK;
    exports2.FOLD_FLOW = FOLD_FLOW;
    exports2.FOLD_QUOTED = FOLD_QUOTED;
    exports2.foldFlowLines = foldFlowLines;
  }
});

// node_modules/yaml/dist/stringify/stringifyString.js
var require_stringifyString = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyString.js"(exports2) {
    "use strict";
    var Scalar = require_Scalar();
    var foldFlowLines = require_foldFlowLines();
    var getFoldOptions = (ctx, isBlock) => ({
      indentAtStart: isBlock ? ctx.indent.length : ctx.indentAtStart,
      lineWidth: ctx.options.lineWidth,
      minContentWidth: ctx.options.minContentWidth
    });
    var containsDocumentMarker = (str2) => /^(%|---|\.\.\.)/m.test(str2);
    function lineLengthOverLimit(str2, lineWidth, indentLength) {
      if (!lineWidth || lineWidth < 0)
        return false;
      const limit = lineWidth - indentLength;
      const strLen = str2.length;
      if (strLen <= limit)
        return false;
      for (let i = 0, start = 0; i < strLen; ++i) {
        if (str2[i] === "\n") {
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
      let str2 = "";
      let start = 0;
      for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
        if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
          str2 += json.slice(start, i) + "\\ ";
          i += 1;
          start = i;
          ch = "\\";
        }
        if (ch === "\\")
          switch (json[i + 1]) {
            case "u":
              {
                str2 += json.slice(start, i);
                const code = json.substr(i + 2, 4);
                switch (code) {
                  case "0000":
                    str2 += "\\0";
                    break;
                  case "0007":
                    str2 += "\\a";
                    break;
                  case "000b":
                    str2 += "\\v";
                    break;
                  case "001b":
                    str2 += "\\e";
                    break;
                  case "0085":
                    str2 += "\\N";
                    break;
                  case "00a0":
                    str2 += "\\_";
                    break;
                  case "2028":
                    str2 += "\\L";
                    break;
                  case "2029":
                    str2 += "\\P";
                    break;
                  default:
                    if (code.substr(0, 2) === "00")
                      str2 += "\\x" + code.substr(2);
                    else
                      str2 += json.substr(i, 6);
                }
                i += 5;
                start = i + 1;
              }
              break;
            case "n":
              if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
                i += 1;
              } else {
                str2 += json.slice(start, i) + "\n\n";
                while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                  str2 += "\n";
                  i += 2;
                }
                str2 += indent;
                if (json[i + 2] === " ")
                  str2 += "\\";
                i += 1;
                start = i + 1;
              }
              break;
            default:
              i += 1;
          }
      }
      str2 = start ? str2 + json.slice(start) : json;
      return implicitKey ? str2 : foldFlowLines.foldFlowLines(str2, indent, foldFlowLines.FOLD_QUOTED, getFoldOptions(ctx, false));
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
      const str2 = value.replace(/\n+/g, `$&
${indent}`);
      if (actualString) {
        const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str2);
        const { compat, tags } = ctx.doc.schema;
        if (tags.some(test) || compat?.some(test))
          return quotedString(value, ctx);
      }
      return implicitKey ? str2 : foldFlowLines.foldFlowLines(str2, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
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
    exports2.stringifyString = stringifyString;
  }
});

// node_modules/yaml/dist/stringify/stringify.js
var require_stringify = __commonJS({
  "node_modules/yaml/dist/stringify/stringify.js"(exports2) {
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
      const str2 = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : identity.isScalar(node) ? stringifyString.stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
      if (!props)
        return str2;
      return identity.isScalar(node) || str2[0] === "{" || str2[0] === "[" ? `${props} ${str2}` : `${props}
${ctx.indent}${str2}`;
    }
    exports2.createStringifyContext = createStringifyContext;
    exports2.stringify = stringify;
  }
});

// node_modules/yaml/dist/stringify/stringifyPair.js
var require_stringifyPair = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyPair.js"(exports2) {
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
      let str2 = stringify.stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
      if (!explicitKey && !ctx.inFlow && str2.length > 1024) {
        if (simpleKeys)
          throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
        explicitKey = true;
      }
      if (ctx.inFlow) {
        if (allNullValues || value == null) {
          if (keyCommentDone && onComment)
            onComment();
          return str2 === "" ? "?" : explicitKey ? `? ${str2}` : str2;
        }
      } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
        str2 = `? ${str2}`;
        if (keyComment && !keyCommentDone) {
          str2 += stringifyComment.lineComment(str2, ctx.indent, commentString(keyComment));
        } else if (chompKeep && onChompKeep)
          onChompKeep();
        return str2;
      }
      if (keyCommentDone)
        keyComment = null;
      if (explicitKey) {
        if (keyComment)
          str2 += stringifyComment.lineComment(str2, ctx.indent, commentString(keyComment));
        str2 = `? ${str2}
${indent}:`;
      } else {
        str2 = `${str2}:`;
        if (keyComment)
          str2 += stringifyComment.lineComment(str2, ctx.indent, commentString(keyComment));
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
        ctx.indentAtStart = str2.length + 1;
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
      str2 += ws + valueStr;
      if (ctx.inFlow) {
        if (valueCommentDone && onComment)
          onComment();
      } else if (valueComment && !valueCommentDone) {
        str2 += stringifyComment.lineComment(str2, ctx.indent, commentString(valueComment));
      } else if (chompKeep && onChompKeep) {
        onChompKeep();
      }
      return str2;
    }
    exports2.stringifyPair = stringifyPair;
  }
});

// node_modules/yaml/dist/log.js
var require_log = __commonJS({
  "node_modules/yaml/dist/log.js"(exports2) {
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
    exports2.debug = debug;
    exports2.warn = warn;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/merge.js
var require_merge = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/merge.js"(exports2) {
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
    exports2.addMergeToJSMap = addMergeToJSMap;
    exports2.isMergeKey = isMergeKey;
    exports2.merge = merge;
  }
});

// node_modules/yaml/dist/nodes/addPairToJSMap.js
var require_addPairToJSMap = __commonJS({
  "node_modules/yaml/dist/nodes/addPairToJSMap.js"(exports2) {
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
    exports2.addPairToJSMap = addPairToJSMap;
  }
});

// node_modules/yaml/dist/nodes/Pair.js
var require_Pair = __commonJS({
  "node_modules/yaml/dist/nodes/Pair.js"(exports2) {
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
    exports2.Pair = Pair;
    exports2.createPair = createPair;
  }
});

// node_modules/yaml/dist/stringify/stringifyCollection.js
var require_stringifyCollection = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyCollection.js"(exports2) {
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
        let str3 = stringify.stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
        if (comment2)
          str3 += stringifyComment.lineComment(str3, itemIndent, commentString(comment2));
        if (chompKeep && comment2)
          chompKeep = false;
        lines.push(blockItemPrefix + str3);
      }
      let str2;
      if (lines.length === 0) {
        str2 = flowChars.start + flowChars.end;
      } else {
        str2 = lines[0];
        for (let i = 1; i < lines.length; ++i) {
          const line = lines[i];
          str2 += line ? `
${indent}${line}` : "\n";
        }
      }
      if (comment) {
        str2 += "\n" + stringifyComment.indentComment(commentString(comment), indent);
        if (onComment)
          onComment();
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str2;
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
        let str2 = stringify.stringify(item, itemCtx, () => comment = null);
        reqNewline || (reqNewline = lines.length > linesAtValue || str2.includes("\n"));
        if (i < items.length - 1) {
          str2 += ",";
        } else if (ctx.options.trailingComma) {
          if (ctx.options.lineWidth > 0) {
            reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str2.length + 2) > ctx.options.lineWidth);
          }
          if (reqNewline) {
            str2 += ",";
          }
        }
        if (comment)
          str2 += stringifyComment.lineComment(str2, itemIndent, commentString(comment));
        lines.push(str2);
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
          let str2 = start;
          for (const line of lines)
            str2 += line ? `
${indentStep}${indent}${line}` : "\n";
          return `${str2}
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
    exports2.stringifyCollection = stringifyCollection;
  }
});

// node_modules/yaml/dist/nodes/YAMLMap.js
var require_YAMLMap = __commonJS({
  "node_modules/yaml/dist/nodes/YAMLMap.js"(exports2) {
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
    exports2.YAMLMap = YAMLMap;
    exports2.findPair = findPair;
  }
});

// node_modules/yaml/dist/schema/common/map.js
var require_map = __commonJS({
  "node_modules/yaml/dist/schema/common/map.js"(exports2) {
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
    exports2.map = map;
  }
});

// node_modules/yaml/dist/nodes/YAMLSeq.js
var require_YAMLSeq = __commonJS({
  "node_modules/yaml/dist/nodes/YAMLSeq.js"(exports2) {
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
    exports2.YAMLSeq = YAMLSeq;
  }
});

// node_modules/yaml/dist/schema/common/seq.js
var require_seq = __commonJS({
  "node_modules/yaml/dist/schema/common/seq.js"(exports2) {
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
    exports2.seq = seq;
  }
});

// node_modules/yaml/dist/schema/common/string.js
var require_string = __commonJS({
  "node_modules/yaml/dist/schema/common/string.js"(exports2) {
    "use strict";
    var stringifyString = require_stringifyString();
    var string = {
      identify: (value) => typeof value === "string",
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: (str2) => str2,
      stringify(item, ctx, onComment, onChompKeep) {
        ctx = Object.assign({ actualString: true }, ctx);
        return stringifyString.stringifyString(item, ctx, onComment, onChompKeep);
      }
    };
    exports2.string = string;
  }
});

// node_modules/yaml/dist/schema/common/null.js
var require_null = __commonJS({
  "node_modules/yaml/dist/schema/common/null.js"(exports2) {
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
    exports2.nullTag = nullTag;
  }
});

// node_modules/yaml/dist/schema/core/bool.js
var require_bool = __commonJS({
  "node_modules/yaml/dist/schema/core/bool.js"(exports2) {
    "use strict";
    var Scalar = require_Scalar();
    var boolTag = {
      identify: (value) => typeof value === "boolean",
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
      resolve: (str2) => new Scalar.Scalar(str2[0] === "t" || str2[0] === "T"),
      stringify({ source, value }, ctx) {
        if (source && boolTag.test.test(source)) {
          const sv = source[0] === "t" || source[0] === "T";
          if (value === sv)
            return source;
        }
        return value ? ctx.options.trueStr : ctx.options.falseStr;
      }
    };
    exports2.boolTag = boolTag;
  }
});

// node_modules/yaml/dist/stringify/stringifyNumber.js
var require_stringifyNumber = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyNumber.js"(exports2) {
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
    exports2.stringifyNumber = stringifyNumber;
  }
});

// node_modules/yaml/dist/schema/core/float.js
var require_float = __commonJS({
  "node_modules/yaml/dist/schema/core/float.js"(exports2) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: (str2) => str2.slice(-3).toLowerCase() === "nan" ? NaN : str2[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
      resolve: (str2) => parseFloat(str2),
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
      resolve(str2) {
        const node = new Scalar.Scalar(parseFloat(str2));
        const dot = str2.indexOf(".");
        if (dot !== -1 && str2[str2.length - 1] === "0")
          node.minFractionDigits = str2.length - dot - 1;
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports2.float = float;
    exports2.floatExp = floatExp;
    exports2.floatNaN = floatNaN;
  }
});

// node_modules/yaml/dist/schema/core/int.js
var require_int = __commonJS({
  "node_modules/yaml/dist/schema/core/int.js"(exports2) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
    var intResolve = (str2, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str2) : parseInt(str2.substring(offset), radix);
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
      resolve: (str2, _onError, opt) => intResolve(str2, 2, 8, opt),
      stringify: (node) => intStringify(node, 8, "0o")
    };
    var int = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9]+$/,
      resolve: (str2, _onError, opt) => intResolve(str2, 0, 10, opt),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: (value) => intIdentify(value) && value >= 0,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^0x[0-9a-fA-F]+$/,
      resolve: (str2, _onError, opt) => intResolve(str2, 2, 16, opt),
      stringify: (node) => intStringify(node, 16, "0x")
    };
    exports2.int = int;
    exports2.intHex = intHex;
    exports2.intOct = intOct;
  }
});

// node_modules/yaml/dist/schema/core/schema.js
var require_schema = __commonJS({
  "node_modules/yaml/dist/schema/core/schema.js"(exports2) {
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
    exports2.schema = schema;
  }
});

// node_modules/yaml/dist/schema/json/schema.js
var require_schema2 = __commonJS({
  "node_modules/yaml/dist/schema/json/schema.js"(exports2) {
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
        resolve: (str2) => str2,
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
        resolve: (str2) => str2 === "true",
        stringify: stringifyJSON
      },
      {
        identify: intIdentify,
        default: true,
        tag: "tag:yaml.org,2002:int",
        test: /^-?(?:0|[1-9][0-9]*)$/,
        resolve: (str2, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str2) : parseInt(str2, 10),
        stringify: ({ value }) => intIdentify(value) ? value.toString() : JSON.stringify(value)
      },
      {
        identify: (value) => typeof value === "number",
        default: true,
        tag: "tag:yaml.org,2002:float",
        test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
        resolve: (str2) => parseFloat(str2),
        stringify: stringifyJSON
      }
    ];
    var jsonError = {
      default: true,
      tag: "",
      test: /^/,
      resolve(str2, onError) {
        onError(`Unresolved plain scalar ${JSON.stringify(str2)}`);
        return str2;
      }
    };
    var schema = [map.map, seq.seq].concat(jsonScalars, jsonError);
    exports2.schema = schema;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/binary.js
var require_binary = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/binary.js"(exports2) {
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
          const str2 = atob(src.replace(/[\n\r]/g, ""));
          const buffer = new Uint8Array(str2.length);
          for (let i = 0; i < str2.length; ++i)
            buffer[i] = str2.charCodeAt(i);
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
        let str2;
        if (typeof node_buffer.Buffer === "function") {
          str2 = buf instanceof node_buffer.Buffer ? buf.toString("base64") : node_buffer.Buffer.from(buf.buffer).toString("base64");
        } else if (typeof btoa === "function") {
          let s = "";
          for (let i = 0; i < buf.length; ++i)
            s += String.fromCharCode(buf[i]);
          str2 = btoa(s);
        } else {
          throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
        }
        type ?? (type = Scalar.Scalar.BLOCK_LITERAL);
        if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
          const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
          const n = Math.ceil(str2.length / lineWidth);
          const lines = new Array(n);
          for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
            lines[i] = str2.substr(o, lineWidth);
          }
          str2 = lines.join(type === Scalar.Scalar.BLOCK_LITERAL ? "\n" : " ");
        }
        return stringifyString.stringifyString({ comment, type, value: str2 }, ctx, onComment, onChompKeep);
      }
    };
    exports2.binary = binary;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/pairs.js
var require_pairs = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/pairs.js"(exports2) {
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
    exports2.createPairs = createPairs;
    exports2.pairs = pairs;
    exports2.resolvePairs = resolvePairs;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/omap.js
var require_omap = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/omap.js"(exports2) {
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
    exports2.YAMLOMap = YAMLOMap;
    exports2.omap = omap;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/bool.js
var require_bool2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/bool.js"(exports2) {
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
    exports2.falseTag = falseTag;
    exports2.trueTag = trueTag;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/float.js
var require_float2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/float.js"(exports2) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: (str2) => str2.slice(-3).toLowerCase() === "nan" ? NaN : str2[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
      resolve: (str2) => parseFloat(str2.replace(/_/g, "")),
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
      resolve(str2) {
        const node = new Scalar.Scalar(parseFloat(str2.replace(/_/g, "")));
        const dot = str2.indexOf(".");
        if (dot !== -1) {
          const f = str2.substring(dot + 1).replace(/_/g, "");
          if (f[f.length - 1] === "0")
            node.minFractionDigits = f.length;
        }
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports2.float = float;
    exports2.floatExp = floatExp;
    exports2.floatNaN = floatNaN;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/int.js
var require_int2 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/int.js"(exports2) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
    function intResolve(str2, offset, radix, { intAsBigInt }) {
      const sign = str2[0];
      if (sign === "-" || sign === "+")
        offset += 1;
      str2 = str2.substring(offset).replace(/_/g, "");
      if (intAsBigInt) {
        switch (radix) {
          case 2:
            str2 = `0b${str2}`;
            break;
          case 8:
            str2 = `0o${str2}`;
            break;
          case 16:
            str2 = `0x${str2}`;
            break;
        }
        const n2 = BigInt(str2);
        return sign === "-" ? BigInt(-1) * n2 : n2;
      }
      const n = parseInt(str2, radix);
      return sign === "-" ? -1 * n : n;
    }
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value)) {
        const str2 = value.toString(radix);
        return value < 0 ? "-" + prefix + str2.substr(1) : prefix + str2;
      }
      return stringifyNumber.stringifyNumber(node);
    }
    var intBin = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "BIN",
      test: /^[-+]?0b[0-1_]+$/,
      resolve: (str2, _onError, opt) => intResolve(str2, 2, 2, opt),
      stringify: (node) => intStringify(node, 2, "0b")
    };
    var intOct = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^[-+]?0[0-7_]+$/,
      resolve: (str2, _onError, opt) => intResolve(str2, 1, 8, opt),
      stringify: (node) => intStringify(node, 8, "0")
    };
    var int = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9][0-9_]*$/,
      resolve: (str2, _onError, opt) => intResolve(str2, 0, 10, opt),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^[-+]?0x[0-9a-fA-F_]+$/,
      resolve: (str2, _onError, opt) => intResolve(str2, 2, 16, opt),
      stringify: (node) => intStringify(node, 16, "0x")
    };
    exports2.int = int;
    exports2.intBin = intBin;
    exports2.intHex = intHex;
    exports2.intOct = intOct;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/set.js
var require_set = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/set.js"(exports2) {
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
    exports2.YAMLSet = YAMLSet;
    exports2.set = set;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/timestamp.js
var require_timestamp = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/timestamp.js"(exports2) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    function parseSexagesimal(str2, asBigInt) {
      const sign = str2[0];
      const parts = sign === "-" || sign === "+" ? str2.substring(1) : str2;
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
      resolve: (str2, _onError, { intAsBigInt }) => parseSexagesimal(str2, intAsBigInt),
      stringify: stringifySexagesimal
    };
    var floatTime = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
      resolve: (str2) => parseSexagesimal(str2, false),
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
      resolve(str2) {
        const match = str2.match(timestamp.test);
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
    exports2.floatTime = floatTime;
    exports2.intTime = intTime;
    exports2.timestamp = timestamp;
  }
});

// node_modules/yaml/dist/schema/yaml-1.1/schema.js
var require_schema3 = __commonJS({
  "node_modules/yaml/dist/schema/yaml-1.1/schema.js"(exports2) {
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
    exports2.schema = schema;
  }
});

// node_modules/yaml/dist/schema/tags.js
var require_tags = __commonJS({
  "node_modules/yaml/dist/schema/tags.js"(exports2) {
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
    exports2.coreKnownTags = coreKnownTags;
    exports2.getTags = getTags;
  }
});

// node_modules/yaml/dist/schema/Schema.js
var require_Schema = __commonJS({
  "node_modules/yaml/dist/schema/Schema.js"(exports2) {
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
    exports2.Schema = Schema;
  }
});

// node_modules/yaml/dist/stringify/stringifyDocument.js
var require_stringifyDocument = __commonJS({
  "node_modules/yaml/dist/stringify/stringifyDocument.js"(exports2) {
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
    exports2.stringifyDocument = stringifyDocument;
  }
});

// node_modules/yaml/dist/doc/Document.js
var require_Document = __commonJS({
  "node_modules/yaml/dist/doc/Document.js"(exports2) {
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
      addIn(path6, value) {
        if (assertCollection(this.contents))
          this.contents.addIn(path6, value);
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
      deleteIn(path6) {
        if (Collection.isEmptyPath(path6)) {
          if (this.contents == null)
            return false;
          this.contents = null;
          return true;
        }
        return assertCollection(this.contents) ? this.contents.deleteIn(path6) : false;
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
      getIn(path6, keepScalar) {
        if (Collection.isEmptyPath(path6))
          return !keepScalar && identity.isScalar(this.contents) ? this.contents.value : this.contents;
        return identity.isCollection(this.contents) ? this.contents.getIn(path6, keepScalar) : void 0;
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
      hasIn(path6) {
        if (Collection.isEmptyPath(path6))
          return this.contents !== void 0;
        return identity.isCollection(this.contents) ? this.contents.hasIn(path6) : false;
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
      setIn(path6, value) {
        if (Collection.isEmptyPath(path6)) {
          this.contents = value;
        } else if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, Array.from(path6), value);
        } else if (assertCollection(this.contents)) {
          this.contents.setIn(path6, value);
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
    exports2.Document = Document;
  }
});

// node_modules/yaml/dist/errors.js
var require_errors = __commonJS({
  "node_modules/yaml/dist/errors.js"(exports2) {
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
    exports2.YAMLError = YAMLError;
    exports2.YAMLParseError = YAMLParseError;
    exports2.YAMLWarning = YAMLWarning;
    exports2.prettifyError = prettifyError;
  }
});

// node_modules/yaml/dist/compose/resolve-props.js
var require_resolve_props = __commonJS({
  "node_modules/yaml/dist/compose/resolve-props.js"(exports2) {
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
    exports2.resolveProps = resolveProps;
  }
});

// node_modules/yaml/dist/compose/util-contains-newline.js
var require_util_contains_newline = __commonJS({
  "node_modules/yaml/dist/compose/util-contains-newline.js"(exports2) {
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
    exports2.containsNewline = containsNewline;
  }
});

// node_modules/yaml/dist/compose/util-flow-indent-check.js
var require_util_flow_indent_check = __commonJS({
  "node_modules/yaml/dist/compose/util-flow-indent-check.js"(exports2) {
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
    exports2.flowIndentCheck = flowIndentCheck;
  }
});

// node_modules/yaml/dist/compose/util-map-includes.js
var require_util_map_includes = __commonJS({
  "node_modules/yaml/dist/compose/util-map-includes.js"(exports2) {
    "use strict";
    var identity = require_identity();
    function mapIncludes(ctx, items, search) {
      const { uniqueKeys } = ctx.options;
      if (uniqueKeys === false)
        return false;
      const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || identity.isScalar(a) && identity.isScalar(b) && a.value === b.value;
      return items.some((pair) => isEqual(pair.key, search));
    }
    exports2.mapIncludes = mapIncludes;
  }
});

// node_modules/yaml/dist/compose/resolve-block-map.js
var require_resolve_block_map = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-map.js"(exports2) {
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
    exports2.resolveBlockMap = resolveBlockMap;
  }
});

// node_modules/yaml/dist/compose/resolve-block-seq.js
var require_resolve_block_seq = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-seq.js"(exports2) {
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
    exports2.resolveBlockSeq = resolveBlockSeq;
  }
});

// node_modules/yaml/dist/compose/resolve-end.js
var require_resolve_end = __commonJS({
  "node_modules/yaml/dist/compose/resolve-end.js"(exports2) {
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
    exports2.resolveEnd = resolveEnd;
  }
});

// node_modules/yaml/dist/compose/resolve-flow-collection.js
var require_resolve_flow_collection = __commonJS({
  "node_modules/yaml/dist/compose/resolve-flow-collection.js"(exports2) {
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
    exports2.resolveFlowCollection = resolveFlowCollection;
  }
});

// node_modules/yaml/dist/compose/compose-collection.js
var require_compose_collection = __commonJS({
  "node_modules/yaml/dist/compose/compose-collection.js"(exports2) {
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
    exports2.composeCollection = composeCollection;
  }
});

// node_modules/yaml/dist/compose/resolve-block-scalar.js
var require_resolve_block_scalar = __commonJS({
  "node_modules/yaml/dist/compose/resolve-block-scalar.js"(exports2) {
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
    exports2.resolveBlockScalar = resolveBlockScalar;
  }
});

// node_modules/yaml/dist/compose/resolve-flow-scalar.js
var require_resolve_flow_scalar = __commonJS({
  "node_modules/yaml/dist/compose/resolve-flow-scalar.js"(exports2) {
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
    exports2.resolveFlowScalar = resolveFlowScalar;
  }
});

// node_modules/yaml/dist/compose/compose-scalar.js
var require_compose_scalar = __commonJS({
  "node_modules/yaml/dist/compose/compose-scalar.js"(exports2) {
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
    exports2.composeScalar = composeScalar;
  }
});

// node_modules/yaml/dist/compose/util-empty-scalar-position.js
var require_util_empty_scalar_position = __commonJS({
  "node_modules/yaml/dist/compose/util-empty-scalar-position.js"(exports2) {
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
    exports2.emptyScalarPosition = emptyScalarPosition;
  }
});

// node_modules/yaml/dist/compose/compose-node.js
var require_compose_node = __commonJS({
  "node_modules/yaml/dist/compose/compose-node.js"(exports2) {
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
    exports2.composeEmptyNode = composeEmptyNode;
    exports2.composeNode = composeNode;
  }
});

// node_modules/yaml/dist/compose/compose-doc.js
var require_compose_doc = __commonJS({
  "node_modules/yaml/dist/compose/compose-doc.js"(exports2) {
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
    exports2.composeDoc = composeDoc;
  }
});

// node_modules/yaml/dist/compose/composer.js
var require_composer = __commonJS({
  "node_modules/yaml/dist/compose/composer.js"(exports2) {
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
    exports2.Composer = Composer;
  }
});

// node_modules/yaml/dist/parse/cst-scalar.js
var require_cst_scalar = __commonJS({
  "node_modules/yaml/dist/parse/cst-scalar.js"(exports2) {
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
    exports2.createScalarToken = createScalarToken;
    exports2.resolveAsScalar = resolveAsScalar;
    exports2.setScalarValue = setScalarValue;
  }
});

// node_modules/yaml/dist/parse/cst-stringify.js
var require_cst_stringify = __commonJS({
  "node_modules/yaml/dist/parse/cst-stringify.js"(exports2) {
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
    exports2.stringify = stringify;
  }
});

// node_modules/yaml/dist/parse/cst-visit.js
var require_cst_visit = __commonJS({
  "node_modules/yaml/dist/parse/cst-visit.js"(exports2) {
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
    visit.itemAtPath = (cst, path6) => {
      let item = cst;
      for (const [field, index] of path6) {
        const tok = item?.[field];
        if (tok && "items" in tok) {
          item = tok.items[index];
        } else
          return void 0;
      }
      return item;
    };
    visit.parentCollection = (cst, path6) => {
      const parent = visit.itemAtPath(cst, path6.slice(0, -1));
      const field = path6[path6.length - 1][0];
      const coll = parent?.[field];
      if (coll && "items" in coll)
        return coll;
      throw new Error("Parent collection not found");
    };
    function _visit(path6, item, visitor) {
      let ctrl = visitor(item, path6);
      if (typeof ctrl === "symbol")
        return ctrl;
      for (const field of ["key", "value"]) {
        const token = item[field];
        if (token && "items" in token) {
          for (let i = 0; i < token.items.length; ++i) {
            const ci = _visit(Object.freeze(path6.concat([[field, i]])), token.items[i], visitor);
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
            ctrl = ctrl(item, path6);
        }
      }
      return typeof ctrl === "function" ? ctrl(item, path6) : ctrl;
    }
    exports2.visit = visit;
  }
});

// node_modules/yaml/dist/parse/cst.js
var require_cst = __commonJS({
  "node_modules/yaml/dist/parse/cst.js"(exports2) {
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
    exports2.createScalarToken = cstScalar.createScalarToken;
    exports2.resolveAsScalar = cstScalar.resolveAsScalar;
    exports2.setScalarValue = cstScalar.setScalarValue;
    exports2.stringify = cstStringify.stringify;
    exports2.visit = cstVisit.visit;
    exports2.BOM = BOM;
    exports2.DOCUMENT = DOCUMENT;
    exports2.FLOW_END = FLOW_END;
    exports2.SCALAR = SCALAR;
    exports2.isCollection = isCollection;
    exports2.isScalar = isScalar;
    exports2.prettyToken = prettyToken;
    exports2.tokenType = tokenType;
  }
});

// node_modules/yaml/dist/parse/lexer.js
var require_lexer = __commonJS({
  "node_modules/yaml/dist/parse/lexer.js"(exports2) {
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
    exports2.Lexer = Lexer;
  }
});

// node_modules/yaml/dist/parse/line-counter.js
var require_line_counter = __commonJS({
  "node_modules/yaml/dist/parse/line-counter.js"(exports2) {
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
    exports2.LineCounter = LineCounter;
  }
});

// node_modules/yaml/dist/parse/parser.js
var require_parser = __commonJS({
  "node_modules/yaml/dist/parse/parser.js"(exports2) {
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
              const fs3 = this.flowScalar(this.type);
              if (atNextItem || it.value) {
                map.items.push({ start, key: fs3, sep: [] });
                this.onKeyLine = true;
              } else if (it.sep) {
                this.stack.push(fs3);
              } else {
                Object.assign(it, { key: fs3, sep: [] });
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
              const fs3 = this.flowScalar(this.type);
              if (!it || it.value)
                fc.items.push({ start: [], key: fs3, sep: [] });
              else if (it.sep)
                this.stack.push(fs3);
              else
                Object.assign(it, { key: fs3, sep: [] });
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
    exports2.Parser = Parser;
  }
});

// node_modules/yaml/dist/public-api.js
var require_public_api = __commonJS({
  "node_modules/yaml/dist/public-api.js"(exports2) {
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
    exports2.parse = parse;
    exports2.parseAllDocuments = parseAllDocuments;
    exports2.parseDocument = parseDocument;
    exports2.stringify = stringify;
  }
});

// node_modules/yaml/dist/index.js
var require_dist = __commonJS({
  "node_modules/yaml/dist/index.js"(exports2) {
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
    exports2.Composer = composer.Composer;
    exports2.Document = Document.Document;
    exports2.Schema = Schema.Schema;
    exports2.YAMLError = errors.YAMLError;
    exports2.YAMLParseError = errors.YAMLParseError;
    exports2.YAMLWarning = errors.YAMLWarning;
    exports2.Alias = Alias.Alias;
    exports2.isAlias = identity.isAlias;
    exports2.isCollection = identity.isCollection;
    exports2.isDocument = identity.isDocument;
    exports2.isMap = identity.isMap;
    exports2.isNode = identity.isNode;
    exports2.isPair = identity.isPair;
    exports2.isScalar = identity.isScalar;
    exports2.isSeq = identity.isSeq;
    exports2.Pair = Pair.Pair;
    exports2.Scalar = Scalar.Scalar;
    exports2.YAMLMap = YAMLMap.YAMLMap;
    exports2.YAMLSeq = YAMLSeq.YAMLSeq;
    exports2.CST = cst;
    exports2.Lexer = lexer.Lexer;
    exports2.LineCounter = lineCounter.LineCounter;
    exports2.Parser = parser.Parser;
    exports2.parse = publicApi.parse;
    exports2.parseAllDocuments = publicApi.parseAllDocuments;
    exports2.parseDocument = publicApi.parseDocument;
    exports2.stringify = publicApi.stringify;
    exports2.visit = visit.visit;
    exports2.visitAsync = visit.visitAsync;
  }
});

// iNNfo/packages/nn-core/src/trannsformPrimitives.ts
var trannsformPrimitives_exports = {};
__export(trannsformPrimitives_exports, {
  ENTRYPOINT_FILENAME: () => ENTRYPOINT_FILENAME,
  IGNORED_DIRECTORIES: () => IGNORED_DIRECTORIES,
  SIDECAR_BLUEPRINT: () => SIDECAR_BLUEPRINT,
  SIDECAR_SPEC_URL: () => SIDECAR_SPEC_URL,
  SOURCES_CATALOG_FILE: () => SOURCES_CATALOG_FILE,
  SPEC_FILENAME: () => SPEC_FILENAME,
  TEXT_NATIVE_FORMATS: () => TEXT_NATIVE_FORMATS,
  WriteOnceError: () => WriteOnceError,
  applyGc: () => applyGc,
  blueprintNameOf: () => blueprintNameOf,
  buildChangeLog: () => buildChangeLog,
  buildSidecar: () => buildSidecar,
  canonicalModelId: () => canonicalModelId,
  changesetStampOf: () => changesetStampOf,
  checkInstanceName: () => checkInstanceName,
  checkNameInvariant: () => checkNameInvariant,
  checkPathBudget: () => checkPathBudget,
  cognitivize: () => cognitivize,
  collectFamilies: () => collectFamilies,
  compareMembers: () => compareMembers,
  coreBlueprintKey: () => coreBlueprintKey,
  createFsSourceResolver: () => createFsSourceResolver,
  displayStem: () => displayStem,
  ensureNNFilename: () => ensureNNFilename,
  evidenceCitationSites: () => evidenceCitationSites,
  extractDeclaredCitations: () => extractDeclaredCitations,
  extractFileCitations: () => extractFileCitations,
  extractHeadings: () => extractHeadings,
  familyOf: () => familyOf,
  formatAddress: () => formatAddress,
  formatMemberName: () => formatMemberName,
  formatNNName: () => formatNNName,
  formatUtcStamp: () => formatUtcStamp,
  headingSlugParts: () => headingSlugParts,
  importRaw: () => importRaw,
  instanceFileName: () => instanceFileName,
  isAddressError: () => isAddressError,
  isBackupDir: () => isBackupDir,
  isConsoleModel: () => isConsoleModel,
  isExcludedPath: () => isExcludedPath,
  isJsonPointer: () => isJsonPointer,
  isModelCandidate: () => isModelCandidate,
  isNNName: () => isNNName,
  isOsShellFile: () => isOsShellFile,
  isProcedureDocument: () => isProcedureDocument,
  isRegenerableView: () => isRegenerableView,
  isSidecarName: () => isSidecarName,
  isUnderRootSources: () => isUnderRootSources,
  isWorkspaceNoise: () => isWorkspaceNoise,
  latestOfFamily: () => latestOfFamily,
  nextStamp: () => nextStamp,
  normalizeName: () => normalizeName,
  osShellFileNames: () => osShellFileNames,
  parentSpecNameOf: () => parentSpecNameOf,
  parseAddress: () => parseAddress,
  parseCitation: () => parseCitation,
  parseCitationResult: () => parseCitationResult,
  parseName: () => parseName,
  parseSidecarFrontmatter: () => parseSidecarFrontmatter,
  planGc: () => planGc,
  procedureIdInScope: () => procedureIdInScope,
  procedureIdOf: () => procedureIdOf,
  projectLineage: () => projectLineage,
  rawPathOfSidecar: () => rawPathOfSidecar,
  readLineageSnapshot: () => readLineageSnapshot,
  readSidecarSha256: () => readSidecarSha256,
  readSynchronizations: () => readSynchronizations,
  refreshSynchronization: () => refreshSynchronization,
  removeOrphanMirrors: () => removeOrphanMirrors,
  resolveJsonPointer: () => resolveJsonPointer,
  roleOf: () => roleOf,
  serializeKnowledgeUnitRef: () => serializeKnowledgeUnitRef,
  sha256Hex: () => sha256Hex,
  sidecarPathOf: () => sidecarPathOf,
  slugifyHeading: () => slugifyHeading,
  slugifyUnitHeading: () => slugifyUnitHeading,
  validateCitations: () => validateCitations,
  versionSkew: () => versionSkew,
  writeOnce: () => writeOnce
});
module.exports = __toCommonJS(trannsformPrimitives_exports);

// iNNfo/packages/nn-core/src/parser/slug.ts
function nfc(text2) {
  return text2.normalize("NFC");
}
function stripCombiningMarks(text2) {
  return text2.normalize("NFD").replace(/[̀-ͯ]/g, "");
}
function slugify(name) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
}

// iNNfo/packages/nn-core/src/assertNever.ts
function assertNever(value, context = "value") {
  throw new Error(`Unhandled ${context}: ${JSON.stringify(value)}`);
}

// iNNfo/packages/nn-core/src/jsonPointer.ts
var POINTER_RE = /^(?:\/(?:[^~/]|~[01])*)*$/;
var ARRAY_INDEX_RE = /^(?:0|[1-9]\d*)$/;
function isJsonPointer(pointer) {
  return POINTER_RE.test(pointer);
}
var unescapeToken = (token) => token.replace(/~1/g, "/").replace(/~0/g, "~");
function resolveJsonPointer(content, pointer) {
  let current;
  try {
    current = JSON.parse(content);
  } catch {
    return { ok: false, reason: "invalid-json" };
  }
  if (!isJsonPointer(pointer)) return { ok: false, reason: "unknown-pointer" };
  if (pointer === "") return { ok: true, value: current };
  for (const raw of pointer.slice(1).split("/")) {
    const token = unescapeToken(raw);
    if (Array.isArray(current)) {
      if (!ARRAY_INDEX_RE.test(token) || Number(token) >= current.length) {
        return { ok: false, reason: "unknown-pointer" };
      }
      current = current[Number(token)];
    } else if (current !== null && typeof current === "object" && Object.hasOwn(current, token)) {
      current = current[token];
    } else {
      return { ok: false, reason: "unknown-pointer" };
    }
  }
  return { ok: true, value: current };
}

// iNNfo/packages/nn-core/src/schema/nature.ts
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

// iNNfo/packages/nn-core/src/naming/contract.ts
var ENTRYPOINT_FILENAME = "domaiNN_NN.md";
var SPEC_FILENAME = "spec_NN.md";
var SIDECAR_BLUEPRINT = "sidecar";
var NN_SUFFIX_RE = /_NN\.md$/i;
var SIDECAR_PATH_RE = /^(.*\.[^./\\]+)_sidecar_NN\.md$/i;
var STAMP_SUFFIX_RE = /^(.+)_(\d{8}T\d{6}Z)(?:-(\d+))?$/;
var CHANGESET_STEM_SUFFIX_RE = /^(.+)_(\d{8}T\d{6}Z(?:[0-9a-f]{8})?(?:-\d+)?)$/;
var CHANGESET_STAMP_RE = /^(\d{8}T\d{6}Z)/;
var CHANGESET_SEQ_RE = /-(\d+)$/;
function baseOf(path6) {
  const i = Math.max(path6.lastIndexOf("/"), path6.lastIndexOf("\\"));
  return i < 0 ? path6 : path6.slice(i + 1);
}
function parseName(basename6) {
  if (NN_SUFFIX_RE.test(basename6)) {
    const stem2 = basename6.replace(NN_SUFFIX_RE, "");
    const sidecar = SIDECAR_PATH_RE.exec(basename6);
    return sidecar ? { kind: "nn", basename: basename6, stem: stem2, sidecarOf: sidecar[1] } : { kind: "nn", basename: basename6, stem: stem2 };
  }
  const dot = basename6.lastIndexOf(".");
  const hasExt = dot > 0;
  const stem = hasExt ? basename6.slice(0, dot) : basename6;
  const ext = hasExt ? basename6.slice(dot + 1) : "";
  const m = STAMP_SUFFIX_RE.exec(stem);
  if (!m) return { kind: "file", basename: basename6, key: stem, ext };
  return {
    kind: "file",
    basename: basename6,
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
function checkInstanceName(path6, folderSlug, blueprint) {
  const expected = instanceFileName(folderSlug, blueprint);
  return baseOf(path6).toLowerCase() === expected.toLowerCase() ? null : { expected };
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
function displayStem(basename6) {
  if (NN_SUFFIX_RE.test(basename6)) return basename6.replace(NN_SUFFIX_RE, "");
  return basename6.replace(/\.md$/i, "");
}
var BLUEPRINT_SCOPE_PREFIX = "bluepriNNt:";
function procedureIdOf(basename6) {
  return displayStem(baseOf(basename6)).replace(/_procedures$/i, "").toLowerCase().replace(/_/g, "-");
}
function procedureIdInScope(basename6, scope) {
  const id = procedureIdOf(basename6);
  return id === "usage" && scope.startsWith(BLUEPRINT_SCOPE_PREFIX) ? `${scope.slice(BLUEPRINT_SCOPE_PREFIX.length)}-usage` : id;
}
var IGNORED_DIRECTORIES = /* @__PURE__ */ new Set(["backups", "archive", "specs"]);
function coreBlueprintKey(parentSpecName) {
  return (parentSpecName ?? "").trim().toLowerCase().split("_")[0];
}
function segmentsOf(path6) {
  return path6.replace(/\\/g, "/").split("/").filter((s) => s && s !== ".");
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
function isExcludedPath(path6) {
  const segs = segmentsOf(path6);
  if (segs.length > 0 && IGNORED_DIRECTORIES.has(segs[0])) return true;
  return hasHiddenSegment(path6);
}
function hasHiddenSegment(path6) {
  return segmentsOf(path6).some(
    (s) => s === "archive" || s === "staging" || s.startsWith(".") && s !== ".."
  );
}
function isRegenerableView(path6) {
  const normalized = String(path6 ?? "").replace(/\\/g, "/").toLowerCase();
  if (!normalized) return false;
  const segs = normalized.split("/").filter((seg) => seg.length > 0);
  if (segs[0] !== "artifacts") return false;
  if (segs.length >= 3 && segs[1].endsWith("_console")) return true;
  return segs.length === 2 && /^impact_audit_report.*\.md$/.test(segs[1]);
}
function familyOf(path6) {
  const normalized = path6.replace(/\\/g, "/");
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
function isUnderRootSources(path6) {
  return segmentsOf(path6)[0]?.toLowerCase() === "sources";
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
function checkNameInvariant(path6, bp) {
  const base = baseOf(path6);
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

// iNNfo/packages/nn-core/src/address/grammar.ts
var HEAD = "[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*";
var SLUG = "[\\p{Ll}\\p{Lo}\\p{N}]+(?:-+[\\p{Ll}\\p{Lo}\\p{N}]+)*";
var FIELD = "[\\p{L}\\p{N}]+(?:[-_][\\p{L}\\p{N}]+)*";
var CONCEPT = "[\\p{L}\\p{N}]+(?:(?:[ _]|-+)[\\p{L}\\p{N}]+)*";
var HEAD_RE = new RegExp(`^${HEAD}$`);
var SLUG_RE = new RegExp(`^${SLUG}$`, "u");
var FIELD_RE = new RegExp(`^${FIELD}$`, "u");
var CONCEPT_RE = new RegExp(`^${CONCEPT}$`, "u");
var RESERVED_HEAD = "specs";
var BODY_MARKER = "#body";
var CONCEPT_PREFIX = "concept:";
var MATRIX_PREFIX = "matrix:";

// iNNfo/packages/nn-core/src/address/parse.ts
var GRAMMAR_HINT = "use `<hierarchical-id>@<slug>` (for example `series-a/episode-1@scene-1`)";
var URL_RE = /^[a-z][a-z0-9+.-]*:\/\//i;
var WINDOWS_ABSOLUTE_RE = /^[a-zA-Z]:[/\\]/;
var LINE_ANCHOR_RE = /[#@]L\d+(-L\d+)?$/i;
var SOURCE_EXTENSION_RE = /\.(md|csv|json)$/i;
var CHANGES_STEM_RE = /_changes$/i;
function malformed(segment, expected, removed) {
  const shown = segment === "" ? "an empty segment" : `\`${segment}\``;
  const error = {
    kind: "error",
    code: "ADDRESS_MALFORMED",
    segment,
    message: `Malformed address: ${shown} is not ${expected}; ${GRAMMAR_HINT}.`
  };
  return removed ? { ...error, removed } : error;
}
function removedForm(raw, form, shape) {
  return {
    kind: "error",
    code: "ADDRESS_MALFORMED",
    segment: raw,
    removed: form,
    message: `The ${form} \`${shape}\` is removed and is never resolved by title; ${GRAMMAR_HINT}.`
  };
}
function parseSourceClass(path6, raw) {
  const base = path6.slice(path6.lastIndexOf("/") + 1);
  const parsed = parseName(base);
  const sourcePrefix = path6.startsWith("sources/");
  if (!sourcePrefix && parsed.kind === "nn" && parsed.sidecarOf === void 0) {
    const isChangeset = CHANGES_STEM_RE.test(parsed.stem);
    const role = roleOf({ path: base, parentSpecName: isChangeset ? "changes" : void 0 });
    if (role === "changeset") {
      return {
        kind: "error",
        code: "NN_DOCUMENT_CITED_BY_HEADING",
        segment: raw,
        message: `A changeset is not cited by heading (\`@## NN Change: <id>\` is removed); address a change by its model id and slug, ${GRAMMAR_HINT}.`
      };
    }
    if (role === "knowledge") {
      return {
        kind: "error",
        code: "MODEL_CITED_BY_PATH",
        segment: path6,
        message: `A model is not cited by file path (\`${path6}\`); ${GRAMMAR_HINT}.`
      };
    }
  }
  return { kind: "source", raw };
}
function parseModelId(part) {
  const segments = part.split("/");
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    if (i === 0) {
      if (!HEAD_RE.test(segment)) return malformed(segment, "a valid model-id head");
    } else if (!SLUG_RE.test(segment)) {
      return malformed(segment, "a lowercase slug");
    }
  }
  return part;
}
function parseUnit(rest) {
  const parts = rest.split("&");
  const [head, second, third, ...extra] = parts;
  if (extra.length > 0) return malformed(rest, "a unit with at most three parts");
  if (head.startsWith(CONCEPT_PREFIX)) {
    const concept = head.slice(CONCEPT_PREFIX.length);
    if (!CONCEPT_RE.test(concept)) return malformed(head, "a concept name");
    if (third !== void 0) return malformed(rest, "a concept unit with at most one field");
    if (second === void 0) return { kind: "concept", concept };
    if (!FIELD_RE.test(second)) return malformed(second, "a field name");
    return { kind: "concept", concept, field: second };
  }
  if (head.startsWith(MATRIX_PREFIX)) {
    const matrix = head.slice(MATRIX_PREFIX.length);
    if (!SLUG_RE.test(matrix)) return malformed(head, "a matrix slug");
    if (second !== void 0) return malformed(rest, "a matrix unit with no sub-unit");
    return { kind: "matrix", matrix };
  }
  if (!SLUG_RE.test(head)) return malformed(head, "a lowercase slug");
  if (second === void 0) return { kind: "element", slug: head };
  if (third !== void 0) {
    for (const segment of [second, third]) {
      if (!SLUG_RE.test(segment)) return malformed(segment, "a lowercase slug");
    }
    return { kind: "cell", matrix: head, row: second, col: third };
  }
  if (second === BODY_MARKER) return { kind: "body", slug: head };
  if (!FIELD_RE.test(second)) return malformed(second, "a field name");
  return { kind: "element", slug: head, field: second };
}
function parseBlueprint(modelPart, rest) {
  const family = modelPart.slice(RESERVED_HEAD.length + 1);
  if (!HEAD_RE.test(family)) return malformed(family, "a blueprint family");
  if (rest === null) return { kind: "blueprint", family, unit: null };
  const unit = parseUnit(rest);
  if ("code" in unit) return unit;
  if (unit.kind !== "concept" && unit.kind !== "matrix") {
    return malformed(rest, "a `concept:` or `matrix:` unit of a blueprint");
  }
  return { kind: "blueprint", family, unit };
}
function parseAddress(input) {
  const raw = String(input ?? "").trim();
  if (raw === "") return malformed("", "a value");
  if (raw.startsWith("[[") || raw.endsWith("]]")) {
    return raw.includes("::") ? removedForm(raw, "title-qualified reference", "[[Title :: Name]]") : removedForm(raw, "wikilink reference", "[[Name]]");
  }
  if (raw.includes(" :: "))
    return removedForm(raw, "title-qualified reference", "[[Title :: Name]]");
  if (URL_RE.test(raw) || raw.startsWith("/") || raw.startsWith("\\") || WINDOWS_ABSOLUTE_RE.test(raw)) {
    return malformed(raw, "a model address (URLs and absolute paths are not addresses)");
  }
  if (LINE_ANCHOR_RE.test(raw))
    return malformed(raw, "a model address (line anchors are not addresses)");
  const at = raw.indexOf("@");
  const modelPart = at === -1 ? raw : raw.slice(0, at);
  const rest = at === -1 ? null : raw.slice(at + 1);
  if (modelPart.includes("\\"))
    return malformed(modelPart, "a model id (path separators are not allowed)");
  if (modelPart.split("/").includes("..")) return malformed("..", "a model-id segment");
  if (SOURCE_EXTENSION_RE.test(modelPart)) return parseSourceClass(modelPart, raw);
  if (modelPart === RESERVED_HEAD) {
    return malformed(modelPart, "a model id (`specs` is reserved for blueprint addresses)");
  }
  if (modelPart.startsWith(`${RESERVED_HEAD}/`)) return parseBlueprint(modelPart, rest);
  if (modelPart === "") {
    if (rest === null || rest === "") return malformed("", "a unit after `@`");
    const unit2 = parseUnit(rest);
    return "code" in unit2 ? unit2 : { kind: "unit", model: null, unit: unit2 };
  }
  const model = parseModelId(modelPart);
  if (typeof model !== "string") return model;
  if (rest === null) return { kind: "model", model };
  if (rest === "") return malformed("", "a unit after `@`");
  const unit = parseUnit(rest);
  return "code" in unit ? unit : { kind: "unit", model, unit };
}

// iNNfo/packages/nn-core/src/address/format.ts
function check(value, pattern, what) {
  if (!pattern.test(value)) throw new TypeError(`formatAddress: \`${value}\` is not ${what}`);
  return value;
}
function formatModel(model) {
  return model.split("/").map(
    (segment, i) => i === 0 ? check(segment, HEAD_RE, "a valid model-id head") : check(segment, SLUG_RE, "a lowercase slug")
  ).join("/");
}
function withField(base, field) {
  return field === void 0 ? base : `${base}&${check(field, FIELD_RE, "a field name")}`;
}
function formatUnit(unit) {
  switch (unit.kind) {
    case "element":
      return withField(check(unit.slug, SLUG_RE, "a lowercase slug"), unit.field);
    case "body":
      return `${check(unit.slug, SLUG_RE, "a lowercase slug")}&${BODY_MARKER}`;
    case "cell":
      return [unit.matrix, unit.row, unit.col].map((s) => check(s, SLUG_RE, "a lowercase slug")).join("&");
    case "concept":
      return withField(
        `${CONCEPT_PREFIX}${check(unit.concept, CONCEPT_RE, "a concept name")}`,
        unit.field
      );
    case "matrix":
      return `${MATRIX_PREFIX}${check(unit.matrix, SLUG_RE, "a lowercase slug")}`;
  }
}
function formatAddress(address) {
  switch (address.kind) {
    case "model":
      return formatModel(address.model);
    case "unit":
      return `${address.model === null ? "" : formatModel(address.model)}@${formatUnit(address.unit)}`;
    case "blueprint": {
      const base = `${RESERVED_HEAD}/${check(address.family, HEAD_RE, "a blueprint family")}`;
      return address.unit === null ? base : `${base}@${formatUnit(address.unit)}`;
    }
    case "source":
      return address.raw;
  }
}

// iNNfo/packages/nn-core/src/address/index.ts
function isAddressError(value) {
  return value.kind === "error";
}

// iNNfo/packages/nn-core/src/sync/address.ts
var SYNC_DIR = "sources/sync";
function parseMirrorAddress(raw) {
  const value = String(raw ?? "").trim();
  const at = value.indexOf("@");
  if (at === -1) return null;
  const location = value.slice(0, at);
  if (location.includes("\\") || !location.startsWith(`${SYNC_DIR}/`)) return null;
  const segments = location.slice(SYNC_DIR.length + 1).split("/");
  if (segments.length < 2) return null;
  if (segments.some((s) => s === "" || s === "." || s === "..")) return null;
  const path6 = segments.slice(1).join("/");
  if (!isNNName(path6) || !/\.md$/i.test(path6)) return null;
  const unit = parseUnit(value.slice(at + 1));
  if ("code" in unit) return null;
  if (unit.kind !== "element" && unit.kind !== "body") return null;
  return { alias: segments[0], path: path6, unit };
}

// iNNfo/packages/nn-core/src/sourceRef.ts
var SLUG2 = "[a-z0-9]+(?:-[a-z0-9]+)*";
var RETIRED_PREFIX_RE = /^(?:sources\/(?:nn|original|export)|export|models)\//;
var SOURCE_FILE_RE = /\.(md|csv|json)$/i;
var RAW_AREA_RE = /^sources\//;
var REMOVED_PATH_FORMS = /* @__PURE__ */ new Set(["MODEL_CITED_BY_PATH", "NN_DOCUMENT_CITED_BY_HEADING"]);
function malformedCitation(raw) {
  return {
    kind: "error",
    code: "ADDRESS_MALFORMED",
    segment: raw,
    message: `Malformed citation \`${raw}\`; use \`<path>@<unit>\` for a raw file or \`<hierarchical-id>@<slug>\` for a kNNowledge unit.`
  };
}
function removedPathForm(pathAndUnit) {
  const at = pathAndUnit.indexOf("@");
  const pathOnly = at === -1 ? pathAndUnit : pathAndUnit.slice(0, at);
  const forward = pathOnly.split(/[/\\]/).join("/");
  if (!SOURCE_FILE_RE.test(forward) || RETIRED_PREFIX_RE.test(forward)) return null;
  const classified = parseAddress(at === -1 ? forward : forward + pathAndUnit.slice(at));
  return isAddressError(classified) && REMOVED_PATH_FORMS.has(classified.code) ? classified : null;
}
function parseSourceRef(input) {
  if (!input || typeof input !== "string") return null;
  const clean = input.trim();
  if (/#L\d+(-L\d+)?$/i.test(clean)) return null;
  if (/^src-\d+/i.test(clean)) return null;
  const legacy = clean.match(new RegExp(`^([^#:]+?)(?:#(${SLUG2}))?$`));
  if (!legacy) return null;
  const resolved = resolveUnitPath(legacy[1]);
  if (!resolved) return null;
  return {
    filePath: resolved.filePath,
    fileName: basename(resolved.filePath),
    slug: legacy[2] || void 0,
    kind: resolved.kind,
    raw: clean
  };
}
function parseCitation(input) {
  if (!input || typeof input !== "string") return null;
  const clean = input.trim();
  if (!clean) return null;
  if (/[#@]L\d+(-L\d+)?$/i.test(clean)) return null;
  if (/^src-\d+/i.test(clean)) return null;
  if (clean.includes("@")) {
    return parseKnowledgeUnitRef(clean);
  }
  if (clean.includes("#")) {
    const ref = parseSourceRef(clean);
    if (ref && ref.slug) {
      return { ...ref, legacyHash: true };
    }
    return null;
  }
  const resolved = resolveUnitPath(clean);
  if (!resolved) return null;
  return {
    filePath: resolved.filePath,
    fileName: basename(resolved.filePath),
    kind: resolved.kind,
    raw: clean
  };
}
function parseCitationResult(input) {
  const citation = parseCitation(input);
  if (citation) return { ok: true, citation };
  const raw = typeof input === "string" ? input.trim() : "";
  return { ok: false, error: removedPathForm(raw) ?? malformedCitation(raw) };
}
function basename(p) {
  return p.split(/[/\\]/).pop() || p;
}
function cleanSourceItem(v) {
  if (v === void 0 || v === null) return "";
  let s = String(v).trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2 || s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    s = s.slice(1, -1).trim();
  }
  return s.replace(/\\,/g, ",").trim();
}
function parseBracketedSourceList(inner) {
  const tokens = [];
  let cur = "";
  let inQuote = null;
  let escaped = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escaped) {
      if (ch === ",") {
        cur += ",";
      } else if (ch === inQuote) {
        cur += ch;
      } else if (ch === "\\") {
        cur += "\\";
      } else {
        cur += "\\" + ch;
      }
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (inQuote) {
      if (ch === inQuote) {
        inQuote = null;
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === ",") {
      const cleaned2 = cleanSourceItem(cur);
      if (cleaned2) tokens.push(cleaned2);
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (escaped) {
    cur += "\\";
  }
  const cleaned = cleanSourceItem(cur);
  if (cleaned) tokens.push(cleaned);
  return tokens;
}
function splitSourceFieldValue(value) {
  if (Array.isArray(value)) {
    const out = [];
    for (const v of value) {
      const cleaned2 = cleanSourceItem(v);
      if (cleaned2) out.push(cleaned2);
    }
    return out;
  }
  const s = typeof value === "string" ? value.trim() : String(value ?? "").trim();
  if (!s) return [];
  if (s.startsWith("[")) {
    const inner = s.endsWith("]") ? s.slice(1, -1) : s.slice(1);
    if (s.endsWith("]") || s.includes(",")) {
      return parseBracketedSourceList(inner);
    }
  }
  const cleaned = cleanSourceItem(s);
  return cleaned ? [cleaned] : [];
}
function levenshteinDistance(a, b) {
  const an = a.length;
  const bn = b.length;
  if (an === 0) return bn;
  if (bn === 0) return an;
  const matrix = Array.from({ length: bn + 1 }, () => new Array(an + 1).fill(0));
  for (let i = 0; i <= an; i++) matrix[0][i] = i;
  for (let j = 0; j <= bn; j++) matrix[j][0] = j;
  for (let j = 1; j <= bn; j++) {
    for (let i = 1; i <= an; i++) {
      const cost = a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1;
      matrix[j][i] = Math.min(
        matrix[j - 1][i] + 1,
        matrix[j][i - 1] + 1,
        matrix[j - 1][i - 1] + cost
      );
    }
  }
  return matrix[bn][an];
}
function slugifyHeading(text2) {
  const stripped = nfc(text2).replace(/^\s*#{1,6}\s*/, "").replace(/[*_`]/g, "");
  return stripped.split(/(?<=[\p{L}\p{N}])--(?=[\p{L}\p{N}])/gu).map(slugifyFlat).join("--");
}
function slugifyFlat(part) {
  const transliterated = stripCombiningMarks(part);
  const dashed = transliterated.trim().toLowerCase().replace(/\s+/g, "-");
  const filtered = dashed.replace(/[^\p{L}\p{N}-]+/gu, "");
  return filtered.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
}
function extractHeadings(markdown) {
  const lines = markdown.split("\n");
  const seen = /* @__PURE__ */ new Map();
  const headings = [];
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^(#{1,6})\s+(.+?)\s*$/);
    if (!match) continue;
    const level = match[1].length;
    const text2 = match[2].replace(/[*_`]/g, "").trim();
    const { concept, element, slug: baseSlug } = headingSlugParts(text2);
    const occurrence = seen.get(baseSlug) ?? 0;
    seen.set(baseSlug, occurrence + 1);
    const slug = occurrence === 0 ? baseSlug : `${baseSlug}-${occurrence}`;
    headings.push({ level, text: text2, slug, line: i, concept, element });
  }
  return headings;
}
function resolveHeadingSection(markdown, slug) {
  const headings = extractHeadings(markdown);
  const index = headings.findIndex((h) => h.slug === slug);
  if (index === -1) return null;
  const heading = headings[index];
  const lines = markdown.split("\n");
  let endLine = lines.length;
  for (let j = index + 1; j < headings.length; j++) {
    if (headings[j].level <= heading.level) {
      endLine = headings[j].line;
      break;
    }
  }
  return { heading, startLine: heading.line, endLine };
}
function headingSlugParts(text2) {
  const clean = text2.trim();
  const boundary = clean.indexOf(":");
  if (boundary > 0) {
    const concept = clean.slice(0, boundary).trim();
    const element = clean.slice(boundary + 1).trim();
    if (concept && element) {
      return {
        slug: `${slugifyHeading(concept)}--${slugifyHeading(element)}`,
        concept,
        element
      };
    }
  }
  return { slug: slugifyHeading(clean) };
}
function slugifyUnitHeading(level, text2) {
  const clean = text2.trim();
  const { slug } = headingSlugParts(clean);
  const clamped = Math.min(6, Math.max(1, Math.floor(level) || 1));
  return { level: clamped, text: clean, slug };
}
function normalizeName(name) {
  return nfc(name).trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_\-\p{L}\p{N}]+/gu, "");
}
function resolveUnitPathResult(rawPath) {
  const trimmed = rawPath.trim();
  const fail = () => ({ ok: false, error: malformedCitation(trimmed) });
  const at = trimmed.indexOf("@");
  const pathOnly = at === -1 ? trimmed : trimmed.slice(0, at);
  if (!pathOnly || /^https?:\/\//i.test(pathOnly)) return fail();
  const segments = pathOnly.split(/[/\\]/);
  if (segments.some((s) => s === "..")) return fail();
  const forward = segments.join("/");
  if (!SOURCE_FILE_RE.test(forward)) {
    if (RAW_AREA_RE.test(forward)) return fail();
    const address = parseAddress(pathOnly);
    if (isAddressError(address)) return { ok: false, error: address };
    return address.kind === "model" ? { ok: true, value: { filePath: pathOnly, kind: "model" } } : fail();
  }
  if (/^[a-zA-Z]:[/\\]/.test(pathOnly) || pathOnly.startsWith("/")) return fail();
  const removed = removedPathForm(trimmed);
  if (removed) return { ok: false, error: removed };
  return {
    ok: true,
    value: {
      filePath: forward,
      kind: roleOf({ path: forward }) === "knowledge" ? "model" : "source"
    }
  };
}
function resolveUnitPath(rawPath) {
  const result = resolveUnitPathResult(rawPath);
  return result.ok ? result.value : null;
}
function parseMirrorElementRef(clean, at) {
  const mirror = parseMirrorAddress(clean);
  if (!mirror) return null;
  if (mirror.unit.kind !== "element" && mirror.unit.kind !== "body") return null;
  const location = clean.slice(0, at);
  const base = {
    filePath: location,
    fileName: basename(location),
    kind: "model",
    raw: clean,
    slug: mirror.unit.slug,
    unit: { kind: "element", slug: mirror.unit.slug }
  };
  if (mirror.unit.kind === "body") return { ...base, subunits: ["#body"] };
  return { ...base, subunits: mirror.unit.field === void 0 ? [] : [mirror.unit.field] };
}
function parseModelUnitRef(raw) {
  if (RAW_AREA_RE.test(raw)) return null;
  const address = parseAddress(raw);
  if (isAddressError(address) || address.kind !== "unit" || address.model === null) return null;
  const { model, unit } = address;
  const base = { filePath: model, fileName: basename(model), kind: "model", raw };
  switch (unit.kind) {
    case "element":
      return {
        ...base,
        slug: unit.slug,
        unit: { kind: "element", slug: unit.slug },
        subunits: unit.field === void 0 ? [] : [unit.field]
      };
    case "body":
      return {
        ...base,
        slug: unit.slug,
        unit: { kind: "element", slug: unit.slug },
        subunits: ["#body"]
      };
    case "cell":
      return {
        ...base,
        slug: unit.matrix,
        unit: { kind: "matrix", matrixSlug: unit.matrix, rowSlug: unit.row, colSlug: unit.col },
        subunits: [unit.row, unit.col]
      };
    case "matrix":
      return {
        ...base,
        slug: unit.matrix,
        unit: { kind: "matrix", matrixSlug: unit.matrix },
        subunits: []
      };
    case "concept": {
      const slug = slugifyHeading(unit.concept);
      return {
        ...base,
        slug,
        unit: { kind: "header", level: 1, text: slug, slug },
        subunits: unit.field === void 0 ? [] : [unit.field]
      };
    }
    default:
      return assertNever(unit, "address unit kind");
  }
}
function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch (err) {
    return null;
  }
}
var HEADER_UNIT = /^(#{1,6})\s*(.+?)\s*$/;
function parsePointerRef(resolved, rawPointer, raw) {
  if (rawPointer.includes("&")) return null;
  const pointer = decodeSegment(rawPointer);
  if (pointer === null || !isJsonPointer(pointer)) return null;
  return {
    filePath: resolved.filePath,
    fileName: basename(resolved.filePath),
    kind: resolved.kind,
    unit: { kind: "pointer", pointer },
    subunits: [],
    raw
  };
}
function parseKnowledgeUnitRef(input) {
  if (!input || typeof input !== "string") return null;
  const clean = input.trim();
  const at = clean.indexOf("@");
  if (at === -1) return null;
  const mirror = parseMirrorElementRef(clean, at);
  if (mirror) return mirror;
  if (!SOURCE_FILE_RE.test(clean.slice(0, at))) return parseModelUnitRef(clean);
  const resolved = resolveUnitPath(clean.slice(0, at));
  if (!resolved) return null;
  if (/\.json$/i.test(resolved.filePath))
    return parsePointerRef(resolved, clean.slice(at + 1), clean);
  const rawSegments = clean.slice(at + 1).split("&");
  if (rawSegments.some((s) => s.trim() === "")) return null;
  const decoded = [];
  for (const part of rawSegments) {
    const text2 = decodeSegment(part.trim());
    if (text2 === null || text2.trim() === "") return null;
    decoded.push(text2.trim());
  }
  const [unitRaw, ...subunits] = decoded;
  const isCsv = /\.csv$/i.test(resolved.filePath);
  if (isCsv) {
    if (resolved.kind === "model") return null;
    return {
      filePath: resolved.filePath,
      fileName: basename(resolved.filePath),
      kind: "source",
      unit: { kind: "row", id: unitRaw },
      subunits,
      raw: clean
    };
  }
  const heading = unitRaw.match(HEADER_UNIT);
  if (!heading) return null;
  const headed = slugifyUnitHeading(heading[1].length, heading[2]);
  if (!headed.text || !headed.slug) return null;
  const unit = {
    kind: "header",
    level: headed.level,
    text: headed.text,
    slug: headed.slug
  };
  return {
    filePath: resolved.filePath,
    fileName: basename(resolved.filePath),
    slug: headed.slug,
    kind: resolved.kind,
    unit,
    subunits,
    raw: clean
  };
}
function serializeKnowledgeUnitRef(filePath, unit, subunits = []) {
  let head;
  switch (unit.kind) {
    case "header":
      head = `${"#".repeat(unit.level)} ${unit.text}`;
      break;
    case "row":
      head = unit.id;
      break;
    case "pointer":
      return `${filePath}@${unit.pointer.replace(/%/g, "%25").replace(/&/g, "%26")}`;
    case "element":
      head = unit.slug;
      break;
    case "matrix": {
      const row = unit.rowSlug ?? subunits[0];
      const col = unit.colSlug ?? subunits[1];
      if (row && col) {
        return `${filePath}@${unit.matrixSlug}&${normalizeName(row)}&${normalizeName(col)}`;
      }
      return `${filePath}@${unit.matrixSlug}`;
    }
    default:
      return assertNever(unit, "knowledge unit kind");
  }
  const tail = subunits.map((s) => normalizeName(s)).filter((s) => s !== "");
  return tail.length > 0 ? `${filePath}@${head}&${tail.join("&")}` : `${filePath}@${head}`;
}

// iNNfo/packages/nn-core/src/workspace/integrity/versionStatus.ts
function parsePinnedUrl(url) {
  const basename6 = String(url).split("/").pop()?.replace(/\.md$/i, "") ?? "";
  const flat = basename6.match(/^(.+?)_V_(\d+)-(\d+)-(\d+)(?:_spec)?_NN$/i);
  if (flat) return { name: flat[1], version: `V_${flat[2]}-${flat[3]}-${flat[4]}` };
  const pkg = String(url).match(/bluepriNNts\/([^/]+)\/V_(\d+)-(\d+)-(\d+)\/spec_NN\.md/i);
  if (pkg) return { name: pkg[1], version: `V_${pkg[2]}-${pkg[3]}-${pkg[4]}` };
  return null;
}
function parseUnversionedBlueprintName(url) {
  const str2 = String(url);
  const pkg = str2.match(/bluepriNNts\/([^/]+)\/(?:spec_NN|[a-zA-Z0-9_-]+_spec_NN)\.md$/i);
  if (pkg) return pkg[1];
  const flat = str2.match(/bluepriNNts\/([^/]+?)_spec_NN\.md$/i);
  if (flat) return flat[1];
  return null;
}

// iNNfo/packages/nn-core/src/domain/classify.ts
function parentSpecOf(frontmatter) {
  const url = frontmatter["parent_spec"]?.url;
  return { name: parentSpecNameOf(frontmatter), url: typeof url === "string" ? url : void 0 };
}
var byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// iNNfo/packages/nn-core/src/matrix.ts
function isEvaluatedCellValue(value) {
  const v = (value ?? "").trim();
  return v !== "" && v !== "-";
}
function pushUnique(list, value) {
  if (!list.includes(value)) list.push(value);
}
function derivedAxes(cells) {
  const rows = [];
  const cols = [];
  for (const c of cells) {
    pushUnique(rows, c.row);
    pushUnique(cols, c.col);
  }
  return { rows, cols };
}
var sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
function explicitAxes(cells, rows, cols) {
  const derived = derivedAxes(cells);
  return sameList(rows, derived.rows) && sameList(cols, derived.cols) ? {} : { rows, cols };
}

// iNNfo/packages/nn-core/src/domain/placement.ts
function layoutDiagnostic(code, message, paths, extra = {}) {
  const { severity = "error", ...rest } = extra;
  return { code, severity, message: `${code}: ${message}`, paths, ...rest };
}

// iNNfo/packages/nn-core/src/domain/skew.ts
var VERSION_TOKEN_RE2 = /_(V_\d+-\d+-\d+)$/i;
var versionTokenOf = (name) => VERSION_TOKEN_RE2.exec(name.trim())?.[1] ?? null;
function terminalStatusOf(m) {
  const value = m.lifecycle?.value?.trim().toLowerCase();
  if (!value) return null;
  const targets = m.lifecycle?.transitions?.[value];
  return Array.isArray(targets) && targets.length === 0 ? value : null;
}
var MESSAGE_PATHS = 3;
var META_PATHS = 10;
function pinOf(m) {
  const { name, url } = parentSpecOf(m.frontmatter);
  if (!name?.trim()) return null;
  const blueprint = blueprintNameOf(name);
  const key = blueprint.toLowerCase();
  const token = versionTokenOf(name);
  if (!token) return { blueprint, key, version: "unpinned", incomparable: "unpinned" };
  const classifiable = !url?.trim() || parsePinnedUrl(url) !== null || parseUnversionedBlueprintName(url) !== null;
  if (!classifiable)
    return { blueprint, key, version: "unclassifiable-url", incomparable: "unclassifiable-url" };
  return { blueprint, key, version: token.toUpperCase() };
}
function versionSkew(models) {
  const groups = /* @__PURE__ */ new Map();
  for (const m of models) {
    const pin = pinOf(m);
    if (!pin) continue;
    const group = groups.get(pin.key) ?? { blueprint: pin.blueprint, working: [], archived: [] };
    const status = terminalStatusOf(m);
    if (status) group.archived.push({ path: m.path, version: pin.version, status });
    else
      group.working.push({
        path: m.path,
        version: pin.version,
        incomparable: pin.incomparable,
        concepts: m.concepts ?? []
      });
    groups.set(pin.key, group);
  }
  const findings = [];
  for (const [key, { blueprint, working: members, archived }] of [...groups].sort(
    ([a], [b]) => byText(a, b)
  )) {
    void key;
    const byVersion = /* @__PURE__ */ new Map();
    for (const { version, path: path6 } of members)
      byVersion.set(version, [...byVersion.get(version) ?? [], path6]);
    if (byVersion.size < 2) continue;
    const versions = [...byVersion].map(([version, paths]) => ({ version, count: paths.length, paths: [...paths].sort(byText) })).sort((a, b) => b.count - a.count || byText(a.version, b.version));
    const concepts = [...new Set(members.flatMap((m) => m.concepts))].sort(byText);
    const incomparable = members.filter((m) => m.incomparable).map((m) => ({ path: m.path, reason: m.incomparable })).sort((a, b) => byText(a.path, b.path));
    const listed = versions.map((v) => {
      const preview = v.paths.slice(0, MESSAGE_PATHS).join(", ");
      return `${v.version} (${v.count}: ${preview}${v.paths.length > MESSAGE_PATHS ? "..." : ""})`;
    }).join(", ");
    const named = concepts.length > 0 ? ` (concepts: ${concepts.join(", ")})` : "";
    const archiveOnly = [...new Set(archived.map((a) => a.version))].filter((version) => !byVersion.has(version)).sort(byText);
    findings.push(
      layoutDiagnostic(
        "BLUEPRINT_VERSION_SKEW",
        `bluepriNNt "${blueprint}"${named} - pinned at ${versions.length} versions across ${members.length} models: ${listed}; a domaiNN uses one version per bluepriNNt, run nn-update`,
        members.map((m) => m.path).sort(byText),
        {
          meta: {
            blueprint,
            concepts,
            versions: versions.map((v) => ({ ...v, paths: v.paths.slice(0, META_PATHS) })),
            incomparable,
            // Pins held only by terminal models: historical, never reconciled.
            archiveOnly,
            archived: archived.map((a) => ({ ...a })).sort((a, b) => byText(a.path, b.path)).slice(0, META_PATHS)
          }
        }
      )
    );
  }
  return findings;
}

// iNNfo/packages/nn-core/src/console/fs-source-resolver.ts
var import_node_fs = require("node:fs");
var import_node_path2 = require("node:path");

// iNNfo/packages/nn-core/src/path-guard.ts
var import_node_path = require("node:path");
function isInsideRoot(rootDir, candidate) {
  const abs = (0, import_node_path.resolve)(rootDir, candidate);
  const rel = (0, import_node_path.relative)((0, import_node_path.resolve)(rootDir), abs);
  return rel !== "" && !rel.startsWith("..") && !(0, import_node_path.isAbsolute)(rel);
}

// iNNfo/packages/nn-core/src/console/fs-source-resolver.ts
function resolveRecordedSourceMove(path6, moves) {
  let current = path6;
  let moved = false;
  for (const move of moves) {
    if (current !== move.from) continue;
    current = move.to;
    moved = true;
  }
  return moved ? current : void 0;
}
function candidateDirsOf(rootDir, referringPath) {
  const rootResolved = (0, import_node_path2.resolve)(rootDir);
  const candidateDirs = [];
  if (referringPath) {
    const absReferring = (0, import_node_path2.isAbsolute)(referringPath) ? referringPath : (0, import_node_path2.resolve)(rootDir, referringPath);
    let cur = (0, import_node_path2.dirname)(absReferring);
    while (true) {
      const sourcesDir = (0, import_node_path2.join)(cur, "sources");
      if ((0, import_node_fs.existsSync)(sourcesDir)) {
        candidateDirs.push(cur);
      }
      if (cur === rootResolved || (0, import_node_path2.dirname)(cur) === cur) {
        break;
      }
      if (!isInsideRoot(rootResolved, cur)) {
        break;
      }
      cur = (0, import_node_path2.dirname)(cur);
    }
  }
  if (!candidateDirs.includes(rootResolved)) {
    candidateDirs.push(rootResolved);
  }
  return candidateDirs;
}
function createFsSourceResolver(rootDir, options = {}) {
  const rootResolved = (0, import_node_path2.resolve)(rootDir);
  const moves = options.moves ?? [];
  const readUnder = (candidateDirs, refPath) => {
    for (const dir of candidateDirs) {
      const abs = (0, import_node_path2.resolve)(dir, refPath);
      if (!isInsideRoot(dir, abs)) continue;
      if (!(0, import_node_fs.existsSync)(abs)) continue;
      try {
        return { found: true, content: (0, import_node_fs.readFileSync)(abs, "utf-8") };
      } catch {
        return { found: false };
      }
    }
    return { found: false };
  };
  return (refPath, referringPath) => {
    const candidateDirs = candidateDirsOf(rootDir, referringPath);
    const movedTo = moves.length > 0 ? resolveRecordedSourceMove(refPath, moves) : void 0;
    if (movedTo !== void 0) {
      const moved = readUnder(candidateDirs, movedTo);
      if (moved.found) {
        return {
          exists: true,
          movedTo,
          headings: extractHeadings(moved.content).map((h) => h.slug),
          content: moved.content
        };
      }
    }
    const hit = readUnder(candidateDirs, refPath);
    if (hit.found) {
      return {
        exists: true,
        headings: extractHeadings(hit.content).map((h) => h.slug),
        content: hit.content
      };
    }
    const primaryDir = candidateDirs[0] ?? rootResolved;
    const targetAbs = (0, import_node_path2.resolve)(primaryDir, refPath);
    const targetParent = (0, import_node_path2.dirname)(targetAbs);
    const parentExists = (0, import_node_fs.existsSync)(targetParent);
    if (!parentExists) {
      return { exists: false, parentExists: false };
    }
    let suggestions;
    try {
      const entries = (0, import_node_fs.readdirSync)(targetParent, { withFileTypes: true });
      const targetBase = (0, import_node_path2.basename)(refPath);
      const targetStem = targetBase.replace(/\.[^.]+$/, "");
      const files = entries.filter((e) => e.isFile()).map((e) => e.name);
      const maxAllowed = Math.max(1, Math.min(3, Math.floor(targetStem.length / 3)));
      const scored = files.map((name) => {
        const candStem = name.replace(/\.[^.]+$/, "");
        return { name, dist: levenshteinDistance(targetStem, candStem) };
      }).filter((item) => item.dist > 0 && item.dist <= maxAllowed).sort((a, b) => a.dist - b.dist);
      if (scored.length > 0) {
        suggestions = scored.map((s) => s.name);
      }
    } catch {
    }
    return {
      exists: false,
      parentExists: true,
      suggestions
    };
  };
}

// iNNfo/packages/nn-core/src/csvTable.ts
function parseCsvTable(content, options = {}) {
  const delimiter = options.delimiter ?? ",";
  const records = [];
  let record = [];
  let field = "";
  let inQuotes = false;
  let hasContent = false;
  const pushField = () => {
    record.push(field);
    field = "";
  };
  const pushRecord = () => {
    if (record.length === 1 && record[0] === "" && !hasContent) {
      record = [];
      return;
    }
    records.push(record);
    record = [];
    hasContent = false;
  };
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    hasContent = hasContent || ch !== "\r" && ch !== "\n" || inQuotes;
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      pushField();
    } else if (ch === "\r") {
      if (content[i + 1] !== "\n") field += ch;
    } else if (ch === "\n") {
      pushField();
      pushRecord();
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    return { headers: [], rows: [], malformed: true };
  }
  pushField();
  pushRecord();
  if (records.length === 0) return { headers: [], rows: [], malformed: false };
  const [headerRow, ...body] = records;
  return { headers: headerRow.map((h) => normalizeName(h)), rows: body, malformed: false };
}

// iNNfo/packages/nn-core/src/unitResolve.ts
var FIELD_LINE = /^\s*([^\s:][^:]*?)\s*::/;
function resolveElementUnit(content, unit, subunits) {
  const headings = extractHeadings(content);
  const lines = content.split("\n");
  let matchedHeading;
  for (const h of headings) {
    if (h.level === 2) {
      const section2 = resolveHeadingSection(content, h.slug);
      if (section2) {
        for (let i = section2.startLine + 1; i < section2.endLine; i++) {
          const m = lines[i].match(/^\s*slug\s*::\s*([^\s]+)/);
          if (m && m[1].toLowerCase() === unit.slug.toLowerCase()) {
            matchedHeading = h;
            break;
          }
          if (/^#{1,6}\s/.test(lines[i])) break;
        }
      }
    }
    if (matchedHeading) break;
  }
  if (!matchedHeading) {
    matchedHeading = headings.find(
      (h) => h.slug === unit.slug || h.element && slugifyHeading(h.element) === unit.slug || h.slug.endsWith(`--${unit.slug}`)
    );
  }
  if (!matchedHeading) return null;
  const section = resolveHeadingSection(content, matchedHeading.slug);
  if (!section) return null;
  if (subunits.length === 0) {
    return { kind: "section", startLine: section.startLine, endLine: section.endLine };
  }
  if (subunits.length === 1) {
    const owned = sectionOwnLines(content, matchedHeading.slug);
    if (!owned) return null;
    const wanted = normalizeName(subunits[0]);
    const found = [];
    for (const i of owned) {
      const field = lines[i].match(FIELD_LINE);
      if (field && normalizeName(field[1]) === wanted) found.push(i);
    }
    return found.length > 0 ? { kind: "field", lines: found } : null;
  }
  return null;
}
function resolveMatrixUnit(content, unit, subunits) {
  const headings = extractHeadings(content);
  const lines = content.split("\n");
  const matchedHeading = headings.find(
    (h) => h.slug === unit.matrixSlug || h.slug === `matrices--${unit.matrixSlug}` || h.text.toLowerCase().includes(unit.matrixSlug.toLowerCase())
  );
  if (!matchedHeading) return null;
  const section = resolveHeadingSection(content, matchedHeading.slug);
  if (!section) return null;
  const row = unit.rowSlug ?? subunits[0];
  const col = unit.colSlug ?? subunits[1];
  if (row && col) {
    const table = parseMarkdownTable(lines.slice(section.startLine, section.endLine));
    if (!table) return null;
    const wantedRow = normalizeName(row);
    const wantedCol = normalizeName(col);
    const rowIdx = table.rows.findIndex((r) => normalizeName(r[0] ?? "") === wantedRow);
    if (rowIdx === -1) return null;
    const colIdx = table.headers.findIndex((h) => normalizeName(h) === wantedCol);
    if (colIdx === -1) return null;
    const value = table.rows[rowIdx][colIdx];
    if (value === void 0) return null;
    return { kind: "cell", row: rowIdx, column: table.headers[colIdx], value };
  }
  return { kind: "section", startLine: section.startLine, endLine: section.endLine };
}
function resolveHeaderUnit(content, unit, subunits) {
  const headings = extractHeadings(content);
  const match = headings.find((h) => h.slug === unit.slug && h.level === unit.level);
  if (!match) return null;
  if (subunits.length === 0) {
    const section2 = resolveHeadingSection(content, unit.slug);
    if (!section2) return null;
    return { kind: "section", startLine: section2.startLine, endLine: section2.endLine };
  }
  const lines = content.split("\n");
  const section = resolveHeadingSection(content, unit.slug);
  if (!section) return null;
  if (subunits.length === 1) {
    const owned = sectionOwnLines(content, unit.slug);
    if (!owned) return null;
    const wanted = normalizeName(subunits[0]);
    const found = [];
    for (const i of owned) {
      const field = lines[i].match(FIELD_LINE);
      if (field && normalizeName(field[1]) === wanted) found.push(i);
    }
    return found.length > 0 ? { kind: "field", lines: found } : null;
  }
  if (subunits.length === 2) {
    const table = parseMarkdownTable(lines.slice(section.startLine, section.endLine));
    if (!table) return null;
    const wantedRow = normalizeName(subunits[0]);
    const wantedCol = normalizeName(subunits[1]);
    const rowIdx = table.rows.findIndex((r) => normalizeName(r[0] ?? "") === wantedRow);
    if (rowIdx === -1) return null;
    const colIdx = table.headers.findIndex((h) => normalizeName(h) === wantedCol);
    if (colIdx === -1) return null;
    const value = table.rows[rowIdx][colIdx];
    if (value === void 0) return null;
    return { kind: "cell", row: rowIdx, column: table.headers[colIdx], value };
  }
  return null;
}
function splitTableCells(line) {
  return line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
}
function parseMarkdownTable(lines) {
  const tableLines = lines.filter((l) => l.trim().startsWith("|"));
  if (tableLines.length < 2) return null;
  const headers = splitTableCells(tableLines[0]);
  const body = tableLines.slice(1).filter((l) => !/^[\s|:.-]+$/.test(splitTableCells(l).join(""))).map(splitTableCells);
  if (body.length === 0) return null;
  return { headers, rows: body };
}
function resolveCsvUnit(content, id, subunits) {
  const table = parseCsvTable(content);
  if (table.malformed || table.headers.length === 0) return null;
  const rowIdx = table.rows.findIndex((r) => (r[0] ?? "").trim() === id.trim());
  if (rowIdx === -1) return null;
  if (subunits.length === 0) return { kind: "row", index: rowIdx };
  if (subunits.length > 1) return null;
  const colIdx = table.headers.findIndex((h) => h === normalizeName(subunits[0]));
  if (colIdx === -1) return null;
  const value = table.rows[rowIdx][colIdx];
  if (value === void 0) return null;
  return { kind: "cell", row: rowIdx, column: table.headers[colIdx], value };
}
function resolveUnit(content, ref) {
  const unit = ref.unit;
  if (!unit) return null;
  const subunits = ref.subunits ?? [];
  switch (unit.kind) {
    case "header":
      return resolveHeaderUnit(content, unit, subunits);
    case "row":
      return resolveCsvUnit(content, unit.id, subunits);
    case "pointer": {
      const found = resolveJsonPointer(content, unit.pointer);
      return found.ok ? { kind: "pointer", pointer: unit.pointer, value: found.value } : null;
    }
    case "element":
      return resolveElementUnit(content, unit, subunits);
    case "matrix":
      return resolveMatrixUnit(content, unit, subunits);
    default:
      return assertNever(unit, "knowledge unit kind");
  }
}
function listSectionFields(content, slug) {
  const owned = sectionOwnLines(content, slug);
  if (!owned) return null;
  const lines = content.split("\n");
  const names = [];
  for (const i of owned) {
    const field = lines[i].match(FIELD_LINE);
    if (field) names.push(normalizeName(field[1]));
  }
  return names;
}
function sectionOwnLines(content, slug) {
  const headings = extractHeadings(content);
  const target = headings.find((h) => h.slug === slug);
  if (!target) return null;
  const lines = content.split("\n");
  let end = lines.length;
  for (const o of headings) {
    if (o.line > target.line && o.level <= target.level) {
      end = o.line;
      break;
    }
  }
  const skip = [];
  for (const o of headings) {
    if (o.line > target.line && o.line < end && o.level > target.level) {
      let oEnd = lines.length;
      for (const p of headings) {
        if (p.line > o.line && p.level <= o.level) {
          oEnd = p.line;
          break;
        }
      }
      skip.push([o.line, Math.min(oEnd, end)]);
    }
  }
  const owned = [];
  for (let i = target.line + 1; i < end; i++) {
    if (!skip.some(([a, b]) => i >= a && i < b)) owned.push(i);
  }
  return owned;
}

// iNNfo/packages/nn-core/src/queryUnits.ts
function parseKnowledgeQuery(input) {
  if (!input || typeof input !== "string") return null;
  const clean = input.trim();
  const q = clean.indexOf("?");
  if (q === -1) return null;
  const target = clean.slice(0, q);
  let filePathPart = target;
  let conceptSlug;
  if (target.includes("@")) {
    const at = target.indexOf("@");
    filePathPart = target.slice(0, at);
    const unitPart = target.slice(at + 1);
    if (!unitPart.startsWith("concept:") || unitPart.slice("concept:".length).includes("@")) {
      return null;
    }
    const slug = unitPart.slice("concept:".length).trim();
    if (!slug || !new RegExp(`^${SLUG2}$`).test(slug)) {
      return null;
    }
    conceptSlug = slug;
  }
  const resolved = resolveUnitPath(filePathPart);
  if (!resolved) return null;
  const rest = clean.slice(q + 1);
  if (!rest.trim()) return null;
  const rawSegments = rest.split("&");
  if (rawSegments.some((s) => s.trim() === "")) return null;
  const decoded = [];
  for (const part of rawSegments) {
    let text2;
    try {
      text2 = decodeURIComponent(part.trim());
    } catch (err) {
      return null;
    }
    if (text2.trim() === "") return null;
    decoded.push(text2.trim());
  }
  const filters = [];
  let projection;
  for (let i = 0; i < decoded.length; i++) {
    const seg = decoded[i];
    const eq = seg.indexOf("=");
    if (eq === -1) {
      if (i !== decoded.length - 1 || projection !== void 0) return null;
      projection = seg;
      continue;
    }
    const name = seg.slice(0, eq).trim();
    const value = seg.slice(eq + 1).trim();
    if (!name || !value) return null;
    filters.push({ name, value });
  }
  if (filters.length === 0) return null;
  return { path: resolved.filePath, ...conceptSlug ? { conceptSlug } : {}, filters, projection };
}

// iNNfo/packages/nn-core/src/types/parser.ts
var ElementsMap = class {
  _map = /* @__PURE__ */ new Map();
  set(key, nodes) {
    this._map.set(key.toLowerCase(), { key, nodes });
  }
  delete(key) {
    return this._map.delete(key.toLowerCase());
  }
  has(key) {
    return this._map.has(key.toLowerCase());
  }
  get(key) {
    return this._map.get(key.toLowerCase())?.nodes;
  }
  keys() {
    return Array.from(this._map.values()).map((e) => e.key);
  }
  entries() {
    return Array.from(this._map.values()).map((e) => [e.key, e.nodes]);
  }
  forEach(fn) {
    for (const { key, nodes } of this._map.values()) {
      fn(nodes, key);
    }
  }
  get size() {
    return this._map.size;
  }
  [Symbol.iterator]() {
    return this.entries()[Symbol.iterator]();
  }
  /** JSON serialization support — serializes as a plain record */
  toJSON() {
    const obj = {};
    for (const [key, nodes] of this.entries()) {
      obj[key] = nodes;
    }
    return obj;
  }
};

// iNNfo/packages/nn-core/src/parser/yaml.ts
var import_yaml = __toESM(require_dist(), 1);

// iNNfo/packages/nn-core/src/parser/markdown.ts
var YAML_BLOCK_RE = /^---\r?\n([\s\S]*?)\r?\n---/;
var BOM_CHAR = String.fromCharCode(65279);
function normalizeSource(text2) {
  const withoutBom = text2.charCodeAt(0) === 65279 ? text2.replace(/^\uFEFF+/, "") : text2;
  return withoutBom.replace(/\r\n?/g, "\n");
}
function parseMarkdownTable2(md) {
  const lines = normalizeSource(md).split("\n").filter((l) => /(^|[^\\])\|/.test(l.trim()));
  if (lines.length < 2) return [];
  const header = parseTableRow(lines[0]);
  if (lines.length < 3) return [];
  return lines.slice(2).map((line) => {
    const cells = parseTableRow(line);
    const row = {};
    header.forEach((h, i) => {
      row[h] = cells[i] ?? "";
    });
    return row;
  });
}
function parseTableRow(line) {
  const trimmed = line.trim();
  const hasLeading = trimmed.startsWith("|");
  const hasTrailing = /(^|[^\\])\|$/.test(trimmed);
  const parts = line.split("|");
  const start = hasLeading ? 1 : 0;
  const end = hasTrailing ? parts.length - 1 : parts.length;
  return parts.slice(start, end).map((c) => c.trim());
}

// iNNfo/packages/nn-core/src/parser/yaml.ts
function parseYaml(yamlStr, onError) {
  const sanitized = yamlStr.charCodeAt(0) === 65279 ? yamlStr.replace(/^\uFEFF+/, "") : yamlStr;
  try {
    return (0, import_yaml.parse)(sanitized) || {};
  } catch (err) {
    onError?.(
      `Frontmatter YAML failed to parse: ${err instanceof Error ? err.message : String(err)}`
    );
    return {};
  }
}
function asRecord(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : void 0;
}
function str(v) {
  return String(v ?? "");
}
function coerceList(value, mapEntry) {
  if (!Array.isArray(value)) return void 0;
  return value.map(mapEntry).filter((x) => x !== null);
}
function normalizeAliasMap(raw) {
  const obj = asRecord(raw);
  const aliasMap = {};
  if (obj) {
    if (obj.concepts && typeof obj.concepts === "object") aliasMap.concepts = obj.concepts;
    if (obj.fields && typeof obj.fields === "object") aliasMap.fields = obj.fields;
  }
  return aliasMap;
}
function normalizeParentSpec(fm) {
  if (!fm.parent || fm.parent_spec) return;
  if (typeof fm.parent === "string") {
    const url = fm.parent;
    const name = url.split(/[/\\]/).pop()?.replace(/\.(md|markdown)$/i, "").replace(/_(NN|FORMAT|F)$/i, "") || "";
    fm.parent_spec = { url, name };
  } else {
    fm.parent_spec = fm.parent;
  }
  delete fm.parent;
}
function normalizeIncludes(fm) {
  const out = coerceList(fm.includes, (entry) => {
    if (typeof entry === "string") {
      const name2 = entry.replace(/\.(md|markdown)$/i, "").replace(/_(NN|FORMAT|F)$/i, "");
      return name2 ? { name: name2, url: "" } : null;
    }
    const obj = asRecord(entry);
    if (!obj) return null;
    const name = str(obj.name);
    if (!name) return null;
    const res = { name, url: str(obj.url) };
    if (obj.alias && typeof obj.alias === "object") res.alias = normalizeAliasMap(obj.alias);
    return res;
  });
  if (out !== void 0) fm.includes = out;
}
function normalizeProcedures(fm) {
  const out = coerceList(fm.procedures, (p) => {
    const obj = asRecord(p);
    if (!obj) return null;
    const id = str(obj.id);
    if (!id) return null;
    return {
      id,
      name: str(obj.name),
      path: str(obj.path),
      ...obj.source_template ? { source_template: str(obj.source_template) } : {}
    };
  });
  if (out !== void 0) fm.procedures = out;
}
function normalizeSkills(fm) {
  const out = coerceList(fm.skills, (s) => {
    const obj = asRecord(s);
    if (!obj) return null;
    const name = str(obj.name);
    if (!name) return null;
    return {
      name,
      repo: str(obj.repo),
      path: str(obj.path),
      ...obj.commit ? { commit: str(obj.commit) } : {},
      ...obj.sha256 ? { sha256: str(obj.sha256) } : {},
      ...obj.license ? { license: str(obj.license) } : {},
      ...obj.source_template ? { source_template: str(obj.source_template) } : {}
    };
  });
  if (out !== void 0) fm.skills = out;
}
function normalizeTopLevelAlias(fm) {
  if (fm.alias && typeof fm.alias === "object") fm.alias = normalizeAliasMap(fm.alias);
}
function normalizeLevel(fm) {
  if (typeof fm.level !== "string") return;
  const trimmed = fm.level.trim();
  if (trimmed === "" || !Number.isInteger(Number(trimmed))) return;
  fm.level = Number(trimmed);
}
var NORMALIZERS = [
  normalizeParentSpec,
  normalizeIncludes,
  normalizeProcedures,
  normalizeSkills,
  normalizeTopLevelAlias,
  normalizeLevel
];
function parseFrontmatter(content, onError) {
  const match = normalizeSource(content).match(YAML_BLOCK_RE);
  if (!match) return null;
  const fm = parseYaml(match[1], onError);
  for (const normalize of NORMALIZERS) normalize(fm);
  return fm;
}

// iNNfo/packages/nn-core/src/parser/taxonomy.ts
function parseIndexBlock(content) {
  const edges = [];
  const lines = normalizeSource(content).split("\n");
  const stack = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("*") && !trimmed.startsWith("-")) continue;
    const indent = line.search(/\S/);
    const wikiMatch = /\[\[([^\]]+)\]\]/.exec(trimmed);
    if (!wikiMatch) continue;
    const name = wikiMatch[1].trim();
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    if (stack.length > 0 && indent > stack[stack.length - 1].indent) {
      edges.push({ parent: stack[stack.length - 1].name, child: name });
    } else {
      edges.push({ parent: "", child: name });
    }
    stack.push({ name, indent });
  }
  return edges;
}

// iNNfo/packages/nn-core/src/parser/sections.ts
var UNIFIED_ELEMENT_RE = /^\s*(#{2,6})\s+NN\s+([^:\n]+?):\s+(.*)$/;
var PROPERTY_RE = /^\s*([A-Za-z_][A-Za-z0-9_-]*)\s*::\s*(.*)$/;
var SECTION_RE = /^NN\s+(?:(matrices):\s*(.*)|(.*))/;
function sectionName(rawTitle) {
  const fm = rawTitle.match(SECTION_RE);
  if (fm) {
    if (fm[1]) return fm[1];
    if (fm[3] != null) return "concepts";
  }
  return null;
}
function sectionTitle(rawTitle) {
  const fm = rawTitle.match(SECTION_RE);
  if (fm) {
    if (fm[2]) return fm[2].trim();
    if (fm[3] != null) return fm[3].trim();
  }
  return rawTitle;
}
function parseElementHeadingFull(line) {
  const match = line.match(UNIFIED_ELEMENT_RE);
  if (!match) return null;
  return {
    depth: match[1].length,
    concept: match[2].trim(),
    name: match[3].trim()
  };
}
function parsePropertyLine(line) {
  const match = line.match(PROPERTY_RE);
  if (!match) return null;
  return [match[1], match[2].trim()];
}
function parsePropertyValue(raw) {
  const value = raw.trim();
  if (value === "") return "";
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed === "string") return parsed;
    } catch {
    }
    return value.slice(1, -1);
  }
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
    return value.slice(1, -1);
  }
  if (value.startsWith("[[") && value.endsWith("]]")) {
    return value;
  }
  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (inner === "") return [];
    return inner.split(",").map((part) => parsePropertyValue(part.trim()));
  }
  if (value.startsWith("{") && value.endsWith("}")) {
    try {
      return JSON.parse(value);
    } catch (err) {
    }
  }
  if (value.toLowerCase() === "true") return true;
  if (value.toLowerCase() === "false") return false;
  if (value.toLowerCase() === "null") return null;
  if (/^-?\d+$/.test(value)) return parseInt(value, 10);
  if (/^-?\d+\.\d+$/.test(value)) return parseFloat(value);
  return value;
}
function parseConceptSection(conceptName, content) {
  const nodes = [];
  const lines = content.split("\n");
  let current = null;
  let currentHasProperty = false;
  let descriptionLines = [];
  const leadingLines = [];
  let seenElement = false;
  const headingStack = [];
  const finishElement = (node) => {
    node.trailingBlankLine = descriptionLines.length > 0 && descriptionLines[descriptionLines.length - 1] === "";
    const firstProseIndex = descriptionLines.findIndex((l) => l.trim() !== "");
    node.descriptionBlankLine = firstProseIndex > 0;
    node.description = descriptionLines.join("\n").trim();
    nodes.push(node);
  };
  const startElement = (heading) => {
    if (current) {
      finishElement(current);
    }
    while (headingStack.length > 0 && headingStack[headingStack.length - 1].depth >= heading.depth) {
      headingStack.pop();
    }
    const parent = headingStack.length > 0 ? headingStack[headingStack.length - 1] : void 0;
    const node = {
      type: heading.concept,
      name: heading.name,
      description: "",
      fields: {},
      markers: {},
      headingDepth: heading.depth,
      sectionConcept: conceptName,
      ...parent ? {
        parentElement: {
          concept: parent.concept,
          name: parent.name,
          ...parent.slug ? { slug: parent.slug } : {}
        }
      } : {}
    };
    headingStack.push({
      depth: heading.depth,
      concept: heading.concept,
      name: heading.name,
      slug: node.slug
    });
    descriptionLines = [];
    seenElement = true;
    currentHasProperty = false;
    return node;
  };
  const conceptFields = {};
  const rawConceptFields = {};
  let inConceptPrologueProperties = true;
  const warnings = [];
  const unknownConstructs = [];
  for (const line of lines) {
    const heading = parseElementHeadingFull(line);
    if (heading !== null) {
      current = startElement(heading);
      continue;
    }
    const malformedNnHeading = line.match(/^\s*(#{2,6})\s+NN\s+(.*)$/);
    if (malformedNnHeading) {
      unknownConstructs.push(`NN ${malformedNnHeading[2].trim()}`);
      continue;
    }
    if (current) {
      if (!currentHasProperty && /^\s*<!--.*-->\s*$/.test(line)) {
        current.rawLeading = current.rawLeading ?? [];
        current.rawLeading.push(line.trim());
        continue;
      }
      const prop = parsePropertyLine(line);
      if (prop !== null) {
        currentHasProperty = true;
        if (prop[0] === "slug") {
          current.slug = String(prop[1]);
          current.slugExplicit = true;
          if (headingStack.length > 0 && headingStack[headingStack.length - 1].name === current.name) {
            headingStack[headingStack.length - 1].slug = current.slug;
          }
        } else {
          if (Object.prototype.hasOwnProperty.call(current.fields, prop[0])) {
            current.duplicateFields = current.duplicateFields ?? [];
            if (!current.duplicateFields.includes(prop[0])) current.duplicateFields.push(prop[0]);
          }
          current.fields[prop[0]] = parsePropertyValue(prop[1]);
          current.rawFields = current.rawFields ?? {};
          current.rawFields[prop[0]] = prop[1];
        }
        continue;
      }
    } else {
      if (inConceptPrologueProperties) {
        if (line.trim() === "" && Object.keys(conceptFields).length === 0) {
          continue;
        }
        const prop = parsePropertyLine(line);
        if (prop !== null) {
          const [key, rawVal] = prop;
          conceptFields[key] = parsePropertyValue(rawVal);
          rawConceptFields[key] = String(rawVal);
          continue;
        } else {
          inConceptPrologueProperties = false;
        }
      } else {
        const prop = parsePropertyLine(line);
        if (prop !== null) {
          warnings.push(
            `CONCEPT_FIELD_AFTER_PROSE: Concept "${conceptName}" contains property line "${prop[0]}::" after prose before first element`
          );
        }
      }
    }
    if (seenElement) {
      descriptionLines.push(line.replace(/^[ \t]+/, ""));
    } else {
      leadingLines.push(line);
    }
  }
  if (current) {
    finishElement(current);
  }
  return {
    elements: nodes,
    content: leadingLines.join("\n").trim(),
    fields: Object.keys(conceptFields).length > 0 ? conceptFields : void 0,
    rawFields: Object.keys(rawConceptFields).length > 0 ? rawConceptFields : void 0,
    warnings: warnings.length > 0 ? warnings : void 0,
    unknownConstructs: unknownConstructs.length > 0 ? unknownConstructs : void 0
  };
}
function parseMatrixSection(content, _matrixName) {
  const rows = parseMarkdownTable2(content);
  if (rows.length === 0) return [];
  const colNames = Object.keys(rows[0] || {});
  const cells = [];
  for (const row of rows) {
    const rowName = colNames.length > 0 ? row[colNames[0]] || "" : "";
    for (let i = 1; i < colNames.length; i++) {
      if (isEvaluatedCellValue(row[colNames[i]])) {
        cells.push({ row: rowName, col: colNames[i], value: row[colNames[i]] });
      }
    }
  }
  return cells;
}
function parseMatrixTableAxes(content) {
  const rows = parseMarkdownTable2(content);
  const colNames = rows.length > 0 ? Object.keys(rows[0]) : [];
  return {
    rows: colNames.length > 0 ? rows.map((r) => r[colNames[0]] || "") : [],
    cols: colNames.slice(1)
  };
}
function parseMatrixHeaderAxis(content) {
  const headerLine = normalizeSource(content).split("\n").find((l) => /(^|[^\\])\|/.test(l.trim()));
  if (!headerLine) return null;
  const [firstCell] = parseTableRow(headerLine);
  if (!firstCell) return null;
  const sepIndex = firstCell.indexOf("\\");
  if (sepIndex === -1) return null;
  return {
    source: firstCell.slice(0, sepIndex).trim(),
    target: firstCell.slice(sepIndex + 1).trim()
  };
}
function getSectionType(rawTitle) {
  const sn = sectionName(rawTitle);
  if (!sn) return "other";
  const s = sn.toLowerCase();
  if (s === "concepts") {
    const name = sectionTitle(rawTitle).toLowerCase();
    if (name === "index") return "index";
    return "concept";
  }
  if (s === "matrices") return "matrix";
  return "other";
}

// iNNfo/packages/nn-core/src/parser/serializer.ts
var import_yaml3 = __toESM(require_dist(), 1);

// iNNfo/packages/nn-core/src/parser/core.ts
function deriveElementSlugs(elements) {
  const usedSlugs = /* @__PURE__ */ new Map();
  const colliding = /* @__PURE__ */ new Map();
  for (const [conceptName, elementNodes] of elements.entries()) {
    for (const el of elementNodes) {
      if (el.slug === void 0) {
        const ownerConcept = typeof el.fields["concept"] === "string" && el.fields["concept"].trim() !== "" ? el.fields["concept"].trim() : void 0;
        el.slug = ownerConcept ? slugify(`${ownerConcept}.${el.name}`) : slugify(el.name);
      }
      const existing = usedSlugs.get(el.slug);
      if (existing) {
        if (!colliding.has(el.slug)) {
          const set = /* @__PURE__ */ new Set([existing.name, el.name]);
          colliding.set(el.slug, { elements: set, concept: conceptName });
        } else {
          colliding.get(el.slug).elements.add(el.name);
        }
      } else {
        usedSlugs.set(el.slug, { name: el.name, concept: conceptName });
      }
    }
  }
  for (const [, elementNodes] of elements.entries()) {
    for (const el of elementNodes) {
      if (el.parentElement) {
        if (!el.parentElement.slug) {
          let parentNode;
          const parentConceptNodes = elements.get(el.parentElement.concept);
          if (parentConceptNodes) {
            parentNode = parentConceptNodes.find(
              (p) => p.name.toLowerCase() === el.parentElement.name.toLowerCase()
            );
          }
          if (!parentNode) {
            for (const [, nodes] of elements.entries()) {
              parentNode = nodes.find(
                (p) => p.name.toLowerCase() === el.parentElement.name.toLowerCase() && p.type.toLowerCase() === el.parentElement.concept.toLowerCase()
              );
              if (parentNode) break;
            }
          }
          if (parentNode?.slug) {
            el.parentElement.slug = parentNode.slug;
          }
        }
        if (el.parentElement.slug && !el.parentSlug) {
          el.parentSlug = el.parentElement.slug;
        }
      }
    }
  }
  return Array.from(colliding.entries()).map(([slug, info]) => ({
    slug,
    elements: Array.from(info.elements),
    concept: info.concept
  }));
}
function splitTopLevelSections(text2) {
  const lines = text2.split("\n");
  const sections = [];
  let currentLines = [];
  let inCodeFence = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      inCodeFence = !inCodeFence;
    }
    if (!inCodeFence && /^#\s/.test(line)) {
      if (currentLines.length > 0) {
        sections.push(currentLines.join("\n"));
        currentLines = [];
      }
    }
    currentLines.push(line);
  }
  if (currentLines.length > 0) {
    sections.push(currentLines.join("\n"));
  }
  return sections;
}
function parseKnowledge(content) {
  const normalizedContent = normalizeSource(content);
  const parseWarnings = [];
  const frontmatter = parseFrontmatter(normalizedContent, (msg) => parseWarnings.push(msg));
  const elements = new ElementsMap();
  const matrices = [];
  let taxonomy = [];
  const conceptFields = {};
  const rawConceptFields = {};
  const frontmatterMatch = normalizedContent.match(YAML_BLOCK_RE);
  const rawFrontmatter = frontmatterMatch ? frontmatterMatch[0] : void 0;
  let rawPreamble;
  if (frontmatterMatch) {
    const afterFrontmatter = normalizedContent.slice(frontmatterMatch[0].length);
    const firstSection = afterFrontmatter.search(/^#\s/m);
    const preamble = (firstSection === -1 ? afterFrontmatter : afterFrontmatter.slice(0, firstSection)).trim();
    if (preamble) rawPreamble = preamble;
  }
  const body = normalizedContent.replace(YAML_BLOCK_RE, "").trim();
  const sections = splitTopLevelSections(body);
  const rawSections = {};
  const rawOtherSections = {};
  const sectionOrder = [];
  const sectionBlankLine = {};
  const unknownConstructs = [];
  for (const section of sections) {
    const headerMatch = section.match(/^#\s+(.*)$/m);
    if (!headerMatch) continue;
    const rawTitle = headerMatch[1].trim();
    const type = getSectionType(rawTitle);
    const name = sectionTitle(rawTitle);
    const bodyContent = section.replace(/^#\s+.*$/m, "").trim();
    if (rawTitle.startsWith("NN ")) {
      const rest = rawTitle.slice(3).trim();
      const lower = rest.toLowerCase();
      const isIndex = lower === "index" || lower === "taxonomy";
      const isMatrix = lower.startsWith("matrices:");
      if (!isIndex && !isMatrix && rest.includes(":")) {
        unknownConstructs.push(rawTitle);
      }
    }
    let sectionKey;
    if (type === "index") {
      sectionKey = "index";
    } else if (type === "concept") {
      sectionKey = name;
    } else if (type === "matrix") {
      sectionKey = `matrices: ${name}`;
    } else {
      sectionKey = rawTitle;
      rawOtherSections[rawTitle] = section.trim();
    }
    if (sectionKey !== void 0) {
      sectionOrder.push(sectionKey);
      const linesAfterHeading = section.split("\n").slice(1);
      sectionBlankLine[sectionKey.toLowerCase()] = linesAfterHeading.length > 0 && linesAfterHeading[0].trim() === "";
    }
    if (type === "index") {
      if (taxonomy.length === 0) {
        taxonomy = parseIndexBlock(bodyContent);
      }
    } else if (type === "concept") {
      const parsed = parseConceptSection(name, bodyContent);
      if (parsed.unknownConstructs) {
        unknownConstructs.push(...parsed.unknownConstructs);
      }
      if (parsed.elements.length > 0) {
        for (const el of parsed.elements) {
          const targetConcept = el.type || name;
          const existing = elements.get(targetConcept);
          if (existing) {
            existing.push(el);
          } else {
            elements.set(targetConcept, [el]);
          }
        }
      }
      if (parsed.fields) {
        conceptFields[name] = parsed.fields;
        if (parsed.rawFields !== void 0) rawConceptFields[name] = parsed.rawFields;
      }
      if (parsed.warnings) {
        parseWarnings.push(...parsed.warnings);
      }
      if (parsed.elements.length === 0 && (parsed.content || !parsed.fields && bodyContent.trim())) {
        rawSections[name] = parsed.content ? parsed.content : bodyContent;
      }
    } else if (type === "matrix") {
      const matrixDecl = frontmatter?.matrices?.find(
        (m) => m.name.toLowerCase() === name.toLowerCase()
      );
      const cells = parseMatrixSection(bodyContent, name);
      const axis = parseMatrixHeaderAxis(bodyContent);
      const table = parseMatrixTableAxes(bodyContent);
      matrices.push({
        name,
        source: axis?.source || matrixDecl?.source || "",
        target: axis?.target || matrixDecl?.target || "",
        cells,
        ...explicitAxes(cells, table.rows, table.cols)
      });
    }
  }
  const collisions = deriveElementSlugs(elements);
  const slugCollisions = collisions.length > 0 ? collisions.map((c) => ({ slug: c.slug, elements: c.elements, concept: c.concept })) : void 0;
  return {
    frontmatter: frontmatter ?? {},
    taxonomy,
    elements,
    matrices,
    slugCollisions,
    parseWarnings: parseWarnings.length > 0 ? parseWarnings : void 0,
    unknownConstructs: unknownConstructs.length > 0 ? unknownConstructs : void 0,
    conceptFields: Object.keys(conceptFields).length > 0 ? conceptFields : void 0,
    rawConceptFields: Object.keys(rawConceptFields).length > 0 ? rawConceptFields : void 0,
    rawSections: Object.keys(rawSections).length > 0 ? rawSections : void 0,
    rawOtherSections: Object.keys(rawOtherSections).length > 0 ? rawOtherSections : void 0,
    rawContent: content,
    sectionOrder: sectionOrder.length > 0 ? sectionOrder : void 0,
    sectionBlankLine: Object.keys(sectionBlankLine).length > 0 ? sectionBlankLine : void 0,
    rawFrontmatter,
    rawPreamble
  };
}

// iNNfo/packages/nn-core/src/objects/conditions.ts
var NAME = String.raw`[\p{L}_][\p{L}\p{N}_-]*`;
var PATH = String.raw`${NAME}(?:\.${NAME})*`;
var ALL_RE = new RegExp(String.raw`^all\s+([\p{L}_][\p{L}\p{N} _-]*?)\.(.+)$`, "iu");
var WORD_RE = new RegExp(String.raw`^(${PATH})\s+(not\s+)?(empty|outdated)$`, "iu");
var COMPARE_RE = new RegExp(String.raw`^(${PATH})\s*(!=|<=|>=|=|<|>)\s*(.+)$`, "u");

// iNNfo/packages/nn-core/src/schema/extract.ts
var CONCEPT_DEFINITION = "Concept Definition";
var FIELD_DEFINITION = "Field Definition";
var MATRIX_DEFINITION = "Matrix Definition";

// iNNfo/packages/nn-core/src/schema/icon-names.generated.ts
var CONSOLE_ICONS = [
  "a-arrow-down",
  "a-arrow-up",
  "a-large-small",
  "accessibility",
  "activity",
  "activity-square",
  "ad",
  "air-vent",
  "airplay",
  "alarm-check",
  "alarm-clock",
  "alarm-clock-check",
  "alarm-clock-minus",
  "alarm-clock-off",
  "alarm-clock-plus",
  "alarm-minus",
  "alarm-plus",
  "alarm-smoke",
  "album",
  "alert-circle",
  "alert-octagon",
  "alert-triangle",
  "align-center",
  "align-center-horizontal",
  "align-center-vertical",
  "align-end-horizontal",
  "align-end-vertical",
  "align-horizontal-distribute-center",
  "align-horizontal-distribute-end",
  "align-horizontal-distribute-start",
  "align-horizontal-justify-center",
  "align-horizontal-justify-end",
  "align-horizontal-justify-start",
  "align-horizontal-space-around",
  "align-horizontal-space-between",
  "align-justify",
  "align-left",
  "align-right",
  "align-start-horizontal",
  "align-start-vertical",
  "align-vertical-distribute-center",
  "align-vertical-distribute-end",
  "align-vertical-distribute-start",
  "align-vertical-justify-center",
  "align-vertical-justify-end",
  "align-vertical-justify-start",
  "align-vertical-space-around",
  "align-vertical-space-between",
  "ambulance",
  "ampersand",
  "ampersands",
  "amphora",
  "anchor",
  "angle",
  "angry",
  "annoyed",
  "antenna",
  "anvil",
  "aperture",
  "app-window",
  "app-window-mac",
  "app-window-mac-minus",
  "app-window-mac-plus",
  "app-window-mac-x",
  "app-window-minus",
  "app-window-plus",
  "app-window-x",
  "apple",
  "archive",
  "archive-arrow-down",
  "archive-arrow-up",
  "archive-restore",
  "archive-x",
  "area-chart",
  "armchair",
  "armenian-dram",
  "arrow-big-down",
  "arrow-big-down-dash",
  "arrow-big-left",
  "arrow-big-left-dash",
  "arrow-big-right",
  "arrow-big-right-dash",
  "arrow-big-up",
  "arrow-big-up-dash",
  "arrow-down",
  "arrow-down-0-1",
  "arrow-down-01",
  "arrow-down-1-0",
  "arrow-down-10",
  "arrow-down-a-z",
  "arrow-down-az",
  "arrow-down-circle",
  "arrow-down-from-line",
  "arrow-down-left",
  "arrow-down-left-from-circle",
  "arrow-down-left-from-square",
  "arrow-down-left-square",
  "arrow-down-narrow-wide",
  "arrow-down-right",
  "arrow-down-right-from-circle",
  "arrow-down-right-from-square",
  "arrow-down-right-square",
  "arrow-down-square",
  "arrow-down-to-dot",
  "arrow-down-to-line",
  "arrow-down-up",
  "arrow-down-wide-narrow",
  "arrow-down-z-a",
  "arrow-down-za",
  "arrow-left",
  "arrow-left-circle",
  "arrow-left-from-line",
  "arrow-left-right",
  "arrow-left-square",
  "arrow-left-to-line",
  "arrow-right",
  "arrow-right-circle",
  "arrow-right-from-line",
  "arrow-right-left",
  "arrow-right-square",
  "arrow-right-to-line",
  "arrow-up",
  "arrow-up-0-1",
  "arrow-up-01",
  "arrow-up-1-0",
  "arrow-up-10",
  "arrow-up-a-z",
  "arrow-up-az",
  "arrow-up-circle",
  "arrow-up-down",
  "arrow-up-from-dot",
  "arrow-up-from-line",
  "arrow-up-left",
  "arrow-up-left-from-circle",
  "arrow-up-left-from-square",
  "arrow-up-left-square",
  "arrow-up-narrow-wide",
  "arrow-up-right",
  "arrow-up-right-from-circle",
  "arrow-up-right-from-square",
  "arrow-up-right-square",
  "arrow-up-square",
  "arrow-up-to-line",
  "arrow-up-wide-narrow",
  "arrow-up-z-a",
  "arrow-up-za",
  "arrows-from-axis-dashed-horizontal",
  "arrows-from-axis-dashed-vertical",
  "arrows-from-axis-horizontal",
  "arrows-from-axis-vertical",
  "arrows-to-axis-dashed-horizontal",
  "arrows-to-axis-dashed-vertical",
  "arrows-to-axis-horizontal",
  "arrows-to-axis-vertical",
  "arrows-up-from-line",
  "asterisk",
  "asterisk-square",
  "asterism",
  "astroid",
  "at-sign",
  "atom",
  "audio-lines",
  "audio-lines-off",
  "audio-lines-x",
  "audio-waveform",
  "avocado",
  "award",
  "axe",
  "axis-3-d",
  "axis-3d",
  "azerbaijani-manat",
  "baby",
  "backpack",
  "bacon",
  "badge",
  "badge-alert",
  "badge-cent",
  "badge-check",
  "badge-dollar-sign",
  "badge-euro",
  "badge-exclamation-point",
  "badge-help",
  "badge-indian-rupee",
  "badge-info",
  "badge-japanese-yen",
  "badge-minus",
  "badge-off",
  "badge-percent",
  "badge-plus",
  "badge-pound-sterling",
  "badge-question-mark",
  "badge-russian-ruble",
  "badge-swiss-franc",
  "badge-turkish-lira",
  "badge-x",
  "baggage-claim",
  "balcony",
  "ball-wave",
  "balloon",
  "ban",
  "banana",
  "bandage",
  "bangladeshi-taka",
  "banknote",
  "banknote-arrow-down",
  "banknote-arrow-up",
  "banknote-check",
  "banknote-x",
  "bar-chart",
  "bar-chart-2",
  "bar-chart-3",
  "bar-chart-4",
  "bar-chart-big",
  "bar-chart-horizontal",
  "bar-chart-horizontal-big",
  "barcode",
  "barrel",
  "baseball",
  "baseline",
  "basketball",
  "bath",
  "battery",
  "battery-charging",
  "battery-exclamation-point",
  "battery-full",
  "battery-low",
  "battery-medium",
  "battery-plus",
  "battery-warning",
  "beach-ball",
  "beaker",
  "bean",
  "bean-off",
  "bed",
  "bed-double",
  "bed-single",
  "beef",
  "beef-off",
  "beer",
  "beer-off",
  "belarusian-ruble",
  "bell",
  "bell-check",
  "bell-dot",
  "bell-electric",
  "bell-minus",
  "bell-off",
  "bell-plus",
  "bell-ring",
  "between-horizonal-end",
  "between-horizonal-start",
  "between-horizontal-end",
  "between-horizontal-start",
  "between-vertical-end",
  "between-vertical-start",
  "biceps-flexed",
  "big-wave",
  "bike",
  "binary",
  "binoculars",
  "biohazard",
  "bird",
  "birdhouse",
  "bitcoin",
  "blend",
  "blender",
  "blinds",
  "blocks",
  "bluetooth",
  "bluetooth-connected",
  "bluetooth-off",
  "bluetooth-searching",
  "bold",
  "bolt",
  "bomb",
  "bone",
  "bone-fracture",
  "book",
  "book-a",
  "book-alert",
  "book-audio",
  "book-bookmark",
  "book-check",
  "book-copy",
  "book-dashed",
  "book-down",
  "book-exclamation-point",
  "book-headphones",
  "book-heart",
  "book-image",
  "book-key",
  "book-lock",
  "book-marked",
  "book-minus",
  "book-open",
  "book-open-check",
  "book-open-text",
  "book-plus",
  "book-search",
  "book-template",
  "book-text",
  "book-type",
  "book-up",
  "book-up-2",
  "book-user",
  "book-x",
  "bookmark",
  "bookmark-check",
  "bookmark-minus",
  "bookmark-off",
  "bookmark-plus",
  "bookmark-x",
  "boom-box",
  "bot",
  "bot-check",
  "bot-message-square",
  "bot-minus",
  "bot-off",
  "bot-plus",
  "bot-x",
  "bottle-wine",
  "bow-arrow",
  "bowl-chopsticks",
  "bowling",
  "box",
  "box-dashed",
  "box-select",
  "boxes",
  "boxes-linked",
  "boxing-glove",
  "braces",
  "braces-sigma",
  "brackets",
  "brain",
  "brain-circuit",
  "brain-cog",
  "brain-off",
  "brick-wall",
  "brick-wall-fire",
  "brick-wall-shield",
  "bridge",
  "briefcase",
  "briefcase-business",
  "briefcase-conveyor-belt",
  "briefcase-medical",
  "briefcase-plus",
  "bring-to-front",
  "broccoli",
  "broom",
  "broom-sparkles",
  "brush",
  "brush-cleaning",
  "bubbles",
  "bug",
  "bug-off",
  "bug-play",
  "bug-stop",
  "bug-x",
  "building",
  "building-2",
  "building-complex",
  "building-complex-plus",
  "bus",
  "bus-front",
  "cable",
  "cable-car",
  "cake",
  "cake-slice",
  "calculator",
  "calendar",
  "calendar-1",
  "calendar-arrow-down",
  "calendar-arrow-left",
  "calendar-arrow-right",
  "calendar-arrow-up",
  "calendar-check",
  "calendar-check-2",
  "calendar-chevrons-left",
  "calendar-chevrons-right",
  "calendar-clock",
  "calendar-cog",
  "calendar-day-first",
  "calendar-day-last",
  "calendar-days",
  "calendar-dot",
  "calendar-fold",
  "calendar-heart",
  "calendar-minus",
  "calendar-minus-2",
  "calendar-off",
  "calendar-plus",
  "calendar-plus-2",
  "calendar-range",
  "calendar-rss",
  "calendar-search",
  "calendar-sync",
  "calendar-x",
  "calendar-x-2",
  "calendars",
  "camcorder",
  "camcorder-off",
  "camera",
  "camera-off",
  "can",
  "can-soda",
  "candlestick-chart",
  "candy",
  "candy-cane",
  "candy-off",
  "cannabis",
  "cannabis-off",
  "cap",
  "captions",
  "captions-off",
  "car",
  "car-battery",
  "car-front",
  "car-plug",
  "car-taxi-front",
  "car-zap",
  "caravan",
  "card-sim",
  "carets-from-axis-dashed-horizontal",
  "carets-from-axis-dashed-vertical",
  "carets-from-axis-horizontal",
  "carets-from-axis-vertical",
  "carets-to-axis-dashed-horizontal",
  "carets-to-axis-dashed-vertical",
  "carets-to-axis-horizontal",
  "carets-to-axis-vertical",
  "carrot",
  "carton",
  "carton-off",
  "case-lower",
  "case-sensitive",
  "case-upper",
  "cassette-tape",
  "cast",
  "castle",
  "cat",
  "cctv",
  "cctv-off",
  "certificate",
  "chart-area",
  "chart-bar",
  "chart-bar-big",
  "chart-bar-decreasing",
  "chart-bar-increasing",
  "chart-bar-stacked",
  "chart-bell-curve",
  "chart-candlestick",
  "chart-column",
  "chart-column-big",
  "chart-column-decreasing",
  "chart-column-increasing",
  "chart-column-stacked",
  "chart-gantt",
  "chart-line",
  "chart-network",
  "chart-no-axes-column",
  "chart-no-axes-column-decreasing",
  "chart-no-axes-column-increasing",
  "chart-no-axes-combined",
  "chart-no-axes-gantt",
  "chart-pie",
  "chart-quadrant",
  "chart-radar",
  "chart-scatter",
  "chart-spline",
  "check",
  "check-check",
  "check-circle",
  "check-circle-2",
  "check-line",
  "check-square",
  "check-square-2",
  "cheese",
  "chef-hat",
  "cherry",
  "chess-bishop",
  "chess-king",
  "chess-knight",
  "chess-pawn",
  "chess-queen",
  "chess-rook",
  "chevron-down",
  "chevron-down-circle",
  "chevron-down-square",
  "chevron-first",
  "chevron-last",
  "chevron-left",
  "chevron-left-circle",
  "chevron-left-square",
  "chevron-right",
  "chevron-right-circle",
  "chevron-right-square",
  "chevron-up",
  "chevron-up-circle",
  "chevron-up-square",
  "chevrons-down",
  "chevrons-down-up",
  "chevrons-down-up-offset",
  "chevrons-from-axis-dashed-horizontal",
  "chevrons-from-axis-dashed-vertical",
  "chevrons-from-axis-horizontal",
  "chevrons-from-axis-vertical",
  "chevrons-left",
  "chevrons-left-right",
  "chevrons-left-right-ellipsis",
  "chevrons-right",
  "chevrons-right-left",
  "chevrons-right-left-offset",
  "chevrons-to-axis-dashed-horizontal",
  "chevrons-to-axis-dashed-vertical",
  "chevrons-to-axis-horizontal",
  "chevrons-to-axis-vertical",
  "chevrons-up",
  "chevrons-up-down",
  "chocolate-bar",
  "church",
  "cigarette",
  "cigarette-off",
  "cinema",
  "circle",
  "circle-alert",
  "circle-arrow-down",
  "circle-arrow-down-left-exit",
  "circle-arrow-down-right-exit",
  "circle-arrow-left",
  "circle-arrow-out-down-left",
  "circle-arrow-out-down-right",
  "circle-arrow-out-up-left",
  "circle-arrow-out-up-right",
  "circle-arrow-right",
  "circle-arrow-up",
  "circle-arrow-up-left-exit",
  "circle-arrow-up-right-exit",
  "circle-bounce",
  "circle-check",
  "circle-check-big",
  "circle-chevron-down",
  "circle-chevron-left",
  "circle-chevron-right",
  "circle-chevron-up",
  "circle-chevrons-down",
  "circle-chevrons-left",
  "circle-chevrons-right",
  "circle-chevrons-up",
  "circle-dashed",
  "circle-dashed-check",
  "circle-divide",
  "circle-dollar-sign",
  "circle-dollar-sign-off",
  "circle-dot",
  "circle-dot-dashed",
  "circle-ellipsis",
  "circle-equal",
  "circle-euro",
  "circle-exclamation-point",
  "circle-fading-arrow-up",
  "circle-fading-check",
  "circle-fading-play",
  "circle-fading-plus",
  "circle-gauge",
  "circle-help",
  "circle-letter-a",
  "circle-letter-b",
  "circle-letter-c",
  "circle-letter-d",
  "circle-letter-e",
  "circle-letter-f",
  "circle-letter-g",
  "circle-letter-h",
  "circle-letter-i",
  "circle-letter-j",
  "circle-letter-k",
  "circle-letter-l",
  "circle-letter-m",
  "circle-letter-n",
  "circle-letter-o",
  "circle-letter-p",
  "circle-letter-p-off",
  "circle-letter-q",
  "circle-letter-r",
  "circle-letter-s",
  "circle-letter-t",
  "circle-letter-u",
  "circle-letter-v",
  "circle-letter-w",
  "circle-letter-x",
  "circle-letter-y",
  "circle-letter-z",
  "circle-list",
  "circle-minus",
  "circle-off",
  "circle-parking",
  "circle-parking-off",
  "circle-pause",
  "circle-percent",
  "circle-person-arms-spread",
  "circle-pile",
  "circle-play",
  "circle-plus",
  "circle-pound-sterling",
  "circle-power",
  "circle-question-mark",
  "circle-slash",
  "circle-slash-2",
  "circle-slashed",
  "circle-small",
  "circle-small-off",
  "circle-speed-lines",
  "circle-star",
  "circle-stop",
  "circle-user",
  "circle-user-round",
  "circle-x",
  "circles-small",
  "circuit-board",
  "citrus",
  "clapperboard",
  "clef-alto",
  "clef-bass",
  "clef-treble",
  "clipboard",
  "clipboard-check",
  "clipboard-clock",
  "clipboard-copy",
  "clipboard-edit",
  "clipboard-list",
  "clipboard-minus",
  "clipboard-paste",
  "clipboard-pen",
  "clipboard-pen-line",
  "clipboard-plus",
  "clipboard-signature",
  "clipboard-type",
  "clipboard-x",
  "clock",
  "clock-1",
  "clock-10",
  "clock-11",
  "clock-12",
  "clock-2",
  "clock-3",
  "clock-4",
  "clock-5",
  "clock-6",
  "clock-7",
  "clock-8",
  "clock-9",
  "clock-alert",
  "clock-arrow-down",
  "clock-arrow-left",
  "clock-arrow-right",
  "clock-arrow-up",
  "clock-check",
  "clock-exclamation-point",
  "clock-fading",
  "clock-plus",
  "clock-x",
  "closed-caption",
  "cloud",
  "cloud-alert",
  "cloud-backup",
  "cloud-check",
  "cloud-cog",
  "cloud-download",
  "cloud-drizzle",
  "cloud-exclamation-point",
  "cloud-fog",
  "cloud-hail",
  "cloud-lightning",
  "cloud-moon",
  "cloud-moon-rain",
  "cloud-off",
  "cloud-rain",
  "cloud-rain-wind",
  "cloud-snow",
  "cloud-sun",
  "cloud-sun-rain",
  "cloud-sync",
  "cloud-upload",
  "cloudy",
  "clover",
  "club",
  "code",
  "code-2",
  "code-square",
  "code-xml",
  "coffee",
  "cog",
  "coins",
  "columns",
  "columns-2",
  "columns-2-plus-left",
  "columns-2-plus-right",
  "columns-3",
  "columns-3-cog",
  "columns-4",
  "columns-settings",
  "combine",
  "command",
  "compass",
  "component",
  "computer",
  "concierge-bell",
  "cone",
  "construction",
  "contact",
  "contact-2",
  "contact-round",
  "container",
  "contrast",
  "cookie",
  "cooking-pot",
  "copy",
  "copy-check",
  "copy-minus",
  "copy-plus",
  "copy-slash",
  "copy-x",
  "copyleft",
  "copyright",
  "corner-down-left",
  "corner-down-right",
  "corner-left-down",
  "corner-left-up",
  "corner-right-down",
  "corner-right-up",
  "corner-up-left",
  "corner-up-right",
  "cpu",
  "cpu-ai",
  "creative-commons",
  "credit-card",
  "credit-card-check",
  "credit-card-minus",
  "credit-card-plus",
  "credit-card-reader",
  "credit-card-x",
  "croissant",
  "crop",
  "cross",
  "crosshair",
  "crown",
  "cuboid",
  "cup-soda",
  "cupcake",
  "curly-braces",
  "currency",
  "cylinder",
  "dam",
  "database",
  "database-arrow-down",
  "database-arrow-up",
  "database-backup",
  "database-check",
  "database-cog",
  "database-minus",
  "database-plus",
  "database-search",
  "database-x",
  "database-zap",
  "decimals-arrow-left",
  "decimals-arrow-right",
  "delete",
  "dessert",
  "diagram-flow-horizontal",
  "diagram-flow-vertical",
  "diagram-sankey",
  "diameter",
  "diamond",
  "diamond-minus",
  "diamond-percent",
  "diamond-plus",
  "dice-1",
  "dice-2",
  "dice-3",
  "dice-4",
  "dice-5",
  "dice-6",
  "dices",
  "diff",
  "disc",
  "disc-2",
  "disc-3",
  "disc-album",
  "display-port",
  "divide",
  "divide-circle",
  "divide-square",
  "dna",
  "dna-off",
  "dock",
  "dog",
  "doghouse",
  "dollar-sign",
  "dome",
  "donut",
  "door-closed",
  "door-closed-cog",
  "door-closed-locked",
  "door-closed-package",
  "door-open",
  "door-stairwell",
  "dot",
  "dot-square",
  "download",
  "download-cloud",
  "drafting-compass",
  "drama",
  "drill",
  "drone",
  "droplet",
  "droplet-off",
  "droplets",
  "drum",
  "drumstick",
  "duck",
  "dumbbell",
  "ear",
  "ear-off",
  "earbuds",
  "earbuds-off",
  "earth",
  "earth-lock",
  "eclipse",
  "edit",
  "edit-2",
  "edit-3",
  "egg",
  "egg-crack",
  "egg-fried",
  "egg-off",
  "eighth-note",
  "eighth-notes",
  "eject",
  "elevator",
  "ellipse",
  "ellipsis",
  "ellipsis-vertical",
  "emirati-dirham",
  "engine",
  "equal",
  "equal-approximately",
  "equal-approximately-not",
  "equal-not",
  "equal-square",
  "eraser",
  "ethernet-port",
  "euro",
  "ev-charger",
  "exclamation-mark",
  "expand",
  "external-link",
  "eye",
  "eye-closed",
  "eye-dashed",
  "eye-off",
  "face-angry",
  "face-expressionless",
  "face-grinning",
  "face-neutral",
  "face-slightly-frowning",
  "face-slightly-smiling",
  "face-slightly-smiling-plus",
  "factory",
  "fan",
  "fast-forward",
  "faucet",
  "feather",
  "fence",
  "ferris-wheel",
  "file",
  "file-archive",
  "file-audio",
  "file-audio-2",
  "file-axis-3-d",
  "file-axis-3d",
  "file-badge",
  "file-badge-2",
  "file-bar-chart",
  "file-bar-chart-2",
  "file-box",
  "file-braces",
  "file-braces-corner",
  "file-chart-column",
  "file-chart-column-increasing",
  "file-chart-line",
  "file-chart-pie",
  "file-check",
  "file-check-2",
  "file-check-corner",
  "file-clock",
  "file-code",
  "file-code-2",
  "file-code-corner",
  "file-cog",
  "file-cog-2",
  "file-database",
  "file-diff",
  "file-digit",
  "file-down",
  "file-edit",
  "file-exclamation-point",
  "file-headphone",
  "file-heart",
  "file-image",
  "file-input",
  "file-json",
  "file-json-2",
  "file-key",
  "file-key-2",
  "file-line-chart",
  "file-lock",
  "file-lock-2",
  "file-minus",
  "file-minus-2",
  "file-minus-corner",
  "file-music",
  "file-output",
  "file-pen",
  "file-pen-line",
  "file-pie-chart",
  "file-play",
  "file-plus",
  "file-plus-2",
  "file-plus-corner",
  "file-question",
  "file-question-mark",
  "file-scan",
  "file-search",
  "file-search-2",
  "file-search-corner",
  "file-signal",
  "file-signature",
  "file-sliders",
  "file-spreadsheet",
  "file-stack",
  "file-symlink",
  "file-terminal",
  "file-text",
  "file-text-sparkles",
  "file-type",
  "file-type-2",
  "file-type-corner",
  "file-up",
  "file-user",
  "file-video",
  "file-video-2",
  "file-video-camera",
  "file-volume",
  "file-volume-2",
  "file-warning",
  "file-x",
  "file-x-2",
  "file-x-corner",
  "files",
  "film",
  "filter",
  "filter-x",
  "fingerprint",
  "fingerprint-pattern",
  "fire-extinguisher",
  "fish",
  "fish-off",
  "fish-symbol",
  "fishing-hook",
  "fishing-rod",
  "flag",
  "flag-off",
  "flag-triangle-left",
  "flag-triangle-right",
  "flame",
  "flame-kindling",
  "flashlight",
  "flashlight-off",
  "flask-conical",
  "flask-conical-off",
  "flask-round",
  "flip-horizontal",
  "flip-horizontal-2",
  "flip-vertical",
  "flip-vertical-2",
  "flower",
  "flower-2",
  "focus",
  "fold-horizontal",
  "fold-vertical",
  "folder",
  "folder-archive",
  "folder-bookmark",
  "folder-box",
  "folder-check",
  "folder-clock",
  "folder-closed",
  "folder-code",
  "folder-cog",
  "folder-cog-2",
  "folder-dot",
  "folder-down",
  "folder-edit",
  "folder-git",
  "folder-git-2",
  "folder-heart",
  "folder-input",
  "folder-kanban",
  "folder-key",
  "folder-lock",
  "folder-minus",
  "folder-network",
  "folder-open",
  "folder-open-dot",
  "folder-output",
  "folder-pen",
  "folder-plus",
  "folder-plus-corner",
  "folder-root",
  "folder-search",
  "folder-search-2",
  "folder-symlink",
  "folder-sync",
  "folder-tree",
  "folder-up",
  "folder-user",
  "folder-users",
  "folder-x",
  "folders",
  "football",
  "football-helmet",
  "footprints",
  "fork-knife",
  "fork-knife-crossed",
  "forklift",
  "form",
  "form-input",
  "forward",
  "frame",
  "frown",
  "fuel",
  "fullscreen",
  "function-square",
  "funnel",
  "funnel-plus",
  "funnel-x",
  "galaxy",
  "gallery-horizontal",
  "gallery-horizontal-end",
  "gallery-thumbnails",
  "gallery-vertical",
  "gallery-vertical-end",
  "gamepad",
  "gamepad-2",
  "gamepad-directional",
  "gantt-chart",
  "gantt-chart-square",
  "gap-horizontal",
  "gap-vertical",
  "gauge",
  "gauge-circle",
  "gavel",
  "gem",
  "georgian-lari",
  "germ",
  "germ-off",
  "ghost",
  "gift",
  "git-branch",
  "git-branch-minus",
  "git-branch-plus",
  "git-commit",
  "git-commit-horizontal",
  "git-commit-vertical",
  "git-compare",
  "git-compare-arrows",
  "git-fork",
  "git-graph",
  "git-merge",
  "git-merge-conflict",
  "git-pull-request",
  "git-pull-request-arrow",
  "git-pull-request-closed",
  "git-pull-request-create",
  "git-pull-request-create-arrow",
  "git-pull-request-draft",
  "glass-water",
  "glasses",
  "globe",
  "globe-2",
  "globe-ban",
  "globe-check",
  "globe-clock",
  "globe-code",
  "globe-lock",
  "globe-off",
  "globe-plus",
  "globe-x",
  "goal",
  "golf-ball",
  "gpu",
  "grab",
  "graduation-cap",
  "grape",
  "graph-hub",
  "graph-path",
  "graph-ring",
  "graph-star",
  "grid",
  "grid-2-x-2",
  "grid-2-x-2-check",
  "grid-2-x-2-plus",
  "grid-2-x-2-x",
  "grid-2x2",
  "grid-2x2-check",
  "grid-2x2-plus",
  "grid-2x2-x",
  "grid-3-x-2",
  "grid-3-x-3",
  "grid-3-x-3-off",
  "grid-3x2",
  "grid-3x3",
  "grid-3x3-off",
  "grid-lines",
  "grid-lines-horizontal",
  "grid-lines-vertical",
  "grip",
  "grip-horizontal",
  "grip-vertical",
  "groceries",
  "group",
  "guitar",
  "guitar-electric",
  "half-note",
  "ham",
  "hamburger",
  "hammer",
  "hammer-ball-peen",
  "hand",
  "hand-coins",
  "hand-fist",
  "hand-grab",
  "hand-heart",
  "hand-helping",
  "hand-metal",
  "hand-platter",
  "hand-truck",
  "handbag",
  "handle-bottom-right",
  "hands-folded",
  "handshake",
  "hard-drive",
  "hard-drive-download",
  "hard-drive-upload",
  "hard-hat",
  "hash",
  "hat-glasses",
  "haze",
  "hd",
  "hdmi-port",
  "heading",
  "heading-1",
  "heading-2",
  "heading-3",
  "heading-4",
  "heading-5",
  "heading-6",
  "headphone-off",
  "headphones",
  "headset",
  "heart",
  "heart-crack",
  "heart-handshake",
  "heart-minus",
  "heart-off",
  "heart-plus",
  "heart-pulse",
  "heart-x",
  "heater",
  "helicopter",
  "help-circle",
  "helping-hand",
  "hexagon",
  "highlighter",
  "hiking-stick",
  "history",
  "hockey-stick",
  "hole",
  "home",
  "hop",
  "hop-off",
  "hospital",
  "hot-air-balloon",
  "hotel",
  "hourglass",
  "hourglass-cog",
  "house",
  "house-arrow-left",
  "house-arrow-right",
  "house-cog",
  "house-crack-ground",
  "house-heart",
  "house-plug",
  "house-plus",
  "house-plus-center",
  "house-wifi",
  "houses",
  "ice-cream",
  "ice-cream-2",
  "ice-cream-bowl",
  "ice-cream-cone",
  "ice-hockey",
  "ice-skate",
  "id-card",
  "id-card-lanyard",
  "image",
  "image-down",
  "image-exclamation-point",
  "image-minus",
  "image-off",
  "image-play",
  "image-plus",
  "image-sparkles",
  "image-up",
  "image-upscale",
  "images",
  "import",
  "inbox",
  "indent",
  "indent-decrease",
  "indent-increase",
  "indian-rupee",
  "infinity",
  "info",
  "inspect",
  "inspection-panel",
  "italic",
  "iteration-ccw",
  "iteration-cw",
  "iv-bag",
  "jacket",
  "japanese-yen",
  "joystick",
  "kanban",
  "kanban-square",
  "kanban-square-dashed",
  "kayak",
  "kazakh-tenge",
  "key",
  "key-round",
  "key-square",
  "keyboard",
  "keyboard-music",
  "keyboard-off",
  "lambda",
  "lamp",
  "lamp-ceiling",
  "lamp-desk",
  "lamp-floor",
  "lamp-wall-down",
  "lamp-wall-up",
  "land-plot",
  "landmark",
  "languages",
  "laptop",
  "laptop-2",
  "laptop-minimal",
  "laptop-minimal-check",
  "laptop-minimal-off",
  "laptop-minimal-x",
  "laser",
  "lasso",
  "lasso-select",
  "laugh",
  "layer-arrow-down",
  "layer-arrow-up",
  "layers",
  "layers-2",
  "layers-3",
  "layers-arrow-down",
  "layers-arrow-up",
  "layers-minus",
  "layers-plus",
  "layout",
  "layout-arrow-down",
  "layout-arrow-right",
  "layout-dashboard",
  "layout-freeform",
  "layout-grid",
  "layout-grid-circles",
  "layout-grid-plus",
  "layout-list",
  "layout-panel-left",
  "layout-panel-top",
  "layout-template",
  "leaf",
  "leafy-green",
  "leather",
  "leather-off",
  "lectern",
  "lens",
  "lens-concave",
  "lens-convex",
  "letter-a",
  "letter-b",
  "letter-c",
  "letter-d",
  "letter-e",
  "letter-f",
  "letter-g",
  "letter-h",
  "letter-i",
  "letter-j",
  "letter-k",
  "letter-l",
  "letter-m",
  "letter-n",
  "letter-o",
  "letter-p",
  "letter-q",
  "letter-r",
  "letter-s",
  "letter-spacing",
  "letter-t",
  "letter-text",
  "letter-u",
  "letter-v",
  "letter-w",
  "letter-x",
  "letter-y",
  "letter-z",
  "letters",
  "library",
  "library-big",
  "library-square",
  "life-buoy",
  "ligature",
  "lightbulb",
  "lightbulb-off",
  "lighthouse",
  "line-chart",
  "line-dot-bottom-vertical",
  "line-dot-left-horizontal",
  "line-dot-right-horizontal",
  "line-dot-top-vertical",
  "line-height",
  "line-squiggle",
  "line-style",
  "link",
  "link-2",
  "link-2-off",
  "link-broken",
  "link-horizontal",
  "link-horizontal-broken",
  "link-horizontal-off",
  "link-interlocked",
  "link-off",
  "list",
  "list-check",
  "list-checks",
  "list-chevrons-down-up",
  "list-chevrons-up-down",
  "list-clock",
  "list-collapse",
  "list-end",
  "list-filter",
  "list-filter-plus",
  "list-indent-decrease",
  "list-indent-increase",
  "list-minus",
  "list-music",
  "list-ordered",
  "list-plus",
  "list-restart",
  "list-sort-ascending",
  "list-sort-descending",
  "list-start",
  "list-todo",
  "list-tree",
  "list-video",
  "list-x",
  "list-x-corner",
  "loader",
  "loader-2",
  "loader-circle",
  "loader-pinwheel",
  "locate",
  "locate-fixed",
  "locate-off",
  "location-edit",
  "lock",
  "lock-keyhole",
  "lock-keyhole-open",
  "lock-open",
  "log-in",
  "log-out",
  "logs",
  "lollipop",
  "luggage",
  "m-square",
  "magnet",
  "mail",
  "mail-alert",
  "mail-badge",
  "mail-check",
  "mail-clock",
  "mail-dot",
  "mail-exclamation-point",
  "mail-minus",
  "mail-open",
  "mail-pen",
  "mail-plus",
  "mail-question",
  "mail-question-mark",
  "mail-search",
  "mail-send",
  "mail-warning",
  "mail-x",
  "mailbox",
  "mails",
  "mango",
  "map",
  "map-minus",
  "map-pin",
  "map-pin-check",
  "map-pin-check-inside",
  "map-pin-house",
  "map-pin-minus",
  "map-pin-minus-inside",
  "map-pin-off",
  "map-pin-pen",
  "map-pin-plus",
  "map-pin-plus-inside",
  "map-pin-search",
  "map-pin-x",
  "map-pin-x-inside",
  "map-pinned",
  "map-plus",
  "margin",
  "margin-bottom",
  "margin-horizontal",
  "margin-left",
  "margin-right",
  "margin-top",
  "margin-vertical",
  "mars",
  "mars-stroke",
  "martini",
  "maximize",
  "maximize-2",
  "medal",
  "megaphone",
  "megaphone-off",
  "meh",
  "memory-stick",
  "menu",
  "menu-square",
  "merge",
  "message-circle",
  "message-circle-alert",
  "message-circle-check",
  "message-circle-code",
  "message-circle-dashed",
  "message-circle-dashed-check",
  "message-circle-exclamation-point",
  "message-circle-heart",
  "message-circle-more",
  "message-circle-off",
  "message-circle-plus",
  "message-circle-question",
  "message-circle-question-mark",
  "message-circle-reply",
  "message-circle-text",
  "message-circle-warning",
  "message-circle-x",
  "message-square",
  "message-square-alert",
  "message-square-check",
  "message-square-code",
  "message-square-dashed",
  "message-square-diff",
  "message-square-dot",
  "message-square-exclamation-point",
  "message-square-heart",
  "message-square-lock",
  "message-square-more",
  "message-square-off",
  "message-square-plus",
  "message-square-quote",
  "message-square-reply",
  "message-square-share",
  "message-square-text",
  "message-square-warning",
  "message-square-x",
  "messages-circle",
  "messages-square",
  "metronome",
  "mic",
  "mic-2",
  "mic-audio-lines",
  "mic-off",
  "mic-signal",
  "mic-vocal",
  "microchip",
  "microscope",
  "microwave",
  "midi-port",
  "milestone",
  "milk",
  "milk-off",
  "minimize",
  "minimize-2",
  "minus",
  "minus-circle",
  "minus-square",
  "mirror-rectangular",
  "mirror-round",
  "monitor",
  "monitor-activity",
  "monitor-check",
  "monitor-cloud",
  "monitor-cog",
  "monitor-dot",
  "monitor-down",
  "monitor-off",
  "monitor-pause",
  "monitor-pc",
  "monitor-play",
  "monitor-smartphone",
  "monitor-speaker",
  "monitor-stop",
  "monitor-up",
  "monitor-x",
  "moon",
  "moon-star",
  "mop",
  "mop-sparkles",
  "moped",
  "more-horizontal",
  "more-vertical",
  "mosque",
  "motorbike",
  "mound-shovel",
  "mountain",
  "mountain-snow",
  "mouse",
  "mouse-left",
  "mouse-off",
  "mouse-pointer",
  "mouse-pointer-2",
  "mouse-pointer-2-off",
  "mouse-pointer-ban",
  "mouse-pointer-click",
  "mouse-pointer-square-dashed",
  "mouse-right",
  "mouth",
  "mouth-off",
  "move",
  "move-3-d",
  "move-3d",
  "move-diagonal",
  "move-diagonal-2",
  "move-down",
  "move-down-left",
  "move-down-right",
  "move-horizontal",
  "move-left",
  "move-right",
  "move-up",
  "move-up-left",
  "move-up-right",
  "move-vertical",
  "music",
  "music-2",
  "music-3",
  "music-4",
  "navigation",
  "navigation-2",
  "navigation-2-off",
  "navigation-off",
  "navigation-vertical",
  "navigation-vertical-off",
  "nepali-rupee",
  "network",
  "newspaper",
  "nfc",
  "nigerian-naira",
  "non-binary",
  "notebook",
  "notebook-dot",
  "notebook-pen",
  "notebook-tabs",
  "notebook-text",
  "notepad-text",
  "notepad-text-dashed",
  "numbers",
  "nut",
  "nut-off",
  "octagon",
  "octagon-alert",
  "octagon-exclamation-point",
  "octagon-minus",
  "octagon-pause",
  "octagon-x",
  "omega",
  "opacity",
  "option",
  "orbit",
  "origami",
  "outdent",
  "package",
  "package-2",
  "package-arrow-bend-up-left",
  "package-check",
  "package-minus",
  "package-open",
  "package-pen",
  "package-plus",
  "package-question-mark",
  "package-search",
  "package-x",
  "paint-bucket",
  "paint-gun",
  "paint-roller",
  "paintbrush",
  "paintbrush-2",
  "paintbrush-vertical",
  "palette",
  "palmtree",
  "panda",
  "panel-bottom",
  "panel-bottom-close",
  "panel-bottom-dashed",
  "panel-bottom-inactive",
  "panel-bottom-open",
  "panel-left",
  "panel-left-close",
  "panel-left-dashed",
  "panel-left-inactive",
  "panel-left-open",
  "panel-left-right-dashed",
  "panel-right",
  "panel-right-close",
  "panel-right-dashed",
  "panel-right-inactive",
  "panel-right-open",
  "panel-top",
  "panel-top-bottom-dashed",
  "panel-top-close",
  "panel-top-dashed",
  "panel-top-inactive",
  "panel-top-open",
  "panels-left-bottom",
  "panels-left-right",
  "panels-right-bottom",
  "panels-top-bottom",
  "panels-top-left",
  "paper-bag",
  "paperclip",
  "parallelogram",
  "parasol",
  "parentheses",
  "park",
  "parking-circle",
  "parking-circle-off",
  "parking-meter",
  "parking-square",
  "parking-square-off",
  "party-popper",
  "pause",
  "pause-circle",
  "pause-octagon",
  "paw-print",
  "pc-case",
  "pen",
  "pen-box",
  "pen-line",
  "pen-off",
  "pen-square",
  "pen-tool",
  "pencil",
  "pencil-line",
  "pencil-off",
  "pencil-ruler",
  "pencil-sparkles",
  "pentagon",
  "percent",
  "percent-circle",
  "percent-diamond",
  "percent-square",
  "perfume-bottle",
  "person",
  "person-arms-spread",
  "person-cycling",
  "person-ellipse",
  "person-height",
  "person-running",
  "person-sitting",
  "person-standing",
  "person-swimming",
  "person-walking",
  "person-walking-cane",
  "person-walking-stick",
  "person-wheelchair",
  "person-wheelchair-mobility",
  "persons-holding-hands",
  "phi",
  "philippine-peso",
  "phone",
  "phone-call",
  "phone-forwarded",
  "phone-incoming",
  "phone-log",
  "phone-missed",
  "phone-off",
  "phone-outgoing",
  "pi",
  "pi-square",
  "piano",
  "pickaxe",
  "picture-in-picture",
  "picture-in-picture-2",
  "pie-chart",
  "piggy-bank",
  "pilcrow",
  "pilcrow-left",
  "pilcrow-right",
  "pilcrow-square",
  "pill",
  "pill-bottle",
  "pin",
  "pin-off",
  "pipette",
  "pizza",
  "plane",
  "plane-landing",
  "plane-off",
  "plane-takeoff",
  "plant-pot",
  "play",
  "play-circle",
  "play-off",
  "play-square",
  "playing-card",
  "playing-cards",
  "playing-cards-fan",
  "plug",
  "plug-2",
  "plug-zap",
  "plug-zap-2",
  "plus",
  "plus-circle",
  "plus-square",
  "pocket-knife",
  "podcast",
  "podium",
  "pointer",
  "pointer-off",
  "popcorn",
  "popsicle",
  "pound-sterling",
  "power",
  "power-circle",
  "power-off",
  "power-square",
  "presentation",
  "printer",
  "printer-3-d",
  "printer-3d",
  "printer-check",
  "printer-x",
  "projector",
  "proportions",
  "puzzle",
  "pyramid",
  "qr-code",
  "question-mark",
  "quote",
  "rabbit",
  "radar",
  "radiation",
  "radical",
  "radio",
  "radio-off",
  "radio-receiver",
  "radio-tower",
  "radius",
  "rainbow",
  "rat",
  "ratio",
  "receipt",
  "receipt-cent",
  "receipt-euro",
  "receipt-indian-rupee",
  "receipt-japanese-yen",
  "receipt-pound-sterling",
  "receipt-russian-ruble",
  "receipt-swiss-franc",
  "receipt-text",
  "receipt-turkish-lira",
  "rectangle-circle",
  "rectangle-ellipsis",
  "rectangle-goggles",
  "rectangle-horizontal",
  "rectangle-horizontal-play",
  "rectangle-horizontal-plus",
  "rectangle-landscape-play",
  "rectangle-vertical",
  "rectangle-vertical-arrow-down",
  "recycle",
  "redo",
  "redo-2",
  "redo-dot",
  "refresh-ccw",
  "refresh-ccw-dot",
  "refresh-cw",
  "refresh-cw-off",
  "refrigerator",
  "regex",
  "remove-formatting",
  "repeat",
  "repeat-1",
  "repeat-2",
  "repeat-off",
  "replace",
  "replace-all",
  "reply",
  "reply-all",
  "rewind",
  "ribbon",
  "road",
  "robot-arm",
  "robot-vacuum",
  "rocket",
  "rocking-chair",
  "roller-coaster",
  "rose",
  "rotate-3-d",
  "rotate-3d",
  "rotate-ccw",
  "rotate-ccw-clock",
  "rotate-ccw-key",
  "rotate-ccw-square",
  "rotate-cw",
  "rotate-cw-clock",
  "rotate-cw-fading-clock",
  "rotate-cw-square",
  "route",
  "route-arrow-right",
  "route-off",
  "router",
  "rows",
  "rows-2",
  "rows-2-plus-bottom",
  "rows-2-plus-top",
  "rows-3",
  "rows-4",
  "rss",
  "rugby-ball",
  "ruler",
  "ruler-dimension-line",
  "russian-ruble",
  "sailboat",
  "salad",
  "sandwich",
  "satellite",
  "satellite-dish",
  "saudi-riyal",
  "save",
  "save-all",
  "save-check",
  "save-off",
  "save-pen",
  "save-plus",
  "scale",
  "scale-3-d",
  "scale-3d",
  "scaling",
  "scan",
  "scan-barcode",
  "scan-box",
  "scan-eye",
  "scan-face",
  "scan-heart",
  "scan-line",
  "scan-qr-code",
  "scan-search",
  "scan-square",
  "scan-text",
  "scatter-chart",
  "school",
  "school-2",
  "scissors",
  "scissors-line-dashed",
  "scissors-square",
  "scissors-square-dashed-bottom",
  "scooter",
  "scratch-blocks",
  "screen-share",
  "screen-share-off",
  "screw",
  "screwdriver",
  "scroll",
  "scroll-text",
  "search",
  "search-alert",
  "search-check",
  "search-code",
  "search-exclamation-point",
  "search-plus",
  "search-slash",
  "search-sparkles",
  "search-x",
  "section",
  "send",
  "send-horizonal",
  "send-horizontal",
  "send-to-back",
  "separator-horizontal",
  "separator-vertical",
  "server",
  "server-cog",
  "server-crash",
  "server-nas",
  "server-off",
  "server-plus",
  "settings",
  "settings-2",
  "shapes",
  "share",
  "share-2",
  "sheet",
  "shell",
  "shelving-unit",
  "shield",
  "shield-alert",
  "shield-arrow-right-enter",
  "shield-ban",
  "shield-check",
  "shield-close",
  "shield-cog",
  "shield-cog-corner",
  "shield-ellipsis",
  "shield-exclamation-point",
  "shield-half",
  "shield-house",
  "shield-keyhole",
  "shield-lock",
  "shield-minus",
  "shield-off",
  "shield-plus",
  "shield-question",
  "shield-question-mark",
  "shield-user",
  "shield-x",
  "ship",
  "ship-cargo",
  "ship-wheel",
  "shirt",
  "shopping-bag",
  "shopping-basket",
  "shopping-cart",
  "shopping-cart-minus",
  "shopping-cart-plus",
  "shovel",
  "shower-head",
  "shredder",
  "shrimp",
  "shrimp-off",
  "shrink",
  "shrub",
  "shuffle",
  "shuttlecock",
  "sidebar",
  "sidebar-close",
  "sidebar-open",
  "sigma",
  "sigma-square",
  "signal",
  "signal-high",
  "signal-low",
  "signal-medium",
  "signal-zero",
  "signature",
  "signpost",
  "signpost-big",
  "siren",
  "siren-off",
  "sixteenth-notes",
  "skip-back",
  "skip-forward",
  "skull",
  "slash",
  "slash-square",
  "slice",
  "sliders",
  "sliders-horizontal",
  "sliders-vertical",
  "smartphone",
  "smartphone-charging",
  "smartphone-nfc",
  "smartphone-user-round",
  "smile",
  "smile-plus",
  "snail",
  "snowflake",
  "soap-dispenser-droplet",
  "sofa",
  "solar-panel",
  "sort-asc",
  "sort-desc",
  "soup",
  "space",
  "spade",
  "sparkle",
  "sparkles",
  "speaker",
  "speech",
  "spell-check",
  "spell-check-2",
  "spline",
  "spline-pointer",
  "split",
  "split-square-horizontal",
  "split-square-vertical",
  "spool",
  "sport-shoe",
  "spotlight",
  "spray-can",
  "sprout",
  "square",
  "square-activity",
  "square-arrow-down",
  "square-arrow-down-enter",
  "square-arrow-down-exit",
  "square-arrow-down-left",
  "square-arrow-down-left-enter",
  "square-arrow-down-left-exit",
  "square-arrow-down-right",
  "square-arrow-down-right-enter",
  "square-arrow-down-right-exit",
  "square-arrow-left",
  "square-arrow-left-enter",
  "square-arrow-left-exit",
  "square-arrow-out-down-left",
  "square-arrow-out-down-right",
  "square-arrow-out-up-left",
  "square-arrow-out-up-right",
  "square-arrow-right",
  "square-arrow-right-enter",
  "square-arrow-right-exit",
  "square-arrow-up",
  "square-arrow-up-enter",
  "square-arrow-up-exit",
  "square-arrow-up-left",
  "square-arrow-up-left-enter",
  "square-arrow-up-left-exit",
  "square-arrow-up-right",
  "square-arrow-up-right-enter",
  "square-arrow-up-right-exit",
  "square-asterisk",
  "square-axis-dashed-horizontal",
  "square-axis-dashed-vertical",
  "square-axis-horizontal",
  "square-axis-vertical",
  "square-bookmark",
  "square-bottom-dashed-scissors",
  "square-centerline-dashed-horizontal",
  "square-centerline-dashed-vertical",
  "square-chart-gantt",
  "square-check",
  "square-check-big",
  "square-chevron-down",
  "square-chevron-left",
  "square-chevron-right",
  "square-chevron-up",
  "square-chevrons-down",
  "square-chevrons-left",
  "square-chevrons-right",
  "square-chevrons-up",
  "square-code",
  "square-dashed",
  "square-dashed-bottom",
  "square-dashed-bottom-code",
  "square-dashed-kanban",
  "square-dashed-mouse-pointer",
  "square-dashed-plus",
  "square-dashed-search",
  "square-dashed-text",
  "square-dashed-top-solid",
  "square-dashed-x",
  "square-dashed-x-corner",
  "square-dimensions",
  "square-divide",
  "square-dot",
  "square-equal",
  "square-exclamation-point",
  "square-function",
  "square-gantt-chart",
  "square-kanban",
  "square-kanban-plus",
  "square-letter-a",
  "square-letter-b",
  "square-letter-c",
  "square-letter-d",
  "square-letter-e",
  "square-letter-f",
  "square-letter-g",
  "square-letter-h",
  "square-letter-i",
  "square-letter-j",
  "square-letter-k",
  "square-letter-l",
  "square-letter-m",
  "square-letter-n",
  "square-letter-o",
  "square-letter-p",
  "square-letter-p-off",
  "square-letter-q",
  "square-letter-r",
  "square-letter-s",
  "square-letter-t",
  "square-letter-u",
  "square-letter-v",
  "square-letter-w",
  "square-letter-x",
  "square-letter-y",
  "square-letter-z",
  "square-library",
  "square-list",
  "square-m",
  "square-menu",
  "square-minus",
  "square-mouse-pointer",
  "square-off",
  "square-padding",
  "square-padding-bottom",
  "square-padding-horizontal",
  "square-padding-left",
  "square-padding-right",
  "square-padding-top",
  "square-padding-vertical",
  "square-parking",
  "square-parking-off",
  "square-pause",
  "square-pen",
  "square-percent",
  "square-pi",
  "square-pilcrow",
  "square-play",
  "square-plus",
  "square-plus-corner",
  "square-power",
  "square-radical",
  "square-round-corner",
  "square-scissors",
  "square-sigma",
  "square-slash",
  "square-sparkles",
  "square-split-horizontal",
  "square-split-vertical",
  "square-square",
  "square-stack",
  "square-star",
  "square-stop",
  "square-terminal",
  "square-text",
  "square-text-align-bottom-center",
  "square-text-align-bottom-left",
  "square-text-align-bottom-right",
  "square-text-align-middle-center",
  "square-text-align-middle-left",
  "square-text-align-middle-right",
  "square-text-align-top-center",
  "square-text-align-top-left",
  "square-text-align-top-right",
  "square-user",
  "square-user-round",
  "square-x",
  "squares-exclude",
  "squares-intersect",
  "squares-subtract",
  "squares-unite",
  "squircle",
  "squircle-dashed",
  "squirrel",
  "stairs-arrow-down-left",
  "stairs-arrow-up-right",
  "stamp",
  "star",
  "star-check",
  "star-half",
  "star-minus",
  "star-off",
  "star-plus",
  "star-x",
  "stars",
  "steering-wheel",
  "step-back",
  "step-forward",
  "stethoscope",
  "sticker",
  "sticky-note",
  "sticky-note-check",
  "sticky-note-minus",
  "sticky-note-off",
  "sticky-note-plus",
  "sticky-note-x",
  "sticky-notes",
  "stone",
  "stop-circle",
  "store",
  "stretch-horizontal",
  "stretch-vertical",
  "strikethrough",
  "stroke-line-cap-butt",
  "stroke-line-cap-round",
  "stroke-line-cap-square",
  "stroke-line-join-bevel",
  "stroke-line-join-miter",
  "stroke-line-join-round",
  "stroke-width",
  "subscript",
  "subtitles",
  "summary",
  "sun",
  "sun-dim",
  "sun-medium",
  "sun-moon",
  "sun-snow",
  "sunrise",
  "sunset",
  "superscript",
  "swatch-book",
  "swiss-franc",
  "switch-camera",
  "sword",
  "swords",
  "syringe",
  "table",
  "table-2",
  "table-cells-merge",
  "table-cells-split",
  "table-columns-split",
  "table-config",
  "table-dictionary",
  "table-of-contents",
  "table-properties",
  "table-rows-split",
  "table-tennis",
  "tablet",
  "tablet-smartphone",
  "tablets",
  "tag",
  "tag-cog",
  "tag-plus",
  "tag-x",
  "tags",
  "tally-1",
  "tally-2",
  "tally-3",
  "tally-4",
  "tally-5",
  "tangent",
  "target",
  "telescope",
  "tennis-ball",
  "tent",
  "tent-tree",
  "terminal",
  "terminal-square",
  "test-tube",
  "test-tube-2",
  "test-tube-diagonal",
  "test-tubes",
  "text",
  "text-align-center",
  "text-align-end",
  "text-align-justify",
  "text-align-justify-center",
  "text-align-justify-end",
  "text-align-justify-start",
  "text-align-start",
  "text-cursor",
  "text-cursor-input",
  "text-initial",
  "text-pen",
  "text-quote",
  "text-search",
  "text-select",
  "text-selection",
  "text-wrap",
  "theater",
  "thermometer",
  "thermometer-snowflake",
  "thermometer-sun",
  "thumbs-down",
  "thumbs-up",
  "tic-tac-toe",
  "ticket",
  "ticket-check",
  "ticket-minus",
  "ticket-percent",
  "ticket-plus",
  "ticket-slash",
  "ticket-x",
  "tickets",
  "tickets-plane",
  "timeline",
  "timer",
  "timer-off",
  "timer-reset",
  "toggle-left",
  "toggle-right",
  "toilet",
  "tombstone",
  "tool-case",
  "toolbox",
  "toothbrush",
  "toothbrush-sparkles",
  "tornado",
  "torus",
  "touchpad",
  "touchpad-off",
  "towel-rack",
  "tower-control",
  "toy-brick",
  "tractor",
  "traffic-cone",
  "trailer",
  "train",
  "train-front",
  "train-front-tunnel",
  "train-high-speed",
  "train-track",
  "tram-front",
  "transgender",
  "trash",
  "trash-2",
  "trash-leaf",
  "trash-off",
  "tree-deciduous",
  "tree-palm",
  "tree-pine",
  "trees",
  "trending-down",
  "trending-up",
  "trending-up-down",
  "triangle",
  "triangle-alert",
  "triangle-dashed",
  "triangle-exclamation-point",
  "triangle-right",
  "triangles-centerline-dashed-horizontal",
  "triangles-centerline-dashed-vertical",
  "trophy",
  "trowel",
  "truck",
  "truck-electric",
  "tube-lotion",
  "turkish-lira",
  "turntable",
  "turtle",
  "tv",
  "tv-2",
  "tv-minimal",
  "tv-minimal-play",
  "type",
  "type-outline",
  "umbrella",
  "umbrella-off",
  "underline",
  "undo",
  "undo-2",
  "undo-dot",
  "unfold-horizontal",
  "unfold-vertical",
  "ungroup",
  "university",
  "unlink",
  "unlink-2",
  "unlock",
  "unlock-keyhole",
  "unplug",
  "upload",
  "upload-cloud",
  "usb",
  "usb-c-port",
  "user",
  "user-2",
  "user-check",
  "user-check-2",
  "user-circle",
  "user-circle-2",
  "user-clock",
  "user-cog",
  "user-cog-2",
  "user-exclamation-point",
  "user-group",
  "user-key",
  "user-lock",
  "user-minus",
  "user-minus-2",
  "user-pen",
  "user-plus",
  "user-plus-2",
  "user-question-mark",
  "user-round",
  "user-round-arrow-left",
  "user-round-check",
  "user-round-clock",
  "user-round-cog",
  "user-round-exclamation-point",
  "user-round-group",
  "user-round-key",
  "user-round-minus",
  "user-round-pen",
  "user-round-plus",
  "user-round-question-mark",
  "user-round-search",
  "user-round-shield",
  "user-round-star",
  "user-round-stethoscope",
  "user-round-x",
  "user-search",
  "user-shield",
  "user-square",
  "user-square-2",
  "user-star",
  "user-x",
  "user-x-2",
  "users",
  "users-2",
  "users-collaboration",
  "users-round",
  "users-round-collaboration",
  "utensils",
  "utensils-crossed",
  "utility-pole",
  "van",
  "variable",
  "vault",
  "vector-polygon",
  "vector-square",
  "vegan",
  "venetian-mask",
  "venus",
  "venus-and-mars",
  "verified",
  "vibrate",
  "vibrate-off",
  "video",
  "video-off",
  "videotape",
  "view",
  "virus",
  "virus-off",
  "voicemail",
  "volcano",
  "volleyball",
  "volume",
  "volume-1",
  "volume-2",
  "volume-off",
  "volume-x",
  "vote",
  "wallet",
  "wallet-2",
  "wallet-cards",
  "wallet-minimal",
  "wallpaper",
  "wand",
  "wand-2",
  "wand-sparkles",
  "wardrobe",
  "warehouse",
  "warehouse-waves",
  "washing-machine",
  "watch",
  "waves",
  "waves-arrow-down",
  "waves-arrow-up",
  "waves-horizontal",
  "waves-ladder",
  "waves-vertical",
  "waypoints",
  "webcam",
  "webcam-off",
  "webhook",
  "webhook-off",
  "weight",
  "weight-tilde",
  "wheat",
  "wheat-off",
  "whistle",
  "whole-word",
  "wifi",
  "wifi-cog",
  "wifi-high",
  "wifi-lock",
  "wifi-low",
  "wifi-off",
  "wifi-pen",
  "wifi-sync",
  "wifi-zero",
  "wind",
  "wind-arrow-down",
  "wind-arrow-up",
  "wine",
  "wine-off",
  "workflow",
  "worm",
  "wrap-text",
  "wrench",
  "wrench-off",
  "x",
  "x-circle",
  "x-line-top",
  "x-octagon",
  "x-square",
  "zap",
  "zap-off",
  "zodiac-aquarius",
  "zodiac-aries",
  "zodiac-cancer",
  "zodiac-capricorn",
  "zodiac-gemini",
  "zodiac-leo",
  "zodiac-libra",
  "zodiac-ophiuchus",
  "zodiac-pisces",
  "zodiac-sagittarius",
  "zodiac-scorpio",
  "zodiac-taurus",
  "zodiac-virgo",
  "zoom-in",
  "zoom-out"
];

// iNNfo/packages/nn-core/src/schema/icons.ts
var VALID_ICONS = new Set(CONSOLE_ICONS);

// iNNfo/packages/nn-core/src/schema/metaschema.ts
var REQUIRED_BY_PRIMITIVE = {
  [CONCEPT_DEFINITION]: ["type"],
  [FIELD_DEFINITION]: ["concept", "type"],
  [MATRIX_DEFINITION]: ["source", "target"]
};

// iNNfo/packages/nn-core/src/changeset/types.ts
var CHANGE_OPS = [
  "update_field",
  "set_fields",
  "add_element",
  "remove_element",
  "rename_element",
  "rename_concept",
  "update_matrix_cell",
  "update_concept_text",
  "update_concept_field",
  "remove_matrix",
  "add_matrix",
  "comment",
  "add_model",
  "move_model",
  "move_source",
  "remove_model",
  "extract_instance",
  "freeze_slugs",
  "bump_version",
  "update_element_text",
  "produce_artifact",
  "repin_blueprint",
  "rename_field",
  "set_field_default",
  "review_gate",
  "close_model",
  "accept_warnings"
];
var ACCEPTABLE_WARNING_CODES = [
  "EVIDENCE_UNKNOWN",
  "UNIT_WITHOUT_RECORD",
  "MODEL_WITHOUT_FILE",
  "EVIDENCE_SOURCE_CHANGED",
  "EDITED_WITHOUT_RECORD"
];
function isChangeStatus(val) {
  return typeof val === "string" && [
    "proposed",
    "applied",
    "partially_applied",
    "rejected",
    "conflict",
    "withdrawn",
    "superseded"
  ].includes(val);
}
function isChangeOp(val) {
  return typeof val === "string" && CHANGE_OPS.includes(val);
}
function addModelProblems(change) {
  if (change.op !== "add_model") return [];
  const problems = [];
  const id = change.id;
  for (const key of ["from", "to", "base_hash"]) {
    if (change[key] !== void 0) {
      problems.push(`change "${id}": add_model must not carry "${key}"`);
    }
  }
  if (change.fields !== void 0 || change.slug !== void 0) {
    problems.push(`change "${id}": add_model must not carry element payload (slug, fields)`);
  }
  if (!change.blueprint_name) problems.push(`change "${id}": add_model requires "blueprint_name"`);
  if (!change.blueprint_url) problems.push(`change "${id}": add_model requires "blueprint_url"`);
  const target = change.target;
  const hierarchical = typeof change.concept === "string" && change.concept.trim() !== "";
  if (!target || target.includes("@") || target.includes("&") || target.includes("..") || /^[a-zA-Z]:/.test(target) || (hierarchical ? target.includes("\\") : /[\\/]/.test(target))) {
    problems.push(
      hierarchical ? `change "${id}": add_model target must be a hierarchical model id (no "@", "&", "..", backslashes, or absolute path)` : `change "${id}": add_model target must be a plain model id (no "@", "&", "..", path separators, or absolute path)`
    );
  }
  return problems;
}
function moveModelProblems(change) {
  if (change.op !== "move_model") return [];
  const problems = [];
  const id = change.id;
  const bareModelId = (value) => value.length > 0 && !value.includes("@") && !value.includes("&") && !value.includes("\\") && !value.includes("..") && !/^[a-zA-Z]:/.test(value) && value !== ".";
  const target = String(change.target ?? "").trim();
  if (!target || !bareModelId(target) || target.startsWith("/")) {
    problems.push(`change "${id}": move_model target must be the old instance model id`);
  }
  const to = String(change.to ?? "").trim();
  if (!to) problems.push(`change "${id}": move_model requires "to" (the new instance model id)`);
  else if (!bareModelId(to) || to.startsWith("/")) {
    problems.push(`change "${id}": move_model "to" must be the new instance model id`);
  }
  return problems;
}
function moveSourceProblems(change) {
  if (change.op !== "move_source") return [];
  const problems = [];
  const id = change.id;
  const unsafe = (value) => {
    if (value === "") return "is empty";
    if (value.startsWith("/")) return "starts at the domain root";
    if (/^[a-zA-Z]:/.test(value)) return "is absolute";
    if (value.includes("\\")) return 'uses a backslash (write the path with "/")';
    if (value.includes("..")) return "escapes the domain";
    if (value.includes("@") || value.includes("&"))
      return "addresses an element or a field, not a file";
    return void 0;
  };
  const target = String(change.target ?? "").trim();
  const targetProblem = unsafe(target);
  if (targetProblem !== void 0) {
    problems.push(`change "${id}": move_source target (the previous path) ${targetProblem}`);
  }
  const to = String(change.to ?? "").trim();
  if (!to) {
    problems.push(`change "${id}": move_source requires "to" (the new path)`);
  } else {
    const toProblem = unsafe(to);
    if (toProblem !== void 0) {
      problems.push(`change "${id}": move_source "to" ${toProblem}`);
    } else if (to === target) {
      problems.push(`change "${id}": move_source "to" is the same path as target`);
    }
  }
  if (change.from !== void 0) {
    problems.push(
      `change "${id}": move_source must not carry "from"; the previous path is target and the new one is "to"`
    );
  }
  for (const key of [
    "base_hash",
    "concept",
    "name",
    "knowledge_version",
    "blueprint_name",
    "blueprint_url",
    "slug",
    "fields",
    "seed"
  ]) {
    if (change[key] !== void 0) {
      problems.push(`change "${id}": move_source must not carry "${key}"`);
    }
  }
  return problems;
}
function removeModelProblems(change) {
  if (change.op !== "remove_model") return [];
  const problems = [];
  const id = change.id;
  for (const key of ["to", "from", "base_hash", "concept", "name", "knowledge_version"]) {
    if (change[key] !== void 0) {
      problems.push(`change "${id}": remove_model must not carry "${key}"`);
    }
  }
  if (change.fields !== void 0 || change.slug !== void 0) {
    problems.push(`change "${id}": remove_model must not carry element payload (slug, fields)`);
  }
  if (change.seed !== void 0) {
    problems.push(`change "${id}": seed is valid only on add_matrix`);
  }
  const target = String(change.target ?? "").trim();
  const bareModelId = target.length > 0 && !target.includes("@") && !target.includes("&") && !target.includes("\\") && !target.includes("..") && !/^[a-zA-Z]:/.test(target) && !target.startsWith("/");
  if (!bareModelId) {
    problems.push(`change "${id}": remove_model target must be the instance model id`);
  }
  return problems;
}
function extractInstanceProblems(change) {
  if (change.op !== "extract_instance") return [];
  const problems = [];
  const id = change.id;
  for (const key of ["from", "base_hash"]) {
    if (change[key] !== void 0) {
      problems.push(`change "${id}": extract_instance must not carry "${key}"`);
    }
  }
  if (change.fields !== void 0 || change.slug !== void 0) {
    problems.push(`change "${id}": extract_instance must not carry element payload (slug, fields)`);
  }
  if (!change.blueprint_name)
    problems.push(`change "${id}": extract_instance requires "blueprint_name"`);
  if (!change.blueprint_url)
    problems.push(`change "${id}": extract_instance requires "blueprint_url"`);
  const target = String(change.target ?? "").trim();
  const at = target.indexOf("@");
  const modelPart = at === -1 ? target : target.slice(0, at);
  const elementPart = at === -1 ? "" : target.slice(at + 1);
  const unsafe = (value) => value.includes("&") || value.includes("\\") || value.includes("..") || /^[a-zA-Z]:/.test(value) || value.startsWith("/");
  if (!modelPart || !elementPart || unsafe(modelPart) || unsafe(elementPart)) {
    problems.push(
      `change "${id}": extract_instance target must be the source element address (<compact-id>@<slug>)`
    );
  }
  const to = String(change.to ?? "").trim();
  if (!to)
    problems.push(`change "${id}": extract_instance requires "to" (the new instance model id)`);
  else if (unsafe(to) || to.startsWith("/") || to.endsWith("/") || to.includes("//")) {
    problems.push(`change "${id}": extract_instance "to" must be a valid instance model id`);
  }
  return problems;
}
function jsonObjectKeys(text2) {
  const keys = [];
  let depth = 0;
  let expectKey = false;
  for (let i = 0; i < text2.length; i++) {
    const ch = text2[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text2.length && text2[j] !== '"') j += text2[j] === "\\" ? 2 : 1;
      if (depth === 1 && expectKey) {
        keys.push(JSON.parse(text2.slice(i, j + 1)));
        expectKey = false;
      }
      i = j;
      continue;
    }
    if (ch === "{" || ch === "[") {
      depth++;
      if (ch === "{" && depth === 1) expectKey = true;
    } else if (ch === "}" || ch === "]") {
      depth--;
    } else if (ch === "," && depth === 1) {
      expectKey = true;
    }
  }
  return keys;
}
function parseFieldMap(raw, key, op = "set_fields") {
  if (raw === void 0) return { ok: false, reason: `${op} requires "${key}"` };
  const text2 = String(raw).trim();
  let parsed;
  try {
    parsed = JSON.parse(text2);
  } catch {
    return { ok: false, reason: `${op} "${key}" must be a JSON object of field -> value` };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: `${op} "${key}" must be a JSON object of field -> value` };
  }
  const keys = jsonObjectKeys(text2);
  if (keys.length === 0) {
    if (op === "add_element") return { ok: true, values: /* @__PURE__ */ new Map() };
    return { ok: false, reason: `${op} "${key}" must set at least one field` };
  }
  const seen = /* @__PURE__ */ new Set();
  const values = /* @__PURE__ */ new Map();
  for (const field of keys) {
    if (seen.has(field)) return { ok: false, reason: `${op} "${key}" repeats the field "${field}"` };
    seen.add(field);
    if (field.trim() === "" || field !== field.trim() || /[&@]/.test(field)) {
      return { ok: false, reason: `${op} "${key}" has an invalid field name "${field}"` };
    }
    const value = parsed[field];
    if (typeof value === "string") values.set(field, value);
    else if (typeof value === "number" || typeof value === "boolean")
      values.set(field, String(value));
    else
      return { ok: false, reason: `${op} "${key}".${field} must be a serialized value (a string)` };
  }
  return { ok: true, values };
}
function setFieldsEntries(change) {
  if (change.op !== "set_fields") return [];
  const to = parseFieldMap(change.to, "to");
  if (!to.ok) return [];
  const from = change.from !== void 0 ? parseFieldMap(change.from, "from") : void 0;
  if (from && !from.ok) return [];
  return [...to.values].map(([field, value]) => {
    const expected = from?.ok ? from.values.get(field) : void 0;
    return expected === void 0 ? { field, to: value } : { field, to: value, from: expected };
  });
}
function addElementFieldsEntries(change) {
  if (change.op !== "add_element" || change.to === void 0) return [];
  const to = parseFieldMap(change.to, "to", "add_element");
  return to.ok ? [...to.values].map(([field, value]) => ({ field, to: value })) : [];
}
var ACCEPTABLE_WARNING_SET = new Set(ACCEPTABLE_WARNING_CODES);
function acceptWarningsProblems(change) {
  if (change.op !== "accept_warnings") return [];
  const problems = [];
  const id = change.id;
  if (!change.target || change.target.includes("@") || change.target.includes("&") || change.target.includes("\\") || /\.[a-z0-9]+$/i.test(change.target)) {
    problems.push(`change "${id}": accept_warnings target must be a bare model id`);
  }
  const codes = change.codes ?? [];
  if (!Array.isArray(change.codes) || codes.length === 0) {
    problems.push(`change "${id}": accept_warnings requires a non-empty "codes" list`);
  } else {
    const seen = /* @__PURE__ */ new Set();
    for (const raw of codes) {
      const code = String(raw ?? "").trim();
      if (!ACCEPTABLE_WARNING_SET.has(code)) {
        problems.push(
          `change "${id}": accept_warnings code "${code}" is not an acceptable provenance warning (${ACCEPTABLE_WARNING_CODES.join(", ")})`
        );
      } else if (seen.has(code)) {
        problems.push(`change "${id}": accept_warnings repeats code "${code}"`);
      }
      seen.add(code);
    }
  }
  if (change.change_ids !== void 0) {
    if (!Array.isArray(change.change_ids) || change.change_ids.length === 0 || change.change_ids.some((c) => typeof c !== "string" || c.trim() === "")) {
      problems.push(
        `change "${id}": accept_warnings "change_ids" must be a non-empty list of change ids`
      );
    } else if (codes.includes("UNIT_WITHOUT_RECORD")) {
      problems.push(
        `change "${id}": accept_warnings cannot scope UNIT_WITHOUT_RECORD by "change_ids" (unit warnings carry no change id)`
      );
    }
  }
  if (!change.notes || String(change.notes).trim() === "") {
    problems.push(`change "${id}": accept_warnings requires "notes" explaining the acceptance`);
  }
  for (const key of [
    "from",
    "to",
    "base_hash",
    "fields",
    "slug",
    "concept",
    "name",
    "seed",
    "blueprint_name",
    "blueprint_url",
    "knowledge_version",
    "gate",
    "verdict",
    "reviewed_hash",
    "plan_hash"
  ]) {
    if (change[key] !== void 0) {
      problems.push(`change "${id}": accept_warnings must not carry "${key}"`);
    }
  }
  return problems;
}

// iNNfo/packages/nn-core/src/changeset/evidence.ts
var EVIDENCE_KEYWORDS = ["decision", "unknown"];
function isKeyword(value) {
  return EVIDENCE_KEYWORDS.includes(value.toLowerCase());
}
function evidenceKeywordInList(value) {
  const items = splitSourceFieldValue(value);
  if (items.length < 2) return null;
  for (const item of items) {
    if (isKeyword(item)) return item.toLowerCase();
  }
  return null;
}
function splitEvidence(value) {
  const keyword = evidenceKeywordInList(value);
  if (keyword) {
    throw new Error(
      `EVIDENCE_KEYWORD_IN_LIST: "${keyword}" is only valid alone in evidence; cite the document, or use the keyword by itself`
    );
  }
  return splitSourceFieldValue(value).map((item) => isKeyword(item) ? item.toLowerCase() : item);
}

// iNNfo/packages/nn-core/src/changeset/execution-facts.ts
function evidencePath(item) {
  const lower = item.toLowerCase();
  if (lower === "decision" || lower === "unknown") return void 0;
  return parseCitation(item)?.filePath ?? item.split("@")[0];
}
function evidencePaths(evidence) {
  let items;
  try {
    items = splitEvidence(evidence);
  } catch {
    return void 0;
  }
  if (items.length === 0) return void 0;
  const paths = [];
  for (const item of items) {
    const path6 = evidencePath(item);
    if (path6 === void 0) return void 0;
    paths.push(path6);
  }
  return paths;
}
function inheritedEvidenceShas(evidence, map) {
  if (!map) return void 0;
  const paths = evidencePaths(evidence);
  if (!paths) return void 0;
  const shas = [];
  for (const path6 of paths) {
    const sha = map[path6];
    if (typeof sha !== "string") return void 0;
    shas.push(sha);
  }
  return shas;
}

// iNNfo/packages/nn-core/src/changeset/parser.ts
var import_yaml6 = __toESM(require_dist(), 1);
function stripQuotes(str2) {
  const trimmed = str2.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "string") return parsed;
    } catch {
    }
    return trimmed.slice(1, -1);
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}
function parseJsonObject(str2) {
  const trimmed = str2.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return void 0;
  try {
    const parsed = JSON.parse(trimmed);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : void 0;
  } catch {
    return void 0;
  }
}
function parseStringArray(value) {
  if (!Array.isArray(value)) return void 0;
  return value.map((v) => String(v));
}
function parseFieldsValue(str2) {
  const trimmed = str2.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "object" && parsed !== null) {
        const out = {};
        for (const [k, v] of Object.entries(parsed)) {
          out[k] = String(v);
        }
        return out;
      }
    } catch {
    }
  }
  return void 0;
}
var CHANGESET_FRONTMATTER_INVALID = "CHANGESET_FRONTMATTER_INVALID";
function invalidFrontmatter(detail) {
  throw new Error(`${CHANGESET_FRONTMATTER_INVALID}: ${detail}`);
}
function validateFrontmatter(fm) {
  if (fm.level !== 3) {
    invalidFrontmatter("level must be 3");
  }
  const parent = fm.parent_spec;
  if (typeof parent !== "object" || parent === null || Array.isArray(parent)) {
    invalidFrontmatter("parent_spec must be an object with name and url");
  }
  const parentObj = parent;
  if (parentObj.name !== "changes") {
    invalidFrontmatter('parent_spec.name must be "changes"');
  }
  if (typeof parentObj.url !== "string" || parentObj.url.length === 0) {
    invalidFrontmatter("missing parent_spec.url");
  }
  if (typeof fm.spec_version !== "string" || fm.spec_version.length === 0) {
    invalidFrontmatter("missing spec_version");
  }
  if (typeof fm.blueprint_version !== "string" || fm.blueprint_version.length === 0) {
    invalidFrontmatter("missing blueprint_version");
  }
  if (!isChangeStatus(fm.status)) {
    invalidFrontmatter(
      "status must be one of proposed|applied|partially_applied|rejected|conflict|withdrawn|superseded"
    );
  }
  if (fm.atomic !== void 0 && typeof fm.atomic !== "boolean") {
    invalidFrontmatter("atomic must be true or false when present");
  }
  if (fm.run !== void 0 && (typeof fm.run !== "string" || fm.run.trim() === "")) {
    invalidFrontmatter('run must be a non-empty "<run-id>@<step-slug>" when present');
  }
  return fm;
}
function parseChangeset(rawContent) {
  const frontmatterMatch = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(
    rawContent.trimStart()
  );
  if (!frontmatterMatch) {
    invalidFrontmatter("missing frontmatter block");
  }
  const yamlText = frontmatterMatch[1];
  const body = frontmatterMatch[2];
  let parsedYaml;
  try {
    parsedYaml = (0, import_yaml6.parse)(yamlText);
  } catch {
    invalidFrontmatter("frontmatter is not valid YAML");
  }
  if (typeof parsedYaml !== "object" || parsedYaml === null || Array.isArray(parsedYaml)) {
    invalidFrontmatter("missing frontmatter block");
  }
  const frontmatter = validateFrontmatter(parsedYaml);
  const changeHeadingRegex = /^##\s+NN\s+Change:\s*(.+)$/i;
  const lines = body.split(/\r?\n/);
  const changes = [];
  let currentChange = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headingMatch = changeHeadingRegex.exec(line.trim());
    if (headingMatch) {
      if (currentChange && currentChange.id && currentChange.op && currentChange.target) {
        changes.push(currentChange);
      }
      currentChange = {
        id: headingMatch[1].trim()
      };
      continue;
    }
    if (!currentChange) continue;
    const propMatch = /^([a-zA-Z0-9_-]+)::\s*(.*)$/.exec(line.trim());
    if (!propMatch) continue;
    const key = propMatch[1].trim();
    const rawVal = propMatch[2].trim();
    switch (key) {
      case "op":
        if (!isChangeOp(rawVal)) {
          throw new Error(`Invalid changeset op: "${rawVal}"`);
        }
        currentChange.op = rawVal;
        break;
      case "target":
        currentChange.target = rawVal;
        break;
      case "from":
        currentChange.from = stripQuotes(rawVal);
        break;
      case "to":
        currentChange.to = stripQuotes(rawVal);
        break;
      case "base_hash":
        currentChange.base_hash = stripQuotes(rawVal);
        break;
      case "concept":
        currentChange.concept = rawVal;
        break;
      case "name":
        currentChange.name = stripQuotes(rawVal);
        break;
      case "slug":
        currentChange.slug = rawVal;
        break;
      case "fields": {
        const parsedObj = parseFieldsValue(rawVal);
        if (parsedObj) {
          currentChange.fields = parsedObj;
        }
        break;
      }
      case "author":
        currentChange.author = stripQuotes(rawVal);
        break;
      case "notes":
        currentChange.notes = stripQuotes(rawVal);
        break;
      case "evidence":
        currentChange.evidence = stripQuotes(rawVal);
        break;
      case "gate":
        currentChange.gate = stripQuotes(rawVal);
        break;
      case "verdict":
        currentChange.verdict = stripQuotes(rawVal);
        break;
      case "reviewed_hash":
        currentChange.reviewed_hash = stripQuotes(rawVal);
        break;
      case "plan_hash":
        currentChange.plan_hash = stripQuotes(rawVal);
        break;
      case "blueprint_name":
        currentChange.blueprint_name = stripQuotes(rawVal);
        break;
      case "blueprint_url":
        currentChange.blueprint_url = stripQuotes(rawVal);
        break;
      case "knowledge_version":
        currentChange.knowledge_version = stripQuotes(rawVal);
        break;
      case "applied_at":
        currentChange.applied_at = stripQuotes(rawVal);
        break;
      case "batch":
        currentChange.batch = stripQuotes(rawVal);
        break;
      case "status":
        if (!isChangeStatus(rawVal)) {
          throw new Error(`Invalid changeset status: "${rawVal}"`);
        }
        currentChange.status = rawVal;
        break;
      case "resolution":
        currentChange.resolution = stripQuotes(rawVal);
        break;
      case "resolved_slug":
        currentChange.resolved_slug = rawVal;
        break;
      case "resolved_target":
        currentChange.resolved_target = rawVal;
        break;
      case "evidence_sha256": {
        const shas = splitSourceFieldValue(rawVal);
        if (shas.length > 0) currentChange.evidence_sha256 = shas;
        break;
      }
      case "artifact_sha256":
        currentChange.artifact_sha256 = stripQuotes(rawVal);
        break;
      case "extracted_slugs": {
        const slugs = splitSourceFieldValue(rawVal);
        if (slugs.length > 0) currentChange.extracted_slugs = slugs;
        break;
      }
      case "slug_rekeys": {
        const rekeys = splitSourceFieldValue(rawVal);
        if (rekeys.length > 0) currentChange.slug_rekeys = rekeys;
        break;
      }
      case "unmet": {
        try {
          const unmet = JSON.parse(rawVal);
          if (Array.isArray(unmet)) currentChange.unmet = unmet.map(String);
        } catch {
        }
        break;
      }
      case "version_origin":
        currentChange.version_origin = stripQuotes(rawVal);
        break;
      case "basis": {
        const basis = parseJsonObject(rawVal);
        currentChange.basis = basis ?? { [rawVal]: "" };
        break;
      }
      case "codes": {
        const codes = splitSourceFieldValue(rawVal);
        if (codes.length > 0) currentChange.codes = codes;
        break;
      }
      case "change_ids": {
        const changeIds = splitSourceFieldValue(rawVal);
        if (changeIds.length > 0) currentChange.change_ids = changeIds;
        break;
      }
      case "provenance_accepted": {
        const parsedFact = parseJsonObject(rawVal);
        if (parsedFact && typeof parsedFact.model === "string" && typeof parsedFact.codes === "object" && parsedFact.codes !== null && !Array.isArray(parsedFact.codes) && typeof parsedFact.reviewer === "string" && typeof parsedFact.accepted_at === "string") {
          const codesRecord = {};
          for (const [k, v] of Object.entries(parsedFact.codes)) {
            if (typeof v === "number" && Number.isFinite(v)) codesRecord[k] = v;
          }
          const fact = {
            model: parsedFact.model,
            codes: codesRecord,
            reviewer: parsedFact.reviewer,
            accepted_at: parsedFact.accepted_at
          };
          if (Array.isArray(parsedFact.change_ids)) {
            fact.change_ids = parsedFact.change_ids.map((v) => String(v));
          }
          currentChange.provenance_accepted = fact;
        }
        break;
      }
      case "seed": {
        const parsedSeed = parseJsonObject(rawVal);
        if (parsedSeed) {
          const seed = {};
          const columns = parseStringArray(parsedSeed.columns);
          const rows = parseStringArray(parsedSeed.rows);
          if (columns) seed.columns = columns;
          if (rows) seed.rows = rows;
          currentChange.seed = seed;
        }
        break;
      }
      default:
        currentChange.rawKeys = currentChange.rawKeys ?? [];
        currentChange.rawKeys.push(key);
        break;
    }
  }
  if (currentChange && currentChange.id && currentChange.op && currentChange.target) {
    changes.push(currentChange);
  }
  const problems = changes.flatMap(addModelProblems);
  if (problems.length > 0) {
    throw new Error(`Invalid add_model change: ${problems.join("; ")}`);
  }
  const moveProblems = changes.flatMap(moveModelProblems);
  if (moveProblems.length > 0) {
    throw new Error(`Invalid move_model change: ${moveProblems.join("; ")}`);
  }
  const sourceMoveProblems = changes.flatMap(moveSourceProblems);
  if (sourceMoveProblems.length > 0) {
    throw new Error(`Invalid move_source change: ${sourceMoveProblems.join("; ")}`);
  }
  const extractProblems = changes.flatMap(extractInstanceProblems);
  if (extractProblems.length > 0) {
    throw new Error(`Invalid extract_instance change: ${extractProblems.join("; ")}`);
  }
  const removeProblems = changes.flatMap(removeModelProblems);
  if (removeProblems.length > 0) {
    throw new Error(`Invalid remove_model change: ${removeProblems.join("; ")}`);
  }
  const acceptProblems = changes.flatMap(acceptWarningsProblems);
  if (acceptProblems.length > 0) {
    throw new Error(`Invalid accept_warnings change: ${acceptProblems.join("; ")}`);
  }
  const hasGate = changes.some((c) => c.op === "review_gate");
  if (hasGate) {
    for (const key of ["author_kind", "origin", "reviewer"]) {
      if (frontmatter[key] === void 0 || frontmatter[key] === null) {
        throw new Error(
          `Invalid review_gate changeset: missing frontmatter "${key}" (required for verdicts)`
        );
      }
    }
  }
  return {
    frontmatter,
    changes,
    rawContent
  };
}

// iNNfo/packages/nn-core/src/lineage/snapshot-parses.ts
function parsedKnowledgeOf(parses, path6, content) {
  const known = parses?.knowledge.get(path6);
  if (known) return known;
  const parsed = parseKnowledge(content);
  parses?.knowledge.set(path6, parsed);
  return parsed;
}
function parsedChangesetOf(parses, path6, content) {
  if (parses?.changesets.has(path6)) return parses.changesets.get(path6);
  let doc;
  try {
    doc = parseChangeset(content);
  } catch {
    doc = null;
  }
  parses?.changesets.set(path6, doc);
  return doc;
}

// iNNfo/packages/nn-core/src/changelog/order.ts
function changeStamp(changeset) {
  return changesetStampOf(String(changeset ?? ""))?.stamp ?? "";
}
function changeSeq(changeset) {
  return changesetStampOf(String(changeset ?? ""))?.seq ?? 1;
}
function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function compareChanges(a, b) {
  const byAppliedAt = compareStrings(a.appliedAt ?? "", b.appliedAt ?? "");
  if (byAppliedAt !== 0) return byAppliedAt;
  const byStamp = compareStrings(changeStamp(a.changeset), changeStamp(b.changeset));
  if (byStamp !== 0) return byStamp;
  const bySeq = changeSeq(a.changeset) - changeSeq(b.changeset);
  if (bySeq !== 0) return bySeq;
  const byFile = compareStrings(a.changeset, b.changeset);
  if (byFile !== 0) return byFile;
  const byIndex = a.index - b.index;
  if (byIndex !== 0) return byIndex;
  return (a.subIndex ?? -1) - (b.subIndex ?? -1);
}

// iNNfo/packages/nn-core/src/changeset/resolved-target.ts
var VERSION_TOKEN_RE3 = /_V_\d+-\d+-\d+$/;
function canonicalUnitModelId(model) {
  return String(model ?? "").trim().replace(VERSION_TOKEN_RE3, "");
}

// iNNfo/packages/nn-core/src/references.ts
function addressElementSlug(text2) {
  if (!text2 || typeof text2 !== "string") return void 0;
  const trimmed = text2.trim();
  if (!trimmed.includes("@")) return void 0;
  const parsed = parseAddress(trimmed);
  if (isAddressError(parsed)) return void 0;
  if (parsed.kind !== "unit" || parsed.unit.kind !== "element") return void 0;
  return parsed.unit.slug;
}
function updateReferenceString(text2, oldName, newName) {
  if (!text2 || typeof text2 !== "string") return text2;
  const oldSlug = slugify(oldName);
  if (addressElementSlug(text2) !== void 0) return text2;
  if (!text2.trim().startsWith("[[") && !text2.trim().endsWith("]]")) {
    if (slugify(text2.trim()) === oldSlug) {
      const leadingSpaces = text2.match(/^\s*/)?.[0] || "";
      const trailingSpaces = text2.match(/\s*$/)?.[0] || "";
      return `${leadingSpaces}${newName}${trailingSpaces}`;
    }
  }
  if (!text2.trim().startsWith("[[") && !text2.trim().endsWith("]]")) {
    const qualifiedBracketRegex = new RegExp(`^(\\s*\\[[^\\]]+\\]\\s*)(.+)$`, "i");
    const matchBracket = text2.match(qualifiedBracketRegex);
    if (matchBracket && slugify(matchBracket[2].trim()) === oldSlug) {
      const trailingSpaces = matchBracket[2].match(/\s*$/)?.[0] || "";
      return `${matchBracket[1]}${newName}${trailingSpaces}`;
    }
    const qualifiedColonRegex = new RegExp(`^(\\s*[^:]+::\\s*)(.+)$`, "i");
    const matchColon = text2.match(qualifiedColonRegex);
    if (matchColon && slugify(matchColon[2].trim()) === oldSlug) {
      const trailingSpaces = matchColon[2].match(/\s*$/)?.[0] || "";
      return `${matchColon[1]}${newName}${trailingSpaces}`;
    }
  }
  return updateWikiLinks(text2, oldName, newName);
}
function updateWikiLinks(text2, oldName, newName) {
  if (!text2 || typeof text2 !== "string") return text2;
  const oldSlug = slugify(oldName);
  return text2.replace(/\[\[\s*([^\|]+?)(\s*\|[^\]]+)?\s*\]\]/gi, (match, target, alias) => {
    const trimmedTarget = target.trim();
    if (slugify(trimmedTarget) === oldSlug) {
      return `[[${newName}${alias ?? ""}]]`;
    }
    const qBracket = new RegExp(`^(\\[[^\\]]+\\]\\s*)(.+)$`, "i");
    const mBracket = trimmedTarget.match(qBracket);
    if (mBracket && slugify(mBracket[2]) === oldSlug) {
      return `[[${mBracket[1]}${newName}${alias ?? ""}]]`;
    }
    const qColon = new RegExp(`^(.*::\\s*)(.+)$`, "i");
    const mColon = trimmedTarget.match(qColon);
    if (mColon && slugify(mColon[2]) === oldSlug) {
      return `[[${mColon[1]}${newName}${alias ?? ""}]]`;
    }
    return match;
  });
}

// iNNfo/packages/nn-core/src/changelog/fold.ts
function parseSlugRekey(entry) {
  const parts = entry.split("@");
  if (parts.length !== 3) return null;
  const [model, from, to] = parts.map((p) => p.trim());
  if (!model || !from || !to || from.toLowerCase() === to.toLowerCase()) return null;
  return { model, from, to };
}
function rekeyKey(key, from, to, slugs) {
  const at = key.indexOf("@");
  const model = at === -1 ? key : key.slice(0, at);
  const rest = at === -1 ? "" : key.slice(at);
  let newModel;
  if (model === from) newModel = to;
  else if (model.startsWith(`${from}/`)) newModel = `${to}${model.slice(from.length)}`;
  else return key;
  if (at === -1) {
    return slugs ? key : newModel;
  }
  if (slugs) {
    const first = rest.slice(1).split("&")[0] ?? "";
    const moved = slugs.some((slug) => slug.toLowerCase() === first.toLowerCase());
    return moved ? `${newModel}${rest}` : key;
  }
  const oldSlug = from.split("/").pop() ?? "";
  const newSlug = to.split("/").pop() ?? "";
  if (oldSlug !== newSlug) {
    const [first, ...others] = rest.slice(1).split("&");
    if (first === oldSlug) return `${newModel}@${[newSlug, ...others].join("&")}`;
  }
  return `${newModel}${rest}`;
}
function canonicalValue(raw) {
  if (raw === void 0 || raw === null) return "";
  const parsed = parsePropertyValue(String(raw));
  if (parsed === null || parsed === void 0) return "";
  if (typeof parsed === "string") return parsed;
  if (Array.isArray(parsed)) {
    return `[${parsed.map((v) => typeof v === "string" ? v : String(v)).join(", ")}]`;
  }
  if (typeof parsed === "number" || typeof parsed === "boolean") return String(parsed);
  return JSON.stringify(parsed);
}
function splitUnitKey(key) {
  const at = key.indexOf("@");
  if (at === -1) return { model: "", parts: [] };
  return {
    model: key.slice(0, at),
    parts: key.slice(at + 1).split("&").map((p) => p.trim())
  };
}
function elementKeyOf(unitKey) {
  const amp = unitKey.indexOf("&");
  return amp === -1 ? unitKey : unitKey.slice(0, amp);
}
function setUnit(units, cleared, key, kind, raw, origin, order) {
  const value = canonicalValue(raw);
  if (value === "") {
    units.delete(key);
    cleared.add(key);
    return;
  }
  units.set(key, { key, kind, value, origin, setOrder: order });
  cleared.delete(key);
}
function foldChanges(changes) {
  const units = /* @__PURE__ */ new Map();
  const cleared = /* @__PURE__ */ new Set();
  const tombstones = [];
  const epochs = /* @__PURE__ */ new Map();
  const elements = /* @__PURE__ */ new Map();
  const models = /* @__PURE__ */ new Map();
  const relinks = /* @__PURE__ */ new Map();
  const rekeys = [];
  const slugRekeys = [];
  const sourceMoves = [];
  const acceptedWarnings = [];
  const closedModels = /* @__PURE__ */ new Set();
  const addRelink = (model, from, to, order) => {
    if (!from || !to) return;
    const bucket = relinks.get(model);
    if (bucket) bucket.push({ model, from, to, order });
    else relinks.set(model, [{ model, from, to, order }]);
  };
  changes.forEach((change, order) => {
    if (!change.applied) return;
    for (const entry of change.slugRekeys ?? []) {
      const rekey = parseSlugRekey(entry);
      if (!rekey) continue;
      const oldKey = `${rekey.model}@${rekey.from}`;
      const newKey = `${rekey.model}@${rekey.to}`;
      const moveKey = (key) => key === oldKey || key.startsWith(`${oldKey}&`) ? `${newKey}${key.slice(oldKey.length)}` : key;
      const moveMap = (map, withKey) => {
        for (const [key, value] of [...map]) {
          const next = moveKey(key);
          if (next === key) continue;
          map.delete(key);
          map.set(next, withKey(value, next));
        }
      };
      moveMap(units, (unit, key) => ({ ...unit, key }));
      moveMap(epochs, (_value) => _value);
      moveMap(elements, (_value) => _value);
      for (const key of [...cleared]) {
        const next = moveKey(key);
        if (next === key) continue;
        cleared.delete(key);
        cleared.add(next);
      }
      slugRekeys.push({ model: rekey.model, from: rekey.from, to: rekey.to, order, change });
    }
    const address = change.resolvedTarget ?? change.target;
    switch (change.op) {
      case "add_model":
        models.set(address.trim(), change);
        return;
      case "add_element": {
        const { model, parts } = splitUnitKey(address);
        const key = change.resolvedTarget ? address : model ? `${model}@${slugifyHeading(change.name ?? change.slug ?? parts[0] ?? "")}` : address;
        epochs.set(key, order);
        elements.set(key, change);
        for (const unitKey of [...units.keys()]) {
          if (unitKey.startsWith(`${key}&`)) units.delete(unitKey);
        }
        for (const unitKey of [...cleared]) {
          if (unitKey.startsWith(`${key}&`)) cleared.delete(unitKey);
        }
        return;
      }
      case "update_field":
        setUnit(units, cleared, address, "field", change.to, change, order);
        return;
      case "update_element_text":
        setUnit(units, cleared, address, "body", change.to, change, order);
        return;
      case "update_concept_text":
      case "update_concept_field":
        setUnit(units, cleared, address, "concept", change.to, change, order);
        return;
      case "update_matrix_cell":
        setUnit(units, cleared, address, "cell", change.to, change, order);
        return;
      case "rename_element": {
        const { model, parts } = splitUnitKey(address);
        addRelink(model, change.from ?? parts[0] ?? "", change.name ?? change.to ?? "", order);
        return;
      }
      case "rename_concept": {
        const { model, parts } = splitUnitKey(address);
        const oldName = parts[0]?.startsWith("concept:") ? parts[0].slice("concept:".length) : change.from ?? parts[0] ?? "";
        const newName = change.name ?? change.to ?? "";
        if (!oldName || !newName) return;
        const oldPrefix = `${model}@concept:${oldName}`;
        const newPrefix = `${model}@concept:${newName}`;
        for (const key of [...units.keys()]) {
          if (key !== oldPrefix && !key.startsWith(`${oldPrefix}&`)) continue;
          const unit = units.get(key);
          units.delete(key);
          units.set(`${newPrefix}${key.slice(oldPrefix.length)}`, {
            ...unit,
            key: `${newPrefix}${key.slice(oldPrefix.length)}`
          });
        }
        addRelink(model, oldName, newName, order);
        return;
      }
      case "move_model":
      case "extract_instance": {
        const slugs = change.op === "extract_instance" ? change.extractedSlugs : void 0;
        if (change.op === "extract_instance" && (!slugs || slugs.length === 0)) return;
        const fromId = change.op === "extract_instance" ? change.target.split("@")[0].trim() : change.target;
        const toId = change.to ?? "";
        if (!fromId || !toId || fromId === toId) return;
        models.set(toId, change);
        const rekey = (key) => rekeyKey(key, fromId, toId, slugs);
        const rekeyMap = (map, withKey) => {
          for (const [key, value] of [...map]) {
            const next = rekey(key);
            if (next === key) continue;
            map.delete(key);
            map.set(next, withKey(value, next));
          }
        };
        rekeyMap(units, (unit, key) => ({ ...unit, key }));
        rekeyMap(epochs, (_value) => _value);
        rekeyMap(elements, (_value) => _value);
        for (const key of [...cleared]) {
          const next = rekey(key);
          if (next === key) continue;
          cleared.delete(key);
          cleared.add(next);
        }
        for (let i = 0; i < tombstones.length; i++) {
          const tombstone = tombstones[i];
          const target = rekey(tombstone.target);
          if (target === tombstone.target) continue;
          tombstones[i] = {
            ...tombstone,
            target,
            ...tombstone.resolvedTarget !== void 0 ? { resolvedTarget: rekey(tombstone.resolvedTarget) } : {}
          };
        }
        rekeys.push({
          from: fromId,
          to: toId,
          order,
          kind: change.op === "extract_instance" ? "extract" : "move",
          change,
          ...slugs ? { slugs } : {}
        });
        if (!slugs) {
          for (let i = 0; i < acceptedWarnings.length; i++) {
            const entry = acceptedWarnings[i];
            const nextModel = canonicalUnitModelId(rekey(entry.model));
            if (nextModel !== entry.model) {
              acceptedWarnings[i] = { ...entry, model: nextModel };
            }
          }
          for (const closedId of [...closedModels]) {
            const nextClosed = canonicalUnitModelId(rekey(closedId));
            if (nextClosed !== closedId) {
              closedModels.delete(closedId);
              closedModels.add(nextClosed);
            }
          }
        }
        return;
      }
      case "remove_element": {
        const { model, parts } = splitUnitKey(address);
        const key = elementKeyOf(address) || (parts[0] ? `${model}@${parts[0]}` : address);
        elements.set(key, change);
        tombstones.push(change);
        const slug = key.slice(key.indexOf("@") + 1);
        for (const unitKey of [...units.keys()]) {
          if (unitKey.startsWith(`${key}&`)) {
            units.delete(unitKey);
            continue;
          }
          const cell = splitUnitKey(unitKey);
          if (cell.parts.length >= 3 && cell.model === model && (cell.parts[1] === slug || cell.parts[2] === slug)) {
            units.delete(unitKey);
          }
        }
        return;
      }
      case "remove_matrix": {
        const { model, parts } = splitUnitKey(address);
        const raw = parts[0] ?? "";
        const matrixSlug = raw.startsWith("matrix:") ? raw.slice("matrix:".length) : raw;
        const key = `${model}@${matrixSlug}`;
        tombstones.push(change);
        for (const unitKey of [...units.keys()]) {
          if (unitKey.startsWith(`${key}&`)) units.delete(unitKey);
        }
        return;
      }
      case "move_source": {
        const from = String(change.target ?? "").trim();
        const to = String(change.to ?? "").trim();
        if (!from || !to || from === to) return;
        sourceMoves.push({ from, to, order, change });
        return;
      }
      case "remove_model": {
        const id = address.trim();
        const inModel = (key) => {
          const { model } = splitUnitKey(key);
          return model === id || model.startsWith(`${id}/`);
        };
        for (const key of [...units.keys()]) {
          if (inModel(key)) units.delete(key);
        }
        for (const key of [...cleared]) {
          if (inModel(key)) cleared.delete(key);
        }
        for (const key of [...epochs.keys()]) {
          if (inModel(key)) epochs.delete(key);
        }
        for (const key of [...elements.keys()]) {
          if (inModel(key)) elements.delete(key);
        }
        models.set(id, change);
        tombstones.push(change);
        return;
      }
      case "produce_artifact":
        setUnit(units, cleared, address, "artifact", address, change, order);
        return;
      case "close_model": {
        const id = canonicalUnitModelId(address.trim());
        if (id) closedModels.add(id);
        return;
      }
      case "accept_warnings": {
        const fact = change.provenanceAccepted;
        if (!fact) return;
        const model = canonicalUnitModelId(fact.model || address.trim());
        const changeIds = fact.change_ids;
        for (const [code, count] of Object.entries(fact.codes)) {
          acceptedWarnings.push({
            model,
            code,
            count,
            reviewer: fact.reviewer,
            acceptedAt: fact.accepted_at,
            ...changeIds && changeIds.length > 0 ? { changeIds: [...changeIds] } : {},
            change
          });
        }
        return;
      }
      default:
        return;
    }
  });
  return {
    units,
    cleared,
    tombstones,
    epochs,
    elements,
    models,
    relinks,
    rekeys,
    slugRekeys,
    sourceMoves,
    acceptedWarnings,
    closedModels
  };
}
function applyRelinks(unit, relinks) {
  if (unit.kind === "cell" || unit.kind === "artifact") return unit.value;
  const later = relinks.filter((r) => r.order > unit.setOrder);
  if (later.length === 0) return unit.value;
  let value = unit.value;
  for (const relink of later) {
    value = unit.kind === "field" ? updateReferenceString(value, relink.from, relink.to) : updateWikiLinks(value, relink.from, relink.to);
  }
  return value;
}

// iNNfo/packages/nn-core/src/changelog/units.ts
function unitsFromFold(fold, model) {
  const out = [];
  for (const unit of fold.units.values()) {
    if (model) {
      const { model: unitModel2 } = splitUnitKey(unit.key);
      if (unitModel2 !== model) continue;
    }
    const { model: unitModel } = splitUnitKey(unit.key);
    const relinks = fold.relinks.get(unitModel) ?? [];
    out.push({
      key: unit.key,
      kind: unit.kind,
      value: applyRelinks(unit, relinks),
      origin: unit.origin,
      relinks
    });
  }
  return out;
}

// iNNfo/packages/nn-core/src/changelog/index.ts
function unitOf(change) {
  return change.resolvedTarget ?? change.target;
}
var ChangeLogImpl = class {
  all;
  byUnit = /* @__PURE__ */ new Map();
  fold;
  constructor(changes) {
    this.all = [...changes].sort(compareChanges);
    this.fold = foldChanges(this.all);
    this.all.forEach((change, order) => {
      if (!change.applied) return;
      const unit = this.forwardKey(unitOf(change), order);
      const bucket = this.byUnit.get(unit);
      if (bucket) bucket.push(change);
      else this.byUnit.set(unit, [change]);
    });
  }
  /** Applied changes of a unit, cut at the latest add_element of its element. */
  history(unit) {
    const key = this.forwardKey(unit);
    const bucket = this.byUnit.get(key) ?? [];
    const epoch = this.fold.epochs.get(elementKeyOf(key));
    if (epoch === void 0) return bucket;
    return bucket.filter((change) => this.orderOf(change) > epoch);
  }
  currentUnit(unit, since) {
    return this.forwardKey(unit, since ? this.orderOf(since) : -1);
  }
  identities(id) {
    const former = [];
    let current = id;
    for (let i = this.fold.rekeys.length - 1; i >= 0; i--) {
      const rekey = this.fold.rekeys[i];
      if (rekey.kind === "extract") continue;
      if (rekey.to !== current) continue;
      former.push(rekey.from);
      current = rekey.from;
    }
    return former.reverse();
  }
  successorOf(id) {
    let current = id;
    let moved = false;
    for (const rekey of this.fold.rekeys) {
      if (rekey.kind === "extract") continue;
      if (current === rekey.from) current = rekey.to;
      else if (current.startsWith(`${rekey.from}/`))
        current = `${rekey.to}${current.slice(rekey.from.length)}`;
      else continue;
      moved = true;
    }
    return moved ? current : void 0;
  }
  /**
   * Maps a unit key forward through the rekeys recorded AFTER `order` (all of
   * them when `order` is omitted). The first move a unit predates re-keys it.
   */
  forwardKey(unit, order = -1) {
    let key = unit;
    for (const rekey of this.fold.rekeys) {
      if (rekey.order < order) continue;
      const next = rekeyKey(key, rekey.from, rekey.to, rekey.slugs);
      if (next !== key) key = next;
    }
    for (const move of this.fold.slugRekeys) {
      if (move.order < order) continue;
      const oldKey = `${move.model}@${move.from}`;
      if (key === oldKey || key.startsWith(`${oldKey}&`)) {
        key = `${move.model}@${move.to}${key.slice(oldKey.length)}`;
      }
    }
    return key;
  }
  origin(unit) {
    if (!this.fold.units.has(unit)) return void 0;
    const bucket = this.history(unit);
    return bucket.length > 0 ? bucket[bucket.length - 1] : void 0;
  }
  runChanges(runId, stepSlug) {
    const wanted = stepSlug !== void 0 ? `${runId}@${stepSlug}` : runId;
    const matches = (change) => {
      if (!change.run) return false;
      if (stepSlug !== void 0) return change.run === wanted;
      return change.run === runId || change.run.startsWith(`${runId}@`);
    };
    return this.all.filter((change) => change.applied && matches(change));
  }
  units(model) {
    return unitsFromFold(this.fold, model);
  }
  evidence(scope) {
    const index = /* @__PURE__ */ new Map();
    const indexed = /* @__PURE__ */ new Set();
    const addSite = (change, unit) => {
      if (indexed.has(change)) return;
      indexed.add(change);
      const evidence = change.evidenceItems ?? splitEvidence(change.evidence);
      if (evidence.length === 0) return;
      const site = {
        changeId: change.id,
        unit,
        evidence: [...evidence],
        sha256: [...change.evidenceSha256 ?? []]
      };
      for (const citation of evidence) {
        const bucket = index.get(citation);
        if (bucket) bucket.push(site);
        else index.set(citation, [site]);
      }
    };
    if (scope === "all-time") {
      for (const change of this.all) {
        if (change.applied) addSite(change, unitOf(change));
      }
      return index;
    }
    for (const unit of this.fold.units.keys()) {
      const origin = this.origin(unit);
      if (origin) addSite(origin, unit);
    }
    for (const [key, change] of this.fold.elements) {
      if (change.op === "remove_element") continue;
      addSite(change, key);
    }
    return index;
  }
  get cleared() {
    return this.fold.cleared;
  }
  get elements() {
    return this.fold.elements;
  }
  elementOrigin(elementKey) {
    return this.fold.elements.get(elementKey);
  }
  removalOf(id) {
    const change = this.fold.models.get(id);
    return change?.op === "remove_model" ? change : void 0;
  }
  get tombstones() {
    return this.fold.tombstones;
  }
  get rekeys() {
    return this.fold.rekeys;
  }
  get sourceMoves() {
    return this.fold.sourceMoves;
  }
  get acceptedWarnings() {
    return this.fold.acceptedWarnings;
  }
  get closedModels() {
    return this.fold.closedModels;
  }
  /**
   * Walks the chain forward: the first recorded move a path matches renames it, and
   * a later move of the new path keeps going, so a chained move yields the current
   * location. An unmoved path answers `undefined`, never itself.
   */
  resolveSourceMove(path6) {
    const wanted = String(path6 ?? "").trim();
    if (!wanted) return void 0;
    let current = wanted;
    let moved = false;
    for (const move of this.fold.sourceMoves) {
      if (current !== move.from) continue;
      current = move.to;
      moved = true;
    }
    return moved ? current : void 0;
  }
  /** Canonical position of a change: its index in the sorted `all` list. */
  orderOf(change) {
    return this.orderIndex.get(change) ?? -1;
  }
  get orderIndex() {
    if (!this.orderCache) {
      this.orderCache = new Map(this.all.map((change, index) => [change, index]));
    }
    return this.orderCache;
  }
  orderCache;
};
function createChangeLog(changes) {
  return new ChangeLogImpl(changes);
}

// iNNfo/packages/nn-core/src/changelog/load.ts
function isChangesetPath(path6) {
  if (isUnderRootSources(path6)) return false;
  const name = path6.split("/").pop() ?? "";
  if (!isNNName(name) || isSidecarName(name)) return false;
  const parsed = parseName(name);
  return parsed.kind === "nn" && parsed.stem.endsWith("_changes");
}
function parseChangesetSnapshots(files, parses) {
  const changesets = [];
  for (const file of files) {
    if (!isChangesetPath(file.path)) continue;
    const doc = parsedChangesetOf(parses, file.path, file.content);
    if (doc === null) continue;
    changesets.push(changesetLikeOf(file.path, doc));
  }
  return changesets;
}
function changesetLikeOf(path6, doc) {
  const fm = doc.frontmatter;
  return {
    path: path6,
    status: fm.status,
    author: fm.author,
    appliedAt: fm.applied_at,
    ...typeof fm.batch === "string" ? { batch: fm.batch } : {},
    ...typeof fm.run === "string" && fm.run !== "" ? { run: fm.run } : {},
    ...typeof fm.reviewer === "string" && fm.reviewer !== "" ? { reviewer: fm.reviewer } : {},
    ...typeof fm.origin === "string" && fm.origin !== "" ? { origin: fm.origin } : {},
    ...fm.evidence_sha256 && typeof fm.evidence_sha256 === "object" ? { evidenceSha256: fm.evidence_sha256 } : {},
    changes: doc.changes
  };
}
function resolveChangeFacts(change, cs) {
  const status = change.status ?? cs.status ?? "proposed";
  const resolvedTarget = change.resolved_target ?? (status === "applied" ? change.target : void 0);
  const evidenceSha256 = change.evidence_sha256 ?? (status === "applied" ? inheritedEvidenceShas(change.evidence, cs.evidenceSha256) : void 0);
  const facts = { status };
  const appliedAt = change.applied_at ?? cs.appliedAt;
  const batch = change.batch ?? cs.batch;
  const author = change.author ?? cs.author;
  if (appliedAt !== void 0) facts.appliedAt = appliedAt;
  if (batch !== void 0) facts.batch = batch;
  if (author !== void 0) facts.author = author;
  if (resolvedTarget !== void 0) facts.resolvedTarget = resolvedTarget;
  if (evidenceSha256 !== void 0) facts.evidenceSha256 = evidenceSha256;
  if (change.resolution !== void 0) facts.resolution = change.resolution;
  return facts;
}
function expandSetFields(change) {
  if (change.op === "add_element") return expandAddElementFields(change);
  if (change.op !== "set_fields" || !change.applied) return [change];
  const entries = setFieldsEntries(change);
  if (entries.length === 0) return [change];
  const element = change.resolvedTarget ?? change.target;
  return entries.map((entry, subIndex) => {
    const { from: _from, ...rest } = change;
    return {
      ...rest,
      op: "update_field",
      target: `${change.target}&${entry.field}`,
      resolvedTarget: `${element}&${entry.field}`,
      to: entry.to,
      ...entry.from !== void 0 ? { from: entry.from } : {},
      subIndex
    };
  });
}
function expandAddElementFields(change) {
  if (!change.applied) return [change];
  const entries = addElementFieldsEntries(change);
  if (entries.length === 0) return [change];
  const model = change.target.split("@")[0] ?? "";
  const element = change.resolvedTarget ?? `${model}@${change.resolvedSlug ?? slugifyHeading(change.name ?? change.slug ?? "")}`;
  const fields = entries.map((entry, subIndex) => {
    const { from: _from, resolvedSlug: _slug, ...rest } = change;
    return {
      ...rest,
      op: "update_field",
      target: `${element}&${entry.field}`,
      resolvedTarget: `${element}&${entry.field}`,
      to: entry.to,
      subIndex
    };
  });
  return [change, ...fields];
}
function loggedChanges(cs) {
  const changesetStatus = cs.status ?? "proposed";
  return cs.changes.flatMap((change, index) => {
    const facts = resolveChangeFacts(change, cs);
    const status = facts.status;
    return expandSetFields({
      id: change.id,
      changeset: cs.path,
      index,
      status,
      changesetStatus,
      appliedAt: facts.appliedAt,
      batch: facts.batch,
      ...cs.run !== void 0 ? { run: cs.run } : {},
      ...cs.reviewer !== void 0 ? { reviewer: cs.reviewer } : {},
      ...cs.origin !== void 0 ? { origin: cs.origin } : {},
      author: facts.author,
      op: change.op,
      target: change.target,
      resolvedTarget: facts.resolvedTarget,
      evidence: change.evidence,
      evidenceItems: splitEvidence(change.evidence),
      evidenceSha256: facts.evidenceSha256,
      ...typeof change.artifact_sha256 === "string" ? { artifactSha256: change.artifact_sha256 } : {},
      ...change.version_origin !== void 0 ? { versionOrigin: change.version_origin } : {},
      ...change.basis !== void 0 ? { basis: change.basis } : {},
      extractedSlugs: change.extracted_slugs,
      slugRekeys: change.slug_rekeys,
      from: change.from,
      to: change.to,
      concept: change.concept,
      name: change.name,
      slug: change.slug,
      blueprintName: change.blueprint_name,
      blueprintUrl: change.blueprint_url,
      knowledgeVersion: change.knowledge_version,
      resolvedSlug: change.resolved_slug,
      notes: change.notes,
      resolution: change.resolution,
      fields: change.fields,
      ...change.codes ? { codes: [...change.codes] } : {},
      ...change.change_ids ? { changeIds: [...change.change_ids] } : {},
      ...change.provenance_accepted ? { provenanceAccepted: change.provenance_accepted } : {},
      applied: status === "applied"
    });
  });
}
function buildChangeLogFromChangesets(changesets) {
  const changes = [];
  for (const cs of changesets) changes.push(...loggedChanges(cs));
  return createChangeLog(changes);
}
function buildChangeLog(files, parses) {
  return buildChangeLogFromChangesets(parseChangesetSnapshots(files, parses));
}

// iNNfo/packages/nn-core/src/sha256.ts
var import_node_crypto = require("node:crypto");
function sha256Hex(bytes) {
  return (0, import_node_crypto.createHash)("sha256").update(bytes).digest("hex");
}

// iNNfo/packages/nn-core/src/lineage/project.ts
var VERSIONED_DELIVERABLE_RE = /_V_\d+-\d+-\d+\.[A-Za-z0-9]+$/;
var SOURCE_FORMAT_OPTIONS = /* @__PURE__ */ new Set(["txt", "md", "csv", "json", "docx", "pdf", "xlsx"]);
var ARTIFACT_EXTENSIONS = /* @__PURE__ */ new Set(["md", "html", "htm", "csv", "json", "txt", "docx"]);
function mapSourceFormat(ext) {
  const clean = ext.toLowerCase().replace(/^\./, "");
  return SOURCE_FORMAT_OPTIONS.has(clean) ? clean : "md";
}
function posixPath(p) {
  return p.split("\\").join("/");
}
function getBasename(p) {
  const norm = posixPath(p);
  return norm.split("/").pop() || norm;
}
function getDirname(p) {
  const norm = posixPath(p);
  const idx = norm.lastIndexOf("/");
  return idx === -1 ? "" : norm.slice(0, idx);
}
function getExtension(p) {
  const base = getBasename(p);
  const idx = base.lastIndexOf(".");
  return idx === -1 ? "" : base.slice(idx + 1).toLowerCase();
}
function compareStrings2(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function frontmatterOf(content) {
  return parseFrontmatter(content) || {};
}
function extractDeclaredCitations(file) {
  const p = posixPath(file.path);
  const ext = getExtension(p);
  const sites = [];
  const push = (value, field) => {
    sites.push({ value, referringPath: p, field });
  };
  if (ext === "md") {
    const fm = frontmatterOf(file.content);
    if (fm.sources) {
      for (const raw of splitSourceFieldValue(fm.sources)) push(raw, "sources");
    }
  } else if (ext === "html" || ext === "htm") {
    return sites;
  } else if (ext === "csv") {
    const lines = file.content.split(/\r?\n/);
    const header = lines[0].split(",").map(
      (h) => h.trim().toLowerCase().replace(/^["']|["']$/g, "")
    );
    const sourcesIdx = header.indexOf("sources");
    if (sourcesIdx !== -1) {
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const cell = line.split(",")[sourcesIdx]?.trim().replace(/^["']|["']$/g, "");
        if (cell) push(cell, "sources");
      }
    }
  } else if (ext === "json") {
    try {
      const parsed = JSON.parse(file.content);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (item && typeof item === "object" && "sources" in item) {
          for (const raw of splitSourceFieldValue(item.sources)) {
            push(raw, "sources");
          }
        }
      }
    } catch {
    }
  }
  return sites;
}
function extractFileCitations(files) {
  const sites = [];
  for (const file of files) {
    const p = posixPath(file.path);
    if (isExcludedPath(p)) continue;
    const parsed = parseName(getBasename(p));
    if (parsed.kind === "nn" && parsed.sidecarOf === void 0) continue;
    sites.push(...extractDeclaredCitations(file));
  }
  return sites;
}
function familyKey(path6) {
  const family = familyOf(path6);
  return family ? `${family.dir}\0${family.key}\0${family.ext}` : null;
}
function sha256OfContent(content) {
  return content === "" ? void 0 : sha256Hex(content);
}
function producerOf(run) {
  const at = run.indexOf("@");
  return at === -1 ? { run } : { run: run.slice(0, at), step: run.slice(at + 1) };
}
function artifactFormatOf(path6) {
  const ext = getExtension(path6);
  if (ext === "html" || ext === "htm") return "board";
  if (ext === "csv" || ext === "json") return "dataset";
  return "document";
}
function runArtifactRows(live, parses) {
  const rows = [];
  for (const file of live) {
    const parsedName = parseName(getBasename(file.path));
    if (parsedName.kind !== "nn" || parsedName.sidecarOf !== void 0) continue;
    const parsed = parsedKnowledgeOf(parses, file.path, file.content);
    const fm = parsed.frontmatter ?? {};
    const elements = [...parsed.elements.entries()];
    const runElement = elements.find(([concept]) => /^procedure[\s_]*run$/i.test(concept));
    const artifactElements = elements.filter(([concept]) => /^run[\s_]*artifact$/i.test(concept));
    if (!runElement || artifactElements.length === 0) continue;
    const runRow = runElement[1][0];
    const runId = runRow?.slug || typeof fm.knowledge_slug === "string" && fm.knowledge_slug.trim() || parsedName.stem;
    for (const [, elementsOfConcept] of artifactElements) {
      for (const el of elementsOfConcept) {
        const value = typeof el.fields.value === "string" ? el.fields.value.trim() : "";
        if (!value) continue;
        const path6 = posixPath(value).replace(/^\.\//, "");
        const kind = typeof el.fields.kind === "string" ? el.fields.kind.trim() : "file";
        if (kind !== "file") continue;
        const step = typeof el.fields.step === "string" ? el.fields.step.trim() : "";
        rows.push({
          run: runId,
          step: step || void 0,
          value: path6,
          status: typeof el.fields.status === "string" ? el.fields.status.trim() : void 0,
          rev: typeof el.fields.rev === "string" ? el.fields.rev.trim() : void 0,
          kind
        });
      }
    }
  }
  return rows;
}
function evidenceCitationSites(log, scope = "live") {
  const sites = [];
  for (const [citation, entries] of log.evidence(scope)) {
    const keyword = citation.toLowerCase();
    if (keyword === "decision" || keyword === "unknown") continue;
    for (const entry of entries) {
      sites.push({ value: citation, referringPath: entry.unit, field: "evidence" });
    }
  }
  return sites;
}
function projectLineage(files, log = buildChangeLog(files), options = {}) {
  const live = files.map((f) => ({ path: posixPath(f.path), content: f.content })).filter((f) => !isExcludedPath(f.path)).sort((a, b) => compareStrings2(a.path, b.path));
  const byFilePath = new Map(live.map((f) => [f.path, f]));
  const diagnostics = [];
  const subjects = [];
  for (const sidecar of live) {
    const subject = rawPathOfSidecar(sidecar.path);
    if (subject === null) continue;
    const fm = frontmatterOf(sidecar.content);
    const declared = typeof fm.source_file === "string" ? posixPath(fm.source_file.trim()) : void 0;
    if (declared !== subject) {
      diagnostics.push({
        code: "SIDECAR_SUBJECT_MISMATCH",
        path: sidecar.path,
        message: `Sidecar source_file "${declared ?? ""}" does not match the subject "${subject}" derived from its name`
      });
    }
    subjects.push({ subject, sidecar, fm });
  }
  subjects.sort((a, b) => compareStrings2(a.subject, b.subject));
  const families = /* @__PURE__ */ new Map();
  for (const { subject } of subjects) {
    const key = familyKey(subject);
    if (key === null) continue;
    families.set(key, [...families.get(key) ?? [], subject]);
  }
  for (const members of families.values()) {
    members.sort((a, b) => compareMembers(a, b) || compareStrings2(a, b));
  }
  const sources = subjects.map(({ subject, sidecar, fm }) => {
    const key = familyKey(subject);
    const members = key === null ? [subject] : families.get(key);
    const rank = members.indexOf(subject);
    const subjectFile = byFilePath.get(subject);
    const declared = subjectFile ? extractDeclaredCitations(subjectFile).map((c) => c.value) : [];
    const derivedFrom = declared.length > 0 ? declared : fm.sources ? splitSourceFieldValue(fm.sources) : [];
    return {
      name: getBasename(subject),
      raw_filename: subject,
      raw_hash: typeof fm.sha256 === "string" ? fm.sha256 : void 0,
      size: fm.size_bytes != null ? String(fm.size_bytes) : void 0,
      source_format: mapSourceFormat(getExtension(subject)),
      normalized_at: typeof fm.normalized_at === "string" ? fm.normalized_at : void 0,
      normalized_by: typeof fm.normalized_by === "string" ? fm.normalized_by : void 0,
      normalized_content: sidecar.path,
      version: `V${rank + 1}`,
      superseded_by: members[rank + 1],
      derived_from: Array.from(new Set(derivedFrom))
    };
  });
  const nameCounts = {};
  for (const s of sources) nameCounts[s.name] = (nameCounts[s.name] || 0) + 1;
  for (const s of sources) {
    if (nameCounts[s.name] > 1) {
      const parentDir = getDirname(s.raw_filename);
      if (parentDir) s.name = `${parentDir} ${s.name}`;
    }
  }
  const knowledge = [];
  for (const kf of live) {
    const parsedName = parseName(getBasename(kf.path));
    if (parsedName.kind !== "nn" || parsedName.sidecarOf !== void 0) continue;
    const parsed = parsedKnowledgeOf(options.parses, kf.path, kf.content);
    if (!isModelCandidate({
      path: kf.path,
      frontmatter: parsed.frontmatter ?? {}
    })) {
      continue;
    }
    const name = parsed.frontmatter?.title || displayStem(getBasename(kf.path));
    const modelTemplate = parsed.frontmatter?.parent_spec?.name;
    const knowledgeVersion = parsed.frontmatter?.knowledge_version || (typeof parsed.frontmatter?.model === "string" ? parsed.frontmatter.model : void 0);
    const citations = [];
    for (const [, elements] of parsed.elements.entries()) {
      for (const el of elements) {
        for (const [fieldName, val] of Object.entries(el.fields)) {
          const lower = fieldName.toLowerCase();
          if (lower !== "sources" && lower !== "source") continue;
          for (const raw of splitSourceFieldValue(val)) {
            citations.push({
              value: raw,
              referringPath: kf.path,
              element: el.name,
              field: fieldName
            });
          }
        }
      }
    }
    const fm = parsed.frontmatter;
    if (fm?.sources) {
      for (const raw of splitSourceFieldValue(fm.sources)) {
        citations.push({ value: raw, referringPath: kf.path, field: "sources" });
      }
    }
    knowledge.push({
      name,
      model_ref: kf.path,
      knowledge_version: knowledgeVersion,
      model_template: modelTemplate,
      citations
    });
  }
  const changesets = [];
  for (const cf of live) {
    const parsedName = parseName(getBasename(cf.path));
    if (parsedName.kind !== "nn" || parsedName.sidecarOf !== void 0) continue;
    const parsed = parsedKnowledgeOf(options.parses, cf.path, cf.content);
    const fm = parsed.frontmatter ?? {};
    if (roleOf({ path: cf.path, parentSpecName: parentSpecNameOf(fm) }) !== "changeset") continue;
    changesets.push({
      name: parsed.frontmatter?.title || displayStem(getBasename(cf.path)),
      changeset_ref: cf.path,
      status: typeof fm.status === "string" ? fm.status : void 0,
      changes: [...parsed.elements.entries()].flatMap(([, els]) => els.map((el) => el.name))
    });
  }
  const sourcePaths = new Set(subjects.map((s) => s.subject));
  const familySizes = /* @__PURE__ */ new Map();
  for (const f of live) {
    const key = familyKey(f.path);
    if (key !== null) familySizes.set(key, (familySizes.get(key) ?? 0) + 1);
  }
  const executionArtifactPaths = /* @__PURE__ */ new Set();
  for (const kf of live) {
    const parsedName = parseName(getBasename(kf.path));
    if (parsedName.kind !== "nn" || parsedName.sidecarOf !== void 0) continue;
    const parsed = parsedKnowledgeOf(options.parses, kf.path, kf.content);
    for (const [concept, elements] of parsed.elements.entries()) {
      const c = concept.toLowerCase().replace(/[\s_]+/g, "");
      if (c === "runartifact") {
        for (const el of elements) {
          const val = el.fields.value;
          if (typeof val === "string" && val.trim()) {
            executionArtifactPaths.add(posixPath(val.trim()).replace(/^\.\//, ""));
          }
        }
      }
    }
  }
  const artifacts = [];
  const artifactByPath = /* @__PURE__ */ new Map();
  const runRows = runArtifactRows(live, options.parses);
  const rowsByPath = /* @__PURE__ */ new Map();
  for (const row of runRows) {
    rowsByPath.set(row.value, [...rowsByPath.get(row.value) ?? [], row]);
  }
  const recordByPath = /* @__PURE__ */ new Map();
  for (const change of log.all) {
    if (!change.applied || change.op !== "produce_artifact") continue;
    const ref = posixPath(change.resolvedTarget ?? change.target);
    if ((options.scope ?? "live") === "live" && log.origin(ref)?.id !== change.id) continue;
    recordByPath.set(ref, change);
  }
  for (const af of live) {
    const parsedName = parseName(getBasename(af.path));
    if (parsedName.kind !== "file" || sourcePaths.has(af.path)) continue;
    const ext = getExtension(af.path);
    if (!ARTIFACT_EXTENSIONS.has(ext)) continue;
    const ownedPath = isUnderRootSources(af.path);
    const baseName = getBasename(af.path);
    if (/_console(\.html|\/|$)/i.test(baseName) || baseName === "domaiNN_console.html") continue;
    const citations = extractDeclaredCitations(af);
    const isFamilyMember = parsedName.stamp !== void 0 || (familySizes.get(familyKey(af.path)) ?? 0) > 1;
    const isDeliverable = !ownedPath && af.path.startsWith("entregables/");
    const isVersioned = VERSIONED_DELIVERABLE_RE.test(getBasename(af.path));
    const isExecutionArtifact = executionArtifactPaths.has(af.path);
    const row = rowsByPath.get(af.path)?.[0];
    const record = recordByPath.get(af.path);
    if (!isFamilyMember && !isVersioned && citations.length === 0 && !isDeliverable && !isExecutionArtifact && row === void 0 && record === void 0)
      continue;
    let format = "document";
    if (ext === "md") {
      const fm = frontmatterOf(af.content);
      const declared = typeof fm.format === "string" ? fm.format : typeof fm.type === "string" ? fm.type : void 0;
      if (declared === "report" || declared === "board" || declared === "dataset" || declared === "document") {
        format = declared;
      }
    } else if (ext === "html" || ext === "htm") {
      format = "board";
    } else if (ext === "csv" || ext === "json") {
      format = "dataset";
    }
    const entry = artifactEntry(af.path, af.content, format, citations, row, record);
    artifacts.push(entry);
    artifactByPath.set(af.path, entry);
  }
  for (const row of runRows) {
    if (artifactByPath.has(row.value)) continue;
    if (ARTIFACT_EXTENSIONS.has(getExtension(row.value)) === false) continue;
    const entry = artifactEntry(
      row.value,
      void 0,
      artifactFormatOf(row.value),
      [],
      row,
      void 0
    );
    artifacts.push(entry);
    artifactByPath.set(row.value, entry);
  }
  artifacts.sort((a, b) => compareStrings2(a.artifact_ref, b.artifact_ref));
  return { sources, knowledge, artifacts, changesets, diagnostics, edges: buildEdges() };
  function artifactEntry(path6, content, format, citations, row, record) {
    const currentHash = content === void 0 ? void 0 : sha256OfContent(content);
    const recordedHash = row?.rev ?? record?.artifactSha256;
    const producedBy = row ? { run: row.run, ...row.step ? { step: row.step } : {} } : record?.run ? producerOf(record.run) : void 0;
    return {
      name: getBasename(path6).replace(/\.[^.]+$/, ""),
      artifact_ref: path6,
      artifact_format: format,
      citations,
      ...producedBy ? { produced_by: producedBy } : {},
      origin: row ? "run" : record ? "change" : "unrecorded",
      ...row?.status ? { status: row.status } : {},
      ...recordedHash ? { recorded_hash: recordedHash } : {},
      ...currentHash ? { current_hash: currentHash } : {},
      stale: recordedHash !== void 0 && currentHash !== void 0 && recordedHash !== currentHash,
      evidence: record?.evidenceItems ?? []
    };
  }
  function buildEdges() {
    const modelRefByModel = /* @__PURE__ */ new Map();
    for (const entry of knowledge) {
      const stem = displayStem(getBasename(entry.model_ref));
      modelRefByModel.set(canonicalUnitModelId(stem), entry.model_ref);
    }
    const artifactRefs = new Set(artifacts.map((artifact) => artifact.artifact_ref));
    const ownerOf = (unit) => {
      if (artifactRefs.has(unit)) return unit;
      const at = unit.indexOf("@");
      if (at === -1) return modelRefByModel.get(canonicalUnitModelId(unit)) ?? unit;
      return modelRefByModel.get(canonicalUnitModelId(unit.slice(0, at))) ?? unit;
    };
    const edges = [];
    const seen = /* @__PURE__ */ new Set();
    const push = (edge) => {
      const key = `${edge.kind}\0${edge.from}\0${edge.to}\0${edge.change}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push(edge);
    };
    for (const [citation, sites] of log.evidence(options.scope ?? "live")) {
      for (const site of sites) {
        const owner = ownerOf(site.unit);
        push({ from: citation, to: owner, kind: "evidence", change: site.changeId });
        if (site.unit.includes("@"))
          push({ from: site.unit, to: owner, kind: "target", change: site.changeId });
      }
    }
    for (const change of log.all) {
      if (!change.applied || change.op !== "produce_artifact") continue;
      const ref = change.resolvedTarget ?? change.target;
      if ((options.scope ?? "live") === "live" && log.origin(ref)?.id !== change.id) continue;
      push({ from: ref, to: change.changeset, kind: "produced", change: change.id });
    }
    const recorded = new Set(
      log.all.filter((change) => change.applied && change.op === "produce_artifact").map((change) => change.resolvedTarget ?? change.target)
    );
    for (const artifact of artifacts) {
      if (recorded.has(artifact.artifact_ref) || isRegenerableView(artifact.artifact_ref) || executionArtifactPaths.has(artifact.artifact_ref) || artifact.artifact_ref.startsWith("entregables/"))
        continue;
      diagnostics.push({
        code: "ARTIFACT_WITHOUT_RECORD",
        path: artifact.artifact_ref,
        message: `Artifact "${artifact.artifact_ref}" has no applied produce_artifact change; record how it was produced`
      });
    }
    return edges.sort(
      (a, b) => compareStrings2(a.from, b.from) || compareStrings2(a.to, b.to) || compareStrings2(a.kind, b.kind) || compareStrings2(a.change, b.change)
    );
  }
}

// iNNfo/packages/nn-core/src/validator/workspaceSources.ts
function validateCitations(sites, resolver) {
  const diagnostics = [];
  const checkedCsvKeys = /* @__PURE__ */ new Set();
  for (const site of sites) {
    const value = site.value;
    const path6 = site.element ? `${site.referringPath}#${site.element}.${site.field}` : `${site.referringPath}#${site.field}`;
    if (value.includes("?") && parseKnowledgeQuery(value)) {
      diagnostics.push({
        path: path6,
        message: `Queries are not valid citations: "${value}" selects a set, not a unit \u2014 resolve it to pointers first (e.g. run it as a query, then cite the resulting "@" references)`,
        severity: "error",
        code: "QU_NOT_PROVENANCE",
        site,
        target: value
      });
      continue;
    }
    const targetPath = citationTargetPath(value);
    if (targetPath && targetPath.split("/").includes("staging")) {
      diagnostics.push({
        path: path6,
        message: `Excluded source reference "${value}" \u2014 "staging/" is scratch space and is not citable`,
        severity: "error",
        code: "KU_EXCLUDED_PATH",
        site,
        target: targetPath
      });
      continue;
    }
    if (targetPath && value.includes("@") && isBinaryTarget(targetPath)) {
      diagnostics.push({
        path: path6,
        message: `Binary source reference "${value}" \u2014 a unit cannot address a binary file; cite its sidecar "${sidecarPathOf(targetPath)}" instead`,
        severity: "error",
        code: "KU_BINARY_TARGET",
        site,
        target: targetPath
      });
      continue;
    }
    const cit = parseCitation(value);
    if (!cit) {
      diagnostics.push({
        path: path6,
        message: `Malformed source reference "${value}" \u2014 use "<path>@<unit>" (e.g. "file.md@## Section", "data.csv@104"); line ranges like #L10-L20 and src-NNN ids are not allowed`,
        severity: "error",
        code: "KU_MALFORMED",
        site,
        target: value
      });
      continue;
    }
    if (cit.unit) {
      validateUnitPointer(
        cit,
        site.referringPath,
        path6,
        resolver,
        diagnostics,
        checkedCsvKeys,
        site
      );
      continue;
    }
    const resolved = resolver(cit.filePath, site.referringPath);
    if (!resolved || !resolved.exists) {
      diagnostics.push({
        path: path6,
        message: formatDanglingMessage(cit, resolved),
        severity: "error",
        code: "KU_DANGLING_FILE",
        site,
        target: cit.filePath
      });
      continue;
    }
    const moved = movedSourceDiagnostic(cit, resolved, path6, site);
    if (moved) diagnostics.push(moved);
    if (cit.slug && resolved.headings && !resolved.headings.includes(cit.slug)) {
      diagnostics.push({
        path: path6,
        message: `Source reference "${cit.raw}" points at heading "#${cit.slug}" which does not exist in "${cit.fileName}"`,
        severity: "warning",
        code: "KU_UNKNOWN_SLUG",
        site,
        target: cit.filePath
      });
    }
    if (cit.legacyHash) {
      diagnostics.push({
        path: path6,
        message: `Legacy "#slug" form is deprecated \u2014 prefer "@" pointers${suggestCanonical(resolved, cit)}`,
        severity: "warning",
        code: "KU_DEPRECATED_HASH",
        site,
        target: cit.filePath
      });
    }
  }
  return diagnostics;
}
function citationTargetPath(value) {
  const trimmed = value.trim();
  const cut = trimmed.search(/[@#]/);
  const path6 = (cut === -1 ? trimmed : trimmed.slice(0, cut)).replace(/\\/g, "/");
  return path6 || null;
}
function isBinaryTarget(path6) {
  const ext = /\.([A-Za-z0-9]+)$/.exec(path6)?.[1]?.toLowerCase();
  return ext !== void 0 && ext !== "md" && ext !== "csv" && ext !== "json";
}
function formatDanglingMessage(ref, resolved) {
  let msg = `Dangling source reference: "${ref.filePath}" is not present in this workspace`;
  if (resolved?.parentExists === false) {
    msg += " (parent directory does not exist)";
  } else if (resolved?.suggestions && resolved.suggestions.length > 0) {
    msg += ` \u2014 did you mean '${resolved.suggestions[0]}'?`;
  }
  return msg;
}
function movedSourceDiagnostic(ref, resolved, path6, site) {
  const movedTo = resolved?.exists ? resolved.movedTo : void 0;
  if (!movedTo || movedTo === ref.filePath) return null;
  return {
    path: path6,
    message: `Source reference "${ref.filePath}" moved to "${movedTo}" (recorded move): the citation resolves there, but it still carries the previous path \u2014 update it`,
    severity: "warning",
    code: "KU_SOURCE_MOVED",
    meta: { movedFrom: ref.filePath, movedTo },
    site,
    target: ref.filePath
  };
}
function suggestCanonical(resolved, ref) {
  if (ref.slug && resolved.content) {
    const found = extractHeadings(resolved.content).find((h) => h.slug === ref.slug);
    if (found) return ` (e.g. "${ref.filePath}@${"#".repeat(found.level)}${found.slug}")`;
  }
  return ` (e.g. "${ref.filePath}@## Section")`;
}
function validateUnitPointer(ref, referringPath, path6, resolver, diagnostics, checkedCsvKeys, site) {
  const unit = ref.unit;
  const subunits = ref.subunits ?? [];
  const resolved = resolver(ref.filePath, referringPath);
  if (!resolved || !resolved.exists) {
    diagnostics.push({
      path: path6,
      message: formatDanglingMessage(ref, resolved),
      severity: "error",
      code: "KU_DANGLING_FILE",
      site,
      target: ref.filePath
    });
    return;
  }
  const moved = movedSourceDiagnostic(ref, resolved, path6, site);
  if (moved) diagnostics.push(moved);
  switch (unit.kind) {
    case "header":
      validateHeaderUnit(ref, unit.slug, unit.level, subunits, resolved, path6, diagnostics, site);
      return;
    case "row":
      validateRowUnit(ref, unit.id, subunits, resolved, path6, diagnostics, checkedCsvKeys, site);
      return;
    case "pointer":
      validatePointerUnit(ref, unit.pointer, resolved, path6, diagnostics, site);
      return;
    case "element":
      validateElementUnit(ref, unit.slug, subunits, resolved, path6, diagnostics, site);
      return;
    case "matrix":
      validateMatrixUnit(
        ref,
        unit.matrixSlug,
        unit.rowSlug,
        unit.colSlug,
        resolved,
        path6,
        diagnostics,
        site
      );
      return;
    default:
      return assertNever(unit, "knowledge unit kind");
  }
}
function validateElementUnit(ref, slug, subunits, resolved, path6, diagnostics, site) {
  if (!resolved.content) return;
  const unitResult = resolveUnit(resolved.content, ref);
  if (!unitResult) {
    if (subunits.length > 0) {
      const baseRef = { ...ref, subunits: [] };
      const baseResult = resolveUnit(resolved.content, baseRef);
      if (!baseResult) {
        diagnostics.push({
          path: path6,
          message: `Source reference "${ref.raw}" points at element "@${slug}" which does not exist in "${ref.fileName}"`,
          severity: "error",
          code: "KU_UNKNOWN_ELEMENT_SLUG",
          site,
          target: ref.filePath
        });
      } else {
        diagnostics.push({
          path: path6,
          message: `Source reference "${ref.raw}" points at field "&${subunits[0]}" which does not exist in element "@${slug}" of "${ref.fileName}"`,
          severity: "error",
          code: "KU_FIELD_OUTSIDE_SECTION",
          site,
          target: ref.filePath
        });
      }
    } else {
      diagnostics.push({
        path: path6,
        message: `Source reference "${ref.raw}" points at element "@${slug}" which does not exist in "${ref.fileName}"`,
        severity: "error",
        code: "KU_UNKNOWN_ELEMENT_SLUG",
        site,
        target: ref.filePath
      });
    }
  }
}
function validateMatrixUnit(ref, matrixSlug, rowSlug, colSlug, resolved, path6, diagnostics, site) {
  if (!resolved.content) return;
  const unitResult = resolveUnit(resolved.content, ref);
  if (!unitResult) {
    if (rowSlug && colSlug) {
      diagnostics.push({
        path: path6,
        message: `Source reference "${ref.raw}" points at matrix cell "&${rowSlug}&${colSlug}" which does not resolve in "${ref.fileName}"`,
        severity: "error",
        code: "KU_UNKNOWN_MATRIX_CELL",
        site,
        target: ref.filePath
      });
    } else {
      diagnostics.push({
        path: path6,
        message: `Source reference "${ref.raw}" points at matrix "@${matrixSlug}" which does not exist in "${ref.fileName}"`,
        severity: "error",
        code: "KU_UNKNOWN_MATRIX_SLUG",
        site,
        target: ref.filePath
      });
    }
  }
}
function validatePointerUnit(ref, pointer, resolved, path6, diagnostics, site) {
  if (!resolved.content) return;
  const found = resolveJsonPointer(resolved.content, pointer);
  if (found.ok) return;
  if (found.reason === "invalid-json") {
    diagnostics.push({
      path: path6,
      message: `Source file "${ref.filePath}" cannot be parsed as JSON`,
      severity: "error",
      code: "KU_INVALID_JSON",
      site,
      target: ref.filePath
    });
    return;
  }
  diagnostics.push({
    path: path6,
    message: `Source reference "${ref.raw}" points at pointer "${pointer}" which does not exist in "${ref.fileName}"`,
    severity: "error",
    code: "KU_UNKNOWN_POINTER",
    site,
    target: ref.filePath
  });
}
function validateHeaderUnit(ref, slug, _level, subunits, resolved, path6, diagnostics, site) {
  const headings = resolved.headings ?? (resolved.content ? extractHeadings(resolved.content).map((h) => h.slug) : void 0);
  const heading = resolved.content ? extractHeadings(resolved.content).find((h) => h.slug === slug) : void 0;
  if (headings && !headings.includes(slug)) {
    diagnostics.push({
      path: path6,
      message: `Source reference "${ref.raw}" points at heading "@${slug}" which does not exist in "${ref.fileName}"`,
      severity: "warning",
      code: "KU_UNKNOWN_SLUG",
      site,
      target: ref.filePath
    });
    return;
  }
  if (subunits.length === 0) return;
  if (subunits.length === 1) {
    const fields = resolved.content && heading ? listSectionFieldsFor(resolved.content, heading) : void 0;
    if (fields === void 0) return;
    if (!fields.includes(normalizeName(subunits[0]))) {
      diagnostics.push({
        path: path6,
        message: `Source reference "${ref.raw}" points at field "&${subunits[0]}" which does not exist in section "@${slug}" of "${ref.fileName}"`,
        severity: "error",
        code: "KU_FIELD_OUTSIDE_SECTION",
        site,
        target: ref.filePath
      });
    }
    return;
  }
  if (subunits.length === 2) {
    if (!resolved.content) return;
    if (!resolveUnit(resolved.content, ref)) {
      diagnostics.push({
        path: path6,
        message: `Source reference "${ref.raw}" points at matrix cell "&${subunits[0]}&${subunits[1]}" which does not resolve in "${ref.fileName}"`,
        severity: "error",
        code: "KU_UNKNOWN_MATRIX_CELL",
        site,
        target: ref.filePath
      });
    }
    return;
  }
  diagnostics.push({
    path: path6,
    message: `Malformed source reference "${ref.raw}" \u2014 a header pointer takes at most one field (&field) or one matrix cell (&row&column)`,
    severity: "error",
    code: "KU_MALFORMED",
    site,
    target: ref.filePath
  });
}
function validateRowUnit(ref, id, subunits, resolved, path6, diagnostics, checkedCsvKeys, site) {
  if (!resolved.content) return;
  const table = parseCsvTable(resolved.content);
  if (table.malformed) {
    diagnostics.push({
      path: path6,
      message: `Source file "${ref.filePath}" cannot be parsed as CSV`,
      severity: "error",
      code: "KU_MALFORMED",
      site,
      target: ref.filePath
    });
    return;
  }
  if (!checkedCsvKeys.has(ref.filePath)) {
    checkedCsvKeys.add(ref.filePath);
    const keys = table.rows.map((r) => (r[0] ?? "").trim());
    const seen = /* @__PURE__ */ new Set();
    for (const key of keys) {
      if (key === "") {
        diagnostics.push({
          path: path6,
          message: `Source file "${ref.filePath}" has a row with an empty key in the first column`,
          severity: "error",
          code: "KU_EMPTY_KEY",
          site,
          target: ref.filePath
        });
      } else if (seen.has(key)) {
        diagnostics.push({
          path: path6,
          message: `Source file "${ref.filePath}" has duplicate key "${key}" in the first column`,
          severity: "error",
          code: "KU_DUPLICATE_KEY",
          site,
          target: ref.filePath
        });
      }
      seen.add(key);
    }
  }
  const rowIdx = table.rows.findIndex((r) => (r[0] ?? "").trim() === id.trim());
  if (rowIdx === -1) {
    diagnostics.push({
      path: path6,
      message: `Source reference "${ref.raw}" points at row "@${id}" which does not exist in "${ref.fileName}"`,
      severity: "error",
      code: "KU_UNKNOWN_ROW",
      site,
      target: ref.filePath
    });
    return;
  }
  if (subunits.length === 0) return;
  if (subunits.length > 1) {
    diagnostics.push({
      path: path6,
      message: `Malformed source reference "${ref.raw}" \u2014 a CSV row takes at most one column (&column)`,
      severity: "error",
      code: "KU_MALFORMED",
      site,
      target: ref.filePath
    });
    return;
  }
  if (!table.headers.includes(normalizeName(subunits[0]))) {
    diagnostics.push({
      path: path6,
      message: `Source reference "${ref.raw}" points at column "&${subunits[0]}" which does not exist in "${ref.fileName}"`,
      severity: "error",
      code: "KU_UNKNOWN_COLUMN",
      site,
      target: ref.filePath
    });
  }
}
function listSectionFieldsFor(content, heading) {
  const fields = listSectionFields(content, heading.slug);
  return fields ?? void 0;
}

// iNNfo/packages/nn-core/src/lineage/fs-snapshot.ts
var fs2 = __toESM(require("node:fs"), 1);
var path2 = __toESM(require("node:path"), 1);

// iNNfo/packages/nn-core/src/changeset/changeset-index.ts
var fs = __toESM(require("node:fs"), 1);
var path = __toESM(require("node:path"), 1);
var import_node_crypto2 = require("node:crypto");

// iNNfo/packages/nn-core/src/cache-dir.ts
var import_node_os = require("node:os");
var import_node_path3 = require("node:path");
function defaultCacheDir() {
  return process.env.INNFO_CACHE_DIR ?? (0, import_node_path3.join)((0, import_node_os.tmpdir)(), "innfo-specs");
}

// iNNfo/packages/nn-core/src/changeset/changeset-index.ts
var INDEX_FORMAT = 1;
var INDEX_VERSION = `${INDEX_FORMAT}-${sha256Hex(String(parseChangeset)).slice(0, 12)}`;
function canonicalRoot(rootDir) {
  const resolved = path.resolve(rootDir);
  let real = resolved;
  try {
    real = fs.realpathSync.native(resolved);
  } catch {
  }
  return process.platform === "win32" ? real.toLowerCase() : real;
}
function changesetIndexFile(rootDir) {
  const key = sha256Hex(canonicalRoot(rootDir)).slice(0, 32);
  return path.join(defaultCacheDir(), "changeset-index", `${key}-${INDEX_VERSION}.json`);
}
function isEntry(value) {
  if (typeof value !== "object" || value === null) return false;
  const e = value;
  return typeof e.s === "number" && typeof e.m === "number" && typeof e.c === "number" && (e.d === null || typeof e.d === "object" && e.d !== void 0);
}
function readIndex(file, root) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return /* @__PURE__ */ new Map();
  }
  if (typeof parsed !== "object" || parsed === null) return /* @__PURE__ */ new Map();
  const index = parsed;
  if (index.version !== INDEX_VERSION || index.root !== root) return /* @__PURE__ */ new Map();
  if (typeof index.entries !== "object" || index.entries === null) return /* @__PURE__ */ new Map();
  const entries = /* @__PURE__ */ new Map();
  for (const [rel, entry] of Object.entries(index.entries)) {
    if (isEntry(entry)) entries.set(rel, entry);
  }
  return entries;
}
function writeIndex(file, root, entries) {
  const body = { version: INDEX_VERSION, root, entries: Object.fromEntries(entries) };
  const tmp = `${file}.${process.pid}.${(0, import_node_crypto2.randomBytes)(6).toString("hex")}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(body));
    fs.renameSync(tmp, file);
  } catch {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
    }
  }
}
function parseForIndex(content) {
  try {
    const { rawContent: _raw, ...doc } = parseChangeset(content);
    return doc;
  } catch {
    return null;
  }
}
function indexedChangesets(rootDir, candidates, listing) {
  const root = canonicalRoot(rootDir);
  const file = changesetIndexFile(rootDir);
  const entries = readIndex(file, root);
  let dirty = false;
  const out = /* @__PURE__ */ new Map();
  for (const rel of candidates) {
    const abs = path.join(rootDir, rel);
    let stat;
    try {
      stat = fs.statSync(abs, { throwIfNoEntry: false });
    } catch {
      stat = void 0;
    }
    if (!stat || !stat.isFile()) {
      if (entries.delete(rel)) dirty = true;
      continue;
    }
    const known = entries.get(rel);
    if (known && known.s === stat.size && known.m === stat.mtimeMs && known.c === stat.ctimeMs) {
      out.set(rel, known.d);
      continue;
    }
    let content;
    try {
      content = fs.readFileSync(abs, "utf8");
    } catch {
      if (entries.delete(rel)) dirty = true;
      continue;
    }
    const doc = parseForIndex(content);
    entries.set(rel, { s: stat.size, m: stat.mtimeMs, c: stat.ctimeMs, d: doc });
    dirty = true;
    out.set(rel, doc === null ? null : JSON.parse(JSON.stringify(doc)));
  }
  for (const rel of [...entries.keys()]) {
    if (listing.seen.has(rel)) continue;
    const slash = rel.lastIndexOf("/");
    if (!listing.dirs.has(slash === -1 ? "" : rel.slice(0, slash))) continue;
    entries.delete(rel);
    dirty = true;
  }
  if (dirty) writeIndex(file, root, entries);
  return out;
}

// iNNfo/packages/nn-core/src/lineage/fs-snapshot.ts
var TEXT_EXTENSIONS = /* @__PURE__ */ new Set([".md", ".csv", ".json", ".html", ".htm", ".txt"]);
var BINARY_ARTIFACT_EXTENSIONS = /* @__PURE__ */ new Set([".docx"]);
function walkDir(dir, baseDir, out, dirs, seen) {
  dirs.add(path2.relative(baseDir, dir).split("\\").join("/"));
  for (const entry of fs2.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path2.join(dir, entry.name);
    const relPath = path2.relative(baseDir, fullPath).split("\\").join("/");
    seen.add(relPath);
    if (entry.name.startsWith(".")) continue;
    if (isExcludedPath(relPath)) continue;
    if (relPath === SYNC_DIR) continue;
    if (entry.isDirectory()) {
      walkDir(fullPath, baseDir, out, dirs, seen);
    } else if (entry.isFile()) {
      const ext = path2.extname(entry.name).toLowerCase();
      if (TEXT_EXTENSIONS.has(ext) || BINARY_ARTIFACT_EXTENSIONS.has(ext)) out.push(relPath);
    }
  }
}
function walkLineage(rootDir) {
  const files = [];
  const dirs = /* @__PURE__ */ new Set();
  const seen = /* @__PURE__ */ new Set();
  if (fs2.existsSync(rootDir)) walkDir(rootDir, rootDir, files, dirs, seen);
  return { files, listing: { dirs, seen } };
}
function readLineageSnapshot(root, parses) {
  const rootDir = path2.resolve(root);
  if (!fs2.existsSync(rootDir)) return [];
  const { files: rels, listing } = walkLineage(rootDir);
  const indexed = parses ? indexedChangesets(rootDir, rels.filter(isChangesetPath), listing) : void 0;
  const snapshots = [];
  for (const rel of rels) {
    const isBinary = BINARY_ARTIFACT_EXTENSIONS.has(path2.extname(rel).toLowerCase());
    const content = isBinary ? "" : fs2.readFileSync(path2.join(rootDir, rel), "utf8");
    if (isNNName(rel) && !isSidecarName(rel)) {
      const parsed = parsedKnowledgeOf(parses, rel, content);
      const role = roleOf({ path: rel, parentSpecName: parsed.frontmatter?.parent_spec?.name });
      if (role !== "knowledge" && role !== "changeset" && role !== "procedure-run") {
        continue;
      }
    }
    if (parses && indexed?.has(rel)) {
      const doc = indexed.get(rel);
      parses.changesets.set(rel, doc === null ? null : { ...doc, rawContent: content });
    }
    snapshots.push({ path: rel, content });
  }
  snapshots.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return snapshots;
}

// iNNfo/packages/nn-core/src/writeOnce/plan.ts
function latestOfFamily(members) {
  let latest;
  for (const member of members) {
    if (!latest || compareMembers(latest.path, member.path) <= 0) latest = member;
  }
  return latest;
}
function planGc(i) {
  const cited = /* @__PURE__ */ new Set();
  for (const p of i.citedPaths) {
    cited.add(p);
    const subject = rawPathOfSidecar(p);
    if (subject) cited.add(subject);
  }
  const candidates = [];
  for (const family of i.families) {
    const members = family.filter((member) => familyOf(member.path) !== null);
    const latest = latestOfFamily(members);
    for (const member of members) {
      if (member === latest || cited.has(member.path)) continue;
      candidates.push(member.path);
    }
  }
  return { candidates: candidates.sort() };
}

// iNNfo/packages/nn-core/src/writeOnce/fs.ts
var import_node_fs2 = require("node:fs");
var path3 = __toESM(require("node:path"), 1);

// iNNfo/packages/nn-core/src/cognitivize/sidecar.ts
var import_yaml8 = __toESM(require_dist(), 1);
var TEXT_NATIVE_FORMATS = /* @__PURE__ */ new Set(["md", "csv", "json"]);
var SIDECAR_SPEC_URL = `https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/${SIDECAR_BLUEPRINT}/${SPEC_FILENAME}`;
var OWNED_KEYS = /* @__PURE__ */ new Set([
  "level",
  "parent_spec",
  "source_file",
  "sha256",
  "size_bytes",
  "source_format",
  "normalized_at",
  "normalized_by",
  "derived_from"
]);
var DROPPED_KEYS = /* @__PURE__ */ new Set(["source_url", "downloaded_at"]);
var FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
function parseSidecarFrontmatter(text2) {
  const normalized = text2.charCodeAt(0) === 65279 ? text2.slice(1) : text2;
  const match = FRONTMATTER_RE.exec(normalized);
  if (!match) return null;
  try {
    const value = (0, import_yaml8.parse)(match[1]);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
function buildSidecar(i) {
  const fm = {
    level: 3,
    parent_spec: { name: SIDECAR_BLUEPRINT, url: SIDECAR_SPEC_URL },
    source_file: i.sourceFile,
    sha256: i.sha256,
    size_bytes: i.sizeBytes,
    source_format: i.sourceFormat,
    normalized_at: i.normalizedAt
  };
  if (i.normalizedBy) fm["normalized_by"] = i.normalizedBy;
  for (const extras of [i.previous ?? {}, i.metadata ?? {}]) {
    for (const [key, value] of Object.entries(extras)) {
      if (!OWNED_KEYS.has(key) && !DROPPED_KEYS.has(key)) fm[key] = value;
    }
  }
  const head = `---
${(0, import_yaml8.stringify)(fm, { lineWidth: 0 })}---
`;
  const body = i.body?.trim();
  return body ? `${head}
${body}
` : head;
}

// iNNfo/packages/nn-core/src/writeOnce/fs.ts
var WriteOnceError = class extends Error {
  code;
  /** The offending workspace-relative path (the stale input, or the over-long target). */
  path;
  constructor(code, offending, detail) {
    super(`${code}: ${offending}: ${detail}`);
    this.name = "WriteOnceError";
    this.code = code;
    this.path = offending;
  }
};
var toPosix = (p) => p.replace(/\\/g, "/");
function resolveInside(root, rel) {
  const rootAbs = path3.resolve(root);
  const target = path3.resolve(rootAbs, rel);
  const within = path3.relative(rootAbs, target);
  if (within === ".." || within.startsWith(".." + path3.sep) || path3.isAbsolute(within)) {
    throw new WriteOnceError("OUTSIDE_ROOT", rel, "path escapes the workspace root");
  }
  return target;
}
async function readOrNull(file) {
  try {
    return await import_node_fs2.promises.readFile(file);
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}
async function readSidecarSha256(root, rawRel) {
  const text2 = await readOrNull(resolveInside(root, sidecarPathOf(rawRel)));
  if (text2 === null) return null;
  const value = parseSidecarFrontmatter(text2.toString("utf8"))?.["sha256"];
  return typeof value === "string" ? value.toLowerCase() : "";
}
async function guardInputs(root, inputs) {
  for (const input of inputs) {
    const recorded = await readSidecarSha256(root, input);
    if (recorded === null) continue;
    const raw = await readOrNull(resolveInside(root, input));
    const actual = raw === null ? "(missing)" : sha256Hex(raw);
    if (recorded !== actual) {
      throw new WriteOnceError(
        "HASH_MISMATCH",
        toPosix(input),
        "raw bytes differ from the sidecar sha256; cognitivize it again"
      );
    }
  }
}
async function listFamily(root, t) {
  let names;
  try {
    names = await import_node_fs2.promises.readdir(resolveInside(root, t.dir));
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
  const dir = toPosix(t.dir).replace(/^\/+|\/+$/g, "");
  return names.filter((name) => {
    const parsed = parseName(name);
    return parsed.kind === "file" && parsed.key === t.key && parsed.ext === t.ext;
  }).map((name) => ({ path: dir ? `${dir}/${name}` : name }));
}
function stampOf(member) {
  if (!member) return void 0;
  const parsed = parseName(member.path.slice(member.path.lastIndexOf("/") + 1));
  return parsed.kind === "file" ? parsed.stamp : void 0;
}
function budgetOrThrow(root, rel, platform) {
  const abs = resolveInside(root, rel);
  const budget = checkPathBudget(abs, platform);
  if (!budget.ok) {
    throw new WriteOnceError(
      "PATH_TOO_LONG",
      toPosix(rel),
      `${budget.length} characters exceeds the ${budget.limit} limit`
    );
  }
}
async function writeOnce(root, t, bytes, o = {}) {
  const now = o.now ?? (() => /* @__PURE__ */ new Date());
  const platform = o.platform ?? process.platform;
  const dirRel = toPosix(t.dir).replace(/^\/+|\/+$/g, "");
  const memberRel = (stamp2) => {
    const name = formatMemberName(t.key, t.ext, stamp2);
    return dirRel ? `${dirRel}/${name}` : name;
  };
  const buffer = typeof bytes === "string" ? Buffer.from(bytes, "utf8") : Buffer.from(bytes);
  budgetOrThrow(root, memberRel(nextStamp(now())), platform);
  await guardInputs(root, o.inputs ?? []);
  const latest = latestOfFamily(await listFamily(root, t));
  if (latest) {
    const recorded = await readSidecarSha256(root, latest.path);
    const stored = recorded ? recorded : sha256Hex(await readOrNull(resolveInside(root, latest.path)) ?? Buffer.alloc(0));
    if (stored === sha256Hex(buffer)) return { status: "deduplicated", path: latest.path };
  }
  await import_node_fs2.promises.mkdir(resolveInside(root, dirRel), { recursive: true });
  let stamp = nextStamp(now(), stampOf(latest));
  for (; ; ) {
    const rel = memberRel(stamp);
    budgetOrThrow(root, rel, platform);
    try {
      const handle = await import_node_fs2.promises.open(resolveInside(root, rel), "wx");
      try {
        await handle.writeFile(buffer);
      } finally {
        await handle.close();
      }
      return { status: "written", path: rel };
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      stamp = { stamp: stamp.stamp, seq: stamp.seq + 1 };
    }
  }
}
async function collectFamilies(root) {
  const rootAbs = path3.resolve(root);
  const families = /* @__PURE__ */ new Map();
  const walk = async (rel) => {
    const entries = await import_node_fs2.promises.readdir(path3.join(rootAbs, rel), { withFileTypes: true });
    for (const entry of entries) {
      const entryRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (isExcludedPath(entryRel)) continue;
      if (entry.isDirectory()) {
        await walk(entryRel);
      } else if (entry.isFile()) {
        const family = familyOf(entryRel);
        if (!family) continue;
        const id = JSON.stringify([family.dir, family.key, family.ext]);
        const members = families.get(id) ?? [];
        members.push({ path: entryRel });
        families.set(id, members);
      }
    }
  };
  await walk("");
  return [...families.values()];
}
async function applyGc(root, confirmed, o) {
  if (confirmed.length === 0) return { deleted: [] };
  const plan = planGc({ families: await collectFamilies(root), citedPaths: await o.citedPaths() });
  const allowed = new Set(plan.candidates);
  const deleted = [];
  for (const rel of confirmed.map(toPosix)) {
    if (!allowed.has(rel)) continue;
    await import_node_fs2.promises.rm(resolveInside(root, rel), { force: true });
    await import_node_fs2.promises.rm(resolveInside(root, sidecarPathOf(rel)), { force: true });
    deleted.push(rel);
  }
  return { deleted: deleted.sort() };
}

// iNNfo/packages/nn-core/src/cognitivize/cognitivize.ts
var import_node_fs3 = require("node:fs");
var path4 = __toESM(require("node:path"), 1);
var toPosix2 = (p) => p.replace(/\\/g, "/");
var isoSeconds = (at) => at.toISOString().replace(/\.\d{3}Z$/, "Z");
async function cognitivize(root, rel, o = {}) {
  const rootAbs = path4.resolve(root);
  const abs = path4.resolve(rootAbs, rel);
  if (!isInsideRoot(rootAbs, abs)) {
    throw new RangeError(`${rel}: path escapes the workspace root`);
  }
  const relPath = toPosix2(path4.relative(rootAbs, abs));
  const reject = (reason) => ({
    status: "rejected",
    path: relPath,
    reason
  });
  if (isSidecarName(relPath)) return reject("sidecar");
  if (isNNName(relPath)) return reject("nn-document");
  if (isExcludedPath(relPath)) return reject("excluded");
  const sidecarRel = sidecarPathOf(relPath);
  if (!checkPathBudget(path4.join(rootAbs, sidecarRel), o.platform ?? process.platform).ok) {
    return reject("path-too-long");
  }
  const parsed = parseName(relPath.slice(relPath.lastIndexOf("/") + 1));
  if (parsed.kind !== "file" || parsed.ext === "") return reject("no-extension");
  const stat = await import_node_fs3.promises.stat(abs).catch(() => null);
  if (!stat?.isFile()) return reject("not-found");
  const bytes = await import_node_fs3.promises.readFile(abs);
  const sha256 = sha256Hex(bytes);
  const sidecarAbs = path4.join(rootAbs, sidecarRel);
  const existing = await readOrNull(sidecarAbs);
  const previous = existing ? parseSidecarFrontmatter(existing.toString("utf8")) : null;
  if (previous && String(previous["sha256"] ?? "").toLowerCase() === sha256) {
    return { status: "unchanged", sidecar: sidecarRel, sha256 };
  }
  const format = parsed.ext.toLowerCase();
  const textNative = TEXT_NATIVE_FORMATS.has(format);
  if (!textNative && !o.normalizer) return { status: "requires-normalizer", path: relPath };
  const normalized = o.normalizer ? await o.normalizer({ path: relPath, ext: format, bytes }) : void 0;
  const nowIso = isoSeconds((o.now ?? (() => /* @__PURE__ */ new Date()))());
  const text2 = buildSidecar({
    sourceFile: relPath,
    sha256,
    sizeBytes: bytes.byteLength,
    sourceFormat: format,
    normalizedAt: nowIso,
    normalizedBy: normalized?.normalizedBy,
    previous,
    metadata: {
      ...normalized?.metadata,
      ...o.origin ? { ...o.origin, retrieved_at: nowIso } : {}
    },
    body: textNative ? void 0 : normalized?.body
  });
  await import_node_fs3.promises.writeFile(sidecarAbs, text2, "utf8");
  return { status: existing ? "refreshed" : "written", sidecar: sidecarRel, sha256 };
}
var IMPORT_DIR = "sources/import";
async function importRaw(root, externalAbs, o = {}) {
  const base = path4.basename(externalAbs);
  const rejected = (reason) => ({
    status: "rejected",
    path: externalAbs,
    reason
  });
  if (isSidecarName(base)) return rejected("sidecar");
  if (isNNName(base)) return rejected("nn-document");
  const bytes = await readOrNull(externalAbs).catch(() => null);
  const parsed = parseName(base);
  if (bytes === null || parsed.kind !== "file") return rejected("not-found");
  const written = await writeOnce(
    root,
    { dir: o.dir ?? IMPORT_DIR, key: parsed.key, ext: parsed.ext },
    bytes,
    { now: o.now, platform: o.platform }
  );
  const result = await cognitivize(root, written.path, o);
  return {
    status: written.status === "written" ? "imported" : "deduplicated",
    path: written.path,
    cognitivize: result
  };
}

// iNNfo/packages/nn-core/src/sync/refresh.ts
var import_node_fs4 = require("node:fs");
var path5 = __toESM(require("node:path"), 1);
var IMPORT_DIR2 = "sources/import";
var digestOf = (entries) => sha256Hex(
  [...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([p, s]) => `${p}	${s}
`).join("")
);
async function shaTree(dir) {
  const out = /* @__PURE__ */ new Map();
  const walk = async (rel) => {
    let entries;
    try {
      entries = await import_node_fs4.promises.readdir(path5.join(dir, rel), { withFileTypes: true });
    } catch (e) {
      if (e.code === "ENOENT") return;
      throw e;
    }
    for (const entry of entries) {
      const entryRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(entryRel);
      else if (entry.isFile())
        out.set(entryRel, sha256Hex(await import_node_fs4.promises.readFile(path5.join(dir, entryRel))));
    }
  };
  await walk("");
  return out;
}
async function classify(rel, abs, inDomain) {
  const base = rel.slice(rel.lastIndexOf("/") + 1);
  const bytes = await import_node_fs4.promises.readFile(abs);
  const file = { rel, abs, bytes, sha: sha256Hex(bytes) };
  if (isNNName(base)) {
    if (isSidecarName(base)) return null;
    let frontmatter = null;
    try {
      frontmatter = parseFrontmatter(bytes.toString("utf8"));
    } catch {
      return null;
    }
    return frontmatter && isModelCandidate({ path: rel, frontmatter }) ? { ...file, model: true } : null;
  }
  return inDomain ? null : { ...file, model: false };
}
async function enumerateOrigin(s, originAbs) {
  if (s.kind === "file") {
    const found = await classify(path5.basename(originAbs), originAbs, false);
    return found ? [found] : [];
  }
  const inDomain = await import_node_fs4.promises.lstat(path5.join(originAbs, ENTRYPOINT_FILENAME)).then((st) => st.isFile()).catch(() => false);
  const out = [];
  const walk = async (rel) => {
    for (const entry of await import_node_fs4.promises.readdir(path5.join(originAbs, rel), { withFileTypes: true })) {
      const entryRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (isExcludedPath(entryRel) || isUnderRootSources(entryRel)) continue;
      if (entry.isDirectory()) await walk(entryRel);
      else if (entry.isFile()) {
        const found = await classify(entryRel, path5.join(originAbs, entryRel), inDomain);
        if (found) out.push(found);
      }
    }
  };
  await walk("");
  return out;
}
async function latestMemberSha(root, dirRel, key, ext) {
  let names;
  try {
    names = await import_node_fs4.promises.readdir(path5.join(root, dirRel));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
  const members = names.filter((name) => {
    const parsed = parseName(name);
    return parsed.kind === "file" && parsed.key === key && parsed.ext === ext;
  }).map((name) => ({ path: `${dirRel}/${name}` }));
  const latest = latestOfFamily(members);
  const bytes = latest ? await readOrNull(path5.join(root, latest.path)) : null;
  return bytes ? sha256Hex(bytes) : null;
}
async function pruneEmptyDirs(from, stop) {
  let dir = from;
  while (dir !== stop && isInsideRoot(stop, dir)) {
    const left = await import_node_fs4.promises.readdir(dir).catch(() => null);
    if (!left || left.length > 0) return;
    await import_node_fs4.promises.rmdir(dir);
    dir = path5.dirname(dir);
  }
}
async function refreshSynchronization(root, s, o = {}) {
  if (!SLUG_RE.test(s.alias))
    throw new RangeError(`SYNC_ALIAS_INVALID: "${s.alias}" is not a folder-safe slug`);
  const rootAbs = path5.resolve(root);
  const mirrorDir = path5.join(rootAbs, SYNC_DIR, s.alias);
  const platform = o.platform ?? process.platform;
  const existing = await shaTree(mirrorDir);
  const idle = (status) => {
    const digest = digestOf(existing);
    return { alias: s.alias, status, files: [], digestBefore: digest, digestAfter: digest };
  };
  if (s.status === "paused") return idle("skipped");
  const originAbs = path5.resolve(s.origin);
  const stat = await import_node_fs4.promises.stat(originAbs).catch(() => null);
  if (!stat || (s.kind === "file" ? !stat.isFile() : !stat.isDirectory()))
    return idle("unreachable");
  const [originReal, rootReal] = await Promise.all([import_node_fs4.promises.realpath(originAbs), import_node_fs4.promises.realpath(rootAbs)]);
  if (originReal === rootReal || isInsideRoot(rootReal, originReal)) {
    throw new RangeError(
      `SYNC_SELF_LOOP: origin ${s.origin} is inside the domaiNN; a mirror would recurse`
    );
  }
  if (originReal === rootReal || isInsideRoot(originReal, rootReal)) {
    throw new RangeError(
      `SYNC_SELF_LOOP: the domaiNN is inside origin ${s.origin}; a mirror would recurse`
    );
  }
  const originFiles = await enumerateOrigin(s, originAbs);
  const before = /* @__PURE__ */ new Map();
  const after = /* @__PURE__ */ new Map();
  const files = [];
  const writes = [];
  const note = (p, b, a) => {
    if (b !== null) before.set(p, b);
    if (a !== null) after.set(p, a);
  };
  const overBudget = (abs, rel) => {
    const budget = checkPathBudget(abs, platform);
    if (!budget.ok) {
      throw new RangeError(
        `SYNC_PATH_TOO_LONG: ${rel} (${budget.length} characters exceeds the ${budget.limit} limit)`
      );
    }
  };
  const models = originFiles.filter((f) => f.model);
  for (const f of models) {
    const prior = existing.get(f.rel) ?? null;
    note(f.rel, prior, f.sha);
    if (prior === f.sha) continue;
    const target = path5.join(mirrorDir, ...f.rel.split("/"));
    overBudget(target, f.rel);
    files.push({ path: f.rel, before: prior, after: f.sha });
    writes.push(async () => {
      await import_node_fs4.promises.mkdir(path5.dirname(target), { recursive: true });
      await import_node_fs4.promises.writeFile(target, f.bytes);
    });
  }
  const planned = new Set(models.map((f) => f.rel));
  for (const [rel, prior] of existing) {
    if (planned.has(rel)) continue;
    before.set(rel, prior);
    files.push({ path: rel, before: prior, after: null });
    writes.push(async () => {
      const target = path5.join(mirrorDir, ...rel.split("/"));
      await import_node_fs4.promises.rm(target, { force: true });
      await pruneEmptyDirs(path5.dirname(target), mirrorDir);
    });
  }
  for (const f of originFiles.filter((x) => !x.model)) {
    const base = f.rel.slice(f.rel.lastIndexOf("/") + 1);
    const parsed = parseName(base);
    if (parsed.kind !== "file" || parsed.ext === "") continue;
    const folder = f.rel.includes("/") ? `/${f.rel.slice(0, f.rel.lastIndexOf("/"))}` : "";
    const dirRel = `${IMPORT_DIR2}/${s.alias}${folder}`;
    const prior = await latestMemberSha(rootAbs, dirRel, parsed.key, parsed.ext);
    note(f.rel, prior, f.sha);
    if (prior === f.sha) continue;
    overBudget(
      path5.join(
        rootAbs,
        sidecarPathOf(`${dirRel}/${parsed.key}_00000000T000000Z-99.${parsed.ext}`)
      ),
      f.rel
    );
    files.push({ path: f.rel, before: prior, after: f.sha });
    writes.push(async () => {
      const r = await importRaw(rootAbs, f.abs, {
        dir: dirRel,
        origin: { synchronization: s.alias, origin_uri: s.origin, origin_path: f.rel },
        now: o.now,
        platform: o.platform,
        normalizer: o.normalizer
      });
      if (r.status === "rejected") throw new Error(`SYNC_IMPORT_REJECTED: ${f.rel} (${r.reason})`);
    });
  }
  for (const write of writes) await write();
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return {
    alias: s.alias,
    status: files.length === 0 ? "unchanged" : "refreshed",
    files,
    digestBefore: digestOf(before),
    digestAfter: digestOf(after)
  };
}
async function removeOrphanMirrors(root, aliases) {
  const syncDir = path5.join(path5.resolve(root), SYNC_DIR);
  const entries = await import_node_fs4.promises.readdir(syncDir, { withFileTypes: true }).catch(() => []);
  const results = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || aliases.includes(entry.name)) continue;
    const dir = path5.join(syncDir, entry.name);
    const tree = await shaTree(dir);
    await import_node_fs4.promises.rm(dir, { recursive: true, force: true });
    results.push({
      alias: entry.name,
      status: "removed",
      files: [...tree].map(([p, before]) => ({ path: p, before, after: null })),
      digestBefore: digestOf(tree),
      digestAfter: digestOf(/* @__PURE__ */ new Map())
    });
  }
  return results;
}

// iNNfo/packages/nn-core/src/legacy/migrate-command.ts
var MIGRATE_DOMAIN_COMMAND = "node ~/.agents/skills/nn-update/scripts/migrate-domain.js";
function migrateDomainCommand(mode) {
  return `${MIGRATE_DOMAIN_COMMAND} --domain-dir <dir> ${mode}`;
}
var IMPORT_AS_SOURCE_COMMAND = migrateDomainCommand(
  "--import-as-source --new-domain-dir <new-dir>"
);
function retiredFieldDetail(concept, element, field, replacement) {
  return `${concept} "${element}" uses retired field "${field}::" instead of "${replacement}::". Run \`${IMPORT_AS_SOURCE_COMMAND}\`.`;
}

// iNNfo/packages/nn-core/src/sync/declarations.ts
var SOURCES_CATALOG_FILE = "sources/sources_NN.md";
var CONCEPT2 = "Synchronization";
var text = (value) => typeof value === "string" ? value.trim() : "";
function readSynchronizations(catalog) {
  const synchronizations = [];
  const diagnostics = [];
  const seen = /* @__PURE__ */ new Set();
  for (const el of parseKnowledge(catalog).elements.get(CONCEPT2) ?? []) {
    if (el.fields["state"] !== void 0) {
      diagnostics.push({
        path: `elements.${CONCEPT2}.${el.name}.fields.state`,
        message: `LEGACY_SYNCHRONIZATION_STATE: ${retiredFieldDetail(CONCEPT2, el.name, "state", "status")}`,
        severity: "error",
        code: "LEGACY_SYNCHRONIZATION_STATE",
        meta: { field: "state" }
      });
      continue;
    }
    const alias = text(el.fields["alias"]);
    const path6 = `elements.${CONCEPT2}.${el.name}.fields.alias`;
    if (!SLUG_RE.test(alias)) {
      diagnostics.push({
        path: path6,
        message: `SYNC_ALIAS_INVALID: alias "${alias}" of Synchronization "${el.name}" is not a folder-safe slug; use lowercase letters, digits and hyphens`,
        severity: "error",
        code: "SYNC_ALIAS_INVALID",
        meta: { field: "alias" }
      });
      continue;
    }
    if (seen.has(alias)) {
      diagnostics.push({
        path: path6,
        message: `SYNC_ALIAS_DUPLICATE: alias "${alias}" of Synchronization "${el.name}" is already declared; aliases are unique within the domaiNN`,
        severity: "error",
        code: "SYNC_ALIAS_DUPLICATE",
        meta: { field: "alias" }
      });
      continue;
    }
    seen.add(alias);
    synchronizations.push({
      alias,
      origin: text(el.fields["origin_uri"]),
      kind: text(el.fields["kind"]) === "file" ? "file" : "folder",
      status: text(el.fields["status"]) === "paused" ? "paused" : "active"
    });
  }
  return { synchronizations, diagnostics };
}

// iNNfo/packages/nn-core/src/fs-noise.ts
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ENTRYPOINT_FILENAME,
  IGNORED_DIRECTORIES,
  SIDECAR_BLUEPRINT,
  SIDECAR_SPEC_URL,
  SOURCES_CATALOG_FILE,
  SPEC_FILENAME,
  TEXT_NATIVE_FORMATS,
  WriteOnceError,
  applyGc,
  blueprintNameOf,
  buildChangeLog,
  buildSidecar,
  canonicalModelId,
  changesetStampOf,
  checkInstanceName,
  checkNameInvariant,
  checkPathBudget,
  cognitivize,
  collectFamilies,
  compareMembers,
  coreBlueprintKey,
  createFsSourceResolver,
  displayStem,
  ensureNNFilename,
  evidenceCitationSites,
  extractDeclaredCitations,
  extractFileCitations,
  extractHeadings,
  familyOf,
  formatAddress,
  formatMemberName,
  formatNNName,
  formatUtcStamp,
  headingSlugParts,
  importRaw,
  instanceFileName,
  isAddressError,
  isBackupDir,
  isConsoleModel,
  isExcludedPath,
  isJsonPointer,
  isModelCandidate,
  isNNName,
  isOsShellFile,
  isProcedureDocument,
  isRegenerableView,
  isSidecarName,
  isUnderRootSources,
  isWorkspaceNoise,
  latestOfFamily,
  nextStamp,
  normalizeName,
  osShellFileNames,
  parentSpecNameOf,
  parseAddress,
  parseCitation,
  parseCitationResult,
  parseName,
  parseSidecarFrontmatter,
  planGc,
  procedureIdInScope,
  procedureIdOf,
  projectLineage,
  rawPathOfSidecar,
  readLineageSnapshot,
  readSidecarSha256,
  readSynchronizations,
  refreshSynchronization,
  removeOrphanMirrors,
  resolveJsonPointer,
  roleOf,
  serializeKnowledgeUnitRef,
  sha256Hex,
  sidecarPathOf,
  slugifyHeading,
  slugifyUnitHeading,
  validateCitations,
  versionSkew,
  writeOnce
});
