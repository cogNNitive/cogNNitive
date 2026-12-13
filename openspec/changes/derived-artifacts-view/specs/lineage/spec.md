# Delta for lineage

Issue #1534. `Artifact` has meant two disconnected things: the deliverable a producer writes, and the manual `artifacts_NN.md` catalog that listed some deliverables by hand. This change leaves one meaning. The Artifacts surface becomes a derived, read-only view over the change log and the procedure runs, and the manual catalog is retired.

## ADDED Requirements

### Requirement: The Artifact view is derived from records, never curated
The lineage projection MUST project every artifact from records: an applied `produce_artifact` change, or a `Run Artifact` row of a procedure run under `executions/`, or both for the same file.
The projection MUST expose each artifact as one entry, and MUST NOT list the same artifact twice when a change record and a run row name the same file.
A file no record names MUST still be an artifact when the existing inventory rules make it one (a write-once family member, a declared upstream `sources`, a deliverable under `entregables/`, or a file a run names), and its entry MUST report that no producer is recorded.

#### Scenario: A change with run context names its run and step
- GIVEN an applied `produce_artifact` change whose changeset declares `run: "run-1@render"`
- WHEN the lineage is projected
- THEN the artifact's `produced_by` MUST be `{ run: "run-1", step: "render" }` and its `origin` MUST be `change`

#### Scenario: A private run output is an artifact of its own run
- GIVEN a run `executions/run-2/` whose `Run Artifact` row is `kind:: file` with `step:: draft` and a `value` of `executions/run-2/outputs/draft-doc/draft.md`
- WHEN the lineage is projected
- THEN that path MUST be an artifact whose `produced_by` is `{ run: "run-2", step: "draft" }`, whose `status` is the row's status, and whose `origin` is `run`

#### Scenario: One file named by both records is one entry
- GIVEN an applied `produce_artifact` change for `artifacts/delivered_V_1-0-0.md` and a `Run Artifact` row naming the same path
- WHEN the lineage is projected
- THEN the projection MUST list exactly one entry for that path, whose `origin` is `run` and whose `produced_by` is the row's run and step

#### Scenario: A file nothing recorded keeps no producer
- GIVEN a write-once deliverable no change and no run names
- WHEN the lineage is projected
- THEN its entry's `origin` MUST be `unrecorded` and it MUST carry no `produced_by`

#### Scenario: A run lists the deliverable it expects before it exists
- GIVEN a run whose `Run Artifact` row is `status:: expected` for a file that is not on disk yet
- WHEN the lineage is projected
- THEN the artifact MUST be listed, with that row's status, and MUST carry no `current_hash`

### Requirement: An artifact reports its digest and its staleness
Each artifact entry MUST carry the digest its record pinned, when one exists: the run row's `rev`, else the change's `artifact_sha256`.
Each entry MUST carry the sha256 of the bytes on disk as `current_hash`, and MUST omit it when the file is not on disk or the snapshot does not read its bytes.
An entry whose record pinned a digest and whose on-disk bytes hash to a different value MUST report `stale: true`; an entry with a matching digest, or with no digest to compare, MUST report `stale: false`.

#### Scenario: A file edited after it was recorded is stale
- GIVEN an applied `produce_artifact` change whose `artifact_sha256` is the digest of the file as it was, and the file edited since
- WHEN the lineage is projected
- THEN the entry's `recorded_hash` MUST be that digest, its `current_hash` MUST be the digest of the current bytes, and its `stale` MUST be `true`

#### Scenario: Unchanged bytes are not stale
- GIVEN an applied `produce_artifact` change whose `artifact_sha256` is the digest of the file on disk
- WHEN the lineage is projected
- THEN `recorded_hash` and `current_hash` MUST agree and `stale` MUST be `false`

### Requirement: The lineage snapshot reads the roots of procedure runs
The filesystem snapshot the lineage projection reads MUST keep the document of a procedure run — a Level 3 `_NN.md` whose blueprint declares `nature.role: procedure-execution` — so the projection can read the run's `Run Artifact` rows.
The snapshot MUST continue to keep knowledge documents and changesets, and MUST NOT keep any other role.

#### Scenario: A run document reaches the projection
- GIVEN a domain holding `executions/run-1/run-1_executions_NN.md`
- WHEN its lineage snapshot is read
- THEN that document MUST be in the snapshot, and its `Run Artifact` rows MUST be visible to the projection

## MODIFIED Requirements

### Requirement: The lineage projection inventories artifacts from the filesystem and the log
The lineage projection MUST take its inventory from the filesystem snapshot and its edges from the change log, and it MUST stay a pure function of both: a projection MUST NOT read or write the filesystem itself.
The projection MUST report `ARTIFACT_WITHOUT_RECORD` for an unrecorded artifact that is not a regenerable view, is not named by a run row, and is not a deliverable under `entregables/`.

#### Scenario: An unrecorded deliverable is a warning, not a silence
- GIVEN a write-once deliverable no `produce_artifact` change records
- WHEN the lineage is projected
- THEN the projection MUST report `ARTIFACT_WITHOUT_RECORD` for it

#### Scenario: A run's artifact needs no change record
- GIVEN a file named by a `Run Artifact` row and by no `produce_artifact` change
- WHEN the lineage is projected
- THEN the projection MUST NOT report `ARTIFACT_WITHOUT_RECORD` for it

## REMOVED Requirements

### Requirement: The Artifacts catalog is a manually curated `artifacts_NN.md`
The manuals catalog document a `# NN Artifacts` section links is retired.
A domaiNN MUST NOT scaffold, discover, link or reconcile an `artifacts_NN.md` catalog, and `Artifact` MUST NOT require one.
A domaiNN that already holds an `artifacts_NN.md` MUST keep validating it as an ordinary model, and the tools MUST NOT rewrite, archive or report its manifest entry.

#### Scenario: Catalog discovery ignores the retired artifacts catalog
- GIVEN a document `artifacts/artifacts_NN.md` whose `parent_spec` is the `artifacts` bluepriNNt and whose stem is `artifacts`
- WHEN catalog discovery runs
- THEN it MUST NOT report that document as a catalog

#### Scenario: An existing artifacts catalog section is left untouched
- GIVEN a manifest that declares `# NN Artifacts` with a `path:: artifacts/old_artifacts_NN.md` entry
- WHEN the manifest is reconciled
- THEN the reconciliation MUST report no change for that section and MUST return the manifest byte for word
