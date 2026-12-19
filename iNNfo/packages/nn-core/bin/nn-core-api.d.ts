/**
 * nn-core-api.d.ts: declarations for nn-core-api.cjs (nn-core 0.125.0).
 * GENERATED FILE, DO NOT EDIT. Regenerate: node scripts/build-nn-core-api.mjs
 */
/**
 * Derive a URL-safe slug from a name string:
 * - NFKD transliteration of diacritics
 * - lowercase
 * - whitespace and underscores → hyphens
 * - remove non-alphanumeric characters except hyphens
 * - collapse multiple hyphens
 * - trim leading/trailing hyphens
 */
declare function slugify(name: string): string;
/**
 * Derive a unique URL-safe slug, appending `-1`, `-2`, etc. on collision.
 * The `existingSlugs` set is mutated in place to include the generated slug.
 */
declare function uniqueSlugify(name: string, existingSlugs: Set<string>): string;

/**
 * Storage declaration of a Concept (design A1, A2). Pure and browser-safe:
 * no `fs`, no `path`.
 *
 * A Level-2 Concept Definition declares where its instances live through three
 * properties: `storage::` (`compact` | `distributed`), `container::` (the
 * distributed concept an instance is stored under) and `placement::` (the
 * folder template). A concept with no declaration is `compact`.
 */
type StorageMode = 'compact' | 'distributed';
/** What a Concept Definition declares, as read from its three properties. */
interface ConceptStorage {
    mode: StorageMode;
    /** Name of the container concept (`container::`). */
    container?: string;
    /** Raw placement template (`placement::`), validated by `parsePlacement`. */
    placement?: string;
    /** The raw `storage::` value when it is not an accepted mode (mode stays `compact`). */
    unknownMode?: string;
    /**
     * The name of the Field Definition that carries this concept's lifecycle, or undefined
     * when the concept declares none. It is resolved from the declarations, never from a
     * hard-coded name: the coNNtent Video calls it `status`, a Procedure Run calls it
     * `state`, and both are equally the concept's life.
     */
    lifecycleField?: string;
    /**
     * The declared lifecycle of `lifecycleField`: current value (`""` = unset) -> the values
     * it may move to, with `[]` meaning terminal. The version aggregation reads it to tell a
     * terminal model (a delivered episode, an archived record) from a working one, so the
     * vocabulary stays the bluepriNNt's own and never a list hard-coded in nn-core.
     */
    lifecycleTransitions?: Record<string, string[]>;
}

/** Plain JSON data. Everything the scope module returns is made of these. */
type JsonValue = null | boolean | number | string | JsonValue[] | {
    [key: string]: JsonValue;
};
/**
 * One link of a folder chain. Directory and document names are in the caller's
 * path space: `buildScopeChain` keeps whatever its probe speaks, `findScopeChain`
 * converts to domain-relative POSIX ('' is the root).
 */
interface ScopeLink {
    dir: string;
    /** The `scope: true` document that supplies this link's values, or null. */
    valuesDoc: string | null;
    kind: 'root' | 'scope';
    isolate: boolean;
}
/** Links run outermost first; the last link is the scope nearest the start. */
interface ScopeChain {
    /** The domaiNN root (the directory holding `domaiNN_NN.md`), even when the chain is cut below it. */
    root: string;
    links: ScopeLink[];
    /** The isolated scope directory that ended the chain, or null when it reaches the root. */
    cutAt: string | null;
}
/** A document the adapters could not use. `path` is domain-relative POSIX. */
interface DocumentFailure {
    ok: false;
    code: 'MALFORMED_FRONTMATTER' | 'UNREADABLE_DOCUMENT';
    path: string;
    detail: string;
}
type ScopeChainResult = {
    ok: true;
    chain: ScopeChain;
} | {
    ok: false;
    code: 'NO_DOMAIN_ROOT';
    searched: string[];
} | {
    ok: false;
    code: 'DUPLICATE_SCOPE_MARKER';
    dir: string;
    markers: string[];
} | DocumentFailure;
/**
 * One scope of the chain, as the fold sees it. The fold never sees paths: an adapter
 * (folder today, element later) turns a location into an ordered `ScopeNode[]`,
 * outermost first.
 */
interface ScopeNode {
    /** Stable, domain-relative and JSON-safe: '' is the root, 'groups/x' a folder scope. */
    id: string;
    /** Adapter-defined label ('root' | 'scope' | 'element'). The core never branches on it. */
    kind: string;
    /** Supplier document, domain-relative, or null when the node has none. */
    doc: string | null;
    isolate: boolean;
    values: Readonly<Record<string, JsonValue>>;
    /** Slot fillers this scope supplies: procedure id, then slot name. */
    fills?: Readonly<Record<string, Readonly<Record<string, JsonValue>>>>;
    /** Procedures this scope defines. */
    procedures?: readonly ProcedureDef[];
}
type SlotKind = 'value' | 'reference' | 'address' | 'procedure';
/**
 * A named extension point of a procedure. `value`, `reference`, and `address` slots take
 * run parameters; `procedure` slots take a reference to another procedure of the same chain,
 * `{ procedure: id }`.
 */
interface SlotDecl {
    name: string;
    kind: SlotKind;
    required: boolean;
    default?: JsonValue;
    /** Where in the procedure the slot sits: the slug of a step element of the procedure document. */
    step?: string;
}
/** A nearer procedure's claim to replace an ancestor procedure as a whole. */
interface ForkRecord {
    /** Id of the original procedure. */
    procedure: string;
    /** Node id of the scope that defines the original ('' is the root). */
    scope: string;
    /** The original's version when the fork was made. */
    version: string;
}
interface ProcedureDef {
    id: string;
    /** Node id of the defining scope. */
    scope: string;
    /** Defining document, domain-relative. */
    doc: string;
    version: string | null;
    slots: readonly SlotDecl[];
    forkOf?: ForkRecord;
}

/** The closed set of merge strategies. `append` is deferred. */
type MergeStrategy = 'override' | 'union' | 'none' | 'restrict';
/** Optional parameter filtering / validation for resolution. */
interface ResolveOptions {
    accept?: (value: JsonValue, supplier: Supplier) => boolean;
}
/** Who supplied a value: a node id (or the floor's id) and the document that declared it. */
interface Supplier {
    scope: string;
    doc: string | null;
}
/**
 * What the fold reads: the nodes outermost first, and the floor (the blueprint default),
 * which sits below every node. A node with `isolate: true` hides every node before it;
 * the floor is never hidden.
 */
