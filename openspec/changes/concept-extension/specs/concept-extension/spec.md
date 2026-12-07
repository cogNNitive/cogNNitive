# Delta for concept-extension

`includes` composes whole Definitions, so a composite bluepriNNt can add Concepts, Matrices and relationship types to the bluepriNNts it includes, but it cannot add a field to an included Concept: redeclaring `Band` with two more fields is a Definition with a different canonical form, which the Collision Rules report as an ERROR. `specializes:` sits in older grammars as a reserved, inert key and does nothing.

This change adds a Level-1 primitive, the **Concept Extension** (`## NN Concept Extension: <Concept>`), published in a new meta-spec `iNNfo_V_0-11-0_NN.md` (V_0-10-0 is published and stays byte-identical). A Concept Extension adds Field Definitions to a Concept in the `includes` closure and nothing else. The same change removes `specializes:` from the grammar.

## ADDED Requirements

### Requirement: A Concept Extension targets an included Concept

A Concept Extension MUST target a Concept that exists in the bluepriNNt's `includes` closure, and any other target MUST be reported as a validation ERROR (`EXTENSION_TARGET_UNKNOWN`).

The Element name of a `## NN Concept Extension:` element MUST be the name of the extended Concept.
A Field Definition of the composite bluepriNNt whose `concept::` names an extended Concept MUST be treated as an extension field of that Concept.

#### Scenario: The rock-bands example validates
- GIVEN a bluepriNNt `rock-bands` that `includes` `bands`, declares `## NN Concept Extension: Band`, and declares the Field Definitions `subgenre` and `decade` with `concept:: Band`
- AND `bands` declares the Concept `Band` with neither field
- WHEN `validate_blueprint` runs on `rock-bands`
- THEN no error is reported
- AND the effective `Band` Concept carries the upstream fields plus `subgenre` and `decade`

#### Scenario: A target outside the includes closure errors
- GIVEN a bluepriNNt that declares `## NN Concept Extension: Venue` and whose `includes` closure has no Concept `Venue`
- WHEN `validate_blueprint` runs
- THEN it reports `EXTENSION_TARGET_UNKNOWN` naming `Venue`

### Requirement: A Concept Extension only adds fields

A Concept Extension MUST only add Field Definitions, and MUST NOT remove, rename or redefine a field of the target, nor change its `storage`, `container`, `placement`, `write_policy` or `icon`.

A Concept Extension element that carries any Concept Definition property other than `slug` MUST be reported as a validation ERROR (`EXTENSION_PROPERTY_FORBIDDEN`).

#### Scenario: Changing the icon of an included Concept errors
- GIVEN `rock-bands` declaring `## NN Concept Extension: Band` with `icon:: guitar`
- WHEN `validate_blueprint` runs
- THEN it reports `EXTENSION_PROPERTY_FORBIDDEN` naming `Band` and `icon`

### Requirement: An extension field never shadows an existing field

An extension field whose name already exists on the target, declared by the target's own bluepriNNt or by another Concept Extension, MUST be reported as a validation ERROR (`EXTENSION_FIELD_COLLISION`) that names both source documents and the field.

The one exception MUST be an upstream field with the identical canonical form, which follows the upstream-collision requirement below.

#### Scenario: Redeclaring an existing field errors with both sources named
- GIVEN `bands` declaring the Field Definition `name` on `Band` with `type:: string`
- AND `rock-bands` declaring an extension field `name` on `Band` with `type:: markdown_inline`
- WHEN `validate_blueprint` runs on `rock-bands`
- THEN it reports `EXTENSION_FIELD_COLLISION` naming the field `name`, the `bands` source document and the `rock-bands` source document

#### Scenario: Two extensions of the same field error
- GIVEN a bluepriNNt that `includes` two composites which each extend `Band` with a field `subgenre`
- WHEN `validate_blueprint` runs
- THEN it reports `EXTENSION_FIELD_COLLISION` naming the field `subgenre` and both composite source documents

### Requirement: Extended instances stay instances of the original Concept

An instance of an extended Concept MUST remain an instance of the original Concept, with the same hierarchical id, the same placement and the same console views, and its extension fields MUST render as ordinary fields of that Concept.

#### Scenario: An extended band keeps its address
- GIVEN a kNNowledge model of `rock-bands` holding a `Band` instance with slug `the-clash` and `subgenre:: punk`
- WHEN the domaiNN resolves its schema
- THEN the instance is a `Band` with the same hierarchical id and placement it would have under `bands`
- AND `subgenre` is shown among the fields of `Band` in its console views

### Requirement: An upstream field with an extension's name is reported

When an included bluepriNNt declares a field with the name of an extension field of the same Concept, the two Field Definitions MUST be compared by the canonical form the Collision Rules define, and the outcome MUST be reported by `validate_blueprint` and by `nn-update`.

