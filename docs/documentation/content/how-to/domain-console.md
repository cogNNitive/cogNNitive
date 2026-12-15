# Use the domain console

The **domain console** is the window into your domaiNN: a single, self-contained page where you browse your kNNowledge and review proposed changes. It opens in your browser and needs no server, no network, and no install.

## Ask your agent to open it

You do not build or export the console. Ask your agent:

> Open the console for Aurora.

> Show me my domain.

The agent generates the page (or reports that it is already up to date) and opens it in a browser tab. The console is one file — `domaiNN_console.html` at the domain root — that carries everything it needs inside it, so it keeps working even after you archive it or move it to another machine.

## What you see

- **Your kNNowledge** — every document in the domain, with its concepts and elements.
- **Concept colors and icons** — each concept gets a stable color and icon, so the shape of a document is readable at a glance.
- **A review view** — where a proposed change appears as a diff you can inspect before approving it.

## What you do there

Search accepts filters such as `model:business-model`, `concept:Task`, and
`blueprint:projects`. Model, concept, and blueprint filters match complete names or
identifiers, ignoring case; use `|` to select alternatives, for example
`concept:Task|Decision`. Existing links using a partial model or concept name need
the complete name. Combine alternatives with uppercase `OR`, as in
`(status:open OR status:paused)`. Ordinary lowercase `or` is search text.

`has:owner` finds values and `!has:owner` finds empty values, including empty lists.
`is:active` and `is:closed` use the concept's declared lifecycle; elements without a
known lifecycle state match neither filter.

Use **Copy link** in the filter bar to share the current view, search, and sort.
The recipient needs access to the same console file and its underlying domaiNN data.
An element link can reveal an element outside the active filter; the console says so
and keeps the filter in place.

The console is where the review half of every change happens. When your agent proposes a change, the console opens showing it as a diff. You read it, and you can add your own drafts — edit a field, leave a comment, or add a new element. When you are happy, you approve back in the chat with your agent (replying **OK**), and the agent applies the change. See [Review changesets](review-changesets.md).

The console is **static**: it cannot talk back to your agent on its own, so approvals always travel through the conversation. That is what makes it safe to archive.

The console has ONE button for everything you hand back, at the top right. Its label states what is pending — *Send 2 changes + 1 action*, or *Nothing to send* — and while anything is unsent it turns red and the browser warns before you close or reload the tab. Opening it is the only thing it does: it never sends anything by itself, and hovering it reveals nothing extra.

The menu holds the three ways back, in the order you need them, each with the line that says what it produces:

- **Send** writes the console file with everything inside it: your model changes and your run requests travel in the same file, which your agent imports once with `import_console`.
- **Copy prompt** is the fallback for an environment where you cannot attach a file: it copies the agent prompt, instructions plus the embedded change document, so your agent can apply the same work from the chat.
- **Review what you send** opens the read-only list of what will be sent, with the applied history beside it, the generated `_changes_NN.md` document, and per-item discard or revert.

Nothing in that menu applies anything: your reviewer identifier names you as the author of the change document, and the work lands only when the agent imports the file.

A draft that names an element the console's payload does not hold makes **Send** refuse, opening the review list with the reason: the file would be rejected on apply, so it is never produced. **Copy prompt** still lists that draft under **Blocking Problems**, next to the changeset it embeds, so you can correct it before copying.

## Connect your domaiNN folder and reload from disk

At the bottom of that same menu, a **domaiNN folder** block shows whether the console is connected to the folder of this domaiNN (Chrome or Edge only):

- `Connected: <folder name>` or `Not connected`. **Connect domaiNN folder** opens the browser's folder picker and accepts only the folder of this domaiNN. **Re-authorize** appears when the browser wants you to confirm access again; the browser only asks on a click.
- **Disconnect** forgets the domaiNN folder in this browser. Nothing on disk changes, and folders you authorized for an [app](../reference/apps.md) stay. Saving to `changes/` then asks for the folder again, as before you connected it.
- **Reload from disk** re-reads `domaiNN_console.html` from the connected folder and restarts the console on it, without reopening the file. Use it after your agent applied your changes and regenerated the console. It replaces the whole model, schema, view data and configuration the page boots from.

What a reload keeps: your **drafts** (nothing is sent or dropped), your reviewer name, the search text, the tab you were on and the selected element, as far as they still exist in the new model. It never loads new **code**: if the file on disk carries a newer console engine, newer views or newer app code, the console says so after reloading ("reopen it to use that"), and you then reopen the file in the browser. If the file is missing, belongs to another domaiNN, is unreadable, or the browser refuses permission, an error says why and nothing changes: the page and your drafts stay exactly as they were.

The reload is always manual: the console never swaps itself when a file changes.

## Works offline

Because the page is self-contained, you can open it directly from disk — no web server required — and it keeps working with no toolchain installed. That is also what makes it a durable deliverable you can hand to someone else.

## See also

- [Review changesets](review-changesets.md) — the workflow the review view serves.
- [Agent skills overview](../skills/README.md) — the console skill and custom views.

## Under the hood

The agent compiles and opens the console through the `nn-mcp` server (or the console export script when running from a checkout). See [MCP tools](../reference/mcp-tools.md).
