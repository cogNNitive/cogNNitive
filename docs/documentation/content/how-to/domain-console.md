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

The console is where the review half of every change happens. When your agent proposes a change, the console opens showing it as a diff. You read it, and you can add your own drafts — edit a field, leave a comment, or add a new element. When you are happy, you approve back in the chat with your agent (replying **OK**), and the agent applies the change. See [Review changesets](review-changesets.md).

The console is **static**: it cannot talk back to your agent on its own, so approvals always travel through the conversation. That is what makes it safe to archive.

The console has ONE button for everything you hand back, at the top right. Its label states what is pending — *Send 2 changes + 1 action*, or *Nothing to send* — and while anything is unsent it turns red and the browser warns before you close or reload the tab. Opening it is the only thing it does: it never sends anything by itself, and hovering it reveals nothing extra.

The menu holds the three ways back, in the order you need them, each with the line that says what it produces:

- **Send** writes the console file with everything inside it: your model changes and your run requests travel in the same file, which your agent imports once with `import_console`.
- **Copy prompt** is the fallback for an environment where you cannot attach a file: it copies the agent prompt, instructions plus the embedded change document, so your agent can apply the same work from the chat.
- **Review what you send** opens the read-only list of what will be sent, with the applied history beside it, the generated `_changes_NN.md` document, and per-item discard or revert.

Nothing in that menu applies anything: your reviewer identifier names you as the author of the change document, and the work lands only when the agent imports the file.

A draft that names an element the console's payload does not hold makes **Send** refuse, opening the review list with the reason: the file would be rejected on apply, so it is never produced. **Copy prompt** still lists that draft under **Blocking Problems**, next to the changeset it embeds, so you can correct it before copying.

## Works offline

Because the page is self-contained, you can open it directly from disk — no web server required — and it keeps working with no toolchain installed. That is also what makes it a durable deliverable you can hand to someone else.

## See also

- [Review changesets](review-changesets.md) — the workflow the review view serves.
- [Agent skills overview](../skills/README.md) — the console skill and custom views.

## Under the hood

The agent compiles and opens the console through the `nn-mcp` server (or the console export script when running from a checkout). See [MCP tools](../reference/mcp-tools.md).
