# Usability audit checklist

Distilled from the console/agent handoff simulations of December 2026 (issue #1737): about
thirty findings across five retests. Each heuristic names the friction that taught it.

## A. Heuristics (apply at every turn boundary)

A turn boundary is any moment the work passes between the person (console) and the agent (chat),
and any moment a page changes after a click.

| # | Heuristic | Ask yourself | Taught by |
|---|---|---|---|
| H1 | **Whose turn** | Do the page and the agent's reply both say whose turn it is? Is the handoff addressed to the executor of the step (person or agent), not always to the person? | the parent handoff told a person to "go back" for an agent step |
| H2 | **One route, true labels** | Does the copy name controls that exist, with their real names ("Copy N changes", not "Send")? Is there ONE way described, or two overlapping messages? | four overlapping copy-dialog messages; "Press Send" vs the real button |
| H3 | **Forms show their fields** | When the procedure needs data, do the fields appear in the console? Is completion blocked, in person-facing words, while a required field is empty? | `fills::` fields; `FILLS_INCOMPLETE` shown as agent text |
| H4 | **Prose matches the buttons** | If the step text promises a choice ("approve or request correction"), is there one button per choice? | steps promising branches but showing only "Mark as done" |
| H5 | **Feedback after every action** | After Run, Mark as done, Copy, import: is there a visible confirmation, a link, a next action? Does the UI wait for what it must wait for (a requested run)? | "Run" with no feedback; "Mark as done" before the called run existed |
| H6 | **Called procedures** | Is the called run reachable by a link with its name, status and whose turn? Is the return path to the caller clear? What shows when the called run is cancelled, completed, or decided differently from the parent? Can a duplicate be started by following the instructions? | NEW-1, NEW-2, NEW-6, NEW-9, NEW-11 |
| H7 | **Data flows forward** | Does the next step know what the previous one decided or filled, without the person retyping it? | NEW-4 (`step.previous`) |
| H8 | **One name per thing** | Same procedure title in the banner, the run header, the button and the handoff? Same run label everywhere? No "Actor: agent" on a step that is the person's? | N7, NEW-10 |
| H9 | **Errors in plain words** | When a request is rejected, stale, held or paused, does the person see why, who and when, in their language, on the step? Does agent-facing text (error codes, raw ISO times, "record resume first") leak to the person? | N2, pause banner, raw runner text |
| H10 | **Nothing typed is lost** | Does text survive a redraw, a focus change, a reload, a failed apply, a partial import? Does a silent close (Copy with no name set) lose the action? | NEW-7 (focus lost), NEW-12 (silent Copy), failed `run_start` drafts staying in storage |
| H11 | **Recovery and idempotence** | Reload mid-step, open a stale deep link, import the same file twice, resume a paused run: does the person land where they were, and is a repeat harmless and explained? | F4 (caller lost on reload), N9, stale `step=` link |
| H12 | **First-timer test** | Could someone who has never seen the tool finish by following only on-screen and chat text? Is there a name to set, a button to find, a jargon word to guess? | the whole simulation's brief |
| H13 | **Console and chat parity** | Where a step can be done either way, does the agent say so up front and is the experience equivalent? | the brief of the original simulation |
| H14 | **The agent's last message** | Does every agent reply that hands over a turn start with the banner, carry the deep link in a fenced block, and end with the handoff message verbatim? | `nn-procedures` §5.7 |
| H15 | **Freshness** | After a write, can the console be stale for a moment (`console_regenerating`)? Does the person get told to reload, or a wrong view with no warning? | F9, `console_fresh` |

## B. Stress scenarios (run what the procedure allows)

1. **Happy path**, taking the first branch at each decision.
2. **Non-default branch** at every decision (the first branch hides most of the graph).
3. **Person starts the run** from the console (Run, then Copy, then the agent imports), and the
   agent starts it (the person opens the link).
4. **Reload** the console mid-step, mid-form, and right after pressing Run on a called procedure.
5. **Save and re-import the console file** (`download`, then `import_console path=…`), and the
   paste-only route (`clip`, then `import_console changeset=…`); compare what each applies.
6. **Import twice**: the second must be harmless and say so.
7. **Pause and resume** from the agent; read the banner on the paused step.
8. **Called run states**: open, completed (return to the parent), cancelled, and finished with a
   decision different from the parent's.
9. **Stale deep link**: open a link to a step the run already left.
10. **No name set**: a fresh profile, press Copy without entering "Who are you?".
11. **Empty and invalid input** in a form field; a field left empty on "Mark as done".
12. **Refused request**: make the agent move the step, then import the person's request for it.
13. **Loop**: a decision that sends the run back; the attempt count and the limit message.
14. **Wrong-order actions**: Mark as done on a call step before running the called procedure.

## C. Severity

| Severity | Meaning |
|---|---|
| **blocker** | The person cannot finish without outside help, or work is lost |
| **high** | They finish only after an unexplained agent round trip, a wrong guess, or a repeated action |
| **medium** | They hesitate: copy is unclear, feedback is late, a name differs between places |
| **low** | A nit: wording, spacing, a redundant message |

A finding that loses data is at least **high**. A finding seen only in code, or not reproduced
in the browser, is marked **unverified** whatever its severity.