interface LoadedChain {
    floor: ScopeNode | null;
    nodes: readonly ScopeNode[];
}
interface Candidate extends Supplier {
    value: JsonValue;
    /** The scope whose value displaced this one. */
    by: string;
}
interface ExplainTrace {
    v: 1;
    key: string;
    strategy: MergeStrategy;
    /** Every supplier the fold read, floor first, then the nodes outermost first. */
    consulted: Supplier[];
    /** The isolated node that ended the chain, or null. */
    cutAt: string | null;
    /** The supplier of an `override` value; null when absent and for `union`. */
    winner: Supplier | null;
    /** `override`: declarations that lost, nearest first. */
    overridden: Candidate[];
    /** `union`: one record per kept entry. */
    entries?: Array<{
        name: string;
        from: Supplier;
        shadowed: Candidate[];
    }>;
    /** `union`: items that were not `name=value`, kept visible instead of dropped. */
    skipped?: Array<Supplier & {
        item: JsonValue;
    }>;
    /** `none`: declarations of the key by ancestors and the floor that were NOT inherited, nearest first. */
    notInherited?: Array<Supplier & {
        value: JsonValue;
    }>;
}
type Resolution = {
    ok: true;
    key: string;
    strategy: MergeStrategy;
    present: boolean;
    value: JsonValue;
    explain: ExplainTrace;
} | {
    ok: false;
    code: 'UNSUPPORTED_STRATEGY';
    strategy: string;
};
/**
 * Pure fold of `key` over the chain with a merge strategy. Same input, same output; the
 * input is never mutated and the result is plain JSON (no functions, cycles, classes or
 * absolute paths). An unknown strategy is an error, never a fallback.
 *
 * - `override`: the nearest node that declares the key wins (an empty value declared
 *   nearer wins over a farther non-empty one); the floor is the last resort.
 * - `none`: only the target (innermost visible node) supplies the value; ancestors and
 *   the floor are never inherited and are listed in `explain.notInherited`.
 * - `union`: the named entries of every node, a nearer entry shadowing a farther one of
 *   the same name; entries are ordered by supplying scope, outermost first, then by
 *   declaration order.
 * - `restrict`: inner scopes can only tighten or maintain an array allowlist (set
 *   intersection), never broaden it.
 */
declare function resolve(loaded: LoadedChain, key: string, strategy: string, options?: ResolveOptions): Resolution;

/**
 * Changeset data models, types, and interfaces.
 * Normative document model for changesets conforming to blueprint 'changes'.
 */
/** Every operation a changeset change may carry. */
declare const CHANGE_OPS: readonly ["update_field", "set_fields", "add_element", "remove_element", "rename_element", "rename_concept", "update_matrix_cell", "update_concept_text", "update_concept_field", "remove_matrix", "add_matrix", "comment", "add_model", "move_model", "move_source", "remove_model", "extract_instance", "freeze_slugs", "bump_version", "update_element_text", "produce_artifact", "repin_blueprint", "rename_field", "set_field_default", "review_gate", "close_model", "accept_warnings"];
/** Execution fact stamped by `apply_change` when applying `accept_warnings`. */
interface ProvenanceAcceptedFact {
    model: string;
    codes: Record<string, number>;
    reviewer: string;
    accepted_at: string;
    change_ids?: string[];
}
type ChangeOp = (typeof CHANGE_OPS)[number];
type ChangeStatus = 'proposed' | 'applied' | 'partially_applied' | 'rejected' | 'conflict' | 'withdrawn' | 'superseded';
interface ChangeItem {
    id: string;
    op: ChangeOp;
    /**
     * Canonical D5 target address: model@element&field or model@matrix&row&col or model@concept.
     * `freeze_slugs`, `bump_version` and `close_model` target a bare model id; `bump_version` carries its level in `to`.
     */
    target: string;
    from?: string;
    to?: string;
    /**
     * Content hash of the target element when the change was written (the console's
     * element `hash`). A different current hash is a precondition failure. Optional:
     * absent means the change is not guarded by element content.
     */
    base_hash?: string;
    concept?: string;
    name?: string;
    slug?: string;
    fields?: Record<string, string>;
    author?: string;
    notes?: string;
    /**
     * Evidence the change derives from — the ONLY provenance of the mutation — in the
     * shared citation grammar (`<path>@## <Heading>`, `<csv>@<row>`, `<json>@/<pointer>`,
     * a bare path, or the literal tokens `decision` / `unknown`), or a bracketed list of
     * those (the keywords only ever alone). Mandatory at apply intake; the serialized
     * string is sealed into `proposal_sha`.
     */
    evidence?: string;
    /**
     * `add_matrix` only: the header elements the matrix is created with, `{columns, rows}`.
     * Sealed into `proposal_sha`; creates empty cells and records no cell units.
     */
    seed?: {
        columns?: string[];
        rows?: string[];
    };
    /**
     * `add_model` only: the parent bluepriNNt of the model to create (name and immutable
     * URL) and its optional initial `knowledge_version`. Sealed into `proposal_sha`.
     */
    blueprint_name?: string;
    blueprint_url?: string;
    knowledge_version?: string;
    /** `review_gate` only: the gate this verdict addresses (declared by the target's bluepriNNt). */
    gate?: string;
    /** `review_gate` only: exactly `approved` or `needs-change`. */
    verdict?: string;
    /** `review_gate` only: the sha256 hex the verdict reviewed (opaque to nn-core). */
    reviewed_hash?: string;
    /** `review_gate` only: optional sha256 hex of the plan the verdict did not approve. */
    plan_hash?: string;
    /** `accept_warnings` only: provenance warning codes accepted for `target`. Sealed into `proposal_sha`. */
    codes?: string[];
    /** `accept_warnings` only: optional change ids scoping the acceptance. Sealed into `proposal_sha`. */
    change_ids?: string[];
    /** Execution fact (`accept_warnings` only): snapshot counts stamped at apply. Outside the seal. */
    provenance_accepted?: ProvenanceAcceptedFact;
    /** Execution / Resolution annotations (excluded from proposal_sha) */
    status?: ChangeStatus;
    resolution?: string;
    resolved_slug?: string;
    /**
     * Execution fact stamped at apply: the canonical unit address of the change.
     * Outside the seal; also an annotation line, rewritten on write-back.
     */
    resolved_target?: string;
    /** Execution fact: one sha256 per evidence entry, in evidence order. Outside the seal. */
    evidence_sha256?: string[];
    /** Execution fact (`produce_artifact` only): lowercase hex sha256 of the produced artifact file. Outside the seal. */
    artifact_sha256?: string;
    /**
     * Execution fact (`extract_instance` only): the element slugs that moved into
     * the new instance model — the instance root first, then every descendant the
     * cut carried. The fold re-keys exactly this slug set (design A11), so it is
     * written by apply and excluded from `proposal_sha`.
     */
    extracted_slugs?: string[];
    /**
     * A same-model slug move (#1515): `"<model>@<old-slug>@<new-slug>"`. The fold re-keys that
     * element (and its descendants) from this change on, so a sealed changeset that spelled the
     * old slug resolves to the live element again. A repair writes it; no op produces it.
     * Excluded from `proposal_sha`, like every execution fact.
     */
    slug_rekeys?: string[];
    /** Per-change execution fact: when the change was applied, UTC (excluded from proposal_sha). */
    applied_at?: string;
    /** Per-change execution fact: the batch identity, the changeset stem (excluded from proposal_sha). */
    batch?: string;
    /** Every `key::` seen on this change, in order — including undeclared ones. Not serialized. */
    rawKeys?: string[];
}
interface ModelVersionTransition {
    /** Absent for a model created by `add_model` in the same apply. */
    base_version?: string;
    result_version: string;
}
interface ChangesetParentSpec {
    name: 'changes';
    url: string;
}
interface ChangesetFrontmatter {
    spec_version: string;
    /** A changeset is a valid iNNfo Level-3 document. */
    level: 3;
    parent_spec: ChangesetParentSpec;
    blueprint_version: string;
    status: ChangeStatus;
    /**
     * Deterministic SHA-256 seal computed over canonical proposed changes.
     * Absent only on an unsealed proposal; the apply engine seals it at intake.
     */
    proposal_sha?: string;
    applied_at?: string;
    /**
     * Batch-wide execution fact: the batch identity (the changeset stem), inherited by
     * every change that does not carry its own. Excluded from `proposal_sha`.
     */
    batch?: string;
    /**
     * Batch-wide execution fact: cited workspace-relative path -> lowercase hex sha256
     * of the file when the batch was applied. Excluded from `proposal_sha`.
     */
    evidence_sha256?: Record<string, string>;
    /**
     * Why the changeset was `rejected`, `withdrawn`, or `superseded`.
     * Execution annotation, excluded from `proposal_sha`.
     */
    resolution?: string;
    /** Workspace-relative path of the replacement changeset when `status === 'superseded'`. */
    superseded_by?: string;
    /** Map of affected model slugs to base and result versions */
    models?: Record<string, ModelVersionTransition>;
    title?: string;
    author?: string;
    /**
     * Atomicity of the proposal: defaults to `true` (any conflicted change conflicts every
     * change of the changeset and nothing is written, design D8). Set `atomic: false`
     * explicitly to allow partial apply. Sealed into `proposal_sha`.
     */
    atomic?: boolean;
    /**
     * Run context (design D3, B1): `<run-id>@<step-slug>` when the changeset was written
     * inside a procedure step. Sealed into `proposal_sha`: it is part of what was proposed,
     * and it is a frontmatter fact rather than `evidence` because an open run is not citable.
     * A human gate verdict carries none and links to its step through the step's evidence.
     */
    run?: string;
    workspace_id?: string;
    /** Provenance of every change in the file: exactly `human`, `agent` or `engine`. */
    author_kind?: string;
    /** A token naming the writer (for example `console`). */
    origin?: string;
    /** Non-empty text naming a person (required when the file carries a `review_gate` change). */
    reviewer?: string;
    [key: string]: unknown;
}
interface ChangesetDocument {
    frontmatter: ChangesetFrontmatter;
    changes: ChangeItem[];
    rawContent?: string;
}

