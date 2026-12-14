# Upgrade contract and compatibility

Your domaiNN is a folder of open Markdown files. This page states exactly what that buys you
when cogNNitive updates, and exactly what it does not. It is a contract: it sets the
expectations the rest of the documentation assumes, so the behaviour of an upgrade never
comes as a surprise after the fact.

> [!IMPORTANT]
> **Read this before your first upgrade.** Your files are yours and can always be read; a copy
> of the folder, together with the cogNNitive version that wrote it, always works; upgrading is
> the moment a newer cogNNitive can ask you to move data around, and that step is yours to
> review.

## The promise: three guarantees

cogNNitive commits to three things, and nothing more.

1. **Your data stays readable.** Every piece of knowledge is Markdown (or a source file you
   imported). Nothing is encrypted, nothing is hidden inside a private store, and reading it
   never requires cogNNitive. You can open every document in any editor, today and later.
2. **A snapshot always restores.** A complete copy of the domaiNN folder, together with the
   cogNNitive version that produced it, restores and works. Because a domaiNN is
   self-contained and carries a blueprint lock, the folder *is* the backup.
3. **Nothing is deleted without you.** cogNNitive does not silently rewrite or discard your
   data. A change that would lose information is refused or reported, never applied quietly.

## What is not promised: no in-place retrocompatibility

cogNNitive is evolving quickly, and so are the bluepriNNts it ships. An older document is not
guaranteed to stay valid under the newest bluepriNNt without a step, and the newest console is
not guaranteed to render a document an older release produced. What is guaranteed is that you
are told, and that the data is never thrown away to make a document fit.

| Situation | What works | What is on you |
|---|---|---|
| Copy the folder, open it with the **same** cogNNitive version | Everything | Nothing: this is the guarantee |
| Upgrade cogNNitive and the document is unchanged | Everything the new release supports | Reading the upgrade report |
| Upgrade and the bluepriNNt changed | A warning names every field the new bluepriNNt does not declare; the value is **kept** | Deciding to keep it, adapt it, or update the bluepriNNt |
| Open a document a **newer** cogNNitive wrote with an **older** one | It reads and stays valid; unrecognised values only warn | You cannot display the values the older build does not understand yet |
| Open a document an **older** cogNNitive wrote with a newer one | It reads | Running the upgrade so the bluepriNNt it pins matches |

There is no compatibility mode and no parser that speaks every past version. A compatibility
mode is how a tool ends up with two meanings of every field and a parser nobody can test;
cogNNitive does not have one. It has the three guarantees above, and a validator that tells
the truth about what it understood.

## Upgrades

An upgrade changes the *tools*, not your data, and it happens in steps with consent between
them:

1. **Detect.** The agent reads your documents, the bluepriNNts they pin and what the catalog
   publishes, and reports what would change. Nothing is written.
2. **Inform.** The report names every document affected and every field the change would
   touch. A change that would drop or re-type a field is a question, not a decision already
   taken.
3. **Back up.** A timestamped copy of the whole domaiNN goes outside the folder, with a
   fingerprint manifest so the copy can be verified.
4. **Repin, or re-derive.** If every document is still valid under the new bluepriNNt the
   bluepriNNt is repinned as a unit and re-validated; if one is not, the whole unit is
   restored from the backup and nothing changes. When the change is structural the supported
   path is not an in-place rewrite: the old domain is kept as a Source inside a new domain,
   byte for byte, and the new content is derived from it.

The details live in [nn-update](../skills/nn-update.md). The rule that matters here: a failed
upgrade restores itself, and an upgrade that would remove information reports it instead of
doing it.

The **Detect** step can only answer against the catalog it actually read, so a report names it:
`catalogSource` says where the catalog came from (`remote`, `in-repo` or `offline`) and
`catalogTag` names the release it was published in, for example `blueprints-v0.159.1`. A null
`catalogTag` means the answer has no single release behind it — the catalog was offline, carried
no release stamp, or mixed entries from more than one release, which the report calls out in
`degraded`. Read it before concluding a domaiNN is current: "everything up to date" against an
old catalog is the one answer this model of checking cannot detect on its own.

## Backups are yours

cogNNitive makes backups when it changes something on your behalf, but a backup made for one
upgrade is not a backup strategy. Treat the domaiNN folder as your data:

- copy it somewhere durable: version control, a synced folder with history, or a backup service;
- keep one copy from before each upgrade until the upgrade is verified;
- keep the cogNNitive version that wrote a snapshot with it, so the snapshot restores faithfully.

The guarantee is not that cogNNitive can always rescue you. It is that the files are open, so a
copy you made can always be read, and a copy taken while a version worked always works with
that version.

## When a step is not supported

If your situation does not fit a step above, cogNNitive says so rather than improvise. A
document that no longer matches its bluepriNNt, a construct a release removed, or a domain
layout a release retired is a task to review, not a silent rewrite. You can always:

- ask the agent to diagnose the domain and propose a reviewable changeset;
- keep the old domain and open a new one, importing the old as a Source;
- stay on the version that works for you. Remaining on an older release is a legitimate
  choice, not a broken state.

## What cogNNitive will not do, and why

- **No automatic fix for structural change.** BluepriNNt changes outnumber any set of migrators
  it could ship, and a permanent, tested migrator that nobody maintains is worse than an
  honest report.
- **No promise that older tools understand newer data.** They read it; the values they do not
  understand stay invisible until you upgrade again.
- **No promise every past release stays installable from the network.** A snapshot, or a local
  install, is what keeps a past version at hand.

## Where this contract appears

The domain console states it in one line, in the header info popover beside the template and
version it applies to, with a link back to this page: open a `domaiNN_console.html`, then the
info button next to the domain title. Nobody has to read this page to learn that their files
survive an upgrade; the console says so where someone is already looking at a domain, and this
page is the full statement behind that line.

## See also

- [Validator behavior](validator-behavior.md): how a property the bluepriNNt does not declare
  is ranked, and why it is never fatal.
- [nn-update](../skills/nn-update.md): the consent-gated upgrade engine.
- [Sync lineage and back up a domaiNN](../how-to/sync-and-backup.md): taking a verified backup
  before a risky change.
- [The specification chain](specifications.md): how versions and parent_spec resolution work.

