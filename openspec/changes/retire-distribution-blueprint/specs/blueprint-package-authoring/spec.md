# Delta for blueprint-package-authoring

## MODIFIED Requirements

### Requirement: A Procedure Owns Packaging And A Script Performs It

The engine skill `skills/nn-blueprint-package/` MUST ship the procedure (`procedures/package_domain_as_blueprint_procedures_NN.md`) that packages and publishes an owned bluepriNNt from a domaiNN, and that procedure MUST carry the steps, the questions, the consent and the privacy gate.

The byte-level work — assembling the tree, hashing every file, rendering the README, writing the archive, verifying it in a throwaway domaiNN and updating `versions.json` — MUST be performed directly by the engine through `skills-manager.js publish` (`scripts/lib/blueprint-package.js` and `scripts/lib/blueprint-publish.js`), and no vendored `build-package.cjs` copy MUST live inside any bluepriNNt or skill.

Packaging MUST complete without network access and MUST NOT require a `distribution_url`, so the package exists before any publication decision is made.

#### Scenario: Engine skill owns the packaging procedure without vendoring

- GIVEN the repository tree
- WHEN `skills/nn-blueprint-package/` is inspected
- THEN `SKILL.md` and `procedures/package_domain_as_blueprint_procedures_NN.md` MUST exist
- AND no vendored `scripts/build-package.cjs` copy MUST exist under `skills/nn-blueprint-package/` or `iNNfo/specs/bluepriNNts/`

#### Scenario: Packaging runs directly through skills-manager publish

- GIVEN an owned bluepriNNt under `<domain>/specs/bluepriNNts/<name>/` with no `.blueprint-lock.json` entry
- WHEN `skills-manager.js publish <name> --domain <dir>` is executed
- THEN the engine MUST verify the package in a throwaway domaiNN and write `<slug>_<version>.zip` and `versions.json`

## REMOVED Requirements

### Requirement: Distribution Blueprint And Package Concept

The `iNNfo/specs/bluepriNNts/distribution/` bluepriNNt, its `Package` concept, its Northwind sample, its `manifest/source.yaml` entry, and `scripts/build-package-primitives.mjs` MUST NOT exist in the repository; package metadata MUST live exclusively in each bluepriNNt's own `blueprint.json`.

#### Scenario: Distribution blueprint is retired

- GIVEN the repository tree and `manifest/source.yaml`
- WHEN the published bluepriNNts and inventory are checked
- THEN `iNNfo/specs/bluepriNNts/distribution/` MUST NOT exist
- AND `manifest/source.yaml` MUST NOT declare `distribution`