/**
 * Write policy of a Concept (write-policy, slice 1). Pure and browser-safe: no `fs`,
 * no `path`.
 *
 * A write policy says which kinds of write the instances of a concept accept:
 *
 * - `mutable` (the default): elements may be added, updated and removed.
 * - `append-only`: elements may only be added; an existing element never changes.
 * - `read-only`: nothing may be written.
 *
 * It is declared at three levels and resolved as a cascade:
 *
 * 1. the bluepriNNt (`write_policy` in the spec frontmatter) - default for its concepts;
 * 2. the Concept Definition (`write_policy::`) - overrides the bluepriNNt default;
 * 3. the domaiNN root and its `scope: true` folders - may only tighten, never loosen.
 *
 * Levels 1-2 belong to the bluepriNNt author, so the concept wins outright. Level 3
 * belongs to the domaiNN owner and folds with the `restrict` strategy (set
 * intersection of the allowed operations). An `isolate` scope does NOT cut the chain
 * here: isolation must never become a way to loosen a write policy.
 *
 * An unrecognised value fails closed: it resolves as `read-only`.
 */

type WritePolicy = 'mutable' | 'append-only' | 'read-only';
/** What a Concept Definition declares through `write_policy::`. */
interface ConceptWritePolicy {
    /** The accepted policy; absent when the raw value is unknown. */
    policy?: WritePolicy;
    /** The raw value when it is not a known policy (validation reports it). */
    unknown?: string;
}

/** Concept `type::` values. The `as const` array is the single source of
 *  truth; `ConceptType` is derived from it so the two cannot drift. */
