# Delta for runs

Issue #1535. Renames the `executions` blueprint, folder (`executions/`), and concepts (`Procedure Execution`, `Input`) to `runs`, `runs/{slug}/`, `Procedure Run`, and `Run Input` in a hard cutover with no dual-read shims, and requires explicit legacy detection pointing at `migrate-domain.js --import-as-source`.

## MODIFIED Requirements

### Requirement: Procedure runs are stored under runs/ using the runs blueprint
The `runs` core blueprint (`specs/bluepriNNts/runs/spec_NN.md`, `nature.role: procedure-run`) MUST place each `Procedure Run` instance model under `runs/{slug}/` with `Step Run`, `Run Artifact`, `Run Input`, and `Step Request` rows, and `procedure_start`, `procedure_state`, `procedure_pending`, `procedure_record`, `runOutputs`, `runHandoff`, `projectLineage`, and `export-console` MUST read and write exclusively under `runs/`.

#### Scenario: Fresh domain scaffolds and runs under runs/
- GIVEN a domain created with `init_domain`
- WHEN `procedure_start` starts a run
- THEN the run model MUST be created under `runs/<run>/<run>_runs_NN.md` with `Procedure Run` and `Run Input` rows and MUST NOT create `executions/`

## ADDED Requirements

### Requirement: Legacy executions/ domains fail with an actionable migration error
When a domaiNN contains a legacy `executions/` directory, a `specs/bluepriNNts/executions/` directory, or a `Procedure Execution` run model, `check_domain`, `nn-preflight`, `procedure_start`, `procedure_state`, and `procedure_pending` MUST refuse with an actionable `LEGACY_EXECUTIONS_DOMAIN` diagnostic or error explicitly pointing to `migrate-domain.js --import-as-source`, rather than failing silently or returning a bare `RUN_NOT_FOUND`.

#### Scenario: Legacy executions/ domain yields actionable error in procedure_state and procedure_pending
- GIVEN a domaiNN with `executions/run-1/run-1_executions_NN.md`
- WHEN `procedure_state`, `procedure_pending`, `procedure_start`, or `check_domain` runs
- THEN each MUST report `LEGACY_EXECUTIONS_DOMAIN` referencing `migrate-domain.js --import-as-source` and MUST NOT return bare `RUN_NOT_FOUND`
