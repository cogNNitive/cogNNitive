# Delta for blueprint-version-status

## ADDED Requirements

### Requirement: Provenance Is An Optional Third Input To The Shared Classifier
`classifyAgainstCatalog` MUST accept an optional third parameter carrying one installed unit's provenance record, and MUST classify exactly as it does today when that parameter is absent, `null`, empty, or without a published version.
When the record names a published version, that version MUST decide the status and the catalog MUST NOT participate, because the unit's own origin is the source of truth for a unit the catalog does not carry.
A different module MUST NOT read the lock or the network to reach that decision: provenance arrives as data, so `versionStatus.ts` stays free of Node built-ins and `fetch` as `purity.spec.ts` requires.

#### Scenario: A core unit without a record is unchanged
- GIVEN a core blueprint whose provenance record is absent or carries no published version
- WHEN it is classified
- THEN the result MUST be byte-identical to the result produced before provenance existed

#### Scenario: A recorded unit takes its status from its own origin
- GIVEN an installed unit whose record names `installed` and `published`
- WHEN it is classified against a catalog that does not carry the unit
- THEN the status MUST be derived from those two versions
- AND the result MUST NOT be `unlisted`

### Requirement: Unlisted Means No Known Source Carries The Unit
`unlisted` MUST be reachable only for a unit that no known source carries, and a unit with a provenance record naming a published version MUST therefore never be reported as `unlisted`.
The catalog alone continues to decide for a unit without a record, so a name the catalog does not list keeps reading `unlisted` until the installation records an origin for it.

#### Scenario: A catalog-free name is unlisted until it is recorded
- GIVEN a name that the catalog does not carry and for which the installation holds no record
- WHEN it is classified
- THEN the result MUST be `unlisted`

### Requirement: The Origin URL Is The Identity Of A Recorded Unit
A provenance record MUST be matched to a model by the origin URL of the model's `parent_spec.url`, and MUST NOT be matched by the model path or the unit name.
The origin MUST be the published directory: the version segment and the file segment of a spec URL MUST be removed, and a package URL that names no file MUST be used unchanged.

#### Scenario: Two models of one origin share one record
- GIVEN two workspace models that pin different files under the same published directory
- WHEN each is linked to its record
- THEN both MUST resolve to the same record

#### Scenario: A name does not identify a record
- GIVEN a record whose name equals a model's parent name but whose origin URL differs
- WHEN the model is linked
- THEN that record MUST NOT be applied

### Requirement: Every Surface Links Provenance Through One Rule
The preflight CLI and the `check_domain` tool MUST resolve an installed unit through the same linking rule, including the channel that published it and whether that channel is third-party.
A lock that cannot be read MUST be reported and MUST NOT be treated as an empty lock, because "nothing is installed" and "what is installed could not be read" are different answers.

#### Scenario: An unreadable lock is named
- GIVEN a provenance lock that is not valid JSON
- WHEN provenance is resolved for a model
- THEN the caller MUST receive the lock's reason
- AND no record MUST be invented from it
