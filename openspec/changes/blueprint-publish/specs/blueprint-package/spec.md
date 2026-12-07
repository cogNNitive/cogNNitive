# Delta for blueprint-package

## ADDED Requirements

### Requirement: Publish Delivers A Generated Candidate
`skills-manager.js publish <name> --domain <domaiNN>` MUST deliver the candidate that `generate` wrote (the archive and the `versions.json` of its output folder) and MUST NOT build, rebuild, repack or alter an archive: the bytes it delivers are the bytes whose digest `generate` recorded.
`publish` MUST refuse with `NO_CANDIDATE` when the output folder holds no archive for the version `blueprint.json` declares, and MUST write nothing.
Before it writes or contacts anything, `publish` MUST verify that the archive's sha256 equals the digest of its entry in the candidate's `versions.json`.

#### Scenario: Nothing was generated
- GIVEN an owned bluepriNNt whose output folder holds no archive for its declared version
- WHEN `publish` runs
- THEN it MUST fail with `NO_CANDIDATE` and write nothing locally or remotely

#### Scenario: The archive changed after generation
- GIVEN a candidate whose archive no longer matches the digest in its `versions.json`
- WHEN `publish` runs
- THEN it MUST fail with `DIGEST_MISMATCH` and write nothing

### Requirement: Publish Needs A Recorded Passing Gate
`publish` MUST read the packaging procedure's evidence before any write: a run of `package-domain-as-blueprint` for the same bluepriNNt under the domaiNN's `executions/` that is `completed`, whose `package-report` artifact carries the digest of the candidate archive, and which recorded a passing showcase check.
When no such run exists, or its digest differs from the candidate's, `publish` MUST refuse with `GATE_NOT_PASSED` naming what is missing, and MUST write nothing and contact no remote.
`publish` MUST NOT accept a flag that skips, forces or fakes the gate.

#### Scenario: No run recorded
- GIVEN a candidate and a domaiNN with no completed run of the procedure for it
- WHEN `publish` runs for the curated target
- THEN it MUST fail with `GATE_NOT_PASSED` and MUST NOT create a branch, a commit or a pull request

#### Scenario: The run covers another build
- GIVEN a completed run whose `package-report` digest differs from the candidate archive digest
- WHEN `publish` runs
- THEN it MUST fail with `GATE_NOT_PASSED`

### Requirement: Curated Publish Opens A Pull Request
`publish --to curated` MUST work on a fresh clone of `cogNNitive/cogNNitive_blueprints` made by `gh`, create the branch `publish/<slug>-<version>` from the repository's `main`, make exactly one commit and open a pull request to `main` with `gh pr create`.
The commit MUST contain: the archive `<name>/<file>`, `<name>/versions.json` with the new entry (`version`, `file`, `digest`) appended and every prior entry unchanged, and the tree extracted from the archive into `<name>/` replacing the stale files. `publish` MUST NOT edit `catalog.json`: the latest version and digest live only in `<name>/versions.json`, and curated membership is maintained by hand.
The extracted tree carries the landing source: the `blueprint.json` public copy that the repository's pages workflow renders into the landing and `use.md`. `publish` MUST NOT render or commit HTML landings.
`publish` MUST NOT push to `main`, MUST NOT merge the pull request and MUST NOT enable auto-merge.
Before it pushes, `publish` MUST run the repository gate (`verifyRepo` of `scripts/lib/blueprint-repo-check.js`) on the prepared branch and MUST refuse, pushing nothing, when it reports any violation.
It MUST print the pull request URL.

#### Scenario: A new version is delivered as a pull request
- GIVEN a candidate for version V_0-37-8 with a passing gate and an index that lists up to V_0-37-7
- WHEN `publish --to curated` runs
- THEN the pull request MUST add `<name>/<file>`, one new `versions.json` entry and the refreshed `<name>/` tree, `catalog.json` MUST be unchanged, and `main` MUST be untouched

#### Scenario: The repository gate fails
- GIVEN a prepared branch on which `verifyRepo` reports a violation
- WHEN `publish` runs
- THEN it MUST fail without pushing and MUST print each violation

### Requirement: Publish Never Rewrites A Published Version
`publish` MUST refuse with `VERSION_EXISTS` when the target index already lists the version, whether the bytes are identical or not, and MUST leave every prior entry's `file` and `digest` untouched.
`publish` MUST refuse with `PACKAGE_MISMATCH` when the target `versions.json` names another package, and MUST leave that index unchanged.

#### Scenario: The version is already published
- GIVEN a curated index that lists V_0-37-8
- WHEN `publish --to curated` runs for V_0-37-8
- THEN it MUST fail with `VERSION_EXISTS` and open no pull request

#### Scenario: A foreign index is refused
- GIVEN a curated folder `<name>/` whose `versions.json` names another package
- WHEN `publish` runs
- THEN it MUST fail with `PACKAGE_MISMATCH` and push nothing

### Requirement: Publish Fails Closed Without gh
`publish --to curated` MUST fail with `GH_UNAVAILABLE` when `gh` is not installed or not authenticated, before it clones, writes or pushes anything.
A second run for a version whose pull request is still open MUST report that pull request and exit successfully without creating another branch or pull request.

#### Scenario: gh is not authenticated
- GIVEN `gh auth status` fails
- WHEN `publish --to curated` runs
- THEN it MUST fail with `GH_UNAVAILABLE` and create no clone, branch or commit

#### Scenario: The run is repeated while the pull request is open
- GIVEN a pull request for `publish/<slug>-<version>` that is open
- WHEN `publish --to curated` runs again
- THEN it MUST print that pull request and MUST NOT create a second branch or pull request

### Requirement: Third-Party Publish Writes Nothing Remote
`publish --to third-party` MUST NOT run `gh`, MUST NOT contact any host and MUST NOT write outside the candidate's output folder.
It MUST print the files to upload, `<file>` and `versions.json`, one path per line, and, when `--address <base-url>` is given, the package address that `install --blueprint-url` accepts: `<base-url>` itself, under which `versions.json` and the archive resolve.
Without `--address` it MUST print the upload list and state that the address depends on where the author hosts the folder.
It MUST print the same notice `install --blueprint-url` shows for a package that is not official.

#### Scenario: The author prints the upload list
- GIVEN a candidate with a passing gate and `--address https://example.test/shelf`
- WHEN `publish --to third-party` runs
- THEN it MUST print `shelf_V_1-0-0.zip` and `versions.json` as the files to upload and `https://example.test/shelf` as the package address, and write nothing else

### Requirement: Dry Run Writes Nothing
(Proposal.) `publish --dry-run` MUST print the commit contents and the pull request title it would produce, MUST apply every refusal above that can be decided locally, and MUST NOT clone, push or call `gh pr create`.

#### Scenario: A dry run changes nothing
- GIVEN a candidate with a passing gate
- WHEN `publish --to curated --dry-run` runs
- THEN no branch, commit or pull request exists afterwards
