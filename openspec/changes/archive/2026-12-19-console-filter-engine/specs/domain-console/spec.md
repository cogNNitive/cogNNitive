# Delta for domain-console

## MODIFIED Requirements

### Requirement: Filter queries preserve facet and boolean meaning
The console MUST match `model:`, `concept:`, and `blueprint:` against complete case-insensitive identities and MUST accept `|` between alternatives.
The console MUST combine selections within a model, concept, or blueprint facet with OR and MUST combine separate facets with AND, including alongside explicit OR groups.
The console MUST interpret uppercase `OR` as a boolean operator and lowercase `or` as search text.
Presence filters MUST treat an empty array as empty.

#### Scenario: Explicit OR alongside multiple concepts
- GIVEN elements of concepts Alpha, Beta, and Gamma with a stage field
- WHEN a person filters `concept:Alpha concept:Beta (stage:open OR stage:closed)`
- THEN matching Alpha and Beta elements MUST remain visible and Gamma elements MUST be excluded

### Requirement: Lifecycle filters use blueprint declarations
The export MUST derive element lifecycle from the owning concept's declared transitions.
The `is:active` and `is:closed` filters MUST exclude elements whose lifecycle state cannot be determined.

#### Scenario: A terminal state is declared
- GIVEN an element whose lifecycle value has no outgoing transitions
- WHEN a person filters `is:closed`
- THEN the element MUST match
