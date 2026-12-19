# Report template

Plain language. One section per simulated procedure, then the cross-procedure summary. Link every
unit you name with a console deep link into the sandbox copy (`nn-navigation` §0) and say it is the copy.

```markdown
# Usability audit: <domaiNN name>, <date>

**Scope:** <procedures simulated> · **Environment:** copy at `<audit dir>/domain`, empty HOME,
fresh browser profile, console <version> over http · **Coverage:** full | partial (<why>)

## <procedure title> (`<procedure id>`)

**Verdict:** <finished or blocked at step X>. <N> agent round trips, <N> console turns.
<One or two sentences: where it hurt most.>

### Blockers
| # | The person saw | They needed | Severity | Evidence | Suggested improvement |
|---|---|---|---|---|---|

### Confusing copy
(same columns)

### Missing feedback
(same columns)

### Inconsistent naming
(same columns)

### Data-loss risks
(same columns)

## Across procedures
1. <the three strongest findings, one line each, with the row ids>
2. <what worked well, in one or two lines: keep it>

## Not exercised
<scenarios skipped and why: not allowed by the procedure, no browser, time>

## Where the evidence is
`<audit dir>/notes.md`, screenshots in `<audit dir>/shots/`.
```

Leave a group out (do not print an empty table) when it has no rows, but keep its name in the
"Across procedures" line if it was checked and clean.

## One filled row

| # | The person saw | They needed | Severity | Evidence | Suggested improvement |
|---|---|---|---|---|---|
| D1 | After pressing "Copy 1 change" with no name set, the dialog closed and nothing was copied | To know a name is required | high (data-loss risk) | run `admin-process-invoice-…`, step `invoice-check`, clicked "Copy 1 change", `shots/step-2.png` | Block the button with an inline "Enter your name to send" |

Rules for rows:

- **The person saw** is what is on screen or in the agent's reply, quoted. **They needed** is the
  outcome, not the fix.
- **Evidence** always names the run id, the step slug and what was clicked or called. No run and
  step means the row is marked **unverified**.
- **Suggested improvement** is one concrete change a developer can build or a procedure author can
  make, not "improve the copy".
