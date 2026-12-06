---
name: nn-blueprint-package
description: |
  iNNfo-native engine skill for packaging and publishing an owned bluepriNNt from a domaiNN. Consolidates the structure the domaiNN already declares, interviews the author for the public copy, rebuilds or verifies the samples, gates private data, proves the package in a throwaway domaiNN, and writes one self-contained archive plus versions.json via skills-manager.js publish. Triggers: package a domain as a blueprint, independent blueprint, extract a blueprint, blueprint package, distributable blueprint, publish blueprint, nn-blueprint-package, publicar un blueprint, empaquetar el dominio.
version: "V_0-2-0"
last_updated: 2026-12-02
license: MIT
metadata:
  engine: "Blueprint Package Publisher"
bundled_blueprints: []
---

# nn Blueprint Package

Turns an owned bluepriNNt inside a domaiNN into one portable archive (`spec_NN.md`, `blueprint.json`, `README.md`, `procedures/`, `samples/`, `skills/`, `assets/`) plus `versions.json`, verified in a throwaway domaiNN before anything is written to the output folder.

## 0. Activation Gate

Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check), same as every other cogNNitive skill.

## 0b. What this skill is and is not

It **is** the engine-level workflow and procedure for publishing owned bluepriNNts and forking installed ones. Package metadata lives exclusively in the bluepriNNt's own `blueprint.json`; there is no separate `Package` concept or `distribution` bluepriNNt.

It **is not** a vendored script copy. Packaging and publishing run directly through the engine (`scripts/lib/blueprint-package.js` and `scripts/lib/blueprint-publish.js`, exposed via `skills-manager.js publish` and `skills-manager.js fork`).

It **does not decide where to host the output.** Where a published directory lives — a static host, a repository, a paywall — is the author's decision. `publish` writes `<slug>_<version>.zip` and `versions.json` to `--out` (default `<parent of --domain>/_packages/`); uploading is the author's step.

Follow the step-by-step procedure in [`procedures/package_domain_as_blueprint_procedures_NN.md`](procedures/package_domain_as_blueprint_procedures_NN.md).

## 1. Publish an owned bluepriNNt

An authored bluepriNNt is **owned** by its authoring domaiNN: it lives at `<domain>/specs/bluepriNNts/<name>/` with no entry in `.blueprint-lock.json` and is edited in place.

```bash
node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js publish <name> --domain <dir> [--out <dir>]
```

- Reads `<domain>/specs/bluepriNNts/<name>/` (`spec_NN.md`, `blueprint.json`, `procedures/`, `skills/`, `assets/`) and gathers the domaiNN's compact kNNowledge models whose bluepriNNt is `<name>` into `samples/`. A bluepriNNt's console views live flat in `assets/` as `console-view-<slug>.js` with their `.css`/`.data.mjs` siblings, and they ship with the package like any other file.
- Computes `contents[]` SHA-256 digests and renders `README.md` from `blueprint.json`'s `public` block (`origin` is always stripped from published bytes).
- Packs a deterministic store-only ZIP (`<slug>_<version>.zip`, where `<slug>` is the lowercase package slug) while keeping `<name>` case-preserved inside `blueprint.json` and the install folder.
- Proves the archive before publishing: creates a throwaway domaiNN (`init_domain`) outside any git repository, installs the archive through `install --blueprint-file`, validates every packaged sample (`validate_knowledge`), creates one probe instance per distributed concept declared by the spec, and runs `check_domain`.
- Writes `<slug>_<version>.zip` and `versions.json` to `--out` (default `<parent of --domain>/_packages/`) and deletes the throwaway domaiNN only when every check passes. On failure nothing is written to `--out` and the throwaway path is kept and printed.
- Refuses to overwrite an already-published version with different bytes (`VERSION_EXISTS`): bump the version in `spec_NN.md` and `blueprint.json`.

## 1b. Fork an installed bluepriNNt

To customize a bluepriNNt that was installed from a package (locked in `.blueprint-lock.json`), fork it into an owned copy under a new name:

```bash
node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js fork <installed-name> --as <new-name> --domain <dir>
```

- Copies `<domain>/specs/bluepriNNts/<installed-name>/` to `<domain>/specs/bluepriNNts/<new-name>/`.
- Rewrites `name` in `blueprint.json` to `<new-name>` and drops `contents[]`, `distribution_url`, and `origin`.
- Leaves no `.blueprint-lock.json` entry for `<new-name>` (the original installed bluepriNNt keeps its lock entry).

## 2. What must be true before publishing

| Fact | Where it is decided |
|---|---|
| The specification declares every concept and field the samples use | Consolidate the Declared Structure |
| Each public section in `blueprint.json` was confirmed by the author | Confirm the Public Story |
| The samples cover the schema with neutral, non-private values | Rebuild the Samples |
| The author reviewed the package for third-party data | Gate Private Data |

A missing public section stays absent, not invented. A package that fails throwaway installation, sample validation, distributed instantiation, or `check_domain` does not ship.

## 3. When it fails

| Code / Message | Meaning | Fix |
|---|---|---|
| `NOT_OWNED` | The bluepriNNt has a `.blueprint-lock.json` entry | Publish from its authoring domaiNN, or `fork` it first |
| `VERSION_MISMATCH` | `blueprint.json` `version` disagrees with `spec_NN.md` `blueprint_version` | Align both versions |
| `VERSION_EXISTS` | `<out>/<slug>_<version>.zip` already exists with different bytes | Bump the version before publishing again |
| `SAMPLE_INVALID` | A packaged sample failed `validate_knowledge` in the throwaway domaiNN | Inspect the kept throwaway path and fix the sample or spec |
| `INSTANCE_FAILED` | Creating a probe instance of a distributed concept failed | Inspect the kept throwaway path and fix the spec's `storage`/`container`/`placement` |
| `CHECK_FAILED` | `check_domain` reported errors on the throwaway domaiNN | Inspect the kept throwaway path and resolve every reported diagnostic |

## 4. Boundaries

- Never hand-edit `contents[]`, `README.md`, `versions.json`, or the ZIP archive. They are generated outputs of `publish`.
- Never pack a bluepriNNt archive with PowerShell `Compress-Archive` (backslash separators are rejected by `zip-read.js`). Always use `skills-manager.js publish`.
- Never include private `origin` metadata in a published archive or README.
