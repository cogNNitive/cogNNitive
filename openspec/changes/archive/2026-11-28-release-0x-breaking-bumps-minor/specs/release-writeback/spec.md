# Delta for release-writeback

A breaking commit on `nn-mcp 0.64.2` planned `1.0.0`, because a `!` in a subject line was enough to
raise the major digit unconditionally. Nobody chose that version: two `refactor(...)!:` subjects in
one merge spent the project's first stability promise on the project's behalf, and the only way back
would be rewriting `main`. A 0.x series is exactly the window in which that promise has not been
made yet, so the breaking digit there is the minor one, and `1.0.0` stays something a maintainer
decides.

## MODIFIED Requirements

### Requirement: A package key's version is derived and written back before its tag

The version of `nn-mcp` and `nn-console` MUST be derived from the commits that touched their release paths since their last tag: a breaking change is major, any `feat` is minor, anything else is patch.
A breaking change on a key whose current version is `0.x` MUST raise the minor instead of the major, because that series makes no stability promise and `1.0.0` MUST remain a deliberate decision rather than a consequence of a `!` in a commit subject.
The derivation MUST NOT produce `1.0.0` from a `0.x` version, and MUST resume ordinary semver from the first `1.x` version onward.
That version MUST be written into the key's `package.json` and propagated by `sync:versions` in the bookkeeping commit, before the tag exists, so `version-agreement` still holds at publish time.
A change MUST NOT be required to move a release version for its own gate to pass.
The tag shape (`<key>-v<major>.<minor>.<patch>`) MUST NOT change, because consumers resolve it.

(Previously: a breaking change was major unconditionally, so a breaking commit on `0.64.2` planned `1.0.0`.)

#### Scenario: A breaking change lands on a 0.x key

- GIVEN `nn-mcp-v0.64.2` is the highest tag
- WHEN a merge contains `refactor(nn-mcp)!: make hydration read-only`
- THEN the planned version is `0.65.0`
- AND no `1.0.0` is cut

#### Scenario: A BREAKING CHANGE footer on a 0.x key

- GIVEN `nn-mcp-v0.64.2` is the highest tag
- WHEN a merge contains a `fix` whose footer is `BREAKING CHANGE: the frozen shims are gone`
- THEN the planned version is `0.65.0`

#### Scenario: A breaking change after 1.0.0

- GIVEN `nn-mcp-v1.4.2` is the highest tag
- WHEN a merge contains a breaking commit
- THEN the planned version is `2.0.0`

#### Scenario: A feature on a 0.x key

- GIVEN `nn-console-v0.65.2` is the highest tag
- WHEN a merge contains `feat(console): a bounded retry`
- THEN the planned version is `0.66.0`
