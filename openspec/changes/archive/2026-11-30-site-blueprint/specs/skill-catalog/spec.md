# Delta for skill-catalog

`nn-site-generator` stops being a skills-channel entry and becomes the embedded skill of a new Level-2 blueprint, `site`. This is a distribution-contract change, not a file move: the skills channel no longer carries the name, so anything that pinned `skills/nn-site-generator` is no longer tracked by `skills-manager status`, while the installed directory keeps its path and its files.

## ADDED Requirements

### Requirement: The site blueprint packages the UI skill

The manifest MUST declare a `site` blueprint under `blueprints:` and MUST NOT declare `nn-site-generator` under `skills:`.

The blueprint folder MUST ship `skills/nn-site-generator/` byte-identical to the copy the skills channel distributed, MUST ship `procedures/usage_procedures_NN.md`, and MUST publish a `blueprint.json` whose `version` agrees with the `blueprint_version` in `spec_NN.md`.

The generated catalog MUST list `site` with `embedded_skills` containing `nn-site-generator`, and the inventory guard MUST count the new totals rather than the previous ones.

#### Scenario: The generator resolves through the blueprint channel

- GIVEN the manifest after this change
- WHEN a consumer installs the `site` blueprint
- THEN `site/skills/nn-site-generator/` is projected into the consumer's skills directory
- AND the recorded state entry carries `source_blueprint: site`
- AND no skills-channel entry for the name exists to conflict with it

#### Scenario: The blueprint's counters move with it

- GIVEN `manifest/source.yaml` declares the blueprint
- WHEN the inventory guard runs against the repository
- THEN the Core blueprint count includes `site`
- AND the published-blueprint count includes the `site` catalog entry
- AND `catalog.json` is reproduced by its generator rather than edited by hand

## MODIFIED Requirements

### Requirement: The released skills key ships the merged skill and no longer ships the removed one

The `skills` release key MUST NOT publish `nn-site-generator`, because the skill ships inside the `site` blueprint package instead.

The `blueprints` release key MUST publish `site` together with its `skills/nn-site-generator/`, `presets/`, `demo/` and `procedures/` folders.

A consumer that installs skills only MUST NOT receive the UI skill from any channel after this change, and MUST receive it by installing the `site` blueprint.

#### Scenario: The skills channel no longer offers the UI skill

- GIVEN the release that follows this change
- WHEN the skills tree is published to the distribution repository
- THEN `skills/nn-site-generator/` does not exist there
- AND `iNNfo/specs/bluepriNNts/site/skills/nn-site-generator/` does

## ADDED Requirements

### Requirement: An existing skills-channel installation is re-pinned, not migrated

A consumer that already installed `nn-site-generator` from the skills channel MUST keep its existing directory, its path and its files; this change MUST NOT delete, move or rewrite them.

That installation MUST be re-pinned to `source_blueprint: site` when the `site` blueprint is installed, and MUST NOT be re-pinned by any other action.

Until that install happens, the skills channel MUST NOT report the name at all: `skills-manager status` MUST NOT list it as `up-to-date`, `outdated`, `untracked`, `dir-missing` or `modified locally`, because the status table is driven by the manifest's skill list and the name has left it.

This change therefore MUST NOT claim an automatic update path: the frozen copy is the expected outcome for a consumer who installs skills only, and the delta MUST NOT introduce a skill-orphan report that blueprints already have and skills do not.

#### Scenario: A pinned installation outlives its channel entry

- GIVEN a machine whose state records `nn-site-generator` from the skills channel
- WHEN `skills-manager status` runs after this change and before the `site` blueprint is installed
- THEN the table shows no row for the name
- AND the directory and its files remain on disk untouched
- AND the copy keeps the version it was last installed at

#### Scenario: Installing the blueprint adopts the existing directory

- GIVEN that same machine installs the `site` blueprint
- WHEN the blueprint projects its embedded skill
- THEN the state entry for the name records `source_blueprint: site` and the blueprint's commit
- AND subsequent updates of the blueprint keep the entry current
