# Delta for blueprint-resolution

## ADDED Requirements

### Requirement: Domain Resolution Reads Only The DomaiNN
Resolving a bluepriNNt for a model of a domaiNN MUST read only that domaiNN: the flat folder `specs/bluepriNNts/<name>/` and the ancestor specs under `specs/`.
It MUST NOT read the global store, a skills store, a temporary cache, the network, or the canonical registry embedded in `nn-mcp`.
A `parent_spec` URL MUST identify the bluepriNNt and its version, and MUST NOT be fetched.
A model whose bluepriNNt the domaiNN does not carry MUST fail with `BLUEPRINT_NOT_HYDRATED`, and the message MUST name the `hydrate_blueprint` call that fixes it.
A versioned folder `specs/bluepriNNts/<name>/V_x-y-z/` MUST NOT be read: a domaiNN carries one version of each bluepriNNt.

#### Scenario: A domaiNN resolves with no global store and no network
- GIVEN a domaiNN whose models use only bluepriNNts present under its `specs/bluepriNNts/`
- AND the global store is absent and the network is unavailable
- WHEN `check_domain` runs
- THEN every model MUST resolve, and no resolution diagnostic MUST be reported

#### Scenario: A domaiNN that relies on the global store
- GIVEN a model whose bluepriNNt exists in the global store but not in the domaiNN
- WHEN the model is validated
- THEN validation MUST fail with `BLUEPRINT_NOT_HYDRATED`, and MUST NOT read the global store copy

### Requirement: Hydration Writes The Flat Layout And A Lock Entry
`hydrate_blueprint` MUST copy the installed package from the global store into `specs/bluepriNNts/<name>/`, with `spec_NN.md` at the top of that folder.
It MUST record the copy in the domaiNN lock `specs/bluepriNNts/.blueprint-lock.json`, with the version, tag, commit or archive digest, distribution URL, source and per-file digests of the installed unit.
Hydrating the version the domaiNN already carries MUST change nothing.
Hydrating a newer installed version MUST replace the folder and the lock entry.
Hydrating over a copy whose files differ from its lock digests MUST be refused, and the refusal MUST list the changed files.
Hydrating a bluepriNNt the domaiNN owns (a folder with no lock entry) MUST be refused with `NOT_INSTALLED_COPY`, because it would overwrite authored work.
A bluepriNNt that is not installed in the global store MUST be refused with `BLUEPRINT_NOT_INSTALLED`, naming the `skills-manager.js install` command; hydration MUST NOT download anything.
Hydration MUST write under `specs/` the meta-spec chain the bluepriNNt pins (`iNNfo_V_x-y-z`, then `defiNNition_V_x-y-z`) that the domaiNN does not carry yet, from the cogNNitive installation, and MUST keep a meta-spec file the domaiNN already carries.
When a pinned meta-spec is neither in the domaiNN nor in the installation, hydration MUST be refused with `ANCESTOR_NOT_AVAILABLE` before writing anything.

#### Scenario: Hydration carries the pinned meta-specs
- GIVEN an installed bluepriNNt whose `parent_spec` pins `iNNfo_V_0-6-0`, and a domaiNN without that file
- WHEN it is hydrated
- THEN `specs/iNNfo_V_0-6-0_NN.md` and `specs/defiNNition_V_0-1-0_NN.md` MUST exist in the domaiNN

#### Scenario: Hydrate then fork
- GIVEN an installed bluepriNNt hydrated into a domaiNN
- WHEN the author forks it under a new name
- THEN the fork MUST be owned (no lock entry), and the hydrated copy MUST keep its lock entry

#### Scenario: Publishing a hydrated copy
- GIVEN a hydrated bluepriNNt with a domaiNN lock entry
- WHEN the author publishes it
- THEN publishing MUST be refused with `NOT_OWNED`

#### Scenario: A modified hydrated copy
- GIVEN a hydrated copy whose `spec_NN.md` was edited after hydration
- WHEN a newer version is hydrated
- THEN hydration MUST be refused and MUST name `spec_NN.md` as changed

### Requirement: A New DomaiNN Carries Its Core BluepriNNts
`init_domain` MUST hydrate the core bluepriNNts `domaiNN`, `changes`, `sources`, `sidecar`, `artifacts`, `procedures`, `executions` and `blank` from the global store, each with a domaiNN lock entry.
When a core bluepriNNt is not installed in the global store, `init_domain` MUST refuse before writing anything, and MUST name the `skills-manager.js install` command.

#### Scenario: A new domaiNN works offline
- GIVEN a machine with the cogNNitive installation
- WHEN `init_domain` creates a domaiNN and the global store is then renamed away and the network disabled
- THEN `check_domain` MUST report no resolution diagnostic, and `procedure_start` MUST succeed

### Requirement: Adding A Model Hydrates Its BluepriNNt
When a changeset adds a model whose bluepriNNt the domaiNN does not carry, applying it MUST hydrate that bluepriNNt from the global store first, and the applied change MUST record the hydration.
When that bluepriNNt is not installed in the global store, the changeset MUST be refused with `BLUEPRINT_NOT_INSTALLED`, naming the install command, and nothing MUST be written.

#### Scenario: Adding the first model of an installed bluepriNNt
- GIVEN an installed bluepriNNt the domaiNN does not carry
- WHEN a changeset adds a model of it
- THEN the bluepriNNt MUST be hydrated with a lock entry, and the model MUST be written

### Requirement: Procedure Runs Use The Local Executions BluepriNNt
`procedure_start` MUST use the `executions` bluepriNNt the domaiNN carries, and MUST NOT fall back to a URL.
When the domaiNN does not carry it, `procedure_start` MUST fail with `EXECUTIONS_NOT_INSTALLED` and name the `hydrate_blueprint` call.

#### Scenario: A domaiNN without the executions bluepriNNt
- GIVEN a domaiNN that does not carry `specs/bluepriNNts/executions/`
- WHEN `procedure_start` runs
- THEN it MUST fail with `EXECUTIONS_NOT_INSTALLED` and MUST NOT read any URL

### Requirement: Domain Checks Report Hydration State
`check_domain` MUST report `BLUEPRINT_NOT_HYDRATED` as an error for every bluepriNNt a model uses that the domaiNN does not carry.
`check_domain` MUST report `BLUEPRINT_UPDATE_AVAILABLE` as information when the global store holds a newer version of a hydrated bluepriNNt.
A copy with no lock entry MUST be treated as owned, never as a missing or broken hydration.

#### Scenario: A hydrated copy behind the global store
- GIVEN a domaiNN that carries `coNNtent` V_0-37-6 with a lock entry, and the global store holds V_0-37-7
- WHEN `check_domain` runs
- THEN it MUST report `BLUEPRINT_UPDATE_AVAILABLE` for `coNNtent` as information, and MUST NOT report an error for it
