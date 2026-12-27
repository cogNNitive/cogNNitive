# version-status

## MODIFIED Requirements

### Requirement: One status word for a newer bluepriNNt version

Every surface that classifies a pinned bluepriNNt version (nn-core, nn-mcp, the preflight lineage audit and the console) MUST report a pin older than the adopted version as `update-available` and MUST NOT report `upgrade-available`.

#### Scenario: A model pinned behind the adopted version

- **WHEN** a Level-3 model pins a bluepriNNt version older than the adopted one
- **THEN** its status is `update-available`

## REMOVED Requirements

### Requirement: Legacy upgrade-available status alias

**Reason**: Every consumer of the old value lives in this repository.

**Migration**: Read `status` with the value `update-available`; the preflight audit no longer emits `updateStatus`, and its summary key is `updateAvailable`.