declare const CONCEPT_TYPES: readonly ["text", "list", "category", "weight", "steps", "sequence", "knowledge", "model"];
type ConceptType = (typeof CONCEPT_TYPES)[number];
/** Field Definition `type::` values (single source of truth for `FieldType`). */
declare const FIELD_TYPES: readonly ["string", "number", "boolean", "select", "reference", "image", "file", "video", "audio", "url", "markdown_inline", "markdown_file", "knowledge", "model", "address", "citation"];
type FieldType = (typeof FIELD_TYPES)[number];
type SpecLevel = 0 | 1 | 2 | 3;
interface ParentRef {
    name: string;
    url: string;
}
interface AliasMap {
    concepts?: Record<string, string>;
    fields?: Record<string, string>;
}
interface IncludedBlueprintRef {
    name: string;
    url: string;
    alias?: AliasMap;
}
interface TemplateProcedure {
    id: string;
    name: string;
    path: string;
    source_template?: string;
}
interface TemplateSkill {
    name: string;
    repo: string;
    path: string;
    /** Pinned commit SHA (40-hex). Immutability locator for a referenced external skill. */
    commit?: string;
    /** Optional, unenforced SHA-256 tree digest; preserved for round-trip only. */
    sha256?: string;
    /** SPDX license identifier. Required for a referenced external skill. */
    license?: string;
    source_template?: string;
}
interface ConceptField {
    name: string;
    type: FieldType;
    options?: string[];
    target_concepts?: string[];
    target_blueprint?: string;
    /** Optional human-readable explanation of what the field holds. */
    description?: string;
    /**
     * `<kind>[:<capability>]` (`models:image`, `voices`): the console populates this field's
     * picklist from the domaiNN's own catalog at export time, never from a declared list.
     */
    options_from?: string;
    multiple?: boolean;
    widget?: string;
    widgetConfig?: Record<string, unknown>;
    scope?: 'concept' | 'list' | '*';
    /**
     * Declared lifecycle of a `select` field (iNNfo V_0-9-0): current value (`""` = unset)
     * -> the values it may move to. Every key and every target is one of `options`. A field
     * without `transitions` accepts any option, as before.
     */
    transitions?: Record<string, string[]>;
}
interface Concept {
    name: string;
    slug?: string;
    parent?: string;
    icon?: string;
    type: ConceptType;
    color?: string;
    weight?: number;
    fields?: ConceptField[];
    tags?: string[];
    /** Optional human-readable explanation of what the concept represents. */
    description?: string;
    /** Storage declaration (`storage::`, `container::`, `placement::`). Absent means `compact`. */
    storage?: ConceptStorage;
    /** Write policy declaration (`write_policy::`). Absent means the bluepriNNt default. */
    writePolicy?: ConceptWritePolicy;
}
interface MatrixDecl {
    name: string;
    slug?: string;
    source: string;
    target: string;
    params: string;
    /** Values array (V_0-1-0+). When `params` is present without `values`, it is auto-converted (reader tolerance). */
    values?: string[];
    /** Widget type for matrix cell interaction: 'boolean' | 'cycle' | 'scale' | 'set' | 'text'. */
    widgetType?: string;
    /** Widget-specific configuration (inline JSON object). See iNNfo "Widget Configuration". */
    widgetConfig?: Record<string, unknown>;
    /** Optional human-readable explanation of what the matrix represents. */
    description?: string;
    /** Min heatmap color (CSS color) */
    min_color?: string;
    /** Max heatmap color (CSS color) */
    max_color?: string;
    /** Display label for the relationship */
    label?: string;
}
type RelationshipType = 'hierarchy' | 'evaluable_matrix' | 'graph_edge' | 'sequence';
interface RelationshipDecl {
    enabled: boolean;
    via?: string;
}
interface RelationshipTypeDef {
    name: RelationshipType;
    description: string;
    representation: string;
}
interface SpecFrontmatter {
    spec_version: string;
    spec_url: string;
    level: SpecLevel;
    knowledge_slug?: string;
    workspace_id?: string;
    parent?: string | ParentRef;
    parent_spec?: ParentRef;
    /**
     * Level-2 only. Names + URLs of peer templates whose Concept / Field /
     * Marker / Matrix Definitions are composed into this template's effective
     * schema **additively** (see iNNfo "Level 2 Template Structure"). Distinct
     * from `parent_spec` (the vertical conformance chain). Bare-string entries are tolerated on read and
     * normalized to `{ name, url: '' }`.
     */
    includes?: IncludedBlueprintRef[];
    procedures?: TemplateProcedure[];
    skills?: TemplateSkill[];
    alias?: AliasMap;
    title?: string;
    description?: string;
    author?: string;
    status?: string;
    concepts?: Concept[];
    matrices?: MatrixDecl[];
    relationship_types?: RelationshipTypeDef[];
    relationship_declarations?: Partial<Record<RelationshipType, RelationshipDecl>>;
    knowledge_version?: string;
    blueprint_version?: string;
    blueprint_name?: string;
    mode?: string;
    template?: string | Record<string, unknown>;
    [key: string]: unknown;
}
interface ElementNode {
    type: string;
    name: string;
    description: string;
    fields: Record<string, unknown>;
    markers: Record<string, number | string>;
    /** Optional slug derived from YAML `slug` field or auto-derived from name. */
    slug?: string;
    /**
     * HTML comment lines between the element heading and its first `key:: value`
     * (for example the manifest's `<!-- nn:auto -->` ownership marker). They are
     * outside `description` so the serializer can replay them in place.
     */
    rawLeading?: string[];
    /**
     * Whether a blank line separated this element from the next one in the
     * source (undefined for a programmatically constructed element, which
     * `serializeKnowledge` treats as `true`). The shipped corpus is not uniform:
     * most concepts blank-separate every element, but some description-only
     * concepts pack `## NN` headings back-to-back with none. Not meaningful
     * for the last element of a concept — a blank line always follows it,
     * regardless of this flag.
     */
    trailingBlankLine?: boolean;
    /**
     * Whether a blank line separated this element's last `key:: value` from its
     * prose description in the source. `description` is stored trimmed, so this
     * is the only record of that separation. The shipped corpus is split on it,
     * so `serializeKnowledge` replays what was there rather than assuming a rule.
     */
    descriptionBlankLine?: boolean;
    /**
     * Whether `slug` was AUTHORED as a `slug::` line, rather than derived by
     * `deriveElementSlugs`. Only an authored slug is written back: every element
     * carries a derived `slug` after parsing, so emitting unconditionally would
     * grow a `slug::` line on every element of every document on its first save.
     */
    slugExplicit?: boolean;
    /**
     * Exact source text (the RHS after `key:: `) for each field, as originally
     * authored — before `parsePropertyValue` normalizes it. `serializeKnowledge`
     * re-emits this verbatim when the field's current value still matches what
     * this raw text would parse to, so an untouched field keeps the author's
     * exact quoting/bracket choice (Requirement 5). A field whose value was
     * changed by a mutation has no matching raw text and falls through to
     * canonical serialization.
     */
    rawFields?: Record<string, string>;
    /**
     * Field names this element's source wrote on more than one `key:: value` line. The last line
     * wins in `fields`, so the earlier ones are silently lost; a reader that lints a document
     * (`validate_procedure`) reports them. Absent when no field repeats.
     */
    duplicateFields?: string[];
    /** Heading depth (2 for `##`, 3 for `###`, etc.). */
    headingDepth?: number;
    /** Enclosing parent element reference tracked during hierarchical heading parsing. */
    parentElement?: {
        concept: string;
        name: string;
        slug?: string;
    };
    /** Resolved slug of the parent element. */
    parentSlug?: string;
    /** Concept of the top-level section this element was parsed in. */
    sectionConcept?: string;
}
interface MatrixCell {
    row: string;
    col: string;
    value: string;
}
interface MatrixData {
    name: string;
    /** Left axis label, parsed from the table header's first cell
     *  (`| Source \ Target | ... |`). Empty for a label-less matrix, and
     *  written back empty — `serializeKnowledge` substitutes no placeholder. */
    source: string;
    /** Right axis label, parsed and written back the same way. */
    target: string;
    /** Evaluated cells only. A `-` in the table is the hole marker for an
     *  absent pair, never a cell. */
    cells: MatrixCell[];
    /** Row order of the table as read, set only when the cells alone would not
     *  yield it (a row holding only `-`, or a hole that would reorder). */
    rows?: string[];
    /** Column order of the table as read, under the same rule as `rows`. */
    cols?: string[];
}
interface TaxonomyEdge {
    parent: string;
    child: string;
}
/** Case-insensitive wrapper around Map<string, ElementNode[]> */
declare class ElementsMap {
    private _map;
    set(key: string, nodes: ElementNode[]): void;
    delete(key: string): boolean;
    has(key: string): boolean;
    get(key: string): ElementNode[] | undefined;
    keys(): string[];
    entries(): Array<[string, ElementNode[]]>;
    forEach(fn: (nodes: ElementNode[], key: string) => void): void;
    get size(): number;
    [Symbol.iterator](): ArrayIterator<[string, ElementNode[]]>;
    /** JSON serialization support — serializes as a plain record */
    toJSON(): Record<string, ElementNode[]>;
}
interface ParsedKnowledge {
    frontmatter: SpecFrontmatter;
    taxonomy: TaxonomyEdge[];
    elements: ElementsMap;
    matrices: MatrixData[];
    rawContent: string;
    /** Optional: raw body text per concept for round-trip fidelity */
    rawSections?: Record<string, string>;
    /** Slug collisions detected during parsing (FR-002). */
    slugCollisions?: Array<{
        slug: string;
        elements: string[];
        concept: string;
    }>;
    /** Non-fatal parse warnings (e.g. deprecated features). */
    parseWarnings?: string[];
    /** Unknown constructs detected in the document (D7). Refused at load time. */
    unknownConstructs?: string[];
    /** Field values applied to Concept sections directly (not individual elements) */
    conceptFields?: Record<string, Record<string, unknown>>;
    /** Exact source text of each concept-level field RHS */
    rawConceptFields?: Record<string, Record<string, string>>;
    /**
     * Document order of top-level `# NN` sections, as encountered by
     * `parseKnowledge`: `'index'` for `# NN index`, `<ConceptName>` for a concept
     * section (element-bearing or `text`), and `'matrices: <name>'` for a
     * `# NN matrices: <name>` section. `serializeKnowledge` walks this list first,
     * then appends any section not covered by it (created by a mutation after
     * parsing) in its current insertion order. Optional so a programmatically
     * constructed `ParsedKnowledge` (tests, `init_model` scaffolding) keeps
     * working unchanged.
     */
    sectionOrder?: string[];
    /**
     * Whether a blank line separated a top-level `# NN` heading from the first
     * line of its body, keyed by the lowercased `sectionOrder` entry
     * (`'index'`, `'<conceptname>'`, `'matrices: <name>'`). The shipped corpus
     * is inconsistent here — some documents put a blank line after the heading
     * and some do not — so `serializeKnowledge` replays what was actually there
     * instead of assuming a fixed rule. A missing entry falls back to the
     * per-section-kind default used for programmatically built models.
     */
    sectionBlankLine?: Record<string, boolean>;
    /**
     * The exact frontmatter block `parseKnowledge` read, `---` fences included.
     * `serializeKnowledge` re-emits it byte-for-byte when re-parsing it still
     * yields the frontmatter currently held — i.e. nothing mutated it since.
     *
     * This exists because the constructed emit path is an ALLOW-LIST of known
     * keys: a document carrying anything else (`workspace_id`, a template's
     * own extension keys) silently loses it on save. Raw re-emission is what
     * makes byte-identity (Requirement 1) reachable for arbitrary frontmatter,
     * while the allow-list stays as the fallback for a mutated or
     * programmatically constructed model.
     */
    rawFrontmatter?: string;
    /**
     * The exact text between the frontmatter block and the first `# NN`
     * section — in practice the `> [!NOTE]` banner, plus whatever else the
     * author put there. The constructed path hardcodes a single fixed banner,
     * so any additional blockquote content is otherwise dropped on save.
     */
    rawPreamble?: string;
    /**
     * Top-level `# …` sections the model grammar does not model — an app/template
     * prose block (`# Business Template`) and any other `# Heading` that is not
     * `# NN …`. Stored as the exact heading + body text keyed by the raw heading
     * title, and re-emitted verbatim by `serializeKnowledge` in `sectionOrder`.
     * Without it, a managed mutation of one frontmatter key (`bump_version`, for
     * instance) switches `serializeKnowledge` off the raw path and silently drops
     * a blueprint's prose — the exact loss reported in cogNNitive-web#20. Optional
     * so a programmatically constructed `ParsedKnowledge` keeps working unchanged.
     */
    rawOtherSections?: Record<string, string>;
}
interface SpecDocument {
    name: string;
    level: SpecLevel;
    parentName?: string;
    parentUrl?: string;
    frontmatter: SpecFrontmatter;
    rawContent: string;
}

