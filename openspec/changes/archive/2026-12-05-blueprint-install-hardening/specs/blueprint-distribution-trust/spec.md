# Delta for blueprint-distribution-trust

## ADDED Requirements

### Requirement: The GitHub Token Reaches Only GitHub
The installer MUST attach the GitHub token only to https requests addressed to `api.github.com`, `raw.githubusercontent.com` or `codeload.github.com`.
The installer MUST decide the authorization header again on every redirect hop, so a redirect to any other origin MUST NOT carry the token.

#### Scenario: A third-party package address never sees the token
- GIVEN `GITHUB_TOKEN` is set and a package address on a third-party host
- WHEN `install --blueprint-url` fetches its `versions.json` and its archive
- THEN neither request MUST carry an `Authorization` header

### Requirement: A Package Address Is Https
`install --blueprint-url` MUST refuse an address whose scheme is not `https`, except plain `http` on a loopback host, before any request is made.

#### Scenario: Plain http on the network is refused
- GIVEN `install --blueprint-url http://example.test/pkg`
- WHEN the install runs
- THEN it MUST fail with `UNSUPPORTED_URL` and MUST NOT fetch anything

### Requirement: An Archive Install Never Silently Replaces Another Origin
An archive install (file, URL or digest-pinned channel) MUST refuse with `WOULD_REPLACE` to replace an installed unit whose lock record names a different `source` or `distribution_url`, or that has no lock record.
The refusal MUST be lifted only by the explicit `--replace` flag, and a re-install from the same origin MUST NOT need it.
A channel install MUST refuse with `NAME_MISMATCH` a package whose `blueprint.json` declares a name other than the one requested.

#### Scenario: A URL install over an official unit
- GIVEN `demo` installed by the catalog path
- WHEN `install --blueprint-url` serves a package named `demo` without `--replace`
- THEN the install MUST fail with `WOULD_REPLACE` and the installed unit and its lock record MUST be unchanged

### Requirement: Third-Party Channels Need The Third-Party Flag
`install --blueprint <name>` MUST resolve through a channel marked `third_party: true` only when `--third-party` is passed, and `--yes` MUST NOT stand in for it.
An install resolved through such a channel MUST print that the blueprint is not official from Cognitive.

#### Scenario: A third-party channel without the flag
- GIVEN a channel marked `third_party: true` that publishes `demo`
- WHEN `install --blueprint demo --yes` runs without `--third-party`
- THEN the install MUST fail naming `--third-party` and MUST NOT request anything from that channel

### Requirement: Archive Installs Keep The Commit Path's Contract
An archive install MUST apply `requires.engine` and `format_version` after verification and before the unit is placed, and MUST project the skills the package embeds before its provenance is recorded.
An archive install MUST install `README.md` only when `contents[]` lists it, since no other hash covers those bytes.

#### Scenario: An incompatible package from a URL
- GIVEN a package whose `blueprint.json` requires an engine the installer does not satisfy
- WHEN `install --blueprint-url` installs it
- THEN the install MUST fail naming the engine requirement and MUST write no unit and no lock record

### Requirement: Archive Reads Are Bounded
The installer MUST refuse an archive larger than 64 MiB and an archive whose entries unpack to more than 256 MiB in total, with an error that names the limit.
Directory entries in an archive MUST be skipped rather than refused, and a directory entry that traverses MUST still be refused.

#### Scenario: A zip bomb
- GIVEN an archive whose entries inflate past the unpacked limit
- WHEN it is read
- THEN reading MUST stop with an error naming the limit before the limit is exceeded in memory

### Requirement: One Rule Selects The Published Version
Every reader of a package address — `status`, the channel resolver, the consent menu and `install --blueprint-url` — MUST select the highest version whose pin verifies, whatever order `versions.json` lists entries in.
A digest-pinned install MUST install the bytes that verification hashed, and MUST NOT download the archive a second time.

#### Scenario: Newest-first versions.json
- GIVEN a `versions.json` listing `V_0-2-0` before `V_0-1-0`, both verifying
- WHEN a channel install shows its menu and installs
- THEN the menu and the install MUST both name `V_0-2-0` and the archive MUST be fetched once
