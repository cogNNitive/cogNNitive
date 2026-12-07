---
name: nn-skills-lifecycle
description: Install, create, audit, and maintain cogNNitive skills. Entry point for the skill ecosystem. Invoke with /nn-skills-lifecycle.
disable-model-invocation: true
version: "V_1-3-1"
last_updated: 2026-10-20
metadata:
  source: actioNN
  audience: maintainer
  workflow: skills
license: MIT
compatibility: opencode
bundled_blueprints: []
---

# nn Skills Lifecycle

## 0. Activation Gate
Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check).

---

Single entry point for the skill ecosystem. Classify the request into one branch below.

---

## Branches

### Install / Update / Sync — manifest-pinned skills

Manages the skills tracked in the bootstrap manifest, installed into the
user-level skills directory by `scripts/skills-manager.js` — a bundled,
zero-dependency, lockfile-lite manager that ships inside this skill folder (the counterpart of lazy.nvim's `lazy-lock.json`).

**Desired state (source of truth)**: the bootstrap manifest at
`docs/use/manifest.md`, fetched from
`https://cognnitive.com/use/manifest.md`
(override via `SM_MANIFEST_URL`, used for local testing). Its YAML frontmatter
declares an `agent-bootstrap.skills` list; each entry pins:

- `name` — skill directory name
- `repo` — GitHub `owner/repo` to fetch from
- `commit` — full 40-char SHA, the integrity anchor
- `version` — display string that MUST match the target `SKILL.md` frontmatter
- `path` — path to the skill inside that repo
- `requires` (optional) — names of other manifest skills this one depends on

**Installed state (local record)**: `~/.agents/bootstrap-state.json`, one entry per
skill (`{ commit, version, updated_at }`). This file is never authoritative for
what *should* be installed — only for what *is* installed on this machine.
Skills install into `~/.agents/skills/{name}/` by default (override with
`--skills-dir`).

**Commands** — run the bundled script from this skill's folder
(`node scripts/skills-manager.js <command>`, or from anywhere:
`node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js <command>`;
see [`nn-preflight/reference/skill-locations.md`](../nn-preflight/reference/skill-locations.md)
for installed locations):

| Command | Behavior |
|---|---|
| `status` | Compares installed vs. pinned commits; prints a table, plus a file-count diff preview (via the GitHub compare API) for anything outdated. An installed bluepriNNt the catalog no longer lists reads `retired` (no update touches it and nothing deletes it; remove it by hand if no domaiNN uses it) and `status` then **exits 1**, because no source accounts for that unit. `no-versions` for a unit the catalog still lists (a late publisher) and `catalog-unavailable` (the catalog could not be read) do not change the exit code. A state or lock record whose folder was already removed by hand is ignored: not listed, not counted, and `status` never edits the records. Stray copies and flat `.md` files are listed under their on-disk name. |
| `install` | Installs skills missing from the skills directory, at their pinned commit. |
| `install-external --name <n> --repo <owner/repo> --path <skills/x> --commit <40-hex> [--sha256 <64-hex>]` | **Opt-in.** Installs a *referenced* external (third-party) skill from its upstream repo at the pinned commit, verifying the `sha256` tree digest when given. Never invoked by `install`/`update`/`sync`. |
| `install --blueprint-file <zip>` | **Offline.** Installs one package from a local archive: validates `blueprint.json`, verifies every `sha256` in `contents` before writing anything, checks `requires.engine` / `format_version`, projects any embedded `skills/`, and records `source: file` provenance. `status` then reports it as `installed from file, no update source`. A `README.md` that `contents` does not list is not installed. |
| `install --blueprint-url <url>` | **Third party.** Installs one package from a package address: `https` only (plain `http` only on `localhost`). Reads `<url>/versions.json`, picks the highest version whose archive hashes to its `digest`, then installs it exactly like `--blueprint-file`. Prints that the blueprint is not official, records `source: url` with the address as `distribution_url` and the archive digest, and that address is the update source: `status` reports `current`, `update-available` or `unreachable` (suffixed `(installed from URL, unofficial)`) by re-reading `<url>/versions.json` and comparing digests, and `update --blueprint <name>` re-fetches it. |
| `install --blueprint <name>` | Resolves the unit through the channels in order and stops at the first one that carries it. The built-in channels are `official` (`cogNNitive-web`, `iNNfo/specs/bluepriNNts`) then `blueprints` (`cogNNitive_blueprints`, a flat layout where the unit is at `<base>/<name>`), so a unit extracted from core resolves from the second after a 404 on the first. A channel `distribution_url` is a base: `<origin>/<owner>/<repo>/<ref>` or longer. |
| `install --blueprint <name> --third-party` | Lets `--blueprint <name>` resolve through a channel marked `third_party: true`. Without it such a channel is never contacted. The install prints the not-official notice. |
| `install ... --replace` | An archive install (`--blueprint-file`, `--blueprint-url`, or a digest-pinned channel unit) refuses with `WOULD_REPLACE` to overwrite a unit that came from another origin — the catalog, another channel or address, or a copy with no recorded provenance. `--replace` confirms the overwrite. Re-installing from the same origin needs no flag. |
| `generate <name> --domain <dir> [--out <dir>] [--list]` | **Authoring.** Packages a bluepriNNt the domaiNN **owns** — `specs/bluepriNNts/<name>/` with no `.blueprint-lock.json` entry — as `<slug>_<version>.zip`, where `<slug>` is the name lowercased (`TestLab` → `testlab`). The package carries the folder, `blueprint.json` with a `contents[]` sha256 per file, and a rendered `README.md`; it ships no samples (the domaiNN's kNNowledge models are never read). Before anything is written it is installed with the same door as `--blueprint-file` into a throwaway domaiNN (`init_domain`, under the system temp dir), one instance of every distributed concept is created, and `check_domain` must come back clean. Then the zip and `versions.json`, which names its package, are written to `--out` (default `<parent of --domain>/_packages/<slug>/`, one folder per package) and the throwaway is deleted. A `versions.json` of another package in `--out` is refused (`PACKAGE_MISMATCH`), and a file or folder the package does not carry (anything but `spec_NN.md`, `blueprint.json`, `README.md`, `procedures/`, `skills/`, `assets/` and the paths listed under `ship` in `blueprint.json`) refuses the generation (`UNDECLARED_PACKAGE_PATH`). On failure nothing is written, the command exits 1 and prints the kept throwaway path. A version already in `--out` with other bytes is refused (`VERSION_EXISTS`): bump the version. `--list` prints every path the archive would carry, one per line, and writes nothing. The engine is the nn-mcp bundle in `--mcp-dir`. An installed bluepriNNt is refused (`NOT_OWNED`): fork it first. |
| `publish <name> --domain <dir> --to curated\|third-party [--address <base-url>] [--out <dir>] [--dry-run]` | **Authoring.** Delivers the candidate `generate` wrote and never builds: it refuses `NO_CANDIDATE` when `--out` holds no archive for the version `blueprint.json` declares, and `DIGEST_MISMATCH` when the archive no longer matches its `versions.json` digest. Its gate is a `completed` run of `package-domain-as-blueprint` under `<domain>/executions/` whose `package-report` carries the archive digest and which recorded a passing showcase check; otherwise `GATE_NOT_PASSED`, and no flag skips it. `--to curated` needs `gh` (`GH_UNAVAILABLE` before anything is cloned): it clones `cogNNitive/cogNNitive_blueprints` into a temp folder, makes one commit on `publish/<slug>-<version>` from `main` with `<slug>/<file>`, the appended `versions.json` entry and the tree extracted from the archive, runs the repository gate (`verifyRepo`), pushes that branch and opens a pull request to `main`, printing its URL. It refuses `VERSION_EXISTS` for a version the catalog already lists and `PACKAGE_MISMATCH` for a folder of another package, never pushes `main`, never merges and never edits `catalog.json`. A rerun while that pull request is open prints it. `--to third-party` contacts nothing: it prints the archive and `versions.json` to upload, one path per line, and with `--address` the package address `install --blueprint-url` accepts. `--dry-run` prints the commit and pull request title and clones, pushes and opens nothing. |
| `fork <installed-name> --as <new-name> --domain <dir>` | Copies an installed (locked) bluepriNNt as an owned one under a new name: no lock entry, `name` rewritten in its `blueprint.json`, and the published `contents[]` and `distribution_url` dropped, because the copy is edited in place. The installed original stays as it was. |
| `update [skill ...]` | Updates outdated skills — or a given subset, auto-pulling in any outdated `requires` — at their pinned commit. |
| `sync [--direction local-to-global\|global-to-local]` | **Maintainer / repo-only.** Recursively copies skill directories between a repo checkout's `skills/` and `--skills-dir` (default `~/.agents/skills`). It resolves the repo `skills/` folder relative to the script, so it is not meant for installed copies. |

Install and update both fetch a tarball from
`https://codeload.github.com/{repo}/tar.gz/{commit}`, extract it, and swap the
pinned `path` into `~/.agents/skills/{name}/` with an atomic rename
(backup-and-rollback on failure). `sync` is a plain recursive file copy in
either direction — it does not touch the manifest or the state file.

**Referenced external skills (opt-in).** A bluepriNNt may *recommend* a
third-party skill by declaring it in its frontmatter `skills:` array, pinned to a
`commit` with an SPDX `license`. Such a skill is `referenced`, never vendored
into the repo, and carries a deliberately **bounded** guarantee — reproducible
(pinned commit) and license-declared; cogNNitive does not vouch for its author.
Unlike the `embedded` skills curated under `skills/`, a referenced skill never
enters the manifest and is never fetched by `install`/`update`/`sync`: it
installs only through the explicit `install-external` subcommand. See the
guarantee tiers in [`docs/innfo/template-package-spec.md`](../../docs/innfo/template-package-spec.md).

**Talking to the user before installing a third-party skill.** The consent
prompt is the last step, not the first. When an external skill becomes relevant —
usually because a task needs a capability the ecosystem does not cover yet —
raise it in the conversation first, briefly and without alarm, tailored to that
skill and that task:

- One line on what the skill would do *for the user's current work* (the reason
  it came up), not a generic description.
- State that it is third-party: cogNNitive did not review it and does not vouch
  for its author.
- Recommend having a security skill check it first — routine hygiene, not a
  warning. The install notice prints the link to
  [Installing Third-Party Skills](https://cognnitive.com/skills/documentation/#/skills/installing-third-party-skills),
  which carries the how and the why.
- Offer to proceed either way, and make "not now" as easy as "yes".

Never recite a list of attack types at the user, and never raise this at
bootstrap — it belongs to the moment an external skill is actually proposed.

Example (match the user's language):

> I need to read that scanned PDF, and the skill that does it isn't from
> cogNNitive (it's maintained by <author>), so we haven't reviewed it. I'd
> suggest the security skill checks it first — quick and routine. Want me to
> install it, or would you rather review it first? You can see it here: <link>.

**Consent is mandatory** for every mutating command (`install`,
`install-external`, `update`, `sync`): `--yes` skips the interactive prompt;
without a TTY and without `--yes`, the script prints `needs decision: ...` and
exits `2` without applying anything.

Nothing here links, junctions, or symlinks a skill directory back to its
source — every install, update, and sync is a copy. See
[`nn-preflight/reference/skill-locations.md`](../nn-preflight/reference/skill-locations.md)
for the (separate, manual-only) Junction/SymbolicLink reference some
maintainers use to live-link a repo-local skill folder for editing — that is
not part of this flow and is not automated by `skills-manager.js`.

After any operation, re-render the status table.

---

### Create — new skill

Delegate to the appropriate sub-skill:
- With evaluation → `skill-creator`
- Simple scaffold → `write-a-skill` (mattpocock/skills)

Do NOT load these sub-skills in the same context. Choose one and delegate.

---

### Audit — review and improve

Delegate to:
- Quality audit → `skill-improver`
- Structure / layout → `nnskills-organizer`
- Origin metadata → `skill-origin-guard`

Pass exact SKILL.md paths.

---

### Maintenance — full review (maintainer / repo-only)

Requires a cogNNitive repository checkout; not runnable from an installed skill.

1. Read `manifest/source.yaml` and installed skills
2. Identify orphaned or unused skills
3. Check frontmatter compliance across all skills
4. Verify manifest and documentation parity
5. Delegate fixes to the appropriate sub-skills
6. Run `npm run check:versions` or `npm run sync:versions` (repo root) to maintain parity
7. Report summary: what was done, new count, remaining items

---

## Hard Rules

- Never load alongside `skill-creator`, `skill-improver`, or `nnskills-organizer` in the same context
- Always update `manifest/source.yaml` and sync version documentation after any create, move, rename, or delete
- Never modify a `SKILL.md` directly — delegate to the specialist
