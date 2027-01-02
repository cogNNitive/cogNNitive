---
spec_version: "V_0-12-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-12-0_NN.md"
level: 1
parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"
title: "iNNfo Meta-bluepriNNt Specification"
description: "Level-1 meta-bluepriNNt defining the root primitives (Concept Definition, Field Definition, Matrix Definition), multi-concept targets, multi-valued fields, widgets, concept-level inheritance, per-concept storage declaration (compact or distributed), per-concept write policy (mutable, append-only or read-only), the closed member set of a concept icon (`icon`, bound to the generated console icon catalog), concept extension (a composite bluepriNNt adding Field Definitions to a Concept it includes), conditions on declared transitions (`conditions`), the unified address grammar, stable element identity via immutable slugs, and the unified NN syntax: `# NN` sections, `## NN` elements, and `key:: value` properties."
author: "innV0 Team"
status: "Draft"
---

> [!NOTE]
> This is an **iNNfo document** â€” a plain-text Markdown file. Open it with any text editor or view and edit it with [cogNNitive](https://cognnitive.com/innfo/app/).

# iNNfo Meta-bluepriNNt Specification

## A concrete specification for semantic modeling with concepts, elements, fields, markers, and relationships, expressed through the unified NN syntax and a self-describing meta-bluepriNNt

## Philosophy

iNNfo is designed around five principles:

1. **Rich specs, lean models**: Specification documents (levels 0â€“2) are semantically rich. kNNowledge documents (level 3) carry only data and a parent pointer. The application resolves and caches the parent chain.
2. **Self-describing**: Every iNNfo document is valid Markdown with YAML frontmatter and the unified `NN` syntax. No proprietary tooling required to read it.
3. **Meta-bluepriNNt**: The level-1 specification is itself a *meta-bluepriNNt*. Level-2 bluepriNNts are ordinary iNNfo documents that instantiate the root primitives â€” `Concept Definition`, `Field Definition`, and `Matrix Definition` â€” as ordinary elements in their body. There is no separate declaration format.
4. **Relationship polymorphism**: Relationships between concepts and elements are expressed through a typed system â€” hierarchy, evaluable matrices, graph edges, and sequences.
5. **Stable identity via immutable slugs**: Every entity (element, concept, matrix) possesses an explicit, immutable slug identifier (`slug::`). Display names are decoupled from identity and scoped to their concept, allowing identical display names across distinct concepts. Once assigned, a slug is permanent across renames and edits.

## Objectives

- Define a unified, minimal syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, immutable `slug::` declarations, and `key:: value` properties.
- Define the **Metaplantilla Nivel 1**: the root primitives that every level-2 bluepriNNt instantiates.
- Establish immutable slugs for elements, concepts, and matrices to preserve citations and graph stability across renames (D1).
- Support cross-concept duplicate display names while scoping sibling display names within each concept (D3).
- Define extension-less model identity (`model_slug`) and universal `@` addressing grammar for elements, fields, and matrix cells (D4, D5).
- Enforce slug freezing (`freeze_slugs`) on mutation and domain-wide upgrades (D19).
- Remove the `concepts:` / `markers:` / `matrices:` frontmatter blocks from level-2 bluepriNNts; their schema is expressed as body elements.
- Enable machine parsing, validation, and visual rendering of kNNowledge via the parent chain resolver.
- Maintain full human readability and Git-diffability.
- Ensure that kNNowledge files are lightweight and never duplicate specification content.

## Unified Syntax

iNNfo uses three structural markers. The `NN` token is required and distinguishes iNNfo structure from ordinary Markdown.

| Construct | Syntax | Example |
|---|---|---|
| Concept section | `# NN <Concept>` (H1) | `# NN Stakeholders` |
| Element | `## NN <Concept>: <Element>` (H2) | `## NN Stakeholders: Customer` |
| Nested Element | `#{3,6} NN <Concept>: <Element>` (H3â€“H6) | `### NN Layer: Title` |
| Identity slug | `slug:: <slug>` (first property line) | `slug:: customer` |
| Property | `key:: value` (consecutive lines) | `importance:: high` |

A **Concept** is a named type declared by a bluepriNNt. A Concept section is introduced by an H1 heading `# NN <Concept>`.

An **Element** is a single instance of a Concept, declared as an H2 heading `## NN <Concept>: <Element>` within the Concept section. The `<Concept>` token names the owning concept (it MUST match the enclosing section concept for top-level H2 headings).

### Hierarchical Element Headings (Level-3 Documents)

Level-3 kNNowledge documents may author child elements inline beneath their parent element using deeper Markdown headings (`### NN`, `#### NN`, up to `###### NN`), without requiring separate top-level `# NN <ChildConcept>` sections.

- **Nesting Rules**: A child heading `#{3,6} NN <ChildConcept>: <Element>` attaches to the nearest shallower element heading on the heading stack. The parentage relationship (`ParentConcept -> ChildConcept`) MUST be declared as a valid direct parent-child edge in the governing bluepriNNt's `# NN index` (`schema.taxonomy`). Disallowed nesting is rejected by validation (`INVALID_NESTED_CONCEPT`).
- **Parent Identity**: The child element receives `parentSlug` referencing the parent element's slug.
- **Prose Separation**: Any prose body authored for the parent element belongs exclusively to the parent and concludes immediately before the child's heading.
- **Backward Compatibility**: Flat H2 headings in separate `# NN <ChildConcept>` sections remain 100% valid and supported.

An **Element Slug** is declared on the line immediately following the `## NN` heading via `slug:: <slug>`. The slug MUST be lowercase kebab-case conforming to `^[a-z0-9]+(?:-[a-z0-9]+)*$`. The slug is immutable: renaming an element modifies its display name in the `## NN` heading but preserves `slug::` unchanged.

A **Field** is a typed key-value property of an Element. Element properties are written on consecutive `key:: value` lines immediately after the `slug::` line (or heading), before any free-form description text.

```markdown
# NN Stakeholders

## NN Stakeholders: Customer
slug:: customer
importance:: high
needs:: [speed, accuracy]
Customer description text follows the properties.
```

Property values follow a small value grammar:

- Plain text â€” `relationship_model:: Dedicated`
- Quoted text â€” `brand_name:: "Acme Inc."`
- Numbers â€” `weight:: 90`
- Booleans â€” `published:: true`
- Inline arrays â€” `options:: [Ideation, MVP, Validation]`
- Inline objects (JSON) â€” `config:: {"a": 1}`

There is exactly ONE syntax. Older documents that use the legacy `_NN` markers or
fenced ```yaml blocks are not supported and MUST be migrated to the unified syntax.

## Unified Address Grammar

There is exactly ONE grammar for pointing at a model, an element, a field, a body or a matrix cell. Every typed reference, citation, change target and tool argument uses it. A title is display text and never resolves: the title of an element can change freely without breaking a single reference.

```
address   = model-id [ "@" unit ] / relative
relative  = "@" unit                      ; only inside a model document, same model
model-id  = head *( "/" slug )
head      = 1*alnum *( ( "-" / "_" ) 1*alnum )
slug      = 1*lower-alnum *( "-" 1*lower-alnum )
unit      = element [ "&" ( field / "#body" ) ]
          / slug "&" slug "&" slug        ; matrix cell: matrix & row & column
          / "concept:" Name [ "&" field ]
          / "matrix:" slug
```

| Target | Syntax | Resolves To |
|---|---|---|
| Entire model | `model-id` | The model document root |
| Element | `model-id@element-slug` | One element instance |
| Element field | `model-id@element-slug&field` | The value of one field |
| Element body | `model-id@element-slug&#body` | The prose body of one element |
| Matrix | `model-id@matrix:matrix-slug` | One matrix definition and table |
| Matrix cell | `model-id@matrix-slug&row-slug&col-slug` | The cell at row and column |
| Concept | `model-id@concept:Name` | One concept section; `&field` addresses a concept-level field |
| Same model | `@element-slug` | An element of the model that contains the reference |

- **Model identity.** A `model-id` is hierarchical and derived, never stored. A compact model (`kNNowledge/<stem>_NN.md`) has the stem without its `_NN` suffix as its id. An instance model (see Storage Declaration) has an id made of its container chain and its own slug, for example `villabotijos-today/intro`. The same slug under two containers is two distinct models.
- **Reserved head.** `specs` is reserved as the head of a model id: `specs/<family>@concept:<Name>` addresses a bluepriNNt definition, not a model.
- **Typed fields.** A field whose type is `reference`, `knowledge`, `model` or `address` holds addresses only. A relative address (`@slug`) is the canonical form inside the model that holds the element; an absolute address to the same model is not canonical.
- **Removed forms.** A model addressed by file path, a change document addressed by heading, a WikiLink in a typed Field value (a plain `[[Name]]` or a title-qualified `[[Title :: Name]]`), and a bare title are not addresses. They are rejected naming the form and the address that replaces them.
- **Raw-file citations.** A citation of a raw file under `sources/`, and of any file that is not a model (sidecars, CSV rows, JSON pointers, plain Markdown), keeps its path grammar: `<path>.<md|csv|json>@<unit>`.
- **Prose wikilinks.** A `[[target]]` wikilink inside Markdown prose is not a typed reference. It still resolves inside its own model by element slug first, then by display name, and a display name shared by elements of different concepts is rejected as ambiguous (`AMBIGUOUS_ELEMENT_NAME`); qualify it by using the element's `slug`.
- **Resolution.** An address resolves exactly or not at all. An unresolved address reports the candidate model ids that share its last segment, and a stale address names its recorded successor when the history holds one.

## Root Primitives (Metaplantilla Nivel 1)

A level-2 **bluepriNNt** is an iNNfo document (level 2) that instantiates the root primitives. Each primitive is a reserved Concept name whose Elements carry the schema of the bluepriNNt.

| Primitive | Reserved Concept | Purpose | Instantiation |
|---|---|---|---|
| `Concept Definition` | `# NN Concept Definition` | Declares one Concept of the bluepriNNt | `## NN Concept Definition: <Name>` |
| `Field Definition` | `# NN Field Definition` | Declares one typed Field of a Concept | `## NN Field Definition: <Name>` |
| `Matrix Definition` | `# NN Matrix Definition` | Declares one evaluable Matrix | `## NN Matrix Definition: <Name>` |
| `Concept Extension` | `# NN Concept Extension` | Adds Field Definitions to a Concept the bluepriNNt `includes` (see Concept Extension) | `## NN Concept Extension: <Included Concept>` |

### Concept Definition

Declares a Concept. The Element name is the Concept name. Allowed properties:

| Property | Type | Description |
|---|---|---|
| `slug` | string | Explicit kebab-case slug identifier |
| `type` | `text` \| `category` \| `weight` \| `list` \| `steps` \| `sequence` \| `knowledge` \| `model` | Representation of the Concept (required) |
| `icon` | string | Name of an icon in the console icon catalog — lowercase kebab-case. Closed over the catalog: an absent property means no icon, an empty one is no icon, and a name the catalog does not carry is `INVALID_ICON` |
| `color` | string | Theme color |
| `weight` | number | Display priority (higher = more prominent) |
| `storage` | `compact` \| `distributed` | Where the instances of the Concept live. Absent means `compact` |
| `container` | string | Name of the distributed Concept an instance is stored under. Only for `storage:: distributed` |
| `placement` | string | Folder template of an instance model. Required for `storage:: distributed`, forbidden otherwise |
| `write_policy` | `mutable` | `append-only` | `read-only` | Which kinds of write the instances of the Concept accept. Absent means the bluepriNNt default, else `mutable` |

```markdown
# NN Concept Definition

## NN Concept Definition: Stakeholders
slug:: stakeholders
icon:: users
type:: weight
color:: blue
weight:: 80
```

#### Storage Declaration

A Concept declares where its instances live. The declaration is per Concept, so one bluepriNNt MAY mix both forms, and it is the only source of truth: no tool infers storage from the shape of a folder.

- `storage:: compact` (the default when the property is absent): the instances are elements of one kNNowledge model.
- `storage:: distributed`: each instance is the root of its own kNNowledge model, called an **instance model**. The child Concepts of a distributed Concept remain elements of that instance model.

`placement::` is a POSIX path relative to the domaiNN root, ending in `/`. It is made of kebab-case literal segments, exactly one `{slug}` token (the instance slug) and, only when `container::` is declared, `{container}` as the first segment (it expands to the container instance's root folder, so containment is physical nesting). A placement MUST NOT contain `..` or a `.`-prefixed segment, MUST NOT use the literals `archive`, `staging`, `specs`, `backups` or `kNNowledge`, and MUST NOT begin with the literal `sources`. A literal after `{slug}` is allowed (`proyectos/{slug}/models/`). The container of a distributed Concept MUST itself be a distributed Concept of the same bluepriNNt, and the chain of containers MUST NOT loop. Two placements of one bluepriNNt MUST NOT be able to match the same folder.

```markdown
## NN Concept Definition: Series
slug:: series
type:: list
storage:: distributed
placement:: "series/{slug}/"

## NN Concept Definition: Video
slug:: video
type:: list
storage:: distributed
container:: Series
placement:: "{container}/assets/{slug}/"
```

Storage composes like any other Concept property: a bluepriNNt that `includes` another inherits its declarations unchanged. The declaration changes neither the scope chain nor the way values are inherited.

#### Write Policy

A Concept declares which kinds of write its instances accept. Every write to an instance is one of three kinds: adding an instance, updating one (its fields, text, name or address) or removing one.

- `write_policy:: mutable`: add, update and remove. This is the behavior of a Concept that declares nothing.
- `write_policy:: append-only`: write once. Instances are added and a value that is still empty may be filled, but a written value is never changed or removed, nor is the instance. Suited to logs, executions and readings.
- `write_policy:: read-only`: no write. Suited to imported snapshots.

The policy cascades. A bluepriNNt MAY declare `write_policy` in its frontmatter as the default for the Concepts that declare none, and a Concept declaration overrides that default in either direction. At kNNowledge level, the domaiNN root and its `scope: true` folders MAY declare `write_policy::` in their scope document; such a declaration only keeps or tightens the policy inherited from above (`mutable` > `append-only` > `read-only`), never loosens it, and an isolated scope does not escape it. An unknown value at any level is treated as `read-only`.

```markdown
## NN Concept Definition: Procedure Execution
slug:: procedure-execution
type:: list
storage:: distributed
placement:: "executions/{slug}/"
write_policy:: append-only
```

Changing a Concept's write policy is a change to its bluepriNNt, made like any other bluepriNNt change. A tool that writes instances MUST refuse a write the resolved policy does not allow, and MUST NOT write when it cannot read a scope document that could tighten it.

#### Icon

`icon::` names a glyph the console can draw. Its member set is CLOSED and it is not written in this document: the catalog is external, generated and large (2,490 names at the time of writing), so inlining it would make every upstream icon release a new meta-bluepriNNt version and still leave the two halves free to drift.

- **Authority.** The console icon catalog at `iNNfo/specs/bluepriNNts/console/nn-icons.js` is the one member set. `scripts/generate-nn-icons.mjs` writes it from the `lucide-static` package it pins — one entry per `icons/*.svg`, aliases included — together with `iNNfo/packages/nn-core/src/schema/icon-names.generated.ts`, the name list the engine validates against. One generator, two halves, so the accepted set and the rendered map cannot disagree.
- **Form.** A member is lowercase kebab-case (`^[a-z0-9-]+$`): the generator emits Lucide file stems, and a name is matched after trimming and lowercasing. Every name the catalog carries satisfies that form, so the catalog and the accepted set are the same set.
- **Closed.** An absent `icon::` means no icon, and so does an empty one. A name the catalog does not carry is INVALID (`INVALID_ICON`), never drawn as a placeholder: a generic glyph would hide the typo.
- **Versioned elsewhere.** Changing an icon is a change to the catalog, made by its generator against a new `lucide-static` pin, not a change to this specification. This document constrains the SHAPE of the value and names where the members live; it MUST NOT enumerate them.
- **Declaration.** A Field Definition states the authority with `options_source::`, which names the catalog instead of enumerating it in `options::`. It is the only form that expresses a closed set whose members live outside the document, and it is reserved for exactly that: a Field whose members are this document's own `options::` uses `options::`.

### Field Definition

Declares a typed Field of a Concept. The Element name is the Field name. Allowed properties:

| Property | Type | Description |
|---|---|---|
| `slug` | string | Explicit kebab-case slug identifier |
| `concept` | string or array | Name of the owning Concept Definition, list of Concepts, or `*` for all non-text concepts (required) |
| `type` | `string` \| `number` \| `boolean` \| `select` \| `reference` \| `markdown_inline` \| `markdown_file` \| `image` \| `file` \| `video` \| `audio` \| `url` \| `knowledge` \| `model` \| `address` \| `citation` | Field type (required) |
| `multiple` | boolean | Multi-valued field flag (allowed only on `type:: select`) |
| `widget` | `boolean` \| `cycle` \| `scale` \| `set` \| `text` | Field interaction widget |
| `widget_config` | object | Widget configuration parameters (JSON object) |
| `options` | array | Allowed values for `select` fields |
| `transitions` | object | Declared lifecycle of a `select` field: current value (`""` = unset) to the values it may move to. Every key and target is one of `options`, and every option is a key |
| `conditions` | object | Conditions of a field with `transitions`: target value to a list of expressions (see Conditions) |
| `template` | string | The Template a `type:: file` field is rendered from, as `<model>@<element>`. Valid only on `type:: file` |
| `target_concepts` | array | Target concepts for `reference` fields |
| `description` | string | Human-readable explanation |
| `target_blueprint` | string | Required bluepriNNt name or URL for fields of type knowledge |

```markdown
# NN Field Definition

## NN Field Definition: status
concept:: Stakeholders
type:: select
options:: [Ideation, MVP, Validation]
transitions:: {"": ["Ideation"], "Ideation": ["MVP", "Validation"], "MVP": ["Validation"], "Validation": []}

A `select` field MAY declare `transitions` as an inline JSON object. The declaration is normative:
every key MUST be `""` or one of `options`, every target MUST be one of `options`, and every option
MUST be a key (a terminal value states `[]` instead of being omitted). At apply, a write that changes
the value of such a field MUST follow a declared edge (`TRANSITION_NOT_ALLOWED` otherwise); writing
the value the field already holds is always allowed and never checked. An `add_element` writes its
initial fields from `""`. Transitions are level 2 only — no cascade and no override at kNNowledge
level — and they are a validity rule over new writes, never a schema for history: a model whose
value was set before the declaration stays valid. A field without `transitions` accepts any option.

**Conditions.** A field that declares `transitions` MAY declare `conditions`, an inline JSON object
from a target value to a list of expressions. Every key MUST be one of `options` and every expression
MUST parse (`CONDITIONS_INVALID` otherwise).

```markdown
conditions:: {"sent": ["document not outdated"], "signed": ["document.origin = received"]}
```

An expression is one or more tests joined by `and`:

- `<field> <operator> <value>`, with `=`, `!=`, `<`, `<=`, `>` or `>=`. Two numbers compare as numbers,
  anything else as text. A value that holds `and`, `or` or an operator is written in double quotes.
- `<field> empty` and `<field> not empty`.
- `<file field> outdated`, `<file field> not outdated` and `<file field>.origin = <origin>`, over the
  current version of a `type:: file` field.
- `all <Concept>.<test>`, which applies a test to every element of that Concept nested in the element.

At apply, a write that changes the field to a value with conditions is checked against the element as the
whole changeset leaves it. An undeclared edge is always refused. An unmet condition is refused with
`CONDITION_UNMET` unless the changeset carries the provenance of a person and the change gives a reason in
`notes`; the applied change then records what was unmet.

A state listed in `conditions`, even with an empty list, vouches for the content it was reached with. When a
later changeset changes the element, what is nested in it or its files, the element is reported as
`OBJECT_CHANGED_SINCE_STATE`, and leaving that state needs a person with a reason
(`STATE_CHANGE_PENDING_NOTICE` otherwise). A state not listed reports nothing.

## NN Field Definition: tags
concept:: *
type:: select
multiple:: true
```

**Reference Fields (`type:: reference`).** A value of a Field declared `type:: reference` is an address, never a title, a bare name or a WikiLink: `@<slug>` for an element of the model that holds it (e.g. `location:: @dining-room`), or `<hierarchical-id>@<slug>` for an element of another model. The WikiLink form `[[Target Element]]` is a removed form; a `type:: reference` value that starts with `[[` or ends with `]]` MUST be rejected with `ADDRESS_MALFORMED`, with a hint naming the address that replaces it (`@<slug>` inside this model, `<hierarchical-id>@<slug>` across models), and MUST NOT be resolved by name. Prose wikilinks are unaffected (see Prose wikilinks).

**Knowledge Fields (`type:: knowledge` or `type:: model`).** A Field of any Concept MAY be declared `type:: knowledge` or `type:: model`. Its value is a domain-relative path, a `./`-relative path, or a WikiLink wrapping either (`[[kNNowledge/acme_business_NN.md]]`). When the Field declares `target_blueprint`, the referenced kNNowledge document's `parent_spec` MUST identify that bluepriNNt. Knowledge fields are followed during domaiNN traversal, so a document referenced by two parents appears once in the graph with both incoming edges â€” a diamond is not a cycle.

**Citation Fields (`type:: citation`).** A Field declared `type:: citation` is RESERVED for the changes collection: the ONE allowed citation is `changes.evidence`, the provenance of an applied change. A kNNowledge document MUST NOT declare its own citation Field, and MUST NOT write the reserved `sources::`/`source::` property: a unit declares no provenance of its own, because its history, origin and drift are derived from the applied changes. The fields `type` may take are otherwise unchanged; `address` remains valid everywhere.

**Reserved `sources::`.** `sources::` (and its singular `source::`) is reserved and banned on L3. A kNNowledge document that carries it is INVALID (`SOURCES_FIELD_BANNED`); a document that declares a `type:: citation` field is INVALID (`CITATION_FIELD_BANNED`). Evidence lives in the change that set the value, never in the model.

**Address Fields (`type:: address`).** A Field declared `type:: address` holds one structural address `<target>@<unit>`: `<target>` is a workspace-relative path or a `knowledge_slug`; `<unit>` is `## Heading`, `RowID&col`, `/json/pointer`, `element-slug`, `element-slug&field`, or `matrix&row&col`. Its value MUST resolve to an existing unit; a dangling address is an **error**. `address` is the base of the address grammar: `citation` is an `address` that additionally asserts derivation (evidence), and `knowledge` is an `address` that is traversed. All three share the same parser.

**Cross-Knowledge References.** A `reference` Field MAY target an Element of another kNNowledge document in the same domaiNN with the absolute address `<hierarchical-id>@<element-slug>`. The title-qualified wikilink `[[Document Title :: Element Name]]` and the bare `[[model_slug@element-slug]]` wikilink are removed forms rejected with `ADDRESS_MALFORMED`, like every other wikilink used as a typed reference value.

### Matrix Definition

Declares an evaluable Matrix. The Element name is the Matrix name. Allowed properties:

| Property | Type | Description |
|---|---|---|
| `slug` | string | Explicit kebab-case slug identifier |
| `source` | string | Source Concept (rows) â€” required |
| `target` | string | Target Concept or reserved pseudo-Concept (columns) â€” required |
| `values` | array | Allowed cell values (empty cell `-` and boolean marker `X` are always accepted) |
| `widget` | `boolean` \| `cycle` \| `scale` \| `set` \| `text` | Cell interaction widget |
| `widget_config` | object | Widget-specific configuration â€” see Widget Configuration |
| `description` | string | Human-readable explanation |

```markdown
# NN Matrix Definition

## NN Matrix Definition: problems-value propositions matrix
slug:: problems-value-propositions
source:: Problems
target:: Value propositions
widget:: set
values:: [Max, Very High, High]
```

### Widget Configuration

`widget_config` is an OPTIONAL inline JSON object that parameterizes the cell
interaction widget. It MUST be valid JSON on a single line.

| Widget | Key | Type | Default | Description |
|---|---|---|---|---|
| `scale` | `min` | number | `0` | Minimum numeric score |
| | `max` | number | `100` | Maximum numeric score |
| | `step` | number | `1` | Step increment |
| | `unit` | string | `""` | Optional display suffix (e.g. `"%"` or `"pts"`) |
| `set` | `max_selections` | number | `undefined` | Maximum number of simultaneous selections |
| `cycle` | (none) | | | Cycle through values in order |
| `boolean` | `true_label` | string | `"X"` | Display text when true |
| | `false_label` | string | `"-"` | Display text when false |
| `text` | `max_length` | number | `200` | Character limit for cell input |

### Free Matrices

An evaluable relationship between two domain Concepts (e.g. `Problems` Ã— `Value propositions`).

```markdown
# NN matrices: problems-value propositions matrix

| Problems | Solution A | Solution B |
|---|---|---|
| High latency | Max | High |
| Data loss | Max | Very High |
```

### Relationship Types Block (Frontmatter)

Level-2 bluepriNNts MAY declare custom graph edge types in frontmatter under
`relationship_types:`. A relationship type defines a typed directed connection
between elements.

```yaml
---
relationship_types:
  depends_on:
    directed: true
    label: "Depends on"
    inverse: "Required by"
    color: "#e06c75"
    style: "dashed"
  influences:
    directed: true
    label: "Influences"
    color: "#61afef"
    style: "solid"
---
```

Graph edges are written in the kNNowledge document's element section using `->` syntax:

```markdown
## NN Work: Deploy
depends_on -> [[Build]]
influences -> [[Monitoring]]
```

### Custom Guidance Headings in BluepriNNts

Level-2 bluepriNNts MAY include prose documentation sections after the schema definitions.
These sections provide human-readable guidance for authors and AI assistants filling out
kNNowledge documents based on the bluepriNNt.

To prevent guidance text from being parsed as model elements, bluepriNNt authors MUST use
regular Markdown headings (without the `NN` token) for guidance sections:

```markdown
# Concept Guidance Documentation

## Stakeholders
### Summary
Stakeholders are individuals, groups, or organizations that have an interest in or are affected by the system.

### Identification Strategy
1. Identify direct users who interact with the system daily.
2. Identify decision makers who approve funding and strategy.
3. Identify external parties subject to compliance or regulation.

### Fields Reference
- `importance`: Relative business impact (high, medium, low).
- `needs`: Bulleted list of explicit operational requirements.
```

- Headings starting with `# NN` or `## NN` are **structural** (parsed as schema).
- Headings starting with `#` or `##` (without `NN`) are **descriptive** (ignored by the schema parser).

## Level 2 BluepriNNt Structure

A level 2 bluepriNNt MUST follow this structure:

Frontmatter:

```yaml
---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/<name>/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-5-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-12-0_NN.md"
title: "<BluepriNNt Title>"
blueprint_name: "<blueprint-name>"
blueprint_version: "V_x-y-z"
includes:                        # OPTIONAL â€” additive schema composition
  - name: "<blueprint>"
    url: "<immutable-URL>"
relationship_types:              # OPTIONAL â€” custom graph edges
  ...
---
```

### Schema Composition (`includes`)

A level-2 bluepriNNt MAY declare `includes:`, an array of `{name, url}` references to
peer level-2 bluepriNNts. `includes` composes the schemas of the included bluepriNNts into
the including bluepriNNt additively.

#### Collision Rules

When two included bluepriNNts (or an included bluepriNNt and the including bluepriNNt) declare a
Definition with the same name:

1. If their canonical forms are **identical**, the collision is resolved cleanly: they
   carry a shared Definition and still compose.
2. If their canonical forms **differ**, it is a validation ERROR that MUST name
   both source documents and the Definition.

The **canonical form** of a Definition is its parsed body with: property order
normalized, surrounding whitespace in values trimmed, and set-like arrays
(`options`, `target_concepts`) treated as order-insensitive. Every
actual value â€” `type`, `source`, `target`, `values`, `weight`,
`description`, a Concept's Field set, etc. â€” is significant. This rule applies
across the whole `includes` graph (transitively, depth-first, left to right); the
`includes` cycle check is unaffected (a diamond is not a cycle).

A Field Definition added by a Concept Extension is not a redeclaration of a Definition: it
follows the field-name rules of the Concept Extension section below, which reuse this same
canonical form.

### Concept Extension

A composite bluepriNNt adds fields to a Concept it does not own with a **Concept
Extension**. Two needs, two answers: **the same type with more fields** is a Concept
Extension; **a genuinely new type** is a new Concept Definition in the composite
bluepriNNt, related to the included one. Redeclaring the included Concept with more fields
is not an extension: it is a Definition with a different canonical form, and therefore an
ERROR under the Collision Rules above.

```markdown
---
blueprint_name: "rock-bands"
includes:
  - name: "bands"
    url: "<immutable-URL>"
---

# NN Concept Extension

## NN Concept Extension: Band
slug:: band

# NN Field Definition

## NN Field Definition: subgenre
concept:: Band
type:: string

## NN Field Definition: decade
concept:: Band
type:: number
```

The Element name of a `## NN Concept Extension:` element is the name of the extended
Concept. A Field Definition of the composite bluepriNNt whose `concept::` names an extended
Concept is an **extension field** of that Concept.

1. **Target.** A Concept Extension MUST target a Concept that exists in the bluepriNNt's
   `includes` closure. A Concept Extension whose target is not in that closure — including
   a Concept the extending bluepriNNt declares itself — is a validation ERROR
   (`EXTENSION_TARGET_UNKNOWN`).
2. **Add only.** A Concept Extension MUST only add Field Definitions. It MUST NOT remove,
   rename or redefine a field of the target, and MUST NOT change the target's `storage`,
   `container`, `placement`, `write_policy` or `icon`. A Concept Extension element that
   carries any Concept Definition property other than `slug` is a validation ERROR
   (`EXTENSION_PROPERTY_FORBIDDEN`).
3. **No shadowing.** An extension field whose name already exists on the target — declared
   by the target's own bluepriNNt or by another Concept Extension — is a validation ERROR
   (`EXTENSION_FIELD_COLLISION`) that MUST name both source documents and the field. The one
   exception is rule 5's identical case.
4. **Same instances.** An instance of an extended Concept remains an instance of the
   original Concept: the same hierarchical id, the same placement and the same console
   views. Extension fields render as ordinary fields of that Concept.
5. **Upstream gains the same name.** When an included bluepriNNt declares a field with the
   name of an extension field of the same Concept — typically after an upstream update:
   - if both Field Definitions have the **identical canonical form** (the rule `includes`
     uses above), they merge into one field, and the extension field MUST be reported as
     redundant at info severity (`EXTENSION_FIELD_REDUNDANT`), suggesting its removal;
   - if they **differ**, `validate_blueprint` and `nn-update` MUST report an ERROR
     (`EXTENSION_FIELD_COLLISION`) offering two explicit resolutions: rename the local field
     (with a reconcile of its values), or drop it in favor of the upstream field.
6. **Composition.** Extensions compose transitively like `includes`: depth-first, left to
   right. The `includes` cycle check is unchanged.
7. **Upstream is unaware.** Upstream procedures, skills and validators MUST ignore extension
   fields they do not know; only the composite bluepriNNt validates them. An upstream update
   MUST NOT fail because a consumer extended it. A kNNowledge instance validated against the
   upstream bluepriNNt that carries an extension field the upstream does not declare MUST be
   accepted silently: no error and no warning.
8. **One target.** An extension field MUST name exactly one Concept in `concept::`. An
   extension field whose `concept::` is `*` or an array is a validation ERROR
   (`EXTENSION_FIELD_TARGET_AMBIGUOUS`).

Scenarios for rules 7 and 8:

- GIVEN a model whose `parent_spec` is `bands` holding a `Band` instance with
  `subgenre:: punk`, a field only `rock-bands` declares; WHEN the model is validated against
  `bands`; THEN no error and no warning is reported for `subgenre`.
- GIVEN `rock-bands` declaring `## NN Concept Extension: Band` and a Field Definition
  `subgenre` with `concept:: [Band, Album]`; WHEN `validate_blueprint` runs; THEN it reports
  `EXTENSION_FIELD_TARGET_AMBIGUOUS` naming `subgenre`.

Body:

```markdown
> [!NOTE]
> This is an **iNNfo document**...

# NN index
* [[...]]  (the blueprint's root concepts)

# NN Concept Definition
## NN Concept Definition: <Concept>
slug:: <concept-slug>
icon:: <icon>
type:: <type>
color:: <color>
weight:: <n>

# NN Field Definition
## NN Field Definition: <Field>
slug:: <field-slug>
concept:: <Concept>
type:: <type>
options:: [...]
target_concepts:: [...]

# NN Matrix Definition
## NN Matrix Definition: <Matrix>
slug:: <matrix-slug>
source:: <Concept>
target:: <Concept>
values:: [..]
widget:: set

# NN Concept Extension               (OPTIONAL — only for a Concept in the includes closure)
## NN Concept Extension: <Included Concept>
slug:: <concept-slug>

# <Blueprint Name>       (prose: Philosophy, Objectives, Specification)
# Concept Guidance Documentation   (## <Concept> with ### Summary/Description/...)
```

## Level 3 kNNowledge Structure (Lightweight)

```yaml
---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-12-0_NN.md"
model_slug: "<model-slug>"
workspace_id: "<workspace-id>"
level: 3
parent_spec:
  name: "<blueprint-name>"
  url: "<immutable-url>"
knowledge_version: "V_x-y-z"
title: "..."
---

> [!NOTE]
> ...
# NN index
...
# NN Concept
tags:: [inherited-tag]

## NN Concept: Element
slug:: <element-slug>
key:: value
...
```

## DomaiNN Structure

An iNNfo DomaiNN is a workspace directory containing one or more kNNowledge documents. The entry point is a
`domaiNN_NN.md` (or root index) file at the DomaiNN root.

Standard directory conventions:
- `knowledge_dir`: `kNNowledge/`
- `blueprints_dir`: `specs/bluepriNNts/`

## Immutable Versioning Policy

- **Published specs are frozen.** Once a specification version is released, its file is
  never modified. Corrections or improvements require a new spec version.
- **Migrating a kNNowledge document** to a new spec version means creating a new copy of the document
  adapted to the new version.
- **Parent chain resolution** always resolves to the version the document was authored
  against.

## Removed Constructs

The following are NOT part of iNNfo:

- **FOLDER mode / `_F` markers** â€” documents are single files using `NN` markers only.
- **Hierarchy matrices** â€” hierarchy is expressed only through the index block.
- **`_FORMAT.md` filenames** â€” the canonical suffix is `_NN.md`.
- **`* _NN` element bullets and fenced ```yaml property blocks** â€” replaced by the
  unified `## NN` headings and `key:: value` properties.
- **Marker Definition and item-markers matrix** â€” replaced by typed Field Definitions and concept-level values.
- **`specializes:` in bluepriNNt frontmatter** — reserved and inert since it was introduced,
  never read by any tool; removed from the grammar. More fields on an included Concept is a
  Concept Extension; a genuinely new type is a new Concept Definition related to the
  included one. A bluepriNNt whose `parent_spec` is this version or later and whose
  frontmatter declares `specializes:` MUST be reported as a validation ERROR
  (`SPECIALIZES_REMOVED`). Scenario: GIVEN a bluepriNNt pinned to `iNNfo_V_0-11-0` whose
  frontmatter declares `specializes: "bands"`; WHEN `validate_blueprint` runs; THEN it reports
  `SPECIALIZES_REMOVED`.

## Metaschema (Self-Description)

The root primitives are described by the prose tables above **and** expressed
mechanically, in iNNfo's own syntax, by the metaschema below. An application MUST
be able to validate any level-2 bluepriNNt by resolving this metaschema and checking
the bluepriNNt's `â€¦ Definition` elements against it.

### The Metaschema

```markdown
# NN Concept Definition

## NN Concept Definition: Concept Definition
type:: list

## NN Concept Definition: Field Definition
type:: list

## NN Concept Definition: Matrix Definition
type:: list

## NN Concept Definition: Concept Extension
type:: list

# NN Field Definition

## NN Field Definition: type
concept:: Concept Definition
type:: select
options:: [text, category, weight, list, steps, sequence, knowledge, model]
description:: Representation of the Concept (required).

## NN Field Definition: icon
concept:: Concept Definition
type:: string
options_source:: console icon catalog (iNNfo/specs/bluepriNNts/console/nn-icons.js)
description:: Name of an icon in the console icon catalog: lowercase kebab-case, closed over the catalog. Absent or empty means no icon; a name the catalog does not carry is INVALID_ICON.

## NN Field Definition: color
concept:: Concept Definition
type:: string
description:: Theme color.

## NN Field Definition: weight
concept:: Concept Definition
type:: string
description:: Display priority (higher = more prominent).

## NN Field Definition: storage
concept:: Concept Definition
type:: select
options:: [compact, distributed]
description:: Where the instances of the Concept live. Absent means compact.

## NN Field Definition: container
concept:: Concept Definition
type:: string
description:: Name of the distributed Concept an instance is stored under.

## NN Field Definition: placement
concept:: Concept Definition
type:: string
description:: Folder template of an instance model (required when storage is distributed).

## NN Field Definition: write_policy
concept:: Concept Definition
type:: select
options:: [mutable, append-only, read-only]
description:: Which kinds of write the instances accept. Absent means the bluepriNNt default, else mutable.

## NN Field Definition: concept
concept:: Field Definition
type:: string
description:: Name of the owning Concept Definition, list of concepts, or * (required).

## NN Field Definition: type
concept:: Field Definition
type:: select
options:: [string, number, boolean, select, reference, markdown_inline, markdown_file, image, file, video, audio, url, knowledge, model, address, citation]
description:: Field type (required).

## NN Field Definition: multiple
concept:: Field Definition
type:: boolean
description:: Multi-valued field flag (allowed only on select fields).

## NN Field Definition: widget
concept:: Field Definition
type:: select
options:: [boolean, cycle, scale, set, text]
description:: Field interaction widget.

## NN Field Definition: widget_config
concept:: Field Definition
type:: string
description:: Widget-specific configuration (inline JSON object).

## NN Field Definition: options
concept:: Field Definition
type:: string
description:: Allowed values for select fields (inline array).

## NN Field Definition: transitions
concept:: Field Definition
type:: string
description:: Declared lifecycle of a select field (inline JSON object mapping a current value — "" for unset — to the values it may move to). Every key and every target is one of options, and every option is a key. A write that changes the value must follow a declared edge; writing the value the field already holds is always allowed. Level 2 only: no cascade and no override at kNNowledge level. A field without transitions accepts any option, as before. Transitions are a validity rule, not a concurrency guard.

## NN Field Definition: conditions
concept:: Field Definition
type:: string
description:: Conditions of a field with transitions (inline JSON object mapping a target value to a list of expressions). Every key is one of options. An unmet condition is refused unless a person gives a reason; an undeclared transition is refused always. Level 2 only.

## NN Field Definition: template
concept:: Field Definition
type:: string
description:: The Template a field of type file is rendered from, as model@element. A version may still have any other origin. Level 2 only.

## NN Field Definition: target_concepts
concept:: Field Definition
type:: string
description:: Target concepts for reference fields (inline array).

## NN Field Definition: target_blueprint
concept:: Field Definition
type:: string
description:: Required blueprint name or URL for fields of type knowledge or model.

## NN Field Definition: description
concept:: Field Definition
type:: string
description:: Human-readable explanation.

## NN Field Definition: source
concept:: Matrix Definition
type:: string
description:: Source Concept (rows) â€” required.

## NN Field Definition: target
concept:: Matrix Definition
type:: string
description:: Target Concept or reserved pseudo-Concept (columns) â€” required.

## NN Field Definition: values
concept:: Matrix Definition
type:: string
description:: Allowed cell values (inline array). Empty cell - and boolean marker X are always accepted.

## NN Field Definition: widget
concept:: Matrix Definition
type:: select
options:: [boolean, cycle, scale, set, text]
description:: Cell interaction widget.

## NN Field Definition: widget_config
concept:: Matrix Definition
type:: string
description:: Widget-specific configuration (inline JSON object).

## NN Field Definition: description
concept:: Matrix Definition
type:: string
description:: Human-readable explanation.
```

### Bootstrap Axiom

The metaschema is written in the very syntax it constrains. Its own conformance is
the single irreducible axiom of the system: an application **asserts** â€” it does
not derive â€” that the metaschema's `Field Definition` elements are valid
`Field Definition` instances. Every other conformance check in the ecosystem
(L2 against L1, L3 against L2) is mechanical and follows from it. This mirrors MOF
being defined in MOF and `Ecore.ecore` describing Ecore.

## Self-Description

This document (`iNNfo_V_0-12-0_NN.md`) is itself a level 1 specification following
defiNNition. It declares `parent: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNition_V_0-1-0_NN.md"` and defines
the root primitives â€” plus the mechanical metaschema above â€” that every
level-2 bluepriNNt instantiates.
