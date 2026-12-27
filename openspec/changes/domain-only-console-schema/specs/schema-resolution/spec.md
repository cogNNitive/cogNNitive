# schema-resolution

## ADDED Requirements

### Requirement: Console schema resolution is domain-only

The console schema resolution MUST resolve a parent bluepriNNt and its includes from the domaiNN's own copies only, never from an installed store or a bundled spec, and MUST warn and use the derived schema when the domaiNN does not carry it.

#### Scenario: An installed bluepriNNt is not a fallback

- **WHEN** a model names a bluepriNNt the domaiNN does not carry and the installed store does
- **THEN** the console uses the derived schema and warns that the bluepriNNt must be hydrated

### Requirement: The canonical registry answers only for the versions it carries

The canonical registry lookup MUST resolve only an entry name, a carried spec file name, or a path or URL ending in one, and MUST NOT map an older version pin, shorthand or legacy path to current content.

#### Scenario: An old version pin

- **WHEN** `procedures_V_0-2-0` is looked up
- **THEN** the registry returns nothing
