# Delta for concept-icon-validation

Scope: a Concept's `icon::` names a glyph the console draws from a fixed map. A name outside that map used to be replaced by a placeholder with no diagnostic, so a bluepriNNt looked fine until someone opened the console.

## ADDED Requirements

### Requirement: A Concept icon names a glyph the console can render

Every `icon::` of a Concept Definition MUST name an icon the console renders, and a name outside that set MUST be an error rather than a silently substituted placeholder.
The accepted set is the console map plus the icon names the shipped bluepriNNts already publish, so the rule refuses a new unknown name without invalidating an existing document.

#### Scenario: an invented icon is refused

- GIVEN a bluepriNNt declaring `icon:: made-up-glyph` on a Concept
- WHEN its schema is composed
- THEN composition reports an `INVALID_ICON` error for that Concept

#### Scenario: a rendered icon is accepted

- GIVEN a bluepriNNt declaring `icon:: layers` on a Concept
- WHEN its schema is composed
- THEN composition reports no icon diagnostic

#### Scenario: a name the shipped bluepriNNts already publish stays valid

- GIVEN a bluepriNNt declaring an icon the shipped bluepriNNts publish but the console map does not carry
- WHEN its schema is composed
- THEN composition reports no icon diagnostic

#### Scenario: the write path applies the same rule

- GIVEN `add_concept` called with an icon no renderer knows
- WHEN the mutation runs
- THEN it fails with `INVALID_ICON` and no Concept is added

### Requirement: The diagnostic names the icon and the accepted set

An `INVALID_ICON` diagnostic MUST name the Concept and the offending icon and MUST list the accepted icons, so the author can correct it without leaving the compile.
The check MUST compare the lowercased name, because the console lowercases before it looks a name up.

#### Scenario: the diagnostic names both sides

- GIVEN a Concept `Work` declaring `icon:: made-up-glyph`
- WHEN composition reports the diagnostic
- THEN its path is `Concept Definition.Work.icon`, its code is `INVALID_ICON`, and its message names `made-up-glyph` and the accepted icons

#### Scenario: a differently-cased known name passes

- GIVEN a Concept declaring `icon:: Users`
- WHEN its schema is composed
- THEN composition reports no icon diagnostic
