# frontmatter-parsing

## REMOVED Requirements

### Requirement: Legacy specification key names

**Reason**: No document carries `specification_version` or `specification_url`.

**Migration**: Write `spec_version` and `spec_url`.

### Requirement: Legacy frontmatter matrix keys

**Reason**: No document declares frontmatter `matrices:` with a `params` string or a `widget` key that needs rewriting.

**Migration**: Declare `values` as a list and the widget as `widgetType`.

## ADDED Requirements

### Requirement: Frontmatter keys are read as written

The frontmatter parser MUST NOT rename `specification_version`, `specification_url`, matrix `params` or matrix `widget` into other keys, and the serializer MUST write a frontmatter matrix widget as `widgetType`.

#### Scenario: A matrix widget survives a round trip

- **WHEN** a document whose frontmatter matrix declares `widgetType` is serialized and parsed again
- **THEN** the matrix still declares the same `widgetType`
