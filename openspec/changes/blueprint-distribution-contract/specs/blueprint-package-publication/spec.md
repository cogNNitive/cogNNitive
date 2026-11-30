# Delta for blueprint-package-publication

## ADDED Requirements

### Requirement: The Published Tree Is A Predictable Machine Contract
A publisher that intends to be curated MUST serve a directory whose structure is fixed as follows:

```
<base>/versions.json    { "versions": [ { "version": "V_0-3-0", "file": "<name>_V_0-3-0.zip", "digest": "sha256:<hex>" } ] }
<base>/<file>.zip       the blueprint package
<base>/index.html       human landing page, OPTIONAL
```

The structure MUST be sufficient to locate and verify every published package without reading prose, and MUST NOT require a per-publisher `/use` document or an obligatorily `llms.txt`.
The absence of publisher-authored agent instructions MUST NOT break installation, because the package structure is predictable and validatable and the instructions belong to the installer.

#### Scenario: An agent resolves the package from the tree alone
- GIVEN a base URL that serves `versions.json` and the archive it names
- WHEN an agent reads only those files
- THEN it MUST determine the published version, the archive name and the expected digest
- AND no other publisher-authored document MUST be needed

#### Scenario: The landing page is optional
- GIVEN a base URL that serves `versions.json` and the archive but no `index.html`
- WHEN it is installed
- THEN the install MUST succeed
- AND the missing landing page MUST NOT be reported as an error

### Requirement: The Pin Is A Content Digest, Not A Commit
A curated catalog entry MUST pin the package by `sha256` of the published archive, expressed as `digest` with the form `sha256:<hex>`.
The 40-hex commit pin MUST NOT be a prerequisite for a third-party package, because it forces Git and would prevent a publisher on a static host from ever being curated.
A package that declares no `digest` MUST NOT be admitted to the curated catalog, while installing that same package by URL MUST remain possible.
When a `versions.json` entry carries a 40-hex `commit`, the existing commit verification path MUST keep applying unchanged.

#### Scenario: A package without a digest cannot be curated
- GIVEN a third-party package whose published `versions.json` entry carries no `digest`
- WHEN it is proposed for the curated catalog
- THEN the admission MUST be refused naming the missing digest
- AND installing it by URL MUST still be available

#### Scenario: A commit-carrying entry follows the existing path
- GIVEN a `versions.json` entry that carries a 40-hex `commit`
- WHEN the client resolves it
- THEN the existing commit-verification behaviour MUST apply unchanged
- AND no digest MUST be required in addition

### Requirement: Installation From URL Verifies The Digest Before Writing
`install <url>` MUST treat `<url>` as a base, fetch `<base>/versions.json`, choose the highest published version, download the `file` it names, compute its `sha256` and compare it with the declared `digest`.
When the digest does not match, the install MUST write nothing and MUST name the file that failed.
When the digest matches, the install MUST record `installed from URL` as the unit's status, must mark the unit as not official, and MUST record that it has no update source.

#### Scenario: A digest mismatch writes nothing
- GIVEN a published archive whose bytes do not match its declared digest
- WHEN it is installed from its URL
- THEN no file MUST be written to the destination
- AND the failure MUST name the file whose digest did not match

#### Scenario: A verified install reports a URL status
- GIVEN a published archive whose bytes match its declared digest
- WHEN it is installed from its URL
- THEN the unit MUST be recorded with status `installed from URL`
- AND the record MUST state that the unit is not official and has no update source

### Requirement: The Origin URL Is The Identity Of An Installed Unit
The origin URL MUST be the identity of a unit installed from a URL, and the package name MUST be a label only.
The local registry MUST index installed units by origin rather than by name, so two publishers that use the same name MUST NOT overwrite or shadow each other.

#### Scenario: Two publishers share a name without colliding
- GIVEN two packages published under different base URLs that both declare the name `reporting`
- WHEN both are installed
- THEN both MUST remain installed and addressable
- AND neither MUST have replaced the other's files or record