interface ValidationError {
    path: string;
    message: string;
    severity: 'error' | 'warning' | 'info';
    code?: string;
    promptHint?: string;
    meta?: Record<string, unknown>;
    filePath?: string;
}
interface ValidationResult {
    valid: boolean;
    errors: ValidationError[];
    warnings: ValidationError[];
    checks?: ValidationCheck[];
    summary?: ValidationSummary;
}
/** A single check result within a validation report. */
interface ValidationCheck {
    id: string;
    label: string;
    description: string;
    category: 'frontmatter' | 'body' | 'convention' | 'governance' | 'parser';
    severity: 'error' | 'warning' | 'info';
    passed: boolean;
    message?: string;
    code?: string;
    promptHint?: string;
    meta?: Record<string, unknown>;
}
interface ValidationSummary {
    total: number;
    passed: number;
    errors: number;
    warnings: number;
}
interface ValidationReport {
    checks: ValidationCheck[];
    summary: ValidationSummary;
}

/** Resolve the raw content of an included template by name (and optionally
 *  URL). Returns null when it cannot be resolved. Supplied by the host
 *  (nn-mcp / the editor) so this module stays I/O-free. */
type IncludeResolver = (ref: IncludedBlueprintRef) => string | null;

/**
 * Parse a YAML document. On a syntax error the result is still `{}` (callers
 * downstream tolerate an empty frontmatter), but the error is no longer
 * swallowed silently: it is reported through `onError` so the caller can
 * surface it (e.g. `parseKnowledge` pushes it onto `parseWarnings`).
 */
declare function parseYaml(yamlStr: string, onError?: (message: string) => void): Record<string, any>;
declare function parseFrontmatter(content: string, onError?: (message: string) => void): SpecFrontmatter | null;

declare function serializeKnowledge(model: ParsedKnowledge): string;

declare function parseKnowledge(content: string): ParsedKnowledge;

/**
 * Synchronous callback supplied by host environments (Node MCP or Browser Editor)
 * to resolve submodel files and inspect their template identities.
 */
type SubmodelResolver = (refPath: string, referringPath?: string) => {
    exists: boolean;
    templateName?: string;
    templateUrl?: string;
} | null;