If the canonical forms are identical, the fields MUST merge into one and the extension field MUST be reported as redundant at info severity (`EXTENSION_FIELD_REDUNDANT`), suggesting its removal.
If the canonical forms differ, it MUST be reported as an ERROR (`EXTENSION_FIELD_COLLISION`) offering two explicit resolutions: rename the local field with a reconcile of its values, or drop it in favor of the upstream field.

#### Scenario: An upstream update adding a different decade produces the rule-5 report
- GIVEN `rock-bands` extending `Band` with `decade` declared `type:: number`
- AND a new version of `bands` that adds a Field Definition `decade` on `Band` declared `type:: select` with `options:: [60s, 70s, 80s]`
- WHEN `nn-update` reconciles the domaiNN to the new `bands` version, or `validate_blueprint` runs against it
- THEN it reports `EXTENSION_FIELD_COLLISION` naming `decade`, the `bands` source document and the `rock-bands` source document
- AND the report offers exactly two resolutions: rename the local field with a reconcile of its values, or drop it in favor of the upstream field

#### Scenario: An upstream update adding an identical decade merges
- GIVEN `rock-bands` extending `Band` with `decade` declared `type:: number`
- AND a new version of `bands` that adds a Field Definition `decade` on `Band` with the identical canonical form
- WHEN `nn-update` reconciles the domaiNN to the new `bands` version
- THEN no error is reported
- AND it reports `EXTENSION_FIELD_REDUNDANT` at info severity for `decade`, suggesting its removal from `rock-bands`

### Requirement: Extensions compose like includes

Concept Extensions MUST compose transitively in the same order as `includes`, depth-first and left to right, and the `includes` cycle check MUST stay unchanged.

#### Scenario: A transitive extension reaches the effective Concept
- GIVEN `metal-bands` that `includes` `rock-bands`, which `includes` `bands` and extends `Band` with `subgenre`
- AND `metal-bands` extends `Band` with `tuning`
- WHEN the schema of `metal-bands` composes
- THEN the effective `Band` carries the upstream fields, `subgenre` and `tuning`

### Requirement: Upstream never depends on its extensions

Upstream procedures, skills and validators MUST ignore extension fields they do not know, only the composite bluepriNNt MUST validate them, and an upstream update MUST NOT fail because a consumer extended it.

#### Scenario: An upstream validator ignores an extension field
- GIVEN a `Band` instance carrying `subgenre:: punk` written under `rock-bands`
- WHEN a procedure or validator of `bands` reads it
- THEN `subgenre` produces no error or warning from `bands`

#### Scenario: Publishing an upstream update ignores consumers
- GIVEN a new version of `bands`
- WHEN it is validated and published
- THEN no extension declared by any consumer is read

### Requirement: An upstream kNNowledge instance ignores unknown extension fields silently

A kNNowledge instance validated against the upstream bluepriNNt that carries an extension field the upstream does not declare MUST be accepted with no error and no warning.

#### Scenario: An upstream model carrying an extension field stays silent
- GIVEN a model whose `parent_spec` is `bands` holding a `Band` instance with `subgenre:: punk`, a field only `rock-bands` declares
- WHEN the model is validated against `bands`
- THEN no error and no warning is reported for `subgenre`

### Requirement: An extension field names exactly one Concept

An extension field MUST name exactly one Concept in `concept::`, and an extension field whose `concept::` is `*` or an array MUST be reported as a validation ERROR (`EXTENSION_FIELD_TARGET_AMBIGUOUS`).

#### Scenario: An array target errors
- GIVEN `rock-bands` declaring `## NN Concept Extension: Band` and a Field Definition `subgenre` with `concept:: [Band, Album]`
- WHEN `validate_blueprint` runs
- THEN it reports `EXTENSION_FIELD_TARGET_AMBIGUOUS` naming `subgenre`

### Requirement: specializes is removed from the grammar

The meta-spec `iNNfo_V_0-11-0_NN.md` MUST NOT define `specializes:` as a bluepriNNt frontmatter key, and MUST list it under Removed Constructs.

A bluepriNNt pinned to `iNNfo_V_0-11-0` or later whose frontmatter declares `specializes:` MUST be reported as a validation ERROR (`SPECIALIZES_REMOVED`).

#### Scenario: A declared specializes errors
- GIVEN a bluepriNNt pinned to `iNNfo_V_0-11-0` whose frontmatter declares `specializes: "bands"`
- WHEN `validate_blueprint` runs
- THEN it reports `SPECIALIZES_REMOVED`

#### Scenario: The new meta-spec has no specializes key
- GIVEN `iNNfo/specs/iNNfo_V_0-11-0_NN.md`
- WHEN its Level 2 frontmatter grammar is read
- THEN it declares no `specializes:` key
- AND Removed Constructs lists `specializes:` and points to Concept Extension
