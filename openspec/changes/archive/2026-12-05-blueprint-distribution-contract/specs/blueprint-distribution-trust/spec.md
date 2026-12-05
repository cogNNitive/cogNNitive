# Delta for blueprint-distribution-trust

## ADDED Requirements

### Requirement: Distribution Has Three Explicit Trust Tiers
A distributable unit MUST belong to exactly one of three tiers, and the tier MUST determine what the installation promises about content, updates and review.
- **Core / Cognitive** units are curated by the organization, versioned, immutable per tag or commit, and installed by name from the catalog.
- **Curated third-party** units are discovered by a person of the Cognitive organization, analyzed, and admitted to the official catalog only by that decision; catalog presence is a pointer plus a content pin.
- **Uncurated third-party** units are installed by URL, with no guarantee, no update promise, and responsibility on the user.

The label "reviewed" MUST appear only for a curated unit, and MUST NOT be derived from a publisher's own declaration anywhere in a package.

#### Scenario: An uncurated unit never reads as reviewed
- GIVEN a unit installed from a URL that is absent from the catalog
- WHEN `status` reports it
- THEN the unit MUST NOT be described as reviewed or curated
- AND the disclaimer MUST be present in the output

#### Scenario: Catalog presence is the only source of the reviewed label
- GIVEN a third-party package whose own manifest claims it was reviewed
- WHEN it is installed from a URL
- THEN the claim MUST be ignored
- AND the unit MUST still be reported as uncurated

### Requirement: The Installer Always Prints The Unofficial Warning And Disclaimer
For a unit installed by URL, the installer MUST print the not-official warning and the responsibility disclaimer on every install, and MUST NOT read them from the package, its manifest or its publisher.
The publisher MUST NOT be required to publish any warning, waiver or instruction document for this purpose.

#### Scenario: The warning survives a package that omits it
- GIVEN a URL-installed package whose files contain no warning text
- WHEN the install completes
- THEN the installer MUST still have printed the not-official warning and the disclaimer
- AND the output MUST NOT depend on any string shipped inside the package

### Requirement: Superseded Requirement S13 On The Machine Contract
Requirement S13 of `odd/tasks/blueprint-package.md` — "the machine contract is the manifest served beside the landing page, and `llms.txt` may exist only if generated from the manifest" — MUST be treated as superseded by `blueprint-package-publication`.
The machine contract MUST become the predictable published tree plus `versions.json` carrying a digest, and the requirement that a publisher serve a manifest or an `llms.txt` beside a landing page MUST NOT be enforced.

#### Scenario: No publisher-side agent document is required
- GIVEN a published tree that satisfies the publication contract
- WHEN it is inspected for agent-facing documents
- THEN no per-publisher `/use` document and no `llms.txt` MUST be required
- AND the tree MUST still be installable from its URL
