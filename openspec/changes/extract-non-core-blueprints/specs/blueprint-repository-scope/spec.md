# Delta for blueprint-repository-scope

## MODIFIED Requirements

### Requirement: Core-only blueprint inventory in the cogNNitive repository

The cogNNitive repository MUST ship only the console runtime (`iNNfo/specs/bluepriNNts/console/`) and the nine structural core bluepriNNts (`artifacts`, `blank`, `changes`, `domaiNN`, `executions`, `procedures`, `sidecar`, `sources`, `workspace`).
The generated blueprint catalog (`iNNfo/specs/bluepriNNts/catalog.json`) MUST list only those nine core bluepriNNts, and `manifest/source.yaml` MUST declare only the eight core distribution bluepriNNts (`artifacts`, `blank`, `changes`, `domaiNN`, `executions`, `procedures`, `sidecar`, `sources`).

#### Scenario: Blueprint catalog reflects core-only inventory
- GIVEN the cogNNitive repository after non-core blueprint extraction
- WHEN `node scripts/blueprint-catalog.mjs --check` runs
- THEN the catalog contains exactly nine bluepriNNts (`artifacts`, `blank`, `changes`, `domaiNN`, `executions`, `procedures`, `sidecar`, `sources`, `workspace`)
- AND no domain-vertical blueprint directory exists under `iNNfo/specs/bluepriNNts/`

## REMOVED Requirements

### Requirement: Domain-vertical bluepriNNts shipped inside the cogNNitive repository

Domain-vertical bluepriNNts (`analysis`, `business`, `business-model`, `coNNtent`, `design-presets`, `documentation`, `innovation`, `metrics`, `organization`, `projects`, `repository`, `site`, `source-package`, `stakeholders`, `visual-catalog`) and shared sample `assets/people` MUST NOT be shipped or wired inside the cogNNitive repository.
Engine verification, mirror generation, console export, and test suites MUST NOT reference removed domain-vertical bluepriNNts.

#### Scenario: Zero coNNtent or domain-vertical wiring remains in the repository
- GIVEN the cogNNitive repository after non-core blueprint extraction
- WHEN verification and artifact-exhaustiveness guards run offline
- THEN `scripts/verify.js`, `scripts/build-core-mirrors.mjs`, `scripts/export-console.mjs`, and `scripts/lib/artifact-lanes.js` reference no removed blueprint
- AND all engine suites pass using core bluepriNNts and `test/fixtures/testlab`
