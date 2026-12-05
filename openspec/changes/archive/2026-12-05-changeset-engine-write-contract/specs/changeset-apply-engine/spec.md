# Delta for changeset-apply-engine

Scope: the engine that writes a changeset makes two promises it did not keep. An `add_element` whose explicit slug already identifies an element of the same concept fills that element instead of appending a suffixed duplicate, and a partial apply reports every change it dropped. The recorded document, the seal and the applied-change facts are unchanged.

## MODIFIED Requirements

### Requirement: An explicit slug addresses an existing element

An `add_element` whose explicit `slug` already identifies an element of the same concept in the target model MUST fill that element with its initial fields and MUST NOT append a second element under a `-N` suffixed slug.

#### Scenario: The seeded root is filled, not duplicated

- GIVEN a model whose root element already carries the slug `ciencia-60`
- WHEN an `add_element` for the same concept carries `slug:: ciencia-60` and its initial fields
- THEN exactly one element carries the slug `ciencia-60`
- AND that element holds the initial fields of the change
- AND no element carries the slug `ciencia-60-1`

#### Scenario: A distributed concept keeps one root

- GIVEN a distributed-concept instance model that already holds its root element
- WHEN an `add_element` of the same concept addresses that root by its slug
- THEN the model holds exactly one element of that concept
- AND the domain layout reports no `DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL` or `MIXED_INSTANCE_MODEL` finding

### Requirement: A duplicate slug is refused, never silently renamed

An `add_element` whose explicit slug belongs to an element of another concept, or whose derived slug repeats an element of the same concept without naming it, MUST be refused with a diagnostic that names the slug and MUST NOT be auto-suffixed into a second element.

#### Scenario: A name-derived duplicate is refused

- GIVEN a model that already holds a `Work` element named `Triage`
- WHEN an `add_element` adds another `Work` named `Triage` without an explicit slug
- THEN the change fails with a slug diagnostic
- AND no element named `Triage-1` is written

### Requirement: A partial apply reports every dropped change

An apply that persists some changes and drops others MUST return `status: partially_applied` with one `errors` entry per dropped change, each carrying the change target and the conflict code, and MUST NOT return an empty `errors` list.

#### Scenario: A precondition failure is reported

- GIVEN a changeset with one change that applies and one whose `from` precondition cannot hold
- WHEN the changeset is applied
- THEN the result carries `appliedCount` 1 and `conflictedCount` 1
- AND `errors` holds one entry whose code is `PRECONDITION_FAILED`
- AND that entry names the target of the dropped change
