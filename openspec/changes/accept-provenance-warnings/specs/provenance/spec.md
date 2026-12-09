# Delta for provenance

## ADDED Requirements

### Requirement: Accept Provenance Warnings Operation
The `changes` blueprint and changeset engine MUST support the `accept_warnings` operation targeting a bare model id with a non-empty `codes` list, a non-empty `notes` rationale, `evidence`, and an optional `change_ids` list scoping change-level warnings.
Applying `accept_warnings` MUST NOT mutate the target model file and MUST succeed on open models, `read-only` models, closed models (`close_model`), and missing-file models (`MODEL_WITHOUT_FILE`) recorded in the change log.
On apply, the engine MUST stamp the `provenance_accepted` execution fact on the change recording the canonical `model`, per-code snapshot counts at acceptance time, `reviewer`, `accepted_at`, and optional `change_ids`.

#### Scenario: Accepting warnings on a closed model
- GIVEN a model closed with `close_model` that carries `EVIDENCE_UNKNOWN` and `UNIT_WITHOUT_RECORD` warnings
- WHEN an `accept_warnings` changeset targeting that model with `codes:: [EVIDENCE_UNKNOWN, UNIT_WITHOUT_RECORD]` and `notes` is applied
- THEN apply MUST succeed without `MODEL_CLOSED` and stamp `provenance_accepted` with the current counts

### Requirement: Acknowledged Diagnostics And Growth Invalidation
`checkProvenance`, `collectEvidenceDiagnostics`, and `check_domain` (fold and strict evidence pass) MUST move diagnostics matching an applied `accept_warnings` entry into `provenance.acknowledged` when the live count for that model, code, and optional `change_ids` scope has not grown beyond the accepted count.
When the live count grows beyond the accepted snapshot count, that acceptance MUST be invalidated so the diagnostics return to `provenance.diagnostics` as live warnings.

#### Scenario: Growth invalidates acceptance
- GIVEN a model whose 2 `UNIT_WITHOUT_RECORD` warnings were accepted by `accept_warnings`
- WHEN a third unrecorded unit is added to the model file
- THEN `checkProvenance` MUST invalidate the acceptance and report the `UNIT_WITHOUT_RECORD` warnings in `provenance.diagnostics` rather than `provenance.acknowledged`

### Requirement: Archived And Closed Models Summary
When `include_archived` is `false` (the default in fold mode), `check_domain` and `checkProvenance` MUST collapse unaccepted provenance diagnostics of archived (`status:: archived`) and closed (`close_model` / `closed: true`) models into `provenance.archived` (`models`, `diagnostics`, `codes`, `detail`) instead of emitting per-unit items in `provenance.diagnostics`.
`check_domain` MUST accept `include_archived: true` to return exhaustive per-unit diagnostics, and `strict: true` MUST default `include_archived` to `true` unless `include_archived: false` is explicitly passed.

#### Scenario: Archived model diagnostics are summarized by default
- GIVEN an archived or closed model with unaccepted provenance warnings
- WHEN `check_domain` runs with default options
- THEN `provenance.diagnostics` MUST omit that model's individual warnings and `provenance.archived` MUST report the model count, diagnostic count, per-code counts, and `detail`
- WHEN `check_domain` runs with `include_archived: true`
- THEN `provenance.diagnostics` MUST include the model's individual warnings and `provenance.archived` MUST be omitted

### Requirement: Console Review Action For Provenance Warnings
The domain console MUST surface unaccepted provenance warnings per model and provide a review action to queue an `accept_warnings` draft that exports to a changeset and applies through `import_console`.

#### Scenario: Accepting warnings from the console
- GIVEN a domain console exported with unaccepted provenance warnings on a model
- WHEN a reviewer triggers the accept-warnings review action and enters a reason
- THEN the console draft store MUST record an `accept_warnings` draft that exports as a valid `accept_warnings` changeset
