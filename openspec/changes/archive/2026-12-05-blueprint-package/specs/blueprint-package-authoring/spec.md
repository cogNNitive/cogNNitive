# Delta for blueprint-package-authoring

## ADDED Requirements

### Requirement: A Procedure Owns Packaging And A Script Performs It

The `distribution` bluepriNNt MUST ship the procedure that packages a domaiNN as an independent blueprint, and that procedure MUST carry the steps, the questions, the consent and the privacy gate.

The byte-level work — assembling the tree, hashing every file, rendering the README and writing the archive — MUST be performed by a deterministic script invoked by one step, and the procedure text MUST NOT present those steps as guaranteed by prose.

Packaging MUST complete without network access and MUST NOT require a `distribution_url`, so the package exists before any publication decision is made.

#### Scenario: Packaging needs no network and no publication

- GIVEN a domaiNN in a state ready to be packaged
- WHEN the procedure is executed with networking unavailable
- THEN the package MUST be produced
- AND the manifest MUST carry no `distribution_url`

#### Scenario: The procedure defers byte-level work to the script

- GIVEN the packaged procedure document
- WHEN its steps are read
- THEN no step claims to compute a hash, render copy or write an archive by hand
- AND each of those actions is attributed to the script

### Requirement: Samples Reuse Real Shape With Invented Content

A package's `samples/` MUST reuse the shape of two or three real elements of the source domaiNN — their concepts, fields and matrix relations — and MUST discard every value.

Samples MUST be re-filled from a theme the author chooses during the procedure, so no identifier, price, name or citation of the source domaiNN reaches the package.

The build MUST enforce the coverage the engine can actually judge: at least one element per concept, and every declared `select` option present. Conditional fields are not an engine concept — `validation.conditional_fields` is a package-local convention — so a package that declares them MUST also exercise each one, read from that declaration and never assumed.

#### Scenario: A missing select option fails the build

- GIVEN a package whose blueprint declares one `select` field with three options
- WHEN the samples exercise two of them
- THEN the build MUST fail naming the option that is missing

#### Scenario: No source value reaches the samples

- GIVEN a source domaiNN whose elements carry a client name and a price
- WHEN the samples are built
- THEN neither value MUST appear in any sample file
- AND the concepts and fields they exercised MUST still be present

### Requirement: The Package Is Self-Contained For A Consumer Without Git

A package MUST carry everything it needs to be used: its Level 2 specification, its procedures, its embedded skills, its samples and its rendered README.

A consumer MUST be able to receive the package as a single file and install it without cloning a repository, and the package MUST NOT require the source domaiNN to be present.

#### Scenario: A single file carries the whole blueprint

- GIVEN a packaged blueprint delivered as one archive
- WHEN it is inspected away from its source domaiNN
- THEN its specification, procedures, embedded skills and samples are all present
- AND no file references a path inside the source domaiNN