interface ValidateKnowledgeOptions {
    resolveInclude?: IncludeResolver;
    resolveSubmodel?: SubmodelResolver;
    referringPath?: string;
    /**
     * How to treat element properties no Field Definition declares. Defaults to
     * `'ignore'` (Concept Extension rule 7 / Q2: upstream validators ignore unknown
     * extension fields silently). Pass `'warning'` when checking whether a repin
     * would strand data (`nn-update`).
     */
    unknownProperty?: 'warning' | 'ignore';
    checkFreshness?: boolean;
    remoteContent?: string | null;
    canonicalUrl?: string;
    fetchRemoteBlueprint?: (url: string) => Promise<string | null> | string | null;
    freshness?: {
        verdict: 'fresh' | 'stale' | 'unknown';
        url?: string;
        name?: string;
        localHash?: string;
        remoteHash?: string;
    } | null;
}
/**
 * Validates model contents against its template specification (level 2/3).
 *
 * Orchestrates the individual checks in `knowledge-checks.ts`, routing every
 * diagnostic through a single `Diagnostics` accumulator. `resolveInclude`
 * returns the raw content of a template named in the resolved template's
 * `includes` list (supplied by the host - nn-mcp / the editor - which owns
 * spec I/O); when omitted, `includes` composition is skipped.
 *
 * `_formatSpec` is retained for call-site compatibility and unused; the
 * `resolveIncludeOrOptions` position accepts either a bare `IncludeResolver`
 * (legacy) or a `ValidateKnowledgeOptions` object.
 */
declare function validateKnowledge(model: ParsedKnowledge, template: SpecDocument | null, _formatSpec: SpecDocument | null, resolveIncludeOrOptions?: IncludeResolver | ValidateKnowledgeOptions, options?: ValidateKnowledgeOptions): ValidationResult;

interface DocumentValidation {
    /** Document hygiene: frontmatter keys, body structure, naming conventions. */
    format: ValidationReport;
    /** Schema conformance against the resolved template. Null when no template
     *  was supplied or the document is not a level-2/3 document. */
    schema: {
        valid: boolean;
        errors: ValidationError[];
        warnings: ValidationError[];
    } | null;
    /** Flat merged view over both passes. */
    errors: ValidationError[];
    warnings: ValidationError[];
    valid: boolean;
}
/**
 * The single validation entry point for an iNNfo document. Runs BOTH the
 * document-hygiene linter (`validateFormatContent`) and, for level-2/3
 * documents with a resolved template, the schema-conformance validator
 * (`validateKnowledge`), then merges the results.
 *
 * Both the MCP (`validate_model`) and the editor call this so a document is
 * held to one set of rules everywhere. Previously the MCP ran only the schema
 * pass and the editor only the hygiene pass, so each surfaced problems the
 * other missed.
 */
declare function validateDocument(content: string, opts: {
    fileName: string;
    template?: SpecDocument | null;
    formatSpec?: SpecDocument | null;
    expectedSpecVersion?: string;
    resolveInclude?: IncludeResolver;
    resolveSubmodel?: SubmodelResolver;
    referringPath?: string;
}): DocumentValidation;

/** Whether `dir` is a domaiNN root: it holds a `domaiNN_NN.md` file (a directory of that name does not count). */
declare function isDomainRoot(dir: string): boolean;
/**
 * The domaiNN root of `path`: the nearest directory (the path's own directory
 * included) that holds a `domaiNN_NN.md`. `path` may be a document or a directory.
 *
 * This is the only root finder. It never reads `.git` or any version-control
 * metadata, so a domaiNN needs no repository. Returns null when no marker exists
 * in the ancestry; it never throws and never falls back to another root marker.
 */
declare function findDomainRoot(path: string): string | null;

/** What one directory holds, as far as scope discovery cares. */
interface DirProbe {
    /** The directory holds `domaiNN_NN.md`. */
    hasEntrypoint: boolean;
    /** Documents whose frontmatter declares `scope: true`; `isolate` is true only for `isolate: true`. */
    scopeMarkers: ReadonlyArray<{
        path: string;
        isolate: boolean;
    }>;
}
/**
 * Builds the folder chain of `startDir` without touching a filesystem. Directory names
 * are opaque keys: `probe` reports what a directory holds, `parentOf` its parent (null
 * at the top). The walk goes from `startDir` up to the nearest directory with an
 * entrypoint (the root); it never looks further, so a nested domaiNN is its own root.
 *
 * An `isolate` scope ends the chain: links above it are dropped and `cutAt` records
 * it, but the walk goes on to find the root, so an isolated scope outside any domaiNN
 * is still a miss.
 */
declare function buildScopeChain(startDir: string, probe: (dir: string) => DirProbe, parentOf: (dir: string) => string | null): ScopeChainResult;

/**
 * The folder adapter's entry point: the chain of scopes enclosing `path` (a document or
 * a directory), outermost first. The root comes from `findDomainRoot`, the only root
 * finder; a sub-scope is a directory holding exactly one `_NN.md` document whose
 * frontmatter declares `scope: true` (strict boolean). `isolate: true` ends the chain.
 * Link directories and documents are domain-relative POSIX; `root` is absolute. A `_NN.md`
 * on the way that cannot be read, or whose frontmatter does not parse, is an error naming
 * it (`UNREADABLE_DOCUMENT`, `MALFORMED_FRONTMATTER`): the chain it might have shaped is
 * unknown, so none is returned.
 */
declare function findScopeChain(path: string): ScopeChainResult;
type ChainLookup = {
    ok: true;
    path: string | null;
    searched: string[];
} | {
    ok: false;
    code: 'PATH_OUTSIDE_SCOPE';
    detail: string;
};
/**
 * Named lookup along a chain: the first existing `<scope dir>/<rel>`, nearest scope
 * first, never above the chain's outermost link (the root, or the isolated scope that
 * cut it). `searched` lists every candidate path tried, in order. A `rel` that is
 * absolute, or that resolves outside the outermost link from any scope, is refused with
 * `PATH_OUTSIDE_SCOPE` before anything is looked up.
 */
declare function findInChain(chain: ScopeChain, target: {
    rel: string;
}): ChainLookup;

type ChainLoad = {
    ok: true;
    loaded: LoadedChain;
} | DocumentFailure;
/**
 * Loads the nodes of a folder chain: one `ScopeNode` per link, values read through
 * nn-core's parser. `floorDoc` is the blueprint's defaults document, located and injected
 * by the caller (only the caller knows which blueprint package applies); it becomes the
 * floor node, named `bluepriNNt:<label>`. Nothing is read beyond the marker documents
 * and the floor document. A document that cannot be read is an `UNREADABLE_DOCUMENT`
 * result naming it (domain-relative; the floor by its file name), never an exception.
 */
declare function loadChain(chain: ScopeChain, opts?: {
    floorDoc?: {
        label: string;
        path: string;
    };
}): ChainLoad;

