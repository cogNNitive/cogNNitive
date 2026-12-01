# Delta for release-writeback

The release lane cuts a tag only after the write-back has landed, and it reads that from the
`regen` job. Two holes let it act on something it never proved: `auto-tag` inferred "nothing
pending" from an absent output, so a `regen` that failed before writing its outputs still let
the tag through, and a manual run skipped the four gates altogether; and both `auto-tag` and
`publish-web` re-fetched `origin/main` at run time, so a slow run of an older commit could tag or
publish a newer tip its own gate never tested. Runs of `main` overlap by design (one concurrency
group per run), so the second hole is reachable on every pair of close merges. This delta closes
both before merges become more frequent (dev-process-friction D1).

## ADDED Requirements

### Requirement: A tag is cut only on proven gates

On a push to `main`, `auto-tag` MUST run only when `verify`, `site`, `quality` and `spec-integrity` succeeded, `regen` succeeded, and `regen` reported `pending` equal to `false`.
An absent or empty `pending` output MUST be treated as unproven, never as "nothing pending".
On `workflow_dispatch`, `auto-tag` MUST require the same four gates, and only the `regen` result MAY be absent.
A cancelled run MUST NOT cut a tag.

#### Scenario: regen fails before it writes its outputs

- GIVEN a push to `main` whose four gates are green
- AND a `regen` job that failed before `scripts/regen-writeback.js` wrote `pending`
- WHEN the `auto-tag` condition is evaluated
- THEN `auto-tag` does not run and no tag is cut

#### Scenario: a manual run with a red gate

- GIVEN a `workflow_dispatch` run of `main` whose `verify` failed
- WHEN the `auto-tag` condition is evaluated
- THEN `auto-tag` does not run

### Requirement: Tagging and publishing act on the tested commit

`auto-tag` and `publish-web` MUST act on the commit their run tested (`github.sha`) and MUST NOT check out a re-fetched `origin/main`.
When `origin/main` has moved past the tested commit, both jobs MUST skip without tagging or publishing, leaving the newer commit to its own run.
The decision MUST be made by `scripts/release/tested-sha-guard.js`, which writes `act=true|false` to the job's outputs.

#### Scenario: another merge lands while a run is still gating

- GIVEN a run of `main` that tested commit A
- AND a later merge that moved `origin/main` to commit B
- WHEN that run reaches `auto-tag` or `publish-web`
- THEN the guard reports `act=false` and the job neither tags nor publishes
- AND the run of commit B tags and publishes B
