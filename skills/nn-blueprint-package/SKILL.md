---
name: nn-blueprint-package
description: |
  iNNfo-native engine skill for packaging and publishing an owned bluepriNNt from a domaiNN. Consolidates the structure the domaiNN already declares, interviews the author for the public copy, gates private data, proves the package in a throwaway domaiNN, writes one self-contained archive plus versions.json via skills-manager.js generate, checks it in the showcase domaiNN, and delivers it via skills-manager.js publish. Packages ship no samples. Triggers: package a domain as a blueprint, extract a blueprint, blueprint package, distributable blueprint, publish blueprint, nn-blueprint-package, publicar un blueprint, empaquetar el dominio.
version: "V_0-3-0"
last_updated: 2026-12-17
license: MIT
metadata:
  engine: "Blueprint Package Publisher"
bundled_blueprints: []
---

# nn Blueprint Package

Turns an owned bluepriNNt inside a domaiNN into one portable archive (`spec_NN.md`, `blueprint.json`, `README.md`, `procedures/`, `skills/`, `assets/`) plus `versions.json`, verified in a throwaway domaiNN before anything is written to the output folder.

## 0. Activation Gate

Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check), same as every other cogNNitive skill.

## 0b. What this skill is and is not

It **is** the entry point for packaging an owned bluepriNNt, publishing its candidate and forking installed ones. Package metadata lives exclusively in the bluepriNNt's own `blueprint.json`; there is no separate `Package` concept or `distribution` bluepriNNt.

It **is not** a vendored script copy. Packaging and publishing run directly through the engine (`scripts/lib/blueprint-package.js` and `scripts/lib/blueprint-publish.js`, exposed via `skills-manager.js generate`, `skills-manager.js publish` and `skills-manager.js fork`).

It **does not decide where to host the output.** Where a published directory lives — a static host, a repository, a paywall — is the author's decision. `generate` writes `<slug>_<version>.zip` and `versions.json` to `--out` (default `<parent of --domain>/_packages/<slug>/`, one folder per package). `publish --to curated` proposes it to the curated catalog as a pull request; `publish --to third-party` prints what the author uploads to their own host.

## 0c. Run the procedures

The steps live in one place: two procedures every domaiNN carries in its `domaiNN` core bluepriNNt (`list_blueprint_procedures` with `blueprint_name: domaiNN` lists both). This skill does not repeat them. Both run under `nn-procedures` (the run protocol, the banner and the console hand-off). Start each with `procedure_start` (`params: { name: <owned bluepriNNt> }`) and record each step with `procedure_record`; the runs under `runs/` are the evidence.

1. `package-a-domain-as-an-independent-blueprint`: from the declared structure to a candidate (`generate`) and its Showcase Check, the review gate the author answers. It completes only when the showcase check passes.
2. `publish-a-blueprint-package`: delivers that candidate with `publish`, to the curated catalog as a pull request or to a third-party host as an upload list. `publish` refuses (`GATE_NOT_PASSED`) unless a completed run of the first procedure recorded the candidate's digest and a passing showcase check.

The engine commands the procedures run (`generate`, `publish`, `fork`) and their options are documented once, in the `nn-skills-lifecycle` skill and in `skills-manager.js --help`.

## 1. Fork an installed bluepriNNt

To customize a bluepriNNt that was installed from a package (locked in `.blueprint-lock.json`), fork it into an owned copy under a new name, then package that copy:

```bash
node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js fork <installed-name> --as <new-name> --domain <dir>
```

## 2. When it fails

| Code / Message | Meaning | Fix |
|---|---|---|
| `NOT_OWNED` | The bluepriNNt has a `.blueprint-lock.json` entry | Generate it from its authoring domaiNN, or `fork` it first |
| `VERSION_MISMATCH` | `blueprint.json` `version` disagrees with `spec_NN.md` `blueprint_version` | Align both versions |
| `VERSION_EXISTS` (generate) | `<out>/<slug>_<version>.zip` already exists with different bytes | Bump the version before generating again |
| `UNDECLARED_PACKAGE_PATH` | The bluepriNNt folder holds a file or folder a package does not carry | Move it out, or list it under `ship` in `blueprint.json` |
| `PACKAGE_MISMATCH` | `--out` holds the `versions.json` of another package | Point `--out` at this package's own folder (the default is `_packages/<slug>/`) |
| `INSTANCE_FAILED` | Creating a probe instance of a distributed concept failed | Inspect the kept throwaway path and fix the spec's `storage`/`container`/`placement` |
| `CHECK_FAILED` | `check_domain` reported errors on the throwaway domaiNN | Inspect the kept throwaway path and resolve every reported diagnostic |
| `NO_CANDIDATE` | `publish` found no archive for the version `blueprint.json` declares | Run the packaging procedure, which runs `generate` |
| `DIGEST_MISMATCH` | The archive changed after `generate` recorded its digest | Restore the archive `generate` wrote, or delete it and generate again; never edit an archive |
| `GATE_NOT_PASSED` | No completed packaging run recorded this candidate's digest and a passing showcase check | Complete `package-domain-as-blueprint` for this candidate |
| `GH_UNAVAILABLE` | `gh` is missing or not authenticated (curated target) | Install `gh` and run `gh auth login` |
| `VERSION_EXISTS` (publish) | The curated catalog already lists this version | Bump the version and package again |
| `REPO_GATE_FAILED` | The catalog's repository gate reported a violation on the prepared branch | Read each printed violation; nothing was pushed |

## 3. Boundaries

- Never hand-edit `contents[]`, `README.md`, `versions.json`, or the ZIP archive. They are generated outputs of `generate`, and `publish` delivers them byte for byte.
- Never merge the pull request `publish` opens, and never edit the catalog's `catalog.json` for it: curated membership is maintained by hand.
- Never pack a bluepriNNt archive with PowerShell `Compress-Archive` (backslash separators are rejected by `zip-read.js`). Always use `skills-manager.js generate`.
- Never include private `origin` metadata in a published archive or README.
