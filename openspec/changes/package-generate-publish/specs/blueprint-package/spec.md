# Delta for blueprint-package

## ADDED Requirements

### Requirement: Generate Builds A Candidate Package
`skills-manager.js generate <name> --domain <domaiNN>` MUST build the package of a bluepriNNt the domaiNN owns and MUST prove it in a throwaway domaiNN before it writes anything: install, one instance of every distributed concept, and `check_domain`.
A package whose proof fails MUST write no archive and MUST keep the throwaway domaiNN for the author to inspect.
`generate --list` MUST print every file the archive would carry, one path per line, and MUST write nothing.
`publish` MUST NOT build a package: building is `generate`. There is no alias for the old `publish` behaviour.

#### Scenario: The listing equals the archive
- GIVEN an owned bluepriNNt
- WHEN `generate --list` runs and then `generate` runs
- THEN the listed paths MUST equal the archive's entries

### Requirement: Packages Ship No Samples
A package MUST NOT carry sample models. `generate` MUST NOT read the domaiNN's kNNowledge models to fill a `samples/` folder, and the throwaway proof MUST NOT validate samples.
The installer MUST treat a `samples/` entry like any other declared path, with no special case.
`scripts/build-blueprint-package.mjs` MUST NOT exist: `generate` is the only way to build a package.

#### Scenario: A domaiNN with models generates a package without them
- GIVEN an owned bluepriNNt and compact kNNowledge models written against it
- WHEN `generate` runs
- THEN the archive MUST carry no `samples/` entry and no kNNowledge model

### Requirement: Shipped Folders Are An Allow-List
A package MUST carry only `spec_NN.md`, `blueprint.json`, `README.md`, `procedures/`, `skills/` and `assets/`, plus the paths `blueprint.json` lists under `ship`.
Any other file or folder in the owned bluepriNNt folder MUST refuse the generation with `UNDECLARED_PACKAGE_PATH`, naming each path, before anything is written.

#### Scenario: An undeclared folder refuses the package
- GIVEN an owned bluepriNNt folder that holds `tests/` and a `blueprint.json` with no `ship` entry for it
- WHEN `generate` runs
- THEN it MUST fail with `UNDECLARED_PACKAGE_PATH` naming `tests/`, and MUST write nothing

### Requirement: One Output Folder Per Package
Without `--out`, `generate` MUST write into `<parent of the domaiNN>/_packages/<slug>/`, so two packages generated from sibling domaiNNs never share a folder.

#### Scenario: The default output folder is named after the package
- GIVEN an owned bluepriNNt `Shelf` in the domaiNN `<parent>/shelf_NN/`
- WHEN `generate` runs without `--out`
- THEN the archive and its `versions.json` MUST be written to `<parent>/_packages/shelf/`

### Requirement: The Version Index Names Its Package
`versions.json` MUST carry the package `name` next to its `versions`.
`generate` MUST refuse with `PACKAGE_MISMATCH` to write into a `versions.json` that names another package, and MUST write nothing.
A prior entry MUST keep the `file` it recorded; `generate` MUST NOT recompute it.
A reader resolving a published version MUST ignore an entry whose `file` does not belong to the package it reads.

#### Scenario: Two packages into one parent
- GIVEN two owned bluepriNNts in sibling domaiNNs under one parent folder
- WHEN each is generated without `--out`
- THEN there MUST be two folders under `_packages/`, each with a `versions.json` that names only its own package

#### Scenario: A foreign index is refused
- GIVEN `--out` pointing at a folder whose `versions.json` names another package
- WHEN `generate` runs
- THEN it MUST fail with `PACKAGE_MISMATCH` and leave that index unchanged
