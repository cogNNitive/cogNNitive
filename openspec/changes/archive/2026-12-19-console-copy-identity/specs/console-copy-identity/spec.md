# Delta for console-copy-identity

## ADDED Requirements

### Requirement: The domain console records the copy that exported it
A `--domain` export MUST write a plain JSON slot `<script type="application/json" id="nn-origin">` next to `nn-drafts` and `nn-view-data`.
The slot MUST hold `root`, `worktree`, `branch`, `head` and `dirty`.
`root` MUST be the absolute domaiNN root with forward slashes.
`worktree` MUST be `"primary"`, or `"linked"` when `git rev-parse --git-dir` differs from `--git-common-dir`.
`branch` MUST be the branch name, or `null` when HEAD is detached.
`head` MUST be the 7-character commit, and `dirty` MUST be the count of uncommitted paths under the root.
Outside a git repository the slot MUST keep `root` and set `worktree`, `branch`, `head` and `dirty` to `null`.
A git failure MUST never fail the export.
`meta.domainId` and the console runtime nonce MUST NOT change.

#### Scenario: A primary checkout is stamped
- GIVEN a domaiNN in the primary checkout of a git repository on branch `main`
- WHEN `export-console.mjs <root> --domain` runs
- THEN the console MUST hold an `nn-origin` slot with `worktree` `"primary"`, `branch` `"main"`, the 7-character `head` and the `dirty` count

#### Scenario: A linked worktree is told apart
- GIVEN the same domaiNN open in a linked worktree on branch `session/x`
- WHEN the domain console is exported there
- THEN the slot MUST name the linked worktree's own `root` with `worktree` `"linked"` and `branch` `"session/x"`

#### Scenario: A folder outside git keeps its root
- GIVEN a domaiNN that is not inside a git repository
- WHEN the domain console is exported
- THEN the slot MUST hold the `root` and `null` for every git field

### Requirement: Artifacts and opted-out exports carry no origin
`--no-origin`, and the matching `origin: false` option of `writeConsole`, MUST omit the slot.
A `--view` export, a model-scoped console and a delivery console MUST NOT carry the slot.
The committed TestLab fixture MUST be regenerated and compared with `--no-origin`, so it reproduces byte for byte in any checkout.

#### Scenario: The opt-out writes no slot
- GIVEN a domaiNN console exported with `--no-origin`
- WHEN the page is read
- THEN it MUST hold no `nn-origin` slot

#### Scenario: A stamped console loses its stamp on an opted-out re-export
- GIVEN a console that holds an `nn-origin` slot
- WHEN the domain is exported again with `--no-origin`
- THEN the file MUST be rewritten without the slot

#### Scenario: A view export is never stamped
- GIVEN a domaiNN with a console view
- WHEN `--view <id>` runs
- THEN the written console MUST hold no `nn-origin` slot

### Requirement: An unchanged console is judged without the stamp
The unchanged check MUST compare the new render with the existing file with the `nn-origin` slot taken out.
The export MUST count as unchanged only when that comparison is equal and the recorded `root` is the same.
A different `root` MUST rewrite the whole file.
A changed `head`, `branch` or `dirty` alone MUST NOT force a write, because the stamp records the export that produced this content.

#### Scenario: A new commit alone rewrites nothing
- GIVEN an exported domain console and a new commit that changes no model
- WHEN the domain is exported again
- THEN the status MUST be `unchanged` and the file bytes MUST stay as they were

#### Scenario: Another root rewrites the file
- GIVEN a console whose recorded `root` is another folder
- WHEN the domain is exported from this folder
- THEN the status MUST be `written` and the slot MUST name this folder

### Requirement: The console shows which copy it is
When the console holds an origin it MUST show a compact badge in the header, such as `linked · LC_programas-session · session/x@abc1234 +3`.
The domain info popover MUST list the root, the worktree kind, the branch, `HEAD` and the uncommitted count.
Every value MUST be rendered as text.
The "Console Scope" block of the AI prompt MUST gain one line naming the copy.
A console without an origin MUST show none of this.

#### Scenario: The badge names the copy
- GIVEN a console whose origin is a linked worktree `LC_programas-session` on `session/x` at `abc1234` with 3 uncommitted paths
- WHEN the console opens
- THEN the header MUST show that badge and the popover MUST list the five facts

### Requirement: The console warns when opened from another folder
Under `file:` the runtime MUST compare the folder of the console file, taken from `location.pathname`, with the recorded `root`.
The comparison MUST decode the path, use forward slashes, drop the leading `/` before a drive letter and compare the drive letter case-insensitively.
When the console file is not under `root`, the console MUST show a visible warning that it was generated in `<root>` but is open from another folder.
A page served over another protocol MUST NOT warn.

#### Scenario: A console copied to another folder warns
- GIVEN a console whose `root` is `C:/work/LC_programas-session`
- WHEN it is opened from `file:///C:/elsewhere/domaiNN_console.html`
- THEN a visible warning MUST name `C:/work/LC_programas-session`

#### Scenario: A console inside its root stays quiet
- GIVEN the same console
- WHEN it is opened from `file:///c:/work/LC_programas-session/domaiNN_console.html`
- THEN no warning MUST be shown

### Requirement: Copies of one domaiNN keep separate drafts
When an origin exists, the draft store key MUST end with `::copy:` followed by the origin `root`.
Without an origin the key MUST be unchanged.
Drafts saved under an earlier key MUST NOT be migrated: they stay unused.

#### Scenario: Two copies do not share drafts
- GIVEN two consoles of one domaiNN exported from different roots
- WHEN each console opens
- THEN each MUST read and write its own draft store, and a draft typed in one MUST NOT appear in the other

#### Scenario: A console without an origin keeps its key
- GIVEN a console exported with `--no-origin`
- WHEN it opens
- THEN its draft store key MUST be the one it had before this change

### Requirement: regenerate_console reports the copy it wrote
The `regenerate_console` result MUST carry the origin of the console on disk in `console.origin`.
For an unchanged console it MUST be the stamp that console already holds.
A model-scoped console, which carries no origin, MUST leave the field absent.
The tool description MUST list the field.

#### Scenario: A regenerate names its copy
- GIVEN a domaiNN in a linked worktree
- WHEN `regenerate_console` writes the domain console
- THEN `console.origin` MUST equal the `nn-origin` slot of the written file

#### Scenario: An unchanged console reports the stamp it holds
- GIVEN a console that is up to date and was stamped at an earlier commit
- WHEN `regenerate_console` runs
- THEN the status MUST be `unchanged` and `console.origin` MUST be the earlier stamp
