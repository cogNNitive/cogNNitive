# Delta for blueprint-repository-scope

> Note (2026-12-05): the `workspace` bluepriNNt listed below was retired in favour of domaiNN (`6708ff0b0`), so the core inventory is today the eight listed core bluepriNNts without it.

## MODIFIED Requirements

### Requirement: Core-only blueprint inventory in the cogNNitive repository

The cogNNitive repository MUST ship only the console runtime (`iNNfo/specs/bluepriNNts/console/`) and the nine structural core bluepriNNts (`artifacts`, `blank`, `changes`, `domaiNN`, `executions`, `procedures`, `sidecar`, `sources`, `workspace`).
The generated blueprint catalog (`iNNfo/specs/bluepriNNts/catalog.json`) MUST list only those nine core bluepriNNts.
`manifest/source.yaml` MUST declare only the eight core distribution bluepriNNts (`artifacts`, `blank`, `changes`, `domaiNN`, `executions`, `procedures`, `sidecar`, `sources`).
Every other bluepriNNt MUST be owned by its own domaiNN outside the repository and MUST be distributed only as a package published from that domaiNN.

#### Scenario: Blueprint catalog reflects core-only inventory

- GIVEN the cogNNitive repository after non-core blueprint extraction
- WHEN `node scripts/blueprint-catalog.mjs --check` runs
- THEN the catalog contains exactly nine bluepriNNts (`artifacts`, `blank`, `changes`, `domaiNN`, `executions`, `procedures`, `sidecar`, `sources`, `workspace`)
- AND no domain-vertical blueprint directory exists under `iNNfo/specs/bluepriNNts/`

## REMOVED Requirements

### Requirement: Domain-vertical bluepriNNts shipped inside the cogNNitive repository

Domain-vertical bluepriNNts (`analysis`, `business`, `business-model`, `coNNtent`, `design-presets`, `documentation`, `innovation`, `metrics`, `organization`, `projects`, `repository`, `site`, `source-package`, `stakeholders`, `visual-catalog`) and the shared sample `assets/` folder MUST NOT be shipped or wired inside the cogNNitive repository.
Engine code, generators, verification scripts and test suites MUST NOT read from or depend on any removed bluepriNNt folder.
A test MAY keep a removed bluepriNNt's path or URL as an opaque string literal when the code under test never resolves it against the repository.

#### Scenario: No engine code or suite depends on a removed bluepriNNt

- GIVEN the cogNNitive repository after non-core blueprint extraction
- WHEN `node scripts/verify.js` runs offline
- THEN `scripts/verify.js`, `scripts/build-core-mirrors.mjs`, `scripts/export-console.mjs`, and `scripts/lib/artifact-lanes.js` reference no removed bluepriNNt
- AND every engine suite passes using only the core bluepriNNts, `test/fixtures/testlab` and fixture-owned bluepriNNts
