# Delta for unified-reference-grammar

Scope: a `type:: reference` field holds an address and nothing else, so the Level-1 text that required WikiLink syntax is replaced by the address form and the plain `[[Name]]` value joins the removed forms the parser already rejects. Prose wikilinks and the `knowledge` path form are unchanged, and no runtime compatibility window is added: the parser has rejected `[[Name]]` in typed reference fields since the address migration shipped.

## MODIFIED Requirements

### Requirement: Removed forms are rejected

The following MUST be rejected with a diagnostic that names the removed form and the grammar to use: `[[Title :: Name]]` as a cross-model reference; a plain `[[Name]]` used as the value of a Field declared `type:: reference`; a model part that is a filename stem or a domain-relative path flipped on collision; and `<path>@## NN Change: <id>` as a citation of a kNNowledge or changeset document. No alias, fallback or auto-conversion MAY exist.

#### Scenario: Plain wikilink in a reference field is rejected

- GIVEN a Field declared `type:: reference` whose value is `[[Staff Scientist]]`
- AND the model holds an element whose slug is `staff-scientist` and whose display name is `Staff Scientist`
- WHEN the model is validated
- THEN an `ADDRESS_MALFORMED` diagnostic reports the wikilink form as removed
- AND its hint names `@<slug>` inside the model and `<hierarchical-id>@<slug>` across models
- AND the value is not resolved by display name

#### Scenario: The relative address is the accepted form

- GIVEN a Field declared `type:: reference` whose value is `@staff-scientist`
- WHEN the model is validated
- THEN the address resolves to that element and no diagnostic is reported for the field

#### Scenario: A title-qualified reference is still rejected

- GIVEN a Field value `[[Villabotijos Today :: Celedonio Full]]`
- WHEN the domaiNN is validated
- THEN a diagnostic reports the title-qualified form as removed
- AND the value is not resolved by title

#### Scenario: The Level-1 text documents the address, not a WikiLink

- GIVEN the current Level-1 specification `iNNfo/specs/iNNfo_V_0-9-0_NN.md`
- WHEN its reference-field paragraph is read
- THEN it states that a `type:: reference` value is `@<slug>` inside the model and `<hierarchical-id>@<slug>` across models
- AND it states that the `[[Target Element]]` form is removed and rejected with `ADDRESS_MALFORMED`
- AND the prose-wikilink rule of the same document is unchanged
