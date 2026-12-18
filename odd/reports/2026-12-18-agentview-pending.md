# AgentView sweep: approved-but-unbuilt work and unreported issues (2026-12-08 to 2026-12-18)

Ground truth: `origin/main` at `c10fa2b2e` (fetched 2026-12-18), plus `gh issue list --state all` in
`cogNNitive/cogNNitive` and `cogNNitive/_bluepriNNts`. Read-only analysis. No issues were filed and no
code changed.

## Coverage and limits (read this first)

- **Sessions listed: 320.** `list_sessions(active_since=2026-12-08T00:00:00Z, include_one_shot=true)`,
  four pages, no cursor left. About 275 are in the cogNNitive and _bluepriNNts projects; the rest
  are unrelated scratch sessions or other repos (lucascervera.com, PMBOK_NN, LC_programas).
- **Sessions screened: 320 by keyword, about 50 by turn-level reading.**
  - Keyword screen: every session's full text (user and assistant turns, thinking, tool results)
    was searched, top-level scope, from 2026-12-08, for approval phrases ("adelante", "hazlo",
    "apruébalo", "Sí, hazlo", "Aprobado", "fuera del alcance") and bug phrases ("no funciona",
    "no aparece", "no se ve", "está roto", "NO IMPLEMENTADO", "queda pendiente"). Each hit was opened
    in context. Searches were capped at 15 to 40 hits, so a very frequent phrase is sampled, not
    exhausted.
  - Turn-level read: opening and closing turns of about 50 sessions, picked from the hits and from
    titles.
  - The other roughly 270 sessions were not read turn by turn. About 190 of the 320 are top-level
    sessions (not child, not one-shot) in the two main projects.
- The AgentView semantic index is not configured (hybrid fell back to keywords) and one regex search
  timed out (HTTP 504). Recall for approvals is still partial: an approval worded differently ("ok",
  "vale", "me parece bien", an accepted option) is found only if the surrounding text matched a
  query. A smaller table is not proof that nothing else is pending.
- Most candidates died on verification: they had landed on `main` or were already tracked. That is
  recorded in the appendix so nobody re-checks them.
- Respected YAGNI list: `latestAppliedAt` shortcut, no-console-regen-per-apply and graded console
  history appear nowhere below.

## A. Approved by the maintainer, not implemented on origin/main

