/**
 * actioNN/scripts/lib/cli-usage.js
 *
 * The skills-manager usage banner.
 *
 * Split out for the same reason as `cli-args.js`: the help text is presentation,
 * it changes on a different cadence than dispatch does, and it carries no
 * command logic. Keeping it beside the argument table is what lets an
 * orchestrator that only dispatches stay well under the 200-line guard.
 *
 * The banner text is part of the CLI surface. `scripts/lib/cli-args.js` owns the
 * flag tables; this file documents them.
 *
 * Zero dependencies. Requires Node >= 18.
 */

/**
 * Displays usage and flag manual to console.
 * @returns {void}
 */
function usage() {
  console.log(`Usage:
  node scripts/skills-manager.js bootstrap [--scope <global|workspace>] [--agent <auto|all|opencode|claude|antigravity|hermes>] [--yes]
  node scripts/skills-manager.js status    [--skills-dir <dir>] [--blueprints-dir <dir>] [--state <file>]
  node scripts/skills-manager.js install   [--skills-dir <dir>] [--blueprints-dir <dir>] [--state <file>] [--blueprint <name> [--third-party]] [--yes]
  node scripts/skills-manager.js install   (--blueprint-file <zip> | --blueprint-url <url>) [--replace] [--skills-dir <dir>] [--blueprints-dir <dir>] [--state <file>]
  node scripts/skills-manager.js install-external --name <n> --repo <owner/repo> --path <skills/x> --commit <40-hex> [--sha256 <64-hex>] [--skills-dir <dir>] [--state <file>] [--yes]
  node scripts/skills-manager.js update    [item ...] [--skills-dir <dir>] [--blueprints-dir <dir>] [--state <file>] [--yes]
  node scripts/skills-manager.js sync      [--skills-dir <dir>] [--blueprints-dir <dir>] [--direction <local-to-global|global-to-local>] [--yes]
  node scripts/skills-manager.js generate <name> --domain <dir> [--out <dir>] [--list] [--mcp-dir <dir>]
  node scripts/skills-manager.js publish <name> --domain <dir> --to <curated|third-party> [--address <base-url>] [--out <dir>] [--dry-run]
  node scripts/skills-manager.js fork <installed-name> --as <new-name> --domain <dir>

Commands:
  bootstrap Full zero-touch ecosystem setup: skills, blueprints, MCP bundles, and agent registration.
  status    Compare installed commits (state file) against manifest pins.
  install   Install missing skills and blueprints at their pinned commit. \`--blueprint <name>\` installs one optional catalog blueprint on demand.
  install-external  Install a single referenced external skill (third-party) from its upstream repo at a pinned commit, verifying its sha256 tree digest when given.
  update    Update outdated skills and blueprints at their pinned commit.
  sync      Synchronize skill and blueprint files between local repository and global agent directory.
  generate  Package a bluepriNNt the domaiNN owns (specs/bluepriNNts/<name>/, no lock entry) as <slug>_<version>.zip.
            A package ships no samples. It is installed into a throwaway domaiNN, one instance of every
            distributed concept created and check_domain run; only then are the zip and versions.json written.
            On failure nothing is written and the throwaway domaiNN is kept for inspection.
  publish   Deliver the candidate generate wrote; it never builds. Gate: a completed package-domain-as-blueprint
            run under <domain>/executions/ whose package-report digest is the archive's and which recorded a
            passing showcase check (GATE_NOT_PASSED otherwise; no flag skips it). Also refuses NO_CANDIDATE,
            DIGEST_MISMATCH, VERSION_EXISTS and PACKAGE_MISMATCH.
            --to curated: needs gh (GH_UNAVAILABLE otherwise); clones cogNNitive/cogNNitive_blueprints, commits
            the archive, the appended versions.json entry and the extracted tree on publish/<slug>-<version>,
            runs the repository gate, pushes that branch and opens a pull request to main. Never pushes main,
            never merges, never edits catalog.json. A rerun while that pull request is open prints it.
            --to third-party: prints the files to upload and, with --address, the package address.
  fork      Copy an installed (locked) bluepriNNt as an owned one under a new name, edited in place.

Flags:
  --scope <scope>         Installation scope: global (default, ~/.agents/) or workspace (./.agents/)
  --agent <agent>         Target agent for MCP/Skills: auto (default), all, opencode, claude, antigravity, hermes
  --skills-dir <dir>      Skills directory (default: ~/.agents/skills)
  --blueprints-dir <dir>  Blueprints directory (default: ~/.agents/bluepriNNts; --templates-dir accepted as legacy alias)
  --mcp-dir <dir>         MCP bundle directory (default: ~/.agents/mcp)
  --console-dir <dir>     Console bundle directory (default: ~/.agents/console)
  --state <file>          State file (default: ~/.agents/bootstrap-state.json)
  --direction <dir>       Sync direction: local-to-global (default) or global-to-local
  --blueprint-file <zip>  Install one package from a local archive, verifying every declared sha256 before writing.
  --blueprint-url <url>   Install one package from a package address (https; http only on localhost): reads <url>/versions.json,
                          installs the highest version whose archive matches its sha256 digest. Not official; no update source.
  --replace               Let an archive install replace a unit installed from another origin (catalog, channel, other address).
  --third-party           Consent to resolving --blueprint <name> through a channel marked third_party (not official).
  --force                 Replace an installed bluepriNNt whose files differ from .blueprint-lock.json.
                          Without it the difference is refused as a possible hand edit.
  --domain <dir>          generate/publish/fork: the domaiNN that owns (generate, publish) or installed (fork) the bluepriNNt.
  --out <dir>             generate/publish: output folder (default: <parent of --domain>/_packages/<slug>/).
  --to <target>           publish: curated (pull request to the curated catalog) or third-party (upload list).
  --address <base-url>    publish --to third-party: the URL the folder will be served from; printed, never probed.
  --dry-run               publish: print the commit and pull request it would produce; clone, push and open nothing.
  --list                  generate: print every path the archive would carry, one per line, and write nothing.
  --as <name>             fork: name of the owned copy.
  --help, -h              Print this banner.
  --yes, -y               Skip the interactive consent prompt.

Where a bluepriNNt comes from:
  The catalog names the release tag of every bluepriNNt it carries. A unit the catalog
  does not carry — or one whose entry still has no release_tag, because the catalog is
  rewritten at publish time — is resolved through a CHANNEL: the published directory that
  holds the unit's own blueprint.json and versions.json.
  Sources, in this order: COGNNITIVE_CHANNELS (a path or URL), ~/.agents/channels.json,
  then the built-in official channel
  (https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts).
  A channels file is { "channels": [ { "name", "distribution_url" } ] }. A channel never
  restates a version: the version, tag and commit come from that directory's
  versions.json, and status reports what each installed unit came from.

Consent is mandatory. Without a TTY and without --yes, the script prints
"needs decision: ..." and exits 2 without applying anything.`)
}

module.exports = { usage }
