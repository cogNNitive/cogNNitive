# Delta for blueprint-version-status

## ADDED Requirements

### Requirement: Archive Installs Record Their Origin
A digest-pinned channel install MUST record `source: channel`, the unit address as `distribution_url`, and the archive's `sha256` as `archive_digest`.
A URL install MUST record `source: url` and the package address as `distribution_url`, and `status` MUST still label it `installed from URL, unofficial, no update source` without fetching anything.
A lock record whose `source` is `url` or `file` MUST classify as third-party, and a legacy record with a `source` and no `distribution_url` MUST link to no model.

#### Scenario: A channel install's lock record
- GIVEN `install --blueprint demo` resolved through a digest-pinned channel
- WHEN the install completes
- THEN the lock record for `demo` MUST carry `source: channel`, the unit address and the archive digest

### Requirement: Status Does Not Re-Download A Verified Archive
`status` MUST treat a digest-pinned entry whose `digest` equals the lock's `archive_digest` as verified without downloading its archive.

#### Scenario: Status of a current channel unit
- GIVEN a unit installed from a digest-pinned channel whose `versions.json` still lists the installed digest
- WHEN `status` runs
- THEN it MUST report `current` and MUST NOT request the archive
