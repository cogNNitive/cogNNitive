# Delta for template-package-structure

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
