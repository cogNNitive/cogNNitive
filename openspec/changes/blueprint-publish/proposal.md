# Proposal: blueprint publish command

Issue: cogNNitive#1365, section 1 (plan step A6). This change is the delta spec only; no implementation.

## Why

`skills-manager.js generate` builds and proves a candidate package, and `package-generate-publish` already states that `publish` MUST NOT build one. Delivering that candidate is still manual: cogNNitive_blueprints PR #13 (coNNtent V_0-37-8) copied the zip, appended the `versions.json` entry, refreshed the extracted `coNNtent/` tree, edited `catalog.json` and ran `scripts/blueprint-repo-verify.mjs` by hand. A third-party author gets no help at all computing the package address.

## What

A new `skills-manager.js publish <name>` that takes the output of `generate` and delivers it:

- curated target: branch, one commit (archive, appended `versions.json` entry, refreshed extracted tree, `catalog.json` entry) and `gh pr create` to `cogNNitive/cogNNitive_blueprints`. Never a push to `main`, never a merge.
- third-party target: writes nothing remote; prints the files to upload and the package address that `install --blueprint-url` accepts.
- refuses without a recorded passing procedure gate, refuses an existing version, refuses a foreign index (`PACKAGE_MISMATCH`).

Landings and `use.md` are generated at deploy by the curated repo's pages workflow, so the "landing source" `publish` carries is the package's own `blueprint.json` public copy (inside the archive and the extracted tree), not HTML.

## Out of scope

- Building or proving a package (`generate`).
- The showcase-check step of the packaging procedure (workstream C); this change only consumes its recorded result.
- Merging the PR, watching its checks, releasing, or pushing to any branch of a repository the author does not own.
- Hosting for third parties: they upload the printed files themselves.

## Open questions

Each point below is inferred, not quoted from the issue or the plan, and needs maintainer sign-off.

1. (assumption) Command shape: `publish <name> --domain <dir> [--out <dir>] --to curated|third-party [--address <base-url>]`, reading the candidate from the same default folder `generate` writes (`<parent of the domaiNN>/_packages/<slug>/`). Alternative: `--to` defaults to curated.
2. (assumption) "The procedure's gate" is a completed run of the `package-domain-as-blueprint` procedure under the domaiNN's `executions/` whose `package-report` artifact digest equals the candidate archive digest and which recorded a passing showcase check. The showcase-check step does not exist in the procedure yet (workstream C); until it ships, `publish` cannot pass the gate. Is that the intended coupling, or should the gate be a separate recorded artifact?
3. (assumption) Error code `GATE_NOT_PASSED` (no matching completed run, digest mismatch, or no passing showcase check). A new code; reuse an existing one if preferred. Other new codes: `NO_CANDIDATE`, `GH_UNAVAILABLE`.
4. (assumption) `VERSION_EXISTS` (already used by `generate` for the same immutability rule) when the target index already lists the version, and `PACKAGE_MISMATCH` for a foreign index, reused as-is. `publish` never overwrites, even with identical bytes.
5. (assumption) Branch name `publish/<slug>-<version>` and commit message `feat(<slug>): publish <version>`, based on the target repository's `main` at the moment of the run.
6. (assumption) `publish` clones the curated repository into a scratch folder through `gh repo clone` rather than using a local checkout, so a dirty working tree can never leak into the PR. Alternative: `--repo <dir>` pointing at an existing clone.
7. (assumption) Before pushing, `publish` runs the repository gate (`verifyRepo` of `scripts/lib/blueprint-repo-check.js`) on the prepared branch and refuses on any violation, so the PR is born green on the rules the repo itself enforces. The showcase argument is not passed (the procedure gate already covers it).
8. (assumption) The PR body is generated: package, version, digest, entry and byte counts, and the gate evidence it read. The spec does not mandate an attribution line.
9. (assumption) Idempotence: a second run for the same version while the first PR is open reports the existing PR and exits successfully without a second branch or PR; after the PR merged, the version is in the index and the run refuses with `VERSION_EXISTS`.
10. (assumption) `--dry-run` (proposal, not requested by the issue): prints what the curated run would commit and the PR title, writes nothing and calls no remote. Drop it if unwanted.
11. (assumption) Third-party address: the author passes `--address <base-url>` (where they will host the folder); `publish` prints it as the package address together with the upload list (archive and `versions.json`). Without `--address` it prints the upload list and says the address is unknown. It does not probe the URL.
12. (assumption) For the curated target the extracted tree is refreshed by replacing the files of `<name>/` other than `versions.json` and the zips with the archive's entries, exactly as PR #13 did (stale files removed).
13. (assumption) The `catalog.json` entry (curated tier) is created or updated with the new `version` and `digest`, taking `description` from the `blueprint.json` public copy; its `address` and `versions_url` follow the pattern of the existing entries.
