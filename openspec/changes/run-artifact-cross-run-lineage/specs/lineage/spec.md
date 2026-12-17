# Delta for lineage

PROPOSAL, not yet approved by the maintainer; separable from `procedure-run-caller`, which does not depend on it.

A run consumes what another run produced through an external input (`{slot}`, a domain path or a `model@element` address) that its `Run Input` row freezes as `value` + `rev`. Artifact slugs are names local to one procedure (`scored-pipeline` and `innovation-portfolio-scoring-report` declare the same `at`), so the identity of an artifact across runs is its resolved location and its revision, never its slug. Every link this change shows is derived from rows and the change log that already exist: it adds no stored field and no second staleness mechanism.

## ADDED Requirements

### Requirement: The lineage view derives which runs consumed an artifact
For each artifact it reports, `read_lineage` MUST list as `consumed_by` every run whose `Run Input` row's `value` equals the artifact's domain-relative path or `model@element` address, each entry carrying the run id, the step slugs whose frozen `inputs` hold that input, the recorded `rev`, and `stale: true` when that `rev` differs from the artifact's current revision.
The match MUST use the resolved location only, never the artifact slug, and an input whose `value` is not a path or an address MUST NOT be matched.

#### Scenario: Two procedures name one report differently
- GIVEN a run of `score-the-pipeline` that validated `scored-pipeline` at `reports/p1_portfolio_scoring.md`, and a run of `score-innovation-pipeline` whose `Run Input` holds `value:: reports/p1_portfolio_scoring.md`
- WHEN `read_lineage` reports that file
- THEN its `produced_by` MUST name the first run and its `consumed_by` MUST name the second

#### Scenario: A re-produced file marks its consumers stale
- GIVEN a run that froze `reports/p1_portfolio_scoring.md` at `rev` `aaa` and the file now hashes to `bbb`
- WHEN `read_lineage` reports that file
- THEN the consumer entry MUST carry `stale: true`

### Requirement: The console shows a run's stale external inputs as procedure_state does
`export-console` MUST fold each run with the current revisions of its recorded inputs, computed as `procedure_state` computes them, so an input a later run re-produced shows stale in the console and reopens the step that read it.

#### Scenario: A parent re-produces what a child read
- GIVEN a completed step of a child run that froze an input file at `rev` `aaa`, and the file now hashes to `bbb`
- WHEN the console is exported
- THEN the run's state in the payload MUST list that input in `staleInputs` and the step MUST read as `reopened`
