# Delta for blueprint-package-resolution

## ADDED Requirements

### Requirement: The Installer Resolves Declared Dependencies As Their Own Units

After an install places a package that declares `dependencies`, the installer MUST resolve each declared dependency to an installed unit of its own, by name and version range, and MUST record that unit in the blueprint lock like any other install.

An installed unit MUST NOT satisfy a dependency. The installer MUST compare the declaring package's range against the version the lock records for the dependency, MUST install the dependency when the lock has no entry for it, and MUST accept an already installed dependency whose version satisfies the range without reinstalling it.

A dependency that is installed but whose version does not satisfy the range MUST fail the install naming the dependency, its installed version and the range, and MUST NOT replace the installed unit without an explicit `--force`.

The installer MUST refuse a dependency graph that repeats a name along the chain that reached it, naming the cycle, before it writes anything.

A range written `^V_x-y-z` MUST accept any `V_x-<minor>-<patch>` whose minor is at least `y`, and a range written `~V_x-y-z` MUST accept only `V_x-<minor>-<patch>` whose minor equals `y` and whose patch is at least `z`. A plain `V_x-y-z` accepts that version and nothing else.

Within one minor, `^` and `~` MUST both treat `z` as a floor: the patch MUST be at least `z`.

#### Scenario: A package installs the dependency it declares

- GIVEN a package that declares `{ "name": "sales", "version": "^V_0-3-0" }` and `sales` is not installed
- WHEN the package is installed
- THEN `sales` MUST be installed as its own unit
- AND the lock MUST carry an entry for `sales`
- AND the declaring package's tree MUST NOT contain `sales`

#### Scenario: An installed dependency that satisfies the range is left alone

- GIVEN `sales` installed at `V_0-4-1` and a package declaring `^V_0-3-0`
- WHEN the package is installed
- THEN the installer MUST NOT reinstall `sales`
- AND the recorded entry for `sales` MUST keep its version and digests

#### Scenario: An installed dependency outside the range fails naming it

- GIVEN `sales` installed at `V_0-2-0` and a package declaring `^V_0-3-0`
- WHEN the package is installed without `--force`
- THEN the install MUST fail naming `sales`, `V_0-2-0` and `^V_0-3-0`
- AND the installed `sales` MUST keep its files and its lock entry

#### Scenario: A dependency cycle is refused before any write

- GIVEN `a` declares `b` and `b` declares `a`
- WHEN `a` is installed
- THEN the install MUST fail naming the cycle `a`, `b`, `a`
- AND neither unit's lock entry MUST be rewritten

#### Scenario: A tilde range stays on its minor

- GIVEN a dependency declaring `~V_0-3-1`
- WHEN it is compared against `V_0-3-1` and against `V_0-4-0`
- THEN `V_0-3-1` MUST satisfy the range
- AND `V_0-4-0` MUST NOT satisfy the range

## MODIFIED Requirements

### Requirement: A Package Declares The Blueprints It Needs

A package MUST be able to declare the bluepriNNt packages it needs as `dependencies` in `blueprint.json`, an array whose entries each carry `name` and `version`, where `name` is the name of a bluepriNNt package and `version` is the version range of that package the declaring package accepts, and the installer MUST resolve each declared dependency through the existing lock rather than copy it into the package tree.

A manifest that declares no `dependencies` MUST stay valid, so adding this field cannot reject a package that predates it.

Each dependency `name` MUST be non-empty and MUST follow the same shape as the manifest `name`; each `version` MUST be non-empty and MUST be a plain `V_x-y-z` token or that token prefixed by `^` or `~`, and any other value MUST be rejected with a message naming the offending entry.

A package MUST NOT declare itself as a dependency and MUST NOT declare the same dependency name twice, and a manifest that does so MUST be rejected with a message naming the offending entry.

#### Scenario: A package declares a dependency it needs

- GIVEN a manifest whose `dependencies` is `[{ "name": "blueprint-x", "version": "^V_0-3-0" }]`
- WHEN the manifest is validated
- THEN it MUST be accepted
- AND the declared dependency MUST remain readable as a name and a version range

#### Scenario: A manifest that declares no dependencies stays valid

- GIVEN a manifest that predates this field and carries name, version and format_version only
- WHEN it is validated
- THEN it MUST be accepted exactly as before
- AND no error about `dependencies` MUST be reported

#### Scenario: A declared dependency is resolved through the lock, not copied

- GIVEN a package that declares a dependency on another package
- WHEN its manifest is validated
- THEN the validator MUST judge the declaration only
- AND resolving that dependency to installed bytes MUST be the installer's job, by name and version range, so a declared dependency is installed as its own unit and is never satisfied by a copy inside the declaring package
