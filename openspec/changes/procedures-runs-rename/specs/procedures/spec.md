# Delta for procedures

Issue #1535. Renames `Work` to `Step` and the procedure matrices (`work-roles`, `work-tools`, `work-artifacts`) to `step-roles`, `step-tools`, and `step-artifacts` in a hard cutover with no dual-read compatibility shims, and requires an actionable legacy diagnostic for `NN Work:` procedures.

## MODIFIED Requirements

### Requirement: Procedures define steps using the Step concept and step-* matrices
The `procedures` blueprint MUST define steps under the `Step` concept (`### NN Step:`), MUST name its matrices `step-roles matrix`, `step-tools matrix`, and `step-artifacts matrix`, and MUST target `Step` in its `guided-procedure` viewer.

#### Scenario: Procedure document declares nested Step elements
- GIVEN a Level-3 `procedures` document with a `## NN Procedure:` header and nested `### NN Step:` elements
- WHEN `procedureGraph` and `procedureDocumentDiagnostics` inspect the model
- THEN all steps MUST be discovered from `Step` with zero errors

## ADDED Requirements

### Requirement: Legacy Work steps fail with an actionable migration diagnostic
When a procedure document or domaiNN contains legacy `## NN Work:` or `### NN Work:` elements, `procedureGraph`, `procedureDocumentDiagnostics`, `validate_procedure`, `procedure_start`, `check_domain`, and `nn-preflight` MUST emit an actionable error naming `migrate-domain.js --procedure-steps` (for standalone procedures with no run history) and `migrate-domain.js --import-as-source` (for domains with run history) instead of silently accepting or emitting a bare missing-steps error.

#### Scenario: Legacy Work procedure yields actionable migration error
- GIVEN a procedure document declaring `### NN Work: Draft`
- WHEN `procedureGraph` or `procedure_start` runs
- THEN it MUST report `LEGACY_WORK_STEP` referencing `migrate-domain.js --procedure-steps` and `migrate-domain.js --import-as-source`

### Requirement: migrate-domain.js --procedure-steps rewrites standalone legacy procedures
`skills/nn-update/scripts/migrate-domain.js` MUST provide `--procedure-steps [--apply]` (dry-run by default) to rewrite standalone `*_procedures_NN.md` documents from `NN Work:` and `work-*` matrices to `NN Step:` and `step-*` matrices when the domaiNN has no run history.

#### Scenario: Dry-run reports rewrites and --apply updates the file
- GIVEN a standalone procedure document using `### NN Work:` and `work-roles matrix`
- WHEN `migrate-domain.js --procedure-steps` runs without `--apply`, then with `--apply`
- THEN dry-run MUST leave the file unchanged and `--apply` MUST rewrite the headings and matrix names to `Step` and `step-*`
