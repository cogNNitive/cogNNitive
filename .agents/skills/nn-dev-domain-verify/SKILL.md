---
name: nn-dev-domain-verify
version: "1.0.0"
description: Close the loop between cogNNitive and the maintainer's real domaiNNs in the private _bluepriNNts repo. Picks up issues filed from a domaiNN (label from-domain:<slug>), verifies a fix against a real domaiNN instead of test/fixtures/testlab, and after merge posts a needs-rehydrate issue so the domaiNN copies are refreshed. Trigger: an issue labelled from-domain:*, a change to iNNfo/specs/bluepriNNts/, the console bundle, nn-mcp or an installed skill that a real domaiNN exercises; "pruébalo en un dominio real", "test it on iNNtake", "verify against _bluepriNNts".
---

# nn-dev-domain-verify

`_bluepriNNts` (private, `cogNNitive/_bluepriNNts`, checkout next to this repo) holds the
maintainer's real domaiNNs. Each domaiNN carries **copies** of the bluepriNNts this repo
ships under `<folder>/specs/bluepriNNts/<name>/`. This repo owns them; a domaiNN copy is a
consumer copy. Its side of the boundary is the `nn-domain-upstream` skill in that repo.

`nn-dev-development` still decides where and how you work here. This skill only adds the
cross-repo steps.

## 1. Inbound: an issue filed from a domaiNN

Issues labelled `from-domain:<slug>` come from `_bluepriNNts/scripts/upstream-issue.mjs`.
They carry the domaiNN, the files involved with their drift state, the finding and any
temporary patch in the domaiNN (`Local workaround`). The issue is the whole handoff: do not
ask for a pasted brief, and do not open a session in `_bluepriNNts` to fix it there.

- Reproduce against the real domaiNN named in the issue (§2), then fix it here through the
  normal light/heavy lane.
- If the issue names a temporary patch, read it: it may already hold the fix. Port it,
  do not reinvent it, and say in the PR that the domaiNN patch is superseded.
- Put `Fixes #<n>` in the PR body.

## 2. Verify against a real domaiNN

`test/fixtures/testlab` shows only the canonical bluepriNNts and none of a real domaiNN's
data. When a change touches a console view or sheet, a shared bluepriNNt, a procedure, the
bundle or an nn-mcp tool a domaiNN uses, check it on a real one too.

1. Never write to the `_bluepriNNts` main checkout. Read a domaiNN in place, or make a
   throwaway worktree:
   `git -C ../../_bluepriNNts worktree add ../_bluepriNNts.worktrees/<slug>-verify-<topic> -b <slug>/verify-<topic> main`
   (adjust the relative path to where `_bluepriNNts` lives; the maintainer's is
   `D:/Users/lucas/Documents/_bluepriNNts`).
2. See whether the domaiNN copy differs from this repo before you trust it:
   `node scripts/upstream-drift.mjs --domain <slug>` (run inside that checkout). A copy
   in `local-edit` or `diverged` holds work that never reached this repo: it may be newer
   than `main` here.
3. To exercise your branch, point the domaiNN at it in the worktree only (rehydrate from a
   store built from your branch, or regenerate the console with your bundle), and record
   what you saw as a comment on the issue or the PR. Remove the worktree afterwards
   unless it holds a rehydrate commit the maintainer should merge.
   Land a rehydrate commit in `_bluepriNNts` by `git push origin <sha>:main` from the
   detached worktree. Never `checkout -B main`, `switch -C main` or `branch -f main`: that
   moves a branch the `_bluepriNNts` checkout has checked out and leaves its tree behind.
   Never pass `-c core.hooksPath=`.

## 3. Outbound: after a merge that touches a shared bluepriNNt

When a merged PR changed `iNNfo/specs/bluepriNNts/<name>/` (or shipped a release the
domaiNNs need), tell `_bluepriNNts`:

```
node scripts/domain-rehydrate-notice.mjs --pr <n>            # dry run
node scripts/domain-rehydrate-notice.mjs --pr <n> --create   # opens or updates the issue
```

It lists the changed bluepriNNts with their new versions, the `from-domain` issues the PR
fixes, and the command the domaiNN side runs (`scripts/upstream-rehydrate.mjs`). It opens a
`needs-rehydrate` issue in `cogNNitive/_bluepriNNts`, or comments on the open one. The
domaiNN can only rehydrate after the release reaches its installation, so post it after
the release when the change is not yet published.

## 4. After a release: version parity

A release is done for the domaiNNs only when the same version is everywhere. From the
`_bluepriNNts` checkout run `node scripts/version-parity.mjs`: it compares nn-mcp, the
console, the core skills and the core bluepriNNts across cogNNitive `main`, the published
manifest on cogNNitive-web, the maintainer's installation (`~/.agents`) and every domaiNN.
`RELEASE-PENDING` is this repo's job (merge the release / regen PR); `LOCAL-BEHIND` and
`DOMAIN-BEHIND` belong to the domaiNN side (`nn-domain-upstream`). Report the verdict.

## 5. Closing

Report the ownership result (`nn-dev-development` §3) plus the domaiNN side: the
`from-domain` issue fixed, the real domaiNN it was checked on, and the `needs-rehydrate`
issue URL. A merge here never updates a domaiNN.
