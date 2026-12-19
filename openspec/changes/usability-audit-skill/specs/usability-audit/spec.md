# Delta for usability-audit

Maintainers evaluated the console and agent handoff of procedure runs by hand, in long sessions that were not repeatable (issue #1737). The core skill `nn-usability-audit` turns that simulation into a four-phase audit that any agent can run on any domaiNN without touching it.

## ADDED Requirements

### Requirement: The audit is a distributed core skill with a bilingual trigger
The `nn-usability-audit` skill MUST be listed in `manifest/source.yaml` as a core skill that requires `nn-preflight`, `nn-navigation` and `nn-procedures`, and its frontmatter description MUST name the triggers `usability audit`, `usability test`, `simulate procedure`, `simulacro`, `auditoría de usabilidad`, `handoff test` and `user-flow simulation`.

#### Scenario: The skill is distributed
- GIVEN the manifest of core skills
- WHEN the skills are listed
- THEN `nn-usability-audit` MUST be present with its `requires` and a folder `skills/nn-usability-audit/SKILL.md` whose frontmatter name matches

### Requirement: The audit runs in four ordered phases with two stopping questions
The skill MUST make the first action of an audit a listing of the procedures visible in the domaiNN in scope followed by exactly one multi-select question about which to simulate, MUST stop until the person answers, and MUST make the last action a single question asking whether to implement improvements (all, pick some, file them as an issue, not now), after which it MUST stop.
Between those two questions it MUST simulate each chosen procedure end to end and MUST report the findings, and it MUST NOT implement, file or merge anything before the last answer.

#### Scenario: The audit opens with the picker
- GIVEN a person who asks for a usability audit of their domaiNN
- WHEN the skill starts
- THEN the first thing the person sees MUST be the list of selected procedures and one question asking which to simulate, and no run MUST be started before the answer

#### Scenario: The audit closes with the decision
- GIVEN a finished simulation and its report
- WHEN the report is delivered
- THEN the last message MUST ask whether to implement all, some, file an issue or do nothing now, and no change MUST be made before the answer

### Requirement: The simulation never touches the person's domaiNN
The skill MUST run every simulated procedure on a throwaway copy of the domaiNN, MUST pass that copy as the `domain` argument of every nn-mcp call, MUST serve the copy's console over loopback HTTP and MUST drive the browser with a fresh profile and an empty home directory.
The skill MUST NOT write to the original domaiNN folder, and MUST NOT start a run, record a step or import a console there.

#### Scenario: The copy is separate from the original
- GIVEN a domaiNN folder and an output folder
- WHEN `prepare-sandbox.mjs` prepares the audit
- THEN it MUST copy the domaiNN into the output folder, create an empty home directory and leave the original folder byte-identical

#### Scenario: A copy inside the original is refused
- GIVEN an output folder located inside the domaiNN
- WHEN `prepare-sandbox.mjs` is called
- THEN it MUST refuse and MUST write nothing

### Requirement: The agent and the person are played by separate channels
The skill MUST have the agent role act only through nn-mcp (`procedure_start`, `procedure_state`, `procedure_record`, `procedure_pending`, `import_console`) and the person role act only through the real console in a real browser, and MUST NOT let either role write the other's results.
An agent step MUST be recorded with `procedure_record`, a person's step MUST be completed by clicking in the console, and the person's work MUST reach the agent only through a saved console file or a pasted changeset read by `import_console`.

#### Scenario: A person's step is never recorded by the agent
- GIVEN a run whose current step belongs to a person
- WHEN the audit plays that step
- THEN it MUST complete the step by clicking in the console and MUST NOT call `procedure_record` for that step

### Requirement: The report groups friction by kind and ties each to evidence
The report MUST list, for each simulated procedure, its friction points grouped as blockers, confusing copy, missing feedback, inconsistent naming and data-loss risks, and each point MUST carry what the person saw, what they needed, a severity, evidence naming the run id, the step and what was clicked, and one concrete suggested improvement.
A point the audit could not reproduce or could only read in code MUST be marked unverified.

#### Scenario: A finding without evidence is not reported as verified
- GIVEN a friction point seen only in the page text of a step
- WHEN the report is written
- THEN the point MUST name the run and step it was seen on, and a point with no run and step MUST be marked unverified

### Requirement: The Playwright harness adds no dependency to the repository
The harness `console-driver.mjs` MUST resolve Playwright at run time from `NN_AUDIT_PLAYWRIGHT`, the working directory or an install folder the person chose, MUST NOT add a `package.json` or a lockfile to the skill, and when Playwright cannot be resolved it MUST exit with the install recipe instead of a stack trace.

#### Scenario: Playwright is missing
- GIVEN a machine where Playwright cannot be resolved
- WHEN `console-driver.mjs` starts
- THEN it MUST exit non-zero and print the commands that install Playwright and Chromium into a folder outside the domaiNN
