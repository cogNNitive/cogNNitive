# Delta for blueprint-curated-catalog

## ADDED Requirements

### Requirement: A Curated Entry Is Pinned And Attributed
A catalog entry MAY carry `package_url`, `digest` and `author`, and a curated third-party entry MUST carry all three: an `http(s)` address where the package is published, a `sha256:<hex>` pin of its archive, and the publisher the organization reviewed.
A curated third-party entry without a `digest` MUST NOT be admitted, and the refusal MUST name the entry and the missing field.
Admission is refused for every missing required field in one pass, so a maintainer fixes the entry once.

#### Scenario: A curated entry without a pin is refused
- GIVEN a catalog entry marked third-party that declares `package_url` and `author` but no `digest`
- WHEN the catalog is validated
- THEN validation MUST report that entry and the `digest` field
- AND the catalog MUST NOT be written

#### Scenario: A first-party entry needs none of the curated fields
- GIVEN a first-party catalog entry
- WHEN the catalog is validated
- THEN it MUST be accepted without `package_url`, `digest` or `author`

#### Scenario: A declared first-party status wins over a stale tier
- GIVEN an entry that declares `third_party: false` and still carries a third-party `tier`
- WHEN the catalog is validated
- THEN the curated requirements MUST NOT be applied to it

### Requirement: A Package Cannot Curate Itself
Validation MUST read only the catalog document it is handed, and no field declared by a package MUST create or modify an entry.
A manifest claiming curated status MUST therefore be inert.

#### Scenario: A self-declared curated manifest creates no entry
- GIVEN a package whose manifest declares that it was reviewed
- WHEN the catalog is validated
- THEN no entry MUST be created from that declaration
