# Delta for blueprint-version-status

## MODIFIED Requirements

### Requirement: Archive Installs Record Their Origin
A digest-pinned channel install MUST record `source: channel`, the unit address as `distribution_url`, and the archive's `sha256` as `archive_digest`.
A URL install MUST record `source: url`, the package address as `distribution_url` and the archive's `sha256` as `archive_digest`, and that address MUST be its update source: `status` MUST report `current`, `update-available` or `unreachable` from `<distribution_url>/versions.json`, and MUST keep labelling the unit `(installed from URL, unofficial)`.
A file install MUST record `source: file`, MUST have no update source, and `status` MUST label it `installed from file, no update source` without fetching anything.
A lock record whose `source` is `url` or `file` MUST classify as third-party, and a legacy record with a `source` and no `distribution_url` MUST link to no model.

#### Scenario: A URL install whose URL still publishes the installed digest
- GIVEN a unit installed with `install --blueprint-url <url>` and `<url>/versions.json` still lists the installed archive digest
- WHEN `status` runs
- THEN it MUST report `current (installed from URL, unofficial)` and MUST NOT request the archive

#### Scenario: A URL install whose URL publishes other bytes
- GIVEN a unit installed from `<url>` and `<url>/versions.json` now lists another digest, under a newer version or the installed one
- WHEN `status` runs
- THEN it MUST report `update-available`, and `update --blueprint <name>` MUST re-fetch `<url>`, verify the digest and replace the unit

#### Scenario: A URL install whose URL cannot be read
- GIVEN a unit installed from `<url>` and `<url>/versions.json` cannot be fetched
- WHEN `status` runs
- THEN it MUST report `unreachable`, never `current`
