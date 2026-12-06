# Security policy

cogNNitive runs on your machine and writes to a workspace you own. Most of what
goes wrong is not an "exploit" in the remote-server sense: it is a tool touching a
file you did not mean it to touch, or trusting a blueprint or a source from
somewhere you did not check. This page says how to report that, and what the
project already guarantees so you can judge the risk yourself.

## Reporting a vulnerability

**Do not open a public issue for a security problem.** Report it privately to
**lucas@lucascervera.com** with:

- what you ran (the tool, skill or command) and against what workspace;
- what you expected versus what happened;
- the smallest reproduction you can manage, and the version (`nn-mcp` version, or
  the commit if you build from source).

This is a single-maintainer project, maintained in the open. You will get an
acknowledgement, an honest assessment (including "this is by design and here is
why"), and credit in the fix unless you ask otherwise. There is **no bounty
program** and no guaranteed response time; do not treat silence as a decision.

If the issue is already public (a leaked credential, a dependency advisory that
affects you), say so in the same message and the fix goes first.

## What counts as a security issue here

- A path escape: a tool writing or reading outside the workspace root you gave it.
- A blueprint, package or source that can make a tool execute code, or write where
  it should not.
- Secrets: a credential, token or personal data committed by the tooling, or a
  sidecar that captures one.
- The install path (`skills-manager`, the MCP registration) overwriting or
  hijacking something you did not ask it to touch.
- Dependency advisories reachable through `nn-mcp`, `nn-core` or the skills.

Not a security issue, and reported as normal bugs: wrong output, a validator
false positive, a console rendering glitch.

## What the project already promises

These are enforced, not aspirational. Read them before deciding a behaviour is a
vulnerability:

- **No code execution from data.** `_NN.md` files are declarative. Opening a
  domaiNN never runs anything (README, "What cogNNitive is NOT").
- **Nothing is deleted without consent.** A change that would lose information is
  refused or reported, and is applied through a changeset you review.
- **Read-only is declared.** Every `nn-mcp` tool states whether it writes, so a
  client can gate on it.
- **Your data stays readable.** Markdown on disk, no private store, no encryption
  you do not control.
- **Upgrades warn, they do not rewrite silently.** See the
  [upgrade contract](https://cognnitive.com/documentation/#/content/concepts/upgrade-contract).

The software is provided **"AS IS", without warranty of any kind**, under the MIT
licence ([LICENSE](LICENSE)). Nothing in this page changes that licence or adds a
warranty: it explains how to report a problem and how to judge the risks the
project does not hide.

## Hardening your own workspace

- Point `nn-mcp` at the domaiNN you mean, and check the `root` it reports.
- Read a blueprint from a third party before installing it, the way you would read
  a script.
- Keep the workspace in git, or take a snapshot before a change you cannot undo.
- Review the diff of a changeset before applying it; that review is the actual
  security boundary.
