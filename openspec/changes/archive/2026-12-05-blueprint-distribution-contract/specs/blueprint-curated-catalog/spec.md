# Delta for blueprint-curated-catalog

## ADDED Requirements

### Requirement: A Curated Entry Pins The Package By URL And Digest
A curated catalog entry MUST carry `package_url`, `digest` and `author` in addition to the fields it already declares, and `<package_url>/versions.json` MUST be the source of the published version for that entry.
The `digest` MUST be a `sha256:<hex>` of the published archive and MUST be required for any third-party entry, while `author` MUST name the publisher the organization reviewed.
The catalog MUST NOT derive a curated third-party version from its own `release_tag`, which describes a first-party release and cannot describe a package published elsewhere.

#### Scenario: The published version comes from the entry's own URL
- GIVEN a curated third-party entry with `package_url` and `digest`
- WHEN the published version of that unit is resolved
- THEN it MUST be read from `<package_url>/versions.json`
- AND the entry's `release_tag` MUST NOT be consulted

#### Scenario: An entry missing a required field is refused
- GIVEN a curated third-party entry that declares `package_url` and `author` but no `digest`
- WHEN the catalog is validated
- THEN validation MUST fail naming the entry and the missing `digest`

### Requirement: Curating Is An Organizational Decision Recorded In The Catalog
Admission to the curated catalog MUST require the recorded decision of a person of the Cognitive organization, and the catalog MUST be the only place that record says "reviewed".
A publisher MUST NOT be able to curate itself, and no field a package declares MUST cause an entry to be created or modified.

#### Scenario: A package cannot admit itself
- GIVEN a package that declares a curated status in its own manifest
- WHEN the catalog is assembled
- THEN that declaration MUST be ignored
- AND no catalog entry MUST be created from it
