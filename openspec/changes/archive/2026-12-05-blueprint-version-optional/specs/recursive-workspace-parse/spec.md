# Delta for recursive-workspace-parse

## MODIFIED Requirements

### Requirement: A Level-2 Or Level-3 Document Loads Without `blueprint_version`
A level-2 or level-3 document that declares no `blueprint_version` MUST load: the parse MUST return its nodes, not an empty graph.
It MUST report one warning that names the document path and states that the pin is read from `parent_spec.name`, so an author who wants the field still learns it is missing.
The warning MUST NOT be an error and MUST NOT drop the document.
Levels 0 and 1 remain exempt and report nothing.

#### Scenario: A level-3 model without the field still loads
- GIVEN a level-3 document with a valid `parent_spec` and no `blueprint_version`
- WHEN it is parsed
- THEN its nodes MUST be present in the result
- AND one warning MUST name its path
- AND that warning's severity MUST be `warning`, not `error`

#### Scenario: A level-2 blueprint without the field still loads
- GIVEN a level-2 spec that declares `spec_version` and no `blueprint_version`
- WHEN it is parsed
- THEN its nodes MUST be present in the result
- AND one warning MUST name its path

#### Scenario: A level-1 document reports nothing
- GIVEN a level-1 document that declares `spec_version`
- WHEN it is parsed
- THEN no issue about `blueprint_version` MUST be reported

## REMOVED Requirements

### Requirement: A Missing `blueprint_version` Is Refused At Load
**Reason**: The field duplicated the version token already carried by `parent_spec.name`, and it did not stay in sync with it. Measured over 4 126 level-3 models: 2 136 declare none and load anyway through `check_domain`, while 130 declare a value that contradicts the name — 84 of them an entirely different blueprint's version. Refusing the 2 136 at the recursive parser while the rest of the engine accepted them made the rule inconsistent, not enforced.
**Migration**: None required. Existing documents keep their field and load unchanged; documents without it now load instead of being dropped. A declared value is still held to agreeing with the name by `fm-blueprint-version-matches-parent` in the content validator.
