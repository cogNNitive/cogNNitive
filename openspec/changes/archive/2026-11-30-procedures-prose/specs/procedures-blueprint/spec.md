# Delta for procedures-blueprint

Scope: every `Procedure` header declares the short label a list shows, and the prose rules that #982 wrote into the spec are applied to the documents that already exist, so one style governs every shipped procedure.

## ADDED Requirements

### Requirement: Every Procedure Declares A Short Name

Every `Procedure` element MUST declare `short_name`, a label of two to five words and at most 60 characters, without a trailing period or colon.
`short_name` MUST be the name a list, a run header and a step that calls the procedure show for it.
Nothing MUST derive `short_name`: a schema that falls back to `title`, to the slug or to the file name for a `Procedure` without one is not conforming, and a shipped procedure without one is an authoring defect.

#### Scenario: a header without a short name

- GIVEN a procedure document whose `## NN Procedure:` header declares `slug` and `summary` but no `short_name`
- WHEN the shipped procedure documents are checked
- THEN the document is reported as a defect, and no label is derived from its `title`, its slug or its file name

#### Scenario: a short name that is a label

- GIVEN a header with `short_name:: Transcribe audio`
- WHEN the shipped procedure documents are checked
- THEN the label is accepted, and a label of one word, of six words, of more than 60 characters or ending in a period is rejected

### Requirement: The Step Body Is Written Under One Style

The body of a `Procedure` element and the body of each `Work` element MUST be written under the `Step Body Prose` rules of the procedures bluepriNNt: one mood per sentence, no positional reference, and never a contradiction of a field.
A `Procedure` body MUST carry its trigger as a sentence of its own and MUST NOT carry a labelled line such as `It starts when:`.
A body that names who performs the work MUST say it as `performed by <actor>`, resolving `<actor>` from `executor` and, when the `work-roles matrix` assigns one, from the step's Responsible role; it MUST NOT introduce a second vocabulary for the same actor and MUST NOT be a labelled line such as `Performed by:`.

#### Scenario: the header states its trigger as a sentence

- GIVEN a procedure document whose header body is `It starts when: An analysis model is loaded.`
- WHEN the shipped procedure documents are checked
- THEN the labelled line is reported, because the header states its trigger as a sentence

#### Scenario: one vocabulary for the performer

- GIVEN a `human` step whose body says `the user approves the scope`
- WHEN the body is read against the style
- THEN the phrase is reported, because the step's performer is named once, as `performed by` the actor its fields give

## MODIFIED Requirements

### Requirement: Step Body Prose Mood

The body of the `Procedure` element MUST document the procedure in the third person and state what it covers, what it does not cover and what triggers it.
The body of a `Work` step whose `executor` is `human` or `agent` MUST open with the verb the actor performs, in the imperative.
The body of a `Work` step whose `executor` is `engine` MUST describe what running its `command` establishes, and MUST NOT order a person to do it.
The body of a `step_type:: decision` step MUST state the criteria of each answer its `next` targets branch on.

#### Scenario: an engine step describes

- GIVEN a `Work` step with `executor:: engine` and a `command`
- WHEN its body is read
- THEN it states what running the command establishes, instead of instructing a person to run it

#### Scenario: a decision step states criteria

- GIVEN a `step_type:: decision` step with `next:: [@approve, @decline]`
- WHEN its body is read
- THEN it says what makes `approve` true and what makes `decline` true
