# Delta for core-skills

## ADDED Requirements

### Requirement: Core Skill Names Carry The nn Prefix
Every skill the bundle distributes through `manifest/source.yaml` MUST be named `nn` or start with `nn-`, and its frontmatter `name` MUST equal its folder and its manifest entry.
A `requires` entry MUST name a distributed skill.
A distributed skill MUST NOT name a skill that is not distributed.

#### Scenario: A skill without the prefix is added
- GIVEN a manifest skill named `procedures`
- WHEN `scripts/core-skills-drift.test.js` runs
- THEN it MUST fail naming `procedures`

### Requirement: nn-procedures Owns The Procedure Runner
The `nn-procedures` skill MUST be the single owner of the Procedure Run Protocol and of procedure design.
Every other distributed skill MUST link to it and MUST NOT restate the protocol.
It MUST document the agent lane and the person lane, how to catch up on run requests and Step Requests a person filed from the console, and every shipped procedure by id.

#### Scenario: A shipped procedure no skill names
- GIVEN a core bluepriNNt that ships a procedure whose slug `nn-procedures` does not name
- WHEN `scripts/core-skills-drift.test.js` runs
- THEN it MUST fail naming the slug

### Requirement: The Domain Probe Reports A Run Radar
`domain-probe.js` MUST report `runs` with `open_count`, `paused_count`, `waiting_count`, `pending_requests`, `filed_run_requests` and one item per open or paused run.
The radar MUST be read from files and MUST NOT replace `procedure_state` as the authority on a run.

#### Scenario: A person filed a run request in the console
- GIVEN a `changes/` changeset holding a `Run Request` block that is not withdrawn
- WHEN the probe runs
- THEN `runs.filed_run_requests` MUST count it