interface ProcedureDiagnostic {
    code: 'DUPLICATE_SLOT' | 'REQUIRED_SLOT_UNFILLED' | 'UNKNOWN_SLOT' | 'FILLER_KIND_MISMATCH' | 'UNKNOWN_FILLER_PROCEDURE' | 'UNKNOWN_FILL_PROCEDURE' | 'UNDECLARED_SHADOW' | 'ORIGINAL_ADVANCED' | 'FORK_ORIGINAL_NOT_FOUND' | 'INVALID_SLOT_DECL' | 'INVALID_FORK_RECORD' | 'UNKNOWN_SLOT_STEP' | 'UNREADABLE_DOCUMENT';
    severity: 'error' | 'warning';
    procedure: string;
    /** The scope the finding is about: the supplier of a bad filler, else the defining scope. */
    scope: string;
    detail: string;
}
/** A slot's effective value, who supplied it, and the fills it displaced (nearest first). */
interface Binding {
    value: JsonValue;
    from: Supplier;
    shadowed: Candidate[];
}
/** A definition that lost to a nearer one of the same id. */
interface ShadowedProcedure extends Supplier {
    version: string | null;
    /** The scope whose definition displaced it. */
    by: string;
}
interface EffectiveProcedure {
    def: ProcedureDef;
    /** One entry per bound slot, in declaration order. */
    bindings: Record<string, Binding>;
    /** Same-id definitions found in farther sources, nearest first. */
    shadowed: ShadowedProcedure[];
}
interface ProcedureResolution {
    /** One per procedure id, sorted by id. */
    procedures: EffectiveProcedure[];
    diagnostics: ProcedureDiagnostic[];
}
/**
 * Pure composition of procedures over the chain. Precedence, in code: a model's own
 * procedure, then the nearest scope outward to the root, then the blueprint (the floor);
 * the first of an id is selected and every other definition of it is listed as shadowed,
 * so selected plus shadowed always equals the procedures found. Slots are filled per slot
 * by the nearest scope (the `override` fold of \`resolve\`); the contract of each slot is
 * checked and every violation is reported, never ignored or coerced.
 */
declare function resolveProcedures(loaded: LoadedChain, opts?: {
    model?: readonly ProcedureDef[];
}): ProcedureResolution;

/**
 * Reads the procedure documents of a directory the caller located (a bluepriNNt package's
 * `procedures/` folder, the floor). The same rule as a scope's `procedures/`: only procedure
 * documents (`isProcedureDocument`) count, never a catalog or a spec. The core never finds the package itself: `scope` is the node id
 * the definitions carry and `docPrefix` the folder prefix of their `doc`. A missing directory
 * yields nothing.
 */
declare function loadDirProcedures(dir: string, scope: string, docPrefix: string): {
    procedures: ProcedureDef[];
    diagnostics: ProcedureDiagnostic[];
};
/**
 * Attaches the procedures of every scope of the chain to its node: the
 * `*_procedures_NN.md` documents under `<scope dir>/procedures/`, nothing else, so a
 * sibling's procedures are never visible. Slots (`slots:`) and the fork record
 * (`fork_of:`) are read from the document's frontmatter; a malformed one is reported
 * and left out, and so is a document that cannot be read (`UNREADABLE_DOCUMENT`). Nodes the chain does not own (appended by a consumer) are returned as
 * they are, and the floor is not loaded here.
 */
declare function loadScopeProcedures(chain: ScopeChain, loaded: LoadedChain): {
    loaded: LoadedChain;
    diagnostics: ProcedureDiagnostic[];
};

/**
 * The element adapter: turns the declared scope elements of ONE document into
 * `ScopeNode`s, outermost first, ready to be appended to the folder nodes of the same
 * document. Pure: it receives elements the caller already parsed, so it needs no parser
 * and no filesystem, and it names no concept (concepts are data).
 */
/** One entry of the document frontmatter key `scope_elements`, outermost concept first. */
interface ElementScopeDecl {
    concept: string;
    /** Field holding an `@<slug>` address of the parent element (previous listed concept). */
    parent?: string;
}
/** A parsed element, as a plain structural shape. `elements` of a source are in document order. */
interface ScopeElement {
    concept: string;
    title: string;
    slug: string;
    fields: Readonly<Record<string, JsonValue>>;
}
interface ElementSource {
    /** Domain-relative path of the document. */
    doc: string;
    decls: readonly ElementScopeDecl[];
    elements: readonly ScopeElement[];
    /** The document also carries the folder-scope flag (`scope: true`). */
    scopeFlag?: boolean;
}
interface ElementTarget {
    concept: string;
    slug: string;
}
type ElementErrorCode = 'AMBIGUOUS_SCOPE_DECLARATION' | 'INVALID_SCOPE_DECLARATION' | 'UNKNOWN_ELEMENT' | 'AMBIGUOUS_ELEMENT' | 'UNKNOWN_PARENT_ELEMENT' | 'AMBIGUOUS_PARENT_ELEMENT';
type ElementChainResult = {
    ok: true;
    nodes: ScopeNode[];
} | {
    ok: false;
    code: ElementErrorCode;
    detail: string;
};
/**
 * The scope nodes that contain `target`, outermost first, the target last. Parents are
 * never guessed: an unresolved or ambiguous parent, an unlisted concept or a declaration
 * that cannot be read is a structured error. Same input, same output; the input is not
 * mutated and the result is plain JSON.
 */
declare function elementChain(source: ElementSource, target: ElementTarget): ElementChainResult;

/**
 * The element adapter's filesystem side: finds the folder chain of a document, reads the
 * document through nn-core's parser, builds the structural shape `elementChain` expects
 * and appends the element nodes to the folder nodes. All paths in results are
 * domain-relative POSIX; errors are structured and nothing here throws on bad data.
 */
type ElementLoadErrorCode = ElementErrorCode | 'NO_DOMAIN_ROOT' | 'DUPLICATE_SCOPE_MARKER' | 'MALFORMED_FRONTMATTER' | 'UNREADABLE_DOCUMENT';
interface ElementLoadFailure {
    ok: false;
    code: ElementLoadErrorCode;
    detail: string;
    /** `NO_DOMAIN_ROOT`: the directories searched, nearest first. */
    searched?: string[];
    /** `MALFORMED_FRONTMATTER`, `UNREADABLE_DOCUMENT` from the folder chain: the domain-relative document. */
    path?: string;
}
type ElementChainLoad = {
    ok: true;
    loaded: LoadedChain;
    chain: ScopeChain;
} | ElementLoadFailure;
interface ScopeElementRef {
    concept: string;
    title: string;
    slug: string;
}
type ScopeElementList = {
    ok: true;
    doc: string;
    elements: ScopeElementRef[];
} | ElementLoadFailure;
/** One element of a document and the chain that places it (or why it cannot be placed). */
interface ElementChainEntry extends ScopeElementRef {
    result: ElementChainLoad;
}
type ElementChainsLoad = {
    ok: true;
    doc: string;
    chains: ElementChainEntry[];
} | ElementLoadFailure;
/**
 * The scopes that apply to `path`: the folder nodes, then (when `target` names an element
 * of the document) the element nodes, outermost first. `target: null` returns the folder
 * nodes only, which is what a document without `scope_elements` has. `floorDoc` is the
 * blueprint defaults document, injected by the caller as in `loadChain`. An element that
 * cannot be placed (unknown, ambiguous, or an unresolved parent reference) is a structured
 * error, never a guess. The target concept matches the declared one case-insensitively and
 * the nodes answer under the declared spelling.
 */
