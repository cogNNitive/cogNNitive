# Delta for changeset-apply-engine

A move of a source file has no changeset today: the model id is the file stem, citations are literal paths, and `resolveCitation` answers `DANGLING_FILE` when the file is no longer where the citation says. Identity is already tracked for elements, concepts and models through the changelog; a *source* has none of that.

This delta records the decision taken on 2026-11-28 (issue #952): a move is recorded, never rewritten, and resolution follows the record. Sealed `evidence_sha256` maps are historical and MUST NOT be rewritten, because rewriting them would destroy the audit trail the evidence exists for.

## ADDED Requirements

### Requirement: A source move is a recorded changeset operation
The engine MUST provide a `move_source` changeset operation that records the previous and the new path of one source, and MUST NOT modify any already-applied changeset.

#### Scenario: A move through the engine
- **WHEN** a changeset containing `move_source` from `sources/import/a.md` to `sources/archive/a.md` is applied
- **THEN** the changelog records the pair as an applied change
- **AND** every sealed changeset keeps its original `evidence_sha256` map byte for byte

### Requirement: Citation resolution follows recorded moves
A citation whose path no longer exists MUST resolve through the recorded move chain before the engine reports it as dangling.

#### Scenario: A citation to a moved source
- **WHEN** a citation names `sources/import/a.md` and the changelog records a move of that path to `sources/archive/a.md`
- **THEN** the resolver reports the citation as resolved at `sources/archive/a.md`
- **AND** the diagnostic names the move instead of reporting `KU_DANGLING_FILE`

#### Scenario: A citation to a path with no recorded move
- **WHEN** a citation names a path that neither exists on disk nor appears in any recorded move
- **THEN** the diagnostic stays `KU_DANGLING_FILE`

### Requirement: A move reports the documents that still cite the old path
`check_domain` MUST report, for a source with a recorded move, every document whose citations still name the previous path.

#### Scenario: Citing documents are listed
- **WHEN** `check_domain` runs on a domain where `sources/import/a.md` was moved and two documents still cite the old path
- **THEN** the report names both documents and the path each one still carries
- **AND** a domain with no recorded move produces no such report

### Requirement: A move never leaves a citation silently broken
The engine MUST refuse or report a `move_source` whose previous path has no file on disk, so a typo cannot manufacture a move record.

#### Scenario: Moving a path that does not exist
- **WHEN** `move_source` names a previous path with no file on disk
- **THEN** the operation fails naming the missing path
- **AND** no move record is written
