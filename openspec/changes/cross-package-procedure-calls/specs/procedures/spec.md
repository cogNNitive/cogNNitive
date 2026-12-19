# Delta for procedures

A `call::` could only name a Procedure of the calling document's own procedures folder, which for a shipped procedure means its own bluepriNNt package. A procedure that orchestrates work other packages ship (a master in `domaiNN` calling the `sources` procedures) had no way to name them. This change adds one qualified form, `<package>/<slug>`; a bare slug keeps its meaning. The maintainer approved the identity on 2026-12-19: the package plus the Procedure element slug, never a file name or a path-derived id, because the slug survives renaming and moving the document and a path-derived id is not unique across packages.

## ADDED Requirements

### Requirement: A call may name a Procedure another package ships
A step's `call` field MUST accept the form `<package>/<slug>`, where `<package>` is the name of an installed bluepriNNt package and `<slug>` is the `slug` of a Procedure element that package ships.
A bare `<slug>` MUST keep naming the Procedure of a document of the calling document's own procedures folder, and a `{slot}` MUST keep naming a procedure slot that a scope fills.
A `call` value ending in `.md` MUST still be reported as `CALL_NOT_A_PROCEDURE_SLUG`, whether or not it contains a `/`.
The procedures bluepriNNt that carries this rule is `V_0-14-0`.

#### Scenario: A master calls a procedure of another package
- GIVEN a step with `call:: sources/ingest-document-sources` and a domaiNN that installs the `sources` package, which ships a Procedure whose slug is `ingest-document-sources`
- WHEN the runner resolves the call
- THEN it MUST resolve to that Procedure and `procedure_start` MUST start a run of it with the step as its caller

#### Scenario: A renamed document keeps its callers
- GIVEN a step with `call:: sources/ingest-document-sources`
- WHEN the file that declares that Procedure is renamed inside the `sources` package
- THEN the call MUST still resolve to it

#### Scenario: A bare slug does not reach into another package
- GIVEN a step with `call:: ingest-document-sources` and no document of the caller's own folder declaring that slug
- WHEN the runner resolves the call
- THEN it MUST NOT resolve to the Procedure another package ships

### Requirement: A qualified call that cannot resolve says why
`validate_procedure` MUST report a `<package>/<slug>` call whose package is not installed in the domaiNN as the error `CALL_PACKAGE_NOT_INSTALLED`, and one whose package declares no such slug as the error `CALL_TARGET_NOT_FOUND`.
`procedure_start` MUST refuse the same two cases with `PROCEDURE_NOT_FOUND`, and its detail MUST name the package when the package is the cause.
`scripts/check-procedures-runnable.mjs` MUST check a shipped `<package>/<slug>` call against the packages of the blueprints tree and report an unknown package as `CALL_PACKAGE_NOT_FOUND`.

#### Scenario: An uninstalled package is named
- GIVEN a step with `call:: ghost/using-the-domain-blueprint` in a domaiNN that does not install `ghost`
- WHEN `validate_procedure` reads the document
- THEN it MUST report `CALL_PACKAGE_NOT_INSTALLED` for that step

### Requirement: The console resolves a qualified call
The console MUST resolve a `<package>/<slug>` call to the exported procedure whose origin is that bluepriNNt package and whose Procedure slug matches, in the stepper, in the Graph view and in the Tree view.
A qualified call whose package is not among the exported procedures MUST be listed as a call that names no procedure.

#### Scenario: The Calls chip offers the run
- GIVEN an exported procedure from the package `shipper` whose Procedure slug is `sub`, and a step with `call:: shipper/sub`
- WHEN the stepper renders that step
- THEN the "Calls:" chip MUST offer to run the procedure