| id | title | evidence session | verification on origin/main | proposed home | effort |
| --- | --- | --- | --- | --- | --- |
| A1 | The person-turn hand-off message carries only the fenced `file://` console URL; the maintainer asked for an HTTP (`serve-console`) link **and** the `file://` fallback in every hand-off, and called it "MUY importante" | `codex:01a28401-6860-7d22-86dc-309498e654b0`, ord 850, item 6 ([web](http://127.0.0.1:8080/sessions/codex/01a28401-6860-7d22-86dc-309498e654b0)) | `iNNfo/packages/nn-mcp/src/tools/procedure-handoff.ts` (`personTurnMessage`, commit `edfc718bf`, #1677) emits banner, one fenced `consoleUrl`, a refresh note and document `file://` links. `runConsoleUrl` (`procedure-banner.ts:62`) returns a `file:` URL. `git grep "http://" -- procedure-handoff.ts procedure-console.ts` finds nothing. `gh issue list --search "serve-console hand-off"` finds nothing. The rest of item 6 (banner, `console_fresh` note, document links) did land | issue (small, `nn-mcp`) | S |

Items I expected to find here and did not (all landed or never approved) are in the appendix.

## B. Observed in sessions, still present, not reported as an issue

| id | title | evidence session | verification on origin/main | proposed home | effort |
| --- | --- | --- | --- | --- | --- |
| B1 | `LEGACY_EXECUTIONS_DOMAIN` (and the `LEGACY_WORK_STEP` hint) tell the user to run `node skills/nn-update/scripts/migrate-domain.js ...`. That is a repo-relative path. In a user domaiNN the skill is installed at `~/.agents/skills/nn-update/scripts/` (as `skills/nn-update/SKILL.md:133` itself documents), so the command as printed cannot run | `65b02a2e-60db-4401-a87c-9cff274fe755` (error captured by the 2026-12-15 friction digest; [web](http://127.0.0.1:8080/sessions/65b02a2e-60db-4401-a87c-9cff274fe755)) | `iNNfo/packages/nn-mcp/src/tools/procedure-state.ts:179` (`LEGACY_MIGRATION_DETAIL`) and `check-workspace.ts:783` carry the relative path; `migrate-domain.js` does accept `--import-as-source` / `--new-domain-dir`, so only the path is wrong. `gh issue list --search "migrate-domain"` returns #755, #637, #1527, #542, none about this message. Not verified: whether the engine resolves `skills/...` for some installs, so check one real install before fixing | issue | S |
| B2 | "Start this step" is still a separate click on a human step that cannot be answered in one go (several outputs, no single outcome). The maintainer called announcing the start of a step "unnecessary bureaucracy"; the agent left the decision "does start always travel with the answer?" open | `codex:01a28401-6860-7d22-86dc-309498e654b0`, ord 850, item 5; `98a06a65-b641-4bd6-aad5-8344128d2274` (thinking mentions wiring item 5, but that session shipped #1686 only) | `render-procedure-stepper.js:4720` and `:7581` still render the Start action when `!startFirst && askable.indexOf('start') !== -1`. Commit `2b3f1e30b` only removed the bare Start for an unstarted step with one exit. `gh issue list --search "Start this step"` finds only closed #1614 and #1603, unrelated | backlog (needs a maintainer decision first, then an issue) | M |
| B3 | PR #1674 (core skills + `nn-procedures`, merged as `2de8826c4`) closed with two admitted gaps: (a) the functional flow of the 17 distributed procedures was never reviewed, only their structure; (b) the update, hydrate and "runs in a real domaiNN" chain was proven only for the `procedures` bluepriNNt, not the other eight core bluepriNNts | `codex:01a284a9-c01a-7263-ab81-b48786bed34f`, ord 241 ([web](http://127.0.0.1:8080/sessions/codex/01a284a9-c01a-7263-ab81-b48786bed34f)) | Merge confirmed in `git log origin/main`. `gh issue list --search "procedures review hydrate real domain 1674"` returns nothing; no issue mentions the 17-procedure functional review. This is the agent's own account of its coverage, not a reproduced defect | issue (single grouped follow-up) | M |
| B5 | After the coNNtent Pipeline 2 rework, two tests of the retired coNNtent console view still exist and the blueprint manifest was not regenerated. The agent flagged both as "non-blocking, for later": the next publish of the `coNNtent` bluepriNNt needs them updated and `blueprint.json` rebuilt with the packaging procedure | `antigravity-cli:911ac851-73e9-4bdd-93ca-d4d75801ce6e`, ord 218 ([web](http://127.0.0.1:8080/sessions/antigravity-cli/911ac851-73e9-4bdd-93ca-d4d75801ce6e)) | In `cogNNitive/_bluepriNNts` `main` (`gh api .../git/trees/main`): `coNNtent_NN/dev/tests/repo/test/console-conntent-view.test.mjs`, `coNNtent_NN/specs/bluepriNNts/coNNtent/skills/nn-conntent/test/console-dashboard.test.mjs` and `.../coNNtent/blueprint.json` all exist. `gh issue list -R cogNNitive/_bluepriNNts --state all --search "console-conntent-view console-dashboard pipeline 2 tests"` returns only test issue #2; open issues there are #43, #28, #24, none about this. Not verified: whether those tests fail today (not run) | issue in `_bluepriNNts` (or a checklist line for the next coNNtent publish) | S |
| B4 | Stale comment after the "Dim untaken" toggle was removed: `nn-ui.css:13507` still says "only while \"Dim untaken\" is on". The toggle is gone and `dimOff` is hard-wired to `true` (`render-procedure-stepper.js:6675`) | `codex:01a28401-6860-7d22-86dc-309498e654b0`, ord 850, item 4 | `git grep -n "Dim untaken" origin/main` hits only that CSS comment | drop (fold into the next console PR that touches `nn-ui.css`; not worth its own issue) | S |

## Appendix: verified as already done (do not re-raise)

| Candidate | Session | Where it landed or is tracked |
| --- | --- | --- |
| Human step with no `step_type` showed only "Start this step" (buyer-persona item 1) | `codex:01a28401-...` ord 850 | `2b3f1e30b` (#1678), `startFirst` logic in `render-procedure-stepper.js` |
| Completing the last human step jumped back to step 1 and skipped the hand-off dialog (item 2) | same | `2b3f1e30b`: `lastWalkedOf` present in `render-procedure-stepper.js` |
| Done steps indistinguishable (item 3, `.ptv-done-mark`) | same | `2b3f1e30b`, `nn-ui.css` |
| Remove the "Dim untaken" toggle, always dim (item 4, maintainer proposal) | same | `2b3f1e30b` body: "the Dim untaken toggle is gone"; residue is B4 |
| Pasted changeset has no import route (item 8) | same | `0c56a4073` "import a pasted changeset with import_console" (#1686, merged) |
| Hand-off banner, `console_fresh` and document links (item 6, first half) | same | `edfc718bf` (#1677); only the HTTP link is missing, see A1 |
| Active MCP regenerates the console with an older bundle and undoes fixes (item 7) | same | Not reproducible from source: `console-refresh.ts` has no bundle source of its own; it follows the installed MCP, so it clears when the MCP is updated (nn-mcp releases). Not an issue unless it recurs after an update |
| Knowledge, Navigator, Explorer unification ("adelante con la implementación... y mergea") | `c195c4cd-53c1-4331-a4ef-4f5f55484b34`, `codex:01a284ad-c366-7ac3-b3ef-8d3b8b0c5433` | `9659de3cd`, #1678 |
| Unify the two procedure lists, enable facets, drop the Open column (maintainer YES to four changes, Order 14) | `opencode:ses_d808c9e01ffeEPEGXSRJqzSY2q` | Superseded: `renderBlueprintProcedures` and `console-view-procedure.js` no longer exist on `main`; the Navigator replaced the Procedures view (#1678, #1683) |
| Configurable hierarchy axis ("adelante con todo") | `antigravity-cli:04799577-74fd-4ec9-b4de-2a222c7c2448`, `5c3d7787-c03e-41c9-8f9b-803f9ef21d8d` | #1661 merged; the default-axis spec change is deferred on purpose as #1663 (open) |
| coNNtent view chain (`f7d8749a` item 4) | `5c3d7787-c03e-41c9-8f9b-803f9ef21d8d`, ord 40 | Needed no change; verified on the real coNNtent console |
| Run vs definition visual distinction | `15c54463-f04a-41d4-89c1-a3be5a41f9b2` | `56b2e3c5b`, `10ca97ff3` (#1685) |
| `&step=` deep link ignored | `antigravity-cli:c69f8d34-13fb-4402-8ca4-0c16d9e45d19` | Tracked: #1638, #1639 (open); #1662 does not fix the read path |
| O(n^2) hierarchy-axis perf follow-up | `9e55accc-d1d7-4003-b1f7-0b6cd6b738f5` | Tracked: #1667 (open) |
| `#navigator&focus=` emitters migration | `5b0351ae-6154-42e5-83f0-1e28410d0964` | Tracked: #1669 (open) |
| Flaky `blueprint-deliver` test 9 | `9e55accc-...` | #1659 closed by #1668 (`38575e08`) |
| `procedure_record` element artifact on pre-existing content | `codex:01a2806d-08e0-70c1-81ac-3cb7d7d36fad` | #1640 closed |
| Domain users design and implementation | `8543451d-5c5f-412c-8ed1-b13bbb0bd70b` | #1637 closed |
| Run `caller` on the procedure run header | `4e62ae1f-dc27-4010-aec9-8d63b1800a38`, `12c376ed-8a9f-4a2c-ae94-8988384d6760` | PR #1688 open (in flight); maintainer "Sí, apruébalo así y lanza a Sonnet" |
| "Hazlo" to move the template info from the header popover into Domain Versions | `opencode:ses_d81420a89ffeaF7blb6ysKwgMu` | PR #1649 merged 2026-12-16 |
| Concept filter in the Navigator showed every concept | `opencode:ses_d8090f46effeVCpDdgQIhDqemt` | PR #1653 merged (`40815321f`) |
| "Aprobado, hazlo" / "hazlo": upstream report that a domain's `usage` id collided across 7 documents | `opencode:ses_da562fc9fffeIW3sCPGYPhkeXJ` | #1477 (closed) |
| "Aprobado, hazlo" on pinning T3's owner thread instead of rotating it to the first foreign run | `opencode:ses_d8f6a2b3affeDz2911fenlGVxF`, ord 265 | Not a cogNNitive change: the agent said it needs a change in the T3 Code app. No repo item |
| Rehydrate PMBOK, intake and LC_programas domaiNNs ("hazlo") | `opencode:ses_d85f7f63effeLCS5i4AFTwKmf0`, `opencode:ses_d8c09a5c6ffeuJ4CF7MBSaBKpv` | `_bluepriNNts` PRs #33, #47 merged; #43 (open) tracks the remaining copies |
| Gmail export script rewrite on GmailApp/DriveApp | `claude ba73354f-c436-4761-89d6-d7bae41955c0` | `_bluepriNNts` PR #46 closed unmerged on purpose: "the maintainer decided to stop work on the iNNtake Gmail export channel (2026-12-16)". Not a gap |
| Hand-off message appears only for steps that declare `executor:: human` | `98a06a65-b641-4bd6-aad5-8344128d2274`, ord 129 | Stated limit, accepted by the maintainer ("de acuerdo, se queda como está") for the TestLab run. Not a defect |

## Not listed on purpose

- Innovation domaiNN `fb-001` run (`5b0351ae-...` ord 509): the maintainer's "adelante" went to a
  session working in `_bluepriNNts`. Checked: `gh pr list -R cogNNitive/_bluepriNNts --state all`
  has no fb-001 PR, and `gh api repos/cogNNitive/_bluepriNNts/branches` lists no `innovation/fb-001`
  (the compare call returns 404). The orchestrator says the run is still at step 4/9, so a missing
  PR is expected and not a gap.
- `thread.metadata.update` failures when binding a thread to a worktree
  (`codex:01a2849d-2cef-74b3-9966-a49446ed7dc8`): a T3 Code harness fault, not a cogNNitive defect.
- Open `_bluepriNNts` issues #28, #43 and #24 are already tracked.
