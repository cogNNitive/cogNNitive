# Delta for knowledge-scaffold

Scope: the starter document `add_model` writes states elements and their identity, never a value the caller did not give. A field type is a declaration, so a placeholder such as `<select>` or `<markdown_inline>` is no longer written as a field value. Frontmatter and the scope marker written for a container concept are unchanged.

## MODIFIED Requirements

### Requirement: A scaffolded element carries no type placeholder as a value

The starter body of a new model MUST write an element's identity and MUST NOT write any field value it was not given, including a type placeholder such as `<select>`, `<string>`, `<file>`, `<image>` or `<markdown_inline>`.

#### Scenario: The instance root is born without values

- GIVEN a bluepriNNt with `string`, `select`, `file` and `markdown_inline` fields
- WHEN `add_model` creates an instance model
- THEN its root element carries `slug::` and no other field line
- AND the document contains no `<select>`, `<string>`, `<file>` or `<markdown_inline>` value

#### Scenario: The scaffolded model validates

- GIVEN the document `add_model` just wrote
- WHEN it is validated against its bluepriNNt
- THEN validation reports no errors
