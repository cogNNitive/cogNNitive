/**
 * GENERATED FILE — DO NOT EDIT.
 * Source: iNNfo/packages/nn-core (planDomainScaffold, parseKnowledge, serializeKnowledge, freeze_slugs)
 * Regenerate: node scripts/build/build-preflight-primitives.mjs
 * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).
 *
 * Includes third-party code:
 *   - yaml (ISC - Copyright (c) Eemeli Aro <eemeli@gmail.com>)
 */
// @ts-nocheck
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
    function visit_(key, node, visitor, path) {
      const ctrl = callVisitor(key, node, visitor, path);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path, ctrl);
        return visit_(key, ctrl, visitor, path);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path = Object.freeze(path.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = visit_(i, node.items[i], visitor, path);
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
          path = Object.freeze(path.concat(node));
          const ck = visit_("key", node.key, visitor, path);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = visit_("value", node.value, visitor, path);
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
    async function visitAsync_(key, node, visitor, path) {
      const ctrl = await callVisitor(key, node, visitor, path);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path, ctrl);
        return visitAsync_(key, ctrl, visitor, path);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path = Object.freeze(path.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = await visitAsync_(i, node.items[i], visitor, path);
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
          path = Object.freeze(path.concat(node));
          const ck = await visitAsync_("key", node.key, visitor, path);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = await visitAsync_("value", node.value, visitor, path);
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
    function callVisitor(key, node, visitor, path) {
      if (typeof visitor === "function")
        return visitor(key, node, path);
      if (identity.isMap(node))
        return visitor.Map?.(key, node, path);
      if (identity.isSeq(node))
        return visitor.Seq?.(key, node, path);
      if (identity.isPair(node))
        return visitor.Pair?.(key, node, path);
      if (identity.isScalar(node))
        return visitor.Scalar?.(key, node, path);
      if (identity.isAlias(node))
        return visitor.Alias?.(key, node, path);
      return void 0;
    }
    function replaceNode(key, path, node) {
      const parent = path[path.length - 1];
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
    function collectionFromPath(schema, path, value) {
      let v = value;
      for (let i = path.length - 1; i >= 0; --i) {
        const k = path[i];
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
    var isEmptyPath = (path) => path == null || typeof path === "object" && !!path[Symbol.iterator]().next().done;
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
      addIn(path, value) {
        if (isEmptyPath(path))
          this.add(value);
        else {
          const [key, ...rest] = path;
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
      deleteIn(path) {
        const [key, ...rest] = path;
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
      getIn(path, keepScalar) {
        const [key, ...rest] = path;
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
      hasIn(path) {
        const [key, ...rest] = path;
        if (rest.length === 0)
          return this.has(key);
        const node = this.get(key, true);
        return identity.isCollection(node) ? node.hasIn(rest) : false;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path, value) {
        const [key, ...rest] = path;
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
      addIn(path, value) {
        if (assertCollection(this.contents))
          this.contents.addIn(path, value);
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
      deleteIn(path) {
        if (Collection.isEmptyPath(path)) {
          if (this.contents == null)
            return false;
          this.contents = null;
          return true;
        }
        return assertCollection(this.contents) ? this.contents.deleteIn(path) : false;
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
      getIn(path, keepScalar) {
        if (Collection.isEmptyPath(path))
          return !keepScalar && identity.isScalar(this.contents) ? this.contents.value : this.contents;
        return identity.isCollection(this.contents) ? this.contents.getIn(path, keepScalar) : void 0;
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
      hasIn(path) {
        if (Collection.isEmptyPath(path))
          return this.contents !== void 0;
        return identity.isCollection(this.contents) ? this.contents.hasIn(path) : false;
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
      setIn(path, value) {
        if (Collection.isEmptyPath(path)) {
          this.contents = value;
        } else if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, Array.from(path), value);
        } else if (assertCollection(this.contents)) {
          this.contents.setIn(path, value);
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
        const { start, key, sep, value } = collItem;
        const keyProps = resolveProps.resolveProps(start, {
          indicator: "explicit-key-ind",
          next: key ?? sep?.[0],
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
          if (!keyProps.anchor && !keyProps.tag && !sep) {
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
        const valueProps = resolveProps.resolveProps(sep ?? [], {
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
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : composeEmptyNode(ctx, offset, sep, null, valueProps, onError);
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
        let sep = "";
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
                comment += sep + cb;
              sep = "";
              break;
            }
            case "newline":
              if (comment)
                sep += source;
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
        const { start, key, sep, value } = collItem;
        const props = resolveProps.resolveProps(start, {
          flow: fcName,
          indicator: "explicit-key-ind",
          next: key ?? sep?.[0],
          offset,
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (!props.found) {
          if (!props.anchor && !props.tag && !sep && !value) {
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
        if (!isMap && !sep && !props.found) {
          const valueNode = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, sep, null, props, onError);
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
          const valueProps = resolveProps.resolveProps(sep ?? [], {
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
              if (sep)
                for (const st of sep) {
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
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode(ctx, valueProps.end, sep, null, valueProps, onError) : null;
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
      let sep = "";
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
          value += sep + indent.slice(trimIndent) + content;
          sep = "\n";
        } else if (indent.length > trimIndent || content[0] === "	") {
          if (sep === " ")
            sep = "\n";
          else if (!prevMoreIndented && sep === "\n")
            sep = "\n\n";
          value += sep + indent.slice(trimIndent) + content;
          sep = "\n";
          prevMoreIndented = true;
        } else if (content === "") {
          if (sep === "\n")
            value += "\n";
          else
            sep = "\n";
        } else {
          value += sep + content;
          sep = " ";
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
      let sep = " ";
      let pos = line.lastIndex;
      while (match = line.exec(source)) {
        const lm = match[1].replace(trimBoth, "");
        if (lm === "") {
          if (sep === "\n")
            res += sep;
          else
            sep = "\n";
        } else {
          res += sep + lm;
          sep = " ";
        }
        pos = line.lastIndex;
      }
      const last = /[ \t]*(.*)/sy;
      last.lastIndex = pos;
      match = last.exec(source);
      return res + sep + (match?.[1] ?? "");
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
    function stringifyItem({ start, key, sep, value }) {
      let res = "";
      for (const st of start)
        res += st.source;
      if (key)
        res += stringifyToken(key);
      if (sep)
        for (const st of sep)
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
    visit.itemAtPath = (cst, path) => {
      let item = cst;
      for (const [field, index] of path) {
        const tok = item?.[field];
        if (tok && "items" in tok) {
          item = tok.items[index];
        } else
          return void 0;
      }
      return item;
    };
    visit.parentCollection = (cst, path) => {
      const parent = visit.itemAtPath(cst, path.slice(0, -1));
      const field = path[path.length - 1][0];
      const coll = parent?.[field];
      if (coll && "items" in coll)
        return coll;
      throw new Error("Parent collection not found");
    };
    function _visit(path, item, visitor) {
      let ctrl = visitor(item, path);
      if (typeof ctrl === "symbol")
        return ctrl;
      for (const field of ["key", "value"]) {
        const token = item[field];
        if (token && "items" in token) {
          for (let i = 0; i < token.items.length; ++i) {
            const ci = _visit(Object.freeze(path.concat([[field, i]])), token.items[i], visitor);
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
            ctrl = ctrl(item, path);
        }
      }
      return typeof ctrl === "function" ? ctrl(item, path) : ctrl;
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
          let sep;
          if (scalar.end) {
            sep = scalar.end;
            sep.push(this.sourceToken);
            delete scalar.end;
          } else
            sep = [this.sourceToken];
          const map = {
            type: "block-map",
            offset: scalar.offset,
            indent: scalar.indent,
            items: [{ start, key: scalar, sep }]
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
                  const sep = it.sep;
                  sep.push(this.sourceToken);
                  delete it.key;
                  delete it.sep;
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: start2, key, sep }]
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
            const sep = fc.end.splice(1, fc.end.length);
            sep.push(this.sourceToken);
            const map = {
              type: "block-map",
              offset: fc.offset,
              indent: fc.indent,
              items: [{ start, key: fc, sep }]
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

// <stdin>
var stdin_exports = {};
__export(stdin_exports, {
  applyMutation: () => applyMutation,
  buildLineageChangeset: () => buildLineageChangeset,
  freeze_slugs: () => freeze_slugs,
  parseKnowledge: () => parseKnowledge,
  planDomainScaffold: () => planDomainScaffold,
  resolveBlueprintSchema: () => resolveBlueprintSchema,
  serializeKnowledge: () => serializeKnowledge
});
module.exports = __toCommonJS(stdin_exports);

// iNNfo/packages/nn-core/src/parser/slug.ts
function nfc(text) {
  return text.normalize("NFC");
}
function stripCombiningMarks(text) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "");
}
function slugify(name) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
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

// iNNfo/packages/nn-core/src/legacy/migrate-command.ts
var MIGRATE_DOMAIN_COMMAND = "node ~/.agents/skills/nn-update/scripts/migrate-domain.js";
function migrateDomainCommand(mode) {
  return `${MIGRATE_DOMAIN_COMMAND} --domain-dir <dir> ${mode}`;
}
var IMPORT_AS_SOURCE_COMMAND = migrateDomainCommand(
  "--import-as-source --new-domain-dir <new-dir>"
);

// iNNfo/packages/nn-core/src/parser/yaml.ts
var import_yaml = __toESM(require_dist(), 1);

// iNNfo/packages/nn-core/src/parser/markdown.ts
var YAML_BLOCK_RE = /^---\r?\n([\s\S]*?)\r?\n---/;
var BOM_CHAR = String.fromCharCode(65279);
function normalizeSource(text) {
  const withoutBom = text.charCodeAt(0) === 65279 ? text.replace(/^\uFEFF+/, "") : text;
  return withoutBom.replace(/\r\n?/g, "\n");
}
function parseMarkdownTable(md) {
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
function printTaxonomyNode(name, allEdges, lines, depth, ancestors = /* @__PURE__ */ new Set()) {
  if (name !== "") {
    if (ancestors.has(name)) return;
    const indent = "  ".repeat(depth);
    lines.push(`${indent}* [[${name}]]`);
  }
  const nextAncestors = name === "" ? ancestors : /* @__PURE__ */ new Set([...ancestors, name]);
  const children = allEdges.filter((e) => e.parent === name);
  for (const child of children) {
    printTaxonomyNode(child.child, allEdges, lines, depth + 1, nextAncestors);
  }
}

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
function matrixAxes(matrix) {
  const derived = derivedAxes(matrix.cells);
  const rows = [...matrix.rows ?? []];
  const cols = [...matrix.cols ?? []];
  for (const r of derived.rows) pushUnique(rows, r);
  for (const c of derived.cols) pushUnique(cols, c);
  return { rows, cols };
}
function explicitAxes(cells, rows, cols) {
  const derived = derivedAxes(cells);
  return sameList(rows, derived.rows) && sameList(cols, derived.cols) ? {} : { rows, cols };
}
function pruneMatrixAxes(matrix) {
  const { rows, cols } = matrixAxes(matrix);
  const live = matrix.cells.filter((c) => isEvaluatedCellValue(c.value));
  const keep = explicitAxes(
    matrix.cells,
    rows.filter((r) => live.some((c) => c.row === r)),
    cols.filter((c) => live.some((cell) => cell.col === c))
  );
  delete matrix.rows;
  delete matrix.cols;
  if (keep.rows) matrix.rows = keep.rows;
  if (keep.cols) matrix.cols = keep.cols;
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
  const rows = parseMarkdownTable(content);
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
  const rows = parseMarkdownTable(content);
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
function serializePropertyValue(value, rawText) {
  if (rawText !== void 0 && rawTextStillMatches(rawText, value)) {
    return rawText;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("[[") && trimmed.endsWith("]]")) {
      return trimmed;
    }
    return serializeScalarString(value);
  }
  if (Array.isArray(value)) {
    const hasWikiLink = value.some(
      (v) => typeof v === "string" && v.trim().startsWith("[[") && v.trim().endsWith("]]")
    );
    if (hasWikiLink) {
      return `[${value.map((v) => serializePropertyValue(v)).join(", ")}]`;
    }
    const list = serializeListValue(value);
    if (list !== null) return list;
  }
  return JSON.stringify(value);
}
function rawTextStillMatches(rawText, value) {
  try {
    return JSON.stringify(parsePropertyValue(rawText)) === JSON.stringify(value);
  } catch {
    return false;
  }
}
function serializeScalarString(value) {
  if (needsQuoting(value)) return JSON.stringify(value);
  return value;
}
function needsQuoting(value) {
  if (value === "") return true;
  if (value !== value.trim()) return true;
  if (/\n/.test(value)) return true;
  if (/^[[{"']/.test(value)) return true;
  const lower = value.toLowerCase();
  if (lower === "true" || lower === "false" || lower === "null") return true;
  if (/^-?\d+$/.test(value) || /^-?\d+\.\d+$/.test(value)) return true;
  return false;
}
function serializeListValue(value) {
  if (value.length === 0) return "[]";
  if (!value.every(isSafeListItem)) return null;
  return `[${value.map(String).join(", ")}]`;
}
function isSafeListItem(v) {
  if (typeof v === "number" || typeof v === "boolean") return true;
  return typeof v === "string" && !/[,[\]]/.test(v);
}
function rawFrontmatterStillMatches(rawFrontmatter, fm) {
  try {
    const reparsed = parseFrontmatter(rawFrontmatter, () => {
    });
    return JSON.stringify(reparsed) === JSON.stringify(fm);
  } catch {
    return false;
  }
}
var CONSTRUCTED_FRONTMATTER_KEYS = /* @__PURE__ */ new Set([
  "spec_version",
  "spec_url",
  "knowledge_slug",
  "workspace_id",
  "level",
  "parent_spec",
  "knowledge_version",
  "blueprint_version",
  "blueprint_name",
  "title",
  "matrices",
  "concepts"
]);
function q(value) {
  return JSON.stringify(String(value));
}
function serializeKnowledge(model) {
  const lines = [];
  const fm = model.frontmatter;
  const useRawFrontmatter = model.rawFrontmatter !== void 0 && rawFrontmatterStillMatches(model.rawFrontmatter, fm);
  if (useRawFrontmatter) {
    lines.push(...model.rawFrontmatter.split("\n"));
  } else {
    lines.push("---");
    if (fm.level !== 3 || fm.spec_version) {
      lines.push(`spec_version: ${q(fm.spec_version || "V_0-5-0")}`);
    }
    if (fm.spec_url) {
      lines.push(`spec_url: ${q(fm.spec_url)}`);
    }
    if (fm.knowledge_slug) {
      lines.push(`knowledge_slug: ${q(fm.knowledge_slug)}`);
    }
    if (fm.workspace_id) {
      lines.push(`workspace_id: ${q(fm.workspace_id)}`);
    }
    if (fm.level !== void 0) lines.push(`level: ${fm.level}`);
    if (fm.parent_spec) {
      lines.push("parent_spec:");
      lines.push(`  name: ${q(fm.parent_spec.name)}`);
      lines.push(`  url: ${q(fm.parent_spec.url)}`);
    }
    if (fm.knowledge_version) {
      lines.push(`knowledge_version: ${q(fm.knowledge_version)}`);
    }
    if (fm.blueprint_version) lines.push(`blueprint_version: ${q(fm.blueprint_version)}`);
    if (fm.blueprint_name) lines.push(`blueprint_name: ${q(fm.blueprint_name)}`);
    if (fm.title) lines.push(`title: ${q(fm.title)}`);
    const matrices = fm.matrices;
    if (matrices && matrices.length > 0) {
      lines.push("matrices:");
      for (const m of matrices) {
        lines.push(`  - name: ${q(m.name)}`);
        if (m.slug) lines.push(`    slug: ${q(m.slug)}`);
        lines.push(`    source: ${q(m.source)}`);
        lines.push(`    target: ${q(m.target)}`);
        if (m.values && m.values.length > 0) {
          lines.push(`    values: [${m.values.map(q).join(", ")}]`);
        } else if (m.params) {
          lines.push(`    params: ${q(m.params)}`);
        }
        if (m.widgetType) lines.push(`    widgetType: ${q(m.widgetType)}`);
        if (m.description) lines.push(`    description: ${q(m.description)}`);
        if (m.label) lines.push(`    label: ${q(m.label)}`);
        if (m.min_color) lines.push(`    min_color: ${q(m.min_color)}`);
        if (m.max_color) lines.push(`    max_color: ${q(m.max_color)}`);
      }
    }
    if (fm.concepts && fm.concepts.length > 0) {
      lines.push("concepts:");
      for (const c of fm.concepts) {
        lines.push(`  - name: ${q(c.name)}`);
        if (c.slug) lines.push(`    slug: ${q(c.slug)}`);
        if (c.icon) lines.push(`    icon: ${q(c.icon)}`);
        if (c.type) lines.push(`    type: ${q(c.type)}`);
        if (c.color) lines.push(`    color: ${q(c.color)}`);
        if (c.weight !== void 0) lines.push(`    weight: ${c.weight}`);
      }
    }
    for (const [key, value] of Object.entries(fm)) {
      if (CONSTRUCTED_FRONTMATTER_KEYS.has(key) || value === void 0) continue;
      lines.push((0, import_yaml3.stringify)({ [key]: value }).trim());
    }
    lines.push("---");
  }
  lines.push("");
  if (model.rawPreamble) {
    lines.push(...model.rawPreamble.split("\n"));
    lines.push("");
  }
  const headingBlankLine = (sectionKey, fallback) => model.sectionBlankLine?.[sectionKey.toLowerCase()] ?? fallback;
  let indexEmitted = false;
  const emitIndex = () => {
    if (indexEmitted) return;
    indexEmitted = true;
    if (model.taxonomy.length === 0) return;
    lines.push("# NN index");
    if (headingBlankLine("index", false)) lines.push("");
    const hasEmptyParent = model.taxonomy.some((e) => e.parent === "");
    if (hasEmptyParent) {
      printTaxonomyNode("", model.taxonomy, lines, -1);
    } else {
      const allParents = new Set(model.taxonomy.map((e) => e.parent));
      const allChildren = new Set(model.taxonomy.map((e) => e.child));
      const rootNames = [...allParents].filter((p) => !allChildren.has(p));
      for (const rootName of rootNames) {
        printTaxonomyNode(rootName, model.taxonomy, lines, 0);
      }
    }
    lines.push("");
  };
  const emittedConcepts = /* @__PURE__ */ new Set();
  const emittedElements = /* @__PURE__ */ new Set();
  const allElements = [];
  for (const [, list] of model.elements.entries()) {
    allElements.push(...list);
  }
  const isChildOf = (ch, node) => Boolean(
    ch.parentSlug && node.slug && ch.parentSlug.toLowerCase() === node.slug.toLowerCase() || ch.parentElement && ch.parentElement.concept.toLowerCase() === node.type.toLowerCase() && (ch.parentElement.name.toLowerCase() === node.name.toLowerCase() || ch.parentElement.slug && node.slug && ch.parentElement.slug.toLowerCase() === node.slug.toLowerCase())
  );
  const keyIndex = /* @__PURE__ */ new Map();
  const indexKey = (key, node) => {
    const list = keyIndex.get(key);
    if (list) list.push(node);
    else keyIndex.set(key, [node]);
  };
  for (const node of allElements) {
    const concept = node.type.toLowerCase();
    if (node.slug) {
      indexKey(`s|${node.slug.toLowerCase()}`, node);
      indexKey(`cs|${concept}|${node.slug.toLowerCase()}`, node);
    }
    indexKey(`cn|${concept}|${node.name.toLowerCase()}`, node);
  }
  const parentsOf = (ch) => {
    const keys = [];
    if (ch.parentSlug) keys.push(`s|${ch.parentSlug.toLowerCase()}`);
    if (ch.parentElement) {
      const concept = ch.parentElement.concept.toLowerCase();
      keys.push(`cn|${concept}|${ch.parentElement.name.toLowerCase()}`);
      if (ch.parentElement.slug) {
        keys.push(`cs|${concept}|${ch.parentElement.slug.toLowerCase()}`);
      }
    }
    const found = /* @__PURE__ */ new Set();
    for (const key of keys) {
      for (const p of keyIndex.get(key) ?? []) if (p !== ch) found.add(p);
    }
    return [...found];
  };
  const withParent = /* @__PURE__ */ new Set();
  const childrenOf = /* @__PURE__ */ new Map();
  const rooted = /* @__PURE__ */ new Set();
  const queue = [];
  for (const node of allElements) {
    const parents = parentsOf(node);
    if (parents.length === 0) {
      rooted.add(node);
      queue.push(node);
      continue;
    }
    withParent.add(node);
    for (const p of parents) {
      const list = childrenOf.get(p);
      if (list) list.push(node);
      else childrenOf.set(p, [node]);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    for (const child of childrenOf.get(queue[i]) ?? []) {
      if (!rooted.has(child)) {
        rooted.add(child);
        queue.push(child);
      }
    }
  }
  const hasParentInModel = (ch) => withParent.has(ch) && rooted.has(ch);
  const emitElement = (node, depth, isLast) => {
    emittedElements.add(node);
    const hDepth = node.headingDepth || depth;
    const hashes = "#".repeat(hDepth);
    lines.push(`${hashes} NN ${node.type}: ${node.name}`);
    if (node.slugExplicit && node.slug) lines.push(`slug:: ${node.slug}`);
    if (node.rawLeading) {
      for (const leading of node.rawLeading) lines.push(leading);
    }
    for (const [k, v] of Object.entries(node.fields)) {
      lines.push(`${k}:: ${serializePropertyValue(v, node.rawFields?.[k])}`);
    }
    if (node.description) {
      if (node.descriptionBlankLine) lines.push("");
      for (const descLine of node.description.split("\n")) {
        lines.push(descLine);
      }
    }
    const children = allElements.filter((ch) => !emittedElements.has(ch) && isChildOf(ch, node));
    if (children.length > 0) {
      if (lines.length > 0 && lines[lines.length - 1] !== "") {
        lines.push("");
      }
      children.forEach((child, cIdx) => {
        const isChildLast = cIdx === children.length - 1;
        emitElement(child, hDepth + 1, isChildLast);
      });
    }
    if (isLast || node.trailingBlankLine !== false) {
      if (lines.length > 0 && lines[lines.length - 1] !== "") {
        lines.push("");
      }
    }
  };
  const emitConceptSection = (conceptName) => {
    const key = conceptName.toLowerCase();
    if (emittedConcepts.has(key)) return;
    emittedConcepts.add(key);
    const elementNodes = model.elements.get(conceptName);
    const rawBody = model.rawSections?.[conceptName];
    const pending = elementNodes?.filter((n) => !emittedElements.has(n)) ?? [];
    const unEmitted = pending.filter((n) => !hasParentInModel(n));
    const hasUnEmitted = unEmitted.length > 0;
    const cFields = model.conceptFields?.[conceptName];
    const hasConceptFields = cFields && Object.keys(cFields).length > 0;
    const authoredNestedOnly = pending.length > 0 && !hasUnEmitted && (model.sectionOrder ?? []).some((entry) => entry.toLowerCase() === key);
    if (!hasUnEmitted && (!rawBody || !rawBody.trim()) && !hasConceptFields && !authoredNestedOnly)
      return;
    lines.push(`# NN ${conceptName}`);
    const hasProperties = Boolean(hasConceptFields);
    if (headingBlankLine(conceptName, true) && !hasProperties) {
      lines.push("");
    }
    if (hasConceptFields) {
      for (const [k, v] of Object.entries(cFields)) {
        const raw = model.rawConceptFields?.[conceptName]?.[k];
        lines.push(`${k}:: ${serializePropertyValue(v, raw)}`);
      }
    }
    if (hasProperties && (hasUnEmitted || rawBody && rawBody.trim())) {
      lines.push("");
    }
    if (hasUnEmitted) {
      unEmitted.forEach((node, idx) => {
        const isLast = idx === unEmitted.length - 1;
        emitElement(node, 2, isLast);
      });
    } else if (rawBody) {
      lines.push(rawBody);
      lines.push("");
    } else if (lines[lines.length - 1] !== "" || !authoredNestedOnly) {
      lines.push("");
    }
  };
  const matrixBlankLine = (name) => headingBlankLine(`matrices: ${name}`, false);
  const emitMatrixTable = (matrix) => {
    lines.push(`# NN matrices: ${matrix.name}`);
    if (matrixBlankLine(matrix.name)) lines.push("");
    const { rows, cols } = matrixAxes(matrix);
    const cellMap = new Map(matrix.cells.map((c) => [`${c.row}||${c.col}`, c.value]));
    const headerLine = `| ${matrix.source} \\ ${matrix.target} | ${cols.join(" | ")} |`;
    const sepLine = `| :--- | ${cols.map(() => ":---:").join(" | ")} |`;
    lines.push(headerLine);
    lines.push(sepLine);
    for (const row of rows) {
      const vals = cols.map((c) => cellMap.get(`${row}||${c}`) || "-");
      lines.push(`| ${row} | ${vals.join(" | ")} |`);
    }
    lines.push("");
  };
  const emittedMatrices = /* @__PURE__ */ new Set();
  const emitMatrixSection = (matrixName) => {
    const key = matrixName.toLowerCase();
    if (emittedMatrices.has(key)) return;
    emittedMatrices.add(key);
    const matrix = model.matrices.find((m) => m.name.toLowerCase() === key);
    if (matrix) emitMatrixTable(matrix);
  };
  const emittedOpaque = /* @__PURE__ */ new Set();
  const emitOpaqueSection = (title) => {
    if (emittedOpaque.has(title)) return;
    emittedOpaque.add(title);
    const text = model.rawOtherSections?.[title];
    if (!text || !text.trim()) return;
    for (const line of text.split("\n")) lines.push(line);
    lines.push("");
  };
  const isOpaque = (entry) => model.rawOtherSections !== void 0 && Object.prototype.hasOwnProperty.call(model.rawOtherSections, entry);
  for (const entry of model.sectionOrder ?? []) {
    if (entry === "index") emitIndex();
    else if (entry.startsWith("matrices: ")) emitMatrixSection(entry.slice("matrices: ".length));
    else if (isOpaque(entry)) emitOpaqueSection(entry);
    else emitConceptSection(entry);
  }
  emitIndex();
  for (const [conceptName] of model.elements.entries()) emitConceptSection(conceptName);
  if (model.conceptFields) {
    for (const conceptName of Object.keys(model.conceptFields)) emitConceptSection(conceptName);
  }
  if (model.rawSections) {
    for (const conceptName of Object.keys(model.rawSections)) emitConceptSection(conceptName);
  }
  for (const matrix of model.matrices) emitMatrixSection(matrix.name);
  if (model.rawOtherSections) {
    for (const title of Object.keys(model.rawOtherSections)) emitOpaqueSection(title);
  }
  let leftoverConcept;
  for (const node of allElements) {
    if (emittedElements.has(node)) continue;
    if (node.type !== leftoverConcept) {
      leftoverConcept = node.type;
      lines.push(`# NN ${node.type}`, "");
    }
    emitElement(node, 2, true);
  }
  return lines.join("\n");
}

// iNNfo/packages/nn-core/src/types/parser.ts
function normalizeConceptType(type) {
  if (type === "model") return "knowledge";
  return type;
}
function normalizeFieldType(type) {
  if (type === "model") return "knowledge";
  return type;
}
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
function splitTopLevelSections(text) {
  const lines = text.split("\n");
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

// iNNfo/packages/nn-core/src/sync/declarations.ts
var SOURCES_CATALOG_FILE = "sources/sources_NN.md";

// iNNfo/packages/nn-core/src/schema/canonical-registry.ts
var INNFO_V_0_5_0_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-5-0_NN.md"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "iNNfo Meta-bluepriNNt Specification"\ndescription: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."\nauthor: "innV0 Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \u2014 a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# iNNfo Meta-bluepriNNt Specification\n\n## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt\n\n## Philosophy\n\niNNfo is designed around five principles:\n\n1. **Rich specs, lean models**: Specification documents (levels 0\u20132) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.\n2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.\n3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives \u2014 `Concept Definition`, `Field Definition`, and `Matrix Definition` \u2014 as ordinary elements in their body. There is no separate declaration format.\n4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system \u2014 hierarchy, evaluable matrices, graph edges, and sequences.\n5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.\n\n## Objectives\n\n- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.\n- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.\n- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).\n- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).\n- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).\n- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).\n- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.\n- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.\n- Maintain full human readability and Git-diffability.\n- Ensure that kNNowledge files are lightweight and never duplicate specification content.\n\n## Unified Syntax\n\niNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.\n\n| Construct | Syntax | Example |\n|---|---|---|\n| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |\n| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |\n| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3\u2013H6) | `### NN Layer: Title` |\n| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |\n| Property | `key:: value` (consecutive lines) | `importance:: high` |\n\nA **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.\n\nAn **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).\n\n### Hierarchical Element Headings (Level-3 Documents)\n\nLevel-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.\n\n- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt\'s `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).\n- **Parent Identity**: The child element receives `parentSlug` referencing the parent element\'s slug.\n- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child\'s heading.\n- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.\n\nAn **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.\n\nA **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.\n\n```markdown\n# NN Stakeholders\n\n## NN Stakeholders: Customer\nslug:: customer\nimportance:: high\nneeds:: [speed, accuracy]\nCustomer description text follows the properties.\n```\n\nProperty values follow a small value grammar:\n\n- Plain text \u2014 `relationship_model:: Dedicated`\n- Quoted text \u2014 `brand_name:: "Acme Inc."`\n- Numbers \u2014 `weight:: 90`\n- Booleans \u2014 `published:: true`\n- Inline arrays \u2014 `options:: [Ideation, MVP, Validation]`\n- Inline objects (JSON) \u2014 `config:: {"a": 1}`\n\nThere is exactly ONE syntax. Older documents that use the legacy `_NN` markers or\nfenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.\n\n## Universal Addressing Grammar\n\nSource references and citations support semantic addressing across documents without relying on fragile headings or filesystem extensions:\n\n| Target | Grammar Syntax | Resolves To |\n|---|---|---|\n| Entire Model | `model_slug` | Model document root |\n| Element | `model_slug@element-slug` | Specific element instance |\n| Element Field | `model_slug@element-slug&field_name` | Value of an element field |\n| Matrix | `model_slug@matrix-slug` | Specific matrix definition/table |\n| Matrix Cell | `model_slug@matrix-slug&row-slug&col-slug` | Specific cell at row \xD7 col |\n| Heading (Legacy) | `doc.md@## Heading` or `doc.md#heading` | Headings/sections fallback |\n\nWithin the same model or domain, references (`[[target]]`) resolve with the following 3-tier precedence:\n1. Exact element slug match (`element.slug`).\n2. Exact display name match (legacy fallback).\n3. Normalized display name match (case and punctuation insensitive fallback).\n\nIf a display name reference matches multiple elements belonging to different concepts, the reference is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`). Authors MUST qualify the reference or use the element\'s unique `slug`.\n\n## Root Primitives (Metaplantilla Nivel 1)\n\nA level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.\n\n| Primitive | Reserved Concept | Purpose | Instantiation |\n|---|---|---|---|\n| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |\n| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |\n| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |\n\n### Concept Definition\n\nDeclares a Concept. The Element name is the Concept name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `type` | `text` \\| `category` \\| `weight` \\| `list` \\| `steps` \\| `sequence` \\| `knowledge` \\| `model` | Representation of the Concept (required) |\n| `icon` | string | Lucide icon identifier |\n| `color` | string | Theme color |\n| `weight` | number | Display priority (higher = more prominent) |\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Stakeholders\nslug:: stakeholders\nicon:: users\ntype:: weight\ncolor:: blue\nweight:: 80\n```\n\n### Field Definition\n\nDeclares a typed Field of a Concept. The Element name is the Field name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |\n| `type` | `string` \\| `number` \\| `boolean` \\| `select` \\| `reference` \\| `markdown_inline` \\| `markdown_file` \\| `image` \\| `file` \\| `video` \\| `audio` \\| `url` \\| `knowledge` \\| `model` \\| `address` \\| `citation` | Field type (required) |\n| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Field interaction widget |\n| `widget_config` | object | Widget configuration parameters (JSON object) |\n| `options` | array | Allowed values for `select` fields |\n| `target_concepts` | array | Target concepts for `reference` fields |\n| `description` | string | Human-readable explanation |\n| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |\n\n```markdown\n# NN Field Definition\n\n## NN Field Definition: status\nconcept:: Stakeholders\ntype:: select\noptions:: [Ideation, MVP, Validation]\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\n```\n\n**Reference Fields (`type:: reference`).** Property values for fields declared with `type:: reference` MUST be formatted using WikiLink syntax `[[Target Element]]` (e.g. `location:: [[Sal\xF3n-Comedor]]`). Bare string values without WikiLink delimiters are not parsed as active element-to-element graph references.\n\n**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document\'s `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges \u2014 a diamond is not a cycle.\n\n**Citation Fields (`type:: citation`).** A Field declared `type:: citation` holds a pointer list to the Source documents it derives from, using the same bracketed grammar as the reserved `sources::` property (`[sources/nn/<filename>#<heading-slug>, ...]`). Unlike `reference` and `knowledge`, its values are validated by the `KU_*` integrity checks and are read into the element\'s source citations.\n\n**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.\n\n**Qualified Cross-Knowledge References.** A `reference` or `knowledge` Field MAY target an Element in another kNNowledge document in the same domaiNN using the qualified form `[[Document Title :: Element Name]]` or `[[model_slug@element-slug]]`.\n\n### Matrix Definition\n\nDeclares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `source` | string | Source Concept (rows) \u2014 required |\n| `target` | string | Target Concept or reserved pseudo-Concept (columns) \u2014 required |\n| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Cell interaction widget |\n| `widget_config` | object | Widget-specific configuration \u2014 see Widget Configuration |\n| `description` | string | Human-readable explanation |\n\n```markdown\n# NN Matrix Definition\n\n## NN Matrix Definition: problems-value propositions matrix\nslug:: problems-value-propositions\nsource:: Problems\ntarget:: Value propositions\nwidget:: set\nvalues:: [Max, Very High, High]\n```\n\n### Widget Configuration\n\n`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell\ninteraction widget. It MUST be valid JSON on a single line.\n\n| Widget | Key | Type | Default | Description |\n|---|---|---|---|---|\n| `scale` | `min` | number | `0` | Minimum numeric score |\n| | `max` | number | `100` | Maximum numeric score |\n| | `step` | number | `1` | Step increment |\n| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |\n| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |\n| `cycle` | (none) | | | Cycle through values in order |\n| `boolean` | `true_label` | string | `"X"` | Display text when true |\n| | `false_label` | string | `"-"` | Display text when false |\n| `text` | `max_length` | number | `200` | Character limit for cell input |\n\n### Free Matrices\n\nAn evaluable relationship between two domain Concepts (e.g. `Problems` \xD7 `Value propositions`).\n\n```markdown\n# NN matrices: problems-value propositions matrix\n\n| Problems | Solution A | Solution B |\n|---|---|---|\n| High latency | Max | High |\n| Data loss | Max | Very High |\n```\n\n### Relationship Types Block (Frontmatter)\n\nLevel-2 bluepriNNts MAY declare custom graph edge types in frontmatter under\n`relationship_types:`. A relationship type defines a typed directed connection\nbetween elements.\n\n```yaml\n---\nrelationship_types:\n  depends_on:\n    directed: true\n    label: "Depends on"\n    inverse: "Required by"\n    color: "#e06c75"\n    style: "dashed"\n  influences:\n    directed: true\n    label: "Influences"\n    color: "#61afef"\n    style: "solid"\n---\n```\n\nGraph edges are written in the kNNowledge document\'s element section using `->` syntax:\n\n```markdown\n## NN Work: Deploy\ndepends_on -> [[Build]]\ninfluences -> [[Monitoring]]\n```\n\n### Custom Guidance Headings in BluepriNNts\n\nLevel-2 bluepriNNts MAY include prose documentation sections after the schema definitions.\nThese sections provide human-readable guidance for authors and AI assistants filling out\nkNNowledge documents based on the bluepriNNt.\n\nTo prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use\nregular Markdown headings (without the `NN` token) for guidance sections:\n\n```markdown\n# Concept Guidance Documentation\n\n## Stakeholders\n### Summary\nStakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.\n\n### Identification Strategy\n1. Identify direct users who interact with the system daily.\n2. Identify decision makers who approve funding and strategy.\n3. Identify external parties subject to compliance or regulation.\n\n### Fields Reference\n- `importance`: Relative business impact (high, medium, low).\n- `needs`: Bulleted list of explicit operational requirements.\n```\n\n- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).\n- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).\n\n## Level 2 BluepriNNt Structure\n\nA level 2 bluepriNNt MUST follow this structure:\n\nFrontmatter:\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-5-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-5-0_NN.md"\ntitle: "<BluepriNNt Title>"\nblueprint_name: "<blueprint-name>"\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \u2014 additive schema composition\n  - name: "<blueprint>"\n    url: "<immutable-URL>"\nrelationship_types:              # OPTIONAL \u2014 custom graph edges\n  ...\n---\n```\n\n### Schema Composition (`includes`)\n\nA level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to\npeer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into\nthe including bluepriNNt additively.\n\n#### Collision Rules\n\nWhen two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a\nDefinition with the same name:\n\n1. If their canonical forms are **identical**, the collision is resolved cleanly: they\n   carry a shared Definition and still compose.\n2. If their canonical forms **differ**, it is a validation ERROR that MUST name\n   both source documents and the Definition.\n\nThe **canonical form** of a Definition is its parsed body with: property order\nnormalized, surrounding whitespace in values trimmed, and set-like arrays\n(`options`, `target_concepts`) treated as order-insensitive. Every\nactual value \u2014 `type`, `source`, `target`, `values`, `weight`,\n`description`, a Concept\'s Field set, etc. \u2014 is significant. This rule applies\nacross the whole `includes` graph (transitively, depth-first, left to right); the\n`includes` cycle check is unaffected (a diamond is not a cycle).\n\nBody:\n\n```markdown\n> [!NOTE]\n> This is an **iNNfo document**...\n\n# NN index\n* [[...]]  (the blueprint\'s root concepts)\n\n# NN Concept Definition\n## NN Concept Definition: <Concept>\nslug:: <concept-slug>\nicon:: <icon>\ntype:: <type>\ncolor:: <color>\nweight:: <n>\n\n# NN Field Definition\n## NN Field Definition: <Field>\nslug:: <field-slug>\nconcept:: <Concept>\ntype:: <type>\noptions:: [...]\ntarget_concepts:: [...]\n\n# NN Matrix Definition\n## NN Matrix Definition: <Matrix>\nslug:: <matrix-slug>\nsource:: <Concept>\ntarget:: <Concept>\nvalues:: [..]\nwidget:: set\n\n# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)\n# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)\n```\n\n## Level 3 kNNowledge Structure (Lightweight)\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-5-0_NN.md"\nmodel_slug: "<model-slug>"\nworkspace_id: "<workspace-id>"\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n\n> [!NOTE]\n> ...\n# NN index\n...\n# NN Concept\ntags:: [inherited-tag]\n\n## NN Concept: Element\nslug:: <element-slug>\nkey:: value\n...\n```\n\n## DomaiNN Structure\n\nAn iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a\n`domaiNN_NN.md` (or root index) file at the DomaiNN root.\n\nStandard directory conventions:\n- `knowledge_dir`: `kNNowledge/`\n- `blueprints_dir`: `specs/bluepriNNts/`\n\n## Immutable Versioning Policy\n\n- **Published specs are frozen.** Once a specification version is released, its file is\n  never modified. Corrections or improvements require a new spec version.\n- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document\n  adapted to the new version.\n- **Parent chain resolution** always resolves to the version the document was authored\n  against.\n\n## Removed Constructs\n\nThe following are NOT part of iNNfo:\n\n- **FOLDER mode / `_F` markers** \u2014 documents are single files using `NN` markers only.\n- **Hierarchy matrices** \u2014 hierarchy is expressed only through the index block.\n- **`_FORMAT.md` filenames** \u2014 the canonical suffix is `_NN.md`.\n- **`* _NN` element bullets and fenced ```yaml property blocks** \u2014 replaced by the\n  unified `## NN` headings and `key:: value` properties.\n- **Marker Definition and item-markers matrix** \u2014 replaced by typed Field Definitions and concept-level values.\n\n## Metaschema (Self-Description)\n\nThe root primitives are described by the prose tables above **and** expressed\nmechanically, in iNNfo\'s own syntax, by the metaschema below. An application MUST\nbe able to validate any level-2 bluepriNNt by resolving this metaschema and checking\nthe bluepriNNt\'s `\u2026 Definition` elements against it.\n\n### The Metaschema\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Concept Definition\ntype:: list\n\n## NN Concept Definition: Field Definition\ntype:: list\n\n## NN Concept Definition: Matrix Definition\ntype:: list\n\n# NN Field Definition\n\n## NN Field Definition: type\nconcept:: Concept Definition\ntype:: select\noptions:: [text, category, weight, list, steps, sequence, knowledge, model]\ndescription:: Representation of the Concept (required).\n\n## NN Field Definition: icon\nconcept:: Concept Definition\ntype:: string\ndescription:: Lucide icon identifier.\n\n## NN Field Definition: color\nconcept:: Concept Definition\ntype:: string\ndescription:: Theme color.\n\n## NN Field Definition: weight\nconcept:: Concept Definition\ntype:: string\ndescription:: Display priority (higher = more prominent).\n\n## NN Field Definition: concept\nconcept:: Field Definition\ntype:: string\ndescription:: Name of the owning Concept Definition, list of concepts, or * (required).\n\n## NN Field Definition: type\nconcept:: Field Definition\ntype:: select\noptions:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]\ndescription:: Field type (required).\n\n## NN Field Definition: multiple\nconcept:: Field Definition\ntype:: boolean\ndescription:: Multi-valued field flag (allowed only on select fields).\n\n## NN Field Definition: widget\nconcept:: Field Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Field interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Field Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: options\nconcept:: Field Definition\ntype:: string\ndescription:: Allowed values for select fields (inline array).\n\n## NN Field Definition: target_concepts\nconcept:: Field Definition\ntype:: string\ndescription:: Target concepts for reference fields (inline array).\n\n## NN Field Definition: target_blueprint\nconcept:: Field Definition\ntype:: string\ndescription:: Required blueprint name or URL for fields of type knowledge or model.\n\n## NN Field Definition: description\nconcept:: Field Definition\ntype:: string\ndescription:: Human-readable explanation.\n\n## NN Field Definition: source\nconcept:: Matrix Definition\ntype:: string\ndescription:: Source Concept (rows) \u2014 required.\n\n## NN Field Definition: target\nconcept:: Matrix Definition\ntype:: string\ndescription:: Target Concept or reserved pseudo-Concept (columns) \u2014 required.\n\n## NN Field Definition: values\nconcept:: Matrix Definition\ntype:: string\ndescription:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.\n\n## NN Field Definition: widget\nconcept:: Matrix Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Cell interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Matrix Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: description\nconcept:: Matrix Definition\ntype:: string\ndescription:: Human-readable explanation.\n```\n\n### Bootstrap Axiom\n\nThe metaschema is written in the very syntax it constrains. Its own conformance is\nthe single irreducible axiom of the system: an application **asserts** \u2014 it does\nnot derive \u2014 that the metaschema\'s `Field Definition` elements are valid\n`Field Definition` instances. Every other conformance check in the ecosystem\n(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF\nbeing defined in MOF and `Ecore.ecore` describing Ecore.\n\n## Self-Description\n\nThis document (`iNNfo_V_0-5-0_NN.md`) is itself a level 1 specification following\ndefiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines\nthe root primitives \u2014 plus the mechanical metaschema above \u2014 that every\nlevel-2 bluepriNNt instantiates.\n';
var DEFINNITION_SPEC_CONTENT = '---\nspec_version: "V_0-1-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\nlevel: 0\ntitle: "defiNNition \u2014 The Definition of Definitions"\ndescription: "Meta-specification for the CogNNitive ecosystem. Defines the structure, versioning, normative language, terminology discipline, and dependency resolution for all derived specifications."\nauthor: "CogNNitive Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \u2014 a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# defiNNition \u2014 The Definition of Definitions\n\n## A meta-specification for defining structured, versioned, and machine-readable technical specifications\n\n## Philosophy\n\ndefiNNition is built on four foundational values:\n\n1. **Hierarchical Consistency**: Every specification belongs to a level in a defined hierarchy. Each level inherits the constraints of the levels above it and adds its own.\n2. **Explicit Dependencies via Parent Chain**: Every specification declares a reference to its parent, resolvable to an exact document and immutable URL. From any document, the full chain up to level 0 is resolvable.\n3. **Rich Specs, Lean Models**: Specification documents (levels 0\u20132) are semantically rich \u2014 they carry Philosophy, Objectives, full specification text. Models (level 3) are lightweight \u2014 they carry only data and a pointer to their parent template.\n4. **Cacheable Resolution**: The parent chain can be resolved at load time and cached locally, making any model functionally self-contained without duplicating specification content.\n\n## Objectives\n\n- **Standardize** how specifications in the CogNNitive ecosystem are structured, versioned, and referenced.\n- **Enable dependency resolution** across specification levels via the parent chain.\n- **Provide a normative language** (RFC 2119) that all derived specifications must use.\n- **Enforce terminology discipline** so every entity has one canonical name across the ecosystem.\n- **Ensure URL persistence** so every specification version is retrievable indefinitely.\n- **Define the spec resolver protocol** so applications can auto-download and cache the parent chain.\n\n## Specification\n\n### Hierarchy of Levels\n\n| Level | Role | Example |\n|---|---|---|\n| **0** | Meta-specification | `defiNNition` |\n| **1** | Concrete specification | `iNNfo` |\n| **2** | bluepriNNt | `business`, `procedures`, `organization`, `kb` |\n| **3** | kNNowledge | `Ghostbusters` |\n\nRules:\n\n- A level N specification MUST declare `level: N` in its frontmatter.\n- A level 1 specification MUST declare `parent` as a string containing the URL, pointing to its level 0 parent.\n- A level 2 or level 3 specification MUST declare `parent_spec` as an object with `name` and `url` fields, pointing to its parent (the level 1 specification for a level 2 template; the level 2 template for a level 3 model).\n- A level 0 specification MUST NOT declare a `parent` or `parent_spec`.\n- Each level ADDS constraints. It MUST NOT relax constraints from the level above.\n\n### Terminology Discipline\n\nEvery specification defines its entities once and uses exactly one canonical name for\neach throughout its normative text. This applies to all derived specifications:\n\n- A specification MUST include a glossary that names each entity it defines.\n- Normative text MUST use only those canonical names. Synonyms MUST NOT be used\n  interchangeably for a defined entity.\n- Implementation-only vocabulary \u2014 in particular the word **"node"** (a runtime graph\n  representation) \u2014 MUST NOT appear in normative specification text.\n\nThe canonical entity vocabulary for semantic models is defined by iNNfo (level 1).\n\n### Parent Reference Fields\n\nThe field used to point to the parent document differs by level:\n\n- **Level 1** uses `parent`, a string containing the URL of the parent document:\n\n  ```yaml\n  parent: "<immutable-URL-to-the-parent-document>"\n  ```\n\n  - `parent`: an immutable URL (RECOMMENDED: git tag-based) pointing to the raw parent document. The application resolves this URL to find the parent.\n\n- **Level 2 and level 3** use `parent_spec`, an object with `name` and `url`:\n\n  ```yaml\n  parent_spec:\n    name: "<parent-document-name>"\n    url: "<immutable-URL-to-the-parent-document>"\n  ```\n\n  - `parent_spec.name`: an identifier for the parent document. The application uses this as the resolved document\'s identity in the parent chain (not merely re-derived from the URL).\n  - `parent_spec.url`: an immutable URL (RECOMMENDED: git tag-based) pointing to the raw parent document. The application resolves this URL to find the parent.\n\nA level 0 specification MUST NOT include `parent` or `parent_spec`.\n\n### Spec Resolver Protocol\n\n> **Note for application implementors**: This section describes the RECOMMENDED behavior for applications that consume iNNfo models. It is not a requirement for spec authors.\n\nWhen an application loads a level 3 model, it SHOULD resolve the full parent chain:\n\n1. Read the model\'s `parent_spec.url`.\n2. If the parent file is NOT already cached in a `specs/` subdirectory next to the model, download it from the URL.\n3. Save it to `specs/<parent_basename>_NN.md` (where `parent_basename` is derived from the URL, stripping directories and suffixes).\n4. Read the downloaded spec\'s parent reference \u2014 `parent_spec.url` if it is a level 2 template, or `parent` if it is the level 1 specification \u2014 and repeat until reaching level 0 (no parent).\n5. On subsequent loads, check `specs/` first. Only download missing files.\n6. If the model\'s `parent_spec.url` changes (version bump), the application detects the mismatch and downloads the new parent.\n\nThe cached directory structure:\n\n```\n\u{1F4C2} <Model>_V_x-y-z_<Template>/\n  \u{1F4C4} <Model>_V_x-y-z_<Template>_NN.md\n  \u{1F4C2} specs/\n    \u{1F4C4} <parent_name>_NN.md        \u2190 level 2 (template)\n    \u{1F4C4} <grandparent_name>_NN.md   \u2190 level 1 (iNNfo)\n    \u{1F4C4} <great-grandparent_name>_NN.md  \u2190 level 0 (defiNNition)\n```\n\n### Normative Language (RFC 2119)\n\nWhen a specification makes a normative statement (a rule, requirement, or constraint), it MUST use these keywords with RFC 2119 semantics:\n\n| Keyword | Meaning |\n|---|---|\n| **MUST** / **REQUIRED** / **SHALL** | Absolute requirement |\n| **MUST NOT** / **SHALL NOT** | Absolute prohibition |\n| **SHOULD** / **RECOMMENDED** | Valid reasons to ignore may exist |\n| **SHOULD NOT** / **NOT RECOMMENDED** | Valid reasons to accept may exist |\n| **MAY** / **OPTIONAL** | Truly optional |\n\nPurely descriptive or explanatory text (tables of concepts, examples, taxonomy listings) is NOT required to use RFC 2119 keywords.\n\n### Required Frontmatter Structure\n\nAll specifications MUST begin with a YAML frontmatter block.\n\n**Level 0 (defiNNition)**\n\n```yaml\n---\nspec_version: "V_x-y-z"\nspec_url: "<immutable-URL>"\nlevel: 0\ntitle: "..."\ndescription: "..."\nauthor: "..."\nstatus: "Draft | Stable | Deprecated"\n---\n```\n\nNo `parent` or `parent_spec`.\n\n**Level 1 (concrete specifications)**\n\n```yaml\n---\nspec_version: "V_x-y-z"\nspec_url: "<immutable-URL>"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "..."\ndescription: "..."\n---\n```\n\n**Level 2 (bluepriNNts)**\n\n```yaml\n---\nspec_version: "V_x-y-z"\nspec_url: "<immutable-URL>"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-3-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive/main/iNNfo/specs/iNNfo_V_0-3-0_NN.md"\ntitle: "..."\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \u2014 additive schema composition\n  - name: "<base-blueprint>"\n    url: "<immutable-URL>"\nrelationship_types: {...}\n---\n```\n\nA level 2 bluepriNNt\'s `concepts`, `fields`, `markers`, and `matrices` are NOT\nfrontmatter blocks. They are declared in the body as elements that instantiate\nthe four root primitives defined by iNNfo (level 1); see the iNNfo specification.\n`includes` composes the schemas of peer bluepriNNts additively \u2014 it is horizontal\n(bluepriNNt \u222A bluepriNNt), unlike the vertical `parent_spec` chain; see iNNfo.\n\n**Level 3 (kNNowledge) \u2014 Lightweight**\n\n```yaml\n---\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-URL-to-blueprint>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n```\n\nA level 3 kNNowledge document MUST NOT inline the bluepriNNt definition; it MUST rely on the `parent_spec.url` + spec resolver to obtain its schema.\n\n**Frontmatter Extensibility**\n\nSpecifications MAY include additional fields beyond those required above. Applications MUST ignore unrecognized fields. Additional fields MUST NOT contradict or override the required fields defined here.\n\n### File Naming Convention\n\nAll specification and kNNowledge files use the `_NN.md` suffix.\n\n| Level | Pattern | Example |\n|---|---|---|\n| 0 | `<Name>_V_x-y-z_NN.md` | `defiNNition_V_0-1-0_NN.md` |\n| 1 | `<Name>_V_x-y-z_NN.md` | `iNNfo_V_0-3-0_NN.md` |\n| 2 | `<Blueprint>_V_x-y-z_NN.md` | `business_V_0-1-0_NN.md` |\n| 3 | `<Knowledge>_V_x-y-z_<Blueprint>_NN.md` | `Ghostbusters_V_0-1-0_business_NN.md` |\n\nFiles live in a single flat `specs/` tree, with no per-version snapshot directories:\n\n```\nspecs/\n\u251C\u2500\u2500 defiNNition_V_x-y-z_NN.md  \u2190 level 0 specs, directly at the root\n\u251C\u2500\u2500 iNNfo_V_x-y-z_NN.md        \u2190 level 1 specs, directly at the root\n\u2514\u2500\u2500 templates/                 \u2190 level 2 bluepriNNts\n    \u251C\u2500\u2500 <blueprint>/\n    \u2502   \u251C\u2500\u2500 <blueprint>_V_x-y-z_NN.md\n    \u2502   \u2514\u2500\u2500 samples/\n    \u2502       \u2514\u2500\u2500 <Knowledge>_V_x-y-z_<blueprint>_NN.md\n    \u2514\u2500\u2500 ...\n```\n\nLevel 0 and level 1 specifications sit directly under `specs/` \u2014 there is no\n`level0/`/`level1/` subfolder. Each level 2 bluepriNNt lives under\n`specs/templates/<blueprint-name>/`, and that bluepriNNt\'s shipped samples live\nunder `specs/templates/<blueprint-name>/samples/`. There is no `latest/` alias:\nevery file already carries its own version in its filename (see\n**Versioning**), so a consumer always resolves an exact, versioned path.\n\n### Versioning\n\nAll versions use Semantic Versioning with hyphen separators: `V_MAJOR-MINOR-PATCH`.\n\n| Increment | When to apply |\n|---|---|\n| **MAJOR** | Breaking change in structure or semantics |\n| **MINOR** | Backward-compatible addition |\n| **PATCH** | Bug fix, clarification, examples |\n\nVersioning is filename-encoded and immutable: a specification\'s version is the\n`V_x-y-z` segment already present in its own filename (see **File Naming\nConvention**) \u2014 not a directory it is copied into.\n\n- A version bump MUST always create a new file (e.g.\n  `specs/templates/procedures/procedures_V_0-2-0_NN.md` alongside the existing\n  `procedures_V_0-1-0_NN.md`). It MUST NOT rename or overwrite the previous\n  version\'s file in place.\n- Once published, a specification file MUST NOT be edited or deleted while any\n  kNNowledge document still references it. Corrections and errata are published as a new\n  PATCH version, not as an in-place edit.\n- There is no `latest/` alias and no parallel version-snapshot directory (e.g.\n  `v0.2.0/`, `v0.2.1/`). A `parent_spec.url` or `parent` reference MUST always\n  point at a specific versioned filename.\n\n### Specification URL Persistence\n\n- The `spec_url` MUST point to an immutable version of the specification.\n- RECOMMENDED: use a git tag: `https://raw.githubusercontent.com/cogNNitive/<repo>/v<version>/<path>`\n- Once a version is published under a given URL, its content MUST NOT change.\n- Corrections and errata MUST be published as a new PATCH version.\n\n### Required Body Sections (Levels 0, 1, 2)\n\nThe document body of any level 0, 1, or 2 specification MUST include these sections as H2 headings, in this exact order, with no other section before the one-sentence summary:\n\n```\n## <one-sentence-summary>\n\n## Philosophy\n\n## Objectives\n\n## Specification\n\n## Template\n\n## Examples\n```\n\nThe `<one-sentence-summary>` placeholder means a brief H2 heading that summarizes the specification in one sentence.\n\nLevel 3 kNNowledge documents MUST NOT include these sections. They contain only data.\n\n### Document Notice\n\nThe first content in the Markdown body \u2014 immediately after the frontmatter \u2014 MUST be a GFM `> [!NOTE]` admonition. This applies to ALL levels (0\u20133).\n\n### Cross-References\n\nInternal cross-references MUST use stable heading names, not section numbers. Sections are unnumbered so that references remain valid as the document evolves.\n\n### Compliance Checklist\n\nA document is defiNNition-compliant only if ALL of the following hold:\n\n1. Filename matches the level convention (see **File Naming Convention**).\n2. Frontmatter contains `spec_version` in `V_MAJOR-MINOR-PATCH` form (see **Versioning**).\n3. Frontmatter contains a resolvable `spec_url` (see **Specification URL Persistence**).\n4. Frontmatter contains `level`.\n5. If level = 1: frontmatter contains `parent` as a string URL. If level = 2 or 3: frontmatter contains `parent_spec` as an object with `name` and `url`.\n6. If level \u2264 2: body contains the required sections in order (see **Required Body Sections**).\n7. If level = 3: body does NOT contain the required sections.\n8. Body begins with the required Document Notice (see **Document Notice**).\n9. Normative language uses RFC 2119 keywords (see **Normative Language**).\n10. Normative text obeys the **Terminology Discipline** (canonical names only; no "node").\n\n## Template\n\n### Level 3 kNNowledge Template (Lightweight)\n\n```markdown\n---\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url-to-blueprint>"\nknowledge_version: "V_x-y-z"\ntitle: "Document Name"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \u2014 a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# _NN index\n...\n\n# _NN ConceptName\n...\n```\n\n## Examples\n\n### Full Parent Chain Resolution\n\nFrom the sample kNNowledge `specs/templates/business/samples/Ghostbusters_V_0-1-0_business_NN.md`:\n\n```yaml\n# Ghostbusters (level 3)\nparent_spec:\n  name: "business_V_0-1-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive/main/iNNfo/specs/templates/business/business_V_0-1-0_NN.md"\n\n# business_V_0-1-0 (level 2)\nparent_spec:\n  name: "iNNfo_V_0-3-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive/main/iNNfo/specs/iNNfo_V_0-3-0_NN.md"\n\n# iNNfo_V_0-3-0 (level 1)\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\n\n# defiNNition_V_0-1-0 (level 0) \u2014 this document\n# No parent \u2014 root of the chain\n```\n\n### Cached Directory After First Load\n\n```\n\u{1F4C2} Ghostbusters_V_0-1-0_business/\n  \u{1F4C4} Ghostbusters_V_0-1-0_business_NN.md\n  \u{1F4C2} specs/\n    \u{1F4C2} templates/business/\n      \u{1F4C4} business_V_0-1-0_NN.md\n    \u{1F4C4} iNNfo_V_0-3-0_NN.md\n    \u{1F4C4} defiNNition_V_0-1-0_NN.md\n```\n';
var PROCEDURES_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-6-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\nblueprint_version: "V_0-16-0"\ntitle: "Procedures Blueprint"\nrelationship_types:\n  hierarchy:\n    enabled: true\n    via: "index block"\n  evaluable_matrix:\n    enabled: true\n  graph_edge:\n    enabled: false\n  sequence:\n    enabled: true\nviewers:\n  - id: "guided-procedure"\n    view_type: "fsm-stepper"\n    target_concept: "Step"\n    label: "Guided Procedure Run"\n    icon: "play-circle"\nnature:\n  structure: catalog\n  ownership: derived\n  role: procedure\n---\n\n# NN index\n\n* [[Procedure]]\n  * [[Step]]\n* [[Artifact]]\n* [[Tools]]\n* [[Roles]]\n\n# NN Concept Definition\n\n## NN Concept Definition: Procedure\nicon:: workflow\ntype:: list\ncolor:: teal\nweight:: 110\n\n## NN Concept Definition: Step\nicon:: list-ordered\ntype:: list\ncolor:: blue\nweight:: 100\n\n## NN Concept Definition: Artifact\nicon:: package\ntype:: list\ncolor:: orange\nweight:: 80\n\n## NN Concept Definition: Tools\nicon:: wrench\ntype:: list\ncolor:: orange\nweight:: 70\n\n## NN Concept Definition: Roles\nicon:: users\ntype:: list\ncolor:: green\nweight:: 60\n\n# NN Field Definition\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\ndescription:: Open vocabulary ad-hoc tags and classification labels.\n\n## NN Field Definition: complexity\nconcept:: *\ntype:: number\nwidget:: scale\nwidget_config:: {"min": 0, "max": 100, "step": 5}\ndescription:: Relative complexity score (0-100 scale, step 5).\n\n## NN Field Definition: category\nconcept:: Procedure\ntype:: select\noptions:: [ingestion, transformation, audit, reporting, custom]\ndescription:: Functional classification of the procedure workflow.\n\n## NN Field Definition: summary\nconcept:: Procedure\ntype:: string\ndescription:: Mandatory concise summary of the workflow intent and transformation steps.\n\n## NN Field Definition: short_name\nconcept:: Procedure\ntype:: string\ndescription:: Mandatory compact label: two to five words, at most 60 characters, no trailing period. It is the name a list, a run header and a step that calls this procedure show. Nothing derives it: a Procedure without one is an authoring defect, and `title`, the slug and the file name never stand in for it.\n\n## NN Field Definition: receives\nconcept:: Procedure\ntype:: string\ndescription:: The objects a run works on and is started with, as a list of name: Concept (receives:: [client: Client]). Steps name them as @client. A name is unique among the objects, steps and artifacts of the procedure.\n\n## NN Field Definition: creates\nconcept:: Procedure\ntype:: string\ndescription:: The objects the procedure brings into being, as a list of name: Concept (creates:: [contract: Contract]). The step that has one as output gives its address when it completes, and the run keeps working on that object.\n\n## NN Field Definition: step_type\nconcept:: Step\ntype:: select\noptions:: [task, decision, event]\n\n## NN Field Definition: next\nconcept:: Step\ntype:: string\ndescription:: Step or steps that may follow, as @slug addresses. A single successor is next:: @x. A decision lists one labelled edge per successor as an inline list, next:: [approve \u2192 @publish, decline \u2192 @rework] (-> is accepted for \u2192); the run records the label of the edge it took. A label is an outcome token (a word the deciding step can produce) or an artifact guard (@draft-doc validated \u2192 @publish), which lets the edge open only once that artifact is validated. A step with more than one successor labels every edge. The guard lives on the edge, never on the target step: there is no condition field. A decision with executor:: engine and no command is taken from the data: each label is a condition over an object of the procedure, tried in order, and the last one is else (next:: [contract.amount > 10000 \u2192 @authorize, else \u2192 @send]).\n\n## NN Field Definition: fills\nconcept:: Step\ntype:: string\ndescription:: Fields of an element artifact the step fills, as a list of @artifact.field entries (fills:: @channel-profile.account, @channel-profile.query). The artifact must be kind element and an output of the step. The runner exposes each field with its element address and current value; the values are drafted in the console and sent in one changeset together with the step\'s complete request, which is refused while a listed field is empty.\n\n## NN Field Definition: decision\nconcept:: Step\ntype:: string\ndescription:: Question a decision step asks; its answer is the outcome the run records.\n\n## NN Field Definition: command\nconcept:: Step\ntype:: string\ndescription:: Shell command an engine step runs; {slot} placeholders take the run\'s parameters.\n\n## NN Field Definition: call\nconcept:: Step\ntype:: string\ndescription:: The procedure this step runs as a sub-procedure: the slug of the called document\'s Procedure element, which a document of the same procedures folder declares; `<package>/<slug>`, the slug of a Procedure element a document of another installed bluepriNNt package declares; or {slot} naming a procedure slot that a scope fills. A file name is not a procedure identity: renaming or moving the document keeps the call. A run of the calling procedure does not walk the called one: the actor starts a run of it, and the console opens it.\n\n## NN Field Definition: executor\nconcept:: Step\ntype:: select\noptions:: [human, agent, engine]\ndescription:: How the step runs: performed by a person (human), by an agent (agent, the default for a step that declares none) or by the runner executing command (engine). Who answers for the step is the step-roles matrix.\n\n## NN Field Definition: input\nconcept:: Step\ntype:: string\ndescription:: What the step needs before it starts. An object of the procedure in a state (@contract draft; several states of one object mean any of them), one of its fields with a value (@contract.document) or the object itself (@contract). The result of an earlier step (@audit.result). An internal @artifact handoff produced by a prior step, or an external resource ({slot}, path, or model@element address) frozen into a Run Input row at execution time.\n\n## NN Field Definition: output\nconcept:: Step\ntype:: string\ndescription:: What the step leaves. An object in a state (@contract revised), one of its fields with a value (@contract.document) or the object itself, labelled with an outcome when it depends on it (output:: [approve \u2192 @contract revised, change \u2192 @contract draft]); or the @artifact slugs it produces. The state changes in the changeset that completes the step.\n\n## NN Field Definition: result\nconcept:: Step\ntype:: string\ndescription:: A working file that belongs to no object. A bare name is kept with the run, one file per attempt; a name with a / is a path in the domaiNN. The step does not complete without it, and a later step reads it as @step.result. {result} in command is its path.\n\n## NN Field Definition: deadline\nconcept:: Step\ntype:: string\ndescription:: How long the step may stay open from its start, in hours, days or weeks (36h, 14d, 2w). Passing it is reported and changes nothing.\n\n## NN Field Definition: output_status\nconcept:: Step\ntype:: string\n\n## NN Field Definition: tool\nconcept:: Step\ntype:: reference\ntarget_concepts:: [Tools]\ndescription:: The Tools element the step uses. It never sets how the step runs: that is executor.\n\n## NN Field Definition: kind\nconcept:: Artifact\ntype:: select\noptions:: [file, element, changeset]\ndescription:: What the artifact is: a file on disk (default), an element in a domain model, or an applied changeset.\n\n## NN Field Definition: at\nconcept:: Artifact\ntype:: string\ndescription:: Declared path or address for the artifact; {slot} placeholders take the run\'s parameters.\n\n## NN Field Definition: verify\nconcept:: Artifact\ntype:: string\ndescription:: How the artifact is checked: file:<glob>, element:<address>, command:<cmd> or human. Defaults from kind and at.\n\n## NN Field Definition: required\nconcept:: Artifact\ntype:: boolean\ndescription:: Whether a run must produce the artifact when its producer is on the walked path (default true).\n\n## NN Field Definition: scope\nconcept:: Roles\ntype:: select\noptions:: [internal, external]\n\n# NN Matrix Definition\n\n## NN Matrix Definition: step-roles matrix\nsource:: Step\ntarget:: Roles\nvalues:: [Responsible, Accountable, Consulted, Informed]\n\n## NN Matrix Definition: step-tools matrix\nsource:: Step\ntarget:: Tools\nvalues:: [Uses]\n\n## NN Matrix Definition: step-artifacts matrix\nsource:: Step\ntarget:: Artifact\nvalues:: [Creates, Modifies, Validates, Reviews]\n\n# Procedures Blueprint\n\n## A blueprint for modeling procedure catalogs and structured workflows with sequenced steps, roles, artifacts, tools, and RACI matrices\n\n## Philosophy\n\nThe Procedures Blueprint operates on two complementary tiers:\n1. **Header (Procedure)**: Every procedure document holds exactly one `Procedure` element, its header. Its `short_name` is the label a list, a run header and a caller show for it, and its `summary` and `category` are what the derived procedure catalog shows, so an agent can route by summary without opening the steps (progressive disclosure). Its inputs and outputs are derived from its steps, never declared in the header.\n2. **Steps (Step, Artifact, Tools, Roles)**: The `Step` elements nest under the header and are linked by `next`; artifacts, tools and the RACI matrices describe what each step consumes, produces, uses and who answers for it.\n\n## Specification\n\n### Concepts\n\n| Concept | Type | Purpose |\n|---|---|---|\n| **Procedure** | `list` | The header of one procedure document: short name, summary and category, with its inputs and outputs derived from its steps. Exactly one per document |\n| **Step** | `list` | A step of the procedure, nested under its `Procedure` header (`### NN Step:`) and ordered by `next` |\n| **Artifact** | `list` | Deliverables or data produced by procedure steps |\n| **Tools** | `list` | Software or hardware used to execute procedure steps |\n| **Roles** | `list` | Functional roles with accountability scope (internal/external) |\n\n## Template\n\n### Level 3 Procedure Document Template\n\nA procedure document holds one `Procedure` header and nests its steps under it. The procedure catalog is derived from the headers of every procedure document; no catalog document is written by hand. Every header declares its `short_name`. A header with no steps is a declared procedure: it is listed with its `short_name` and `summary`, and starting a run of it is refused with `PROCEDURE_NOT_IMPLEMENTED`. A procedure an agent skill carries out is one `executor:: agent` step whose `tool` names that skill as a `Tools` element.\n\n```yaml\n---\nlevel: 3\nparent_spec:\n  name: "procedures"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"\nknowledge_version: "V_0-1-0"\ntitle: "<Procedure Name>"\n---\n\n# NN Procedure\n\n## NN Procedure: Review a Draft\nslug:: review-a-draft\nshort_name:: Review a draft\ncategory:: audit\nsummary:: Reviews one draft and either publishes it or sends it back.\nCovers one draft from the moment it is written to the moment it is published or returned.\nIt does not cover writing the draft, and it does not cover revisions made after publication.\nIt starts when a draft exists at the path its author declared.\n\n### NN Step: Write the draft\nslug:: draft\nnext:: @review\noutput:: @draft-doc\nWrite the draft at the declared path.\n\n### NN Step: Review the draft\nslug:: review\nstep_type:: decision\ndecision:: Approve the draft?\nexecutor:: human\nnext:: [approve \u2192 @publish, decline \u2192 @rework]\n```\n\n### Running a Procedure\n\nA procedure is run by the procedure runner, which records each run as a `runs` instance model and derives the run\'s state from its events; a run never writes the procedure definition.\n\n- **Parameters.** The procedure\'s frontmatter `slots` are the run\'s parameters: a required slot must be given when the run starts, and a slot\'s `default` applies otherwise.\n- **Steps.** A run walks every Step of one procedure document, starting at the one step with no incoming `next`; a run never addresses part of a document. Every Step carries a `slug::`: run events reference steps by slug. `next` names the following step; a decision step (`step_type:: decision`) asks its `decision` question and lists several `next` targets, each edge labelled with the outcome (or artifact guard) that takes it; a step whose `input` artifact is not yet validated cannot start, and a step with `fills` cannot complete while a listed field is empty.\n- **Calls.** A step with `call` runs another procedure as a sub-procedure: `call:: review-a-draft` names the Procedure slug of a document of the same folder, `call:: sources/ingest-document-sources` names the Procedure slug of a document the installed package `sources` ships (the package and the slug are the identity, never the file, so the call survives renaming or moving the document inside that package), and `call:: {post_step}` names a procedure slot, so the scope decides which procedure is called. The run of the calling procedure records the step like any other; the called procedure has its own run.\n- **Executors.** `executor` says how a step runs: `human`, `agent` (the default) or `engine`, which runs `command` with the slots substituted. `tool` never sets it. Who performed each attempt is recorded by the run as the author of that attempt\'s changeset.\n- **Artifacts.** An artifact declares `kind` (`file`, `element`, `changeset`), its output location `at` (with `{slot}` substitution), and its check `verify` (which defaults from `kind` and `at`). Every `Artifact` MUST be produced by at least one `Step` (`output::`); unproduced `Artifact` elements fail graph validation. A step\'s `output` artifacts declare `verify`, and `required:: false` exempts an optional one.\n- **Objects.** A procedure that declares `receives` or `creates` works on objects of the domaiNN: elements with their own fields, states and files. The state belongs to the object, never to the run. A step that reads `@contract draft` does not start in another state, and one that leaves `@contract revised` moves the contract when it completes; the bluepriNNt of the contract still decides whether that transition is allowed, and when it asks for a person, a person makes it in the console. A run whose object was moved by somebody else stops and says so.\n- **Automatic steps over objects.** A step with `executor:: engine` and no `command` decides by rule when it is a decision, and otherwise renders its one `@object.field` from the template that file field declares.\n- **Derived inputs and outputs.** A procedure declares no input and no output in its header. Its **inputs** are every external resource (`{slot}`, source path, or `model@element` address) its steps read as `input` (and any unproduced legacy `@artifact` names if present during validation), plus the parameter slots a run must supply; its **outputs** are every artifact its steps declare as `output`, split into **final outputs** (no step of the procedure consumes them) and **intermediate handoffs** (one step produces one and another reads it as `@artifact`). External inputs are frozen into `Run Input` rows (`value` + `rev`) rather than `Run Artifact` rows. The procedure graph derives both, so a step that gains or loses an artifact or external input moves the procedure\'s contract with it. A procedure with no steps has no inputs but its slots, and no outputs.\n\n### Step Body Prose\n\nA Step element\'s fields are its contract; the Markdown under them is its body, and the body is the only part of a procedure that no field constrains. Two readers consume it: a person reading the procedure as documentation, and an agent executing it as an instruction. Nothing here is validated. These are the defaults of a shared style, and a body that departs from one on purpose is doing its job, as long as it says why.\n\n**Three invariants.** These hold without exception, because each one is objectively adjudicable.\n\n- **One mood per sentence.** A sentence either states a fact or gives an instruction. A body that alternates between the two inside one sentence leaves the reader unable to tell which half is the instruction.\n- **No positional references.** `read_knowledge` returns bounded slices, so "the table below" or "the previous section" resolves to nothing in the reader\'s context. Name the element or the field.\n- **The body never contradicts a field.** A body may restate a field; it may not disagree with one. `input`, `output`, `tool`, `executor`, `next` labels and `fills` are the contract, and prose never overrides them.\n\n**Seven defaults.** Each carries the reason it exists. Depart from one when that reason does not apply to your step, and say why in the body or the commit.\n\n- **The element decides the mood.** The `Procedure` header documents: third person, what the procedure covers, what it does not cover, and what triggers it. It states the trigger as a sentence of its own, never as a labelled line such as `It starts when:`. A step performed by `human` or `agent` instructs: it opens with the verb the actor performs. An `engine` step describes: nobody executes it, the command does, so the body states what running that command establishes instead of ordering a person to do it. When no field expresses why a step is optional, open the body with `Optional:`; a precondition is declared by `input::`, and one that no artifact can express goes in the body as a `Precondition:` sentence.\n- **A decision step states criteria.** Its `decision` field asks the question, and the body makes each answer checkable. A command the decider must run first belongs in a step of its own, not inside the question.\n- **A body does not restate a field.** Repeating `output` or `tool` in prose creates a second source of truth, and the two drift. Restate one when the reader cannot see the fields at all \u2014 an exported runbook \u2014 and say that is why.\n- **A body does not restate the grammar.** When a step applies a rule the blueprint already defines, cite the field definition instead of re-explaining it: an explanation that lives in two places ages in one.\n- **Context before action, action before result.** A reader needs to know where the work happens before what to do, and the action before its consequence. A result that must follow the action stays in that action\'s paragraph.\n- **Name the effect of a command, not the command.** `command` already carries the command. The body says what running it establishes, so the step still reads without running it.\n- **One phrase names the performer.** A body that says who performs the work says it as `performed by <actor>`. `<actor>` comes from the fields: `executor` gives the kind (`a person`, `an agent`, or, for `engine`, the command itself), and a Responsible role of the `step-roles` matrix names it when the matrix assigns one. It is prose, never a labelled line such as `Performed by:`. A body never invents a second vocabulary for the same actor (`the user`, `the AI`, `you`). A reader would then have to decide which of the two is the contract.\n\n**Two measured limits.** Borrowed from ASD-STE100 Simplified Technical English, because they are the only rules here that a linter could check without judgement.\n\n- **One instruction per sentence.** Two actions in one sentence become two steps, or two sentences.\n- **Twenty words per procedural sentence, twenty-five per descriptive one.** A sentence that needs more is carrying two ideas.\n\n### Usage Procedure\n\nEvery blueprint that ships procedures (any `*_NN.md` under its `procedures/` tree) MUST also ship a file named `usage_procedures_NN.md` there \u2014 its "how to use this blueprint" guide. It is an ordinary procedure (consumed by a human as a stepper in the console and by an AI agent as an executable Step sequence) whose steps walk from an empty model to a useful one, and it pins this `procedures` blueprint as its parent. Blueprints with no `procedures/` tree are exempt.\n\nThe convention is by file name, not frontmatter, so it never collides with the template-immutability guard (which exempts everything under `procedures/`). It is enforced by `scripts/check-usage-procedure.mjs` (a `verify.js` step).\n\n# Concept Guidance Documentation\n\n## Procedure\n\n### Summary\nThe header of one procedure document: its short name, summary and functional category, with the inputs and outputs its steps derive.\n\n### Description\nA Procedure is the header of a procedure document, and every procedure document holds exactly one. It names a standard operating procedure (SOP), a repeatable transformation routine, a verification pipeline or a governance checklist. It captures its functional domain through `category` (ingestion, transformation, audit, reporting, custom), while what it consumes and what it delivers come from its steps: the inputs are the artifacts no step of the procedure produces plus the parameter slots, and the outputs are the final deliverables and the intermediate handoffs its steps declare. No header field repeats them, so the contract cannot drift from the steps. Its mandatory `short_name` is the label a list shows for it, and its `summary` is what the derived catalog shows. Its body documents the procedure; its steps are the `Step` elements nested under it. Who answers for the procedure and its steps is the `step-roles matrix`.\n\n### Methodologies\n**Standard Operating Procedure (SOP) Framework**\nDefines standard procedural sequences to ensure consistency, regulatory compliance, and operational repeatability across technical and business workflows.\n\n**ITIL Service Transition & Operational Procedures**\nAligns operational routines with lifecycle management, change governance, and quality verification gates.\n\n**BPMN Workflow Modeling**\nStructures procedure categorization and I/O contracts into clean business process models for human and automated agents.\n\n### Prompts\n`Define a structured procedure catalog entry for our verification gate.`\n`Specify the required inputs and expected deliverables for the release workflow.`\n`Categorize all workspace procedures and map their execution owners.`\n`Write the summary an agent reads to decide whether this procedure applies.`\n`Write the short label a list shows for this procedure.`\n\n---\n\n## Step\n\n### Summary\nOne step of a procedure: a task, a decision gate or an event, nested under the document\'s Procedure header.\n\n### Description\nStep represents one step of a procedure: a task, a decision gate or an event, nested under the document\'s `Procedure` header. The document is the container, so a step never names its parent. Each Step element defines its operational character through `step_type` (task, decision, event), establishes execution ordering via `next` (labelled edges), enforced preconditions via `input`, and element fields to fill via `fills`, links consumed inputs and produced outputs via `input` and `output`, and associates execution tooling via `tool`.\n\n### Methodologies\n**Hierarchical Task Analysis (HTA)**\nDecomposes complex operational processes into a hierarchy of sub-goals, tasks, and sequential steps.\n\n**Finite State Machine (FSM) Execution**\nModels procedure progression as discrete states transitioning based on evaluated conditions, events, and task completion.\n\n**Value Stream Mapping (VSM)**\nVisualizes sequential procedure steps to identify bottlenecks, redundant handoffs, and optimization opportunities.\n\n### Prompts\n`Decompose this multi-step procedure into structured Step items.`\n`Define conditional branches and decision gates for the workflow.`\n`Link input and output artifacts to each granular step.`\n`Construct an end-to-end step sequence using next references.`\n\n---\n\n## Artifact\n\n### Summary\nTangible deliverables, structured models, reports, or data assets consumed and produced by procedural steps.\n\n### Description\nArtifact represents any physical or digital deliverable produced during procedure execution. Artifacts are linked to producing Step elements via `output` (and intermediate handoffs via `input`), and mapped against tasks through the `step-artifacts matrix` (Creates, Modifies, Validates, Reviews). External inputs read by steps without being produced are referenced directly on `Step.input` and frozen as `Run Input` records at execution time.\n\n### Methodologies\n**Deliverable-Oriented Planning**\nFocuses workflow design on concrete, verifiable outputs rather than open-ended activities.\n\n**Artifact Lifecycle Management**\nTracks the state transitions of artifacts (draft, in-review, approved, published, archived) across procedural milestones.\n\n**Configuration Management (CM)**\nEnsures all procedural inputs and outputs maintain traceable versions and baseline integrity.\n\n### Prompts\n`Identify all artifacts produced and consumed by this operational workflow.`\n`Map procedural deliverables against RACI roles and validation steps.`\n`Define artifact quality criteria and expected output formats.`\n\n---\n\n## Tools\n\n### Summary\nSoftware platforms, CLI utilities, AI agents, or physical instruments used by roles to execute procedure steps.\n\n### Description\nTools defines the operational instruments, automation scripts, compilers, editors, or external platforms employed during the execution of procedural steps. Tools are referenced directly in Step elements via `tool` and mapped across tasks in the `step-tools matrix` to ensure capability readiness and toolchain compatibility.\n\n### Methodologies\n**Toolchain Integration Matrix**\nMaps operational requirements to software tooling and execution automation capabilities.\n\n**Capability-Based Tooling Assessment**\nEvaluates tool suitability, integration contracts, and automation maturity for workflow execution.\n\n### Prompts\n`Catalog the tools and scripts required for each step in this procedure.`\n`Map tool dependencies across our automated and manual workflows.`\n`Identify opportunities to automate manual steps with dedicated CLI tools.`\n\n---\n\n## Roles\n\n### Summary\nFunctional roles, actors, or automated agents responsible for executing, reviewing, or overseeing procedural tasks.\n\n### Description\nRoles defines the organizational positions, actor profiles, or automated agent types participating in procedure execution. Each role specifies its organizational boundary through `scope` (internal, external) and is mapped against procedure steps in the `step-roles matrix` using standard RACI values (Responsible, Accountable, Consulted, Informed).\n\n### Methodologies\n**RACI Governance Framework**\nClarifies organizational responsibility and decision rights across procedural steps.\n\n**Role-Based Access & Execution (RBAC)**\nAligns procedural execution permissions and accountability with functional roles.\n\n### Prompts\n`Define the RACI assignments for each step in this workflow.`\n`Identify internal and external roles required for procedure governance.`\n`Clarify accountability and approval gates for critical workflow decisions.`\n\n';
var RUNS_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/runs/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-9-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"\nblueprint_version: "V_0-13-0"\ntitle: "Runs Blueprint"\ndescription: "Level-2 blueprint recording runs of procedures as models with state: one instance model per run, holding its header, one row per step and one row per artifact; the history of the run is the change log of that model."\nrelationship_types:\n  hierarchy:\n    enabled: true\n    via: "index block"\n  evaluable_matrix:\n    enabled: false\n  graph_edge:\n    enabled: false\n  sequence:\n    enabled: true\nnature:\n  structure: members\n  ownership: authored\n  role: procedure-run\n---\n\n# NN index\n\n* [[Procedure Run]]\n  * [[Step Run]]\n  * [[Run Artifact]]\n  * [[Run Input]]\n  * [[Run Object]]\n  * [[Step Request]]\n\n# NN Concept Definition\n\n## NN Concept Definition: Procedure Run\nicon:: play-circle\ntype:: list\ncolor:: purple\nweight:: 100\nstorage:: distributed\nplacement:: "runs/{slug}/"\n\n## NN Concept Definition: Step Run\nicon:: list-checks\ntype:: list\ncolor:: blue\nweight:: 90\ndescription:: One row per step of the procedure. Its slug is the step slug. Mutable: the runner writes it as the step advances.\n\n## NN Concept Definition: Run Artifact\nicon:: package\ntype:: list\ncolor:: orange\nweight:: 80\ndescription:: One row per artifact of the procedure. Its slug is the artifact slug. Mutable: verification and staleness move it.\n\n## NN Concept Definition: Run Input\nicon:: log-in\ntype:: list\ncolor:: grey\nweight:: 70\ndescription:: A computed or entered input the run recorded, with its revision. One row per input name.\n\n## NN Concept Definition: Run Object\nicon:: box\ntype:: list\ncolor:: teal\nweight:: 65\ndescription:: One row per object the run works on, named as the procedure names it. It says which object it is and what the run last saw; the state is the object\'s own.\n\n## NN Concept Definition: Step Request\nicon:: inbox\ntype:: list\ncolor:: yellow\nweight:: 60\ndescription:: One row per human request that an action be recorded on a step. Intent, never state: only the runner consumes it, and it never moves a Step Run row by itself.\n\n# NN Field Definition\n\n## NN Field Definition: procedure\nconcept:: Procedure Run\ntype:: address\ndescription:: Address of the Procedure or root Step this run executes (model@element or document@container).\n\n## NN Field Definition: def_rev\nconcept:: Procedure Run\ntype:: string\ndescription:: knowledge_version of the procedure model when the run started; the run follows that revision to the end.\n\n## NN Field Definition: params\nconcept:: Procedure Run\ntype:: string\ndescription:: Opaque parameters the run was started with (a JSON object of slot values).\n\n## NN Field Definition: caller\nconcept:: Procedure Run\ntype:: address\ndescription:: Optional. Address of the Step Run row of the run that called this one, as <run-id>@<step-slug>. Written once by procedure_start and never changed; absent on a run started on its own.\n\n## NN Field Definition: seq\nconcept:: Procedure Run\ntype:: number\ndescription:: The run\'s write counter. Every runner changeset increments it with a from guard, so any concurrent write to the same run conflicts the whole changeset.\n\n## NN Field Definition: status\nconcept:: Procedure Run\ntype:: select\noptions:: [open, paused, completed, failed, cancelled]\ntransitions:: {"": ["open"], "open": ["paused", "completed", "failed", "cancelled"], "paused": ["open", "completed", "failed", "cancelled"], "completed": [], "failed": [], "cancelled": []}\ndescription:: The stored lifecycle of the run. The status the tools return is the fold\'s derived RunStatus, which reports paused when this is paused.\n\n## NN Field Definition: status\nconcept:: Step Run\ntype:: select\noptions:: [pending, active, waiting, done, failed]\ntransitions:: {"": ["pending"], "pending": ["active", "failed", "done"], "active": ["waiting", "done", "failed", "pending"], "waiting": ["active", "done", "failed", "pending"], "failed": ["active"], "done": ["active", "pending"]}\ndescription:: The stored lifecycle of a step row (pending, active, waiting, done, failed). Each row only takes the edges of its own lifecycle. A step row goes back to pending only when a loop\'s back-edge reopens it.\n\n## NN Field Definition: status\nconcept:: Run Artifact\ntype:: select\noptions:: [expected, produced, validated, rejected]\ntransitions:: {"": ["expected"], "expected": ["produced", "validated", "rejected"], "produced": ["validated", "rejected"], "validated": ["produced"], "rejected": ["produced"]}\ndescription:: The stored lifecycle of an artifact row (expected, produced, validated, rejected). Each row only takes the edges of its own lifecycle.\n\n## NN Field Definition: attempt\nconcept:: Step Run\ntype:: number\ndescription:: The attempt number of the current claim, 1 for the first try.\n\n## NN Field Definition: outcome\nconcept:: Step Run\ntype:: string\ndescription:: The answer the step recorded; for a decision step, the token its `next` edge labels name.\n\n## NN Field Definition: next\nconcept:: Step Run\ntype:: string\ndescription:: The slug of the step this one moved to.\n\n## NN Field Definition: inputs\nconcept:: Step Run\ntype:: string\ndescription:: The input artifact revisions frozen at claim time: a JSON object mapping artifact slug to its rev.\n\n## NN Field Definition: waiting_on\nconcept:: Step Run\ntype:: string\ndescription:: What a waiting step waits on.\n\n## NN Field Definition: failure\nconcept:: Step Run\ntype:: string\ndescription:: Why the step failed.\n\n## NN Field Definition: claimed_at\nconcept:: Step Run\ntype:: string\ndescription:: When the current attempt was claimed (ISO 8601).\n\n## NN Field Definition: timeout_ms\nconcept:: Step Run\ntype:: number\ndescription:: The budget of the current attempt. At most 300000.\n\n## NN Field Definition: holder\nconcept:: Step Run\ntype:: string\ndescription:: Who holds the claim, as pid@host. For an engine step it is the process that runs the command, not the server that reports it. A step whose holder is gone is a crash, derived from it; a claim that names neither a holder nor a claim time is broken, never a permanent holder.\n\n## NN Field Definition: result\nconcept:: Step Run\ntype:: string\ndescription:: The file the last completed attempt left, domain-relative, for a step that declares one.\n\n## NN Field Definition: result_rev\nconcept:: Step Run\ntype:: string\ndescription:: sha256 of that file when the step completed.\n\n## NN Field Definition: evidence\nconcept:: Step Run\ntype:: string\ndescription:: The applied change ids a human step observed, such as the verdicts it waited on.\n\n## NN Field Definition: address\nconcept:: Run Object\ntype:: address\ndescription:: The object, as model@element. Written once: a run keeps working on the same object.\n\n## NN Field Definition: state\nconcept:: Run Object\ntype:: string\ndescription:: The state the run last saw the object in, at the start or the completion of a step.\n\n## NN Field Definition: change\nconcept:: Run Object\ntype:: string\ndescription:: The last change applied to the object when the run looked.\n\n## NN Field Definition: action\nconcept:: Step Request\ntype:: select\noptions:: [start, wait, complete, fail]\ndescription:: The action the person asked the runner to record on the step.\n\n## NN Field Definition: step\nconcept:: Step Request\ntype:: string\ndescription:: The slug of the step the request names.\n\n## NN Field Definition: base_seq\nconcept:: Step Request\ntype:: number\ndescription:: The run\'s header seq when the request was made. A consumer refuses the request when the run has advanced past it.\n\n## NN Field Definition: reason\nconcept:: [Step Request, Step Run]\ntype:: string\ndescription:: On a request, why it was rejected or found stale, as the runner reported it. On a step, why its decision was taken: what the person or the agent said, or the rule that held and the values it read.\n\n## NN Field Definition: status\nconcept:: Step Request\ntype:: select\noptions:: [pending, done, stale, rejected]\ntransitions:: {"": ["pending"], "pending": ["done", "stale", "rejected"], "done": [], "stale": [], "rejected": []}\ndescription:: The life of a request: pending while nobody consumed it, then done, stale or rejected. A resolved request never returns to pending.\n\n## NN Field Definition: requested_outcome\nconcept:: Step Request\ntype:: string\ndescription:: The outcome the person asked for when the request names a branching step.\n\n## NN Field Definition: requested_value\nconcept:: Step Request\ntype:: string\ndescription:: The value the person attached to the request, such as who a step waits on or why it failed.\n\n## NN Field Definition: requested_outputs\nconcept:: Step Request\ntype:: string\ndescription:: The deliverables a person wrote for the step\'s file outputs, as one line of JSON: artifact slug -> { "name"?: string, "text": string }. Valid only with action complete; each text is UTF-8 and at most 256 KiB.\n\n## NN Field Definition: kind\nconcept:: Run Artifact\ntype:: select\noptions:: [file, element, changeset]\ndescription:: How the artifact is carried: a file, a model element, or a changeset of several elements.\n\n## NN Field Definition: value\nconcept:: [Run Artifact, Run Input]\ntype:: string\ndescription:: Where the artifact is (a path, a model@element address, or a changeset path) or the recorded value of an input.\n\n## NN Field Definition: rev\nconcept:: [Run Artifact, Run Input]\ntype:: string\ndescription:: The revision that pins the artifact or input (sha256 for a file, the element\'s origin change id for an element, or the applied change for a changeset).\n\n# Runs Blueprint\n\n## A blueprint for recording runs of procedures as models with state\n\n## Philosophy\n\nA procedure (the `procedures` bluepriNNt) says what should happen; a run records the state of what is happening in one execution. The two are kept in separate bluepriNNts on purpose: a procedures document is a definition the procedure loaders read, while a run is ordinary kNNowledge, discovered, listed and versioned like any other model.\n\nA run stores state, not a second ledger. Its history is the change log of its own model, like every other model: who moved which step, when, and from what is read from the applied changes, never from an event concept the runner invents.\n\n## Specification\n\n### Concepts\n\n| Concept | Type | Purpose |\n|---|---|---|\n| **Procedure Run** | `list`, distributed | One run of a procedure, stored as its own instance model under `runs/{slug}/`. Its header: `procedure`, `def_rev`, `params`, `caller` (optional), `seq`, `status` |\n| **Step Run** | `list` | One row per step, slug = step slug. Mutable |\n| **Run Artifact** | `list` | One row per artifact, slug = artifact slug. Mutable |\n| **Run Input** | `list` | One row per recorded input, with its value and revision |\n| **Run Object** | `list` | One row per object the run works on: its address, and the state and change the run last saw |\n| **Step Request** | `list` | One row per human request that an action be recorded on a step. Append-only in practice: a resolved request is marked, never removed |\n\n### Run Header\n\nThe root element of a run carries `procedure` (the address of what runs), `def_rev` (the procedure model\'s `knowledge_version` the run follows to the end), `params`, an optional `caller`, a `seq` counter and its `status`. The header is mutable while the run is open, except `caller`: it is the address (`<run-id>@<step-slug>`) of the `Step Run` row of the run that called this one, written once when the run starts and never changed afterwards. A run started on its own has no `caller`.\n\n### State, not events\n\nA step\'s status, attempt, outcome, chosen `next` and frozen `inputs` live on its `Step Run` row; an artifact\'s `kind`, `value`, `rev` and `status` live on its `Run Artifact` row. There is no event concept: everything the runner would have logged as an event is either a row field (state) or a change (history).\n\n`procedure_start` writes one atomic changeset: `add_model`, the header, and one `add_element` per step and per artifact. Either the whole run exists or none of it does.\n\n### Requests, not writes\n\nA person driving a run from the console cannot write the run: only the runner does. What a person records is a `Step Request` \u2014 one row named with a slug, carrying the `action` it asks for, the `base_seq` it asked at, and the outcome or value the action needs. A request moves nothing by itself; a run\'s derived status is identical with or without one.\n\n`procedure_record` consumes a request by id: it plans exactly the action it names, then records the action and marks the request `done` in the same atomic changeset. A request whose `base_seq` no longer matches the run\'s `seq` is `stale`, one the planner refuses is `rejected` with the planner\'s reason, and neither is ever deleted. The queue is therefore both the human\'s intent and the record of what happened to it.\n\nA `complete` request may carry `requested_outputs`, the deliverable the person wrote for each `file` output of the step, stored as one line of JSON (`{ "<artifact-slug>": { "name"?: string, "text": string } }`). It is valid only with `action: complete`, and each text is UTF-8 of at most 256 KiB. The runner validates every entry before writing anything \u2014 the slug is an output of the step being completed, its artifact is a `file`, its text is a string within the limit \u2014 and rejects the request with `INVALID_OUTPUT` otherwise. `procedure_record` accepts the same map as its `outputs` argument, through the same path.\n\n`procedure_pending` lists that queue. Closing a run stays out of reach of a request on purpose: `finish` and `cancel` need `close_model`, which is a runner decision and not a requested action.\n\n### Concurrency\n\nEvery runner changeset holds the header\'s `seq: n -> n+1` with `from: {seq: n}`, so any concurrent write to the same run conflicts the whole changeset. A step claim and completion also guard the step\'s `status` and `attempt`, so a late completion from an older attempt conflicts (the fence). `action=run` writes its claim before the command executes, with the pid of the child that runs it as the holder, so a second caller finds the step claimed instead of running the same command twice. A process that dies between claim and completion leaves `active`; the step is derived as crashed from its `holder`, and the next caller records `active -> failed` and may retry. A command parameter carrying shell syntax is refused (`UNSAFE_COMMAND`) before anything runs. A conflict whose guarded change is this run\'s header `seq` is reported as `RUN_BUSY`, the signal to re-read and retry.\n\n### Accepting a grown definition\n\n`action=rebase` is the one call that accepts a definition revision the run was not pinned to. A definition that grew while the run was open names steps and artifacts the run has no row for, so the rebase writes their `Step Run` and `Run Artifact` rows in the same changeset as the new `def_rev`: without one, every later action on them addresses nothing. A row the run already has is never touched.\n\n### Loops\n\nA procedure may loop back to an earlier step when the loop is guarded: a decision step chooses the branch into it (an edge label on its `next`), and its other branches leave it. Completing the step whose `next` is a step the run already walked takes the loop\'s back-edge: one changeset puts that step and every step walked from it up to the completing one back to `pending`, keeping each row\'s `attempt`, so the next start counts on from it, and puts every output of those steps that was `validated` back to `produced`; the fold reports those outputs stale until their producer runs again. The loop is bounded: when the step it returns to already took its `max_attempts` (3 when the procedure declares none), the back-edge is refused with `LOOP_LIMIT` and nothing is written, so the actor fails the step or takes another branch. The same limit is checked where the choice is made: a decision whose chosen branch can only lead back to a loop target that already took its `max_attempts` is refused with `LOOP_LIMIT` at the decision itself, so the run is never sent into a branch it cannot leave. A step that declares a required output completes only when it recorded that output itself; an artifact another producer validated earlier (the first draft, before a loop\'s revise step) does not satisfy it, so every pass of a loop records its own output.\n\n### Artifacts\n\n- A `file` artifact is a hash-verified reference, not frozen bytes: a file changed after it was recorded is detected (its rev no longer matches, so dependents go stale), not prevented.\n- An `element` artifact\'s `rev` is the element\'s origin change id, computed by the runner.\n- A private run output is a `file` artifact a person wrote in the console (`requested_outputs`). The runner writes it to `runs/<run>/outputs/<slug>/<name>`, where `name` is a basename of `[A-Za-z0-9._-]` (anything else becomes `-`, no leading dots) defaulting to `<slug>.md`, right before the atomic commit that completes the step, and removes it if that commit does not apply. The same changeset sets the artifact row `validated`, with that domain-relative path as `value`, its sha256 as `rev` and the completing step as `step`, so the step\'s required-output gate counts it as recorded by that step. Nothing is written outside `runs/<run>/` and `changes/`; publishing the output where the procedure declares it is a later decision of the person.\n- A `changeset` artifact is a multi-element output whose `value` is the changeset path: `produced` while it is proposed, `validated` when it is applied, `rejected` when it is rejected.\n\n### Objects\n\nA procedure that declares objects has one `Run Object` row per object, written when the run is given the object. The row never decides anything about the object. A step records what it found when it starts; if the object is in another state when the step completes, and neither this step nor a run it called moved it, the completion is refused (`OBJECT_STATE_CHANGED`) and the run reads as blocked. The state a completion gives to an object is part of the changeset that completes the step, so the two never disagree.\n\n### Closing\n\nAfter its terminal `status`, the run is closed with the `close_model` change; a closed run accepts no further write.\n\nA closed run is a record, so it can be cited as evidence (`<run id>@<step-slug>`), like a source; an open run cannot (CITATION_NOT_CLOSED). The run context a step\'s changesets carry (`run:: <run-id>@<step-slug>`) is what makes "what did this step produce" a run-scoped read of the change log.\n\n## Procedure Run\n\n### Summary\nThe header of one run of a procedure: what runs, the definition revision it follows, its parameters, the step that called it when there is one, its write counter and its status.\n\n### Description\nA Procedure Run is the root element of a run\'s instance model, stored under `runs/{slug}/`. It carries `procedure`, `def_rev`, `params`, an optional `caller`, `seq` and `status`. Only the runner writes it: `procedure_start` creates it, every runner changeset moves `seq` by one, and `close_model` closes it after a terminal `status`.\n\n### Methodologies\n**State Machine Execution**\nA run is a state machine over its steps; the header holds the state, the change log holds the history.\n\n**Optimistic Concurrency**\nThe `seq` guard makes every concurrent write to the same run conflict instead of interleave.\n\n### Prompts\n`Start a run of this procedure with these parameters.`\n`Show the state of this run and what it is waiting on.`\n`Accept the grown definition for this open run.`\n\n## Step Run\n\n### Summary\nOne row per step of the procedure: its status, attempt, outcome, chosen next step and frozen inputs.\n\n### Description\nA Step Run is the mutable state of one step in one run; its slug is the step slug. The runner claims it, completes it or fails it, and a loop back-edge puts it back to `pending` while keeping its `attempt`. A person never writes it: a person records a Step Request instead.\n\n### Methodologies\n**Fenced Claims**\nA claim and its completion guard `status` and `attempt`, so a late completion from an older attempt conflicts.\n\n**Bounded Loops**\n`max_attempts` bounds every loop; a back-edge past it is refused with `LOOP_LIMIT`.\n\n### Prompts\n`Which step of this run is active, and who holds it?`\n`Complete this step with this outcome.`\n`Why was this step refused?`\n\n## Run Artifact\n\n### Summary\nOne row per artifact of the procedure: its kind, value, revision and verification status.\n\n### Description\nA Run Artifact records what a run produced or consumed; its slug is the artifact slug. A `file` artifact is a hash-verified reference, an `element` artifact\'s `rev` is the element\'s origin change id, and a `changeset` artifact follows its changeset from `produced` to `validated` or `rejected`. A changed source makes its dependents stale.\n\n### Methodologies\n**Content Addressing**\nAn artifact\'s `rev` is a hash or a change id, so staleness is detected rather than prevented.\n\n**Provenance Tracking**\nThe completing step is recorded on the row, so a required-output gate counts only outputs that step recorded itself.\n\n### Prompts\n`List the artifacts this run produced and their status.`\n`Which artifacts went stale after this source changed?`\n`Where is the output this step wrote?`\n\n## Run Input\n\n### Summary\nA computed or entered input the run recorded, with its value and revision.\n\n### Description\nA Run Input is one row per input name. It freezes what a step read when it ran, so a later change to that input is detectable against the recorded revision instead of silently altering the run.\n\n### Methodologies\n**Input Freezing**\nA step\'s inputs are recorded at the moment it runs, which makes a run reproducible and its staleness explicit.\n\n### Prompts\n`Which inputs did this run record?`\n`Has any recorded input changed since the run read it?`\n\n## Run Object\n\n### Summary\nAn object the run works on, and what the run last saw of it.\n\n### Description\nA Run Object names one object of the domaiNN as the procedure names it. The object keeps its own data, state and files; the row keeps its address and the state and change the run found, which is how a run notices that somebody else moved it.\n\n### Methodologies\n**Optimistic Concurrency**\nNothing is locked while a run works on an object: the run compares what it saw with what it finds.\n\n### Prompts\n`Which objects does this run work on?`\n`Did anyone move this contract while the run was open?`\n\n## Step Request\n\n### Summary\nOne row per human request that an action be recorded on a step: intent, never state.\n\n### Description\nA Step Request names the `action` a person asks for, the `base_seq` they asked at and what the action needs (`requested_outcome`, `requested_value`, `requested_outputs`). It moves nothing by itself: `procedure_record` consumes it, records the action and marks it `done` in one changeset, or marks it `stale` or `rejected`. A request is never deleted, so the queue is both the intent and its record.\n\n### Methodologies\n**Command Queue**\nA person writes intent; only the runner turns intent into state.\n\n**Stale-Request Detection**\nA request whose `base_seq` no longer matches the run\'s `seq` is marked `stale` rather than applied to a run that moved.\n\n### Prompts\n`List the pending requests on this run.`\n`Record the request this person made in the console.`\n`Why was this request rejected?`\n\n## Template\n\n### Level 3 Run Template\n\n```markdown\n---\nspec_version: "V_0-5-0"\nlevel: 3\nparent_spec:\n  name: runs\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/runs/spec_NN.md"\nblueprint_version: "V_0-13-0"\nstatus: active\n---\n\n# NN index\n\n* [[Procedure Run]]\n  * [[Step Run]]\n  * [[Run Artifact]]\n\n# NN Procedure Run\n\n## NN Procedure Run: <title>\nprocedure:: <model>@<element>\ndef_rev:: <version>\nparams:: {json}\nseq:: 1\nstatus:: open\n\n# NN Step Run\n\n## NN Step Run: <step name>\nslug:: <step-slug>\nstatus:: pending\nattempt:: 0\n\n# NN Run Artifact\n\n## NN Run Artifact: <artifact name>\nslug:: <artifact-slug>\nkind:: file\nstatus:: expected\n```\n';
var USERS_SPEC_CONTENT = `---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/users/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
blueprint_version: "V_0-2-0"
title: "Users Blueprint"
description: "Level-2 blueprint declaring the people who curate and review a domaiNN's kNNowledge: one compact document, one User element per person, used by the console for identity, attribution, avatars and stewardship. Declarative only: it grants and enforces nothing."
relationship_types:
  hierarchy:
    enabled: true
    via: "index block"
  evaluable_matrix:
    enabled: false
  graph_edge:
    enabled: false
  sequence:
    enabled: false
---

# NN index

* [[User]]

# NN Concept Definition

## NN Concept Definition: User
icon:: user
type:: list
color:: blue
weight:: 100

# NN Field Definition

## NN Field Definition: role
concept:: User
type:: select
options:: [admin, member]
description:: admin marks who owns and administers the domaiNN; member is everyone else. Data only: no tool grants or refuses anything by role. An empty role reads as member.

## NN Field Definition: avatar
concept:: User
type:: string
description:: domaiNN-relative path of a small PNG, JPEG, GIF or WebP image (at most 48 KB) the console embeds as the user's picture. Empty, missing, larger, outside the domaiNN or not such an image: the console shows the user's initials instead. Never a URL.

## NN Field Definition: steward_of
concept:: User
type:: select
multiple:: true
description:: The parts of the domaiNN this user curates. Each value is a kNNowledge document id (its file name without _NN.md, exactly as change targets write it, e.g. Acme_projects), an element address (Acme_projects@phase-1) or blueprint:<name>. A unit's stewards are the users who list its nearest node on its containment chain: the element, its ancestor elements, its document, then the document's bluepriNNt. References and matrices are not containment.

# Users Blueprint

## A blueprint for declaring who curates a domaiNN

## Philosophy

A domaiNN is read and changed by people and by agents working for them. The console needs to know who is reviewing, the change log needs to say who proposed and who approved, and a person opening the console wants to find their own part of it. The Users Blueprint gives each of those a name, a face and an area, as plain kNNowledge: the users document is reviewed, versioned and referenced like any other.

It is declarative. A domaiNN has no login and needs no git, so nothing here is a permission: anyone who can open the files can change them, this document included. A role, a stewardship or a chosen identity guides the interface and the people using it; it authenticates no one.

## Specification

- A person who curates or reviews this domaiNN's kNNowledge in cogNNitive. The element name is the display name; the element slug is the username, the value a reviewer, a change author or a run actor carries. A User is not a domain Person: a Person (or a field such as a manager) is who acts in the business the kNNowledge describes, a User is who curates that kNNowledge. They may be the same human and are never linked.
- A domaiNN holds its users in one compact document whose parent is this bluepriNNt; each User is one element of it.
- The element slug is the username. A username is matched exactly and case-insensitively against a reviewer, a change author or a run actor; a reviewer written as origin:name (chat:lucas) is matched by its name part.
- The usernames reviewer, agent, engine and unknown name nobody (the changeset gate and the runner use them as placeholders): a User with one of these slugs is never offered as an identity and never matched.
- A match is display-only: a free-text name equal to a username is shown as that user, and that is accepted.
- The console offers the users as the reviewer identity, together with free text for anyone not listed, and never requires a user to be chosen to read the domaiNN.
- steward_of is resolved over containment only: an element inherits the stewards of its nearest ancestor that has any, then of its document, then of its bluepriNNt. A direct declaration on a node replaces what it would inherit. Two users on the same node are both stewards.
- A change that targets a unit which does not exist yet (add_element, add_model) belongs to the stewards of the deepest existing node of its target.
- A published console shows users as they are. A user who wants no picture leaves avatar empty.
`;
var SOURCES_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sources/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-6-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\nblueprint_version: "V_0-7-1"\ntitle: "Sources Catalog Blueprint"\nrelationship_types:\n  hierarchy:\n    enabled: true\n    via: "index block"\n  evaluable_matrix:\n    enabled: true\n  graph_edge:\n    enabled: false\n  sequence:\n    enabled: false\nnature:\n  structure: catalog\n  ownership: derived\n  role: catalog\n---\n\n# NN index\n\n* [[Source]]\n* [[Synchronization]]\n\n# NN Concept Definition\n\n## NN Concept Definition: Source\nicon:: file-input\ntype:: list\ncolor:: teal\nweight:: 100\n\n## NN Concept Definition: Synchronization\nicon:: refresh-cw\ntype:: list\ncolor:: teal\nweight:: 90\ndescription:: Declares an origin (a file, a folder or a URL) that `nn-sources --sync` lands into this domaiNN on demand: models as mirrors under `sources/sync/<alias>/`, other files as sources under `sources/import/<alias>/`.\n\n# NN Field Definition\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\ndescription:: Open vocabulary ad-hoc tags and classification labels.\n\n## NN Field Definition: origin_uri\nconcept:: Synchronization\ntype:: string\ndescription:: Universal identifier of origin: local path, web URL (https://), or git repository URI.\n\n## NN Field Definition: alias\nconcept:: Synchronization\ntype:: string\ndescription:: Folder-safe slug that names the landing folders `sources/sync/<alias>/` and `sources/import/<alias>/`. Unique within the catalog.\n\n## NN Field Definition: kind\nconcept:: Synchronization\ntype:: select\noptions:: [file, folder]\ndescription:: Whether the origin is a single file or a folder. A URL origin is always a file.\n\n## NN Field Definition: status\nconcept:: Synchronization\ntype:: select\noptions:: [active, paused]\ndescription:: A paused Synchronization is skipped by `nn-sources --sync`.\n\n## NN Field Definition: summary\nconcept:: Source\ntype:: string\ndescription:: Recommended concise semantic summary of the source contents for progressive disclosure. A missing summary is valid, and it forces the reader to open the model instead of routing from the catalog.\n\n## NN Field Definition: source_knowledge\nconcept:: Source\ntype:: knowledge\ndescription:: Relative link to the source\'s co-located sidecar, `<file>.<ext>_sidecar_NN.md` under sources/import/.\n\n# Sources Catalog Blueprint\n\n## A level-2 blueprint for indexing polymorphic primary sources and normalized source models with progressive disclosure summaries\n\n## Philosophy\n\nThe Sources Catalog serves as the single source of truth for all primary and normalized sources in an iNNfo workspace. By maintaining concise semantic summaries directly in the catalog, AI agents and human users can query source inventories and make informed citation decisions without performing expensive file I/O operations against normalized leaf models. Physical cryptographic metadata (e.g. SHA-256 hashes, timestamps) remains strictly isolated within each source\'s co-located sidecar under `sources/import/`.\n\n## Template\n\n### Level 3 Model Template (Lightweight)\n\n```yaml\n---\nlevel: 3\nparent_spec:\n  name: "sources"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sources/spec_NN.md"\nknowledge_version: "V_0-1-0"\ntitle: "<Sources Catalog Name>"\n---\n\n# NN index\n\n* [[Source]]\n\n# NN Source\n\n## NN Source: Source Name\nsummary:: Concise summary of the source document contents.\ntags:: [tag1, tag2]\nsource_knowledge:: sources/import/document.pdf_sidecar_NN.md\n```\n\n### Synchronization\n\n```markdown\n# NN Synchronization\n\n## NN Synchronization: Organization\nalias:: org\norigin_uri:: ../organization\nkind:: folder\nstatus:: active\n```\n\nA Synchronization is a declaration, not a copy. `nn-sources --sync [alias]` lands the origin on demand: a folder holding a `domaiNN_NN.md` is mirrored model by model, any other folder splits into mirrored models and imported raw files. A consumer points at a mirrored element with a `reference` field whose value is a path address such as `sources/sync/org/organization_NN.md@manager`.\n';
var ARTIFACTS_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/artifacts/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-6-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\nblueprint_version: "V_0-9-0"\ntitle: "Artifacts Catalog Blueprint"\nrelationship_types:\n  hierarchy:\n    enabled: true\n    via: "index block"\n  evaluable_matrix:\n    enabled: true\n  graph_edge:\n    enabled: false\n  sequence:\n    enabled: false\nnature:\n  structure: catalog\n  ownership: derived\n  role: catalog\n---\n\n# NN index\n\n* [[Artifact]]\n  * [[Template]]\n    * [[Collection]]\n\n# NN Concept Definition\n\n## NN Concept Definition: Artifact\nicon:: file-output\ntype:: list\ncolor:: teal\nweight:: 100\n\n## NN Concept Definition: Template\nicon:: file-text\ntype:: list\ncolor:: teal\nweight:: 90\ndescription:: A template file and the declaration that makes it renderable. One element per template; a new version is a new write-once file reached by moving `file`, never a second element. Its variables are the Field Definitions of the `target_concept`: `{{field}}` is the field `field`, `{{ref_field.alias}}` is a field of the element that reference field points at, and `{{#collection}}` is one of its `Collection` children. The template file is never accompanied by a sidecar: the render reads and hashes the file itself.\n\n## NN Concept Definition: Collection\nicon:: list-ordered\ntype:: list\ncolor:: teal\nweight:: 80\ndescription:: One collection a `Template` reads, declared as a child element of that template. Members are every instance of `concept` across the domaiNN whose fields equal the instance\'s fields on each `match` pair; the pair is structured equality, never a query string, so a value holding `&` or `=` cannot change the filter.\n\n# NN Field Definition\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\ndescription:: Open vocabulary ad-hoc tags and classification labels.\n\n## NN Field Definition: format\nconcept:: Artifact\ntype:: select\noptions:: [model, markdown, html, json, csv, binary]\ndescription:: Format of the deliverable or output artifact.\n\n## NN Field Definition: summary\nconcept:: Artifact\ntype:: string\ndescription:: Recommended concise summary of the artifact contents for progressive disclosure. A missing summary is valid, and it forces the reader to open the model instead of routing from the catalog.\n\n## NN Field Definition: status\nconcept:: Artifact\ntype:: select\noptions:: [draft, verified, published, deprecated]\ndescription:: Lifecycle and verification state of the artifact.\n\n## NN Field Definition: artifact_knowledge\nconcept:: Artifact\ntype:: knowledge\ndescription:: Link to structured output model in artifacts/models/ when format is model.\n\n## NN Field Definition: file_path\nconcept:: Artifact\ntype:: string\ndescription:: Relative path to generated deliverable file when format is non-model.\n\n## NN Field Definition: file\nconcept:: Template\ntype:: string\ndescription:: Domain-relative path of the template file (`.md`, `.html`, `.txt` or `.docx`). It is the only attachment the render reads; no sidecar is used. A new version is a new write-once file and this field moves to it.\n\n## NN Field Definition: target_concept\nconcept:: Template\ntype:: string\ndescription:: Name of the Concept whose element is the only root of the render context. Every placeholder is resolved against that Concept\'s Field Definitions, the element\'s reference fields and its declared `Collection` children.\n\n## NN Field Definition: required\nconcept:: Template\ntype:: string\ndescription:: Inline list of the fields this template needs a value for. At render, a listed field whose value is empty (`\'\'`, `null`, absent or an empty list) is an error; `0` and `false` count as values. A listed field the file never references is a warning.\n\n## NN Field Definition: template_version\nconcept:: Template\ntype:: string\ndescription:: The declared template version, `V_x-y-z`. It moves when the file or the declaration (target Concept, `required`, collections) changes; a procedure points at the template, never at a version.\n\n## NN Field Definition: concept\nconcept:: Collection\ntype:: string\ndescription:: Name of the Concept the collection reads. Members are every instance of it in the domaiNN, whether the concept is stored compact or distributed.\n\n## NN Field Definition: match\nconcept:: Collection\ntype:: string\ndescription:: Equality pairs `<member field> = <instance field>`, separated by commas. Each pair filters members whose member field equals the instance field\'s full value; the value is compared as written, so a value containing `&` or `=` never alters the filter.\n\n## NN Field Definition: sort\nconcept:: Collection\ntype:: string\ndescription:: Optional field of the collection\'s Concept the members are ordered by. Without it, members keep the index\'s deterministic order.\n\n# Artifacts Catalog Blueprint\n\n## A level-2 blueprint for indexing derivative deliverables, generated reports, structured models, and export artifacts with progressive disclosure summaries\n\n## Philosophy\n\nThe Artifacts Catalog registers all tangible and digital outputs generated within an iNNfo workspace. Artifacts encompass interactive web consoles, compiled HTML hubs, documents, tabular datasets, and structured downstream models. By capturing concise summaries in the catalog, agents and users can discover outputs without scanning raw deliverable files.\n\n## Template\n\n### Level 3 Model Template (Lightweight)\n\n```yaml\n---\nlevel: 3\nparent_spec:\n  name: "artifacts"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/artifacts/spec_NN.md"\nknowledge_version: "V_0-1-0"\ntitle: "<Artifacts Catalog Name>"\n---\n\n# NN index\n\n* [[Artifact]]\n\n# NN Artifact\n\n## NN Artifact: Artifact Name\nformat:: model\nsummary:: Concise summary of the deliverable contents.\nstatus:: verified\ntags:: [report, summary]\nartifact_knowledge:: artifacts/models/report_NN.md\n```\n';
var SIDECAR_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sidecar/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-6-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\nblueprint_version: "V_0-3-1"\ntitle: "Sidecar Blueprint"\nrelationship_types:\n  hierarchy:\n    enabled: true\n    via: "index block"\n  evaluable_matrix:\n    enabled: true\n  graph_edge:\n    enabled: false\n  sequence:\n    enabled: false\nnature:\n  structure: members\n  ownership: derived\n  role: sidecar\n---\n\n# NN index\n\n* [[Sidecar]]\n\n# NN Concept Definition\n\n## NN Concept Definition: Sidecar\nicon:: file-check\ntype:: list\ncolor:: teal\nweight:: 100\n\n# NN Field Definition\n\n## NN Field Definition: source_file\nconcept:: Sidecar\ntype:: string\ndescription:: Workspace-relative path of the file this sidecar describes (its subject). Must match the subject implied by the sidecar file name.\n\n## NN Field Definition: sha256\nconcept:: Sidecar\ntype:: string\ndescription:: SHA-256 of the subject\'s raw bytes (never of decoded text), as lowercase hex. A changed hash makes the sidecar stale.\n\n## NN Field Definition: size_bytes\nconcept:: Sidecar\ntype:: string\ndescription:: Size of the subject in bytes, written as a decimal integer.\n\n## NN Field Definition: source_format\nconcept:: Sidecar\ntype:: string\ndescription:: Format of the subject, taken from its extension (for example pdf, docx, csv, md, json).\n\n## NN Field Definition: normalized_at\nconcept:: Sidecar\ntype:: string\ndescription:: ISO-8601 UTC instant at which the sidecar was written or last refreshed.\n\n## NN Field Definition: normalized_by\nconcept:: Sidecar\ntype:: string\ndescription:: Optional. Name of the normalizer that produced the body for a binary subject. Absent for text-native subjects, whose sidecar has no body.\n\n## NN Field Definition: synchronization\nconcept:: Sidecar\ntype:: string\ndescription:: Optional. Alias of the Synchronization that landed the subject. Absent for a manual import.\n\n## NN Field Definition: origin_path\nconcept:: Sidecar\ntype:: string\ndescription:: Optional. Path of the subject relative to its origin, in posix form. Tells apart same-named files that come from different origin folders.\n\n## NN Field Definition: origin_uri\nconcept:: Sidecar\ntype:: string\ndescription:: Optional. Where the subject was fetched from: the origin path or the `https://` URL of the Synchronization.\n\n## NN Field Definition: retrieved_at\nconcept:: Sidecar\ntype:: string\ndescription:: Optional. ISO-8601 UTC instant at which the subject was copied or downloaded from its origin.\n\n# Sidecar Blueprint\n\n## A level-2 blueprint for the co-located metadata document that makes any workspace file a citable source\n\n## Philosophy\n\nA sidecar binds metadata to bytes. It sits next to its subject, keeps the subject\'s original extension in its own name, and records the subject\'s hash, size, and format. For binary subjects it also carries a normalized Markdown body, so citations by heading or row stay valid while the raw file stays untouched. Text-native subjects (Markdown, CSV, JSON) need no body: the file is its own text.\n\nA sidecar is a concept, not a new level. It is a kNNowledge-level document that is never a model: model discovery, manifests, console targets, and editor workspace detection all ignore it. Sidecar fields serialize as YAML frontmatter in companion `<file>.<ext>_sidecar_NN.md` files rather than markdown concept blocks in the body. For binary subjects, the optional body holds normalized Markdown headings; for text-native subjects, the body is empty. It is created or refreshed by the `cognitivize` operation, which is the only writer. Raw files and write-once artifacts are never edited; a sidecar is rewritten when the subject\'s hash changes.\n\n## Naming\n\nA sidecar is named `<file>.<ext>_sidecar_NN.md`. The original extension stays in the name, so `report.pdf` is described by `report.pdf_sidecar_NN.md` in the same folder. The name carries the blueprint, so the name invariant holds without exception: the stem `report.pdf_sidecar` ends with `_sidecar`.\n\n## Template\n\n### Level 3 Document Template\n\n```yaml\n---\nlevel: 3\nparent_spec:\n  name: "sidecar"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sidecar/spec_NN.md"\nsource_file: "sources/import/report.pdf"\nsha256: "<64 lowercase hex characters>"\nsize_bytes: 1048576\nsource_format: "pdf"\nnormalized_at: "2026-10-02T10:15:00Z"\nnormalized_by: "nn-trannsform"\nsynchronization: "org"\norigin_path: "docs/report.pdf"\norigin_uri: "../organization"\nretrieved_at: "2026-10-02T10:14:00Z"\nsources: []\n---\n```\n\nThe body is optional. A sidecar for a binary subject carries the normalized Markdown under ordinary headings; a sidecar for a Markdown, CSV, or JSON subject has no body.\n\n## Rules\n\n1. `source_file`, `sha256`, `size_bytes`, `source_format`, and `normalized_at` are required. `normalized_by`, `sources`, `synchronization`, `origin_path`, `origin_uri` and `retrieved_at` are optional. The four origin keys are written together by `nn-sources --sync` and are absent on a manual import.\n2. A normalizer may add its own metadata keys to the frontmatter; they are preserved on refresh.\n3. A sidecar never declares `derived_from`. The upstream edge of a subject is `sources`; the lineage projection derives its own `derived_from` from it.\n4. The sidecar of a sidecar does not exist. `cognitivize` rejects sidecars, `_NN.md` documents, excluded paths, and over-long paths.\n';
var CHANGES_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-6-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\nblueprint_name: "changes"\nblueprint_version: "V_0-21-0"\ntitle: "Changeset Blueprint"\ndescription: "Level-2 blueprint defining the normative document model for graph mutations, proposals, reviews, and version transitions in cogNNitive."\nnature:\n  structure: members\n  ownership: derived\n  role: changeset\n---\n\n# NN index\n\n* [[Change]]\n\n# NN Concept Definition\n\n## NN Concept Definition: Change\nicon:: git-commit\ntype:: list\ncolor:: blue\nweight:: 100\n\n# NN Field Definition\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\ndescription:: Open vocabulary ad-hoc tags and classification labels.\n\n## NN Field Definition: op\nconcept:: Change\ntype:: select\noptions:: [update_field, set_fields, add_element, remove_element, rename_element, rename_concept, update_matrix_cell, update_concept_text, update_concept_field, remove_matrix, add_matrix, comment, add_model, move_model, move_source, remove_model, extract_instance, freeze_slugs, bump_version, update_element_text, produce_artifact, repin_blueprint, rename_field, set_field_default, close_model, accept_warnings]\ndescription:: Mutation or review operation.\n\n## NN Field Definition: target\nconcept:: Change\ntype:: address\ndescription:: Canonical D5 target address (model@element&field or model@matrix&row&col).\n\n## NN Field Definition: from\nconcept:: Change\ntype:: string\ndescription:: Precondition check value prior to mutation.\n\n## NN Field Definition: to\nconcept:: Change\ntype:: string\ndescription:: Proposed target value. For bump_version, the version level to bump: patch, minor or major. For add_matrix, the column-axis concept. For move_model, the new instance model id. For extract_instance, the new instance model id the extracted element becomes. For add_element, the optional initial fields, a one-line JSON object field -> serialized value. For set_fields, a one-line JSON object field -> serialized value; from is then an optional JSON object with the expected current value of some of those fields.\n\n## NN Field Definition: base_hash\nconcept:: Change\ntype:: string\ndescription:: Content hash of the target element when the change was written (the console\'s element hash). A different current hash is a precondition failure (conflict). Optional; absent means the change is not guarded by element content.\n\n## NN Field Definition: concept\nconcept:: Change\ntype:: string\ndescription:: Target concept for add_element operations, the row-axis concept for add_matrix, and the distributed concept an add_model instantiates. add_model only: naming a distributed concept makes target the instance\'s hierarchical id (container chain plus slug), and the new model is written at the concept\'s declared placement path, not under kNNowledge/. extract_instance takes the concept from the source element it cuts.\n\n## NN Field Definition: name\nconcept:: Change\ntype:: string\ndescription:: Display name for added or renamed entities; the title of a model created by add_model (defaults to the id); the matrix name for add_matrix.\n\n## NN Field Definition: slug\nconcept:: Change\ntype:: string\ndescription:: Proposed explicit slug.\n\n## NN Field Definition: seed\nconcept:: Change\ntype:: string\ndescription:: add_matrix only. Header elements the matrix is created with, as a JSON object {columns:[...],rows:[...]}. Sealed into proposal_sha. Creates empty cells and records no cell units; each non-empty cell needs its own update_matrix_cell change.\n\n## NN Field Definition: author\nconcept:: Change\ntype:: string\ndescription:: Identifier of author, reviewer, or agent.\n\n## NN Field Definition: notes\nconcept:: Change\ntype:: string\ndescription:: Rationale, commit note, or review critique.\n\n## NN Field Definition: evidence\nconcept:: Change\ntype:: citation\ndescription:: Evidence the change derives from \u2014 the ONLY provenance of the mutation \u2014 in the shared citation grammar (<path>@## <Heading>, <csv>@<row>, <json>@/<pointer>, a bare path, or the literal tokens decision / unknown). Mandatory on every change; written by the proposer at proposal time and sealed into proposal_sha; apply only verifies that it resolves.\n\n## NN Field Definition: blueprint_name\nconcept:: Change\ntype:: string\ndescription:: add_model and extract_instance. Name of the parent bluepriNNt of the model to create.\n\n## NN Field Definition: blueprint_url\nconcept:: Change\ntype:: string\ndescription:: add_model and extract_instance. Immutable URL of the parent bluepriNNt of the model to create.\n\n## NN Field Definition: knowledge_version\nconcept:: Change\ntype:: string\ndescription:: add_model only. Optional initial knowledge_version of the created model (inferred from the bluepriNNt when omitted).\n\n## NN Field Definition: status\nconcept:: Change\ntype:: select\noptions:: [proposed, applied, partially_applied, rejected, conflict]\ndescription:: Execution status annotation assigned by the apply engine. partially_applied is a changeset-level status (some changes applied, some conflicted); a change itself is applied, conflict or rejected. Written once in the changeset frontmatter; a change carries its own status only when it differs.\n\n## NN Field Definition: resolution\nconcept:: Change\ntype:: string\ndescription:: Conflict description or rejection reason, written only on a change that did not apply. A rejected changeset records why it was rejected here and is never re-applied.\n\n## NN Field Definition: resolved_slug\nconcept:: Change\ntype:: string\ndescription:: Disambiguated slug assigned upon insertion.\n\n## NN Field Definition: resolved_target\nconcept:: Change\ntype:: string\ndescription:: Execution fact stamped by the apply engine: the canonical unit address the change resolved to (model@frozen-slug&field, model@frozen-slug&#body, model@matrix-slug&row-slug&col-slug, model@concept:<Name>[&field], or the artifact path; model@frozen-slug for set_fields). Outside the seal; never accepted from a proposal. Written only when it differs from target; otherwise target is the address.\n\n## NN Field Definition: evidence_sha256\nconcept:: Change\ntype:: string\ndescription:: Execution fact stamped by the apply engine: one lowercase hex sha256 per evidence entry, in evidence order, as a positional list [a, b]. Omitted for decision and unknown. Outside the seal; a later mismatch downgrades anchor checks to EVIDENCE_SOURCE_CHANGED. The changeset frontmatter carries one evidence_sha256 map (cited path -> sha256) for the whole batch; a change carries its own list only for a cited path the map does not carry.\n\n## NN Field Definition: applied_at\nconcept:: Change\ntype:: string\ndescription:: Execution fact stamped by the apply engine: when the change was applied, UTC ISO-8601. Outside the seal. Changes of one batch share it; apply clamps it to max(now, latest + 1 ms). Written once in the changeset frontmatter and inherited by every change.\n\n## NN Field Definition: batch\nconcept:: Change\ntype:: string\ndescription:: Execution fact: the batch identity of the apply (the changeset stem). Outside the seal. Written once in the changeset frontmatter and inherited by every change.\n\n## NN Field Definition: atomic\nconcept:: Change\ntype:: boolean\ndescription:: Atomicity of the proposal, in the changeset frontmatter. When true, any conflicted change conflicts every change of the changeset and nothing is written: the batch applies wholly or the changeset is recorded as conflict. Sealed into proposal_sha, because atomicity is part of what was proposed. Absent or false keeps the partial-apply behavior.\n\n## NN Field Definition: version_origin\nconcept:: Change\ntype:: select\noptions:: [template, authored, edited, received]\ndescription:: produce_artifact only. How this version of an object\'s file came to be: rendered from a template, made on the fly by a step, edited by hand from the previous version, or received from outside. Sealed into proposal_sha.\n\n## NN Field Definition: basis\nconcept:: Change\ntype:: string\ndescription:: produce_artifact only. What the file was made from, a one-line JSON object unit -> sha256 of the value read. A unit is a field (model@element&field), a prose body (model@element&#body), a workspace file or the members of a collection (Concept?field=value). It is not evidence: it may name a live unit of an open model. A received version has none. Sealed into proposal_sha.\n\n## NN Field Definition: unmet\nconcept:: Change\ntype:: string\ndescription:: Execution fact: the conditions and notices a person passed with the reason in notes, as a JSON array. Written only on a state change that had any. Outside the seal.\n\n## NN Field Definition: run\nconcept:: Change\ntype:: string\ndescription:: Run context, in the changeset frontmatter: <run-id>@<step-slug> when the changeset was written inside a procedure step. Sealed into proposal_sha, because it is part of what was proposed. It is a frontmatter fact rather than evidence because an open run is not citable. A human gate verdict carries none and links to its step through that step\'s evidence.\n\n## NN Field Definition: codes\nconcept:: Change\ntype:: string\ndescription:: accept_warnings only. Bracketed list of provenance warning codes accepted for the target model (EVIDENCE_UNKNOWN, UNIT_WITHOUT_RECORD, MODEL_WITHOUT_FILE, EVIDENCE_SOURCE_CHANGED, EDITED_WITHOUT_RECORD). Sealed into proposal_sha.\n\n## NN Field Definition: change_ids\nconcept:: Change\ntype:: string\ndescription:: accept_warnings only. Optional bracketed list of change ids scoping the acceptance to diagnostics carrying one of those ids (only for change-level diagnostics such as EVIDENCE_UNKNOWN). Sealed into proposal_sha.\n\n## NN Field Definition: provenance_accepted\nconcept:: Change\ntype:: string\ndescription:: Execution fact stamped by the apply engine on an applied accept_warnings change: JSON object {model, codes, reviewer, accepted_at, change_ids?} recording the snapshot count of each accepted code at acceptance time. Outside the seal.\n\n# Changeset Blueprint\n\n## A level-2 blueprint defining the normative document model for graph mutations, proposals, reviews, and version transitions in cogNNitive\n\n## Philosophy\n\nEvery graph mutation in cogNNitive is represented as a structured changeset document. Rather than performing uncoordinated mutations or relying on informal agent chat transcript promotion, changesets serve as the single authoritative mutation and provenance medium. Changesets are sealed with a proposal hash, an integrity check verified before application that catches an accidental modification of the proposal between proposal and apply, and are recorded permanently to form the chain of provenance. The seal carries no key: anyone able to edit the file can recompute it, and it does not cover the execution facts. The seal is produced at intake when a proposer omits it (see Specification).\n\n## Objectives\n\n- Standardize graph mutation operations across models, elements, fields, and matrices.\n- Seal each proposal with a hash: an integrity check against accidental modification between proposal and apply, not an authentication of who wrote it.\n- Support atomic two-phase transactions with zero partial side-effects on validation failure.\n- The change is the only provenance: no field of a model carries a citation.\n- Enable structured human and agent review feedback as comment operations.\n\n## Specification\n\nA changeset document lives in the changes/ directory at the domain root with the filename pattern <prefix>_<author>_<stamp>_changes_NN.md. The prefix is the workspace_id for a changeset written by the MCP (propose_changeset, apply_change) and the model slug for a changeset exported by the console review.\n\nEach change is declared as an element of concept Change:\n- op: One of update_field, set_fields, add_element, remove_element, rename_element, rename_concept, update_matrix_cell, update_concept_text, update_concept_field, remove_matrix, add_matrix, comment, add_model, move_model, move_source, remove_model, extract_instance, freeze_slugs, bump_version, update_element_text, produce_artifact, repin_blueprint, rename_field, set_field_default, close_model, accept_warnings.\n- update_element_text: Replaces the prose body of an element (ElementNode.description), named to mirror update_concept_text. target is model@element; from is the current prose and to the new prose. notes never writes the prose body, and update_field on description is rejected with USE_UPDATE_ELEMENT_TEXT.\n- rename_element: Changes one element\'s display name. target is model@element (with concept when the name is ambiguous) and to is the new display name. The element\'s slug is immutable and is preserved, so every address that uses the slug keeps resolving after the rename; that is why renaming is not a way to change identity. The cascade is part of the same atomic change, never a follow-up: taxonomy parent/child labels, matrix row and column labels, `[[...]]` wikilinks in fields and prose, declared `reference` and `knowledge` field values, and `relationships[].target` are all rewritten on apply. A sibling with the same display name inside the same concept is rejected (D3). On a model whose slugs are not frozen yet, the mutation freezes them first, so the applied change leaves explicit `slug::` declarations behind.\n- produce_artifact: Records that an artifact was produced. target is a workspace-relative artifact path; evidence lists the units or sources consumed; author is the producing procedure. A regenerable view (the console HTML, the impact report family) needs no record.\n- move_source: Records that one source file moved, and performs the move. target is the previous workspace path, to is the new one, and it carries no element payload, no from and no base_hash. If target has no file on disk the change conflicts with MOVE_SOURCE_MISSING_FILE and no record is written, so a typo cannot manufacture a move. A destination that already exists is MOVE_SOURCE_DESTINATION_EXISTS. The applied change is the register: citation resolution follows it. A citation that still spells the previous path resolves at the new one (resolve_sources reports the current path and the previous one as movedFrom, and validation reports KU_SOURCE_MOVED naming the move instead of KU_DANGLING_FILE), and check_domain reports every document whose citations still carry the previous path. Recording a move never rewrites an applied changeset: the evidence_sha256 maps of sealed changesets stay historical, and no citation is edited on disk.- repin_blueprint: Moves a model\'s parent_spec (name and url) and its blueprint_version pin to a target bluepriNNt version. target is the bare model id, to is the target parent_spec.name, blueprint_url is the target url, and from is an optional precondition on the current parent_spec.name. It is the only supported way to repoint a model: patching frontmatter text is not a change and leaves no record. A stale from is MUTATION_FAILED.\n- rename_field: Renames one field key on every element of the model that carries it. target is the bare model id, from is the current field name, to is the new one, and concept optionally scopes the rename to one concept. It replaces text-level rewrites of a field a newer bluepriNNt renamed. Renaming a field no element carries is a successful no-op with a warning.\n- set_field_default: Populates a field introduced by the newer bluepriNNt on every element that lacks it, never overwriting an existing value. target is the bare model id, name is the field, to is the default value, and concept optionally scopes it. It is a successful no-op when every element already carries the field.\n- close_model: The closing event of a model. target is the bare model id; it sets `closed: true` in the model frontmatter, and the changeset that carries it records who closed the model and when. After it, every write to the model is refused with MODEL_CLOSED, in the same changeset too, and a second close_model is MODEL_CLOSED. A log that never ends is closed in segments.\n- accept_warnings: Records an explicit human or reviewer acceptance of existing provenance warnings on a model without mutating the model file (valid on open, archived, closed, and missing-file models). target is the bare model id, codes is a non-empty list of provenance warning codes, notes is the rationale, and change_ids optionally scopes change-level warnings to specific change ids. On apply, the engine stamps provenance_accepted with the live warning counts per code at acceptance time. Diagnostics matching an accepted code whose live count has not grown beyond the accepted count move to provenance.acknowledged; any growth beyond the accepted count invalidates that acceptance and surfaces the warnings again.\n- add_element: Creates an element with its concept, name and optional explicit slug, and optionally its initial fields in to: a one-line JSON object field -> serialized value, the shape set_fields uses (an empty or non-object to or a repeated key is INVALID_OPERATION; the key description is USE_UPDATE_ELEMENT_TEXT). Every value is validated like update_field validates it, and the element is written with its fields in the one change under its one evidence, all or nothing; an append-only instance is thus written once with its values. The change log records one unit per field (model@slug&field) whose origin is the add_element. There is no fields key. A field whose evidence differs is set afterwards by its own update_field change (no from, because the field does not exist yet). notes is rationale, never prose.\n- set_fields: Sets several fields of one element from one evidence in one change. target is model@element (no &field); to is a one-line JSON object whose keys are field names and whose values are the serialized field values update_field would write; from is optional and holds the expected current value of a subset of the keys of to (a key absent from from has no precondition). It is all or nothing: a failed from or base_hash precondition conflicts the whole change and writes no field. An empty or non-object to, a repeated key, or a from key that to does not set is INVALID_OPERATION; the key description is USE_UPDATE_ELEMENT_TEXT. to and from are sealed as written. The change log records one unit per field (model@slug&field), each with the same history hop, evidence and position. update_field stays for a single field or for fields whose evidence differs.\n- target: Canonical target address identifying the model, element, field, matrix, row, or column.\n- from: Precondition value that must match the live model state.\n- to: Proposed value.\n- add_model: Creates a new Level-3 kNNowledge document. target is the new model id; blueprint_name and blueprint_url are required; name (title) and knowledge_version are optional. It carries no from, to or base_hash and no element payload: initial elements are add_element changes that follow it in the same changeset. With concept it instantiates a distributed concept: target is then the instance\'s hierarchical id (container chain plus slug), the file is written at the concept\'s declared placement path, and the skeleton carries the instance root element (## NN &lt;Concept&gt;: &lt;name&gt; plus slug:: &lt;slug&gt;).\n- move_model: Renames or relocates an instance model, which changes its id and the ids of every descendant instance. target is the old instance model id and to is the new one (same concept). The instance root folder, the file stem and the root slug:: move together inside the same atomic persistence; only the moved model is bumped, and only when its body changed. Recorded targets are never rewritten: the fold carries them forward. Every typed reference to the old id must be retargeted by an update_field in the same changeset, or the move is rejected with MOVE_LEAVES_DANGLING_REFERENCES. A compact model is MOVE_REQUIRES_INSTANCE; an occupied id is MODEL_EXISTS; a missing container is CONTAINER_MISSING.\n- remove_model: Removes one instance model as a recorded change. target is the instance model id and the change carries nothing else: it is a sealed, reviewable change, not an unrecorded filesystem delete, and no copy is kept outside changes/. Applying it deletes the model file inside the same atomic persistence and writes the change\'s execution facts, so the removal is reversible from the model\'s earlier changes and git history; the model\'s units leave the fold and the id becomes a terminal state for MODEL_WITHOUT_FILE instead of a reported loss. A compact model is REMOVE_REQUIRES_INSTANCE; a model whose folder still holds another model is REMOVE_MODEL_HAS_DESCENDANTS (remove the children first); every typed reference to the id or a descendant must be retargeted by an update_field in the same changeset, or the removal is rejected with REMOVE_LEAVES_DANGLING_REFERENCES. An address to a removed id is REF_MODEL_NOT_FOUND, naming the changeset that recorded the removal. A removal records no version transition: a removed model has no next version.\n- freeze_slugs: Writes an explicit slug for every element of the model that lacks one. target is the bare model id; it carries no other payload.\n- extract_instance: Migrates a compact element into its own distributed instance model. target is the source element address (compact model id plus the element slug), to is the instance id it becomes (which must end in that slug), and blueprint_name with blueprint_url name the bluepriNNt that declares the concept distributed. The extracted element becomes the instance root, its descendants move with it, and both models are bumped. The change records the moved slug set as an execution fact (extracted_slugs), so the fold re-keys the units to the new id and no unit fires UNIT_WITHOUT_RECORD. A concept the bluepriNNt does not distribute is EXTRACT_NOT_DISTRIBUTED; an instance model is EXTRACT_REQUIRES_COMPACT; an existing instance or an occupied destination folder is a conflict, and every extraction of the same source then conflicts as DEPENDS_ON_CONFLICTED_CHANGE: the migration is all or nothing. Use remove_element to drop a duplicate, never extract_instance.\n- bump_version: Raises the model knowledge_version by the level named in to (patch, minor or major). target is the bare model id. The apply engine bumps each touched model exactly once: a changeset that carries bump_version applies that level instead of the default patch bump, never both. The unversioned lineage record cannot be bumped.\n- add_matrix: Adds a new matrix table to a Level-3 model. target is model@matrix:&lt;name&gt;; name is the matrix name, concept is the row-axis concept and to is the column-axis concept. seed ({columns, rows}) supplies the header elements; when omitted they default to the axis concepts\' own elements. Every seeded cell starts empty, ready for update_matrix_cell, and records no cell unit. seed is sealed and is refused on any other op. It is refused on a Level-2 bluepriNNt (declare a Matrix Definition element there instead), and rejected when the matrix already exists.\n- base_hash: Optional precondition on the target element content; a mismatch is a conflict.\n- evidence: Mandatory. One citation, a bracketed list of citations, or the literal token decision / unknown (the keywords only ever alone); written by the proposer and sealed with the proposal. The change is the only provenance of the mutation.\n\n#### Origins of a value\n\nEvidence always points outside the living knowledge graph: every value of a model ends in one of these origins.\n\n| Origin | How the change records it |\n|---|---|\n| A person\'s decision | `evidence:: decision` in a changeset with `author_kind: human` |\n| An AI agent\'s decision or proposal | `evidence:: decision` in a changeset with `author_kind: agent`; the proposed changeset is the proposal |\n| A conversation | a citation of the transcript, `conversations/<file>.md@## <heading>` |\n| An external document | a citation of the source, `sources/<path>@<unit>` |\n| A run of a procedure | a citation of the closed run, `<run id>@<event>` (the `runs` bluepriNNt) |\n| A computed value | a citation of the closed run that computed it: the computation is a run whose events record each input read (address, value, version) and the result |\n| Not known | `evidence:: unknown` |\n\nA model is cited by its id (`<model id>@<element>`), never by its file path, and only once it is closed by `close_model`: a closed model is a frozen record, so it is a source, while an open model is knowledge still changing. Citing an open model is CITATION_NOT_CLOSED; the engine stamps the closed model file\'s sha256 in evidence_sha256 like any source.\n- Execution annotations (status, resolution, resolved_slug, applied_at, batch) and the execution facts (resolved_target, evidence_sha256) record the outcome of applying the change. Every change has an applied_at (UTC), status, author and batch. The batch-wide facts are written once, in the changeset frontmatter (applied_at, batch, status, and evidence_sha256 as a map from each cited path to its sha256), and every change inherits them: a change carries a fact only when its value differs (status when it differs from the changeset status, author when it differs from the frontmatter author, resolution only when the change did not apply, resolved_target only when it differs from target, evidence_sha256 only for a cited path the map does not carry; applied_at and batch never). The change log resolves each fact as the change\'s own value, else the changeset\'s, so a changeset whose changes carry every fact themselves resolves the same way. The change chain, ordered by (applied_at, changeset stamp, filename, document index), is a unit\'s history.\n\nChangeset status is one of proposed, applied, partially_applied, rejected, conflict. A changeset is rejected when the proposal itself is invalid (a failed validation or an unresolved citation): the status and the reason (resolution) are persisted and the changeset is never re-applied. A conflict is a failed precondition of the live model and may be fixed and retried.\n\nA changeset MAY declare `run` in its frontmatter as `<run-id>@<step-slug>`, naming the procedure step that wrote it. It is sealed into `proposal_sha` and is a frontmatter fact rather than `evidence`, because an open run is not citable: "what did this step produce" is the set of applied changes carrying that `run`, and "which run produced this element" is the `run` of the element\'s origin change. A human `review_gate` carries no run context and links to its step through that step\'s evidence.\n\nA changeset MAY declare `atomic: true` in its frontmatter. An atomic changeset is all or nothing: when any change conflicts \u2014 a failed `from` or `base_hash`, a missing target, a stale target, a reference conflict \u2014 every change of the changeset is conflicted, nothing is written, and the changeset is recorded as `conflict` with reason `ATOMIC_CHANGESET_CONFLICT`, which names the original failure. An atomic changeset whose changes all apply is `applied`. The declaration is sealed into `proposal_sha`: a changeset sealed as non-atomic cannot be turned into an all-or-nothing one after the fact without breaking the seal. Absent or `false`, the changeset keeps the partial-apply behavior described above.\n\nA changeset MAY be authored by hand (for example a large agent-generated batch) and applied by path with `apply_change`; it does not require a pre-computed `proposal_sha`. When the seal is omitted the runtime computes it at intake; a present but non-matching value means the proposal was modified after it was sealed and is rejected (`PROPOSAL_TAMPERED`), so a hand-authored changeset MUST either omit the seal or carry the exact hash. The document-level `proposal_sha` is therefore optional in the template below.\n\n## Template\n\n### Level 3 Changeset Template\n\n```markdown\n---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"\nblueprint_version: "V_0-14-0"\nstatus: proposed\nproposal_sha: "<64-character-sha256-hex>"\ntitle: "<Changeset Title>"\nauthor: "<Author>"\n---\n\n# NN index\n\n* [[Change]]\n\n# NN Change\n\n## NN Change: change-1\nop:: update_field\ntarget:: model@element&field\nfrom:: "old_value"\nto:: "new_value"\nevidence:: sources/import/<file>@## <Heading>\n```\n\n## Examples\n\n### Field Update and Review Comment\n\n```markdown\n## NN Change: c-01\nop:: update_field\ntarget:: strategy@vision&statement\nfrom:: "Initial draft"\nto:: "Accelerate renewable adoption"\nauthor:: agent-1\nnotes:: Align with 2026 sustainability roadmap\n\n## NN Change: c-02\nop:: comment\ntarget:: strategy@vision&statement\nauthor:: reviewer-human\nnotes:: Verified alignment with executive briefing\n```\n';
var DOMAINN_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/domaiNN/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-6-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\ntitle: "DomaiNN Blueprint"\nblueprint_name: "domaiNN"\nblueprint_version: "V_0-5-3"\nrelationship_types:\n  hierarchy:\n    enabled: true\n    via: "index block"\n  evaluable_matrix:\n    enabled: true\n  graph_edge:\n    enabled: false\n  sequence:\n    enabled: false\n---\n\n# NN index\n\n* [[domaiNN]]\n* [[kNNowledge]]\n* [[bluepriNNts]]\n\n# NN Concept Definition\n\n## NN Concept Definition: domaiNN\nicon:: layout-dashboard\ntype:: text\ncolor:: grey\nweight:: 100\n\n## NN Concept Definition: kNNowledge\nicon:: file-symlink\ntype:: knowledge\ncolor:: purple\nweight:: 95\n\n## NN Concept Definition: bluepriNNts\nicon:: copy\ntype:: knowledge\ncolor:: grey\nweight:: 90\n\n# NN Field Definition\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\ndescription:: Open vocabulary ad-hoc tags and classification labels (e.g. verified).\n\n<!-- domaiNN fields: container conventions -->\n\n## NN Field Definition: name\nconcept:: domaiNN\ntype:: string\ndescription:: Display name or title of the domaiNN.\n\n## NN Field Definition: knowledge_dir\nconcept:: domaiNN\ntype:: string\ndescription:: Base relative path for kNNowledge documents in the domaiNN (default: kNNowledge/).\n\n## NN Field Definition: blueprints_dir\nconcept:: domaiNN\ntype:: string\ndescription:: Base relative path for local bluepriNNts in the domaiNN (default: specs/bluepriNNts/).\n\n<!-- kNNowledge fields: inventory + lineage -->\n\n## NN Field Definition: path\nconcept:: kNNowledge\ntype:: knowledge\ndescription:: domaiNN-relative path to the referenced kNNowledge document.\n\n## NN Field Definition: blueprint\nconcept:: kNNowledge\ntype:: string\ndescription:: The level-2 bluepriNNt the referenced kNNowledge document conforms to.\n\n## NN Field Definition: status\nconcept:: kNNowledge\ntype:: select\noptions:: [draft, active, archived]\ndescription:: Lifecycle status of the kNNowledge document within this domaiNN.\n\n## NN Field Definition: author\nconcept:: kNNowledge\ntype:: string\ndescription:: Author or owner of the kNNowledge document within this domaiNN.\n\n<!-- bluepriNNts fields: local blueprint inventory -->\n\n## NN Field Definition: path\nconcept:: bluepriNNts\ntype:: knowledge\ndescription:: domaiNN-relative path to a local bluepriNNt spec (spec_NN.md).\n\n## NN Field Definition: category\nconcept:: bluepriNNts\ntype:: string\ndescription:: Domain classification or strategic focus of the local bluepriNNt.\n\n# DomaiNN Blueprint\n\n## A level-2 blueprint for a domaiNN root \u2014 linking kNNowledge documents, local bluepriNNts, and taxonomy tags\n\n## Philosophy\n\nA domaiNN is the container for a body of kNNowledge. It is itself a kNNowledge document, so a domaiNN can nest inside another domaiNN without a special case:\n* **domaiNN** sets directory conventions and the entry point (`domaiNN_NN.md`).\n* **kNNowledge** links to the Level-3 documents with metadata and blueprint binding.\n* **bluepriNNts** catalogs local bluepriNNt packages.\n\n## Objectives\n\n- Define the domaiNN root as an ordinary Level-3 kNNowledge document governed by this blueprint.\n- Standardize the directory layout: `kNNowledge/` for knowledge and `specs/bluepriNNts/` for local bluepriNNts.\n- Make every domaiNN resolvable offline through the parent chain (`domaiNN` \u2192 iNNfo V_0-6-0 \u2192 defiNNition).\n\n## Specification\n\n### Concepts\n\n| Concept | Type | Purpose |\n|---|---|---|\n| **domaiNN** | text | Prose description, entry point, and directory conventions of the container |\n| **kNNowledge** | knowledge | kNNowledge documents in the domaiNN with metadata and blueprint binding |\n| **bluepriNNts** | knowledge | Local bluepriNNt specs the domaiNN references (path + category) |\n\n### Fields\n\n| Concept | Field | Type | Purpose |\n|---|---|---|---|\n| `*` | `tags` | select (multiple) | Open vocabulary ad-hoc tags and classification labels (e.g. `verified`) |\n| domaiNN | `name` | string | Display name or title of the domaiNN |\n| domaiNN | `knowledge_dir` | string | Base relative path for kNNowledge documents |\n| domaiNN | `blueprints_dir` | string | Base relative path for local bluepriNNts |\n| kNNowledge | `path` | knowledge | domaiNN-relative path to referenced document |\n| kNNowledge | `blueprint` | string | Level-2 bluepriNNt name |\n| kNNowledge | `status` | select | draft, active, archived |\n| kNNowledge | `author` | string | Author or owner |\n| bluepriNNts | `path` | knowledge | domaiNN-relative path to local spec |\n| bluepriNNts | `category` | string | Strategic focus of local bluepriNNt |\n\n### Directory Conventions\n\n| Key | Default | Meaning |\n|---|---|---|\n| `knowledge_dir` | `kNNowledge/` | Base path for Level-3 kNNowledge documents |\n| `blueprints_dir` | `specs/bluepriNNts/` | Base path for local bluepriNNt packages |\n\nThe entry point of a domaiNN is a root document named exactly `domaiNN_NN.md`. Legacy entrypoint names (`workspace*.md`, `*_base_NN.md`) are detected as legacy and are never loaded by current tooling.\n\n## Template\n\n### Level 3 kNNowledge Template (Lightweight)\n\n```yaml\n---\nlevel: 3\nparent_spec:\n  name: "domaiNN"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/domaiNN/spec_NN.md"\nknowledge_version: "V_0-1-0"\ntitle: "<DomaiNN Name>"\n---\n\n# NN domaiNN\n\nDescription of the domaiNN: its purpose, scope, and conventions.\n\n# NN kNNowledge\n\n## NN kNNowledge: Core Knowledge\npath:: kNNowledge/core_business_NN.md\nblueprint:: business\nstatus:: active\nauthor:: Lead Architect\ntags:: [verified]\n```\n\n## Examples\n\nA domaiNN that links one business kNNowledge document uses two concepts: `domaiNN` for the container and `kNNowledge` for the linked document. No other structure is required.\n';
var BLANK_SPEC_CONTENT = '---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/blank/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-6-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\nblueprint_version: "V_0-4-4"\ntitle: "Blank Blueprint"\nrelationship_types:\n  hierarchy:\n    enabled: true\n    via: "index block"\n  evaluable_matrix:\n    enabled: false\n  graph_edge:\n    enabled: false\n  sequence:\n    enabled: false\n---\n\n# NN index\n\n* [[Content]]\n\n# NN Concept Definition\n\n## NN Concept Definition: Content\nicon:: file-text\ntype:: text\ncolor:: blue\nweight:: 100\n\n# NN Field Definition\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\ndescription:: Open vocabulary ad-hoc tags and classification labels.\n\n## NN Field Definition: summary\nconcept:: Content\ntype:: string\ndescription:: Free-form one-line summary or label for the content block.\n\n# NN Matrix Definition\n\n# Blank Blueprint\n\n## A minimal starting point for defining new concepts and fields from scratch\n\n## Philosophy\n\nThe Blank Blueprint is the empty canvas of the iNNfo ecosystem. Where domain blueprints ship pre-built domain concepts, the Blank Blueprint declares a single minimal `Content` concept and leaves every other Concept, Field, and Matrix Definition to the model author. Use it to model a domain that has no dedicated blueprint yet, or to bootstrap a custom specialization without inheriting unrelated structure.\n\nBy design it keeps model creation unopinionated: you add `# NN Concept Definition`, `# NN Field Definition`, and `# NN Matrix Definition` elements to this page to shape your own schema, then author Level 3 models against them.\n\n## Objectives\n\n- Provide a minimal, valid Level 2 blueprint that can be used as `parent_spec` for any new or exploratory model.\n- Avoid forcing any domain vocabulary onto the model author.\n- Keep the body valid against the `iNNfo_V_0-6-0` meta-blueprint (the root primitives instantiated in the body, no `concepts:`/`fields:` frontmatter).\n- Serve as the starting point for authoring a specialization that still follows iNNfo conventions.\n\n## Specification\n\n### Concepts\n\n| Concept | Type | Purpose |\n|---|---|---|\n| **Content** | `text` | A single free-form container for notes, prose, or unstructured content |\n\nThe `Content` concept exists so the blueprint has a non-empty, resolvable `# NN index` and a place for the model author to put opening content. Additional Concepts are added by the author through `# NN Concept Definition` elements.\n\n### Fields\n\n| Field | Concept | Type | Purpose |\n|---|---|---|---|\n| `tags` | `*` | `select` (multiple) | Open vocabulary ad-hoc tags and classification labels |\n| `summary` | Content | `string` | Free-form one-line summary or label for the content block |\n\n### Matrices\n\nNone by default. Add `# NN Matrix Definition` elements as your schema grows.\n\n### Relationship Types\n\n| Type | Enabled | Representation |\n|---|---|---|\n| Hierarchy | \u2705 | index block (wikilinks) |\n| Evaluable matrix | \u274C | Not applicable by default |\n| Graph edge | \u274C | Not applicable |\n| Sequence | \u274C | Not applicable |\n\n## Template\n\n### Level 3 Model Template (Lightweight)\n\nTo create a blank model, create a level 3 FILE mode document with:\n\n```yaml\n---\nlevel: 3\nparent_spec:\n  name: "blank"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/blank/spec_NN.md"\nknowledge_version: "V_x-y-z"\ntitle: "<Your Model Name>"\n---\n\n# NN index\n* [[Content]]\n\n# NN Content\nYour opening content here.\n```\n\nThe application will resolve the `parent` URL, download this blueprint, and use its Concept, Field, Marker, and Matrix Definitions to validate and render your model. To model a richer domain, extend the blueprint (or create a specialization) with additional `# NN Concept Definition` and `# NN Field Definition` elements following the `iNNfo_V_0-6-0` meta-blueprint.\n\n## Examples\n\n### Canonical Sample\n\nThe Blank Blueprint intentionally ships without a domain sample, because a blank model is defined entirely by its author. For a guided example of a fully populated blueprint, see the Procedures blueprint (`specs/bluepriNNts/procedures/`).\n\n### Parent Chain\n\n```yaml\n# This blueprint\'s parent:\nparent_spec:\n  name: "iNNfo_V_0-6-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\n```\n\nModels targeting this blueprint set:\n\n```yaml\nparent_spec:\n  name: "blank"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/blank/spec_NN.md"\n```\n\n# Concept Guidance Documentation\n\n## Content\n\n### Summary\nA free-form container for the model author\'s opening content, notes, or prose.\n\n### Description\nThe `Content` concept is the only concept the Blank Blueprint declares. It is a single-instance `text` block where you can place an introduction, a summary, or unstructured notes before you define your own purposeful Concepts and Fields. Extend the blueprint as needed to model your domain.\n';
var INNFO_V_0_6_0_SPEC_CONTENT = '---\nspec_version: "V_0-6-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "iNNfo Meta-bluepriNNt Specification"\ndescription: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."\nauthor: "innV0 Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \u2014 a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# iNNfo Meta-bluepriNNt Specification\n\n## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt\n\n## Philosophy\n\niNNfo is designed around five principles:\n\n1. **Rich specs, lean models**: Specification documents (levels 0\u20132) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.\n2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.\n3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives \u2014 `Concept Definition`, `Field Definition`, and `Matrix Definition` \u2014 as ordinary elements in their body. There is no separate declaration format.\n4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system \u2014 hierarchy, evaluable matrices, graph edges, and sequences.\n5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.\n\n## Objectives\n\n- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.\n- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.\n- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).\n- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).\n- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).\n- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).\n- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.\n- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.\n- Maintain full human readability and Git-diffability.\n- Ensure that kNNowledge files are lightweight and never duplicate specification content.\n\n## Unified Syntax\n\niNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.\n\n| Construct | Syntax | Example |\n|---|---|---|\n| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |\n| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |\n| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3\u2013H6) | `### NN Layer: Title` |\n| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |\n| Property | `key:: value` (consecutive lines) | `importance:: high` |\n\nA **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.\n\nAn **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).\n\n### Hierarchical Element Headings (Level-3 Documents)\n\nLevel-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.\n\n- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt\'s `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).\n- **Parent Identity**: The child element receives `parentSlug` referencing the parent element\'s slug.\n- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child\'s heading.\n- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.\n\nAn **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.\n\nA **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.\n\n```markdown\n# NN Stakeholders\n\n## NN Stakeholders: Customer\nslug:: customer\nimportance:: high\nneeds:: [speed, accuracy]\nCustomer description text follows the properties.\n```\n\nProperty values follow a small value grammar:\n\n- Plain text \u2014 `relationship_model:: Dedicated`\n- Quoted text \u2014 `brand_name:: "Acme Inc."`\n- Numbers \u2014 `weight:: 90`\n- Booleans \u2014 `published:: true`\n- Inline arrays \u2014 `options:: [Ideation, MVP, Validation]`\n- Inline objects (JSON) \u2014 `config:: {"a": 1}`\n\nThere is exactly ONE syntax. Older documents that use the legacy `_NN` markers or\nfenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.\n\n## Universal Addressing Grammar\n\nSource references and citations support semantic addressing across documents without relying on fragile headings or filesystem extensions:\n\n| Target | Grammar Syntax | Resolves To |\n|---|---|---|\n| Entire Model | `model_slug` | Model document root |\n| Element | `model_slug@element-slug` | Specific element instance |\n| Element Field | `model_slug@element-slug&field_name` | Value of an element field |\n| Matrix | `model_slug@matrix-slug` | Specific matrix definition/table |\n| Matrix Cell | `model_slug@matrix-slug&row-slug&col-slug` | Specific cell at row \xD7 col |\n| Heading (Legacy) | `doc.md@## Heading` or `doc.md#heading` | Headings/sections fallback |\n\nWithin the same model or domain, references (`[[target]]`) resolve with the following 3-tier precedence:\n1. Exact element slug match (`element.slug`).\n2. Exact display name match (legacy fallback).\n3. Normalized display name match (case and punctuation insensitive fallback).\n\nIf a display name reference matches multiple elements belonging to different concepts, the reference is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`). Authors MUST qualify the reference or use the element\'s unique `slug`.\n\n## Root Primitives (Metaplantilla Nivel 1)\n\nA level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.\n\n| Primitive | Reserved Concept | Purpose | Instantiation |\n|---|---|---|---|\n| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |\n| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |\n| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |\n\n### Concept Definition\n\nDeclares a Concept. The Element name is the Concept name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `type` | `text` \\| `category` \\| `weight` \\| `list` \\| `steps` \\| `sequence` \\| `knowledge` \\| `model` | Representation of the Concept (required) |\n| `icon` | string | Lucide icon identifier |\n| `color` | string | Theme color |\n| `weight` | number | Display priority (higher = more prominent) |\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Stakeholders\nslug:: stakeholders\nicon:: users\ntype:: weight\ncolor:: blue\nweight:: 80\n```\n\n### Field Definition\n\nDeclares a typed Field of a Concept. The Element name is the Field name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |\n| `type` | `string` \\| `number` \\| `boolean` \\| `select` \\| `reference` \\| `markdown_inline` \\| `markdown_file` \\| `image` \\| `file` \\| `video` \\| `audio` \\| `url` \\| `knowledge` \\| `model` \\| `address` \\| `citation` | Field type (required) |\n| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Field interaction widget |\n| `widget_config` | object | Widget configuration parameters (JSON object) |\n| `options` | array | Allowed values for `select` fields |\n| `target_concepts` | array | Target concepts for `reference` fields |\n| `description` | string | Human-readable explanation |\n| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |\n\n```markdown\n# NN Field Definition\n\n## NN Field Definition: status\nconcept:: Stakeholders\ntype:: select\noptions:: [Ideation, MVP, Validation]\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\n```\n\n**Reference Fields (`type:: reference`).** Property values for fields declared with `type:: reference` MUST be formatted using WikiLink syntax `[[Target Element]]` (e.g. `location:: [[Sal\xF3n-Comedor]]`). Bare string values without WikiLink delimiters are not parsed as active element-to-element graph references.\n\n**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document\'s `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges \u2014 a diamond is not a cycle.\n\n**Citation Fields (`type:: citation`).** A Field declared `type:: citation` is RESERVED for the changes collection: the ONE allowed citation is `changes.evidence`, the provenance of an applied change. A kNNowledge document MUST NOT declare its own citation Field, and MUST NOT write the reserved `sources::`/`source::` property: a unit declares no provenance of its own, because its history, origin and drift are derived from the applied changes. The fields `type` may take are otherwise unchanged; `address` remains valid everywhere.\n\n**Reserved `sources::`.** `sources::` (and its singular `source::`) is reserved and banned on L3. A kNNowledge document that carries it is INVALID (`SOURCES_FIELD_BANNED`); a document that declares a `type:: citation` field is INVALID (`CITATION_FIELD_BANNED`). Evidence lives in the change that set the value, never in the model.\n\n**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.\n\n**Qualified Cross-Knowledge References.** A `reference` or `knowledge` Field MAY target an Element in another kNNowledge document in the same domaiNN using the qualified form `[[Document Title :: Element Name]]` or `[[model_slug@element-slug]]`.\n\n### Matrix Definition\n\nDeclares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `source` | string | Source Concept (rows) \u2014 required |\n| `target` | string | Target Concept or reserved pseudo-Concept (columns) \u2014 required |\n| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Cell interaction widget |\n| `widget_config` | object | Widget-specific configuration \u2014 see Widget Configuration |\n| `description` | string | Human-readable explanation |\n\n```markdown\n# NN Matrix Definition\n\n## NN Matrix Definition: problems-value propositions matrix\nslug:: problems-value-propositions\nsource:: Problems\ntarget:: Value propositions\nwidget:: set\nvalues:: [Max, Very High, High]\n```\n\n### Widget Configuration\n\n`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell\ninteraction widget. It MUST be valid JSON on a single line.\n\n| Widget | Key | Type | Default | Description |\n|---|---|---|---|---|\n| `scale` | `min` | number | `0` | Minimum numeric score |\n| | `max` | number | `100` | Maximum numeric score |\n| | `step` | number | `1` | Step increment |\n| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |\n| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |\n| `cycle` | (none) | | | Cycle through values in order |\n| `boolean` | `true_label` | string | `"X"` | Display text when true |\n| | `false_label` | string | `"-"` | Display text when false |\n| `text` | `max_length` | number | `200` | Character limit for cell input |\n\n### Free Matrices\n\nAn evaluable relationship between two domain Concepts (e.g. `Problems` \xD7 `Value propositions`).\n\n```markdown\n# NN matrices: problems-value propositions matrix\n\n| Problems | Solution A | Solution B |\n|---|---|---|\n| High latency | Max | High |\n| Data loss | Max | Very High |\n```\n\n### Relationship Types Block (Frontmatter)\n\nLevel-2 bluepriNNts MAY declare custom graph edge types in frontmatter under\n`relationship_types:`. A relationship type defines a typed directed connection\nbetween elements.\n\n```yaml\n---\nrelationship_types:\n  depends_on:\n    directed: true\n    label: "Depends on"\n    inverse: "Required by"\n    color: "#e06c75"\n    style: "dashed"\n  influences:\n    directed: true\n    label: "Influences"\n    color: "#61afef"\n    style: "solid"\n---\n```\n\nGraph edges are written in the kNNowledge document\'s element section using `->` syntax:\n\n```markdown\n## NN Work: Deploy\ndepends_on -> [[Build]]\ninfluences -> [[Monitoring]]\n```\n\n### Custom Guidance Headings in BluepriNNts\n\nLevel-2 bluepriNNts MAY include prose documentation sections after the schema definitions.\nThese sections provide human-readable guidance for authors and AI assistants filling out\nkNNowledge documents based on the bluepriNNt.\n\nTo prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use\nregular Markdown headings (without the `NN` token) for guidance sections:\n\n```markdown\n# Concept Guidance Documentation\n\n## Stakeholders\n### Summary\nStakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.\n\n### Identification Strategy\n1. Identify direct users who interact with the system daily.\n2. Identify decision makers who approve funding and strategy.\n3. Identify external parties subject to compliance or regulation.\n\n### Fields Reference\n- `importance`: Relative business impact (high, medium, low).\n- `needs`: Bulleted list of explicit operational requirements.\n```\n\n- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).\n- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).\n\n## Level 2 BluepriNNt Structure\n\nA level 2 bluepriNNt MUST follow this structure:\n\nFrontmatter:\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-5-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\ntitle: "<BluepriNNt Title>"\nblueprint_name: "<blueprint-name>"\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \u2014 additive schema composition\n  - name: "<blueprint>"\n    url: "<immutable-URL>"\nrelationship_types:              # OPTIONAL \u2014 custom graph edges\n  ...\n---\n```\n\n### Schema Composition (`includes`)\n\nA level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to\npeer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into\nthe including bluepriNNt additively.\n\n#### Collision Rules\n\nWhen two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a\nDefinition with the same name:\n\n1. If their canonical forms are **identical**, the collision is resolved cleanly: they\n   carry a shared Definition and still compose.\n2. If their canonical forms **differ**, it is a validation ERROR that MUST name\n   both source documents and the Definition.\n\nThe **canonical form** of a Definition is its parsed body with: property order\nnormalized, surrounding whitespace in values trimmed, and set-like arrays\n(`options`, `target_concepts`) treated as order-insensitive. Every\nactual value \u2014 `type`, `source`, `target`, `values`, `weight`,\n`description`, a Concept\'s Field set, etc. \u2014 is significant. This rule applies\nacross the whole `includes` graph (transitively, depth-first, left to right); the\n`includes` cycle check is unaffected (a diamond is not a cycle).\n\nBody:\n\n```markdown\n> [!NOTE]\n> This is an **iNNfo document**...\n\n# NN index\n* [[...]]  (the blueprint\'s root concepts)\n\n# NN Concept Definition\n## NN Concept Definition: <Concept>\nslug:: <concept-slug>\nicon:: <icon>\ntype:: <type>\ncolor:: <color>\nweight:: <n>\n\n# NN Field Definition\n## NN Field Definition: <Field>\nslug:: <field-slug>\nconcept:: <Concept>\ntype:: <type>\noptions:: [...]\ntarget_concepts:: [...]\n\n# NN Matrix Definition\n## NN Matrix Definition: <Matrix>\nslug:: <matrix-slug>\nsource:: <Concept>\ntarget:: <Concept>\nvalues:: [..]\nwidget:: set\n\n# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)\n# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)\n```\n\n## Level 3 kNNowledge Structure (Lightweight)\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"\nmodel_slug: "<model-slug>"\nworkspace_id: "<workspace-id>"\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n\n> [!NOTE]\n> ...\n# NN index\n...\n# NN Concept\ntags:: [inherited-tag]\n\n## NN Concept: Element\nslug:: <element-slug>\nkey:: value\n...\n```\n\n## DomaiNN Structure\n\nAn iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a\n`domaiNN_NN.md` (or root index) file at the DomaiNN root.\n\nStandard directory conventions:\n- `knowledge_dir`: `kNNowledge/`\n- `blueprints_dir`: `specs/bluepriNNts/`\n\n## Immutable Versioning Policy\n\n- **Published specs are frozen.** Once a specification version is released, its file is\n  never modified. Corrections or improvements require a new spec version.\n- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document\n  adapted to the new version.\n- **Parent chain resolution** always resolves to the version the document was authored\n  against.\n\n## Removed Constructs\n\nThe following are NOT part of iNNfo:\n\n- **FOLDER mode / `_F` markers** \u2014 documents are single files using `NN` markers only.\n- **Hierarchy matrices** \u2014 hierarchy is expressed only through the index block.\n- **`_FORMAT.md` filenames** \u2014 the canonical suffix is `_NN.md`.\n- **`* _NN` element bullets and fenced ```yaml property blocks** \u2014 replaced by the\n  unified `## NN` headings and `key:: value` properties.\n- **Marker Definition and item-markers matrix** \u2014 replaced by typed Field Definitions and concept-level values.\n\n## Metaschema (Self-Description)\n\nThe root primitives are described by the prose tables above **and** expressed\nmechanically, in iNNfo\'s own syntax, by the metaschema below. An application MUST\nbe able to validate any level-2 bluepriNNt by resolving this metaschema and checking\nthe bluepriNNt\'s `\u2026 Definition` elements against it.\n\n### The Metaschema\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Concept Definition\ntype:: list\n\n## NN Concept Definition: Field Definition\ntype:: list\n\n## NN Concept Definition: Matrix Definition\ntype:: list\n\n# NN Field Definition\n\n## NN Field Definition: type\nconcept:: Concept Definition\ntype:: select\noptions:: [text, category, weight, list, steps, sequence, knowledge, model]\ndescription:: Representation of the Concept (required).\n\n## NN Field Definition: icon\nconcept:: Concept Definition\ntype:: string\ndescription:: Lucide icon identifier.\n\n## NN Field Definition: color\nconcept:: Concept Definition\ntype:: string\ndescription:: Theme color.\n\n## NN Field Definition: weight\nconcept:: Concept Definition\ntype:: string\ndescription:: Display priority (higher = more prominent).\n\n## NN Field Definition: concept\nconcept:: Field Definition\ntype:: string\ndescription:: Name of the owning Concept Definition, list of concepts, or * (required).\n\n## NN Field Definition: type\nconcept:: Field Definition\ntype:: select\noptions:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]\ndescription:: Field type (required).\n\n## NN Field Definition: multiple\nconcept:: Field Definition\ntype:: boolean\ndescription:: Multi-valued field flag (allowed only on select fields).\n\n## NN Field Definition: widget\nconcept:: Field Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Field interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Field Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: options\nconcept:: Field Definition\ntype:: string\ndescription:: Allowed values for select fields (inline array).\n\n## NN Field Definition: target_concepts\nconcept:: Field Definition\ntype:: string\ndescription:: Target concepts for reference fields (inline array).\n\n## NN Field Definition: target_blueprint\nconcept:: Field Definition\ntype:: string\ndescription:: Required blueprint name or URL for fields of type knowledge or model.\n\n## NN Field Definition: description\nconcept:: Field Definition\ntype:: string\ndescription:: Human-readable explanation.\n\n## NN Field Definition: source\nconcept:: Matrix Definition\ntype:: string\ndescription:: Source Concept (rows) \u2014 required.\n\n## NN Field Definition: target\nconcept:: Matrix Definition\ntype:: string\ndescription:: Target Concept or reserved pseudo-Concept (columns) \u2014 required.\n\n## NN Field Definition: values\nconcept:: Matrix Definition\ntype:: string\ndescription:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.\n\n## NN Field Definition: widget\nconcept:: Matrix Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Cell interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Matrix Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: description\nconcept:: Matrix Definition\ntype:: string\ndescription:: Human-readable explanation.\n```\n\n### Bootstrap Axiom\n\nThe metaschema is written in the very syntax it constrains. Its own conformance is\nthe single irreducible axiom of the system: an application **asserts** \u2014 it does\nnot derive \u2014 that the metaschema\'s `Field Definition` elements are valid\n`Field Definition` instances. Every other conformance check in the ecosystem\n(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF\nbeing defined in MOF and `Ecore.ecore` describing Ecore.\n\n## Self-Description\n\nThis document (`iNNfo_V_0-5-0_NN.md`) is itself a level 1 specification following\ndefiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines\nthe root primitives \u2014 plus the mechanical metaschema above \u2014 that every\nlevel-2 bluepriNNt instantiates.\n';
var INNFO_V_0_7_0_SPEC_CONTENT = '---\nspec_version: "V_0-7-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-7-0_NN.md"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "iNNfo Meta-bluepriNNt Specification"\ndescription: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, per-concept storage declaration (compact or distributed), the unified address grammar, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."\nauthor: "innV0 Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \u2014 a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# iNNfo Meta-bluepriNNt Specification\n\n## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt\n\n## Philosophy\n\niNNfo is designed around five principles:\n\n1. **Rich specs, lean models**: Specification documents (levels 0\u20132) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.\n2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.\n3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives \u2014 `Concept Definition`, `Field Definition`, and `Matrix Definition` \u2014 as ordinary elements in their body. There is no separate declaration format.\n4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system \u2014 hierarchy, evaluable matrices, graph edges, and sequences.\n5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.\n\n## Objectives\n\n- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.\n- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.\n- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).\n- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).\n- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).\n- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).\n- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.\n- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.\n- Maintain full human readability and Git-diffability.\n- Ensure that kNNowledge files are lightweight and never duplicate specification content.\n\n## Unified Syntax\n\niNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.\n\n| Construct | Syntax | Example |\n|---|---|---|\n| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |\n| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |\n| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3\u2013H6) | `### NN Layer: Title` |\n| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |\n| Property | `key:: value` (consecutive lines) | `importance:: high` |\n\nA **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.\n\nAn **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).\n\n### Hierarchical Element Headings (Level-3 Documents)\n\nLevel-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.\n\n- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt\'s `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).\n- **Parent Identity**: The child element receives `parentSlug` referencing the parent element\'s slug.\n- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child\'s heading.\n- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.\n\nAn **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.\n\nA **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.\n\n```markdown\n# NN Stakeholders\n\n## NN Stakeholders: Customer\nslug:: customer\nimportance:: high\nneeds:: [speed, accuracy]\nCustomer description text follows the properties.\n```\n\nProperty values follow a small value grammar:\n\n- Plain text \u2014 `relationship_model:: Dedicated`\n- Quoted text \u2014 `brand_name:: "Acme Inc."`\n- Numbers \u2014 `weight:: 90`\n- Booleans \u2014 `published:: true`\n- Inline arrays \u2014 `options:: [Ideation, MVP, Validation]`\n- Inline objects (JSON) \u2014 `config:: {"a": 1}`\n\nThere is exactly ONE syntax. Older documents that use the legacy `_NN` markers or\nfenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.\n\n## Unified Address Grammar\n\nThere is exactly ONE grammar for pointing at a model, an element, a field, a body or a matrix cell. Every typed reference, citation, change target and tool argument uses it. A title is display text and never resolves: the title of an element can change freely without breaking a single reference.\n\n```\naddress   = model-id [ "@" unit ] / relative\nrelative  = "@" unit                      ; only inside a model document, same model\nmodel-id  = head *( "/" slug )\nhead      = 1*alnum *( ( "-" / "_" ) 1*alnum )\nslug      = 1*lower-alnum *( "-" 1*lower-alnum )\nunit      = element [ "&" ( field / "#body" ) ]\n          / slug "&" slug "&" slug        ; matrix cell: matrix & row & column\n          / "concept:" Name [ "&" field ]\n          / "matrix:" slug\n```\n\n| Target | Syntax | Resolves To |\n|---|---|---|\n| Entire model | `model-id` | The model document root |\n| Element | `model-id@element-slug` | One element instance |\n| Element field | `model-id@element-slug&field` | The value of one field |\n| Element body | `model-id@element-slug&#body` | The prose body of one element |\n| Matrix | `model-id@matrix:matrix-slug` | One matrix definition and table |\n| Matrix cell | `model-id@matrix-slug&row-slug&col-slug` | The cell at row and column |\n| Concept | `model-id@concept:Name` | One concept section; `&field` addresses a concept-level field |\n| Same model | `@element-slug` | An element of the model that contains the reference |\n\n- **Model identity.** A `model-id` is hierarchical and derived, never stored. A compact model (`kNNowledge/<stem>_NN.md`) has the stem without its `_NN` suffix as its id. An instance model (see Storage Declaration) has an id made of its container chain and its own slug, for example `villabotijos-today/intro`. The same slug under two containers is two distinct models.\n- **Reserved head.** `specs` is reserved as the head of a model id: `specs/<family>@concept:<Name>` addresses a bluepriNNt definition, not a model.\n- **Typed fields.** A field whose type is `reference`, `knowledge`, `model` or `address` holds addresses only. A relative address (`@slug`) is the canonical form inside the model that holds the element; an absolute address to the same model is not canonical.\n- **Removed forms.** A model addressed by file path, a change document addressed by heading, a title-qualified wikilink (a title, `::`, then a name inside double brackets) and a bare title are not addresses. They are rejected naming the form and the address that replaces them.\n- **Raw-file citations.** A citation of a raw file under `sources/`, and of any file that is not a model (sidecars, CSV rows, JSON pointers, plain Markdown), keeps its path grammar: `<path>.<md|csv|json>@<unit>`.\n- **Prose wikilinks.** A `[[target]]` wikilink inside Markdown prose is not a typed reference. It still resolves inside its own model by element slug first, then by display name, and a display name shared by elements of different concepts is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`); qualify it by using the element\'s `slug`.\n- **Resolution.** An address resolves exactly or not at all. An unresolved address reports the candidate model ids that share its last segment, and a stale address names its recorded successor when the history holds one.\n\n## Root Primitives (Metaplantilla Nivel 1)\n\nA level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.\n\n| Primitive | Reserved Concept | Purpose | Instantiation |\n|---|---|---|---|\n| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |\n| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |\n| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |\n\n### Concept Definition\n\nDeclares a Concept. The Element name is the Concept name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `type` | `text` \\| `category` \\| `weight` \\| `list` \\| `steps` \\| `sequence` \\| `knowledge` \\| `model` | Representation of the Concept (required) |\n| `icon` | string | Lucide icon identifier |\n| `color` | string | Theme color |\n| `weight` | number | Display priority (higher = more prominent) |\n| `storage` | `compact` \\| `distributed` | Where the instances of the Concept live. Absent means `compact` |\n| `container` | string | Name of the distributed Concept an instance is stored under. Only for `storage:: distributed` |\n| `placement` | string | Folder template of an instance model. Required for `storage:: distributed`, forbidden otherwise |\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Stakeholders\nslug:: stakeholders\nicon:: users\ntype:: weight\ncolor:: blue\nweight:: 80\n```\n\n#### Storage Declaration\n\nA Concept declares where its instances live. The declaration is per Concept, so one bluepriNNt MAY mix both forms, and it is the only source of truth: no tool infers storage from the shape of a folder.\n\n- `storage:: compact` (the default when the property is absent): the instances are elements of one kNNowledge model.\n- `storage:: distributed`: each instance is the root of its own kNNowledge model, called an **instance model**. The child Concepts of a distributed Concept remain elements of that instance model.\n\n`placement::` is a POSIX path relative to the domaiNN root, ending in `/`. It is made of kebab-case literal segments, exactly one `{slug}` token (the instance slug) and, only when `container::` is declared, `{container}` as the first segment (it expands to the container instance\'s root folder, so containment is physical nesting). A placement MUST NOT contain `..` or a `.`-prefixed segment, MUST NOT use the literals `archive`, `staging`, `specs`, `backups` or `kNNowledge`, and MUST NOT begin with the literal `sources`. A literal after `{slug}` is allowed (`proyectos/{slug}/models/`). The container of a distributed Concept MUST itself be a distributed Concept of the same bluepriNNt, and the chain of containers MUST NOT loop. Two placements of one bluepriNNt MUST NOT be able to match the same folder.\n\n```markdown\n## NN Concept Definition: Series\nslug:: series\ntype:: list\nstorage:: distributed\nplacement:: "series/{slug}/"\n\n## NN Concept Definition: Video\nslug:: video\ntype:: list\nstorage:: distributed\ncontainer:: Series\nplacement:: "{container}/assets/{slug}/"\n```\n\nStorage composes like any other Concept property: a bluepriNNt that `includes` another inherits its declarations unchanged. The declaration changes neither the scope chain nor the way values are inherited.\n\n### Field Definition\n\nDeclares a typed Field of a Concept. The Element name is the Field name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |\n| `type` | `string` \\| `number` \\| `boolean` \\| `select` \\| `reference` \\| `markdown_inline` \\| `markdown_file` \\| `image` \\| `file` \\| `video` \\| `audio` \\| `url` \\| `knowledge` \\| `model` \\| `address` \\| `citation` | Field type (required) |\n| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Field interaction widget |\n| `widget_config` | object | Widget configuration parameters (JSON object) |\n| `options` | array | Allowed values for `select` fields |\n| `target_concepts` | array | Target concepts for `reference` fields |\n| `description` | string | Human-readable explanation |\n| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |\n\n```markdown\n# NN Field Definition\n\n## NN Field Definition: status\nconcept:: Stakeholders\ntype:: select\noptions:: [Ideation, MVP, Validation]\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\n```\n\n**Reference Fields (`type:: reference`).** Property values for fields declared with `type:: reference` MUST be formatted using WikiLink syntax `[[Target Element]]` (e.g. `location:: [[Sal\xF3n-Comedor]]`). Bare string values without WikiLink delimiters are not parsed as active element-to-element graph references.\n\n**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document\'s `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges \u2014 a diamond is not a cycle.\n\n**Citation Fields (`type:: citation`).** A Field declared `type:: citation` is RESERVED for the changes collection: the ONE allowed citation is `changes.evidence`, the provenance of an applied change. A kNNowledge document MUST NOT declare its own citation Field, and MUST NOT write the reserved `sources::`/`source::` property: a unit declares no provenance of its own, because its history, origin and drift are derived from the applied changes. The fields `type` may take are otherwise unchanged; `address` remains valid everywhere.\n\n**Reserved `sources::`.** `sources::` (and its singular `source::`) is reserved and banned on L3. A kNNowledge document that carries it is INVALID (`SOURCES_FIELD_BANNED`); a document that declares a `type:: citation` field is INVALID (`CITATION_FIELD_BANNED`). Evidence lives in the change that set the value, never in the model.\n\n**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.\n\n**Qualified Cross-Knowledge References.** A `reference` or `knowledge` Field MAY target an Element in another kNNowledge document in the same domaiNN using the qualified form `[[Document Title :: Element Name]]` or `[[model_slug@element-slug]]`.\n\n### Matrix Definition\n\nDeclares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `source` | string | Source Concept (rows) \u2014 required |\n| `target` | string | Target Concept or reserved pseudo-Concept (columns) \u2014 required |\n| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Cell interaction widget |\n| `widget_config` | object | Widget-specific configuration \u2014 see Widget Configuration |\n| `description` | string | Human-readable explanation |\n\n```markdown\n# NN Matrix Definition\n\n## NN Matrix Definition: problems-value propositions matrix\nslug:: problems-value-propositions\nsource:: Problems\ntarget:: Value propositions\nwidget:: set\nvalues:: [Max, Very High, High]\n```\n\n### Widget Configuration\n\n`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell\ninteraction widget. It MUST be valid JSON on a single line.\n\n| Widget | Key | Type | Default | Description |\n|---|---|---|---|---|\n| `scale` | `min` | number | `0` | Minimum numeric score |\n| | `max` | number | `100` | Maximum numeric score |\n| | `step` | number | `1` | Step increment |\n| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |\n| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |\n| `cycle` | (none) | | | Cycle through values in order |\n| `boolean` | `true_label` | string | `"X"` | Display text when true |\n| | `false_label` | string | `"-"` | Display text when false |\n| `text` | `max_length` | number | `200` | Character limit for cell input |\n\n### Free Matrices\n\nAn evaluable relationship between two domain Concepts (e.g. `Problems` \xD7 `Value propositions`).\n\n```markdown\n# NN matrices: problems-value propositions matrix\n\n| Problems | Solution A | Solution B |\n|---|---|---|\n| High latency | Max | High |\n| Data loss | Max | Very High |\n```\n\n### Relationship Types Block (Frontmatter)\n\nLevel-2 bluepriNNts MAY declare custom graph edge types in frontmatter under\n`relationship_types:`. A relationship type defines a typed directed connection\nbetween elements.\n\n```yaml\n---\nrelationship_types:\n  depends_on:\n    directed: true\n    label: "Depends on"\n    inverse: "Required by"\n    color: "#e06c75"\n    style: "dashed"\n  influences:\n    directed: true\n    label: "Influences"\n    color: "#61afef"\n    style: "solid"\n---\n```\n\nGraph edges are written in the kNNowledge document\'s element section using `->` syntax:\n\n```markdown\n## NN Work: Deploy\ndepends_on -> [[Build]]\ninfluences -> [[Monitoring]]\n```\n\n### Custom Guidance Headings in BluepriNNts\n\nLevel-2 bluepriNNts MAY include prose documentation sections after the schema definitions.\nThese sections provide human-readable guidance for authors and AI assistants filling out\nkNNowledge documents based on the bluepriNNt.\n\nTo prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use\nregular Markdown headings (without the `NN` token) for guidance sections:\n\n```markdown\n# Concept Guidance Documentation\n\n## Stakeholders\n### Summary\nStakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.\n\n### Identification Strategy\n1. Identify direct users who interact with the system daily.\n2. Identify decision makers who approve funding and strategy.\n3. Identify external parties subject to compliance or regulation.\n\n### Fields Reference\n- `importance`: Relative business impact (high, medium, low).\n- `needs`: Bulleted list of explicit operational requirements.\n```\n\n- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).\n- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).\n\n## Level 2 BluepriNNt Structure\n\nA level 2 bluepriNNt MUST follow this structure:\n\nFrontmatter:\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-5-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-7-0_NN.md"\ntitle: "<BluepriNNt Title>"\nblueprint_name: "<blueprint-name>"\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \u2014 additive schema composition\n  - name: "<blueprint>"\n    url: "<immutable-URL>"\nrelationship_types:              # OPTIONAL \u2014 custom graph edges\n  ...\n---\n```\n\n### Schema Composition (`includes`)\n\nA level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to\npeer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into\nthe including bluepriNNt additively.\n\n#### Collision Rules\n\nWhen two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a\nDefinition with the same name:\n\n1. If their canonical forms are **identical**, the collision is resolved cleanly: they\n   carry a shared Definition and still compose.\n2. If their canonical forms **differ**, it is a validation ERROR that MUST name\n   both source documents and the Definition.\n\nThe **canonical form** of a Definition is its parsed body with: property order\nnormalized, surrounding whitespace in values trimmed, and set-like arrays\n(`options`, `target_concepts`) treated as order-insensitive. Every\nactual value \u2014 `type`, `source`, `target`, `values`, `weight`,\n`description`, a Concept\'s Field set, etc. \u2014 is significant. This rule applies\nacross the whole `includes` graph (transitively, depth-first, left to right); the\n`includes` cycle check is unaffected (a diamond is not a cycle).\n\nBody:\n\n```markdown\n> [!NOTE]\n> This is an **iNNfo document**...\n\n# NN index\n* [[...]]  (the blueprint\'s root concepts)\n\n# NN Concept Definition\n## NN Concept Definition: <Concept>\nslug:: <concept-slug>\nicon:: <icon>\ntype:: <type>\ncolor:: <color>\nweight:: <n>\n\n# NN Field Definition\n## NN Field Definition: <Field>\nslug:: <field-slug>\nconcept:: <Concept>\ntype:: <type>\noptions:: [...]\ntarget_concepts:: [...]\n\n# NN Matrix Definition\n## NN Matrix Definition: <Matrix>\nslug:: <matrix-slug>\nsource:: <Concept>\ntarget:: <Concept>\nvalues:: [..]\nwidget:: set\n\n# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)\n# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)\n```\n\n## Level 3 kNNowledge Structure (Lightweight)\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-7-0_NN.md"\nmodel_slug: "<model-slug>"\nworkspace_id: "<workspace-id>"\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n\n> [!NOTE]\n> ...\n# NN index\n...\n# NN Concept\ntags:: [inherited-tag]\n\n## NN Concept: Element\nslug:: <element-slug>\nkey:: value\n...\n```\n\n## DomaiNN Structure\n\nAn iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a\n`domaiNN_NN.md` (or root index) file at the DomaiNN root.\n\nStandard directory conventions:\n- `knowledge_dir`: `kNNowledge/`\n- `blueprints_dir`: `specs/bluepriNNts/`\n\n## Immutable Versioning Policy\n\n- **Published specs are frozen.** Once a specification version is released, its file is\n  never modified. Corrections or improvements require a new spec version.\n- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document\n  adapted to the new version.\n- **Parent chain resolution** always resolves to the version the document was authored\n  against.\n\n## Removed Constructs\n\nThe following are NOT part of iNNfo:\n\n- **FOLDER mode / `_F` markers** \u2014 documents are single files using `NN` markers only.\n- **Hierarchy matrices** \u2014 hierarchy is expressed only through the index block.\n- **`_FORMAT.md` filenames** \u2014 the canonical suffix is `_NN.md`.\n- **`* _NN` element bullets and fenced ```yaml property blocks** \u2014 replaced by the\n  unified `## NN` headings and `key:: value` properties.\n- **Marker Definition and item-markers matrix** \u2014 replaced by typed Field Definitions and concept-level values.\n\n## Metaschema (Self-Description)\n\nThe root primitives are described by the prose tables above **and** expressed\nmechanically, in iNNfo\'s own syntax, by the metaschema below. An application MUST\nbe able to validate any level-2 bluepriNNt by resolving this metaschema and checking\nthe bluepriNNt\'s `\u2026 Definition` elements against it.\n\n### The Metaschema\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Concept Definition\ntype:: list\n\n## NN Concept Definition: Field Definition\ntype:: list\n\n## NN Concept Definition: Matrix Definition\ntype:: list\n\n# NN Field Definition\n\n## NN Field Definition: type\nconcept:: Concept Definition\ntype:: select\noptions:: [text, category, weight, list, steps, sequence, knowledge, model]\ndescription:: Representation of the Concept (required).\n\n## NN Field Definition: icon\nconcept:: Concept Definition\ntype:: string\ndescription:: Lucide icon identifier.\n\n## NN Field Definition: color\nconcept:: Concept Definition\ntype:: string\ndescription:: Theme color.\n\n## NN Field Definition: weight\nconcept:: Concept Definition\ntype:: string\ndescription:: Display priority (higher = more prominent).\n\n## NN Field Definition: storage\nconcept:: Concept Definition\ntype:: select\noptions:: [compact, distributed]\ndescription:: Where the instances of the Concept live. Absent means compact.\n\n## NN Field Definition: container\nconcept:: Concept Definition\ntype:: string\ndescription:: Name of the distributed Concept an instance is stored under.\n\n## NN Field Definition: placement\nconcept:: Concept Definition\ntype:: string\ndescription:: Folder template of an instance model (required when storage is distributed).\n\n## NN Field Definition: concept\nconcept:: Field Definition\ntype:: string\ndescription:: Name of the owning Concept Definition, list of concepts, or * (required).\n\n## NN Field Definition: type\nconcept:: Field Definition\ntype:: select\noptions:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]\ndescription:: Field type (required).\n\n## NN Field Definition: multiple\nconcept:: Field Definition\ntype:: boolean\ndescription:: Multi-valued field flag (allowed only on select fields).\n\n## NN Field Definition: widget\nconcept:: Field Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Field interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Field Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: options\nconcept:: Field Definition\ntype:: string\ndescription:: Allowed values for select fields (inline array).\n\n## NN Field Definition: target_concepts\nconcept:: Field Definition\ntype:: string\ndescription:: Target concepts for reference fields (inline array).\n\n## NN Field Definition: target_blueprint\nconcept:: Field Definition\ntype:: string\ndescription:: Required blueprint name or URL for fields of type knowledge or model.\n\n## NN Field Definition: description\nconcept:: Field Definition\ntype:: string\ndescription:: Human-readable explanation.\n\n## NN Field Definition: source\nconcept:: Matrix Definition\ntype:: string\ndescription:: Source Concept (rows) \u2014 required.\n\n## NN Field Definition: target\nconcept:: Matrix Definition\ntype:: string\ndescription:: Target Concept or reserved pseudo-Concept (columns) \u2014 required.\n\n## NN Field Definition: values\nconcept:: Matrix Definition\ntype:: string\ndescription:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.\n\n## NN Field Definition: widget\nconcept:: Matrix Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Cell interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Matrix Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: description\nconcept:: Matrix Definition\ntype:: string\ndescription:: Human-readable explanation.\n```\n\n### Bootstrap Axiom\n\nThe metaschema is written in the very syntax it constrains. Its own conformance is\nthe single irreducible axiom of the system: an application **asserts** \u2014 it does\nnot derive \u2014 that the metaschema\'s `Field Definition` elements are valid\n`Field Definition` instances. Every other conformance check in the ecosystem\n(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF\nbeing defined in MOF and `Ecore.ecore` describing Ecore.\n\n## Self-Description\n\nThis document (`iNNfo_V_0-7-0_NN.md`) is itself a level 1 specification following\ndefiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines\nthe root primitives \u2014 plus the mechanical metaschema above \u2014 that every\nlevel-2 bluepriNNt instantiates.\n';
var INNFO_V_0_8_0_SPEC_CONTENT = '---\nspec_version: "V_0-8-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-8-0_NN.md"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "iNNfo Meta-bluepriNNt Specification"\ndescription: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, per-concept storage declaration (compact or distributed), per-concept write policy (mutable, append-only or read-only), the unified address grammar, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."\nauthor: "innV0 Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \u2014 a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# iNNfo Meta-bluepriNNt Specification\n\n## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt\n\n## Philosophy\n\niNNfo is designed around five principles:\n\n1. **Rich specs, lean models**: Specification documents (levels 0\u20132) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.\n2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.\n3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives \u2014 `Concept Definition`, `Field Definition`, and `Matrix Definition` \u2014 as ordinary elements in their body. There is no separate declaration format.\n4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system \u2014 hierarchy, evaluable matrices, graph edges, and sequences.\n5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.\n\n## Objectives\n\n- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.\n- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.\n- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).\n- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).\n- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).\n- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).\n- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.\n- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.\n- Maintain full human readability and Git-diffability.\n- Ensure that kNNowledge files are lightweight and never duplicate specification content.\n\n## Unified Syntax\n\niNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.\n\n| Construct | Syntax | Example |\n|---|---|---|\n| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |\n| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |\n| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3\u2013H6) | `### NN Layer: Title` |\n| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |\n| Property | `key:: value` (consecutive lines) | `importance:: high` |\n\nA **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.\n\nAn **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).\n\n### Hierarchical Element Headings (Level-3 Documents)\n\nLevel-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.\n\n- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt\'s `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).\n- **Parent Identity**: The child element receives `parentSlug` referencing the parent element\'s slug.\n- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child\'s heading.\n- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.\n\nAn **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.\n\nA **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.\n\n```markdown\n# NN Stakeholders\n\n## NN Stakeholders: Customer\nslug:: customer\nimportance:: high\nneeds:: [speed, accuracy]\nCustomer description text follows the properties.\n```\n\nProperty values follow a small value grammar:\n\n- Plain text \u2014 `relationship_model:: Dedicated`\n- Quoted text \u2014 `brand_name:: "Acme Inc."`\n- Numbers \u2014 `weight:: 90`\n- Booleans \u2014 `published:: true`\n- Inline arrays \u2014 `options:: [Ideation, MVP, Validation]`\n- Inline objects (JSON) \u2014 `config:: {"a": 1}`\n\nThere is exactly ONE syntax. Older documents that use the legacy `_NN` markers or\nfenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.\n\n## Unified Address Grammar\n\nThere is exactly ONE grammar for pointing at a model, an element, a field, a body or a matrix cell. Every typed reference, citation, change target and tool argument uses it. A title is display text and never resolves: the title of an element can change freely without breaking a single reference.\n\n```\naddress   = model-id [ "@" unit ] / relative\nrelative  = "@" unit                      ; only inside a model document, same model\nmodel-id  = head *( "/" slug )\nhead      = 1*alnum *( ( "-" / "_" ) 1*alnum )\nslug      = 1*lower-alnum *( "-" 1*lower-alnum )\nunit      = element [ "&" ( field / "#body" ) ]\n          / slug "&" slug "&" slug        ; matrix cell: matrix & row & column\n          / "concept:" Name [ "&" field ]\n          / "matrix:" slug\n```\n\n| Target | Syntax | Resolves To |\n|---|---|---|\n| Entire model | `model-id` | The model document root |\n| Element | `model-id@element-slug` | One element instance |\n| Element field | `model-id@element-slug&field` | The value of one field |\n| Element body | `model-id@element-slug&#body` | The prose body of one element |\n| Matrix | `model-id@matrix:matrix-slug` | One matrix definition and table |\n| Matrix cell | `model-id@matrix-slug&row-slug&col-slug` | The cell at row and column |\n| Concept | `model-id@concept:Name` | One concept section; `&field` addresses a concept-level field |\n| Same model | `@element-slug` | An element of the model that contains the reference |\n\n- **Model identity.** A `model-id` is hierarchical and derived, never stored. A compact model (`kNNowledge/<stem>_NN.md`) has the stem without its `_NN` suffix as its id. An instance model (see Storage Declaration) has an id made of its container chain and its own slug, for example `villabotijos-today/intro`. The same slug under two containers is two distinct models.\n- **Reserved head.** `specs` is reserved as the head of a model id: `specs/<family>@concept:<Name>` addresses a bluepriNNt definition, not a model.\n- **Typed fields.** A field whose type is `reference`, `knowledge`, `model` or `address` holds addresses only. A relative address (`@slug`) is the canonical form inside the model that holds the element; an absolute address to the same model is not canonical.\n- **Removed forms.** A model addressed by file path, a change document addressed by heading, a title-qualified wikilink (a title, `::`, then a name inside double brackets) and a bare title are not addresses. They are rejected naming the form and the address that replaces them.\n- **Raw-file citations.** A citation of a raw file under `sources/`, and of any file that is not a model (sidecars, CSV rows, JSON pointers, plain Markdown), keeps its path grammar: `<path>.<md|csv|json>@<unit>`.\n- **Prose wikilinks.** A `[[target]]` wikilink inside Markdown prose is not a typed reference. It still resolves inside its own model by element slug first, then by display name, and a display name shared by elements of different concepts is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`); qualify it by using the element\'s `slug`.\n- **Resolution.** An address resolves exactly or not at all. An unresolved address reports the candidate model ids that share its last segment, and a stale address names its recorded successor when the history holds one.\n\n## Root Primitives (Metaplantilla Nivel 1)\n\nA level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.\n\n| Primitive | Reserved Concept | Purpose | Instantiation |\n|---|---|---|---|\n| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |\n| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |\n| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |\n\n### Concept Definition\n\nDeclares a Concept. The Element name is the Concept name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `type` | `text` \\| `category` \\| `weight` \\| `list` \\| `steps` \\| `sequence` \\| `knowledge` \\| `model` | Representation of the Concept (required) |\n| `icon` | string | Lucide icon identifier |\n| `color` | string | Theme color |\n| `weight` | number | Display priority (higher = more prominent) |\n| `storage` | `compact` \\| `distributed` | Where the instances of the Concept live. Absent means `compact` |\n| `container` | string | Name of the distributed Concept an instance is stored under. Only for `storage:: distributed` |\n| `placement` | string | Folder template of an instance model. Required for `storage:: distributed`, forbidden otherwise |\n| `write_policy` | `mutable` | `append-only` | `read-only` | Which kinds of write the instances of the Concept accept. Absent means the bluepriNNt default, else `mutable` |\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Stakeholders\nslug:: stakeholders\nicon:: users\ntype:: weight\ncolor:: blue\nweight:: 80\n```\n\n#### Storage Declaration\n\nA Concept declares where its instances live. The declaration is per Concept, so one bluepriNNt MAY mix both forms, and it is the only source of truth: no tool infers storage from the shape of a folder.\n\n- `storage:: compact` (the default when the property is absent): the instances are elements of one kNNowledge model.\n- `storage:: distributed`: each instance is the root of its own kNNowledge model, called an **instance model**. The child Concepts of a distributed Concept remain elements of that instance model.\n\n`placement::` is a POSIX path relative to the domaiNN root, ending in `/`. It is made of kebab-case literal segments, exactly one `{slug}` token (the instance slug) and, only when `container::` is declared, `{container}` as the first segment (it expands to the container instance\'s root folder, so containment is physical nesting). A placement MUST NOT contain `..` or a `.`-prefixed segment, MUST NOT use the literals `archive`, `staging`, `specs`, `backups` or `kNNowledge`, and MUST NOT begin with the literal `sources`. A literal after `{slug}` is allowed (`proyectos/{slug}/models/`). The container of a distributed Concept MUST itself be a distributed Concept of the same bluepriNNt, and the chain of containers MUST NOT loop. Two placements of one bluepriNNt MUST NOT be able to match the same folder.\n\n```markdown\n## NN Concept Definition: Series\nslug:: series\ntype:: list\nstorage:: distributed\nplacement:: "series/{slug}/"\n\n## NN Concept Definition: Video\nslug:: video\ntype:: list\nstorage:: distributed\ncontainer:: Series\nplacement:: "{container}/assets/{slug}/"\n```\n\nStorage composes like any other Concept property: a bluepriNNt that `includes` another inherits its declarations unchanged. The declaration changes neither the scope chain nor the way values are inherited.\n\n#### Write Policy\n\nA Concept declares which kinds of write its instances accept. Every write to an instance is one of three kinds: adding an instance, updating one (its fields, text, name or address) or removing one.\n\n- `write_policy:: mutable`: add, update and remove. This is the behavior of a Concept that declares nothing.\n- `write_policy:: append-only`: write once. Instances are added and a value that is still empty may be filled, but a written value is never changed or removed, nor is the instance. Suited to logs, executions and readings.\n- `write_policy:: read-only`: no write. Suited to imported snapshots.\n\nThe policy cascades. A bluepriNNt MAY declare `write_policy` in its frontmatter as the default for the Concepts that declare none, and a Concept declaration overrides that default in either direction. At kNNowledge level, the domaiNN root and its `scope: true` folders MAY declare `write_policy::` in their scope document; such a declaration only keeps or tightens the policy inherited from above (`mutable` > `append-only` > `read-only`), never loosens it, and an isolated scope does not escape it. An unknown value at any level is treated as `read-only`.\n\n```markdown\n## NN Concept Definition: Procedure Execution\nslug:: procedure-execution\ntype:: list\nstorage:: distributed\nplacement:: "executions/{slug}/"\nwrite_policy:: append-only\n```\n\nChanging a Concept\'s write policy is a change to its bluepriNNt, made like any other bluepriNNt change. A tool that writes instances MUST refuse a write the resolved policy does not allow, and MUST NOT write when it cannot read a scope document that could tighten it.\n\n### Field Definition\n\nDeclares a typed Field of a Concept. The Element name is the Field name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |\n| `type` | `string` \\| `number` \\| `boolean` \\| `select` \\| `reference` \\| `markdown_inline` \\| `markdown_file` \\| `image` \\| `file` \\| `video` \\| `audio` \\| `url` \\| `knowledge` \\| `model` \\| `address` \\| `citation` | Field type (required) |\n| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Field interaction widget |\n| `widget_config` | object | Widget configuration parameters (JSON object) |\n| `options` | array | Allowed values for `select` fields |\n| `target_concepts` | array | Target concepts for `reference` fields |\n| `description` | string | Human-readable explanation |\n| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |\n\n```markdown\n# NN Field Definition\n\n## NN Field Definition: status\nconcept:: Stakeholders\ntype:: select\noptions:: [Ideation, MVP, Validation]\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\n```\n\n**Reference Fields (`type:: reference`).** Property values for fields declared with `type:: reference` MUST be formatted using WikiLink syntax `[[Target Element]]` (e.g. `location:: [[Sal\xF3n-Comedor]]`). Bare string values without WikiLink delimiters are not parsed as active element-to-element graph references.\n\n**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document\'s `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges \u2014 a diamond is not a cycle.\n\n**Citation Fields (`type:: citation`).** A Field declared `type:: citation` is RESERVED for the changes collection: the ONE allowed citation is `changes.evidence`, the provenance of an applied change. A kNNowledge document MUST NOT declare its own citation Field, and MUST NOT write the reserved `sources::`/`source::` property: a unit declares no provenance of its own, because its history, origin and drift are derived from the applied changes. The fields `type` may take are otherwise unchanged; `address` remains valid everywhere.\n\n**Reserved `sources::`.** `sources::` (and its singular `source::`) is reserved and banned on L3. A kNNowledge document that carries it is INVALID (`SOURCES_FIELD_BANNED`); a document that declares a `type:: citation` field is INVALID (`CITATION_FIELD_BANNED`). Evidence lives in the change that set the value, never in the model.\n\n**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.\n\n**Qualified Cross-Knowledge References.** A `reference` or `knowledge` Field MAY target an Element in another kNNowledge document in the same domaiNN using the qualified form `[[Document Title :: Element Name]]` or `[[model_slug@element-slug]]`.\n\n### Matrix Definition\n\nDeclares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `source` | string | Source Concept (rows) \u2014 required |\n| `target` | string | Target Concept or reserved pseudo-Concept (columns) \u2014 required |\n| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Cell interaction widget |\n| `widget_config` | object | Widget-specific configuration \u2014 see Widget Configuration |\n| `description` | string | Human-readable explanation |\n\n```markdown\n# NN Matrix Definition\n\n## NN Matrix Definition: problems-value propositions matrix\nslug:: problems-value-propositions\nsource:: Problems\ntarget:: Value propositions\nwidget:: set\nvalues:: [Max, Very High, High]\n```\n\n### Widget Configuration\n\n`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell\ninteraction widget. It MUST be valid JSON on a single line.\n\n| Widget | Key | Type | Default | Description |\n|---|---|---|---|---|\n| `scale` | `min` | number | `0` | Minimum numeric score |\n| | `max` | number | `100` | Maximum numeric score |\n| | `step` | number | `1` | Step increment |\n| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |\n| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |\n| `cycle` | (none) | | | Cycle through values in order |\n| `boolean` | `true_label` | string | `"X"` | Display text when true |\n| | `false_label` | string | `"-"` | Display text when false |\n| `text` | `max_length` | number | `200` | Character limit for cell input |\n\n### Free Matrices\n\nAn evaluable relationship between two domain Concepts (e.g. `Problems` \xD7 `Value propositions`).\n\n```markdown\n# NN matrices: problems-value propositions matrix\n\n| Problems | Solution A | Solution B |\n|---|---|---|\n| High latency | Max | High |\n| Data loss | Max | Very High |\n```\n\n### Relationship Types Block (Frontmatter)\n\nLevel-2 bluepriNNts MAY declare custom graph edge types in frontmatter under\n`relationship_types:`. A relationship type defines a typed directed connection\nbetween elements.\n\n```yaml\n---\nrelationship_types:\n  depends_on:\n    directed: true\n    label: "Depends on"\n    inverse: "Required by"\n    color: "#e06c75"\n    style: "dashed"\n  influences:\n    directed: true\n    label: "Influences"\n    color: "#61afef"\n    style: "solid"\n---\n```\n\nGraph edges are written in the kNNowledge document\'s element section using `->` syntax:\n\n```markdown\n## NN Work: Deploy\ndepends_on -> [[Build]]\ninfluences -> [[Monitoring]]\n```\n\n### Custom Guidance Headings in BluepriNNts\n\nLevel-2 bluepriNNts MAY include prose documentation sections after the schema definitions.\nThese sections provide human-readable guidance for authors and AI assistants filling out\nkNNowledge documents based on the bluepriNNt.\n\nTo prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use\nregular Markdown headings (without the `NN` token) for guidance sections:\n\n```markdown\n# Concept Guidance Documentation\n\n## Stakeholders\n### Summary\nStakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.\n\n### Identification Strategy\n1. Identify direct users who interact with the system daily.\n2. Identify decision makers who approve funding and strategy.\n3. Identify external parties subject to compliance or regulation.\n\n### Fields Reference\n- `importance`: Relative business impact (high, medium, low).\n- `needs`: Bulleted list of explicit operational requirements.\n```\n\n- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).\n- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).\n\n## Level 2 BluepriNNt Structure\n\nA level 2 bluepriNNt MUST follow this structure:\n\nFrontmatter:\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-5-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-8-0_NN.md"\ntitle: "<BluepriNNt Title>"\nblueprint_name: "<blueprint-name>"\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \u2014 additive schema composition\n  - name: "<blueprint>"\n    url: "<immutable-URL>"\nrelationship_types:              # OPTIONAL \u2014 custom graph edges\n  ...\n---\n```\n\n### Schema Composition (`includes`)\n\nA level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to\npeer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into\nthe including bluepriNNt additively.\n\n#### Collision Rules\n\nWhen two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a\nDefinition with the same name:\n\n1. If their canonical forms are **identical**, the collision is resolved cleanly: they\n   carry a shared Definition and still compose.\n2. If their canonical forms **differ**, it is a validation ERROR that MUST name\n   both source documents and the Definition.\n\nThe **canonical form** of a Definition is its parsed body with: property order\nnormalized, surrounding whitespace in values trimmed, and set-like arrays\n(`options`, `target_concepts`) treated as order-insensitive. Every\nactual value \u2014 `type`, `source`, `target`, `values`, `weight`,\n`description`, a Concept\'s Field set, etc. \u2014 is significant. This rule applies\nacross the whole `includes` graph (transitively, depth-first, left to right); the\n`includes` cycle check is unaffected (a diamond is not a cycle).\n\nBody:\n\n```markdown\n> [!NOTE]\n> This is an **iNNfo document**...\n\n# NN index\n* [[...]]  (the blueprint\'s root concepts)\n\n# NN Concept Definition\n## NN Concept Definition: <Concept>\nslug:: <concept-slug>\nicon:: <icon>\ntype:: <type>\ncolor:: <color>\nweight:: <n>\n\n# NN Field Definition\n## NN Field Definition: <Field>\nslug:: <field-slug>\nconcept:: <Concept>\ntype:: <type>\noptions:: [...]\ntarget_concepts:: [...]\n\n# NN Matrix Definition\n## NN Matrix Definition: <Matrix>\nslug:: <matrix-slug>\nsource:: <Concept>\ntarget:: <Concept>\nvalues:: [..]\nwidget:: set\n\n# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)\n# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)\n```\n\n## Level 3 kNNowledge Structure (Lightweight)\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-8-0_NN.md"\nmodel_slug: "<model-slug>"\nworkspace_id: "<workspace-id>"\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n\n> [!NOTE]\n> ...\n# NN index\n...\n# NN Concept\ntags:: [inherited-tag]\n\n## NN Concept: Element\nslug:: <element-slug>\nkey:: value\n...\n```\n\n## DomaiNN Structure\n\nAn iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a\n`domaiNN_NN.md` (or root index) file at the DomaiNN root.\n\nStandard directory conventions:\n- `knowledge_dir`: `kNNowledge/`\n- `blueprints_dir`: `specs/bluepriNNts/`\n\n## Immutable Versioning Policy\n\n- **Published specs are frozen.** Once a specification version is released, its file is\n  never modified. Corrections or improvements require a new spec version.\n- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document\n  adapted to the new version.\n- **Parent chain resolution** always resolves to the version the document was authored\n  against.\n\n## Removed Constructs\n\nThe following are NOT part of iNNfo:\n\n- **FOLDER mode / `_F` markers** \u2014 documents are single files using `NN` markers only.\n- **Hierarchy matrices** \u2014 hierarchy is expressed only through the index block.\n- **`_FORMAT.md` filenames** \u2014 the canonical suffix is `_NN.md`.\n- **`* _NN` element bullets and fenced ```yaml property blocks** \u2014 replaced by the\n  unified `## NN` headings and `key:: value` properties.\n- **Marker Definition and item-markers matrix** \u2014 replaced by typed Field Definitions and concept-level values.\n\n## Metaschema (Self-Description)\n\nThe root primitives are described by the prose tables above **and** expressed\nmechanically, in iNNfo\'s own syntax, by the metaschema below. An application MUST\nbe able to validate any level-2 bluepriNNt by resolving this metaschema and checking\nthe bluepriNNt\'s `\u2026 Definition` elements against it.\n\n### The Metaschema\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Concept Definition\ntype:: list\n\n## NN Concept Definition: Field Definition\ntype:: list\n\n## NN Concept Definition: Matrix Definition\ntype:: list\n\n# NN Field Definition\n\n## NN Field Definition: type\nconcept:: Concept Definition\ntype:: select\noptions:: [text, category, weight, list, steps, sequence, knowledge, model]\ndescription:: Representation of the Concept (required).\n\n## NN Field Definition: icon\nconcept:: Concept Definition\ntype:: string\ndescription:: Lucide icon identifier.\n\n## NN Field Definition: color\nconcept:: Concept Definition\ntype:: string\ndescription:: Theme color.\n\n## NN Field Definition: weight\nconcept:: Concept Definition\ntype:: string\ndescription:: Display priority (higher = more prominent).\n\n## NN Field Definition: storage\nconcept:: Concept Definition\ntype:: select\noptions:: [compact, distributed]\ndescription:: Where the instances of the Concept live. Absent means compact.\n\n## NN Field Definition: container\nconcept:: Concept Definition\ntype:: string\ndescription:: Name of the distributed Concept an instance is stored under.\n\n## NN Field Definition: placement\nconcept:: Concept Definition\ntype:: string\ndescription:: Folder template of an instance model (required when storage is distributed).\n\n## NN Field Definition: write_policy\nconcept:: Concept Definition\ntype:: select\noptions:: [mutable, append-only, read-only]\ndescription:: Which kinds of write the instances accept. Absent means the bluepriNNt default, else mutable.\n\n## NN Field Definition: concept\nconcept:: Field Definition\ntype:: string\ndescription:: Name of the owning Concept Definition, list of concepts, or * (required).\n\n## NN Field Definition: type\nconcept:: Field Definition\ntype:: select\noptions:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]\ndescription:: Field type (required).\n\n## NN Field Definition: multiple\nconcept:: Field Definition\ntype:: boolean\ndescription:: Multi-valued field flag (allowed only on select fields).\n\n## NN Field Definition: widget\nconcept:: Field Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Field interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Field Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: options\nconcept:: Field Definition\ntype:: string\ndescription:: Allowed values for select fields (inline array).\n\n## NN Field Definition: target_concepts\nconcept:: Field Definition\ntype:: string\ndescription:: Target concepts for reference fields (inline array).\n\n## NN Field Definition: target_blueprint\nconcept:: Field Definition\ntype:: string\ndescription:: Required blueprint name or URL for fields of type knowledge or model.\n\n## NN Field Definition: description\nconcept:: Field Definition\ntype:: string\ndescription:: Human-readable explanation.\n\n## NN Field Definition: source\nconcept:: Matrix Definition\ntype:: string\ndescription:: Source Concept (rows) \u2014 required.\n\n## NN Field Definition: target\nconcept:: Matrix Definition\ntype:: string\ndescription:: Target Concept or reserved pseudo-Concept (columns) \u2014 required.\n\n## NN Field Definition: values\nconcept:: Matrix Definition\ntype:: string\ndescription:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.\n\n## NN Field Definition: widget\nconcept:: Matrix Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Cell interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Matrix Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: description\nconcept:: Matrix Definition\ntype:: string\ndescription:: Human-readable explanation.\n```\n\n### Bootstrap Axiom\n\nThe metaschema is written in the very syntax it constrains. Its own conformance is\nthe single irreducible axiom of the system: an application **asserts** \u2014 it does\nnot derive \u2014 that the metaschema\'s `Field Definition` elements are valid\n`Field Definition` instances. Every other conformance check in the ecosystem\n(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF\nbeing defined in MOF and `Ecore.ecore` describing Ecore.\n\n## Self-Description\n\nThis document (`iNNfo_V_0-8-0_NN.md`) is itself a level 1 specification following\ndefiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines\nthe root primitives \u2014 plus the mechanical metaschema above \u2014 that every\nlevel-2 bluepriNNt instantiates.\n';
var INNFO_V_0_9_0_SPEC_CONTENT = '\uFEFF---\nspec_version: "V_0-9-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "iNNfo Meta-bluepriNNt Specification"\ndescription: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, per-concept storage declaration (compact or distributed), per-concept write policy (mutable, append-only or read-only), the unified address grammar, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."\nauthor: "innV0 Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \xE2\u20AC\u201D a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# iNNfo Meta-bluepriNNt Specification\n\n## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt\n\n## Philosophy\n\niNNfo is designed around five principles:\n\n1. **Rich specs, lean models**: Specification documents (levels 0\xE2\u20AC\u201C2) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.\n2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.\n3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives \xE2\u20AC\u201D `Concept Definition`, `Field Definition`, and `Matrix Definition` \xE2\u20AC\u201D as ordinary elements in their body. There is no separate declaration format.\n4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system \xE2\u20AC\u201D hierarchy, evaluable matrices, graph edges, and sequences.\n5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.\n\n## Objectives\n\n- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.\n- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.\n- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).\n- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).\n- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).\n- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).\n- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.\n- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.\n- Maintain full human readability and Git-diffability.\n- Ensure that kNNowledge files are lightweight and never duplicate specification content.\n\n## Unified Syntax\n\niNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.\n\n| Construct | Syntax | Example |\n|---|---|---|\n| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |\n| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |\n| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3\xE2\u20AC\u201CH6) | `### NN Layer: Title` |\n| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |\n| Property | `key:: value` (consecutive lines) | `importance:: high` |\n\nA **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.\n\nAn **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).\n\n### Hierarchical Element Headings (Level-3 Documents)\n\nLevel-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.\n\n- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt\'s `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).\n- **Parent Identity**: The child element receives `parentSlug` referencing the parent element\'s slug.\n- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child\'s heading.\n- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.\n\nAn **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.\n\nA **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.\n\n```markdown\n# NN Stakeholders\n\n## NN Stakeholders: Customer\nslug:: customer\nimportance:: high\nneeds:: [speed, accuracy]\nCustomer description text follows the properties.\n```\n\nProperty values follow a small value grammar:\n\n- Plain text \xE2\u20AC\u201D `relationship_model:: Dedicated`\n- Quoted text \xE2\u20AC\u201D `brand_name:: "Acme Inc."`\n- Numbers \xE2\u20AC\u201D `weight:: 90`\n- Booleans \xE2\u20AC\u201D `published:: true`\n- Inline arrays \xE2\u20AC\u201D `options:: [Ideation, MVP, Validation]`\n- Inline objects (JSON) \xE2\u20AC\u201D `config:: {"a": 1}`\n\nThere is exactly ONE syntax. Older documents that use the legacy `_NN` markers or\nfenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.\n\n## Unified Address Grammar\n\nThere is exactly ONE grammar for pointing at a model, an element, a field, a body or a matrix cell. Every typed reference, citation, change target and tool argument uses it. A title is display text and never resolves: the title of an element can change freely without breaking a single reference.\n\n```\naddress   = model-id [ "@" unit ] / relative\nrelative  = "@" unit                      ; only inside a model document, same model\nmodel-id  = head *( "/" slug )\nhead      = 1*alnum *( ( "-" / "_" ) 1*alnum )\nslug      = 1*lower-alnum *( "-" 1*lower-alnum )\nunit      = element [ "&" ( field / "#body" ) ]\n          / slug "&" slug "&" slug        ; matrix cell: matrix & row & column\n          / "concept:" Name [ "&" field ]\n          / "matrix:" slug\n```\n\n| Target | Syntax | Resolves To |\n|---|---|---|\n| Entire model | `model-id` | The model document root |\n| Element | `model-id@element-slug` | One element instance |\n| Element field | `model-id@element-slug&field` | The value of one field |\n| Element body | `model-id@element-slug&#body` | The prose body of one element |\n| Matrix | `model-id@matrix:matrix-slug` | One matrix definition and table |\n| Matrix cell | `model-id@matrix-slug&row-slug&col-slug` | The cell at row and column |\n| Concept | `model-id@concept:Name` | One concept section; `&field` addresses a concept-level field |\n| Same model | `@element-slug` | An element of the model that contains the reference |\n\n- **Model identity.** A `model-id` is hierarchical and derived, never stored. A compact model (`kNNowledge/<stem>_NN.md`) has the stem without its `_NN` suffix as its id. An instance model (see Storage Declaration) has an id made of its container chain and its own slug, for example `villabotijos-today/intro`. The same slug under two containers is two distinct models.\n- **Reserved head.** `specs` is reserved as the head of a model id: `specs/<family>@concept:<Name>` addresses a bluepriNNt definition, not a model.\n- **Typed fields.** A field whose type is `reference`, `knowledge`, `model` or `address` holds addresses only. A relative address (`@slug`) is the canonical form inside the model that holds the element; an absolute address to the same model is not canonical.\n- **Removed forms.** A model addressed by file path, a change document addressed by heading, a WikiLink in a typed Field value (a plain `[[Name]]` or a title-qualified `[[Title :: Name]]`), and a bare title are not addresses. They are rejected naming the form and the address that replaces them.\n- **Raw-file citations.** A citation of a raw file under `sources/`, and of any file that is not a model (sidecars, CSV rows, JSON pointers, plain Markdown), keeps its path grammar: `<path>.<md|csv|json>@<unit>`.\n- **Prose wikilinks.** A `[[target]]` wikilink inside Markdown prose is not a typed reference. It still resolves inside its own model by element slug first, then by display name, and a display name shared by elements of different concepts is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`); qualify it by using the element\'s `slug`.\n- **Resolution.** An address resolves exactly or not at all. An unresolved address reports the candidate model ids that share its last segment, and a stale address names its recorded successor when the history holds one.\n\n## Root Primitives (Metaplantilla Nivel 1)\n\nA level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.\n\n| Primitive | Reserved Concept | Purpose | Instantiation |\n|---|---|---|---|\n| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |\n| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |\n| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |\n\n### Concept Definition\n\nDeclares a Concept. The Element name is the Concept name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `type` | `text` \\| `category` \\| `weight` \\| `list` \\| `steps` \\| `sequence` \\| `knowledge` \\| `model` | Representation of the Concept (required) |\n| `icon` | string | Lucide icon identifier |\n| `color` | string | Theme color |\n| `weight` | number | Display priority (higher = more prominent) |\n| `storage` | `compact` \\| `distributed` | Where the instances of the Concept live. Absent means `compact` |\n| `container` | string | Name of the distributed Concept an instance is stored under. Only for `storage:: distributed` |\n| `placement` | string | Folder template of an instance model. Required for `storage:: distributed`, forbidden otherwise |\n| `write_policy` | `mutable` | `append-only` | `read-only` | Which kinds of write the instances of the Concept accept. Absent means the bluepriNNt default, else `mutable` |\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Stakeholders\nslug:: stakeholders\nicon:: users\ntype:: weight\ncolor:: blue\nweight:: 80\n```\n\n#### Storage Declaration\n\nA Concept declares where its instances live. The declaration is per Concept, so one bluepriNNt MAY mix both forms, and it is the only source of truth: no tool infers storage from the shape of a folder.\n\n- `storage:: compact` (the default when the property is absent): the instances are elements of one kNNowledge model.\n- `storage:: distributed`: each instance is the root of its own kNNowledge model, called an **instance model**. The child Concepts of a distributed Concept remain elements of that instance model.\n\n`placement::` is a POSIX path relative to the domaiNN root, ending in `/`. It is made of kebab-case literal segments, exactly one `{slug}` token (the instance slug) and, only when `container::` is declared, `{container}` as the first segment (it expands to the container instance\'s root folder, so containment is physical nesting). A placement MUST NOT contain `..` or a `.`-prefixed segment, MUST NOT use the literals `archive`, `staging`, `specs`, `backups` or `kNNowledge`, and MUST NOT begin with the literal `sources`. A literal after `{slug}` is allowed (`proyectos/{slug}/models/`). The container of a distributed Concept MUST itself be a distributed Concept of the same bluepriNNt, and the chain of containers MUST NOT loop. Two placements of one bluepriNNt MUST NOT be able to match the same folder.\n\n```markdown\n## NN Concept Definition: Series\nslug:: series\ntype:: list\nstorage:: distributed\nplacement:: "series/{slug}/"\n\n## NN Concept Definition: Video\nslug:: video\ntype:: list\nstorage:: distributed\ncontainer:: Series\nplacement:: "{container}/assets/{slug}/"\n```\n\nStorage composes like any other Concept property: a bluepriNNt that `includes` another inherits its declarations unchanged. The declaration changes neither the scope chain nor the way values are inherited.\n\n#### Write Policy\n\nA Concept declares which kinds of write its instances accept. Every write to an instance is one of three kinds: adding an instance, updating one (its fields, text, name or address) or removing one.\n\n- `write_policy:: mutable`: add, update and remove. This is the behavior of a Concept that declares nothing.\n- `write_policy:: append-only`: write once. Instances are added and a value that is still empty may be filled, but a written value is never changed or removed, nor is the instance. Suited to logs, executions and readings.\n- `write_policy:: read-only`: no write. Suited to imported snapshots.\n\nThe policy cascades. A bluepriNNt MAY declare `write_policy` in its frontmatter as the default for the Concepts that declare none, and a Concept declaration overrides that default in either direction. At kNNowledge level, the domaiNN root and its `scope: true` folders MAY declare `write_policy::` in their scope document; such a declaration only keeps or tightens the policy inherited from above (`mutable` > `append-only` > `read-only`), never loosens it, and an isolated scope does not escape it. An unknown value at any level is treated as `read-only`.\n\n```markdown\n## NN Concept Definition: Procedure Execution\nslug:: procedure-execution\ntype:: list\nstorage:: distributed\nplacement:: "executions/{slug}/"\nwrite_policy:: append-only\n```\n\nChanging a Concept\'s write policy is a change to its bluepriNNt, made like any other bluepriNNt change. A tool that writes instances MUST refuse a write the resolved policy does not allow, and MUST NOT write when it cannot read a scope document that could tighten it.\n\n### Field Definition\n\nDeclares a typed Field of a Concept. The Element name is the Field name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |\n| `type` | `string` \\| `number` \\| `boolean` \\| `select` \\| `reference` \\| `markdown_inline` \\| `markdown_file` \\| `image` \\| `file` \\| `video` \\| `audio` \\| `url` \\| `knowledge` \\| `model` \\| `address` \\| `citation` | Field type (required) |\n| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Field interaction widget |\n| `widget_config` | object | Widget configuration parameters (JSON object) |\n| `options` | array | Allowed values for `select` fields |\n| `transitions` | object | Declared lifecycle of a `select` field: current value (`""` = unset) to the values it may move to. Every key and target is one of `options`, and every option is a key |\n| `target_concepts` | array | Target concepts for `reference` fields |\n| `description` | string | Human-readable explanation |\n| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |\n\n```markdown\n# NN Field Definition\n\n## NN Field Definition: status\nconcept:: Stakeholders\ntype:: select\noptions:: [Ideation, MVP, Validation]\ntransitions:: {"": ["Ideation"], "Ideation": ["MVP", "Validation"], "MVP": ["Validation"], "Validation": []}\n\nA `select` field MAY declare `transitions` as an inline JSON object. The declaration is normative:\nevery key MUST be `""` or one of `options`, every target MUST be one of `options`, and every option\nMUST be a key (a terminal value states `[]` instead of being omitted). At apply, a write that changes\nthe value of such a field MUST follow a declared edge (`TRANSITION_NOT_ALLOWED` otherwise); writing\nthe value the field already holds is always allowed and never checked. An `add_element` writes its\ninitial fields from `""`. Transitions are level 2 only \u2014 no cascade and no override at kNNowledge\nlevel \u2014 and they are a validity rule over new writes, never a schema for history: a model whose\nvalue was set before the declaration stays valid. A field without `transitions` accepts any option.\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\n```\n\n**Reference Fields (`type:: reference`).** A value of a Field declared `type:: reference` is an address, never a title, a bare name or a WikiLink: `@<slug>` for an element of the model that holds it (e.g. `location:: @dining-room`), or `<hierarchical-id>@<slug>` for an element of another model. The WikiLink form `[[Target Element]]` is a removed form; a `type:: reference` value that starts with `[[` or ends with `]]` MUST be rejected with `ADDRESS_MALFORMED`, with a hint naming the address that replaces it (`@<slug>` inside this model, `<hierarchical-id>@<slug>` across models), and MUST NOT be resolved by name. Prose wikilinks are unaffected (see Prose wikilinks).\n\n**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document\'s `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges \xE2\u20AC\u201D a diamond is not a cycle.\n\n**Citation Fields (`type:: citation`).** A Field declared `type:: citation` is RESERVED for the changes collection: the ONE allowed citation is `changes.evidence`, the provenance of an applied change. A kNNowledge document MUST NOT declare its own citation Field, and MUST NOT write the reserved `sources::`/`source::` property: a unit declares no provenance of its own, because its history, origin and drift are derived from the applied changes. The fields `type` may take are otherwise unchanged; `address` remains valid everywhere.\n\n**Reserved `sources::`.** `sources::` (and its singular `source::`) is reserved and banned on L3. A kNNowledge document that carries it is INVALID (`SOURCES_FIELD_BANNED`); a document that declares a `type:: citation` field is INVALID (`CITATION_FIELD_BANNED`). Evidence lives in the change that set the value, never in the model.\n\n**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.\n\n**Cross-Knowledge References.** A `reference` Field MAY target an Element of another kNNowledge document in the same domaiNN with the absolute address `<hierarchical-id>@<element-slug>`. The title-qualified wikilink `[[Document Title :: Element Name]]` and the bare `[[model_slug@element-slug]]` wikilink are removed forms rejected with `ADDRESS_MALFORMED`, like every other wikilink used as a typed reference value.\n\n### Matrix Definition\n\nDeclares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `source` | string | Source Concept (rows) \xE2\u20AC\u201D required |\n| `target` | string | Target Concept or reserved pseudo-Concept (columns) \xE2\u20AC\u201D required |\n| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Cell interaction widget |\n| `widget_config` | object | Widget-specific configuration \xE2\u20AC\u201D see Widget Configuration |\n| `description` | string | Human-readable explanation |\n\n```markdown\n# NN Matrix Definition\n\n## NN Matrix Definition: problems-value propositions matrix\nslug:: problems-value-propositions\nsource:: Problems\ntarget:: Value propositions\nwidget:: set\nvalues:: [Max, Very High, High]\n```\n\n### Widget Configuration\n\n`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell\ninteraction widget. It MUST be valid JSON on a single line.\n\n| Widget | Key | Type | Default | Description |\n|---|---|---|---|---|\n| `scale` | `min` | number | `0` | Minimum numeric score |\n| | `max` | number | `100` | Maximum numeric score |\n| | `step` | number | `1` | Step increment |\n| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |\n| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |\n| `cycle` | (none) | | | Cycle through values in order |\n| `boolean` | `true_label` | string | `"X"` | Display text when true |\n| | `false_label` | string | `"-"` | Display text when false |\n| `text` | `max_length` | number | `200` | Character limit for cell input |\n\n### Free Matrices\n\nAn evaluable relationship between two domain Concepts (e.g. `Problems` \xC3\u2014 `Value propositions`).\n\n```markdown\n# NN matrices: problems-value propositions matrix\n\n| Problems | Solution A | Solution B |\n|---|---|---|\n| High latency | Max | High |\n| Data loss | Max | Very High |\n```\n\n### Relationship Types Block (Frontmatter)\n\nLevel-2 bluepriNNts MAY declare custom graph edge types in frontmatter under\n`relationship_types:`. A relationship type defines a typed directed connection\nbetween elements.\n\n```yaml\n---\nrelationship_types:\n  depends_on:\n    directed: true\n    label: "Depends on"\n    inverse: "Required by"\n    color: "#e06c75"\n    style: "dashed"\n  influences:\n    directed: true\n    label: "Influences"\n    color: "#61afef"\n    style: "solid"\n---\n```\n\nGraph edges are written in the kNNowledge document\'s element section using `->` syntax:\n\n```markdown\n## NN Work: Deploy\ndepends_on -> [[Build]]\ninfluences -> [[Monitoring]]\n```\n\n### Custom Guidance Headings in BluepriNNts\n\nLevel-2 bluepriNNts MAY include prose documentation sections after the schema definitions.\nThese sections provide human-readable guidance for authors and AI assistants filling out\nkNNowledge documents based on the bluepriNNt.\n\nTo prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use\nregular Markdown headings (without the `NN` token) for guidance sections:\n\n```markdown\n# Concept Guidance Documentation\n\n## Stakeholders\n### Summary\nStakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.\n\n### Identification Strategy\n1. Identify direct users who interact with the system daily.\n2. Identify decision makers who approve funding and strategy.\n3. Identify external parties subject to compliance or regulation.\n\n### Fields Reference\n- `importance`: Relative business impact (high, medium, low).\n- `needs`: Bulleted list of explicit operational requirements.\n```\n\n- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).\n- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).\n\n## Level 2 BluepriNNt Structure\n\nA level 2 bluepriNNt MUST follow this structure:\n\nFrontmatter:\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-5-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"\ntitle: "<BluepriNNt Title>"\nblueprint_name: "<blueprint-name>"\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \xE2\u20AC\u201D additive schema composition\n  - name: "<blueprint>"\n    url: "<immutable-URL>"\nrelationship_types:              # OPTIONAL \xE2\u20AC\u201D custom graph edges\n  ...\n---\n```\n\n### Schema Composition (`includes`)\n\nA level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to\npeer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into\nthe including bluepriNNt additively.\n\n#### Collision Rules\n\nWhen two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a\nDefinition with the same name:\n\n1. If their canonical forms are **identical**, the collision is resolved cleanly: they\n   carry a shared Definition and still compose.\n2. If their canonical forms **differ**, it is a validation ERROR that MUST name\n   both source documents and the Definition.\n\nThe **canonical form** of a Definition is its parsed body with: property order\nnormalized, surrounding whitespace in values trimmed, and set-like arrays\n(`options`, `target_concepts`) treated as order-insensitive. Every\nactual value \xE2\u20AC\u201D `type`, `source`, `target`, `values`, `weight`,\n`description`, a Concept\'s Field set, etc. \xE2\u20AC\u201D is significant. This rule applies\nacross the whole `includes` graph (transitively, depth-first, left to right); the\n`includes` cycle check is unaffected (a diamond is not a cycle).\n\nBody:\n\n```markdown\n> [!NOTE]\n> This is an **iNNfo document**...\n\n# NN index\n* [[...]]  (the blueprint\'s root concepts)\n\n# NN Concept Definition\n## NN Concept Definition: <Concept>\nslug:: <concept-slug>\nicon:: <icon>\ntype:: <type>\ncolor:: <color>\nweight:: <n>\n\n# NN Field Definition\n## NN Field Definition: <Field>\nslug:: <field-slug>\nconcept:: <Concept>\ntype:: <type>\noptions:: [...]\ntarget_concepts:: [...]\n\n# NN Matrix Definition\n## NN Matrix Definition: <Matrix>\nslug:: <matrix-slug>\nsource:: <Concept>\ntarget:: <Concept>\nvalues:: [..]\nwidget:: set\n\n# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)\n# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)\n```\n\n## Level 3 kNNowledge Structure (Lightweight)\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"\nmodel_slug: "<model-slug>"\nworkspace_id: "<workspace-id>"\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n\n> [!NOTE]\n> ...\n# NN index\n...\n# NN Concept\ntags:: [inherited-tag]\n\n## NN Concept: Element\nslug:: <element-slug>\nkey:: value\n...\n```\n\n## DomaiNN Structure\n\nAn iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a\n`domaiNN_NN.md` (or root index) file at the DomaiNN root.\n\nStandard directory conventions:\n- `knowledge_dir`: `kNNowledge/`\n- `blueprints_dir`: `specs/bluepriNNts/`\n\n## Immutable Versioning Policy\n\n- **Published specs are frozen.** Once a specification version is released, its file is\n  never modified. Corrections or improvements require a new spec version.\n- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document\n  adapted to the new version.\n- **Parent chain resolution** always resolves to the version the document was authored\n  against.\n\n## Removed Constructs\n\nThe following are NOT part of iNNfo:\n\n- **FOLDER mode / `_F` markers** \xE2\u20AC\u201D documents are single files using `NN` markers only.\n- **Hierarchy matrices** \xE2\u20AC\u201D hierarchy is expressed only through the index block.\n- **`_FORMAT.md` filenames** \xE2\u20AC\u201D the canonical suffix is `_NN.md`.\n- **`* _NN` element bullets and fenced ```yaml property blocks** \xE2\u20AC\u201D replaced by the\n  unified `## NN` headings and `key:: value` properties.\n- **Marker Definition and item-markers matrix** \xE2\u20AC\u201D replaced by typed Field Definitions and concept-level values.\n\n## Metaschema (Self-Description)\n\nThe root primitives are described by the prose tables above **and** expressed\nmechanically, in iNNfo\'s own syntax, by the metaschema below. An application MUST\nbe able to validate any level-2 bluepriNNt by resolving this metaschema and checking\nthe bluepriNNt\'s `\xE2\u20AC\xA6 Definition` elements against it.\n\n### The Metaschema\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Concept Definition\ntype:: list\n\n## NN Concept Definition: Field Definition\ntype:: list\n\n## NN Concept Definition: Matrix Definition\ntype:: list\n\n# NN Field Definition\n\n## NN Field Definition: type\nconcept:: Concept Definition\ntype:: select\noptions:: [text, category, weight, list, steps, sequence, knowledge, model]\ndescription:: Representation of the Concept (required).\n\n## NN Field Definition: icon\nconcept:: Concept Definition\ntype:: string\ndescription:: Lucide icon identifier.\n\n## NN Field Definition: color\nconcept:: Concept Definition\ntype:: string\ndescription:: Theme color.\n\n## NN Field Definition: weight\nconcept:: Concept Definition\ntype:: string\ndescription:: Display priority (higher = more prominent).\n\n## NN Field Definition: storage\nconcept:: Concept Definition\ntype:: select\noptions:: [compact, distributed]\ndescription:: Where the instances of the Concept live. Absent means compact.\n\n## NN Field Definition: container\nconcept:: Concept Definition\ntype:: string\ndescription:: Name of the distributed Concept an instance is stored under.\n\n## NN Field Definition: placement\nconcept:: Concept Definition\ntype:: string\ndescription:: Folder template of an instance model (required when storage is distributed).\n\n## NN Field Definition: write_policy\nconcept:: Concept Definition\ntype:: select\noptions:: [mutable, append-only, read-only]\ndescription:: Which kinds of write the instances accept. Absent means the bluepriNNt default, else mutable.\n\n## NN Field Definition: concept\nconcept:: Field Definition\ntype:: string\ndescription:: Name of the owning Concept Definition, list of concepts, or * (required).\n\n## NN Field Definition: type\nconcept:: Field Definition\ntype:: select\noptions:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]\ndescription:: Field type (required).\n\n## NN Field Definition: multiple\nconcept:: Field Definition\ntype:: boolean\ndescription:: Multi-valued field flag (allowed only on select fields).\n\n## NN Field Definition: widget\nconcept:: Field Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Field interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Field Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: options\nconcept:: Field Definition\ntype:: string\ndescription:: Allowed values for select fields (inline array).\n\n## NN Field Definition: transitions\nconcept:: Field Definition\ntype:: string\ndescription:: Declared lifecycle of a select field (inline JSON object mapping a current value \u2014 "" for unset \u2014 to the values it may move to). Every key and every target is one of options, and every option is a key. A write that changes the value must follow a declared edge; writing the value the field already holds is always allowed. Level 2 only: no cascade and no override at kNNowledge level. A field without transitions accepts any option, as before. Transitions are a validity rule, not a concurrency guard.\n\n## NN Field Definition: target_concepts\nconcept:: Field Definition\ntype:: string\ndescription:: Target concepts for reference fields (inline array).\n\n## NN Field Definition: target_blueprint\nconcept:: Field Definition\ntype:: string\ndescription:: Required blueprint name or URL for fields of type knowledge or model.\n\n## NN Field Definition: description\nconcept:: Field Definition\ntype:: string\ndescription:: Human-readable explanation.\n\n## NN Field Definition: source\nconcept:: Matrix Definition\ntype:: string\ndescription:: Source Concept (rows) \xE2\u20AC\u201D required.\n\n## NN Field Definition: target\nconcept:: Matrix Definition\ntype:: string\ndescription:: Target Concept or reserved pseudo-Concept (columns) \xE2\u20AC\u201D required.\n\n## NN Field Definition: values\nconcept:: Matrix Definition\ntype:: string\ndescription:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.\n\n## NN Field Definition: widget\nconcept:: Matrix Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Cell interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Matrix Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: description\nconcept:: Matrix Definition\ntype:: string\ndescription:: Human-readable explanation.\n```\n\n### Bootstrap Axiom\n\nThe metaschema is written in the very syntax it constrains. Its own conformance is\nthe single irreducible axiom of the system: an application **asserts** \xE2\u20AC\u201D it does\nnot derive \xE2\u20AC\u201D that the metaschema\'s `Field Definition` elements are valid\n`Field Definition` instances. Every other conformance check in the ecosystem\n(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF\nbeing defined in MOF and `Ecore.ecore` describing Ecore.\n\n## Self-Description\n\nThis document (`iNNfo_V_0-9-0_NN.md`) is itself a level 1 specification following\ndefiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines\nthe root primitives \xE2\u20AC\u201D plus the mechanical metaschema above \xE2\u20AC\u201D that every\nlevel-2 bluepriNNt instantiates.\n';
var INNFO_V_0_10_0_SPEC_CONTENT = '\uFEFF---\nspec_version: "V_0-10-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "iNNfo Meta-bluepriNNt Specification"\ndescription: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, per-concept storage declaration (compact or distributed), per-concept write policy (mutable, append-only or read-only), the closed member set of a concept icon (`icon`, bound to the generated console icon catalog), the unified address grammar, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."\nauthor: "innV0 Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \xE2\u20AC\u201D a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# iNNfo Meta-bluepriNNt Specification\n\n## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt\n\n## Philosophy\n\niNNfo is designed around five principles:\n\n1. **Rich specs, lean models**: Specification documents (levels 0\xE2\u20AC\u201C2) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.\n2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.\n3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives \xE2\u20AC\u201D `Concept Definition`, `Field Definition`, and `Matrix Definition` \xE2\u20AC\u201D as ordinary elements in their body. There is no separate declaration format.\n4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system \xE2\u20AC\u201D hierarchy, evaluable matrices, graph edges, and sequences.\n5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.\n\n## Objectives\n\n- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.\n- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.\n- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).\n- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).\n- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).\n- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).\n- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.\n- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.\n- Maintain full human readability and Git-diffability.\n- Ensure that kNNowledge files are lightweight and never duplicate specification content.\n\n## Unified Syntax\n\niNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.\n\n| Construct | Syntax | Example |\n|---|---|---|\n| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |\n| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |\n| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3\xE2\u20AC\u201CH6) | `### NN Layer: Title` |\n| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |\n| Property | `key:: value` (consecutive lines) | `importance:: high` |\n\nA **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.\n\nAn **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).\n\n### Hierarchical Element Headings (Level-3 Documents)\n\nLevel-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.\n\n- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt\'s `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).\n- **Parent Identity**: The child element receives `parentSlug` referencing the parent element\'s slug.\n- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child\'s heading.\n- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.\n\nAn **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.\n\nA **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.\n\n```markdown\n# NN Stakeholders\n\n## NN Stakeholders: Customer\nslug:: customer\nimportance:: high\nneeds:: [speed, accuracy]\nCustomer description text follows the properties.\n```\n\nProperty values follow a small value grammar:\n\n- Plain text \xE2\u20AC\u201D `relationship_model:: Dedicated`\n- Quoted text \xE2\u20AC\u201D `brand_name:: "Acme Inc."`\n- Numbers \xE2\u20AC\u201D `weight:: 90`\n- Booleans \xE2\u20AC\u201D `published:: true`\n- Inline arrays \xE2\u20AC\u201D `options:: [Ideation, MVP, Validation]`\n- Inline objects (JSON) \xE2\u20AC\u201D `config:: {"a": 1}`\n\nThere is exactly ONE syntax. Older documents that use the legacy `_NN` markers or\nfenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.\n\n## Unified Address Grammar\n\nThere is exactly ONE grammar for pointing at a model, an element, a field, a body or a matrix cell. Every typed reference, citation, change target and tool argument uses it. A title is display text and never resolves: the title of an element can change freely without breaking a single reference.\n\n```\naddress   = model-id [ "@" unit ] / relative\nrelative  = "@" unit                      ; only inside a model document, same model\nmodel-id  = head *( "/" slug )\nhead      = 1*alnum *( ( "-" / "_" ) 1*alnum )\nslug      = 1*lower-alnum *( "-" 1*lower-alnum )\nunit      = element [ "&" ( field / "#body" ) ]\n          / slug "&" slug "&" slug        ; matrix cell: matrix & row & column\n          / "concept:" Name [ "&" field ]\n          / "matrix:" slug\n```\n\n| Target | Syntax | Resolves To |\n|---|---|---|\n| Entire model | `model-id` | The model document root |\n| Element | `model-id@element-slug` | One element instance |\n| Element field | `model-id@element-slug&field` | The value of one field |\n| Element body | `model-id@element-slug&#body` | The prose body of one element |\n| Matrix | `model-id@matrix:matrix-slug` | One matrix definition and table |\n| Matrix cell | `model-id@matrix-slug&row-slug&col-slug` | The cell at row and column |\n| Concept | `model-id@concept:Name` | One concept section; `&field` addresses a concept-level field |\n| Same model | `@element-slug` | An element of the model that contains the reference |\n\n- **Model identity.** A `model-id` is hierarchical and derived, never stored. A compact model (`kNNowledge/<stem>_NN.md`) has the stem without its `_NN` suffix as its id. An instance model (see Storage Declaration) has an id made of its container chain and its own slug, for example `villabotijos-today/intro`. The same slug under two containers is two distinct models.\n- **Reserved head.** `specs` is reserved as the head of a model id: `specs/<family>@concept:<Name>` addresses a bluepriNNt definition, not a model.\n- **Typed fields.** A field whose type is `reference`, `knowledge`, `model` or `address` holds addresses only. A relative address (`@slug`) is the canonical form inside the model that holds the element; an absolute address to the same model is not canonical.\n- **Removed forms.** A model addressed by file path, a change document addressed by heading, a WikiLink in a typed Field value (a plain `[[Name]]` or a title-qualified `[[Title :: Name]]`), and a bare title are not addresses. They are rejected naming the form and the address that replaces them.\n- **Raw-file citations.** A citation of a raw file under `sources/`, and of any file that is not a model (sidecars, CSV rows, JSON pointers, plain Markdown), keeps its path grammar: `<path>.<md|csv|json>@<unit>`.\n- **Prose wikilinks.** A `[[target]]` wikilink inside Markdown prose is not a typed reference. It still resolves inside its own model by element slug first, then by display name, and a display name shared by elements of different concepts is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`); qualify it by using the element\'s `slug`.\n- **Resolution.** An address resolves exactly or not at all. An unresolved address reports the candidate model ids that share its last segment, and a stale address names its recorded successor when the history holds one.\n\n## Root Primitives (Metaplantilla Nivel 1)\n\nA level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.\n\n| Primitive | Reserved Concept | Purpose | Instantiation |\n|---|---|---|---|\n| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |\n| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |\n| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |\n\n### Concept Definition\n\nDeclares a Concept. The Element name is the Concept name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `type` | `text` \\| `category` \\| `weight` \\| `list` \\| `steps` \\| `sequence` \\| `knowledge` \\| `model` | Representation of the Concept (required) |\n| `icon` | string | Name of an icon in the console icon catalog \u2014 lowercase kebab-case. Closed over the catalog: an absent property means no icon, an empty one is no icon, and a name the catalog does not carry is `INVALID_ICON` |\n| `color` | string | Theme color |\n| `weight` | number | Display priority (higher = more prominent) |\n| `storage` | `compact` \\| `distributed` | Where the instances of the Concept live. Absent means `compact` |\n| `container` | string | Name of the distributed Concept an instance is stored under. Only for `storage:: distributed` |\n| `placement` | string | Folder template of an instance model. Required for `storage:: distributed`, forbidden otherwise |\n| `write_policy` | `mutable` | `append-only` | `read-only` | Which kinds of write the instances of the Concept accept. Absent means the bluepriNNt default, else `mutable` |\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Stakeholders\nslug:: stakeholders\nicon:: users\ntype:: weight\ncolor:: blue\nweight:: 80\n```\n\n#### Storage Declaration\n\nA Concept declares where its instances live. The declaration is per Concept, so one bluepriNNt MAY mix both forms, and it is the only source of truth: no tool infers storage from the shape of a folder.\n\n- `storage:: compact` (the default when the property is absent): the instances are elements of one kNNowledge model.\n- `storage:: distributed`: each instance is the root of its own kNNowledge model, called an **instance model**. The child Concepts of a distributed Concept remain elements of that instance model.\n\n`placement::` is a POSIX path relative to the domaiNN root, ending in `/`. It is made of kebab-case literal segments, exactly one `{slug}` token (the instance slug) and, only when `container::` is declared, `{container}` as the first segment (it expands to the container instance\'s root folder, so containment is physical nesting). A placement MUST NOT contain `..` or a `.`-prefixed segment, MUST NOT use the literals `archive`, `staging`, `specs`, `backups` or `kNNowledge`, and MUST NOT begin with the literal `sources`. A literal after `{slug}` is allowed (`proyectos/{slug}/models/`). The container of a distributed Concept MUST itself be a distributed Concept of the same bluepriNNt, and the chain of containers MUST NOT loop. Two placements of one bluepriNNt MUST NOT be able to match the same folder.\n\n```markdown\n## NN Concept Definition: Series\nslug:: series\ntype:: list\nstorage:: distributed\nplacement:: "series/{slug}/"\n\n## NN Concept Definition: Video\nslug:: video\ntype:: list\nstorage:: distributed\ncontainer:: Series\nplacement:: "{container}/assets/{slug}/"\n```\n\nStorage composes like any other Concept property: a bluepriNNt that `includes` another inherits its declarations unchanged. The declaration changes neither the scope chain nor the way values are inherited.\n\n#### Write Policy\n\nA Concept declares which kinds of write its instances accept. Every write to an instance is one of three kinds: adding an instance, updating one (its fields, text, name or address) or removing one.\n\n- `write_policy:: mutable`: add, update and remove. This is the behavior of a Concept that declares nothing.\n- `write_policy:: append-only`: write once. Instances are added and a value that is still empty may be filled, but a written value is never changed or removed, nor is the instance. Suited to logs, executions and readings.\n- `write_policy:: read-only`: no write. Suited to imported snapshots.\n\nThe policy cascades. A bluepriNNt MAY declare `write_policy` in its frontmatter as the default for the Concepts that declare none, and a Concept declaration overrides that default in either direction. At kNNowledge level, the domaiNN root and its `scope: true` folders MAY declare `write_policy::` in their scope document; such a declaration only keeps or tightens the policy inherited from above (`mutable` > `append-only` > `read-only`), never loosens it, and an isolated scope does not escape it. An unknown value at any level is treated as `read-only`.\n\n```markdown\n## NN Concept Definition: Procedure Execution\nslug:: procedure-execution\ntype:: list\nstorage:: distributed\nplacement:: "executions/{slug}/"\nwrite_policy:: append-only\n```\n\nChanging a Concept\'s write policy is a change to its bluepriNNt, made like any other bluepriNNt change. A tool that writes instances MUST refuse a write the resolved policy does not allow, and MUST NOT write when it cannot read a scope document that could tighten it.\n\n#### Icon\n\n`icon::` names a glyph the console can draw. Its member set is CLOSED and it is not written in this document: the catalog is external, generated and large (2,490 names at the time of writing), so inlining it would make every upstream icon release a new meta-bluepriNNt version and still leave the two halves free to drift.\n\n- **Authority.** The console icon catalog at `iNNfo/specs/bluepriNNts/console/nn-icons.js` is the one member set. `scripts/generate-nn-icons.mjs` writes it from the `lucide-static` package it pins \u2014 one entry per `icons/*.svg`, aliases included \u2014 together with `iNNfo/packages/nn-core/src/schema/icon-names.generated.ts`, the name list the engine validates against. One generator, two halves, so the accepted set and the rendered map cannot disagree.\n- **Form.** A member is lowercase kebab-case (`^[a-z0-9-]+$`): the generator emits Lucide file stems, and a name is matched after trimming and lowercasing. Every name the catalog carries satisfies that form, so the catalog and the accepted set are the same set.\n- **Closed.** An absent `icon::` means no icon, and so does an empty one. A name the catalog does not carry is INVALID (`INVALID_ICON`), never drawn as a placeholder: a generic glyph would hide the typo.\n- **Versioned elsewhere.** Changing an icon is a change to the catalog, made by its generator against a new `lucide-static` pin, not a change to this specification. This document constrains the SHAPE of the value and names where the members live; it MUST NOT enumerate them.\n- **Declaration.** A Field Definition states the authority with `options_source::`, which names the catalog instead of enumerating it in `options::`. It is the only form that expresses a closed set whose members live outside the document, and it is reserved for exactly that: a Field whose members are this document\'s own `options::` uses `options::`.\n\n### Field Definition\n\nDeclares a typed Field of a Concept. The Element name is the Field name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |\n| `type` | `string` \\| `number` \\| `boolean` \\| `select` \\| `reference` \\| `markdown_inline` \\| `markdown_file` \\| `image` \\| `file` \\| `video` \\| `audio` \\| `url` \\| `knowledge` \\| `model` \\| `address` \\| `citation` | Field type (required) |\n| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Field interaction widget |\n| `widget_config` | object | Widget configuration parameters (JSON object) |\n| `options` | array | Allowed values for `select` fields |\n| `transitions` | object | Declared lifecycle of a `select` field: current value (`""` = unset) to the values it may move to. Every key and target is one of `options`, and every option is a key |\n| `target_concepts` | array | Target concepts for `reference` fields |\n| `description` | string | Human-readable explanation |\n| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |\n\n```markdown\n# NN Field Definition\n\n## NN Field Definition: status\nconcept:: Stakeholders\ntype:: select\noptions:: [Ideation, MVP, Validation]\ntransitions:: {"": ["Ideation"], "Ideation": ["MVP", "Validation"], "MVP": ["Validation"], "Validation": []}\n\nA `select` field MAY declare `transitions` as an inline JSON object. The declaration is normative:\nevery key MUST be `""` or one of `options`, every target MUST be one of `options`, and every option\nMUST be a key (a terminal value states `[]` instead of being omitted). At apply, a write that changes\nthe value of such a field MUST follow a declared edge (`TRANSITION_NOT_ALLOWED` otherwise); writing\nthe value the field already holds is always allowed and never checked. An `add_element` writes its\ninitial fields from `""`. Transitions are level 2 only \u2014 no cascade and no override at kNNowledge\nlevel \u2014 and they are a validity rule over new writes, never a schema for history: a model whose\nvalue was set before the declaration stays valid. A field without `transitions` accepts any option.\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\n```\n\n**Reference Fields (`type:: reference`).** A value of a Field declared `type:: reference` is an address, never a title, a bare name or a WikiLink: `@<slug>` for an element of the model that holds it (e.g. `location:: @dining-room`), or `<hierarchical-id>@<slug>` for an element of another model. The WikiLink form `[[Target Element]]` is a removed form; a `type:: reference` value that starts with `[[` or ends with `]]` MUST be rejected with `ADDRESS_MALFORMED`, with a hint naming the address that replaces it (`@<slug>` inside this model, `<hierarchical-id>@<slug>` across models), and MUST NOT be resolved by name. Prose wikilinks are unaffected (see Prose wikilinks).\n\n**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document\'s `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges \xE2\u20AC\u201D a diamond is not a cycle.\n\n**Citation Fields (`type:: citation`).** A Field declared `type:: citation` is RESERVED for the changes collection: the ONE allowed citation is `changes.evidence`, the provenance of an applied change. A kNNowledge document MUST NOT declare its own citation Field, and MUST NOT write the reserved `sources::`/`source::` property: a unit declares no provenance of its own, because its history, origin and drift are derived from the applied changes. The fields `type` may take are otherwise unchanged; `address` remains valid everywhere.\n\n**Reserved `sources::`.** `sources::` (and its singular `source::`) is reserved and banned on L3. A kNNowledge document that carries it is INVALID (`SOURCES_FIELD_BANNED`); a document that declares a `type:: citation` field is INVALID (`CITATION_FIELD_BANNED`). Evidence lives in the change that set the value, never in the model.\n\n**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.\n\n**Cross-Knowledge References.** A `reference` Field MAY target an Element of another kNNowledge document in the same domaiNN with the absolute address `<hierarchical-id>@<element-slug>`. The title-qualified wikilink `[[Document Title :: Element Name]]` and the bare `[[model_slug@element-slug]]` wikilink are removed forms rejected with `ADDRESS_MALFORMED`, like every other wikilink used as a typed reference value.\n\n### Matrix Definition\n\nDeclares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `source` | string | Source Concept (rows) \xE2\u20AC\u201D required |\n| `target` | string | Target Concept or reserved pseudo-Concept (columns) \xE2\u20AC\u201D required |\n| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Cell interaction widget |\n| `widget_config` | object | Widget-specific configuration \xE2\u20AC\u201D see Widget Configuration |\n| `description` | string | Human-readable explanation |\n\n```markdown\n# NN Matrix Definition\n\n## NN Matrix Definition: problems-value propositions matrix\nslug:: problems-value-propositions\nsource:: Problems\ntarget:: Value propositions\nwidget:: set\nvalues:: [Max, Very High, High]\n```\n\n### Widget Configuration\n\n`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell\ninteraction widget. It MUST be valid JSON on a single line.\n\n| Widget | Key | Type | Default | Description |\n|---|---|---|---|---|\n| `scale` | `min` | number | `0` | Minimum numeric score |\n| | `max` | number | `100` | Maximum numeric score |\n| | `step` | number | `1` | Step increment |\n| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |\n| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |\n| `cycle` | (none) | | | Cycle through values in order |\n| `boolean` | `true_label` | string | `"X"` | Display text when true |\n| | `false_label` | string | `"-"` | Display text when false |\n| `text` | `max_length` | number | `200` | Character limit for cell input |\n\n### Free Matrices\n\nAn evaluable relationship between two domain Concepts (e.g. `Problems` \xC3\u2014 `Value propositions`).\n\n```markdown\n# NN matrices: problems-value propositions matrix\n\n| Problems | Solution A | Solution B |\n|---|---|---|\n| High latency | Max | High |\n| Data loss | Max | Very High |\n```\n\n### Relationship Types Block (Frontmatter)\n\nLevel-2 bluepriNNts MAY declare custom graph edge types in frontmatter under\n`relationship_types:`. A relationship type defines a typed directed connection\nbetween elements.\n\n```yaml\n---\nrelationship_types:\n  depends_on:\n    directed: true\n    label: "Depends on"\n    inverse: "Required by"\n    color: "#e06c75"\n    style: "dashed"\n  influences:\n    directed: true\n    label: "Influences"\n    color: "#61afef"\n    style: "solid"\n---\n```\n\nGraph edges are written in the kNNowledge document\'s element section using `->` syntax:\n\n```markdown\n## NN Work: Deploy\ndepends_on -> [[Build]]\ninfluences -> [[Monitoring]]\n```\n\n### Custom Guidance Headings in BluepriNNts\n\nLevel-2 bluepriNNts MAY include prose documentation sections after the schema definitions.\nThese sections provide human-readable guidance for authors and AI assistants filling out\nkNNowledge documents based on the bluepriNNt.\n\nTo prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use\nregular Markdown headings (without the `NN` token) for guidance sections:\n\n```markdown\n# Concept Guidance Documentation\n\n## Stakeholders\n### Summary\nStakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.\n\n### Identification Strategy\n1. Identify direct users who interact with the system daily.\n2. Identify decision makers who approve funding and strategy.\n3. Identify external parties subject to compliance or regulation.\n\n### Fields Reference\n- `importance`: Relative business impact (high, medium, low).\n- `needs`: Bulleted list of explicit operational requirements.\n```\n\n- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).\n- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).\n\n## Level 2 BluepriNNt Structure\n\nA level 2 bluepriNNt MUST follow this structure:\n\nFrontmatter:\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-5-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md"\ntitle: "<BluepriNNt Title>"\nblueprint_name: "<blueprint-name>"\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \xE2\u20AC\u201D additive schema composition\n  - name: "<blueprint>"\n    url: "<immutable-URL>"\nrelationship_types:              # OPTIONAL \xE2\u20AC\u201D custom graph edges\n  ...\n---\n```\n\n### Schema Composition (`includes`)\n\nA level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to\npeer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into\nthe including bluepriNNt additively.\n\n#### Collision Rules\n\nWhen two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a\nDefinition with the same name:\n\n1. If their canonical forms are **identical**, the collision is resolved cleanly: they\n   carry a shared Definition and still compose.\n2. If their canonical forms **differ**, it is a validation ERROR that MUST name\n   both source documents and the Definition.\n\nThe **canonical form** of a Definition is its parsed body with: property order\nnormalized, surrounding whitespace in values trimmed, and set-like arrays\n(`options`, `target_concepts`) treated as order-insensitive. Every\nactual value \xE2\u20AC\u201D `type`, `source`, `target`, `values`, `weight`,\n`description`, a Concept\'s Field set, etc. \xE2\u20AC\u201D is significant. This rule applies\nacross the whole `includes` graph (transitively, depth-first, left to right); the\n`includes` cycle check is unaffected (a diamond is not a cycle).\n\nBody:\n\n```markdown\n> [!NOTE]\n> This is an **iNNfo document**...\n\n# NN index\n* [[...]]  (the blueprint\'s root concepts)\n\n# NN Concept Definition\n## NN Concept Definition: <Concept>\nslug:: <concept-slug>\nicon:: <icon>\ntype:: <type>\ncolor:: <color>\nweight:: <n>\n\n# NN Field Definition\n## NN Field Definition: <Field>\nslug:: <field-slug>\nconcept:: <Concept>\ntype:: <type>\noptions:: [...]\ntarget_concepts:: [...]\n\n# NN Matrix Definition\n## NN Matrix Definition: <Matrix>\nslug:: <matrix-slug>\nsource:: <Concept>\ntarget:: <Concept>\nvalues:: [..]\nwidget:: set\n\n# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)\n# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)\n```\n\n## Level 3 kNNowledge Structure (Lightweight)\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md"\nmodel_slug: "<model-slug>"\nworkspace_id: "<workspace-id>"\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n\n> [!NOTE]\n> ...\n# NN index\n...\n# NN Concept\ntags:: [inherited-tag]\n\n## NN Concept: Element\nslug:: <element-slug>\nkey:: value\n...\n```\n\n## DomaiNN Structure\n\nAn iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a\n`domaiNN_NN.md` (or root index) file at the DomaiNN root.\n\nStandard directory conventions:\n- `knowledge_dir`: `kNNowledge/`\n- `blueprints_dir`: `specs/bluepriNNts/`\n\n## Immutable Versioning Policy\n\n- **Published specs are frozen.** Once a specification version is released, its file is\n  never modified. Corrections or improvements require a new spec version.\n- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document\n  adapted to the new version.\n- **Parent chain resolution** always resolves to the version the document was authored\n  against.\n\n## Removed Constructs\n\nThe following are NOT part of iNNfo:\n\n- **FOLDER mode / `_F` markers** \xE2\u20AC\u201D documents are single files using `NN` markers only.\n- **Hierarchy matrices** \xE2\u20AC\u201D hierarchy is expressed only through the index block.\n- **`_FORMAT.md` filenames** \xE2\u20AC\u201D the canonical suffix is `_NN.md`.\n- **`* _NN` element bullets and fenced ```yaml property blocks** \xE2\u20AC\u201D replaced by the\n  unified `## NN` headings and `key:: value` properties.\n- **Marker Definition and item-markers matrix** \xE2\u20AC\u201D replaced by typed Field Definitions and concept-level values.\n\n## Metaschema (Self-Description)\n\nThe root primitives are described by the prose tables above **and** expressed\nmechanically, in iNNfo\'s own syntax, by the metaschema below. An application MUST\nbe able to validate any level-2 bluepriNNt by resolving this metaschema and checking\nthe bluepriNNt\'s `\xE2\u20AC\xA6 Definition` elements against it.\n\n### The Metaschema\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Concept Definition\ntype:: list\n\n## NN Concept Definition: Field Definition\ntype:: list\n\n## NN Concept Definition: Matrix Definition\ntype:: list\n\n# NN Field Definition\n\n## NN Field Definition: type\nconcept:: Concept Definition\ntype:: select\noptions:: [text, category, weight, list, steps, sequence, knowledge, model]\ndescription:: Representation of the Concept (required).\n\n## NN Field Definition: icon\nconcept:: Concept Definition\ntype:: string\noptions_source:: console icon catalog (iNNfo/specs/bluepriNNts/console/nn-icons.js)\ndescription:: Name of an icon in the console icon catalog: lowercase kebab-case, closed over the catalog. Absent or empty means no icon; a name the catalog does not carry is INVALID_ICON.\n\n## NN Field Definition: color\nconcept:: Concept Definition\ntype:: string\ndescription:: Theme color.\n\n## NN Field Definition: weight\nconcept:: Concept Definition\ntype:: string\ndescription:: Display priority (higher = more prominent).\n\n## NN Field Definition: storage\nconcept:: Concept Definition\ntype:: select\noptions:: [compact, distributed]\ndescription:: Where the instances of the Concept live. Absent means compact.\n\n## NN Field Definition: container\nconcept:: Concept Definition\ntype:: string\ndescription:: Name of the distributed Concept an instance is stored under.\n\n## NN Field Definition: placement\nconcept:: Concept Definition\ntype:: string\ndescription:: Folder template of an instance model (required when storage is distributed).\n\n## NN Field Definition: write_policy\nconcept:: Concept Definition\ntype:: select\noptions:: [mutable, append-only, read-only]\ndescription:: Which kinds of write the instances accept. Absent means the bluepriNNt default, else mutable.\n\n## NN Field Definition: concept\nconcept:: Field Definition\ntype:: string\ndescription:: Name of the owning Concept Definition, list of concepts, or * (required).\n\n## NN Field Definition: type\nconcept:: Field Definition\ntype:: select\noptions:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]\ndescription:: Field type (required).\n\n## NN Field Definition: multiple\nconcept:: Field Definition\ntype:: boolean\ndescription:: Multi-valued field flag (allowed only on select fields).\n\n## NN Field Definition: widget\nconcept:: Field Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Field interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Field Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: options\nconcept:: Field Definition\ntype:: string\ndescription:: Allowed values for select fields (inline array).\n\n## NN Field Definition: transitions\nconcept:: Field Definition\ntype:: string\ndescription:: Declared lifecycle of a select field (inline JSON object mapping a current value \u2014 "" for unset \u2014 to the values it may move to). Every key and every target is one of options, and every option is a key. A write that changes the value must follow a declared edge; writing the value the field already holds is always allowed. Level 2 only: no cascade and no override at kNNowledge level. A field without transitions accepts any option, as before. Transitions are a validity rule, not a concurrency guard.\n\n## NN Field Definition: target_concepts\nconcept:: Field Definition\ntype:: string\ndescription:: Target concepts for reference fields (inline array).\n\n## NN Field Definition: target_blueprint\nconcept:: Field Definition\ntype:: string\ndescription:: Required blueprint name or URL for fields of type knowledge or model.\n\n## NN Field Definition: description\nconcept:: Field Definition\ntype:: string\ndescription:: Human-readable explanation.\n\n## NN Field Definition: source\nconcept:: Matrix Definition\ntype:: string\ndescription:: Source Concept (rows) \xE2\u20AC\u201D required.\n\n## NN Field Definition: target\nconcept:: Matrix Definition\ntype:: string\ndescription:: Target Concept or reserved pseudo-Concept (columns) \xE2\u20AC\u201D required.\n\n## NN Field Definition: values\nconcept:: Matrix Definition\ntype:: string\ndescription:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.\n\n## NN Field Definition: widget\nconcept:: Matrix Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Cell interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Matrix Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: description\nconcept:: Matrix Definition\ntype:: string\ndescription:: Human-readable explanation.\n```\n\n### Bootstrap Axiom\n\nThe metaschema is written in the very syntax it constrains. Its own conformance is\nthe single irreducible axiom of the system: an application **asserts** \xE2\u20AC\u201D it does\nnot derive \xE2\u20AC\u201D that the metaschema\'s `Field Definition` elements are valid\n`Field Definition` instances. Every other conformance check in the ecosystem\n(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF\nbeing defined in MOF and `Ecore.ecore` describing Ecore.\n\n## Self-Description\n\nThis document (`iNNfo_V_0-10-0_NN.md`) is itself a level 1 specification following\ndefiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines\nthe root primitives \xE2\u20AC\u201D plus the mechanical metaschema above \xE2\u20AC\u201D that every\nlevel-2 bluepriNNt instantiates.\n';
var INNFO_V_0_11_0_SPEC_CONTENT = '\uFEFF---\nspec_version: "V_0-11-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-11-0_NN.md"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "iNNfo Meta-bluepriNNt Specification"\ndescription: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, per-concept storage declaration (compact or distributed), per-concept write policy (mutable, append-only or read-only), the closed member set of a concept icon (`icon`, bound to the generated console icon catalog), concept extension (a composite bluepriNNt adding Field Definitions to a Concept it includes), the unified address grammar, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."\nauthor: "innV0 Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \xE2\u20AC\u201D a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# iNNfo Meta-bluepriNNt Specification\n\n## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt\n\n## Philosophy\n\niNNfo is designed around five principles:\n\n1. **Rich specs, lean models**: Specification documents (levels 0\xE2\u20AC\u201C2) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.\n2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.\n3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives \xE2\u20AC\u201D `Concept Definition`, `Field Definition`, and `Matrix Definition` \xE2\u20AC\u201D as ordinary elements in their body. There is no separate declaration format.\n4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system \xE2\u20AC\u201D hierarchy, evaluable matrices, graph edges, and sequences.\n5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.\n\n## Objectives\n\n- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.\n- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.\n- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).\n- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).\n- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).\n- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).\n- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.\n- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.\n- Maintain full human readability and Git-diffability.\n- Ensure that kNNowledge files are lightweight and never duplicate specification content.\n\n## Unified Syntax\n\niNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.\n\n| Construct | Syntax | Example |\n|---|---|---|\n| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |\n| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |\n| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3\xE2\u20AC\u201CH6) | `### NN Layer: Title` |\n| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |\n| Property | `key:: value` (consecutive lines) | `importance:: high` |\n\nA **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.\n\nAn **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).\n\n### Hierarchical Element Headings (Level-3 Documents)\n\nLevel-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.\n\n- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt\'s `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).\n- **Parent Identity**: The child element receives `parentSlug` referencing the parent element\'s slug.\n- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child\'s heading.\n- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.\n\nAn **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.\n\nA **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.\n\n```markdown\n# NN Stakeholders\n\n## NN Stakeholders: Customer\nslug:: customer\nimportance:: high\nneeds:: [speed, accuracy]\nCustomer description text follows the properties.\n```\n\nProperty values follow a small value grammar:\n\n- Plain text \xE2\u20AC\u201D `relationship_model:: Dedicated`\n- Quoted text \xE2\u20AC\u201D `brand_name:: "Acme Inc."`\n- Numbers \xE2\u20AC\u201D `weight:: 90`\n- Booleans \xE2\u20AC\u201D `published:: true`\n- Inline arrays \xE2\u20AC\u201D `options:: [Ideation, MVP, Validation]`\n- Inline objects (JSON) \xE2\u20AC\u201D `config:: {"a": 1}`\n\nThere is exactly ONE syntax. Older documents that use the legacy `_NN` markers or\nfenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.\n\n## Unified Address Grammar\n\nThere is exactly ONE grammar for pointing at a model, an element, a field, a body or a matrix cell. Every typed reference, citation, change target and tool argument uses it. A title is display text and never resolves: the title of an element can change freely without breaking a single reference.\n\n```\naddress   = model-id [ "@" unit ] / relative\nrelative  = "@" unit                      ; only inside a model document, same model\nmodel-id  = head *( "/" slug )\nhead      = 1*alnum *( ( "-" / "_" ) 1*alnum )\nslug      = 1*lower-alnum *( "-" 1*lower-alnum )\nunit      = element [ "&" ( field / "#body" ) ]\n          / slug "&" slug "&" slug        ; matrix cell: matrix & row & column\n          / "concept:" Name [ "&" field ]\n          / "matrix:" slug\n```\n\n| Target | Syntax | Resolves To |\n|---|---|---|\n| Entire model | `model-id` | The model document root |\n| Element | `model-id@element-slug` | One element instance |\n| Element field | `model-id@element-slug&field` | The value of one field |\n| Element body | `model-id@element-slug&#body` | The prose body of one element |\n| Matrix | `model-id@matrix:matrix-slug` | One matrix definition and table |\n| Matrix cell | `model-id@matrix-slug&row-slug&col-slug` | The cell at row and column |\n| Concept | `model-id@concept:Name` | One concept section; `&field` addresses a concept-level field |\n| Same model | `@element-slug` | An element of the model that contains the reference |\n\n- **Model identity.** A `model-id` is hierarchical and derived, never stored. A compact model (`kNNowledge/<stem>_NN.md`) has the stem without its `_NN` suffix as its id. An instance model (see Storage Declaration) has an id made of its container chain and its own slug, for example `villabotijos-today/intro`. The same slug under two containers is two distinct models.\n- **Reserved head.** `specs` is reserved as the head of a model id: `specs/<family>@concept:<Name>` addresses a bluepriNNt definition, not a model.\n- **Typed fields.** A field whose type is `reference`, `knowledge`, `model` or `address` holds addresses only. A relative address (`@slug`) is the canonical form inside the model that holds the element; an absolute address to the same model is not canonical.\n- **Removed forms.** A model addressed by file path, a change document addressed by heading, a WikiLink in a typed Field value (a plain `[[Name]]` or a title-qualified `[[Title :: Name]]`), and a bare title are not addresses. They are rejected naming the form and the address that replaces them.\n- **Raw-file citations.** A citation of a raw file under `sources/`, and of any file that is not a model (sidecars, CSV rows, JSON pointers, plain Markdown), keeps its path grammar: `<path>.<md|csv|json>@<unit>`.\n- **Prose wikilinks.** A `[[target]]` wikilink inside Markdown prose is not a typed reference. It still resolves inside its own model by element slug first, then by display name, and a display name shared by elements of different concepts is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`); qualify it by using the element\'s `slug`.\n- **Resolution.** An address resolves exactly or not at all. An unresolved address reports the candidate model ids that share its last segment, and a stale address names its recorded successor when the history holds one.\n\n## Root Primitives (Metaplantilla Nivel 1)\n\nA level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.\n\n| Primitive | Reserved Concept | Purpose | Instantiation |\n|---|---|---|---|\n| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |\n| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |\n| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |\n| `Concept Extension` | `# NN Concept Extension` | Adds Field Definitions to a Concept the bluepriNNt `includes` (see Concept Extension) | `## NN Concept Extension: <Included Concept>` |\n\n### Concept Definition\n\nDeclares a Concept. The Element name is the Concept name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `type` | `text` \\| `category` \\| `weight` \\| `list` \\| `steps` \\| `sequence` \\| `knowledge` \\| `model` | Representation of the Concept (required) |\n| `icon` | string | Name of an icon in the console icon catalog \u2014 lowercase kebab-case. Closed over the catalog: an absent property means no icon, an empty one is no icon, and a name the catalog does not carry is `INVALID_ICON` |\n| `color` | string | Theme color |\n| `weight` | number | Display priority (higher = more prominent) |\n| `storage` | `compact` \\| `distributed` | Where the instances of the Concept live. Absent means `compact` |\n| `container` | string | Name of the distributed Concept an instance is stored under. Only for `storage:: distributed` |\n| `placement` | string | Folder template of an instance model. Required for `storage:: distributed`, forbidden otherwise |\n| `write_policy` | `mutable` | `append-only` | `read-only` | Which kinds of write the instances of the Concept accept. Absent means the bluepriNNt default, else `mutable` |\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Stakeholders\nslug:: stakeholders\nicon:: users\ntype:: weight\ncolor:: blue\nweight:: 80\n```\n\n#### Storage Declaration\n\nA Concept declares where its instances live. The declaration is per Concept, so one bluepriNNt MAY mix both forms, and it is the only source of truth: no tool infers storage from the shape of a folder.\n\n- `storage:: compact` (the default when the property is absent): the instances are elements of one kNNowledge model.\n- `storage:: distributed`: each instance is the root of its own kNNowledge model, called an **instance model**. The child Concepts of a distributed Concept remain elements of that instance model.\n\n`placement::` is a POSIX path relative to the domaiNN root, ending in `/`. It is made of kebab-case literal segments, exactly one `{slug}` token (the instance slug) and, only when `container::` is declared, `{container}` as the first segment (it expands to the container instance\'s root folder, so containment is physical nesting). A placement MUST NOT contain `..` or a `.`-prefixed segment, MUST NOT use the literals `archive`, `staging`, `specs`, `backups` or `kNNowledge`, and MUST NOT begin with the literal `sources`. A literal after `{slug}` is allowed (`proyectos/{slug}/models/`). The container of a distributed Concept MUST itself be a distributed Concept of the same bluepriNNt, and the chain of containers MUST NOT loop. Two placements of one bluepriNNt MUST NOT be able to match the same folder.\n\n```markdown\n## NN Concept Definition: Series\nslug:: series\ntype:: list\nstorage:: distributed\nplacement:: "series/{slug}/"\n\n## NN Concept Definition: Video\nslug:: video\ntype:: list\nstorage:: distributed\ncontainer:: Series\nplacement:: "{container}/assets/{slug}/"\n```\n\nStorage composes like any other Concept property: a bluepriNNt that `includes` another inherits its declarations unchanged. The declaration changes neither the scope chain nor the way values are inherited.\n\n#### Write Policy\n\nA Concept declares which kinds of write its instances accept. Every write to an instance is one of three kinds: adding an instance, updating one (its fields, text, name or address) or removing one.\n\n- `write_policy:: mutable`: add, update and remove. This is the behavior of a Concept that declares nothing.\n- `write_policy:: append-only`: write once. Instances are added and a value that is still empty may be filled, but a written value is never changed or removed, nor is the instance. Suited to logs, executions and readings.\n- `write_policy:: read-only`: no write. Suited to imported snapshots.\n\nThe policy cascades. A bluepriNNt MAY declare `write_policy` in its frontmatter as the default for the Concepts that declare none, and a Concept declaration overrides that default in either direction. At kNNowledge level, the domaiNN root and its `scope: true` folders MAY declare `write_policy::` in their scope document; such a declaration only keeps or tightens the policy inherited from above (`mutable` > `append-only` > `read-only`), never loosens it, and an isolated scope does not escape it. An unknown value at any level is treated as `read-only`.\n\n```markdown\n## NN Concept Definition: Procedure Execution\nslug:: procedure-execution\ntype:: list\nstorage:: distributed\nplacement:: "executions/{slug}/"\nwrite_policy:: append-only\n```\n\nChanging a Concept\'s write policy is a change to its bluepriNNt, made like any other bluepriNNt change. A tool that writes instances MUST refuse a write the resolved policy does not allow, and MUST NOT write when it cannot read a scope document that could tighten it.\n\n#### Icon\n\n`icon::` names a glyph the console can draw. Its member set is CLOSED and it is not written in this document: the catalog is external, generated and large (2,490 names at the time of writing), so inlining it would make every upstream icon release a new meta-bluepriNNt version and still leave the two halves free to drift.\n\n- **Authority.** The console icon catalog at `iNNfo/specs/bluepriNNts/console/nn-icons.js` is the one member set. `scripts/generate-nn-icons.mjs` writes it from the `lucide-static` package it pins \u2014 one entry per `icons/*.svg`, aliases included \u2014 together with `iNNfo/packages/nn-core/src/schema/icon-names.generated.ts`, the name list the engine validates against. One generator, two halves, so the accepted set and the rendered map cannot disagree.\n- **Form.** A member is lowercase kebab-case (`^[a-z0-9-]+$`): the generator emits Lucide file stems, and a name is matched after trimming and lowercasing. Every name the catalog carries satisfies that form, so the catalog and the accepted set are the same set.\n- **Closed.** An absent `icon::` means no icon, and so does an empty one. A name the catalog does not carry is INVALID (`INVALID_ICON`), never drawn as a placeholder: a generic glyph would hide the typo.\n- **Versioned elsewhere.** Changing an icon is a change to the catalog, made by its generator against a new `lucide-static` pin, not a change to this specification. This document constrains the SHAPE of the value and names where the members live; it MUST NOT enumerate them.\n- **Declaration.** A Field Definition states the authority with `options_source::`, which names the catalog instead of enumerating it in `options::`. It is the only form that expresses a closed set whose members live outside the document, and it is reserved for exactly that: a Field whose members are this document\'s own `options::` uses `options::`.\n\n### Field Definition\n\nDeclares a typed Field of a Concept. The Element name is the Field name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |\n| `type` | `string` \\| `number` \\| `boolean` \\| `select` \\| `reference` \\| `markdown_inline` \\| `markdown_file` \\| `image` \\| `file` \\| `video` \\| `audio` \\| `url` \\| `knowledge` \\| `model` \\| `address` \\| `citation` | Field type (required) |\n| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Field interaction widget |\n| `widget_config` | object | Widget configuration parameters (JSON object) |\n| `options` | array | Allowed values for `select` fields |\n| `transitions` | object | Declared lifecycle of a `select` field: current value (`""` = unset) to the values it may move to. Every key and target is one of `options`, and every option is a key |\n| `target_concepts` | array | Target concepts for `reference` fields |\n| `description` | string | Human-readable explanation |\n| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |\n\n```markdown\n# NN Field Definition\n\n## NN Field Definition: status\nconcept:: Stakeholders\ntype:: select\noptions:: [Ideation, MVP, Validation]\ntransitions:: {"": ["Ideation"], "Ideation": ["MVP", "Validation"], "MVP": ["Validation"], "Validation": []}\n\nA `select` field MAY declare `transitions` as an inline JSON object. The declaration is normative:\nevery key MUST be `""` or one of `options`, every target MUST be one of `options`, and every option\nMUST be a key (a terminal value states `[]` instead of being omitted). At apply, a write that changes\nthe value of such a field MUST follow a declared edge (`TRANSITION_NOT_ALLOWED` otherwise); writing\nthe value the field already holds is always allowed and never checked. An `add_element` writes its\ninitial fields from `""`. Transitions are level 2 only \u2014 no cascade and no override at kNNowledge\nlevel \u2014 and they are a validity rule over new writes, never a schema for history: a model whose\nvalue was set before the declaration stays valid. A field without `transitions` accepts any option.\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\n```\n\n**Reference Fields (`type:: reference`).** A value of a Field declared `type:: reference` is an address, never a title, a bare name or a WikiLink: `@<slug>` for an element of the model that holds it (e.g. `location:: @dining-room`), or `<hierarchical-id>@<slug>` for an element of another model. The WikiLink form `[[Target Element]]` is a removed form; a `type:: reference` value that starts with `[[` or ends with `]]` MUST be rejected with `ADDRESS_MALFORMED`, with a hint naming the address that replaces it (`@<slug>` inside this model, `<hierarchical-id>@<slug>` across models), and MUST NOT be resolved by name. Prose wikilinks are unaffected (see Prose wikilinks).\n\n**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document\'s `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges \xE2\u20AC\u201D a diamond is not a cycle.\n\n**Citation Fields (`type:: citation`).** A Field declared `type:: citation` is RESERVED for the changes collection: the ONE allowed citation is `changes.evidence`, the provenance of an applied change. A kNNowledge document MUST NOT declare its own citation Field, and MUST NOT write the reserved `sources::`/`source::` property: a unit declares no provenance of its own, because its history, origin and drift are derived from the applied changes. The fields `type` may take are otherwise unchanged; `address` remains valid everywhere.\n\n**Reserved `sources::`.** `sources::` (and its singular `source::`) is reserved and banned on L3. A kNNowledge document that carries it is INVALID (`SOURCES_FIELD_BANNED`); a document that declares a `type:: citation` field is INVALID (`CITATION_FIELD_BANNED`). Evidence lives in the change that set the value, never in the model.\n\n**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.\n\n**Cross-Knowledge References.** A `reference` Field MAY target an Element of another kNNowledge document in the same domaiNN with the absolute address `<hierarchical-id>@<element-slug>`. The title-qualified wikilink `[[Document Title :: Element Name]]` and the bare `[[model_slug@element-slug]]` wikilink are removed forms rejected with `ADDRESS_MALFORMED`, like every other wikilink used as a typed reference value.\n\n### Matrix Definition\n\nDeclares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `source` | string | Source Concept (rows) \xE2\u20AC\u201D required |\n| `target` | string | Target Concept or reserved pseudo-Concept (columns) \xE2\u20AC\u201D required |\n| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Cell interaction widget |\n| `widget_config` | object | Widget-specific configuration \xE2\u20AC\u201D see Widget Configuration |\n| `description` | string | Human-readable explanation |\n\n```markdown\n# NN Matrix Definition\n\n## NN Matrix Definition: problems-value propositions matrix\nslug:: problems-value-propositions\nsource:: Problems\ntarget:: Value propositions\nwidget:: set\nvalues:: [Max, Very High, High]\n```\n\n### Widget Configuration\n\n`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell\ninteraction widget. It MUST be valid JSON on a single line.\n\n| Widget | Key | Type | Default | Description |\n|---|---|---|---|---|\n| `scale` | `min` | number | `0` | Minimum numeric score |\n| | `max` | number | `100` | Maximum numeric score |\n| | `step` | number | `1` | Step increment |\n| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |\n| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |\n| `cycle` | (none) | | | Cycle through values in order |\n| `boolean` | `true_label` | string | `"X"` | Display text when true |\n| | `false_label` | string | `"-"` | Display text when false |\n| `text` | `max_length` | number | `200` | Character limit for cell input |\n\n### Free Matrices\n\nAn evaluable relationship between two domain Concepts (e.g. `Problems` \xC3\u2014 `Value propositions`).\n\n```markdown\n# NN matrices: problems-value propositions matrix\n\n| Problems | Solution A | Solution B |\n|---|---|---|\n| High latency | Max | High |\n| Data loss | Max | Very High |\n```\n\n### Relationship Types Block (Frontmatter)\n\nLevel-2 bluepriNNts MAY declare custom graph edge types in frontmatter under\n`relationship_types:`. A relationship type defines a typed directed connection\nbetween elements.\n\n```yaml\n---\nrelationship_types:\n  depends_on:\n    directed: true\n    label: "Depends on"\n    inverse: "Required by"\n    color: "#e06c75"\n    style: "dashed"\n  influences:\n    directed: true\n    label: "Influences"\n    color: "#61afef"\n    style: "solid"\n---\n```\n\nGraph edges are written in the kNNowledge document\'s element section using `->` syntax:\n\n```markdown\n## NN Work: Deploy\ndepends_on -> [[Build]]\ninfluences -> [[Monitoring]]\n```\n\n### Custom Guidance Headings in BluepriNNts\n\nLevel-2 bluepriNNts MAY include prose documentation sections after the schema definitions.\nThese sections provide human-readable guidance for authors and AI assistants filling out\nkNNowledge documents based on the bluepriNNt.\n\nTo prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use\nregular Markdown headings (without the `NN` token) for guidance sections:\n\n```markdown\n# Concept Guidance Documentation\n\n## Stakeholders\n### Summary\nStakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.\n\n### Identification Strategy\n1. Identify direct users who interact with the system daily.\n2. Identify decision makers who approve funding and strategy.\n3. Identify external parties subject to compliance or regulation.\n\n### Fields Reference\n- `importance`: Relative business impact (high, medium, low).\n- `needs`: Bulleted list of explicit operational requirements.\n```\n\n- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).\n- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).\n\n## Level 2 BluepriNNt Structure\n\nA level 2 bluepriNNt MUST follow this structure:\n\nFrontmatter:\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-5-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-11-0_NN.md"\ntitle: "<BluepriNNt Title>"\nblueprint_name: "<blueprint-name>"\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \xE2\u20AC\u201D additive schema composition\n  - name: "<blueprint>"\n    url: "<immutable-URL>"\nrelationship_types:              # OPTIONAL \xE2\u20AC\u201D custom graph edges\n  ...\n---\n```\n\n### Schema Composition (`includes`)\n\nA level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to\npeer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into\nthe including bluepriNNt additively.\n\n#### Collision Rules\n\nWhen two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a\nDefinition with the same name:\n\n1. If their canonical forms are **identical**, the collision is resolved cleanly: they\n   carry a shared Definition and still compose.\n2. If their canonical forms **differ**, it is a validation ERROR that MUST name\n   both source documents and the Definition.\n\nThe **canonical form** of a Definition is its parsed body with: property order\nnormalized, surrounding whitespace in values trimmed, and set-like arrays\n(`options`, `target_concepts`) treated as order-insensitive. Every\nactual value \xE2\u20AC\u201D `type`, `source`, `target`, `values`, `weight`,\n`description`, a Concept\'s Field set, etc. \xE2\u20AC\u201D is significant. This rule applies\nacross the whole `includes` graph (transitively, depth-first, left to right); the\n`includes` cycle check is unaffected (a diamond is not a cycle).\n\nA Field Definition added by a Concept Extension is not a redeclaration of a Definition: it\nfollows the field-name rules of the Concept Extension section below, which reuse this same\ncanonical form.\n\n### Concept Extension\n\nA composite bluepriNNt adds fields to a Concept it does not own with a **Concept\nExtension**. Two needs, two answers: **the same type with more fields** is a Concept\nExtension; **a genuinely new type** is a new Concept Definition in the composite\nbluepriNNt, related to the included one. Redeclaring the included Concept with more fields\nis not an extension: it is a Definition with a different canonical form, and therefore an\nERROR under the Collision Rules above.\n\n```markdown\n---\nblueprint_name: "rock-bands"\nincludes:\n  - name: "bands"\n    url: "<immutable-URL>"\n---\n\n# NN Concept Extension\n\n## NN Concept Extension: Band\nslug:: band\n\n# NN Field Definition\n\n## NN Field Definition: subgenre\nconcept:: Band\ntype:: string\n\n## NN Field Definition: decade\nconcept:: Band\ntype:: number\n```\n\nThe Element name of a `## NN Concept Extension:` element is the name of the extended\nConcept. A Field Definition of the composite bluepriNNt whose `concept::` names an extended\nConcept is an **extension field** of that Concept.\n\n1. **Target.** A Concept Extension MUST target a Concept that exists in the bluepriNNt\'s\n   `includes` closure. A Concept Extension whose target is not in that closure \u2014 including\n   a Concept the extending bluepriNNt declares itself \u2014 is a validation ERROR\n   (`EXTENSION_TARGET_UNKNOWN`).\n2. **Add only.** A Concept Extension MUST only add Field Definitions. It MUST NOT remove,\n   rename or redefine a field of the target, and MUST NOT change the target\'s `storage`,\n   `container`, `placement`, `write_policy` or `icon`. A Concept Extension element that\n   carries any Concept Definition property other than `slug` is a validation ERROR\n   (`EXTENSION_PROPERTY_FORBIDDEN`).\n3. **No shadowing.** An extension field whose name already exists on the target \u2014 declared\n   by the target\'s own bluepriNNt or by another Concept Extension \u2014 is a validation ERROR\n   (`EXTENSION_FIELD_COLLISION`) that MUST name both source documents and the field. The one\n   exception is rule 5\'s identical case.\n4. **Same instances.** An instance of an extended Concept remains an instance of the\n   original Concept: the same hierarchical id, the same placement and the same console\n   views. Extension fields render as ordinary fields of that Concept.\n5. **Upstream gains the same name.** When an included bluepriNNt declares a field with the\n   name of an extension field of the same Concept \u2014 typically after an upstream update:\n   - if both Field Definitions have the **identical canonical form** (the rule `includes`\n     uses above), they merge into one field, and the extension field MUST be reported as\n     redundant at info severity (`EXTENSION_FIELD_REDUNDANT`), suggesting its removal;\n   - if they **differ**, `validate_blueprint` and `nn-update` MUST report an ERROR\n     (`EXTENSION_FIELD_COLLISION`) offering two explicit resolutions: rename the local field\n     (with a reconcile of its values), or drop it in favor of the upstream field.\n6. **Composition.** Extensions compose transitively like `includes`: depth-first, left to\n   right. The `includes` cycle check is unchanged.\n7. **Upstream is unaware.** Upstream procedures, skills and validators MUST ignore extension\n   fields they do not know; only the composite bluepriNNt validates them. An upstream update\n   MUST NOT fail because a consumer extended it. A kNNowledge instance validated against the\n   upstream bluepriNNt that carries an extension field the upstream does not declare MUST be\n   accepted silently: no error and no warning.\n8. **One target.** An extension field MUST name exactly one Concept in `concept::`. An\n   extension field whose `concept::` is `*` or an array is a validation ERROR\n   (`EXTENSION_FIELD_TARGET_AMBIGUOUS`).\n\nScenarios for rules 7 and 8:\n\n- GIVEN a model whose `parent_spec` is `bands` holding a `Band` instance with\n  `subgenre:: punk`, a field only `rock-bands` declares; WHEN the model is validated against\n  `bands`; THEN no error and no warning is reported for `subgenre`.\n- GIVEN `rock-bands` declaring `## NN Concept Extension: Band` and a Field Definition\n  `subgenre` with `concept:: [Band, Album]`; WHEN `validate_blueprint` runs; THEN it reports\n  `EXTENSION_FIELD_TARGET_AMBIGUOUS` naming `subgenre`.\n\nBody:\n\n```markdown\n> [!NOTE]\n> This is an **iNNfo document**...\n\n# NN index\n* [[...]]  (the blueprint\'s root concepts)\n\n# NN Concept Definition\n## NN Concept Definition: <Concept>\nslug:: <concept-slug>\nicon:: <icon>\ntype:: <type>\ncolor:: <color>\nweight:: <n>\n\n# NN Field Definition\n## NN Field Definition: <Field>\nslug:: <field-slug>\nconcept:: <Concept>\ntype:: <type>\noptions:: [...]\ntarget_concepts:: [...]\n\n# NN Matrix Definition\n## NN Matrix Definition: <Matrix>\nslug:: <matrix-slug>\nsource:: <Concept>\ntarget:: <Concept>\nvalues:: [..]\nwidget:: set\n\n# NN Concept Extension               (OPTIONAL \u2014 only for a Concept in the includes closure)\n## NN Concept Extension: <Included Concept>\nslug:: <concept-slug>\n\n# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)\n# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)\n```\n\n## Level 3 kNNowledge Structure (Lightweight)\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-11-0_NN.md"\nmodel_slug: "<model-slug>"\nworkspace_id: "<workspace-id>"\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n\n> [!NOTE]\n> ...\n# NN index\n...\n# NN Concept\ntags:: [inherited-tag]\n\n## NN Concept: Element\nslug:: <element-slug>\nkey:: value\n...\n```\n\n## DomaiNN Structure\n\nAn iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a\n`domaiNN_NN.md` (or root index) file at the DomaiNN root.\n\nStandard directory conventions:\n- `knowledge_dir`: `kNNowledge/`\n- `blueprints_dir`: `specs/bluepriNNts/`\n\n## Immutable Versioning Policy\n\n- **Published specs are frozen.** Once a specification version is released, its file is\n  never modified. Corrections or improvements require a new spec version.\n- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document\n  adapted to the new version.\n- **Parent chain resolution** always resolves to the version the document was authored\n  against.\n\n## Removed Constructs\n\nThe following are NOT part of iNNfo:\n\n- **FOLDER mode / `_F` markers** \xE2\u20AC\u201D documents are single files using `NN` markers only.\n- **Hierarchy matrices** \xE2\u20AC\u201D hierarchy is expressed only through the index block.\n- **`_FORMAT.md` filenames** \xE2\u20AC\u201D the canonical suffix is `_NN.md`.\n- **`* _NN` element bullets and fenced ```yaml property blocks** \xE2\u20AC\u201D replaced by the\n  unified `## NN` headings and `key:: value` properties.\n- **Marker Definition and item-markers matrix** \xE2\u20AC\u201D replaced by typed Field Definitions and concept-level values.\n- **`specializes:` in bluepriNNt frontmatter** \u2014 reserved and inert since it was introduced,\n  never read by any tool; removed from the grammar. More fields on an included Concept is a\n  Concept Extension; a genuinely new type is a new Concept Definition related to the\n  included one. A bluepriNNt whose `parent_spec` is this version or later and whose\n  frontmatter declares `specializes:` MUST be reported as a validation ERROR\n  (`SPECIALIZES_REMOVED`). Scenario: GIVEN a bluepriNNt pinned to `iNNfo_V_0-11-0` whose\n  frontmatter declares `specializes: "bands"`; WHEN `validate_blueprint` runs; THEN it reports\n  `SPECIALIZES_REMOVED`.\n\n## Metaschema (Self-Description)\n\nThe root primitives are described by the prose tables above **and** expressed\nmechanically, in iNNfo\'s own syntax, by the metaschema below. An application MUST\nbe able to validate any level-2 bluepriNNt by resolving this metaschema and checking\nthe bluepriNNt\'s `\xE2\u20AC\xA6 Definition` elements against it.\n\n### The Metaschema\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Concept Definition\ntype:: list\n\n## NN Concept Definition: Field Definition\ntype:: list\n\n## NN Concept Definition: Matrix Definition\ntype:: list\n\n## NN Concept Definition: Concept Extension\ntype:: list\n\n# NN Field Definition\n\n## NN Field Definition: type\nconcept:: Concept Definition\ntype:: select\noptions:: [text, category, weight, list, steps, sequence, knowledge, model]\ndescription:: Representation of the Concept (required).\n\n## NN Field Definition: icon\nconcept:: Concept Definition\ntype:: string\noptions_source:: console icon catalog (iNNfo/specs/bluepriNNts/console/nn-icons.js)\ndescription:: Name of an icon in the console icon catalog: lowercase kebab-case, closed over the catalog. Absent or empty means no icon; a name the catalog does not carry is INVALID_ICON.\n\n## NN Field Definition: color\nconcept:: Concept Definition\ntype:: string\ndescription:: Theme color.\n\n## NN Field Definition: weight\nconcept:: Concept Definition\ntype:: string\ndescription:: Display priority (higher = more prominent).\n\n## NN Field Definition: storage\nconcept:: Concept Definition\ntype:: select\noptions:: [compact, distributed]\ndescription:: Where the instances of the Concept live. Absent means compact.\n\n## NN Field Definition: container\nconcept:: Concept Definition\ntype:: string\ndescription:: Name of the distributed Concept an instance is stored under.\n\n## NN Field Definition: placement\nconcept:: Concept Definition\ntype:: string\ndescription:: Folder template of an instance model (required when storage is distributed).\n\n## NN Field Definition: write_policy\nconcept:: Concept Definition\ntype:: select\noptions:: [mutable, append-only, read-only]\ndescription:: Which kinds of write the instances accept. Absent means the bluepriNNt default, else mutable.\n\n## NN Field Definition: concept\nconcept:: Field Definition\ntype:: string\ndescription:: Name of the owning Concept Definition, list of concepts, or * (required).\n\n## NN Field Definition: type\nconcept:: Field Definition\ntype:: select\noptions:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]\ndescription:: Field type (required).\n\n## NN Field Definition: multiple\nconcept:: Field Definition\ntype:: boolean\ndescription:: Multi-valued field flag (allowed only on select fields).\n\n## NN Field Definition: widget\nconcept:: Field Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Field interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Field Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: options\nconcept:: Field Definition\ntype:: string\ndescription:: Allowed values for select fields (inline array).\n\n## NN Field Definition: transitions\nconcept:: Field Definition\ntype:: string\ndescription:: Declared lifecycle of a select field (inline JSON object mapping a current value \u2014 "" for unset \u2014 to the values it may move to). Every key and every target is one of options, and every option is a key. A write that changes the value must follow a declared edge; writing the value the field already holds is always allowed. Level 2 only: no cascade and no override at kNNowledge level. A field without transitions accepts any option, as before. Transitions are a validity rule, not a concurrency guard.\n\n## NN Field Definition: target_concepts\nconcept:: Field Definition\ntype:: string\ndescription:: Target concepts for reference fields (inline array).\n\n## NN Field Definition: target_blueprint\nconcept:: Field Definition\ntype:: string\ndescription:: Required blueprint name or URL for fields of type knowledge or model.\n\n## NN Field Definition: description\nconcept:: Field Definition\ntype:: string\ndescription:: Human-readable explanation.\n\n## NN Field Definition: source\nconcept:: Matrix Definition\ntype:: string\ndescription:: Source Concept (rows) \xE2\u20AC\u201D required.\n\n## NN Field Definition: target\nconcept:: Matrix Definition\ntype:: string\ndescription:: Target Concept or reserved pseudo-Concept (columns) \xE2\u20AC\u201D required.\n\n## NN Field Definition: values\nconcept:: Matrix Definition\ntype:: string\ndescription:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.\n\n## NN Field Definition: widget\nconcept:: Matrix Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Cell interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Matrix Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: description\nconcept:: Matrix Definition\ntype:: string\ndescription:: Human-readable explanation.\n```\n\n### Bootstrap Axiom\n\nThe metaschema is written in the very syntax it constrains. Its own conformance is\nthe single irreducible axiom of the system: an application **asserts** \xE2\u20AC\u201D it does\nnot derive \xE2\u20AC\u201D that the metaschema\'s `Field Definition` elements are valid\n`Field Definition` instances. Every other conformance check in the ecosystem\n(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF\nbeing defined in MOF and `Ecore.ecore` describing Ecore.\n\n## Self-Description\n\nThis document (`iNNfo_V_0-11-0_NN.md`) is itself a level 1 specification following\ndefiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines\nthe root primitives \xE2\u20AC\u201D plus the mechanical metaschema above \xE2\u20AC\u201D that every\nlevel-2 bluepriNNt instantiates.\n';
var INNFO_V_0_12_0_SPEC_CONTENT = '\uFEFF---\nspec_version: "V_0-12-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-12-0_NN.md"\nlevel: 1\nparent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"\ntitle: "iNNfo Meta-bluepriNNt Specification"\ndescription: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, per-concept storage declaration (compact or distributed), per-concept write policy (mutable, append-only or read-only), the closed member set of a concept icon (`icon`, bound to the generated console icon catalog), concept extension (a composite bluepriNNt adding Field Definitions to a Concept it includes), conditions on declared transitions (`conditions`), the unified address grammar, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."\nauthor: "innV0 Team"\nstatus: "Draft"\n---\n\n> [!NOTE]\n> This is an **iNNfo document** \xE2\u20AC\u201D a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).\n\n# iNNfo Meta-bluepriNNt Specification\n\n## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt\n\n## Philosophy\n\niNNfo is designed around five principles:\n\n1. **Rich specs, lean models**: Specification documents (levels 0\xE2\u20AC\u201C2) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.\n2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.\n3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives \xE2\u20AC\u201D `Concept Definition`, `Field Definition`, and `Matrix Definition` \xE2\u20AC\u201D as ordinary elements in their body. There is no separate declaration format.\n4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system \xE2\u20AC\u201D hierarchy, evaluable matrices, graph edges, and sequences.\n5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.\n\n## Objectives\n\n- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.\n- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.\n- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).\n- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).\n- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).\n- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).\n- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.\n- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.\n- Maintain full human readability and Git-diffability.\n- Ensure that kNNowledge files are lightweight and never duplicate specification content.\n\n## Unified Syntax\n\niNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.\n\n| Construct | Syntax | Example |\n|---|---|---|\n| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |\n| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |\n| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3\xE2\u20AC\u201CH6) | `### NN Layer: Title` |\n| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |\n| Property | `key:: value` (consecutive lines) | `importance:: high` |\n\nA **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.\n\nAn **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).\n\n### Hierarchical Element Headings (Level-3 Documents)\n\nLevel-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.\n\n- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt\'s `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).\n- **Parent Identity**: The child element receives `parentSlug` referencing the parent element\'s slug.\n- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child\'s heading.\n- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.\n\nAn **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.\n\nA **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.\n\n```markdown\n# NN Stakeholders\n\n## NN Stakeholders: Customer\nslug:: customer\nimportance:: high\nneeds:: [speed, accuracy]\nCustomer description text follows the properties.\n```\n\nProperty values follow a small value grammar:\n\n- Plain text \xE2\u20AC\u201D `relationship_model:: Dedicated`\n- Quoted text \xE2\u20AC\u201D `brand_name:: "Acme Inc."`\n- Numbers \xE2\u20AC\u201D `weight:: 90`\n- Booleans \xE2\u20AC\u201D `published:: true`\n- Inline arrays \xE2\u20AC\u201D `options:: [Ideation, MVP, Validation]`\n- Inline objects (JSON) \xE2\u20AC\u201D `config:: {"a": 1}`\n\nThere is exactly ONE syntax. Older documents that use the legacy `_NN` markers or\nfenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.\n\n## Unified Address Grammar\n\nThere is exactly ONE grammar for pointing at a model, an element, a field, a body or a matrix cell. Every typed reference, citation, change target and tool argument uses it. A title is display text and never resolves: the title of an element can change freely without breaking a single reference.\n\n```\naddress   = model-id [ "@" unit ] / relative\nrelative  = "@" unit                      ; only inside a model document, same model\nmodel-id  = head *( "/" slug )\nhead      = 1*alnum *( ( "-" / "_" ) 1*alnum )\nslug      = 1*lower-alnum *( "-" 1*lower-alnum )\nunit      = element [ "&" ( field / "#body" ) ]\n          / slug "&" slug "&" slug        ; matrix cell: matrix & row & column\n          / "concept:" Name [ "&" field ]\n          / "matrix:" slug\n```\n\n| Target | Syntax | Resolves To |\n|---|---|---|\n| Entire model | `model-id` | The model document root |\n| Element | `model-id@element-slug` | One element instance |\n| Element field | `model-id@element-slug&field` | The value of one field |\n| Element body | `model-id@element-slug&#body` | The prose body of one element |\n| Matrix | `model-id@matrix:matrix-slug` | One matrix definition and table |\n| Matrix cell | `model-id@matrix-slug&row-slug&col-slug` | The cell at row and column |\n| Concept | `model-id@concept:Name` | One concept section; `&field` addresses a concept-level field |\n| Same model | `@element-slug` | An element of the model that contains the reference |\n\n- **Model identity.** A `model-id` is hierarchical and derived, never stored. A compact model (`kNNowledge/<stem>_NN.md`) has the stem without its `_NN` suffix as its id. An instance model (see Storage Declaration) has an id made of its container chain and its own slug, for example `villabotijos-today/intro`. The same slug under two containers is two distinct models.\n- **Reserved head.** `specs` is reserved as the head of a model id: `specs/<family>@concept:<Name>` addresses a bluepriNNt definition, not a model.\n- **Typed fields.** A field whose type is `reference`, `knowledge`, `model` or `address` holds addresses only. A relative address (`@slug`) is the canonical form inside the model that holds the element; an absolute address to the same model is not canonical.\n- **Removed forms.** A model addressed by file path, a change document addressed by heading, a WikiLink in a typed Field value (a plain `[[Name]]` or a title-qualified `[[Title :: Name]]`), and a bare title are not addresses. They are rejected naming the form and the address that replaces them.\n- **Raw-file citations.** A citation of a raw file under `sources/`, and of any file that is not a model (sidecars, CSV rows, JSON pointers, plain Markdown), keeps its path grammar: `<path>.<md|csv|json>@<unit>`.\n- **Prose wikilinks.** A `[[target]]` wikilink inside Markdown prose is not a typed reference. It still resolves inside its own model by element slug first, then by display name, and a display name shared by elements of different concepts is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`); qualify it by using the element\'s `slug`.\n- **Resolution.** An address resolves exactly or not at all. An unresolved address reports the candidate model ids that share its last segment, and a stale address names its recorded successor when the history holds one.\n\n## Root Primitives (Metaplantilla Nivel 1)\n\nA level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.\n\n| Primitive | Reserved Concept | Purpose | Instantiation |\n|---|---|---|---|\n| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |\n| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |\n| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |\n| `Concept Extension` | `# NN Concept Extension` | Adds Field Definitions to a Concept the bluepriNNt `includes` (see Concept Extension) | `## NN Concept Extension: <Included Concept>` |\n\n### Concept Definition\n\nDeclares a Concept. The Element name is the Concept name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `type` | `text` \\| `category` \\| `weight` \\| `list` \\| `steps` \\| `sequence` \\| `knowledge` \\| `model` | Representation of the Concept (required) |\n| `icon` | string | Name of an icon in the console icon catalog \u2014 lowercase kebab-case. Closed over the catalog: an absent property means no icon, an empty one is no icon, and a name the catalog does not carry is `INVALID_ICON` |\n| `color` | string | Theme color |\n| `weight` | number | Display priority (higher = more prominent) |\n| `storage` | `compact` \\| `distributed` | Where the instances of the Concept live. Absent means `compact` |\n| `container` | string | Name of the distributed Concept an instance is stored under. Only for `storage:: distributed` |\n| `placement` | string | Folder template of an instance model. Required for `storage:: distributed`, forbidden otherwise |\n| `write_policy` | `mutable` | `append-only` | `read-only` | Which kinds of write the instances of the Concept accept. Absent means the bluepriNNt default, else `mutable` |\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Stakeholders\nslug:: stakeholders\nicon:: users\ntype:: weight\ncolor:: blue\nweight:: 80\n```\n\n#### Storage Declaration\n\nA Concept declares where its instances live. The declaration is per Concept, so one bluepriNNt MAY mix both forms, and it is the only source of truth: no tool infers storage from the shape of a folder.\n\n- `storage:: compact` (the default when the property is absent): the instances are elements of one kNNowledge model.\n- `storage:: distributed`: each instance is the root of its own kNNowledge model, called an **instance model**. The child Concepts of a distributed Concept remain elements of that instance model.\n\n`placement::` is a POSIX path relative to the domaiNN root, ending in `/`. It is made of kebab-case literal segments, exactly one `{slug}` token (the instance slug) and, only when `container::` is declared, `{container}` as the first segment (it expands to the container instance\'s root folder, so containment is physical nesting). A placement MUST NOT contain `..` or a `.`-prefixed segment, MUST NOT use the literals `archive`, `staging`, `specs`, `backups` or `kNNowledge`, and MUST NOT begin with the literal `sources`. A literal after `{slug}` is allowed (`proyectos/{slug}/models/`). The container of a distributed Concept MUST itself be a distributed Concept of the same bluepriNNt, and the chain of containers MUST NOT loop. Two placements of one bluepriNNt MUST NOT be able to match the same folder.\n\n```markdown\n## NN Concept Definition: Series\nslug:: series\ntype:: list\nstorage:: distributed\nplacement:: "series/{slug}/"\n\n## NN Concept Definition: Video\nslug:: video\ntype:: list\nstorage:: distributed\ncontainer:: Series\nplacement:: "{container}/assets/{slug}/"\n```\n\nStorage composes like any other Concept property: a bluepriNNt that `includes` another inherits its declarations unchanged. The declaration changes neither the scope chain nor the way values are inherited.\n\n#### Write Policy\n\nA Concept declares which kinds of write its instances accept. Every write to an instance is one of three kinds: adding an instance, updating one (its fields, text, name or address) or removing one.\n\n- `write_policy:: mutable`: add, update and remove. This is the behavior of a Concept that declares nothing.\n- `write_policy:: append-only`: write once. Instances are added and a value that is still empty may be filled, but a written value is never changed or removed, nor is the instance. Suited to logs, executions and readings.\n- `write_policy:: read-only`: no write. Suited to imported snapshots.\n\nThe policy cascades. A bluepriNNt MAY declare `write_policy` in its frontmatter as the default for the Concepts that declare none, and a Concept declaration overrides that default in either direction. At kNNowledge level, the domaiNN root and its `scope: true` folders MAY declare `write_policy::` in their scope document; such a declaration only keeps or tightens the policy inherited from above (`mutable` > `append-only` > `read-only`), never loosens it, and an isolated scope does not escape it. An unknown value at any level is treated as `read-only`.\n\n```markdown\n## NN Concept Definition: Procedure Execution\nslug:: procedure-execution\ntype:: list\nstorage:: distributed\nplacement:: "executions/{slug}/"\nwrite_policy:: append-only\n```\n\nChanging a Concept\'s write policy is a change to its bluepriNNt, made like any other bluepriNNt change. A tool that writes instances MUST refuse a write the resolved policy does not allow, and MUST NOT write when it cannot read a scope document that could tighten it.\n\n#### Icon\n\n`icon::` names a glyph the console can draw. Its member set is CLOSED and it is not written in this document: the catalog is external, generated and large (2,490 names at the time of writing), so inlining it would make every upstream icon release a new meta-bluepriNNt version and still leave the two halves free to drift.\n\n- **Authority.** The console icon catalog at `iNNfo/specs/bluepriNNts/console/nn-icons.js` is the one member set. `scripts/generate-nn-icons.mjs` writes it from the `lucide-static` package it pins \u2014 one entry per `icons/*.svg`, aliases included \u2014 together with `iNNfo/packages/nn-core/src/schema/icon-names.generated.ts`, the name list the engine validates against. One generator, two halves, so the accepted set and the rendered map cannot disagree.\n- **Form.** A member is lowercase kebab-case (`^[a-z0-9-]+$`): the generator emits Lucide file stems, and a name is matched after trimming and lowercasing. Every name the catalog carries satisfies that form, so the catalog and the accepted set are the same set.\n- **Closed.** An absent `icon::` means no icon, and so does an empty one. A name the catalog does not carry is INVALID (`INVALID_ICON`), never drawn as a placeholder: a generic glyph would hide the typo.\n- **Versioned elsewhere.** Changing an icon is a change to the catalog, made by its generator against a new `lucide-static` pin, not a change to this specification. This document constrains the SHAPE of the value and names where the members live; it MUST NOT enumerate them.\n- **Declaration.** A Field Definition states the authority with `options_source::`, which names the catalog instead of enumerating it in `options::`. It is the only form that expresses a closed set whose members live outside the document, and it is reserved for exactly that: a Field whose members are this document\'s own `options::` uses `options::`.\n\n### Field Definition\n\nDeclares a typed Field of a Concept. The Element name is the Field name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |\n| `type` | `string` \\| `number` \\| `boolean` \\| `select` \\| `reference` \\| `markdown_inline` \\| `markdown_file` \\| `image` \\| `file` \\| `video` \\| `audio` \\| `url` \\| `knowledge` \\| `model` \\| `address` \\| `citation` | Field type (required) |\n| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Field interaction widget |\n| `widget_config` | object | Widget configuration parameters (JSON object) |\n| `options` | array | Allowed values for `select` fields |\n| `transitions` | object | Declared lifecycle of a `select` field: current value (`""` = unset) to the values it may move to. Every key and target is one of `options`, and every option is a key |\n| `conditions` | object | Conditions of a field with `transitions`: target value to a list of expressions (see Conditions) |\n| `template` | string | The Template a `type:: file` field is rendered from, as `<model>@<element>`. Valid only on `type:: file` |\n| `target_concepts` | array | Target concepts for `reference` fields |\n| `description` | string | Human-readable explanation |\n| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |\n\n```markdown\n# NN Field Definition\n\n## NN Field Definition: status\nconcept:: Stakeholders\ntype:: select\noptions:: [Ideation, MVP, Validation]\ntransitions:: {"": ["Ideation"], "Ideation": ["MVP", "Validation"], "MVP": ["Validation"], "Validation": []}\n\nA `select` field MAY declare `transitions` as an inline JSON object. The declaration is normative:\nevery key MUST be `""` or one of `options`, every target MUST be one of `options`, and every option\nMUST be a key (a terminal value states `[]` instead of being omitted). At apply, a write that changes\nthe value of such a field MUST follow a declared edge (`TRANSITION_NOT_ALLOWED` otherwise); writing\nthe value the field already holds is always allowed and never checked. An `add_element` writes its\ninitial fields from `""`. Transitions are level 2 only \u2014 no cascade and no override at kNNowledge\nlevel \u2014 and they are a validity rule over new writes, never a schema for history: a model whose\nvalue was set before the declaration stays valid. A field without `transitions` accepts any option.\n\n**Conditions.** A field that declares `transitions` MAY declare `conditions`, an inline JSON object\nfrom a target value to a list of expressions. Every key MUST be one of `options` and every expression\nMUST parse (`CONDITIONS_INVALID` otherwise).\n\n```markdown\nconditions:: {"sent": ["document not outdated"], "signed": ["document.origin = received"]}\n```\n\nAn expression is one or more tests joined by `and`:\n\n- `<field> <operator> <value>`, with `=`, `!=`, `<`, `<=`, `>` or `>=`. Two numbers compare as numbers,\n  anything else as text. A value that holds `and`, `or` or an operator is written in double quotes.\n- `<field> empty` and `<field> not empty`.\n- `<file field> outdated`, `<file field> not outdated` and `<file field>.origin = <origin>`, over the\n  current version of a `type:: file` field.\n- `all <Concept>.<test>`, which applies a test to every element of that Concept nested in the element.\n\nAt apply, a write that changes the field to a value with conditions is checked against the element as the\nwhole changeset leaves it. An undeclared edge is always refused. An unmet condition is refused with\n`CONDITION_UNMET` unless the changeset carries the provenance of a person and the change gives a reason in\n`notes`; the applied change then records what was unmet.\n\nA state listed in `conditions`, even with an empty list, vouches for the content it was reached with. When a\nlater changeset changes the element, what is nested in it or its files, the element is reported as\n`OBJECT_CHANGED_SINCE_STATE`, and leaving that state needs a person with a reason\n(`STATE_CHANGE_PENDING_NOTICE` otherwise). A state not listed reports nothing.\n\n## NN Field Definition: tags\nconcept:: *\ntype:: select\nmultiple:: true\n```\n\n**Reference Fields (`type:: reference`).** A value of a Field declared `type:: reference` is an address, never a title, a bare name or a WikiLink: `@<slug>` for an element of the model that holds it (e.g. `location:: @dining-room`), or `<hierarchical-id>@<slug>` for an element of another model. The WikiLink form `[[Target Element]]` is a removed form; a `type:: reference` value that starts with `[[` or ends with `]]` MUST be rejected with `ADDRESS_MALFORMED`, with a hint naming the address that replaces it (`@<slug>` inside this model, `<hierarchical-id>@<slug>` across models), and MUST NOT be resolved by name. Prose wikilinks are unaffected (see Prose wikilinks).\n\n**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document\'s `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges \xE2\u20AC\u201D a diamond is not a cycle.\n\n**Citation Fields (`type:: citation`).** A Field declared `type:: citation` is RESERVED for the changes collection: the ONE allowed citation is `changes.evidence`, the provenance of an applied change. A kNNowledge document MUST NOT declare its own citation Field, and MUST NOT write the reserved `sources::`/`source::` property: a unit declares no provenance of its own, because its history, origin and drift are derived from the applied changes. The fields `type` may take are otherwise unchanged; `address` remains valid everywhere.\n\n**Reserved `sources::`.** `sources::` (and its singular `source::`) is reserved and banned on L3. A kNNowledge document that carries it is INVALID (`SOURCES_FIELD_BANNED`); a document that declares a `type:: citation` field is INVALID (`CITATION_FIELD_BANNED`). Evidence lives in the change that set the value, never in the model.\n\n**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.\n\n**Cross-Knowledge References.** A `reference` Field MAY target an Element of another kNNowledge document in the same domaiNN with the absolute address `<hierarchical-id>@<element-slug>`. The title-qualified wikilink `[[Document Title :: Element Name]]` and the bare `[[model_slug@element-slug]]` wikilink are removed forms rejected with `ADDRESS_MALFORMED`, like every other wikilink used as a typed reference value.\n\n### Matrix Definition\n\nDeclares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:\n\n| Property | Type | Description |\n|---|---|---|\n| `slug` | string | Explicit kebab-case slug identifier |\n| `source` | string | Source Concept (rows) \xE2\u20AC\u201D required |\n| `target` | string | Target Concept or reserved pseudo-Concept (columns) \xE2\u20AC\u201D required |\n| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |\n| `widget` | `boolean` \\| `cycle` \\| `scale` \\| `set` \\| `text` | Cell interaction widget |\n| `widget_config` | object | Widget-specific configuration \xE2\u20AC\u201D see Widget Configuration |\n| `description` | string | Human-readable explanation |\n\n```markdown\n# NN Matrix Definition\n\n## NN Matrix Definition: problems-value propositions matrix\nslug:: problems-value-propositions\nsource:: Problems\ntarget:: Value propositions\nwidget:: set\nvalues:: [Max, Very High, High]\n```\n\n### Widget Configuration\n\n`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell\ninteraction widget. It MUST be valid JSON on a single line.\n\n| Widget | Key | Type | Default | Description |\n|---|---|---|---|---|\n| `scale` | `min` | number | `0` | Minimum numeric score |\n| | `max` | number | `100` | Maximum numeric score |\n| | `step` | number | `1` | Step increment |\n| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |\n| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |\n| `cycle` | (none) | | | Cycle through values in order |\n| `boolean` | `true_label` | string | `"X"` | Display text when true |\n| | `false_label` | string | `"-"` | Display text when false |\n| `text` | `max_length` | number | `200` | Character limit for cell input |\n\n### Free Matrices\n\nAn evaluable relationship between two domain Concepts (e.g. `Problems` \xC3\u2014 `Value propositions`).\n\n```markdown\n# NN matrices: problems-value propositions matrix\n\n| Problems | Solution A | Solution B |\n|---|---|---|\n| High latency | Max | High |\n| Data loss | Max | Very High |\n```\n\n### Relationship Types Block (Frontmatter)\n\nLevel-2 bluepriNNts MAY declare custom graph edge types in frontmatter under\n`relationship_types:`. A relationship type defines a typed directed connection\nbetween elements.\n\n```yaml\n---\nrelationship_types:\n  depends_on:\n    directed: true\n    label: "Depends on"\n    inverse: "Required by"\n    color: "#e06c75"\n    style: "dashed"\n  influences:\n    directed: true\n    label: "Influences"\n    color: "#61afef"\n    style: "solid"\n---\n```\n\nGraph edges are written in the kNNowledge document\'s element section using `->` syntax:\n\n```markdown\n## NN Work: Deploy\ndepends_on -> [[Build]]\ninfluences -> [[Monitoring]]\n```\n\n### Custom Guidance Headings in BluepriNNts\n\nLevel-2 bluepriNNts MAY include prose documentation sections after the schema definitions.\nThese sections provide human-readable guidance for authors and AI assistants filling out\nkNNowledge documents based on the bluepriNNt.\n\nTo prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use\nregular Markdown headings (without the `NN` token) for guidance sections:\n\n```markdown\n# Concept Guidance Documentation\n\n## Stakeholders\n### Summary\nStakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.\n\n### Identification Strategy\n1. Identify direct users who interact with the system daily.\n2. Identify decision makers who approve funding and strategy.\n3. Identify external parties subject to compliance or regulation.\n\n### Fields Reference\n- `importance`: Relative business impact (high, medium, low).\n- `needs`: Bulleted list of explicit operational requirements.\n```\n\n- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).\n- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).\n\n## Level 2 BluepriNNt Structure\n\nA level 2 bluepriNNt MUST follow this structure:\n\nFrontmatter:\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"\nlevel: 2\nparent_spec:\n  name: "iNNfo_V_0-5-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-12-0_NN.md"\ntitle: "<BluepriNNt Title>"\nblueprint_name: "<blueprint-name>"\nblueprint_version: "V_x-y-z"\nincludes:                        # OPTIONAL \xE2\u20AC\u201D additive schema composition\n  - name: "<blueprint>"\n    url: "<immutable-URL>"\nrelationship_types:              # OPTIONAL \xE2\u20AC\u201D custom graph edges\n  ...\n---\n```\n\n### Schema Composition (`includes`)\n\nA level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to\npeer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into\nthe including bluepriNNt additively.\n\n#### Collision Rules\n\nWhen two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a\nDefinition with the same name:\n\n1. If their canonical forms are **identical**, the collision is resolved cleanly: they\n   carry a shared Definition and still compose.\n2. If their canonical forms **differ**, it is a validation ERROR that MUST name\n   both source documents and the Definition.\n\nThe **canonical form** of a Definition is its parsed body with: property order\nnormalized, surrounding whitespace in values trimmed, and set-like arrays\n(`options`, `target_concepts`) treated as order-insensitive. Every\nactual value \xE2\u20AC\u201D `type`, `source`, `target`, `values`, `weight`,\n`description`, a Concept\'s Field set, etc. \xE2\u20AC\u201D is significant. This rule applies\nacross the whole `includes` graph (transitively, depth-first, left to right); the\n`includes` cycle check is unaffected (a diamond is not a cycle).\n\nA Field Definition added by a Concept Extension is not a redeclaration of a Definition: it\nfollows the field-name rules of the Concept Extension section below, which reuse this same\ncanonical form.\n\n### Concept Extension\n\nA composite bluepriNNt adds fields to a Concept it does not own with a **Concept\nExtension**. Two needs, two answers: **the same type with more fields** is a Concept\nExtension; **a genuinely new type** is a new Concept Definition in the composite\nbluepriNNt, related to the included one. Redeclaring the included Concept with more fields\nis not an extension: it is a Definition with a different canonical form, and therefore an\nERROR under the Collision Rules above.\n\n```markdown\n---\nblueprint_name: "rock-bands"\nincludes:\n  - name: "bands"\n    url: "<immutable-URL>"\n---\n\n# NN Concept Extension\n\n## NN Concept Extension: Band\nslug:: band\n\n# NN Field Definition\n\n## NN Field Definition: subgenre\nconcept:: Band\ntype:: string\n\n## NN Field Definition: decade\nconcept:: Band\ntype:: number\n```\n\nThe Element name of a `## NN Concept Extension:` element is the name of the extended\nConcept. A Field Definition of the composite bluepriNNt whose `concept::` names an extended\nConcept is an **extension field** of that Concept.\n\n1. **Target.** A Concept Extension MUST target a Concept that exists in the bluepriNNt\'s\n   `includes` closure. A Concept Extension whose target is not in that closure \u2014 including\n   a Concept the extending bluepriNNt declares itself \u2014 is a validation ERROR\n   (`EXTENSION_TARGET_UNKNOWN`).\n2. **Add only.** A Concept Extension MUST only add Field Definitions. It MUST NOT remove,\n   rename or redefine a field of the target, and MUST NOT change the target\'s `storage`,\n   `container`, `placement`, `write_policy` or `icon`. A Concept Extension element that\n   carries any Concept Definition property other than `slug` is a validation ERROR\n   (`EXTENSION_PROPERTY_FORBIDDEN`).\n3. **No shadowing.** An extension field whose name already exists on the target \u2014 declared\n   by the target\'s own bluepriNNt or by another Concept Extension \u2014 is a validation ERROR\n   (`EXTENSION_FIELD_COLLISION`) that MUST name both source documents and the field. The one\n   exception is rule 5\'s identical case.\n4. **Same instances.** An instance of an extended Concept remains an instance of the\n   original Concept: the same hierarchical id, the same placement and the same console\n   views. Extension fields render as ordinary fields of that Concept.\n5. **Upstream gains the same name.** When an included bluepriNNt declares a field with the\n   name of an extension field of the same Concept \u2014 typically after an upstream update:\n   - if both Field Definitions have the **identical canonical form** (the rule `includes`\n     uses above), they merge into one field, and the extension field MUST be reported as\n     redundant at info severity (`EXTENSION_FIELD_REDUNDANT`), suggesting its removal;\n   - if they **differ**, `validate_blueprint` and `nn-update` MUST report an ERROR\n     (`EXTENSION_FIELD_COLLISION`) offering two explicit resolutions: rename the local field\n     (with a reconcile of its values), or drop it in favor of the upstream field.\n6. **Composition.** Extensions compose transitively like `includes`: depth-first, left to\n   right. The `includes` cycle check is unchanged.\n7. **Upstream is unaware.** Upstream procedures, skills and validators MUST ignore extension\n   fields they do not know; only the composite bluepriNNt validates them. An upstream update\n   MUST NOT fail because a consumer extended it. A kNNowledge instance validated against the\n   upstream bluepriNNt that carries an extension field the upstream does not declare MUST be\n   accepted silently: no error and no warning.\n8. **One target.** An extension field MUST name exactly one Concept in `concept::`. An\n   extension field whose `concept::` is `*` or an array is a validation ERROR\n   (`EXTENSION_FIELD_TARGET_AMBIGUOUS`).\n\nScenarios for rules 7 and 8:\n\n- GIVEN a model whose `parent_spec` is `bands` holding a `Band` instance with\n  `subgenre:: punk`, a field only `rock-bands` declares; WHEN the model is validated against\n  `bands`; THEN no error and no warning is reported for `subgenre`.\n- GIVEN `rock-bands` declaring `## NN Concept Extension: Band` and a Field Definition\n  `subgenre` with `concept:: [Band, Album]`; WHEN `validate_blueprint` runs; THEN it reports\n  `EXTENSION_FIELD_TARGET_AMBIGUOUS` naming `subgenre`.\n\nBody:\n\n```markdown\n> [!NOTE]\n> This is an **iNNfo document**...\n\n# NN index\n* [[...]]  (the blueprint\'s root concepts)\n\n# NN Concept Definition\n## NN Concept Definition: <Concept>\nslug:: <concept-slug>\nicon:: <icon>\ntype:: <type>\ncolor:: <color>\nweight:: <n>\n\n# NN Field Definition\n## NN Field Definition: <Field>\nslug:: <field-slug>\nconcept:: <Concept>\ntype:: <type>\noptions:: [...]\ntarget_concepts:: [...]\n\n# NN Matrix Definition\n## NN Matrix Definition: <Matrix>\nslug:: <matrix-slug>\nsource:: <Concept>\ntarget:: <Concept>\nvalues:: [..]\nwidget:: set\n\n# NN Concept Extension               (OPTIONAL \u2014 only for a Concept in the includes closure)\n## NN Concept Extension: <Included Concept>\nslug:: <concept-slug>\n\n# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)\n# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)\n```\n\n## Level 3 kNNowledge Structure (Lightweight)\n\n```yaml\n---\nspec_version: "V_0-5-0"\nspec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-12-0_NN.md"\nmodel_slug: "<model-slug>"\nworkspace_id: "<workspace-id>"\nlevel: 3\nparent_spec:\n  name: "<blueprint-name>"\n  url: "<immutable-url>"\nknowledge_version: "V_x-y-z"\ntitle: "..."\n---\n\n> [!NOTE]\n> ...\n# NN index\n...\n# NN Concept\ntags:: [inherited-tag]\n\n## NN Concept: Element\nslug:: <element-slug>\nkey:: value\n...\n```\n\n## DomaiNN Structure\n\nAn iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a\n`domaiNN_NN.md` (or root index) file at the DomaiNN root.\n\nStandard directory conventions:\n- `knowledge_dir`: `kNNowledge/`\n- `blueprints_dir`: `specs/bluepriNNts/`\n\n## Immutable Versioning Policy\n\n- **Published specs are frozen.** Once a specification version is released, its file is\n  never modified. Corrections or improvements require a new spec version.\n- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document\n  adapted to the new version.\n- **Parent chain resolution** always resolves to the version the document was authored\n  against.\n\n## Removed Constructs\n\nThe following are NOT part of iNNfo:\n\n- **FOLDER mode / `_F` markers** \xE2\u20AC\u201D documents are single files using `NN` markers only.\n- **Hierarchy matrices** \xE2\u20AC\u201D hierarchy is expressed only through the index block.\n- **`_FORMAT.md` filenames** \xE2\u20AC\u201D the canonical suffix is `_NN.md`.\n- **`* _NN` element bullets and fenced ```yaml property blocks** \xE2\u20AC\u201D replaced by the\n  unified `## NN` headings and `key:: value` properties.\n- **Marker Definition and item-markers matrix** \xE2\u20AC\u201D replaced by typed Field Definitions and concept-level values.\n- **`specializes:` in bluepriNNt frontmatter** \u2014 reserved and inert since it was introduced,\n  never read by any tool; removed from the grammar. More fields on an included Concept is a\n  Concept Extension; a genuinely new type is a new Concept Definition related to the\n  included one. A bluepriNNt whose `parent_spec` is this version or later and whose\n  frontmatter declares `specializes:` MUST be reported as a validation ERROR\n  (`SPECIALIZES_REMOVED`). Scenario: GIVEN a bluepriNNt pinned to `iNNfo_V_0-11-0` whose\n  frontmatter declares `specializes: "bands"`; WHEN `validate_blueprint` runs; THEN it reports\n  `SPECIALIZES_REMOVED`.\n\n## Metaschema (Self-Description)\n\nThe root primitives are described by the prose tables above **and** expressed\nmechanically, in iNNfo\'s own syntax, by the metaschema below. An application MUST\nbe able to validate any level-2 bluepriNNt by resolving this metaschema and checking\nthe bluepriNNt\'s `\xE2\u20AC\xA6 Definition` elements against it.\n\n### The Metaschema\n\n```markdown\n# NN Concept Definition\n\n## NN Concept Definition: Concept Definition\ntype:: list\n\n## NN Concept Definition: Field Definition\ntype:: list\n\n## NN Concept Definition: Matrix Definition\ntype:: list\n\n## NN Concept Definition: Concept Extension\ntype:: list\n\n# NN Field Definition\n\n## NN Field Definition: type\nconcept:: Concept Definition\ntype:: select\noptions:: [text, category, weight, list, steps, sequence, knowledge, model]\ndescription:: Representation of the Concept (required).\n\n## NN Field Definition: icon\nconcept:: Concept Definition\ntype:: string\noptions_source:: console icon catalog (iNNfo/specs/bluepriNNts/console/nn-icons.js)\ndescription:: Name of an icon in the console icon catalog: lowercase kebab-case, closed over the catalog. Absent or empty means no icon; a name the catalog does not carry is INVALID_ICON.\n\n## NN Field Definition: color\nconcept:: Concept Definition\ntype:: string\ndescription:: Theme color.\n\n## NN Field Definition: weight\nconcept:: Concept Definition\ntype:: string\ndescription:: Display priority (higher = more prominent).\n\n## NN Field Definition: storage\nconcept:: Concept Definition\ntype:: select\noptions:: [compact, distributed]\ndescription:: Where the instances of the Concept live. Absent means compact.\n\n## NN Field Definition: container\nconcept:: Concept Definition\ntype:: string\ndescription:: Name of the distributed Concept an instance is stored under.\n\n## NN Field Definition: placement\nconcept:: Concept Definition\ntype:: string\ndescription:: Folder template of an instance model (required when storage is distributed).\n\n## NN Field Definition: write_policy\nconcept:: Concept Definition\ntype:: select\noptions:: [mutable, append-only, read-only]\ndescription:: Which kinds of write the instances accept. Absent means the bluepriNNt default, else mutable.\n\n## NN Field Definition: concept\nconcept:: Field Definition\ntype:: string\ndescription:: Name of the owning Concept Definition, list of concepts, or * (required).\n\n## NN Field Definition: type\nconcept:: Field Definition\ntype:: select\noptions:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]\ndescription:: Field type (required).\n\n## NN Field Definition: multiple\nconcept:: Field Definition\ntype:: boolean\ndescription:: Multi-valued field flag (allowed only on select fields).\n\n## NN Field Definition: widget\nconcept:: Field Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Field interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Field Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: options\nconcept:: Field Definition\ntype:: string\ndescription:: Allowed values for select fields (inline array).\n\n## NN Field Definition: transitions\nconcept:: Field Definition\ntype:: string\ndescription:: Declared lifecycle of a select field (inline JSON object mapping a current value \u2014 "" for unset \u2014 to the values it may move to). Every key and every target is one of options, and every option is a key. A write that changes the value must follow a declared edge; writing the value the field already holds is always allowed. Level 2 only: no cascade and no override at kNNowledge level. A field without transitions accepts any option, as before. Transitions are a validity rule, not a concurrency guard.\n\n## NN Field Definition: conditions\nconcept:: Field Definition\ntype:: string\ndescription:: Conditions of a field with transitions (inline JSON object mapping a target value to a list of expressions). Every key is one of options. An unmet condition is refused unless a person gives a reason; an undeclared transition is refused always. Level 2 only.\n\n## NN Field Definition: template\nconcept:: Field Definition\ntype:: string\ndescription:: The Template a field of type file is rendered from, as model@element. A version may still have any other origin. Level 2 only.\n\n## NN Field Definition: target_concepts\nconcept:: Field Definition\ntype:: string\ndescription:: Target concepts for reference fields (inline array).\n\n## NN Field Definition: target_blueprint\nconcept:: Field Definition\ntype:: string\ndescription:: Required blueprint name or URL for fields of type knowledge or model.\n\n## NN Field Definition: description\nconcept:: Field Definition\ntype:: string\ndescription:: Human-readable explanation.\n\n## NN Field Definition: source\nconcept:: Matrix Definition\ntype:: string\ndescription:: Source Concept (rows) \xE2\u20AC\u201D required.\n\n## NN Field Definition: target\nconcept:: Matrix Definition\ntype:: string\ndescription:: Target Concept or reserved pseudo-Concept (columns) \xE2\u20AC\u201D required.\n\n## NN Field Definition: values\nconcept:: Matrix Definition\ntype:: string\ndescription:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.\n\n## NN Field Definition: widget\nconcept:: Matrix Definition\ntype:: select\noptions:: [boolean, cycle, scale, set, text]\ndescription:: Cell interaction widget.\n\n## NN Field Definition: widget_config\nconcept:: Matrix Definition\ntype:: string\ndescription:: Widget-specific configuration (inline JSON object).\n\n## NN Field Definition: description\nconcept:: Matrix Definition\ntype:: string\ndescription:: Human-readable explanation.\n```\n\n### Bootstrap Axiom\n\nThe metaschema is written in the very syntax it constrains. Its own conformance is\nthe single irreducible axiom of the system: an application **asserts** \xE2\u20AC\u201D it does\nnot derive \xE2\u20AC\u201D that the metaschema\'s `Field Definition` elements are valid\n`Field Definition` instances. Every other conformance check in the ecosystem\n(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF\nbeing defined in MOF and `Ecore.ecore` describing Ecore.\n\n## Self-Description\n\nThis document (`iNNfo_V_0-12-0_NN.md`) is itself a level 1 specification following\ndefiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines\nthe root primitives \xE2\u20AC\u201D plus the mechanical metaschema above \xE2\u20AC\u201D that every\nlevel-2 bluepriNNt instantiates.\n';
var CANONICAL_BLUEPRINTS = {
  procedures: {
    name: "procedures",
    version: "V_0-16-0",
    aliases: [
      "procedures",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
    ],
    specContent: PROCEDURES_SPEC_CONTENT
  },
  runs: {
    name: "runs",
    version: "V_0-13-0",
    aliases: [
      "runs",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/runs/spec_NN.md"
    ],
    specContent: RUNS_SPEC_CONTENT
  },
  users: {
    name: "users",
    version: "V_0-2-0",
    aliases: [
      "users",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/users/spec_NN.md"
    ],
    specContent: USERS_SPEC_CONTENT
  },
  sources: {
    name: "sources",
    version: "V_0-7-1",
    aliases: [
      "sources",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sources/spec_NN.md"
    ],
    specContent: SOURCES_SPEC_CONTENT
  },
  artifacts: {
    name: "artifacts",
    version: "V_0-9-0",
    aliases: [
      "artifacts",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/artifacts/spec_NN.md"
    ],
    specContent: ARTIFACTS_SPEC_CONTENT
  },
  sidecar: {
    name: "sidecar",
    version: "V_0-3-1",
    aliases: [
      "sidecar",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sidecar/spec_NN.md"
    ],
    specContent: SIDECAR_SPEC_CONTENT
  },
  definition: {
    name: "defiNNition",
    version: "V_0-1-0",
    aliases: [
      "defiNNition_V_0-1-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"
    ],
    specContent: DEFINNITION_SPEC_CONTENT
  },
  innfo: {
    name: "innfo",
    version: "V_0-5-0",
    aliases: [
      "iNNfo_V_0-5-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-5-0_NN.md"
    ],
    specContent: INNFO_V_0_5_0_SPEC_CONTENT
  },
  innfo_v_0_6_0: {
    name: "innfo",
    version: "V_0-6-0",
    aliases: [
      "iNNfo_V_0-6-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"
    ],
    specContent: INNFO_V_0_6_0_SPEC_CONTENT
  },
  innfo_v_0_7_0: {
    name: "innfo",
    version: "V_0-7-0",
    aliases: [
      "iNNfo_V_0-7-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-7-0_NN.md"
    ],
    specContent: INNFO_V_0_7_0_SPEC_CONTENT
  },
  innfo_v_0_8_0: {
    name: "innfo",
    version: "V_0-8-0",
    aliases: [
      "iNNfo_V_0-8-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-8-0_NN.md"
    ],
    specContent: INNFO_V_0_8_0_SPEC_CONTENT
  },
  innfo_v_0_9_0: {
    name: "innfo",
    version: "V_0-9-0",
    aliases: [
      "iNNfo_V_0-9-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
    ],
    specContent: INNFO_V_0_9_0_SPEC_CONTENT
  },
  innfo_v_0_10_0: {
    name: "innfo",
    version: "V_0-10-0",
    aliases: [
      "iNNfo_V_0-10-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md"
    ],
    specContent: INNFO_V_0_10_0_SPEC_CONTENT
  },
  innfo_v_0_11_0: {
    name: "innfo",
    version: "V_0-11-0",
    aliases: [
      "iNNfo_V_0-11-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-11-0_NN.md"
    ],
    specContent: INNFO_V_0_11_0_SPEC_CONTENT
  },
  innfo_v_0_12_0: {
    name: "innfo",
    version: "V_0-12-0",
    aliases: [
      "iNNfo_V_0-12-0_NN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-12-0_NN.md"
    ],
    specContent: INNFO_V_0_12_0_SPEC_CONTENT
  },
  changes: {
    name: "changes",
    version: "V_0-21-0",
    aliases: [
      "changes",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"
    ],
    specContent: CHANGES_SPEC_CONTENT
  },
  domainn: {
    name: "domaiNN",
    version: "V_0-5-3",
    aliases: [
      "domaiNN",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/domaiNN/spec_NN.md"
    ],
    specContent: DOMAINN_SPEC_CONTENT
  },
  blank: {
    name: "blank",
    version: "V_0-4-4",
    aliases: [
      "blank",
      "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/blank/spec_NN.md"
    ],
    specContent: BLANK_SPEC_CONTENT
  }
};
function normalizeKey(str2) {
  return str2.trim().toLowerCase().replace(/\.(md|markdown)$/i, "").replace(/_nn$/i, "");
}
function findCanonicalBlueprint(identifier) {
  if (!identifier) return null;
  const segments = identifier.trim().split(/[/\\]/);
  let key = normalizeKey(segments.pop());
  if (key === "spec") key = normalizeKey(segments.pop() ?? "");
  return Object.values(CANONICAL_BLUEPRINTS).find(
    (entry) => [entry.name, ...entry.aliases].some((alias) => normalizeKey(alias) === key)
  ) ?? null;
}
function getCanonicalSpecContent(identifier) {
  return findCanonicalBlueprint(identifier)?.specContent ?? null;
}

// iNNfo/packages/nn-core/src/scaffold/domain.ts
var DOMAIN_BLUEPRINT_URL = "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/domaiNN/spec_NN.md";
var DOMAIN_DIRS = [
  "kNNowledge",
  "sources/import",
  "sources/sync",
  "sources/conversations",
  "conversations",
  "artifacts",
  "procedures",
  "staging",
  "changes"
];
var DOMAIN_MANIFEST_FILE = "domaiNN_NN.md";
var SOURCES_BLUEPRINT_URL = "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sources/spec_NN.md";
var DOMAIN_ANCESTOR_SPECS = [
  { name: "defiNNition", file: "defiNNition_V_0-1-0_NN.md" },
  { name: "iNNfo", file: "iNNfo_V_0-10-0_NN.md" }
];
function planDomainScaffold(input) {
  const name = input.name.trim();
  const workspaceId = (input.workspaceId?.trim() || slugify(name)).trim();
  const esc = (s) => JSON.stringify(s);
  const heading = name.split(/\s+/).join(" ");
  const manifest = [
    "---",
    "level: 3",
    "parent_spec:",
    '  name: "domaiNN"',
    `  url: ${esc(DOMAIN_BLUEPRINT_URL)}`,
    'knowledge_version: "V_0-1-0"',
    `title: ${esc(name)}`,
    `workspace_id: ${esc(workspaceId)}`,
    "---",
    "",
    "# NN index",
    "",
    "* [[domaiNN]]",
    "",
    "# NN domaiNN",
    "",
    `## NN domaiNN: ${heading}`,
    "knowledge_dir:: kNNowledge/",
    "blueprints_dir:: specs/bluepriNNts/",
    `${heading} \u2014 an empty domaiNN. Add models with an add_model changeset; every change to its content goes through a changeset.`,
    ""
  ].join("\n");
  const catalog = [
    "---",
    "level: 3",
    "parent_spec:",
    '  name: "sources"',
    `  url: ${esc(SOURCES_BLUEPRINT_URL)}`,
    'knowledge_version: "V_0-1-0"',
    `title: ${esc(`${name} Sources`)}`,
    "---",
    "",
    "# NN index",
    "",
    "* [[Source]]",
    "* [[Synchronization]]",
    "",
    "# NN Source",
    "",
    "# NN Synchronization",
    ""
  ].join("\n");
  const ancestors = DOMAIN_ANCESTOR_SPECS.map((ancestor) => {
    const content = getCanonicalSpecContent(ancestor.file);
    if (!content) throw new Error(`the canonical registry has no ${ancestor.file}`);
    return { path: `specs/${ancestor.file}`, content };
  });
  return {
    dirs: [...DOMAIN_DIRS],
    files: [
      { path: DOMAIN_MANIFEST_FILE, content: manifest },
      { path: SOURCES_CATALOG_FILE, content: catalog },
      { path: ".gitattributes", content: "* -text\n" },
      ...ancestors
    ],
    workspaceId
  };
}

// iNNfo/packages/nn-core/src/schema/writePolicy.ts
var WRITE_POLICIES = ["mutable", "append-only", "read-only"];
var WRITE_POLICY_KEY = "write_policy";
var MODEL_CLOSED_KEY = "closed";
function isModelClosed(frontmatter) {
  return frontmatter?.[MODEL_CLOSED_KEY] === true;
}
function parseWritePolicy(raw) {
  if (typeof raw !== "string") return void 0;
  const value = raw.trim().toLowerCase();
  return WRITE_POLICIES.find((p) => p === value);
}
function readWritePolicy(fields) {
  const raw = fields[WRITE_POLICY_KEY];
  if (raw === void 0 || raw === null || typeof raw === "string" && raw.trim() === "")
    return void 0;
  const policy = parseWritePolicy(raw);
  return policy ? { policy } : { unknown: String(raw).trim() };
}
function validateWritePolicy(concepts) {
  const diagnostics = [];
  for (const concept of concepts) {
    const unknown = concept.writePolicy?.unknown;
    if (unknown === void 0) continue;
    diagnostics.push({
      code: "WRITE_POLICY_UNKNOWN",
      severity: "error",
      path: `Concept Definition.${concept.name}.${WRITE_POLICY_KEY}`,
      message: `WRITE_POLICY_UNKNOWN: concept "${concept.name}" - write_policy "${unknown}" is not a known policy; use one of: ${WRITE_POLICIES.join(", ")}`
    });
  }
  return diagnostics;
}

// iNNfo/packages/nn-core/src/schema/storage.ts
var STORAGE_MODES = ["compact", "distributed"];
var LITERAL_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var RESERVED_LITERALS = /* @__PURE__ */ new Set(["archive", "staging", "specs", "backups"]);
var SLUG_TOKEN = "{slug}";
var CONTAINER_TOKEN = "{container}";
function invalid(template, why) {
  return {
    ok: false,
    code: "PLACEMENT_INVALID",
    message: `placement "${template}" is invalid: ${why}`
  };
}
function parsePlacement(template, opts) {
  if (template.trim() === "") return invalid(template, "the template is empty");
  if (template.includes("\\"))
    return invalid(template, 'use POSIX separators ("/"), not backslashes');
  if (template.startsWith("/"))
    return invalid(template, "the path must be relative to the domaiNN root");
  if (!template.endsWith("/")) return invalid(template, 'the template must end with "/"');
  const parts = template.slice(0, -1).split("/");
  const segments = [];
  let slugCount = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part === "") return invalid(template, "it contains an empty segment");
    if (part === "..") return invalid(template, 'a ".." segment is not allowed');
    if (part.startsWith("."))
      return invalid(
        template,
        `segment "${part}" starts with "." (a "."-prefixed segment is not allowed)`
      );
    if (part === SLUG_TOKEN) {
      slugCount++;
      segments.push({ kind: "slug" });
      continue;
    }
    if (part === CONTAINER_TOKEN) {
      if (i !== 0) return invalid(template, "{container} is allowed only as the first segment");
      if (!opts.hasContainer)
        return invalid(template, "{container} requires the concept to declare container::");
      segments.push({ kind: "container" });
      continue;
    }
    if (part.includes("{") || part.includes("}")) {
      return invalid(
        template,
        `unknown token "${part}"; the only tokens are {slug} and {container}`
      );
    }
    const folded = part.toLowerCase();
    if (folded === "knowledge") {
      return invalid(template, 'the literal "kNNowledge" is reserved for compact models');
    }
    if (RESERVED_LITERALS.has(part)) return invalid(template, `the literal "${part}" is reserved`);
    if (i === 0 && part === "sources")
      return invalid(template, 'the literal "sources" is reserved at the domaiNN root');
    if (!LITERAL_RE.test(part)) {
      return invalid(template, `literal "${part}" must be kebab-case ([a-z0-9]+(-[a-z0-9]+)*)`);
    }
    segments.push({ kind: "literal", value: part });
  }
  if (slugCount === 0) return invalid(template, "it must contain exactly one {slug} (found none)");
  if (slugCount > 1)
    return invalid(template, `it must contain exactly one {slug} (found ${slugCount})`);
  return { ok: true, segments, slugIndex: segments.findIndex((s) => s.kind === "slug") };
}
function nonEmpty(v) {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : void 0;
}
function readStorage(fields) {
  const rawMode = nonEmpty(fields["storage"]);
  const container = nonEmpty(fields["container"]);
  const placement = nonEmpty(fields["placement"]);
  if (!rawMode && !container && !placement) return void 0;
  const storage = { mode: "compact" };
  if (rawMode) {
    const mode = STORAGE_MODES.find((m) => m === rawMode.toLowerCase());
    if (mode) storage.mode = mode;
    else storage.unknownMode = rawMode;
  }
  if (container) storage.container = container;
  if (placement) storage.placement = placement;
  return storage;
}
function validateStorage(concepts) {
  const diagnostics = [];
  const byName = new Map(concepts.map((c) => [c.name.toLowerCase(), c]));
  const report = (code, concept, property, detail) => {
    diagnostics.push({
      code,
      severity: "error",
      path: `Concept Definition.${concept}.${property}`,
      message: `${code}: concept "${concept}" - ${detail}`
    });
  };
  const parsed = /* @__PURE__ */ new Map();
  for (const concept of concepts) {
    const storage = concept.storage;
    if (!storage) continue;
    const name = concept.name;
    if (storage.unknownMode !== void 0) {
      report(
        "STORAGE_UNKNOWN_MODE",
        name,
        "storage",
        `storage "${storage.unknownMode}" is not a known mode; use one of: ${STORAGE_MODES.join(", ")}`
      );
      continue;
    }
    if (storage.mode === "compact") {
      if (storage.placement !== void 0 || storage.container !== void 0) {
        const property = storage.placement !== void 0 ? "placement" : "container";
        report(
          "PLACEMENT_FORBIDDEN",
          name,
          property,
          `a compact concept cannot declare ${property}::; declare storage:: distributed or remove it`
        );
      }
      continue;
    }
    if (storage.placement === void 0) {
      report(
        "PLACEMENT_REQUIRED",
        name,
        "placement",
        'a distributed concept must declare placement:: (for example placement:: "series/{slug}/"); add it'
      );
      continue;
    }
    const result = parsePlacement(storage.placement, {
      hasContainer: storage.container !== void 0
    });
    if (!result.ok) {
      report("PLACEMENT_INVALID", name, "placement", `${result.message}; fix the template`);
      continue;
    }
    if (storage.container !== void 0 && !result.segments.some((s) => s.kind === "container")) {
      report(
        "PLACEMENT_INVALID",
        name,
        "placement",
        `container:: ${storage.container} is declared but placement "${storage.placement}" never names {container}; start the template with {container}/`
      );
      continue;
    }
    parsed.set(name.toLowerCase(), { segments: result.segments, slugIndex: result.slugIndex });
  }
  const next = /* @__PURE__ */ new Map();
  for (const concept of concepts) {
    const storage = concept.storage;
    if (!storage || storage.mode !== "distributed" || storage.container === void 0) continue;
    const target = byName.get(storage.container.toLowerCase());
    if (!target) {
      report(
        "CONTAINER_NOT_DISTRIBUTED",
        concept.name,
        "container",
        `container "${storage.container}" is not a concept of this schema; declare it distributed or fix the name`
      );
    } else if (target.storage?.mode !== "distributed") {
      report(
        "CONTAINER_NOT_DISTRIBUTED",
        concept.name,
        "container",
        `container "${target.name}" is not distributed, so it cannot hold instance models; declare storage:: distributed on "${target.name}"`
      );
    } else {
      next.set(concept.name.toLowerCase(), target.name.toLowerCase());
    }
  }
  const cyclic = /* @__PURE__ */ new Set();
  const seenCycles = /* @__PURE__ */ new Set();
  for (const start of next.keys()) {
    const path = [];
    let at = start;
    while (at !== void 0 && !path.includes(at)) {
      path.push(at);
      at = next.get(at);
    }
    if (at === void 0) continue;
    const members = path.slice(path.indexOf(at));
    members.forEach((m) => cyclic.add(m));
    const key = [...members].sort().join("|");
    if (seenCycles.has(key)) continue;
    seenCycles.add(key);
    const names = members.map((m) => byName.get(m).name);
    report(
      "CONTAINER_CYCLE",
      names[0],
      "container",
      `containers form a cycle (${[...names, names[0]].join(" -> ")}); break it so every chain ends at the domaiNN root`
    );
  }
  const expand = (key) => {
    const own = parsed.get(key);
    if (!own || cyclic.has(key)) return null;
    if (own.segments[0].kind !== "container") return own.segments;
    const containerKey = next.get(key);
    const container = containerKey ? parsed.get(containerKey) : void 0;
    const containerFolder = containerKey ? expand(containerKey) : null;
    if (!container || !containerFolder) return null;
    return [...containerFolder.slice(0, container.slugIndex + 1), ...own.segments.slice(1)];
  };
  const folders = /* @__PURE__ */ new Map();
  for (const key of parsed.keys()) {
    const folder = expand(key);
    if (folder) folders.set(key, folder);
  }
  const keys = [...folders.keys()];
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = folders.get(keys[i]);
      const b = folders.get(keys[j]);
      if (a.length !== b.length) continue;
      const collide = a.every((seg, n) => {
        const other = b[n];
        if (seg.kind === "slug" || other.kind === "slug") return true;
        return seg.kind === "literal" && other.kind === "literal" && seg.value === other.value;
      });
      if (!collide) continue;
      const first = byName.get(keys[i]);
      const second = byName.get(keys[j]);
      report(
        "PLACEMENT_OVERLAP",
        first.name,
        "placement",
        `placement "${first.storage?.placement}" can match the same folder as "${second.name}" ("${second.storage?.placement}"); give each concept its own folder shape`
      );
    }
  }
  return diagnostics;
}

// iNNfo/packages/nn-core/src/objects/conditions.ts
var NAME = String.raw`[\p{L}_][\p{L}\p{N}_-]*`;
var PATH = String.raw`${NAME}(?:\.${NAME})*`;
var ALL_RE = new RegExp(String.raw`^all\s+([\p{L}_][\p{L}\p{N} _-]*?)\.(.+)$`, "iu");
var WORD_RE = new RegExp(String.raw`^(${PATH})\s+(not\s+)?(empty|outdated)$`, "iu");
var COMPARE_RE = new RegExp(String.raw`^(${PATH})\s*(!=|<=|>=|=|<|>)\s*(.+)$`, "u");

// iNNfo/packages/nn-core/src/schema/transitions.ts
function parseTransitions(raw) {
  let value = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return void 0;
    try {
      value = JSON.parse(trimmed);
    } catch {
      return void 0;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return void 0;
  const out = {};
  for (const [from, targets] of Object.entries(value)) {
    if (!Array.isArray(targets)) return void 0;
    if (!targets.every((t) => typeof t === "string")) return void 0;
    out[from] = targets;
  }
  return out;
}
var parseConditions = parseTransitions;
var LIFECYCLE_FLAG = "lifecycle";
function lifecycleFieldOf(fields) {
  if (!fields || fields.length === 0) return void 0;
  const flagged = fields.filter((f) => f.flags?.[LIFECYCLE_FLAG] === true);
  const candidates = flagged.length === 1 ? flagged : fields.filter((f) => f.transitions);
  if (candidates.length !== 1) return void 0;
  const [only] = candidates;
  if (!only?.transitions) return void 0;
  return { name: only.name, transitions: only.transitions };
}

// iNNfo/packages/nn-core/src/schema/extract.ts
var CONCEPT_DEFINITION = "Concept Definition";
var FIELD_DEFINITION = "Field Definition";
var MATRIX_DEFINITION = "Matrix Definition";
var CONCEPT_EXTENSION = "Concept Extension";
function asString(v) {
  return typeof v === "string" && v.trim() !== "" ? v : void 0;
}
function asStringArray(v) {
  if (Array.isArray(v)) return v.map(String);
  return void 0;
}
function asNumber(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v))) return Number(v);
  return void 0;
}
function asObject(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : void 0;
}
function cleanWikilink(v) {
  const str2 = asString(v);
  if (!str2) return void 0;
  const trimmed = str2.trim();
  if (trimmed.startsWith("[[") && trimmed.endsWith("]]")) {
    const inner = trimmed.slice(2, -2).trim();
    return inner !== "" ? inner : void 0;
  }
  return trimmed !== "" ? trimmed : void 0;
}
function extractBlueprintSchema(parsed) {
  const concepts = [];
  const fieldsByConcept = /* @__PURE__ */ new Map();
  const globalFields = [];
  const conceptExtensions = [];
  const extensionByLower = /* @__PURE__ */ new Map();
  const localConceptNames = /* @__PURE__ */ new Set();
  for (const el of parsed.elements.get(CONCEPT_DEFINITION) ?? []) {
    const parent = cleanWikilink(el.fields["parent"]);
    const concept = {
      name: el.name,
      parent,
      type: normalizeConceptType(asString(el.fields["type"]) ?? "text"),
      icon: asString(el.fields["icon"]),
      color: asString(el.fields["color"]),
      weight: asNumber(el.fields["weight"])
    };
    const conceptDescription = asString(el.fields["description"]);
    if (conceptDescription) concept.description = conceptDescription;
    const storage = readStorage(el.fields);
    if (storage) concept.storage = storage;
    const writePolicy = readWritePolicy(el.fields);
    if (writePolicy) concept.writePolicy = writePolicy;
    concepts.push(concept);
    fieldsByConcept.set(concept.name, []);
    localConceptNames.add(concept.name.toLowerCase());
  }
  for (const el of parsed.elements.get(CONCEPT_EXTENSION) ?? []) {
    const forbidden = Object.keys(el.fields).filter((k) => k.toLowerCase() !== "slug");
    const key = el.name.toLowerCase();
    const existing = extensionByLower.get(key);
    if (existing) {
      if (forbidden.length > 0) {
        existing.forbiddenProperties = Array.from(
          /* @__PURE__ */ new Set([...existing.forbiddenProperties ?? [], ...forbidden])
        );
      }
      continue;
    }
    const decl = {
      concept: el.name,
      ...el.slug ? { slug: el.slug } : {},
      fields: [],
      ...forbidden.length > 0 ? { forbiddenProperties: forbidden } : {}
    };
    conceptExtensions.push(decl);
    extensionByLower.set(key, decl);
  }
  for (const el of parsed.elements.get(FIELD_DEFINITION) ?? []) {
    const rawConcept = el.fields["concept"];
    let scope = "concept";
    let targets;
    let owner;
    if (rawConcept === "*" || Array.isArray(rawConcept) && rawConcept.length === 1 && String(rawConcept[0]).trim() === "*") {
      scope = "*";
    } else if (Array.isArray(rawConcept)) {
      scope = "list";
      targets = rawConcept.map(String).map((s) => s.trim()).filter(Boolean);
    } else if (typeof rawConcept === "string") {
      const trimmed = rawConcept.trim();
      if (trimmed === "*") {
        scope = "*";
      } else if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
        scope = "list";
        targets = trimmed.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean);
      } else if (trimmed !== "") {
        scope = "concept";
        owner = trimmed;
      }
    }
    if (!owner && !targets && scope !== "*") continue;
    const targetBlueprint = asString(el.fields["target_blueprint"]);
    const multiple = el.fields["multiple"] === true || el.fields["multiple"] === "true";
    const widget = asString(el.fields["widget"]);
    const widgetConfig = asObject(el.fields["widget_config"]);
    const field = {
      name: el.name,
      type: normalizeFieldType(asString(el.fields["type"]) ?? "string"),
      options: asStringArray(el.fields["options"]),
      target_concepts: asStringArray(el.fields["target_concepts"]),
      target_blueprint: targetBlueprint,
      scope
    };
    if (multiple) field.multiple = true;
    if (widget) field.widget = widget;
    if (widgetConfig) field.widgetConfig = widgetConfig;
    const fieldDescription = asString(el.fields["description"]);
    if (fieldDescription) field.description = fieldDescription;
    const optionsFrom = asString(el.fields["options_from"]);
    if (optionsFrom) field.options_from = optionsFrom;
    const transitions = parseTransitions(el.fields["transitions"]);
    if (transitions) field.transitions = transitions;
    const conditions = parseConditions(el.fields["conditions"]);
    if (conditions) field.conditions = conditions;
    const template = el.fields["template"];
    if (typeof template === "string" && template.trim() !== "") field.template = template.trim();
    if (scope === "concept" && owner) {
      if (localConceptNames.has(owner.toLowerCase())) {
        const list = fieldsByConcept.get(owner);
        if (list) {
          list.push(field);
        } else {
          fieldsByConcept.set(owner, [field]);
        }
      } else if (extensionByLower.has(owner.toLowerCase())) {
        extensionByLower.get(owner.toLowerCase()).fields.push(field);
      } else {
        const list = fieldsByConcept.get(owner);
        if (list) {
          list.push(field);
        } else {
          fieldsByConcept.set(owner, [field]);
        }
      }
    } else if (scope === "list" && targets) {
      const matchedExt = targets.map((t) => extensionByLower.get(t.toLowerCase())).find(Boolean);
      if (matchedExt) {
        matchedExt.ambiguousFields = matchedExt.ambiguousFields ?? [];
        matchedExt.ambiguousFields.push({ name: el.name, target: `[${targets.join(", ")}]` });
      } else {
        globalFields.push({
          field,
          scope: "list",
          targets
        });
      }
    } else {
      if (conceptExtensions.length > 0) {
        const firstExt = conceptExtensions[0];
        firstExt.ambiguousFields = firstExt.ambiguousFields ?? [];
        firstExt.ambiguousFields.push({ name: el.name, target: "*" });
      } else {
        globalFields.push({
          field,
          scope: "*",
          targets
        });
      }
    }
  }
  for (const concept of concepts) {
    const fields = fieldsByConcept.get(concept.name);
    if (fields && fields.length > 0) concept.fields = fields;
    if (concept.storage) {
      const lifecycle = lifecycleFieldOf(fields);
      concept.storage.lifecycleField = lifecycle?.name;
      concept.storage.lifecycleTransitions = lifecycle?.transitions;
    }
  }
  const matrices = (parsed.elements.get(MATRIX_DEFINITION) ?? []).map((el) => {
    const decl = {
      name: el.name,
      source: asString(el.fields["source"]) ?? "",
      target: asString(el.fields["target"]) ?? "",
      params: asString(el.fields["params"]) ?? ""
    };
    const values = asStringArray(el.fields["values"]);
    if (values) decl.values = values;
    const widget = asString(el.fields["widget"]);
    if (widget) decl.widgetType = widget;
    const widgetConfig = asObject(el.fields["widget_config"]);
    if (widgetConfig) decl.widgetConfig = widgetConfig;
    const description = asString(el.fields["description"]);
    if (description) decl.description = description;
    return decl;
  });
  let taxonomy = [];
  const hasParentField = concepts.some((c) => c.parent !== void 0);
  if (hasParentField) {
    for (const concept of concepts) {
      taxonomy.push({
        parent: concept.parent ?? "",
        child: concept.name
      });
    }
  } else {
    taxonomy = parsed.taxonomy;
  }
  const result = {
    concepts,
    matrices,
    taxonomy
  };
  if (globalFields.length > 0) {
    result.globalFields = globalFields;
  }
  if (conceptExtensions.length > 0) {
    result.conceptExtensions = conceptExtensions;
  }
  return result;
}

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
var ICON_CATALOG_HINT = "the icon catalog is the Lucide set carried by iNNfo/specs/bluepriNNts/console/nn-icons.js (regenerate it with node scripts/generate/generate-nn-icons.mjs)";
function normalizeIcon(name) {
  return name.trim().toLowerCase();
}
function isKnownIcon(name) {
  return VALID_ICONS.has(normalizeIcon(name));
}
function validateIcons(concepts) {
  const diagnostics = [];
  for (const concept of concepts) {
    if (concept.icon === void 0 || concept.icon.trim() === "") continue;
    if (isKnownIcon(concept.icon)) continue;
    diagnostics.push({
      code: "INVALID_ICON",
      severity: "error",
      path: `Concept Definition.${concept.name}.icon`,
      message: `INVALID_ICON: concept "${concept.name}" - icon "${concept.icon}" is not a known icon; ${ICON_CATALOG_HINT}`
    });
  }
  return diagnostics;
}

// iNNfo/packages/nn-core/src/schema/compose.ts
var SET_LIKE_KEYS = /* @__PURE__ */ new Set(["applies_to", "options", "target_concepts"]);
function canonicalValue(v, key) {
  if (Array.isArray(v)) {
    const items = v.map((x) => canonicalValue(x));
    if (key === "fields") {
      return [...items].map((x) => JSON.stringify(x)).sort().map((s) => JSON.parse(s));
    }
    if (key && SET_LIKE_KEYS.has(key)) {
      return [...items].map((x) => JSON.stringify(x)).sort();
    }
    return items;
  }
  if (v && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v).sort()) {
      if (k === "declaredBy") continue;
      const val = v[k];
      if (val === void 0 || val === null) continue;
      out[k] = canonicalValue(val, k);
    }
    return out;
  }
  if (typeof v === "string") return v.trim();
  return v;
}
function canonicalizeDefinition(def) {
  return JSON.stringify(canonicalValue(def));
}
function applyAliasToSchema(schema, alias) {
  if (!alias || !alias.concepts && !alias.fields) {
    return schema;
  }
  const conceptMap = alias.concepts ?? {};
  const fieldMap = alias.fields ?? {};
  const conceptRenameLookup = /* @__PURE__ */ new Map();
  for (const [oldName, newName] of Object.entries(conceptMap)) {
    conceptRenameLookup.set(oldName.toLowerCase(), newName);
  }
  const fieldRenameLookup = /* @__PURE__ */ new Map();
  for (const [oldKey, newKey] of Object.entries(fieldMap)) {
    fieldRenameLookup.set(oldKey.toLowerCase(), newKey);
  }
  const concepts = schema.concepts.map((c) => {
    const oldName = c.name;
    const newConceptName = conceptRenameLookup.get(oldName.toLowerCase()) ?? oldName;
    const fields = c.fields?.map((f) => {
      const oldFieldKey = `${oldName.toLowerCase()}.${f.name.toLowerCase()}`;
      const aliasVal = fieldRenameLookup.get(oldFieldKey);
      let newFieldName = f.name;
      if (aliasVal) {
        newFieldName = aliasVal.includes(".") ? aliasVal.split(".").pop() : aliasVal;
      }
      let target_concepts = f.target_concepts;
      if (target_concepts) {
        target_concepts = target_concepts.map(
          (tc) => conceptRenameLookup.get(tc.toLowerCase()) ?? tc
        );
      }
      return {
        ...f,
        name: newFieldName,
        ...target_concepts ? { target_concepts } : {}
      };
    });
    const storage = c.storage?.container ? {
      ...c.storage,
      container: conceptRenameLookup.get(c.storage.container.toLowerCase()) ?? c.storage.container
    } : c.storage;
    return {
      ...c,
      name: newConceptName,
      ...fields ? { fields } : {},
      ...storage ? { storage } : {}
    };
  });
  const matrices = schema.matrices.map((mx) => {
    const source = conceptRenameLookup.get(mx.source.toLowerCase()) ?? mx.source;
    const target = conceptRenameLookup.get(mx.target.toLowerCase()) ?? mx.target;
    return {
      ...mx,
      source,
      target
    };
  });
  const taxonomy = schema.taxonomy.map((edge) => {
    const parent = conceptRenameLookup.get(edge.parent.toLowerCase()) ?? edge.parent;
    const child = conceptRenameLookup.get(edge.child.toLowerCase()) ?? edge.child;
    return { parent, child };
  });
  return { concepts, matrices, taxonomy };
}
function familySlug(raw) {
  return String(raw ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
function declMetaOf(fm, label, location) {
  const family = familySlug(fm?.blueprint_name || fm?.title || label);
  const version = fm?.blueprint_version ? String(fm.blueprint_version) : void 0;
  return { family, ...version ? { version } : {}, ...location ? { location } : {} };
}
function attachDeclaredBy(schema, provenance, fallback) {
  const metaFor = (source) => (source ? provenance.meta.get(source) : void 0) ?? fallback;
  for (const c of schema.concepts) {
    const cm = metaFor(provenance.concept.get(c.name.toLowerCase())?.source);
    if (cm) c.declaredBy = cm;
    for (const f of c.fields ?? []) {
      const fk = `${c.name.toLowerCase()}.${f.name.toLowerCase()}`;
      const src = provenance.field.get(fk) ?? provenance.starField.get(f.name.toLowerCase())?.source;
      const fm = metaFor(src);
      if (fm) f.declaredBy = fm;
    }
  }
  for (const mx of schema.matrices) {
    const mm = metaFor(provenance.matrix.get(mx.name.toLowerCase())?.source);
    if (mm) mx.declaredBy = mm;
  }
}
function expandFieldTargets(concepts, globalFields, sourceLabel, errors, provenance, isHost = true) {
  if (!globalFields || globalFields.length === 0) return;
  for (const gf of globalFields) {
    if (gf.scope === "*") {
      if (provenance) {
        const key = gf.field.name.toLowerCase();
        const prior = provenance.starField.get(key);
        if (prior) {
          if (canonicalizeDefinition(prior.def) !== canonicalizeDefinition(gf.field)) {
            errors.push({
              path: `includes.Field.${gf.field.name}`,
              message: `[COMPOSITION_COLLISION] Field Definition "${gf.field.name}" with concept:: * collision detected between included templates "${prior.source}" and "${sourceLabel}". Use frontmatter \`alias\` to resolve collisions.`,
              severity: "error"
            });
          }
        } else {
          provenance.starField.set(key, { source: sourceLabel, def: gf.field });
        }
      }
      for (const c of concepts) {
        if (c.type === "text") continue;
        if (!c.fields) c.fields = [];
        const existingField = c.fields.find(
          (f) => f.name.toLowerCase() === gf.field.name.toLowerCase()
        );
        if (!existingField) {
          c.fields.push({ ...gf.field });
        }
      }
    } else if (gf.scope === "list") {
      const targets = gf.targets ?? [];
      for (const t of targets) {
        const concept = concepts.find((c) => c.name.toLowerCase() === t.toLowerCase());
        if (!concept) {
          errors.push({
            path: `Field Definition.${gf.field.name}.concept`,
            message: `Unknown concept "${t}" in Field "${gf.field.name}" concept list`,
            severity: "error"
          });
          continue;
        }
        if (!concept.fields) concept.fields = [];
        const existingIdx = concept.fields.findIndex(
          (f) => f.name.toLowerCase() === gf.field.name.toLowerCase()
        );
        if (existingIdx === -1) {
          concept.fields.push({ ...gf.field });
        } else if (concept.fields[existingIdx].scope !== "concept") {
          concept.fields[existingIdx] = { ...gf.field };
        }
      }
    }
  }
}
function applyAliasToExtensions(extensions, alias) {
  if (!alias || !alias.concepts && !alias.fields) return extensions;
  const conceptMap = alias.concepts ?? {};
  const fieldMap = alias.fields ?? {};
  const conceptRenameLookup = /* @__PURE__ */ new Map();
  for (const [oldName, newName] of Object.entries(conceptMap)) {
    conceptRenameLookup.set(oldName.toLowerCase(), newName);
  }
  const fieldRenameLookup = /* @__PURE__ */ new Map();
  for (const [oldKey, newKey] of Object.entries(fieldMap)) {
    fieldRenameLookup.set(oldKey.toLowerCase(), newKey);
  }
  return extensions.map((ext) => {
    const oldConcept = ext.concept;
    const newConcept = conceptRenameLookup.get(oldConcept.toLowerCase()) ?? oldConcept;
    const fields = ext.fields.map((f) => {
      const oldFieldKey = `${oldConcept.toLowerCase()}.${f.name.toLowerCase()}`;
      const aliasVal = fieldRenameLookup.get(oldFieldKey);
      const newFieldName = aliasVal ? aliasVal.includes(".") ? aliasVal.split(".").pop() : aliasVal : f.name;
      const target_concepts = f.target_concepts?.map(
        (tc) => conceptRenameLookup.get(tc.toLowerCase()) ?? tc
      );
      return {
        ...f,
        name: newFieldName,
        ...target_concepts ? { target_concepts } : {}
      };
    });
    return { ...ext, concept: newConcept, fields };
  });
}
function collectLocalExtensions(localExtensions, includedConceptNames, includesIncomplete, selfLabel, errors, out) {
  if (!localExtensions || localExtensions.length === 0) return;
  for (const ext of localExtensions) {
    for (const prop of ext.forbiddenProperties ?? []) {
      errors.push({
        path: `${CONCEPT_EXTENSION}.${ext.concept}.${prop}`,
        code: "EXTENSION_PROPERTY_FORBIDDEN",
        message: `Concept Extension "${ext.concept}" MUST NOT declare property "${prop}": a Concept Extension only adds Field Definitions and accepts only slug.`,
        severity: "error"
      });
    }
    for (const af of ext.ambiguousFields ?? []) {
      errors.push({
        path: `Field Definition.${af.name}.concept`,
        code: "EXTENSION_FIELD_TARGET_AMBIGUOUS",
        message: `Extension field "${af.name}" declares concept:: ${af.target}: an extension field MUST name exactly one Concept in concept:: (neither "*" nor an array).`,
        severity: "error"
      });
    }
    if (!includesIncomplete && !includedConceptNames.has(ext.concept.toLowerCase())) {
      errors.push({
        path: `${CONCEPT_EXTENSION}.${ext.concept}`,
        code: "EXTENSION_TARGET_UNKNOWN",
        message: `Concept Extension "${ext.concept}" targets a Concept not found in the bluepriNNt's \`includes\` closure.`,
        severity: "error"
      });
      continue;
    }
    if (ext.fields.length > 0) {
      out.push({ concept: ext.concept, fields: ext.fields, source: selfLabel });
    }
  }
}
function applyConceptExtensions(concepts, extensions, provenance, errors) {
  if (extensions.length === 0) return;
  const appliedExtFields = /* @__PURE__ */ new Map();
  for (const ext of extensions) {
    const target = concepts.find((c) => c.name.toLowerCase() === ext.concept.toLowerCase());
    if (!target) continue;
    target.fields = target.fields ? [...target.fields] : [];
    for (const extField of ext.fields) {
      const fk = `${target.name.toLowerCase()}.${extField.name.toLowerCase()}`;
      const priorExt = appliedExtFields.get(fk);
      if (priorExt) {
        if (priorExt.source === ext.source && canonicalizeDefinition(priorExt.field) === canonicalizeDefinition(extField)) {
          continue;
        }
        errors.push({
          path: `${CONCEPT_EXTENSION}.${target.name}.${extField.name}`,
          code: "EXTENSION_FIELD_COLLISION",
          message: `Extension field "${extField.name}" on Concept "${target.name}" collides between Concept Extensions in "${priorExt.source}" and "${ext.source}".`,
          severity: "error",
          meta: {
            concept: target.name,
            field: extField.name,
            sources: [priorExt.source, ext.source]
          }
        });
        continue;
      }
      const existing = target.fields.find(
        (f) => f.name.toLowerCase() === extField.name.toLowerCase()
      );
      if (existing) {
        const upstreamSource = provenance.field.get(fk) ?? provenance.starField.get(extField.name.toLowerCase())?.source ?? provenance.concept.get(target.name.toLowerCase())?.source ?? "upstream";
        if (canonicalizeDefinition(existing) === canonicalizeDefinition(extField)) {
          errors.push({
            path: `${CONCEPT_EXTENSION}.${target.name}.${extField.name}`,
            code: "EXTENSION_FIELD_REDUNDANT",
            message: `Extension field "${extField.name}" on Concept "${target.name}" in "${ext.source}" has the identical canonical form to the field declared by "${upstreamSource}" and was merged; consider removing the redundant extension field from "${ext.source}".`,
            severity: "info",
            meta: {
              concept: target.name,
              field: extField.name,
              upstreamSource,
              extensionSource: ext.source
            }
          });
        } else {
          const resolutions = [
            "rename the local extension field with a reconcile of its values",
            "drop the local extension field in favor of the upstream field"
          ];
          errors.push({
            path: `${CONCEPT_EXTENSION}.${target.name}.${extField.name}`,
            code: "EXTENSION_FIELD_COLLISION",
            message: `Extension field "${extField.name}" on Concept "${target.name}" collides between "${upstreamSource}" and "${ext.source}". Choose one resolution: (1) ${resolutions[0]}, or (2) ${resolutions[1]}.`,
            severity: "error",
            promptHint: `Resolve EXTENSION_FIELD_COLLISION on ${target.name}.${extField.name}: either ${resolutions[0]}, or ${resolutions[1]}.`,
            meta: {
              concept: target.name,
              field: extField.name,
              upstreamSource,
              extensionSource: ext.source,
              resolutions
            }
          });
        }
        continue;
      }
      target.fields.push({ ...extField });
      appliedExtFields.set(fk, { source: ext.source, field: extField });
      provenance.field.set(fk, ext.source);
    }
    if (target.storage && !target.storage.lifecycleTransitions) {
      const lifecycle = lifecycleFieldOf(target.fields);
      if (lifecycle) {
        target.storage.lifecycleField = lifecycle.name;
        target.storage.lifecycleTransitions = lifecycle.transitions;
      }
    }
  }
}
function mergeDefinition(incoming, incomingSource, kindLabel, seen, target, errors, isHost = false) {
  const key = incoming.name.toLowerCase();
  const prior = seen.get(key);
  const alreadyInTarget = target.some((item) => item.name.toLowerCase() === key);
  if (prior) {
    if (canonicalizeDefinition(prior.def) !== canonicalizeDefinition(incoming)) {
      if (!isHost && prior.source !== incomingSource) {
        errors.push({
          path: `includes.${kindLabel}.${incoming.name}`,
          message: `[COMPOSITION_COLLISION] ${kindLabel} Definition "${incoming.name}" collision detected between included templates "${prior.source}" and "${incomingSource}". Use frontmatter \`alias\` to resolve collisions.`,
          severity: "error"
        });
      } else {
        errors.push({
          path: `includes.${kindLabel}.${incoming.name}`,
          message: `${kindLabel} Definition "${incoming.name}" is declared with different bodies by both "${prior.source}" and "${incomingSource}" \u2014 \`includes\` composition is additive and MUST NOT redeclare a Definition differently`,
          severity: "error"
        });
      }
    } else if (!alreadyInTarget) {
      target.push(incoming);
    }
    return false;
  }
  seen.set(key, { source: incomingSource, def: incoming });
  target.push(incoming);
  return true;
}
function mergeSchemaInto(acc, incoming, incomingSource, provenance, errors, isHost = false) {
  for (const c of incoming.concepts) {
    mergeDefinition(c, incomingSource, "Concept", provenance.concept, acc.concepts, errors, isHost);
    for (const f of c.fields ?? []) {
      const fieldKey = `${c.name.toLowerCase()}.${f.name.toLowerCase()}`;
      const priorFieldSource = provenance.field.get(fieldKey);
      if (priorFieldSource && priorFieldSource !== incomingSource && !isHost) {
        const existingConcept = acc.concepts.find(
          (ac) => ac.name.toLowerCase() === c.name.toLowerCase()
        );
        const existingField = existingConcept?.fields?.find(
          (af) => af.name.toLowerCase() === f.name.toLowerCase()
        );
        if (existingField && JSON.stringify(existingField) !== JSON.stringify(f)) {
          errors.push({
            path: `includes.Field.${c.name}.${f.name}`,
            message: `[COMPOSITION_COLLISION] Field "${c.name}.${f.name}" collision detected between included templates "${priorFieldSource}" and "${incomingSource}". Use frontmatter \`alias\` to resolve collisions.`,
            severity: "error"
          });
        }
      } else if (!priorFieldSource) {
        provenance.field.set(fieldKey, incomingSource);
      }
    }
  }
  for (const mx of incoming.matrices) {
    mergeDefinition(mx, incomingSource, "Matrix", provenance.matrix, acc.matrices, errors, isHost);
  }
  for (const edge of incoming.taxonomy) {
    const existingIndex = acc.taxonomy.findIndex(
      (e) => e.child.toLowerCase() === edge.child.toLowerCase()
    );
    if (existingIndex !== -1) {
      if (isHost) {
        acc.taxonomy[existingIndex] = edge;
      }
    } else {
      acc.taxonomy.push(edge);
    }
  }
}
function resolveBlueprintTree(templateContent, resolveInclude, _seen, _depth, provenance) {
  const parsed = parseKnowledge(templateContent);
  const local = extractBlueprintSchema(parsed);
  const includes = parsed.frontmatter?.includes ?? [];
  const selfLabel = String(parsed.frontmatter?.title ?? "this template");
  const errors = [];
  provenance.meta.set(selfLabel, declMetaOf(parsed.frontmatter, selfLabel));
  if (!resolveInclude || includes.length === 0) {
    if (local.globalFields && local.globalFields.length > 0) {
      expandFieldTargets(local.concepts, local.globalFields, selfLabel, errors, provenance, true);
      delete local.globalFields;
    }
    const extensions = [];
    collectLocalExtensions(
      local.conceptExtensions,
      /* @__PURE__ */ new Set(),
      includes.length > 0,
      selfLabel,
      errors,
      extensions
    );
    delete local.conceptExtensions;
    if (_depth === 0) {
      attachDeclaredBy(local, provenance, declMetaOf(parsed.frontmatter, selfLabel));
      if (includes.length === 0) {
        errors.push(
          ...validateStorage(local.concepts),
          ...validateWritePolicy(local.concepts),
          ...validateIcons(local.concepts)
        );
      }
    }
    return { schema: local, errors, extensions };
  }
  if (_depth >= 10) {
    return {
      schema: local,
      errors: [
        {
          path: "includes",
          message: "Max inclusion depth of 10 exceeded",
          severity: "error"
        }
      ],
      extensions: []
    };
  }
  const base = { concepts: [], matrices: [], taxonomy: [] };
  const allExtensions = [];
  let hadUnresolvedInclude = false;
  for (const ref of includes) {
    const key = ref.name.toLowerCase();
    if (_seen.has(key)) {
      errors.push({
        path: `includes.${ref.name}`,
        message: `Cyclic \`includes\`: "${ref.name}" is already being composed further up the chain`,
        severity: "error"
      });
      continue;
    }
    const content = resolveInclude(ref);
    if (content === null) {
      hadUnresolvedInclude = true;
      errors.push({
        path: `includes.${ref.name}`,
        // One call per include, in the message itself: a reader told to hydrate a group
        // hydrates one and comes back. #1526 — `business` needs five siblings and the
        // domain user has no list of them. The call lives in the text because the
        // workspace integrity report does not carry `promptHint` through to the caller.
        code: "MISSING_INCLUDE",
        message: `Included bluepriNNt "${ref.name}" is not carried by the domaiNN${ref.url ? ` (declared at "${ref.url}")` : ""}${selfLabel ? `; "${selfLabel}" declares it in \`includes\`` : ""}. Hydrate it: hydrate_blueprint { "blueprint_name": "${ref.name}" }`,
        promptHint: `hydrate_blueprint { "blueprint_name": "${ref.name}" }`,
        meta: { include: ref.name, requestedBy: selfLabel },
        severity: "error"
      });
      continue;
    }
    const nested = resolveBlueprintTree(
      content,
      resolveInclude,
      /* @__PURE__ */ new Set([..._seen, key]),
      _depth + 1,
      provenance
    );
    errors.push(...nested.errors);
    const aliasedSchema = ref.alias ? applyAliasToSchema(nested.schema, ref.alias) : nested.schema;
    const aliasedExtensions = ref.alias ? applyAliasToExtensions(nested.extensions, ref.alias) : nested.extensions;
    const includedFm = parseKnowledge(content).frontmatter;
    const includedLabel = String(includedFm?.title ?? ref.name);
    provenance.meta.set(includedLabel, declMetaOf(includedFm, includedLabel, ref.url || ref.name));
    mergeSchemaInto(base, aliasedSchema, includedLabel, provenance, errors, false);
    allExtensions.push(...aliasedExtensions);
  }
  const includedConceptNames = new Set(base.concepts.map((c) => c.name.toLowerCase()));
  mergeSchemaInto(base, local, selfLabel, provenance, errors, true);
  collectLocalExtensions(
    local.conceptExtensions,
    includedConceptNames,
    hadUnresolvedInclude,
    selfLabel,
    errors,
    allExtensions
  );
  if (local.globalFields && local.globalFields.length > 0) {
    expandFieldTargets(base.concepts, local.globalFields, selfLabel, errors, provenance, true);
    delete base.globalFields;
  }
  if (_depth === 0) {
    applyConceptExtensions(base.concepts, allExtensions, provenance, errors);
    const conceptNames = new Set(base.concepts.map((c) => c.name.toLowerCase()));
    const BUILTIN_TARGETS = /* @__PURE__ */ new Set(["element", "item"]);
    for (const mx of base.matrices) {
      const srcKey = mx.source.toLowerCase();
      const tgtKey = mx.target.toLowerCase();
      if (!hadUnresolvedInclude && !conceptNames.has(srcKey) && !BUILTIN_TARGETS.has(srcKey)) {
        errors.push({
          path: `matrix.${mx.name}.source`,
          message: `Matrix "${mx.name}" source concept "${mx.source}" does not resolve to any concept in the composed template schema`,
          severity: "error"
        });
      }
      if (!hadUnresolvedInclude && !conceptNames.has(tgtKey) && !BUILTIN_TARGETS.has(tgtKey)) {
        errors.push({
          path: `matrix.${mx.name}.target`,
          message: `Matrix "${mx.name}" target concept "${mx.target}" does not resolve to any concept in the composed template schema`,
          severity: "error"
        });
      }
    }
    attachDeclaredBy(base, provenance, declMetaOf(parsed.frontmatter, selfLabel));
    if (!hadUnresolvedInclude) {
      errors.push(
        ...validateStorage(base.concepts),
        ...validateWritePolicy(base.concepts),
        ...validateIcons(base.concepts)
      );
    }
  }
  return { schema: base, errors, extensions: allExtensions };
}
function resolveBlueprintSchema(templateContent, resolveInclude, _seen = /* @__PURE__ */ new Set(), _depth = 0, _provenance) {
  const provenance = _provenance ?? {
    concept: /* @__PURE__ */ new Map(),
    matrix: /* @__PURE__ */ new Map(),
    field: /* @__PURE__ */ new Map(),
    starField: /* @__PURE__ */ new Map(),
    meta: /* @__PURE__ */ new Map()
  };
  const { schema, errors } = resolveBlueprintTree(
    templateContent,
    resolveInclude,
    _seen,
    _depth,
    provenance
  );
  return { schema, errors };
}

// iNNfo/packages/nn-core/src/schema/field-values.ts
function valueKey(v) {
  if (v === null || v === void 0) return "";
  return String(v).trim().toLowerCase();
}
function validateFieldValue(def, value, path) {
  const diagnostics = [];
  if (value === void 0 || value === null) {
    return diagnostics;
  }
  if (def.multiple) {
    if (typeof value === "string" && value.includes(",") && !value.trim().startsWith("[")) {
      diagnostics.push({
        path,
        message: `Field "${def.name}" has unbracketed comma-separated value "${value}". Multi-valued fields should use [val1, val2]`,
        severity: "warning",
        code: "MULTI_VALUE_UNBRACKETED"
      });
    }
    const items = Array.isArray(value) ? value : [value];
    if (def.type === "select" && def.options && def.options.length > 0) {
      const allowedKeys = new Set(def.options.map(valueKey));
      for (const item of items) {
        if (!allowedKeys.has(valueKey(item))) {
          diagnostics.push({
            path,
            message: `Invalid value "${String(item)}" for "${def.name}". Allowed: ${def.options.join(", ")}`,
            severity: "error"
          });
        }
      }
    }
    return diagnostics;
  }
  if (def.type === "select" && Array.isArray(value)) {
    diagnostics.push({
      path,
      message: `Single-valued field "${def.name}" does not accept array values`,
      severity: "error"
    });
    return diagnostics;
  }
  if (def.type === "select" && def.options && def.options.length > 0) {
    const valStr = String(value);
    if (!def.options.includes(valStr)) {
      diagnostics.push({
        path,
        message: `Invalid value "${valStr}" for "${def.name}". Allowed: ${def.options.join(", ")}`,
        severity: "error"
      });
    }
  } else if (def.type === "number") {
    if (typeof value !== "number" || Number.isNaN(value)) {
      diagnostics.push({
        path,
        message: `Invalid numeric value "${String(value)}" for "${def.name}"`,
        severity: "error"
      });
    } else if (def.widget === "scale" && def.widgetConfig) {
      const { min, max, step } = def.widgetConfig;
      if (typeof min === "number" && value < min || typeof max === "number" && value > max) {
        diagnostics.push({
          path,
          message: `Value ${value} for "${def.name}" is outside declared bounds [${min ?? "-Infinity"}..${max ?? "Infinity"}]`,
          severity: "error"
        });
      }
      if (typeof step === "number" && step > 0) {
        const base = typeof min === "number" ? min : 0;
        const rem = Math.abs((value - base) % step);
        if (rem > 1e-9 && Math.abs(rem - step) > 1e-9) {
          diagnostics.push({
            path,
            message: `Value ${value} for "${def.name}" does not match declared step ${step}`,
            severity: "error"
          });
        }
      }
    }
  } else if (def.type === "boolean") {
    if (typeof value !== "boolean") {
      diagnostics.push({
        path,
        message: `Invalid boolean value "${String(value)}" for "${def.name}"`,
        severity: "error"
      });
    }
  }
  return diagnostics;
}

// iNNfo/packages/nn-core/src/validator/constants.ts
var RESERVED_CONCEPT_NAMES = /* @__PURE__ */ new Set(["Concepts", "Elements", "Markers"]);
var WIDGET_CONFIG_KEYS = {
  scale: ["min", "max", "step", "unit"],
  set: ["max_selections"],
  cycle: [],
  boolean: ["true_label", "false_label"],
  text: ["max_length"]
};

// iNNfo/packages/nn-core/src/schema/metaschema.ts
var REQUIRED_BY_PRIMITIVE = {
  [CONCEPT_DEFINITION]: ["type"],
  [FIELD_DEFINITION]: ["concept", "type"],
  [MATRIX_DEFINITION]: ["source", "target"]
};

// iNNfo/packages/nn-core/src/schema/nature.ts
var CORE_BLUEPRINT_NATURE = {
  sources: { structure: "catalog", ownership: "derived", role: "catalog" },
  artifacts: { structure: "catalog", ownership: "derived", role: "catalog" },
  procedures: { structure: "catalog", ownership: "derived", role: "procedure" },
  changes: { structure: "members", ownership: "derived", role: "changeset" },
  runs: { structure: "members", ownership: "authored", role: "procedure-run" },
  sidecar: { structure: "members", ownership: "derived", role: "sidecar" }
};
function roleOfBlueprint(blueprintName) {
  return CORE_BLUEPRINT_NATURE[blueprintName]?.role;
}

// iNNfo/packages/nn-core/src/naming/contract.ts
var ENTRYPOINT_FILENAME = "domaiNN_NN.md";
var SPEC_FILENAME = "spec_NN.md";
var NN_SUFFIX_RE = /_NN\.md$/i;
var SIDECAR_PATH_RE = /^(.*\.[^./\\]+)_sidecar_NN\.md$/i;
var STAMP_SUFFIX_RE = /^(.+)_(\d{8}T\d{6}Z)(?:-(\d+))?$/;
function baseOf(path) {
  const i = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return i < 0 ? path : path.slice(i + 1);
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
function coreBlueprintKey(parentSpecName) {
  return (parentSpecName ?? "").trim().toLowerCase().split("_")[0];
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
function parseSourceClass(path, raw) {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const parsed = parseName(base);
  const sourcePrefix = path.startsWith("sources/");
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
        segment: path,
        message: `A model is not cited by file path (\`${path}\`); ${GRAMMAR_HINT}.`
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

// iNNfo/packages/nn-core/src/address/index.ts
function isAddressError(value) {
  return value.kind === "error";
}

// iNNfo/packages/nn-core/src/sourceRef.ts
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
function slugifyHeading(text) {
  const stripped = nfc(text).replace(/^\s*#{1,6}\s*/, "").replace(/[*_`]/g, "");
  return stripped.split(/(?<=[\p{L}\p{N}])--(?=[\p{L}\p{N}])/gu).map(slugifyFlat).join("--");
}
function slugifyFlat(part) {
  const transliterated = stripCombiningMarks(part);
  const dashed = transliterated.trim().toLowerCase().replace(/\s+/g, "-");
  const filtered = dashed.replace(/[^\p{L}\p{N}-]+/gu, "");
  return filtered.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
}

// iNNfo/packages/nn-core/src/validator/removed-constructs.ts
function isItemMarkersMatrix(matrix) {
  return /^item-markers(?:\s+matrix)?$/i.test(matrix.name.trim());
}
function isFlagValue(value) {
  return /^[^\p{L}\p{N}]+$/u.test(value) || value.toLowerCase() === "x";
}
function sameName(a, b) {
  const lower = a.toLowerCase();
  return lower === b.toLowerCase() || slugify(a).toLowerCase() === slugify(b).toLowerCase() || slugifyHeading(a).toLowerCase() === slugifyHeading(b).toLowerCase();
}
function holdsValue(holder, marker, value) {
  if (!holder) return false;
  const key = Object.keys(holder).find((k) => sameName(k, marker));
  if (key === void 0) return false;
  const held = holder[key];
  const wanted = value.trim().toLowerCase();
  const parts = Array.isArray(held) ? held : [held];
  return parts.some(
    (p) => String(p ?? "").trim().toLowerCase() === wanted
  );
}
function findUnexpressedMarkerCells(parsed) {
  const found = [];
  for (const matrix of parsed.matrices ?? []) {
    if (!isItemMarkersMatrix(matrix)) continue;
    const rowsAreMarkers = /marker/i.test(matrix.source ?? "");
    for (const cell of matrix.cells) {
      const value = cell.value.trim();
      if (value === "" || isFlagValue(value)) continue;
      const item = rowsAreMarkers ? cell.col : cell.row;
      const marker = rowsAreMarkers ? cell.row : cell.col;
      let concept = "";
      let holder;
      for (const [conceptName, nodes] of parsed.elements.entries()) {
        const node = nodes.find((n) => sameName(n.name, item) || n.slug && sameName(n.slug, item));
        if (node) {
          concept = conceptName;
          holder = node.fields;
          break;
        }
      }
      if (!holder) {
        const conceptName = Object.keys(parsed.conceptFields ?? {}).find((c) => sameName(c, item));
        if (conceptName) {
          concept = conceptName;
          holder = parsed.conceptFields?.[conceptName];
        }
      }
      if (!holdsValue(holder, marker, value)) {
        found.push({ concept, element: item, column: marker, value });
      }
    }
  }
  return found;
}

// iNNfo/packages/nn-core/src/references.ts
function addressElementSlug(text) {
  if (!text || typeof text !== "string") return void 0;
  const trimmed = text.trim();
  if (!trimmed.includes("@")) return void 0;
  const parsed = parseAddress(trimmed);
  if (isAddressError(parsed)) return void 0;
  if (parsed.kind !== "unit" || parsed.unit.kind !== "element") return void 0;
  return parsed.unit.slug;
}
function updateReferenceString(text, oldName, newName) {
  if (!text || typeof text !== "string") return text;
  const oldSlug = slugify(oldName);
  if (addressElementSlug(text) !== void 0) return text;
  if (!text.trim().startsWith("[[") && !text.trim().endsWith("]]")) {
    if (slugify(text.trim()) === oldSlug) {
      const leadingSpaces = text.match(/^\s*/)?.[0] || "";
      const trailingSpaces = text.match(/\s*$/)?.[0] || "";
      return `${leadingSpaces}${newName}${trailingSpaces}`;
    }
  }
  if (!text.trim().startsWith("[[") && !text.trim().endsWith("]]")) {
    const qualifiedBracketRegex = new RegExp(`^(\\s*\\[[^\\]]+\\]\\s*)(.+)$`, "i");
    const matchBracket = text.match(qualifiedBracketRegex);
    if (matchBracket && slugify(matchBracket[2].trim()) === oldSlug) {
      const trailingSpaces = matchBracket[2].match(/\s*$/)?.[0] || "";
      return `${matchBracket[1]}${newName}${trailingSpaces}`;
    }
    const qualifiedColonRegex = new RegExp(`^(\\s*[^:]+::\\s*)(.+)$`, "i");
    const matchColon = text.match(qualifiedColonRegex);
    if (matchColon && slugify(matchColon[2].trim()) === oldSlug) {
      const trailingSpaces = matchColon[2].match(/\s*$/)?.[0] || "";
      return `${matchColon[1]}${newName}${trailingSpaces}`;
    }
  }
  return updateWikiLinks(text, oldName, newName);
}
function updateWikiLinks(text, oldName, newName) {
  if (!text || typeof text !== "string") return text;
  const oldSlug = slugify(oldName);
  return text.replace(/\[\[\s*([^\|]+?)(\s*\|[^\]]+)?\s*\]\]/gi, (match, target, alias) => {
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

// iNNfo/packages/nn-core/src/changeset/types.ts
var ACCEPTABLE_WARNING_CODES = [
  "EVIDENCE_UNKNOWN",
  "UNIT_WITHOUT_RECORD",
  "MODEL_WITHOUT_FILE",
  "EVIDENCE_SOURCE_CHANGED",
  "EDITED_WITHOUT_RECORD"
];
function jsonObjectKeys(text) {
  const keys = [];
  let depth = 0;
  let expectKey = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      if (depth === 1 && expectKey) {
        keys.push(JSON.parse(text.slice(i, j + 1)));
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
  const text = String(raw).trim();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: `${op} "${key}" must be a JSON object of field -> value` };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: `${op} "${key}" must be a JSON object of field -> value` };
  }
  const keys = jsonObjectKeys(text);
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
function addElementFieldsProblems(change) {
  if (change.op !== "add_element" || change.to === void 0) return [];
  const to = parseFieldMap(change.to, "to", "add_element");
  if (!to.ok) return [{ code: "INVALID_OPERATION", message: to.reason }];
  return [...to.values.keys()].filter((field) => field.toLowerCase() === "description").map(() => ({
    code: "USE_UPDATE_ELEMENT_TEXT",
    message: "the element prose is not a field; use update_element_text on the bare element target"
  }));
}
function addElementFieldsEntries(change) {
  if (change.op !== "add_element" || change.to === void 0) return [];
  const to = parseFieldMap(change.to, "to", "add_element");
  return to.ok ? [...to.values].map(([field, value]) => ({ field, to: value })) : [];
}
var ACCEPTABLE_WARNING_SET = new Set(ACCEPTABLE_WARNING_CODES);

// iNNfo/packages/nn-core/src/layout/canonical-order.ts
function canonicalConceptRank(schema) {
  const taxonomy = schema.taxonomy ?? [];
  const rank = /* @__PURE__ */ new Map();
  const push = (name) => {
    const key = name.trim().toLowerCase();
    if (key !== "" && !rank.has(key)) rank.set(key, rank.size);
  };
  for (const edge of taxonomy) if (!edge.parent) push(edge.child);
  for (const edge of taxonomy) {
    push(edge.parent);
    push(edge.child);
  }
  for (const c of schema.concepts) push(c.name);
  return rank;
}
function insertCanonically(order, added, rank) {
  const rankOf = (name) => rank.get(name.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
  for (const name of added) {
    const r = rankOf(name);
    const ranked = (entry) => rank.has(entry.toLowerCase());
    let at = order.findIndex((entry) => ranked(entry) && rankOf(entry) > r);
    if (at === -1) {
      let last = -1;
      order.forEach((entry, i) => {
        if (ranked(entry)) last = i;
      });
      at = last === -1 ? order.length : last + 1;
    }
    order.splice(at, 0, name);
  }
}

// iNNfo/packages/nn-core/src/mutate.ts
function requireArgs(args, keys) {
  const values = {};
  const missing = [];
  for (const key of keys) {
    const value = args[key];
    if (typeof value === "string" && value.length > 0) {
      values[key] = value;
    } else {
      missing.push(key);
    }
  }
  if (missing.length > 0) {
    return {
      ok: false,
      result: {
        success: false,
        errors: [
          {
            path: "",
            message: `${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} required`
          }
        ]
      }
    };
  }
  return { ok: true, values };
}
function unknownConceptMessage(conceptName, declaredNames) {
  let best;
  let bestDistance = Infinity;
  for (const name of declaredNames) {
    const dist = levenshteinDistance(conceptName.toLowerCase(), name.toLowerCase());
    if (dist < bestDistance) {
      bestDistance = dist;
      best = name;
    }
  }
  if (best !== void 0 && bestDistance <= 2) {
    return `Concept "${conceptName}" is not declared in the template. Did you mean "${best}"?`;
  }
  return `Concept "${conceptName}" is not declared in the template. Declared concepts: ${declaredNames.join(", ")}`;
}
function cloneKnowledge(model) {
  const { elements, ...rest } = model;
  const clonedElements = new ElementsMap();
  for (const [key, nodes] of elements.entries()) {
    clonedElements.set(
      key,
      nodes.map((node) => structuredClone(node))
    );
  }
  return { ...structuredClone(rest), elements: clonedElements };
}
function applyMutation(model, op, args, schema) {
  const draft = cloneKnowledge(model);
  const result = runMutation(draft, op, args, schema);
  if (result.success) {
    Object.assign(model, draft);
  }
  return result;
}
function freeze_slugs(model) {
  const existingSlugs = /* @__PURE__ */ new Set();
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (el.slugExplicit && el.slug) {
        existingSlugs.add(el.slug.toLowerCase());
      }
    }
  }
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (!el.slugExplicit) {
        const baseSlug = el.slug || slugifyHeading(el.name);
        let candidate = baseSlug;
        let counter = 1;
        while (existingSlugs.has(candidate.toLowerCase())) {
          candidate = `${baseSlug}-${counter++}`;
        }
        el.slug = candidate;
        el.slugExplicit = true;
        existingSlugs.add(candidate.toLowerCase());
      }
    }
  }
  return { success: true };
}
function modelHasUnfrozenElements(model) {
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (!el.slugExplicit) return true;
    }
  }
  return false;
}
var MUTATION_HANDLERS = {
  add_concept: (model, args) => addConcept(model, args),
  add_field: (model, args) => addField(model, args),
  add_element: (model, args, schema) => addElement(model, args, schema),
  update_field: (model, args, schema) => updateField(model, args, schema),
  remove_element: (model, args) => removeElement(model, args),
  rename_concept: (model, args, schema) => renameConcept(model, args, schema),
  rename_element: (model, args, schema) => renameElement(model, args, schema),
  update_matrix_cell: (model, args, schema) => updateMatrixCell(model, args, schema),
  update_element_text: (model, args) => updateElementText(model, args),
  update_concept_text: (model, args, schema) => updateConceptText(model, args, schema),
  update_concept_field: (model, args, schema) => updateConceptField(model, args, schema),
  remove_matrix: (model, args) => removeMatrix(model, args),
  add_matrix: (model, args) => addMatrix(model, args),
  generate_index: (model, args) => generateIndex(model, args),
  freeze_slugs: (model) => freeze_slugs(model),
  extract_instance: (model, args) => extractInstance(model, args),
  repin_blueprint: (model, args) => repinBlueprint(model, args),
  rename_field: (model, args) => renameFieldKey(model, args),
  set_field_default: (model, args) => setFieldDefault(model, args),
  close_model: (model) => closeModel(model)
};
function repinBlueprint(model, args) {
  const to = typeof args.to === "string" ? args.to.trim() : "";
  const url = typeof args.blueprintUrl === "string" ? args.blueprintUrl.trim() : "";
  const from = typeof args.from === "string" ? args.from.trim() : "";
  if (!to) {
    return { success: false, errors: [{ path: "to", message: 'repin_blueprint requires "to"' }] };
  }
  if (!url) {
    return {
      success: false,
      errors: [{ path: "blueprintUrl", message: 'repin_blueprint requires "blueprintUrl"' }]
    };
  }
  const fm = model.frontmatter;
  const current = fm.parent_spec?.name;
  if (from && typeof current === "string" && current.toLowerCase() !== from.toLowerCase()) {
    return {
      success: false,
      errors: [
        {
          path: "from",
          message: `repin_blueprint precondition failed: the model is pinned to "${current}", not "${from}"`
        }
      ]
    };
  }
  const version = to.match(/V_\d+-\d+-\d+/)?.[0];
  fm.parent_spec = { ...fm.parent_spec ?? {}, name: to, url };
  if (version) fm.blueprint_version = version;
  return { success: true };
}
function closeModel(model) {
  const fm = model.frontmatter;
  if (isModelClosed(fm)) {
    return {
      success: false,
      errors: [{ path: MODEL_CLOSED_KEY, message: "MODEL_CLOSED: the model is already closed" }]
    };
  }
  fm[MODEL_CLOSED_KEY] = true;
  return { success: true };
}
function renameFieldKey(model, args) {
  const from = typeof args.from === "string" ? args.from.trim() : "";
  const to = typeof args.to === "string" ? args.to.trim() : "";
  const scope = typeof args.conceptName === "string" ? args.conceptName.trim() : "";
  if (!from || !to) {
    return {
      success: false,
      errors: [{ path: "", message: 'rename_field requires "from" and "to"' }]
    };
  }
  if (from.toLowerCase() === to.toLowerCase()) {
    return {
      success: false,
      errors: [{ path: "to", message: 'rename_field "from" and "to" are the same field' }]
    };
  }
  let renamed = 0;
  for (const [concept, elements] of model.elements.entries()) {
    if (scope && concept.toLowerCase() !== scope.toLowerCase()) continue;
    for (const el of elements) {
      const key = Object.keys(el.fields).find((k) => k.toLowerCase() === from.toLowerCase());
      if (!key) continue;
      const value = el.fields[key];
      delete el.fields[key];
      el.fields[to] = value;
      const rawFields = el.rawFields;
      if (rawFields && rawFields[key] !== void 0) {
        const raw = rawFields[key];
        delete rawFields[key];
        rawFields[to] = raw;
      }
      renamed += 1;
    }
  }
  if (renamed === 0) {
    return {
      success: true,
      warnings: [{ path: "", message: `rename_field: no element carries "${from}"` }]
    };
  }
  return { success: true };
}
function setFieldDefault(model, args) {
  const fieldName = typeof args.fieldName === "string" ? args.fieldName.trim() : typeof args.name === "string" ? args.name.trim() : "";
  const value = args.value !== void 0 ? args.value : args.to;
  const scope = typeof args.conceptName === "string" ? args.conceptName.trim() : "";
  if (!fieldName) {
    return {
      success: false,
      errors: [{ path: "name", message: 'set_field_default requires "name"' }]
    };
  }
  if (value === void 0) {
    return { success: false, errors: [{ path: "to", message: 'set_field_default requires "to"' }] };
  }
  let filled = 0;
  for (const [concept, elements] of model.elements.entries()) {
    if (scope && concept.toLowerCase() !== scope.toLowerCase()) continue;
    for (const el of elements) {
      const existing = Object.keys(el.fields).find(
        (k) => k.toLowerCase() === fieldName.toLowerCase()
      );
      if (existing) continue;
      el.fields[fieldName] = value;
      filled += 1;
    }
  }
  if (filled === 0) {
    return {
      success: true,
      warnings: [
        { path: "", message: `set_field_default: every element already has "${fieldName}"` }
      ]
    };
  }
  return { success: true };
}
var LEVEL2_ONLY_OPS = /* @__PURE__ */ new Set(["add_concept", "add_field"]);
var LEVEL3_ONLY_OPS = /* @__PURE__ */ new Set(["add_matrix"]);
function runMutation(model, op, args, schema) {
  try {
    const handler = MUTATION_HANDLERS[op];
    if (!handler) {
      return { success: false, errors: [{ path: "", message: `Unknown operation: ${op}` }] };
    }
    if (model.frontmatter.read_only === true) {
      return {
        success: false,
        errors: [
          {
            path: "frontmatter.read_only",
            message: `Document is a read-only imported snapshot from "${model.frontmatter.imported_from ?? "origin"}". Direct mutations are prohibited; edit at the origin domain.`
          }
        ]
      };
    }
    if (LEVEL2_ONLY_OPS.has(op) && model.frontmatter.level !== 2) {
      return {
        success: false,
        errors: [
          {
            path: "frontmatter.level",
            message: `Operation "${op}" authors template primitives and is only valid on a level-2 template; this document is level ${model.frontmatter.level ?? "unset"}. Use add_element/update_field on a level-3 model, or target the parent template.`
          }
        ]
      };
    }
    if (LEVEL3_ONLY_OPS.has(op) && model.frontmatter.level !== 3) {
      return {
        success: false,
        errors: [
          {
            path: "frontmatter.level",
            message: `Operation "${op}" authors a Level-3 matrix table and is only valid on a level-3 kNNowledge model; this document is level ${model.frontmatter.level ?? "unset"}. On a bluepriNNt, declare a matrix with add_element on the "Matrix Definition" concept instead.`
          }
        ]
      };
    }
    if (op !== "freeze_slugs" && modelHasUnfrozenElements(model)) {
      freeze_slugs(model);
    }
    return finalizeLayout(handler(model, args, schema), model, schema);
  } catch (err) {
    return {
      success: false,
      errors: [{ path: "", message: err instanceof Error ? err.message : String(err) }]
    };
  }
}
function finalizeLayout(result, model, schema) {
  if (!result.success || !schema || model.sectionOrder === void 0) return result;
  const planned = new Set(model.sectionOrder.map((entry) => entry.toLowerCase()));
  const added = [];
  for (const [conceptName, elements] of model.elements.entries()) {
    if (planned.has(conceptName.toLowerCase())) continue;
    if (!elements.some((node) => !node.parentSlug && !node.parentElement)) continue;
    added.push(conceptName);
  }
  if (added.length > 0) insertCanonically(model.sectionOrder, added, canonicalConceptRank(schema));
  return result;
}
function addConcept(model, args) {
  const req = requireArgs(args, ["conceptName"]);
  if (!req.ok) return req.result;
  const { conceptName } = req.values;
  if (RESERVED_CONCEPT_NAMES.has(conceptName)) {
    return {
      success: false,
      errors: [
        {
          path: "Concept Definition",
          message: `"${conceptName}" is a reserved pseudo-concept name and MUST NOT be declared`
        }
      ]
    };
  }
  const defs = model.elements.get(CONCEPT_DEFINITION) ?? [];
  if (defs.some((c) => c.name.toLowerCase() === conceptName.toLowerCase())) {
    return {
      success: false,
      errors: [{ path: "", message: `Concept "${conceptName}" already exists` }]
    };
  }
  const fields = { type: args.type ?? "text" };
  if (args.icon !== void 0) {
    if (typeof args.icon === "string" && !isKnownIcon(args.icon)) {
      return {
        success: false,
        errors: [
          {
            path: "Concept Definition",
            message: `INVALID_ICON: icon "${args.icon}" is not a known icon; ${ICON_CATALOG_HINT}`
          }
        ]
      };
    }
    fields["icon"] = args.icon;
  }
  if (args.color !== void 0) fields["color"] = args.color;
  if (args.weight !== void 0) fields["weight"] = args.weight;
  defs.push({ type: CONCEPT_DEFINITION, name: conceptName, description: "", fields, markers: {} });
  model.elements.set(CONCEPT_DEFINITION, defs);
  return { success: true };
}
function addField(model, args) {
  const req = requireArgs(args, ["conceptName", "fieldName"]);
  if (!req.ok) return req.result;
  const { conceptName, fieldName } = req.values;
  let conceptVal = conceptName;
  if (typeof conceptName === "string") {
    const trimmed = conceptName.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      conceptVal = parsePropertyValue(trimmed);
    } else {
      conceptVal = trimmed;
    }
  }
  const defs = model.elements.get(CONCEPT_DEFINITION) ?? [];
  const declaredConceptNames = new Set(defs.map((c) => c.name.toLowerCase()));
  if (conceptVal === "*") {
  } else if (Array.isArray(conceptVal)) {
    for (const c of conceptVal) {
      if (!declaredConceptNames.has(String(c).toLowerCase())) {
        return {
          success: false,
          errors: [{ path: "concept", message: `Concept "${c}" not found` }]
        };
      }
    }
  } else if (typeof conceptVal === "string") {
    if (!declaredConceptNames.has(conceptVal.toLowerCase())) {
      return {
        success: false,
        errors: [{ path: "", message: `Concept "${conceptVal}" not found` }]
      };
    }
  }
  const fds = model.elements.get(FIELD_DEFINITION) ?? [];
  const existingField = fds.find(
    (f) => f.name.toLowerCase() === fieldName.toLowerCase() && JSON.stringify(f.fields["concept"]) === JSON.stringify(conceptVal)
  );
  if (existingField) {
    return {
      success: false,
      errors: [
        {
          path: "",
          message: `Field "${fieldName}" already exists on concept "${String(conceptVal)}"`
        }
      ]
    };
  }
  const fieldType = args.fieldType ?? args.type ?? "string";
  const fields = {
    concept: conceptVal,
    type: fieldType
  };
  if (args.multiple !== void 0) {
    const mult = args.multiple === true || args.multiple === "true";
    if (mult && fieldType !== "select") {
      return {
        success: false,
        errors: [
          {
            path: "multiple",
            message: `Field "${fieldName}" has multiple:: true, which requires type:: select (got "${fieldType}")`
          }
        ]
      };
    }
    fields["multiple"] = mult;
  }
  if (args.widget !== void 0) {
    const widget = String(args.widget).toLowerCase();
    if (widget === "scale" && fieldType !== "number") {
      return {
        success: false,
        errors: [
          { path: "widget", message: `widget "scale" requires type:: number (got "${fieldType}")` }
        ]
      };
    }
    if (widget === "boolean" && fieldType !== "boolean") {
      return {
        success: false,
        errors: [
          {
            path: "widget",
            message: `widget "boolean" requires type:: boolean (got "${fieldType}")`
          }
        ]
      };
    }
    if (widget === "cycle") {
      const opts = args.options;
      const hasOptions = Array.isArray(opts) ? opts.length > 0 : Boolean(opts);
      if (fieldType !== "select" || fields["multiple"] === true || !hasOptions) {
        return {
          success: false,
          errors: [
            {
              path: "widget",
              message: `widget "cycle" requires a single-valued select with options`
            }
          ]
        };
      }
    }
    if (widget === "set") {
      if (fieldType !== "select" || fields["multiple"] !== true) {
        return {
          success: false,
          errors: [
            { path: "widget", message: `widget "set" requires type:: select with multiple:: true` }
          ]
        };
      }
    }
    if (widget === "text" && fieldType !== "string") {
      return {
        success: false,
        errors: [
          { path: "widget", message: `widget "text" requires type:: string (got "${fieldType}")` }
        ]
      };
    }
    fields["widget"] = widget;
  }
  if (args.widget_config !== void 0 || args.widgetConfig !== void 0) {
    const cfg = args.widget_config ?? args.widgetConfig;
    const widget = fields["widget"];
    if (!widget) {
      return {
        success: false,
        errors: [
          { path: "widget_config", message: `"${fieldName}" declares widget_config but no widget` }
        ]
      };
    }
    const allowed = WIDGET_CONFIG_KEYS[widget] || [];
    if (typeof cfg === "object" && cfg !== null) {
      for (const k of Object.keys(cfg)) {
        if (!allowed.includes(k)) {
          return {
            success: false,
            errors: [
              {
                path: `widget_config.${k}`,
                message: `"${k}" is not a widget_config key for widget "${widget}". Allowed: ${allowed.join(", ") || "(none)"}`
              }
            ]
          };
        }
      }
      if (widget === "scale") {
        const scaleCfg = cfg;
        if (scaleCfg["min"] === void 0 || scaleCfg["max"] === void 0) {
          return {
            success: false,
            errors: [
              {
                path: "widget_config",
                message: `widget "scale" requires widget_config.min and max`
              }
            ]
          };
        }
        if (Number(scaleCfg["min"]) >= Number(scaleCfg["max"])) {
          return {
            success: false,
            errors: [
              {
                path: "widget_config",
                message: `widget "scale" min (${scaleCfg["min"]}) must be less than max (${scaleCfg["max"]})`
              }
            ]
          };
        }
      }
    }
    fields["widget_config"] = cfg;
  }
  if (args.options !== void 0) {
    if (typeof args.options === "string" && args.options.trim().startsWith("[")) {
      fields["options"] = parsePropertyValue(args.options);
    } else {
      fields["options"] = args.options;
    }
  }
  if (args.target_concepts !== void 0) fields["target_concepts"] = args.target_concepts;
  if (args.description !== void 0) fields["description"] = args.description;
  const previous = fds[fds.length - 1];
  if (previous && previous.trailingBlankLine === false) previous.trailingBlankLine = true;
  fds.push({ type: FIELD_DEFINITION, name: fieldName, description: "", fields, markers: {} });
  model.elements.set(FIELD_DEFINITION, fds);
  return { success: true };
}
function addElement(model, args, schema) {
  const req = requireArgs(args, ["conceptName", "elementName"]);
  if (!req.ok) return req.result;
  const { conceptName, elementName } = req.values;
  if (schema) {
    const declared = schema.concepts.find((c) => c.name.toLowerCase() === conceptName.toLowerCase());
    if (!declared) {
      const declaredNames = schema.concepts.map((c) => c.name);
      return {
        success: false,
        errors: [
          { path: "conceptName", message: unknownConceptMessage(conceptName, declaredNames) }
        ]
      };
    }
  }
  const existingElements = model.elements.get(conceptName) ?? [];
  const requestedSlug = typeof args.slug === "string" && args.slug.trim() ? args.slug.trim() : void 0;
  let mergeTarget;
  if (requestedSlug) {
    for (const [heldConcept, elements] of model.elements.entries()) {
      const found = elements.find((el) => el.slug?.toLowerCase() === requestedSlug.toLowerCase());
      if (!found) continue;
      if (heldConcept.toLowerCase() !== conceptName.toLowerCase() || args.merge !== true) {
        return {
          success: false,
          errors: [
            {
              path: "slug",
              message: `Slug "${requestedSlug}" already exists in this model \u2014 element slugs must be unique model-wide`
            }
          ]
        };
      }
      mergeTarget = found;
      break;
    }
  }
  if (!mergeTarget && existingElements.some((e) => e.name.toLowerCase() === elementName.toLowerCase())) {
    return {
      success: false,
      errors: [
        {
          path: "",
          message: `Element "${elementName}" already exists in concept "${conceptName}"`
        }
      ]
    };
  }
  if (args.fields !== void 0 && args.fields !== null) {
    return {
      success: false,
      errors: [
        {
          path: "fields",
          message: 'INVALID_OPERATION: add_element carries its initial fields in "to" (a JSON object of field -> value, the shape set_fields uses), never in "fields"'
        }
      ]
    };
  }
  const initialTo = args.to === void 0 || args.to === null ? void 0 : typeof args.to === "string" ? args.to : JSON.stringify(args.to);
  const toProblem = addElementFieldsProblems({ op: "add_element", to: initialTo })[0];
  if (toProblem) {
    return {
      success: false,
      errors: [{ path: "to", message: `${toProblem.code}: ${toProblem.message}` }]
    };
  }
  const reservedArgsKeys = /* @__PURE__ */ new Set([
    "conceptName",
    "elementName",
    "slug",
    "description",
    "fields",
    "to",
    // UP-06: the parent a child element nests under. An instruction to the mutation,
    // never a field of the element.
    "parent",
    "parentSlug",
    // Not a field: a change derives from `evidence`. Accepted here only so the
    // generic copy below does not smuggle it into the element's fields.
    "sources",
    "rationale",
    "approved_by",
    "author",
    "recovered_after",
    "timestamp",
    "scope",
    "change",
    // The batch slug resolver's instruction to fill an existing element addressed
    // by the change's explicit slug, never a field of that element.
    "merge"
  ]);
  const fields = {};
  for (const [k, v] of Object.entries(args)) {
    if (!reservedArgsKeys.has(k) && v !== void 0) {
      fields[k] = v;
    }
  }
  if (mergeTarget) {
    for (const entry of addElementFieldsEntries({ op: "add_element", to: initialTo })) {
      const written = writeFieldValue(mergeTarget, conceptName, entry.field, entry.to, schema);
      if (!written.success) return written;
    }
    for (const [name, value] of Object.entries(fields)) {
      const written = writeFieldValue(mergeTarget, conceptName, name, value, schema);
      if (!written.success) return written;
    }
    mergeTarget.name = elementName;
    if (typeof args.description === "string") mergeTarget.description = args.description;
    return { success: true };
  }
  const parentIdent = typeof args.parent === "string" && args.parent.trim() ? args.parent.trim() : typeof args.parentSlug === "string" && args.parentSlug.trim() ? args.parentSlug.trim() : void 0;
  let parentNode;
  if (parentIdent) {
    const found = findParentElement(model, parentIdent);
    if (!found) {
      return {
        success: false,
        errors: [
          {
            path: "parent",
            message: `Parent element "${parentIdent}" does not exist in this model; add it before nesting "${elementName}" under it`
          }
        ]
      };
    }
    parentNode = found.node;
    if (schema) {
      const parentConcept = schema.concepts.find(
        (c) => c.name.toLowerCase() === found.concept.toLowerCase()
      );
      if (parentConcept) {
        const nestingProblem = nestingNotDeclared(
          schema,
          parentConcept.name,
          elementName,
          conceptName
        );
        if (nestingProblem) {
          return { success: false, errors: [{ path: "parent", message: nestingProblem }] };
        }
      }
    }
  }
  let elementSlug;
  if (requestedSlug) {
    elementSlug = requestedSlug;
  } else {
    const existingSlugs = /* @__PURE__ */ new Set();
    for (const [, elements] of model.elements.entries()) {
      for (const el of elements) {
        if (el.slug) existingSlugs.add(el.slug.toLowerCase());
      }
    }
    const baseSlug = slugifyHeading(elementName);
    let candidate = baseSlug;
    let counter = 1;
    while (existingSlugs.has(candidate.toLowerCase())) {
      candidate = `${baseSlug}-${counter++}`;
    }
    elementSlug = candidate;
  }
  const newElement = {
    type: conceptName,
    name: elementName,
    description: args.description ?? "",
    fields,
    markers: {},
    slug: elementSlug,
    slugExplicit: true,
    trailingBlankLine: true,
    ...parentNode?.slug ? {
      // A nested heading is depth 3 (`### NN Layer:`); the parent's own depth decides
      // where the serializer draws it, this is the level it parses back as.
      headingDepth: 3,
      parentSlug: parentNode.slug,
      parentElement: { concept: parentNode.type, name: parentNode.name, slug: parentNode.slug }
    } : {}
  };
  for (const entry of addElementFieldsEntries({ op: "add_element", to: initialTo })) {
    const written = writeFieldValue(newElement, conceptName, entry.field, entry.to, schema);
    if (!written.success) return written;
  }
  const targetList = parentNode ? model.elements.get(conceptName) ?? [] : existingElements;
  const insertAt = parentNode ? parentSubtreeEnd(targetList, parentNode, model) : targetList.length;
  if (insertAt > 0) targetList[insertAt - 1].trailingBlankLine = true;
  targetList.splice(insertAt, 0, newElement);
  model.elements.set(conceptName, targetList);
  return { success: true };
}
function findParentElement(model, ident) {
  for (const [conceptName, list] of model.elements.entries()) {
    for (const node of list) if (matchesElement(node, ident)) return { concept: conceptName, node };
  }
  return void 0;
}
function nestingNotDeclared(schema, parentConcept, childName, childConcept) {
  if (schema.taxonomy.length === 0) return void 0;
  const declared = schema.taxonomy.some(
    (edge) => edge.parent.toLowerCase() === parentConcept.toLowerCase() && edge.child.toLowerCase() === childConcept.toLowerCase()
  );
  if (declared) return void 0;
  const allowed = schema.taxonomy.filter((edge) => edge.parent.toLowerCase() === parentConcept.toLowerCase()).map((edge) => edge.child);
  return allowed.length > 0 ? `Element "${childName}" of concept "${childConcept}" cannot be nested under a ${parentConcept}: the blueprint nests only ${allowed.join(", ")} there` : `Element "${childName}" of concept "${childConcept}" cannot be nested under a ${parentConcept}: the blueprint declares no child under it`;
}
function parentSubtreeEnd(list, parent, model) {
  const inSubtree = /* @__PURE__ */ new Set([parent]);
  const bySlug = /* @__PURE__ */ new Map();
  for (const [, nodes] of model.elements.entries()) {
    for (const node of nodes) if (node.slug) bySlug.set(node.slug.toLowerCase(), node);
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const [, nodes] of model.elements.entries()) {
      for (const node of nodes) {
        if (inSubtree.has(node)) continue;
        const parentSlug = node.parentSlug?.toLowerCase();
        const byParentSlug = parentSlug ? bySlug.get(parentSlug) : void 0;
        const byParentElement = node.parentElement?.slug ? bySlug.get(node.parentElement.slug.toLowerCase()) : void 0;
        if (byParentSlug && inSubtree.has(byParentSlug) || byParentElement && inSubtree.has(byParentElement)) {
          inSubtree.add(node);
          grew = true;
        }
      }
    }
  }
  let end = list.indexOf(parent) + 1;
  for (let i = end; i < list.length; i++) if (inSubtree.has(list[i])) end = i + 1;
  return end;
}
function matchesElement(e, target) {
  const tLower = target.toLowerCase();
  if (e.name.toLowerCase() === tLower) return true;
  if (e.slug && e.slug.toLowerCase() === tLower) return true;
  if (slugify(e.name).toLowerCase() === tLower) return true;
  if (slugifyHeading(e.name).toLowerCase() === tLower) return true;
  return false;
}
function coerceFieldValue(existing, incoming, def) {
  if (typeof incoming !== "string") return incoming;
  const declared = def?.type;
  if (declared === "number" || declared === void 0 && typeof existing === "number") {
    const trimmed = incoming.trim();
    if (trimmed !== "") {
      const asNumber2 = Number(trimmed);
      if (Number.isFinite(asNumber2)) return asNumber2;
    }
    return incoming;
  }
  if (declared === "boolean" || declared === void 0 && typeof existing === "boolean") {
    const lower = incoming.trim().toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
    return incoming;
  }
  if (Array.isArray(existing)) {
    const parsed = parsePropertyValue(incoming);
    if (Array.isArray(parsed)) return parsed;
    return incoming;
  }
  return incoming;
}
function updateField(model, args, schema) {
  let elementName = args.elementName || args.elementSlug || args.slug || "";
  let fieldName = args.fieldName || "";
  const conceptName = args.conceptName || "";
  const val = args.value !== void 0 ? args.value : args.to;
  if (args.target && typeof args.target === "string") {
    let clean = args.target.trim();
    if (clean.includes("@")) {
      clean = clean.slice(clean.indexOf("@") + 1);
    }
    const parts = clean.split("&");
    if (parts.length >= 2) {
      fieldName = parts[parts.length - 1];
      elementName = parts.slice(0, -1).join("&");
    } else if (parts.length === 1 && !elementName) {
      elementName = parts[0];
    }
  }
  if (!elementName || !fieldName) {
    const missing = [];
    if (!elementName) missing.push("elementName");
    if (!fieldName) missing.push("fieldName");
    return {
      success: false,
      errors: [
        {
          path: "",
          message: `${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} required`
        }
      ]
    };
  }
  if (fieldName.trim().toLowerCase() === "description") {
    return {
      success: false,
      errors: [
        {
          path: "fieldName",
          message: "USE_UPDATE_ELEMENT_TEXT: the element prose is not a field; use update_element_text on the bare element target (model@element)"
        }
      ]
    };
  }
  if (val === void 0) {
    return { success: false, errors: [{ path: "", message: "value is required" }] };
  }
  let foundElement;
  let foundConcept;
  if (conceptName) {
    const existingElements = model.elements.get(conceptName);
    if (!existingElements) {
      return {
        success: false,
        errors: [{ path: "", message: `Concept "${conceptName}" not found` }]
      };
    }
    foundElement = existingElements.find((e) => matchesElement(e, elementName));
    foundConcept = conceptName;
  } else {
    for (const [cName, elements] of model.elements.entries()) {
      const el = elements.find((e) => matchesElement(e, elementName));
      if (el) {
        foundElement = el;
        foundConcept = cName;
        break;
      }
    }
  }
  if (!foundElement || !foundConcept) {
    return {
      success: false,
      errors: [
        {
          path: "",
          message: `Element "${elementName}" not found${conceptName ? ` in concept "${conceptName}"` : ""}`
        }
      ]
    };
  }
  return writeFieldValue(foundElement, foundConcept, fieldName, val, schema);
}
function writeFieldValue(foundElement, foundConcept, fieldName, val, schema) {
  if (val === "") {
    delete foundElement.fields[fieldName];
    if (foundElement.rawFields) {
      delete foundElement.rawFields[fieldName];
    }
    return { success: true };
  }
  let parsedVal = val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      parsedVal = parsePropertyValue(trimmed);
    }
  }
  let fieldDef;
  if (schema && foundConcept) {
    const conceptObj = schema.concepts?.find(
      (c) => c.name.toLowerCase() === foundConcept.toLowerCase()
    );
    fieldDef = conceptObj?.fields?.find((f) => f.name.toLowerCase() === fieldName.toLowerCase());
    if (!fieldDef && Array.isArray(schema.fields)) {
      fieldDef = schema.fields.find(
        (f) => f.name.toLowerCase() === fieldName.toLowerCase() && (!f.concept || f.concept === "*" || (Array.isArray(f.concept) ? f.concept.some((c) => c.toLowerCase() === foundConcept.toLowerCase()) : String(f.concept).toLowerCase() === foundConcept.toLowerCase()))
      );
    }
  }
  const coercedVal = coerceFieldValue(foundElement.fields[fieldName], parsedVal, fieldDef);
  if (fieldDef) {
    const diags = validateFieldValue(fieldDef, coercedVal, `${foundConcept}.${fieldName}`);
    const errors = diags.filter((d) => d.severity === "error");
    if (errors.length > 0) {
      return {
        success: false,
        errors: errors.map((e) => ({ path: e.path, message: e.message }))
      };
    }
  }
  foundElement.fields[fieldName] = coercedVal;
  if (foundElement.rawFields && fieldName in foundElement.rawFields) {
    delete foundElement.rawFields[fieldName];
  }
  return { success: true };
}
function updateMatrixCell(model, args, schema) {
  const matrixName = args.matrixName || "";
  let matrixSlug = args.matrixSlug || "";
  let row = args.row || "";
  let col = args.col || "";
  const val = args.value !== void 0 ? String(args.value) : args.to !== void 0 ? String(args.to) : void 0;
  if (args.target && typeof args.target === "string") {
    let clean = args.target.trim();
    if (clean.includes("@")) {
      clean = clean.slice(clean.indexOf("@") + 1);
    }
    const parts = clean.split("&");
    if (parts.length >= 3) {
      matrixSlug = parts[0];
      row = parts[1];
      col = parts[2];
    }
  }
  if (!row || !col) {
    return { success: false, errors: [{ path: "", message: "row and col are required" }] };
  }
  if (val === void 0) {
    return { success: false, errors: [{ path: "", message: "value is required" }] };
  }
  const normalizeKey2 = (k) => k.replace(/[×xX]/g, "x").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  const matchesMatrix = (name, candidateSlug) => {
    if (matrixName && name.toLowerCase() === matrixName.toLowerCase()) return true;
    if (matrixSlug) {
      if (candidateSlug && candidateSlug.toLowerCase() === matrixSlug.toLowerCase()) return true;
      if (slugify(name).toLowerCase() === matrixSlug.toLowerCase()) return true;
      if (slugifyHeading(name).toLowerCase() === matrixSlug.toLowerCase()) return true;
      if (normalizeKey2(name) === normalizeKey2(matrixSlug)) return true;
    }
    if (matrixName) {
      if (slugify(name).toLowerCase() === slugify(matrixName).toLowerCase()) return true;
      if (slugifyHeading(name).toLowerCase() === slugifyHeading(matrixName).toLowerCase())
        return true;
      if (normalizeKey2(name) === normalizeKey2(matrixName)) return true;
    }
    return false;
  };
  let matrix = model.matrices.find((m) => matchesMatrix(m.name, m.slug));
  if (!matrix && model.frontmatter?.matrices) {
    const decl = model.frontmatter.matrices.find((d) => matchesMatrix(d.name, d.slug));
    if (decl) {
      matrix = model.matrices.find((m) => m.name.toLowerCase() === decl.name.toLowerCase());
    }
  }
  if (!matrix) {
    return {
      success: false,
      errors: [{ path: "", message: `Matrix "${matrixName || matrixSlug}" not found` }]
    };
  }
  const matchesCoord = (actual, requested) => {
    const a = actual.toLowerCase();
    const r = requested.toLowerCase();
    return a === r || slugify(a) === slugify(r) || slugifyHeading(a) === slugifyHeading(r) || normalizeKey2(a) === normalizeKey2(r);
  };
  const declared = declaredMatrixValues(schema, matrixName || matrixSlug, matrix.name);
  if (declared && declared.length > 0 && val !== void 0 && !cellValueAllowed(val, declared)) {
    return {
      success: false,
      errors: [
        {
          path: "",
          message: `Value "${val}" is not declared by matrix "${matrix.name}": allowed ${declared.map((v) => `"${v}"`).join(", ")} (or "-" for an empty cell).`
        }
      ]
    };
  }
  if (!val || val === "" || val === "-") {
    matrix.cells = matrix.cells.filter(
      (c) => !(matchesCoord(c.row, row) && matchesCoord(c.col, col)) && c.value && c.value !== "-"
    );
  } else {
    matrix.cells = matrix.cells.filter(
      (c) => matchesCoord(c.row, row) && matchesCoord(c.col, col) || c.value && c.value !== "-"
    );
    const cell = matrix.cells.find((c) => matchesCoord(c.row, row) && matchesCoord(c.col, col));
    if (cell) {
      cell.value = val;
    } else {
      matrix.cells.push({ row, col, value: val });
    }
  }
  pruneMatrixAxes(matrix);
  return { success: true };
}
function matrixDeclOf(schema, requested, resolvedName) {
  if (!schema || !Array.isArray(schema.matrices)) return void 0;
  const wantName = resolvedName.toLowerCase();
  const wantRequested = (requested || "").toLowerCase();
  const wantRequestedSlug = wantRequested ? slugify(wantRequested).toLowerCase() : "";
  const match = (d, key) => d.name.toLowerCase() === key || slugify(d.name).toLowerCase() === key || slugifyHeading(d.name).toLowerCase() === key;
  return schema.matrices.find((d) => d.name.toLowerCase() === wantName) || schema.matrices.find((d) => wantRequested && match(d, wantRequested)) || schema.matrices.find((d) => wantRequestedSlug && match(d, wantRequestedSlug));
}
function declaredMatrixValues(schema, requested, resolvedName) {
  const decl = matrixDeclOf(schema, requested, resolvedName);
  return decl && Array.isArray(decl.values) && decl.values.length > 0 ? decl.values : null;
}
function cellValueAllowed(value, declared) {
  const v = String(value).trim().toLowerCase();
  if (v === "" || v === "-") return true;
  return declared.some((d) => String(d).trim().toLowerCase() === v);
}
function removeElement(model, args) {
  const req = requireArgs(args, ["conceptName", "elementName"]);
  if (!req.ok) return req.result;
  const { conceptName, elementName } = req.values;
  const existingElements = model.elements.get(conceptName) ?? [];
  const targetEl = existingElements.find(
    (e) => e.name.toLowerCase() === elementName.toLowerCase() || e.slug && e.slug.toLowerCase() === elementName.toLowerCase() || slugifyHeading(e.name).toLowerCase() === elementName.toLowerCase()
  );
  const filtered = existingElements.filter(
    (e) => e.name.toLowerCase() !== elementName.toLowerCase() && (!e.slug || e.slug.toLowerCase() !== elementName.toLowerCase()) && slugifyHeading(e.name).toLowerCase() !== elementName.toLowerCase()
  );
  if (filtered.length === existingElements.length) {
    return {
      success: false,
      errors: [
        { path: "", message: `Element "${elementName}" not found in concept "${conceptName}"` }
      ]
    };
  }
  model.elements.set(conceptName, filtered);
  let cascadedCells = 0;
  if (model.matrices) {
    const targetIdent = elementName.toLowerCase();
    const targetSlug = targetEl?.slug?.toLowerCase();
    const targetHeading = targetEl ? slugifyHeading(targetEl.name).toLowerCase() : void 0;
    const unbracket = (s) => {
      const m = s.match(/^\[\[(.*)\]\]$/);
      return m ? m[1].toLowerCase() : s;
    };
    const namesTarget = (label) => {
      const lower = label.toLowerCase();
      const clean = unbracket(lower);
      return lower === targetIdent || clean === targetIdent || targetSlug !== void 0 && (lower === targetSlug || clean === targetSlug) || targetHeading !== void 0 && (lower === targetHeading || clean === targetHeading);
    };
    for (const matrix of model.matrices) {
      if (!matrix.cells) continue;
      const initialCount = matrix.cells.length;
      matrix.cells = matrix.cells.filter((c) => !namesTarget(c.row) && !namesTarget(c.col));
      cascadedCells += initialCount - matrix.cells.length;
      const axisNamesTarget = [...matrix.rows ?? [], ...matrix.cols ?? []].some(namesTarget);
      if (matrix.cells.length !== initialCount || axisNamesTarget) pruneMatrixAxes(matrix);
    }
  }
  return { success: true, cascadedMatrixCells: cascadedCells };
}
function subtreeOf(model, elementIdent, conceptName) {
  const ident = elementIdent.trim().toLowerCase();
  if (!ident) return null;
  const matches = (el) => Boolean(el.slug && el.slug.toLowerCase() === ident);
  let rootConcept;
  let root;
  const scoped = conceptName ? [[conceptName, model.elements.get(conceptName) ?? []]] : [...model.elements.entries()];
  for (const [concept, list] of scoped) {
    root = list.find(matches);
    if (root) {
      rootConcept = concept;
      break;
    }
  }
  if (!root || !rootConcept) return null;
  const picked = /* @__PURE__ */ new Set([root]);
  const elements = [
    { concept: rootConcept, node: root }
  ];
  const pending = [root.slug.toLowerCase()];
  while (pending.length > 0) {
    const parent = pending.shift();
    for (const [concept, list] of model.elements.entries()) {
      for (const el of list) {
        if (picked.has(el)) continue;
        if (!el.parentSlug || el.parentSlug.toLowerCase() !== parent) continue;
        if (!el.slug) continue;
        picked.add(el);
        elements.push({ concept, node: el });
        pending.push(el.slug.toLowerCase());
      }
    }
  }
  return {
    concept: rootConcept,
    elements,
    slugs: elements.map(({ node }) => node.slug)
  };
}
function extractInstance(model, args) {
  const elementIdent = String(args.elementName ?? args.elementIdent ?? args.slug ?? "").trim();
  if (!elementIdent) {
    return { success: false, errors: [{ path: "", message: "elementName is required" }] };
  }
  const conceptName = typeof args.conceptName === "string" ? args.conceptName : void 0;
  const subtree = subtreeOf(model, elementIdent, conceptName);
  if (!subtree) {
    return {
      success: false,
      errors: [
        {
          path: "",
          message: `Element "${elementIdent}" not found in this model`
        }
      ]
    };
  }
  const moved = new Set(subtree.elements.map(({ node }) => node));
  for (const [concept, list] of model.elements.entries()) {
    const kept = list.filter((el) => !moved.has(el));
    if (kept.length !== list.length) model.elements.set(concept, kept);
  }
  return { success: true, extracted: subtree };
}
function updateElementText(model, args) {
  let elementName = args.elementName || args.elementSlug || args.slug || "";
  const conceptName = args.conceptName || "";
  const text = typeof args.text === "string" ? args.text : typeof args.content === "string" ? args.content : typeof args.value === "string" ? args.value : typeof args.to === "string" ? args.to : void 0;
  if (args.target && typeof args.target === "string") {
    let clean = args.target.trim();
    if (clean.includes("@")) clean = clean.slice(clean.indexOf("@") + 1);
    const bodyIdx = clean.indexOf("&");
    if (bodyIdx !== -1) clean = clean.slice(0, bodyIdx);
    if (!elementName) elementName = clean.trim();
  }
  if (!elementName) {
    return { success: false, errors: [{ path: "", message: "elementName is required" }] };
  }
  if (text === void 0) {
    return { success: false, errors: [{ path: "", message: "to (or text) is required" }] };
  }
  let foundElement;
  if (conceptName) {
    const existingElements = model.elements.get(conceptName);
    if (!existingElements) {
      return {
        success: false,
        errors: [{ path: "", message: `Concept "${conceptName}" not found` }]
      };
    }
    foundElement = existingElements.find((e) => matchesElement(e, elementName));
  } else {
    for (const [, elements] of model.elements.entries()) {
      const el = elements.find((e) => matchesElement(e, elementName));
      if (el) {
        foundElement = el;
        break;
      }
    }
  }
  if (!foundElement) {
    return {
      success: false,
      errors: [
        {
          path: "",
          message: `Element "${elementName}" not found${conceptName ? ` in concept "${conceptName}"` : ""}`
        }
      ]
    };
  }
  foundElement.description = text;
  return { success: true };
}
function updateConceptText(model, args, schema) {
  const req = requireArgs(args, ["conceptName"]);
  if (!req.ok) return req.result;
  const { conceptName } = req.values;
  const text = typeof args.text === "string" ? args.text : typeof args.content === "string" ? args.content : typeof args.value === "string" ? args.value : typeof args.to === "string" ? args.to : "";
  if (!model.rawSections) {
    model.rawSections = {};
  }
  let targetKey = conceptName;
  if (schema) {
    const declared = schema.concepts.find((c) => c.name.toLowerCase() === conceptName.toLowerCase());
    if (declared) targetKey = declared.name;
  }
  for (const k of Object.keys(model.rawSections)) {
    if (k.toLowerCase() === conceptName.toLowerCase()) {
      targetKey = k;
      break;
    }
  }
  model.rawSections[targetKey] = text;
  if (model.sectionOrder && !model.sectionOrder.map((s) => s.toLowerCase()).includes(targetKey.toLowerCase())) {
    model.sectionOrder.push(targetKey);
  }
  return { success: true };
}
function updateConceptField(model, args, schema) {
  let conceptName = args.conceptName || "";
  let fieldName = args.fieldName || "";
  const val = args.value !== void 0 ? args.value : args.to;
  if (args.target && typeof args.target === "string") {
    let clean = args.target.trim();
    if (clean.includes("@")) {
      clean = clean.slice(clean.indexOf("@") + 1);
    }
    const ampIdx = clean.indexOf("&");
    if (ampIdx !== -1) {
      conceptName = clean.slice(0, ampIdx).trim();
      fieldName = clean.slice(ampIdx + 1).trim();
    } else if (!conceptName) {
      conceptName = clean;
    }
  }
  if (conceptName.toLowerCase().startsWith("concept:")) {
    conceptName = conceptName.slice("concept:".length).trim();
  }
  if (!conceptName || !fieldName) {
    const missing = [];
    if (!conceptName) missing.push("conceptName");
    if (!fieldName) missing.push("fieldName");
    return {
      success: false,
      errors: [
        {
          path: "",
          message: `${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} required`
        }
      ]
    };
  }
  if (val === void 0) {
    return { success: false, errors: [{ path: "", message: "value is required" }] };
  }
  let targetConceptKey = conceptName;
  if (schema) {
    const declared = schema.concepts.find((c) => c.name.toLowerCase() === conceptName.toLowerCase());
    if (declared) targetConceptKey = declared.name;
  } else if (model.conceptFields) {
    for (const k of Object.keys(model.conceptFields)) {
      if (k.toLowerCase() === conceptName.toLowerCase()) {
        targetConceptKey = k;
        break;
      }
    }
  }
  let parsedVal = val;
  let rawValString;
  if (typeof val === "string") {
    rawValString = val;
    const trimmed = val.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      parsedVal = parsePropertyValue(trimmed);
    }
  } else if (Array.isArray(val)) {
    rawValString = `[${val.join(", ")}]`;
  } else if (val !== null && val !== void 0) {
    rawValString = String(val);
  }
  if (schema) {
    const conceptObj = schema.concepts?.find(
      (c) => c.name.toLowerCase() === targetConceptKey.toLowerCase()
    );
    let fieldDef = conceptObj?.fields?.find((f) => f.name.toLowerCase() === fieldName.toLowerCase());
    if (!fieldDef && Array.isArray(schema.fields)) {
      fieldDef = schema.fields.find(
        (f) => f.name.toLowerCase() === fieldName.toLowerCase() && (!f.concept || f.concept === "*" || (Array.isArray(f.concept) ? f.concept.some((c) => c.toLowerCase() === targetConceptKey.toLowerCase()) : String(f.concept).toLowerCase() === targetConceptKey.toLowerCase()))
      );
    }
    if (fieldDef) {
      const diags = validateFieldValue(fieldDef, parsedVal, `${targetConceptKey}.${fieldName}`);
      const errors = diags.filter((d) => d.severity === "error");
      if (errors.length > 0) {
        return {
          success: false,
          errors: errors.map((e) => ({ path: e.path, message: e.message }))
        };
      }
    }
  }
  if (!model.conceptFields) model.conceptFields = {};
  if (!model.rawConceptFields) model.rawConceptFields = {};
  if (!model.conceptFields[targetConceptKey]) {
    model.conceptFields[targetConceptKey] = {};
  }
  if (!model.rawConceptFields[targetConceptKey]) {
    model.rawConceptFields[targetConceptKey] = {};
  }
  model.conceptFields[targetConceptKey][fieldName] = parsedVal;
  if (rawValString !== void 0) {
    model.rawConceptFields[targetConceptKey][fieldName] = rawValString;
  }
  if (model.sectionOrder && !model.sectionOrder.map((s) => s.toLowerCase()).includes(targetConceptKey.toLowerCase())) {
    model.sectionOrder.push(targetConceptKey);
  }
  return { success: true };
}
function matrixIdentMatches(name, ident) {
  const lower = ident.toLowerCase();
  return name.toLowerCase() === lower || slugify(name).toLowerCase() === lower || slugifyHeading(name).toLowerCase() === lower;
}
function addMatrix(model, args) {
  let matrixName = args.matrixName || args.name || args.matrixSlug || "";
  if (args.target && typeof args.target === "string") {
    let clean = args.target.trim();
    if (clean.includes("@")) clean = clean.slice(clean.indexOf("@") + 1);
    if (clean.toLowerCase().startsWith("matrix:")) clean = clean.slice("matrix:".length).trim();
    if (!matrixName) matrixName = clean;
  }
  if (matrixName.toLowerCase().startsWith("matrix:")) {
    matrixName = matrixName.slice("matrix:".length).trim();
  }
  if (!matrixName) {
    return { success: false, errors: [{ path: "", message: "matrixName is required" }] };
  }
  const exists = model.matrices && model.matrices.some((m) => matrixIdentMatches(m.name, matrixName)) || model.sectionOrder && model.sectionOrder.some((s) => {
    const ident = s.toLowerCase().startsWith("matrices: ") ? s.slice("matrices: ".length) : s;
    return matrixIdentMatches(ident, matrixName);
  });
  if (exists) {
    return {
      success: false,
      errors: [{ path: "", message: `Matrix "${matrixName}" already exists` }]
    };
  }
  const source = args.source || args.conceptName || "";
  const targetConcept = args.targetConcept || args.axisTarget || args.to || "";
  const listArg = (value) => {
    if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
    if (typeof value === "string")
      return value.split(",").map((v) => v.trim()).filter(Boolean);
    return [];
  };
  const elementNamesOf = (concept) => {
    if (!concept) return [];
    const nodes = model.elements.get(concept);
    return nodes ? nodes.map((n) => n.name) : [];
  };
  if (args.columns !== void 0 || args.rows !== void 0) {
    return {
      success: false,
      errors: [
        {
          path: "",
          message: "columns and rows are retired arguments; the axis universe is derived from the concepts"
        }
      ]
    };
  }
  const cells = [];
  if (!model.matrices) model.matrices = [];
  model.matrices.push({ name: matrixName, source, target: targetConcept, cells });
  if (model.sectionOrder && !model.sectionOrder.some((s) => {
    const ident = s.toLowerCase().startsWith("matrices: ") ? s.slice("matrices: ".length) : s;
    return matrixIdentMatches(ident, matrixName);
  })) {
    model.sectionOrder.push(`matrices: ${matrixName}`);
  }
  return { success: true };
}
function removeMatrix(model, args) {
  let matrixName = args.matrixName || args.matrixSlug || "";
  if (args.target && typeof args.target === "string") {
    let clean = args.target.trim();
    if (clean.includes("@")) {
      clean = clean.slice(clean.indexOf("@") + 1);
    }
    if (clean.toLowerCase().startsWith("matrix:")) {
      clean = clean.slice("matrix:".length).trim();
    }
    matrixName = clean;
  }
  if (matrixName.toLowerCase().startsWith("matrix:")) {
    matrixName = matrixName.slice("matrix:".length).trim();
  }
  if (!matrixName) {
    return { success: false, errors: [{ path: "", message: "matrixName is required" }] };
  }
  const mLower = matrixName.toLowerCase();
  const matchesMatrix = (name) => {
    return name.toLowerCase() === mLower || slugify(name).toLowerCase() === mLower || slugifyHeading(name).toLowerCase() === mLower;
  };
  let droppedCells;
  const doomed = (model.matrices ?? []).filter(
    (m) => matchesMatrix(m.name) && isItemMarkersMatrix(m)
  );
  if (doomed.length > 0) {
    const unexpressed = findUnexpressedMarkerCells({ ...model, matrices: doomed });
    if (unexpressed.length > 0) {
      const reason = typeof args.allowDataLoss === "string" ? args.allowDataLoss.trim() : "";
      if (!reason) {
        const cells = unexpressed.map(
          (c) => `${c.concept || "?"}.${c.element}.${c.column} = ${c.value}`
        );
        return {
          success: false,
          errors: [
            {
              path: "",
              message: `DATA_LOSS_REFUSED: removing "${matrixName}" would discard ${cells.length} valued cell(s) no field carries: ${cells.join("; ")}. Re-express each as a declared Field value first, or state the loss with a reason (a remove_matrix change carrying \`to:\` = the reason; a direct call, allowDataLoss: "<reason>").`
            }
          ]
        };
      }
      droppedCells = unexpressed;
    }
  }
  let found = false;
  if (model.matrices && model.matrices.length > 0) {
    const beforeLen = model.matrices.length;
    model.matrices = model.matrices.filter((m) => !matchesMatrix(m.name));
    if (model.matrices.length < beforeLen) {
      found = true;
    }
  }
  if (model.sectionOrder) {
    const beforeSecLen = model.sectionOrder.length;
    model.sectionOrder = model.sectionOrder.filter((s) => {
      if (s.toLowerCase().startsWith("matrices: ")) {
        const namePart = s.slice("matrices: ".length);
        return !matchesMatrix(namePart);
      }
      return !matchesMatrix(s);
    });
    if (model.sectionOrder.length < beforeSecLen) {
      found = true;
    }
  }
  if (!found) {
    return {
      success: false,
      errors: [{ path: "", message: `Matrix "${matrixName}" not found` }]
    };
  }
  return droppedCells ? { success: true, droppedCells } : { success: true };
}
function renameModelConceptBucket(model, conceptName, declaredName, newName) {
  const lowerOld = declaredName.toLowerCase();
  if (RESERVED_CONCEPT_NAMES.has(newName))
    return {
      success: false,
      errors: [{ path: "", message: `"${newName}" is a reserved pseudo-concept name` }]
    };
  if (model.elements.has(newName) || model.elements.has(declaredName)) {
    if (model.elements.has(newName))
      return {
        success: false,
        errors: [{ path: "", message: `Concept "${newName}" already exists in this model` }]
      };
    const nodes = model.elements.get(declaredName);
    for (const node of nodes) node.type = newName;
    model.elements.set(newName, nodes);
    model.elements.delete(declaredName);
    for (const edge of model.taxonomy) {
      if (edge.parent.toLowerCase() === lowerOld) edge.parent = newName;
      if (edge.child.toLowerCase() === lowerOld) edge.child = newName;
    }
    if (model.rawSections && model.rawSections[declaredName] !== void 0) {
      const raw = model.rawSections[declaredName];
      delete model.rawSections[declaredName];
      model.rawSections[newName] = raw;
    }
  }
  return { success: true };
}
function renameConcept(model, args, schema) {
  const req = requireArgs(args, ["conceptName", "newName"]);
  if (!req.ok) return req.result;
  const { conceptName, newName } = req.values;
  if (RESERVED_CONCEPT_NAMES.has(newName)) {
    return {
      success: false,
      errors: [
        { path: "Concept Definition", message: `"${newName}" is a reserved pseudo-concept name` }
      ]
    };
  }
  const lowerOld = conceptName.toLowerCase();
  const lowerNew = newName.toLowerCase();
  if (lowerOld === lowerNew)
    return {
      success: false,
      errors: [{ path: "", message: "newName must differ from conceptName" }]
    };
  const defs = model.elements.get(CONCEPT_DEFINITION) ?? [];
  const def = defs.find((c) => c.name.toLowerCase() === lowerOld);
  const declared = (schema?.concepts ?? []).find((c) => c.name.toLowerCase() === lowerOld);
  if (!def && declared) return renameModelConceptBucket(model, conceptName, declared.name, newName);
  if (!def) {
    return {
      success: false,
      errors: [
        { path: "", message: `Concept "${conceptName}" not found in Concept Definition elements` }
      ]
    };
  }
  if (defs.some((c) => c.name.toLowerCase() === lowerNew && c !== def)) {
    return {
      success: false,
      errors: [
        { path: "", message: `Concept "${newName}" already exists in Concept Definition elements` }
      ]
    };
  }
  def.name = newName;
  const fds = model.elements.get(FIELD_DEFINITION) ?? [];
  for (const f of fds) {
    if (typeof f.fields["concept"] === "string" && f.fields["concept"].toLowerCase() === lowerOld) {
      f.fields["concept"] = newName;
    }
  }
  if (fds.length > 0) model.elements.set(FIELD_DEFINITION, fds);
  const mds = model.elements.get(MATRIX_DEFINITION) ?? [];
  for (const m of mds) {
    if (typeof m.fields["source"] === "string" && m.fields["source"].toLowerCase() === lowerOld) {
      m.fields["source"] = newName;
    }
    if (typeof m.fields["target"] === "string" && m.fields["target"].toLowerCase() === lowerOld) {
      m.fields["target"] = newName;
    }
  }
  if (mds.length > 0) model.elements.set(MATRIX_DEFINITION, mds);
  model.elements.set(CONCEPT_DEFINITION, defs);
  const nodes = model.elements.get(conceptName);
  if (nodes) {
    for (const node of nodes) node.type = newName;
    model.elements.set(newName, nodes);
    model.elements.delete(conceptName);
  }
  for (const edge of model.taxonomy) {
    if (edge.parent.toLowerCase() === lowerOld) edge.parent = newName;
    if (edge.child.toLowerCase() === lowerOld) edge.child = newName;
  }
  if (model.rawSections) {
    const raw = model.rawSections[conceptName];
    if (raw !== void 0) {
      delete model.rawSections[conceptName];
      model.rawSections[newName] = raw;
    }
  }
  return { success: true };
}
function referenceFieldsByConcept(schema) {
  const map = /* @__PURE__ */ new Map();
  if (!schema) return map;
  for (const concept of schema.concepts) {
    const refs = /* @__PURE__ */ new Set();
    for (const f of concept.fields ?? []) {
      if (f.type === "reference" || f.type === "knowledge") refs.add(f.name.toLowerCase());
    }
    map.set(concept.name.toLowerCase(), refs);
  }
  return map;
}
function renameElement(model, args, schema) {
  const req = requireArgs(args, ["conceptName", "elementName", "newName"]);
  if (!req.ok) return req.result;
  const { conceptName, elementName, newName } = req.values;
  let lowerOld = elementName.toLowerCase();
  const lowerNew = newName.toLowerCase();
  if (lowerOld === lowerNew)
    return {
      success: false,
      errors: [{ path: "", message: "newName must differ from elementName" }]
    };
  const existingElements = model.elements.get(conceptName);
  if (!existingElements)
    return { success: false, errors: [{ path: "", message: `Concept "${conceptName}" not found` }] };
  const element = existingElements.find((e) => matchesElement(e, elementName));
  if (!element)
    return {
      success: false,
      errors: [
        { path: "", message: `Element "${elementName}" not found in concept "${conceptName}"` }
      ]
    };
  const oldDisplayName = element.name;
  const oldSlug = element.slug ?? slugify(oldDisplayName);
  lowerOld = oldDisplayName.toLowerCase();
  const duplicateSibling = existingElements.find(
    (e) => e !== element && e.name.toLowerCase() === lowerNew
  );
  if (duplicateSibling) {
    return {
      success: false,
      errors: [
        { path: "", message: `Element "${newName}" already exists in concept "${conceptName}"` }
      ]
    };
  }
  element.name = newName;
  for (const edge of model.taxonomy) {
    if (edge.parent.toLowerCase() === lowerOld) edge.parent = newName;
    if (edge.child.toLowerCase() === lowerOld) edge.child = newName;
  }
  for (const matrix of model.matrices) {
    for (const cell of matrix.cells) {
      if (cell.row.toLowerCase() === lowerOld) cell.row = newName;
      if (cell.col.toLowerCase() === lowerOld) cell.col = newName;
    }
    const rename = (label) => label.toLowerCase() === lowerOld ? newName : label;
    if (matrix.rows) matrix.rows = matrix.rows.map(rename);
    if (matrix.cols) matrix.cols = matrix.cols.map(rename);
  }
  const refsByConcept = referenceFieldsByConcept(schema);
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (el.fields) {
        const conceptRefs = refsByConcept.get(el.type.toLowerCase());
        for (const [fKey, fVal] of Object.entries(el.fields)) {
          const isRefField = conceptRefs?.has(fKey.toLowerCase()) ?? false;
          const rewrite = (s) => isRefField ? updateReferenceString(s, oldDisplayName, newName) : updateWikiLinks(s, oldDisplayName, newName);
          if (typeof fVal === "string") {
            el.fields[fKey] = rewrite(fVal);
          } else if (Array.isArray(fVal)) {
            el.fields[fKey] = fVal.map((item) => typeof item === "string" ? rewrite(item) : item);
          }
        }
      }
      if (el.description && typeof el.description === "string") {
        el.description = updateWikiLinks(el.description, oldDisplayName, newName);
      }
      if (Array.isArray(el.relationships)) {
        for (const rel of el.relationships) {
          if (!rel || typeof rel.target !== "string") continue;
          if (rel.target.toLowerCase() === lowerOld) {
            rel.target = newName;
          } else if (addressElementSlug(rel.target) === oldSlug) {
            rel.target = updateReferenceString(rel.target, oldDisplayName, newName);
          }
        }
      }
    }
  }
  if (model.rawSections) {
    for (const [sKey, sVal] of Object.entries(model.rawSections)) {
      if (typeof sVal === "string") {
        model.rawSections[sKey] = updateWikiLinks(sVal, oldDisplayName, newName);
      }
    }
  }
  model.elements.set(conceptName, existingElements);
  return { success: true };
}
function generateIndex(model, args) {
  const templateTaxonomy = args.taxonomy;
  const presentConcepts = /* @__PURE__ */ new Set();
  for (const c of model.elements.keys()) {
    if (c.toLowerCase() !== "concept definition" && c.toLowerCase() !== "field definition" && c.toLowerCase() !== "marker definition" && c.toLowerCase() !== "matrix definition") {
      presentConcepts.add(c);
    }
  }
  if (model.rawSections) {
    for (const c of Object.keys(model.rawSections)) {
      if (c.toLowerCase() !== "index") {
        presentConcepts.add(c);
      }
    }
  }
  const conceptDefs = model.elements.get(CONCEPT_DEFINITION);
  if (conceptDefs) {
    for (const cd of conceptDefs) {
      presentConcepts.add(cd.name);
    }
  }
  let finalEdges = [];
  if (templateTaxonomy && Array.isArray(templateTaxonomy) && templateTaxonomy.length > 0) {
    const edgesToKeep = templateTaxonomy.filter(
      (edge) => presentConcepts.has(edge.parent) && presentConcepts.has(edge.child)
    );
    const childNodesInKept = new Set(edgesToKeep.map((e) => e.child));
    for (const concept of presentConcepts) {
      if (!childNodesInKept.has(concept)) {
        edgesToKeep.push({ parent: "", child: concept });
      }
    }
    finalEdges = edgesToKeep;
  } else {
    for (const concept of presentConcepts) {
      finalEdges.push({ parent: "", child: concept });
    }
  }
  model.taxonomy = finalEdges;
  return { success: true };
}

// iNNfo/packages/nn-core/src/changeset/lineage/builder.ts
function buildLineageChangeset(input) {
  if (!input.evidence || !input.evidence.trim()) {
    throw new Error("buildLineageChangeset: every generated change needs evidence");
  }
  const changes = [];
  const skipped = [];
  const prefix = input.idPrefix ?? `${input.modelId}-lineage`;
  const nextId = () => `${prefix}-${String(changes.length + 1).padStart(2, "0")}`;
  const currentPin = input.model.frontmatter.parent_spec ?? {};
  const targetVersion = input.target.version ?? String(input.target.name).match(/V_\d+-\d+-\d+/)?.[0] ?? null;
  if (String(currentPin.name ?? "").toLowerCase() !== input.target.name.toLowerCase() || String(currentPin.url ?? "") !== input.target.url) {
    changes.push({
      id: nextId(),
      op: "repin_blueprint",
      target: input.modelId,
      ...currentPin.name ? { from: String(currentPin.name) } : {},
      to: input.target.name,
      blueprint_url: input.target.url,
      ...targetVersion ? { knowledge_version: targetVersion } : {},
      evidence: input.evidence
    });
  }
  for (const mapping of input.mappings ?? []) {
    if (!modelCarriesField(input.model, mapping.from, mapping.concept)) {
      skipped.push(`mapping ${mapping.from} -> ${mapping.to}: no element carries "${mapping.from}"`);
      continue;
    }
    changes.push({
      id: nextId(),
      op: "rename_field",
      target: input.modelId,
      from: mapping.from,
      to: mapping.to,
      ...mapping.concept ? { concept: mapping.concept } : {},
      evidence: input.evidence
    });
  }
  for (const dflt of input.defaults ?? []) {
    if (!modelLacksField(input.model, dflt.field, dflt.concept)) {
      skipped.push(`default ${dflt.field}: every element already carries it`);
      continue;
    }
    changes.push({
      id: nextId(),
      op: "set_field_default",
      target: input.modelId,
      name: dflt.field,
      to: dflt.value,
      ...dflt.concept ? { concept: dflt.concept } : {},
      evidence: input.evidence
    });
  }
  const document = {
    frontmatter: {
      spec_version: input.changesBlueprint.specVersion,
      level: 3,
      parent_spec: { name: "changes", url: input.changesBlueprint.url },
      blueprint_version: input.changesBlueprint.version,
      status: "proposed",
      ...input.author ? { author: input.author } : {},
      title: `Lineage reconciliation for ${input.modelId}`
    },
    changes
  };
  return { document, skipped };
}
function inScope(concept, scope) {
  return !scope || concept.toLowerCase() === scope.toLowerCase();
}
function modelCarriesField(model, field, scope) {
  const wanted = field.toLowerCase();
  for (const [concept, elements] of model.elements.entries()) {
    if (!inScope(concept, scope)) continue;
    for (const el of elements) {
      if (Object.keys(el.fields).some((k) => k.toLowerCase() === wanted)) return true;
    }
  }
  return false;
}
function modelLacksField(model, field, scope) {
  const wanted = field.toLowerCase();
  for (const [concept, elements] of model.elements.entries()) {
    if (!inScope(concept, scope)) continue;
    for (const el of elements) {
      if (!Object.keys(el.fields).some((k) => k.toLowerCase() === wanted)) return true;
    }
  }
  return false;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  applyMutation,
  buildLineageChangeset,
  freeze_slugs,
  parseKnowledge,
  planDomainScaffold,
  resolveBlueprintSchema,
  serializeKnowledge
});