declare function loadElementChain(path: string, target: ElementTarget | null, opts?: {
    floorDoc?: {
        label: string;
        path: string;
    };
}): ElementChainLoad;
/**
 * Every element chain of one document, in document order: the document is parsed once and
 * the folder chain loaded once, then each element is placed on it. Each entry holds what
 * `loadElementChain` would return for that element, so one element that cannot be placed
 * does not hide the others. A failure of the document or of its folder chain fails the lot.
 */
declare function loadElementChains(path: string, opts?: {
    floorDoc?: {
        label: string;
        path: string;
    };
}): ElementChainsLoad;
/** Every scope element of a document, in document order, restricted to the listed concepts. */
declare function listScopeElements(path: string): ScopeElementList;

/**
 * Computes a deterministic SHA-256 seal (64-char lowercase hex) over an array of
 * proposed changes, plus the human-provenance markers (`author_kind`, `origin`,
 * `reviewer`) when present, so a verdict seal covers them
 * (changeset-review-gate "The seal covers verdict keys and provenance").
 *
 * `atomic` is part of the proposal too: a changeset sealed as atomic cannot be
 * turned into partial apply (`atomic: false`) after the fact without breaking the seal.
 */
declare function computeProposalSha(changes: ChangeItem[], frontmatter?: ProposalSealInput): string;
/** The frontmatter fields the seal covers, other than the changes themselves. */
interface ProposalSealInput {
    author_kind?: string;
    origin?: string;
    reviewer?: string;
    atomic?: boolean;
    run?: string;
}

/**
 * Parses a changeset markdown string conforming to the `changes` bluepriNNt L3 contract.
 * A file without a frontmatter block, or whose `level`, `parent_spec.name`,
 * `parent_spec.url`, `spec_version`, `blueprint_version` or `status` is missing or wrong,
 * is rejected with `CHANGESET_FRONTMATTER_INVALID` naming the offending key.
 */
declare function parseChangeset(rawContent: string): ChangesetDocument;

/**
 * Serializes a ChangesetDocument back into normative Markdown syntax.
 *
 * When the document carries the `rawContent` it was parsed from, every byte is copied
 * verbatim except the frontmatter execution keys (`status`, `resolution`, `applied_at`, `models`) and
 * the per-change execution annotation lines (`status::`, `resolution::`, `resolved_slug::`,
 * `applied_at::`, `batch::`). A document built in memory is rendered structurally.
 */
declare function serializeChangeset(doc: ChangesetDocument): string;

interface ApplyChangeResult {
    success: boolean;
    changesetPath?: string;
    changeset?: string;
    status?: ChangeStatus | string;
    models?: Record<string, ModelVersionTransition>;
    appliedCount?: number;
    conflictedCount?: number;
    model?: ParsedKnowledge;
    newPath?: string;
    errors?: Array<{
        path: string;
        message: string;
        code?: string;
    }>;
    warnings?: Array<{
        path: string;
        message: string;
    }>;
    /** Ids of the models an `add_model` change created in this apply (fresh commits only). */
    createdModels?: string[];
    /** BluepriNNts an `add_model` change hydrated from the global store in this apply. */
    hydratedBlueprints?: Array<{
        name: string;
        version: string;
    }>;
    /** Ids of the models a `remove_model` change removed in this apply (fresh commits only). */
    removedModels?: string[];
    /** Number of `review_gate` verdicts recorded by this apply (fresh commits only). */
    recordedVerdicts?: number;
    /** Number of `accept_warnings` acknowledgements recorded by this apply (fresh commits only). */
    acceptedWarnings?: number;
    /** SHA-256 digests computed for applied `produce_artifact` files (fresh commits only). */
    producedArtifacts?: Array<{
        path: string;
        sha256: string;
    }>;
}
/**
 * Execute a two-phase apply of a changeset file: an in-memory compute/validate
 * phase (no writes) followed by a persist phase that rewrites each touched model
 * through an atomic rename. No snapshot of the prior model is kept: history is the
 * ordered change chain (by `target` and `applied_at`). Mutual exclusion is
 * guaranteed via changes/.lock. Persistence is not atomic across models â€” a
 * mid-phase failure leaves earlier models updated and later ones untouched, and
 * the changeset is not annotated, so it is not recorded as applied.
 */
interface ChangesetApplyOptions {
    /**
     * Validate the whole changeset exactly as an apply would — partition, preconditions in
     * running order, transitions, mutations and post-mutation validation — and stop before
     * the first write: no model, no changeset record, no rejection is persisted (UP-08).
     */
    dryRun?: boolean;
}
declare function executeChangesetApply(rootDir: string, changesetPathInput: string, options?: ChangesetApplyOptions): Promise<ApplyChangeResult>;

interface WriteProposedChangesetInput {
    changes: ChangeItem[];
    title?: string;
    /** Default: `resolveDefaultAuthor(rootDir)`. */
    author?: string;
    /** Overrides the manifest / folder derived `workspace_id`. */
    workspaceId?: string;
    /** Provenance of every change in the file (`human`, `agent` or `engine`); sealed with the proposal. */
    authorKind?: 'human' | 'agent' | 'engine';
    /** Run context (`<run-id>@<step-slug>`, or a bare run id); sealed with the proposal. */
    run?: string;
    /** Atomic changeset: any conflict writes nothing. Sealed with the proposal. */
    atomic?: boolean;
    now?: Date;
}
interface WrittenChangeset {
    /** Workspace-relative path, e.g. `changes/acme_agent_20261014T120000Z_changes_NN.md`. */
    path: string;
    absolutePath: string;
    document: ChangesetDocument;
}
declare function writeProposedChangeset(rootDir: string, input: WriteProposedChangesetInput): Promise<WrittenChangeset>;

export { buildScopeChain, computeProposalSha, elementChain, executeChangesetApply, findDomainRoot, findInChain, findScopeChain, isDomainRoot, listScopeElements, loadChain, loadDirProcedures, loadElementChain, loadElementChains, loadScopeProcedures, parseChangeset, parseFrontmatter, parseKnowledge, parseYaml, resolve, resolveProcedures, serializeChangeset, serializeKnowledge, slugify, uniqueSlugify, validateDocument, validateKnowledge, writeProposedChangeset };
export type { ApplyChangeResult, ChainLoad, ChangeItem, ChangesetApplyOptions, ChangesetDocument, ChangesetFrontmatter, ParsedKnowledge, Resolution, ScopeChain, ScopeChainResult, SpecDocument, ValidationError, ValidationResult, WriteProposedChangesetInput, WrittenChangeset };
