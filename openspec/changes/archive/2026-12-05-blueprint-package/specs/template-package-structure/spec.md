# Delta for template-package-structure

> Note (2026-12-05): the `--strip-origin` option below was not built. The publisher drops `origin` from every published archive unconditionally (`scripts/lib/blueprint-publish.js:309`), which delivers the outcome without a flag.

## ADDED Requirements

### Requirement: Package Manifest Is The Single Source Of Public Copy

A bluepriNNt package MUST declare its public identity in `blueprint.json`, which MUST carry `name`, `version`, `format_version`, `license`, `author`, `public` and `contents`, and MAY carry `origin` and `distribution_url`.

The in-package `README.md` and the landing page published later MUST both be rendered from that one manifest, and no second manifest file MAY be introduced to describe the same package.

A `--check` mode MUST re-render from the manifest and fail when the rendered bytes differ from the committed ones.

#### Scenario: Re-rendering reproduces the committed README

- GIVEN a package whose `README.md` was rendered from its `blueprint.json`
- WHEN the renderer runs again on the unmodified manifest
- THEN the output MUST be byte-identical to the committed `README.md`
- AND a hand-edited `README.md` MUST fail the check naming the file

#### Scenario: No second manifest exists

- GIVEN a packaged blueprint
- WHEN its root files are listed
- THEN exactly one manifest describing name, version, license, public copy and contents is present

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

### Requirement: Extraction Origin Never Leaves The Package

A package MUST keep the domain it was consolidated from out of every public output, while MAY recording that origin in its own manifest as `origin` with the `domain`, `blueprint_version`, `domain_commit` and `extracted_at` it was built from.

Public renderers MUST receive only a public projection of the manifest that excludes `origin`, and MUST NOT read the raw manifest, so a value under `origin` cannot reach a rendered page or README.

A `--strip-origin` option MUST remove the block from the distributed manifest without changing any rendered output.

#### Scenario: Origin is absent from every public render

- GIVEN a package whose `origin` carries a domain name and a commit
- WHEN the README and the landing are rendered
- THEN neither output contains any value from `origin`
- AND removing `origin` changes no byte of either output

#### Scenario: Stripping origin leaves the copy untouched

- GIVEN a package with a populated `origin`
- WHEN it is built with `--strip-origin`
- THEN the emitted manifest carries no `origin`
- AND the emitted `README.md` is identical to the one built without the flag

### Requirement: Package Contents Are Verifiable

`contents` MUST list every authored file the package ships, each with its package-relative `path` and a `sha256` of its bytes; `blueprint.json` and the rendered `README.md` are derived from the manifest, so they are expected without being listed.

A verifier MUST compare every listed file against its declared hash, MUST fail when a listed file is missing or differs, MUST fail when a shipped file is not listed, and MUST write nothing when it fails.

#### Scenario: A corrupted file fails before any write

- GIVEN a package whose `contents` declares three files
- WHEN one file's bytes no longer match its `sha256` and the package is installed
- THEN the install MUST abort naming that file
- AND no file MUST have been written to the destination

#### Scenario: An unlisted file fails verification

- GIVEN a package archive that contains a file absent from `contents`
- WHEN the package is verified
- THEN verification MUST fail naming the unlisted path
