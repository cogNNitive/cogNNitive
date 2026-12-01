# Delta for concept-icon-validation

Scope: a Concept's `icon::` names a glyph the console draws from a generated catalog. A name outside that catalog is an error, and the console substitutes nothing for it, so an unknown name never renders as a generic glyph.

## ADDED Requirements

### Requirement: A Concept icon names a glyph the generated catalog carries

Every `icon::` of a Concept Definition MUST name an icon in the generated Lucide catalog, and a name outside that catalog MUST be an error rather than a silently substituted placeholder.
The catalog is generated from `lucide-static` by `scripts/generate-nn-icons.mjs`, and the accepted set is exactly the names the generated console map carries, Lucide alias names included; there is no second list and no legacy allowance.

#### Scenario: an invented icon is refused

- GIVEN a bluepriNNt declaring `icon:: made-up-glyph` on a Concept
- WHEN its schema is composed
- THEN composition reports an `INVALID_ICON` error for that Concept

#### Scenario: a catalogued icon is accepted

- GIVEN a bluepriNNt declaring `icon:: layers` on a Concept
- WHEN its schema is composed
- THEN composition reports no icon diagnostic

#### Scenario: a Lucide alias name is accepted

- GIVEN a bluepriNNt declaring `icon:: book-open` on a Concept
- WHEN its schema is composed
- THEN composition reports no icon diagnostic

#### Scenario: the write path applies the same rule

- GIVEN `add_concept` called with an icon no renderer knows
- WHEN the mutation runs
- THEN it fails with `INVALID_ICON` and no Concept is added

### Requirement: The diagnostic names the icon and points at the catalog

An `INVALID_ICON` diagnostic MUST name the Concept and the offending icon and MUST point at the generated catalog, because the catalog is too large to print in a diagnostic.
The check MUST compare the lowercased name, because the console lowercases before it looks a name up.

#### Scenario: the diagnostic names the icon and the catalog

- GIVEN a Concept `Work` declaring `icon:: made-up-glyph`
- WHEN composition reports the diagnostic
- THEN its path is `Concept Definition.Work.icon`, its code is `INVALID_ICON`, and its message names `made-up-glyph` and `iNNfo/specs/bluepriNNts/console/nn-icons.js`

#### Scenario: a differently-cased known name passes

- GIVEN a Concept declaring `icon:: Users`
- WHEN its schema is composed
- THEN composition reports no icon diagnostic
