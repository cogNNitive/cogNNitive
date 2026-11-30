# Delta for blueprint-version-status

## ADDED Requirements

### Requirement: Classification Precedence Is Explicit And Tested
Version classification MUST apply provenance only when a local record exists for that unit, and a core unit without a record MUST behave exactly as it does today.
The catalog MUST continue to decide for core units, a unit with provenance MUST take its published version from its own origin, and `unlisted` MUST remain reachable only for a name that no known source carries.
The precedence MUST be expressed as one tested rule rather than as divergent behaviour between the preflight CLI and the `check_domain` tool.

#### Scenario: A core unit without a record is unchanged
- GIVEN a core blueprint that has no provenance record
- WHEN it is classified
- THEN the catalog MUST decide the result
- AND the status MUST be identical to the one produced before provenance existed

#### Scenario: Provenance wins for a recorded unit
- GIVEN an installed unit that carries a provenance record with an origin
- WHEN it is classified
- THEN its published version MUST come from that origin
- AND the catalog MUST NOT decide its status

#### Scenario: Unlisted means no known source
- GIVEN a name that is absent from the catalog and from every origin the installation knows
- WHEN it is classified
- THEN the result MUST be `unlisted`

#### Scenario: A recorded unit is never unlisted
- GIVEN a third-party unit installed from a URL that the catalog does not carry
- WHEN `check_domain` classifies it
- THEN the result MUST NOT be `unlisted`
- AND the result MUST reflect the unit's own origin
