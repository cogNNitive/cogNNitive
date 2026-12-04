# Apps (experimental)

> [!WARNING]
> Apps are an **experimental proof of concept**. The file layout, `app.json` and the console
> API described here can change without notice, and only the `browser` runtime exists.

An **app** is an independent unit that lives in `apps/<app-id>/` of a bluepriNNt package. Today it
is a console view with two extras: a consent notice before it first renders, and a small API for
configuration and folders. The `apps-demo` bluepriNNt ships one, `file-lister`.

```
apps/
  file-lister/
    app.json    # what the app is, what it may do, what it can be configured with
    view.js     # its UI: a console view (classic script calling registerView)
```

A view is a presentation surface; an app can do broader things. Only the view part is built.
`view.js` is trusted code with full access to the page, exactly like any other console view, and
the exported console lists it in its header comment.

## app.json

```json
{
  "id": "file-lister",
  "name": "File lister",
  "description": "Lists the files found in one folder of this domaiNN.",
  "runtime": "browser",
  "permissions": [{ "kind": "read", "folder": "folder" }],
  "config": { "folder": { "type": "folder", "default": "sources" } }
}
```

| Field | Meaning |
|---|---|
| `id` | Slug; must equal the folder name and becomes the view id. |
| `name`, `description` | Shown in the tab and in the consent notice. |
| `runtime` | `"browser"` is the only value that runs. `"process"` is reserved and rejected with `runtime "process" is not supported yet`. |
| `permissions` | What the app declares it can do: `{ "kind": <level>, "folder": <config key> }`. |
| `config` | Per-app settings, `key -> { "type": "string" \| "folder", "default": "<text>" }`. |

The export fails, naming the file, when `app.json` is invalid: unknown keys, an unknown
permission kind, a `folder` that is not a `folder` config key, or an unsupported runtime.

## Permission levels

Responsibility is described by **capability**, never by who published the app. Levels, weakest
to strongest:

| Level | Plain meaning |
|---|---|
| `read` | Read the files of a folder. |
| `modify` | Create and change files in a folder. |
| `delete` | Delete files in a folder. |
| `execute` | Run scripts or commands. Always the highest-impact level, even when scoped to a folder. |

An app declaring only `read` for a folder receives a read-only directory handle (list and read,
no write, no delete). That limits what the app can reach through the API; it is **not** a
sandbox, because `view.js` still runs with full page access.

## Consent

Before the view of an app first renders in a console, the console shows a notice: the app is not
part of the Cognitive core, you are responsible for enabling it, and a plain list of its
permissions with the highest level. Nothing of the app runs until you approve.

The approval is kept in the browser's local storage, per domaiNN and app, together with the
permission set it covered.

- **Permission set changed** (anything added, removed or widened): the notice is shown again.
- **Only the code changed**: no new approval; the app shows a one-line info message once, with
  the new code hash.
- **Storage unavailable**: the notice is shown every time.

## Authorized access and revoking

Once an app is enabled, its view starts with an **Authorized access** panel, drawn by the console
(not by the app's `view.js`). It lists every declared permission with its level and, for a folder
permission, where the folder points: the name of the connected domaiNN folder plus the configured
relative path, for example `apps-demo-domain / sources / import`. While no domaiNN folder is
connected it says so and shows the relative path it will resolve to. The panel updates when the
domaiNN folder is connected or the app saves its config.

> [!NOTE]
> A browser exposes a folder handle's **name**, never its absolute disk path, so the console cannot
> show the full path. The panel says this too.

**Revoke access** removes the stored approval for this domaiNN and app and shows the consent notice
again at once, without a reload. The app view is not usable until you approve it again, and a
revoked app's `ctx.app` calls fail with the code `revoked`. Revoking does not disconnect the
domaiNN folder (the one "Save changes" uses) and does not touch `apps/<app-id>/config.json`.

## Configuration

Settings are saved in the domaiNN as `apps/<app-id>/config.json` (path relative to the domaiNN
root), through the connected domaiNN folder. Without that file the `default` values of `app.json`
apply. Writing needs the folder connected with write access, the same one "Save changes" uses.

## Runtimes

| Runtime | Status |
|---|---|
| `browser` | Implemented: File System Access in a Chromium browser, no server. |
| `process` | Reserved. Rejected by validation; no code exists for it. |

## Folder contract

An app never handles paths. It asks for a folder **by config key** and gets a directory handle:

```js
const dir = await ctx.app.folder('folder')
```

Errors carry a `code`: `no-folder` (no domaiNN folder connected), `permission-denied`,
`folder-not-found`, `invalid-path`, `not-declared` (the key has no permission in `app.json`), `revoked` (the approval was withdrawn).

| Resolver | Status | What the configured value means |
|---|---|---|
| **A** | Implemented | A path **relative to the connected domaiNN folder**, for example `sources/import`. Absolute and drive paths, `..`, and anything leaving the domain root are rejected by the resolver, not by the app. A missing folder is never created. |
| **B** | Planned | For consoles without a domaiNN: the user picks any folder with `showDirectoryPicker` and the handle is remembered. It will slot in behind the same `ctx.app.folder(key)` call. |

## Try it

Create a domaiNN from the `apps-demo` bluepriNNt, open its console in Chromium, open the
**File lister** tab, approve the notice, connect the domaiNN folder if asked, and press **Scan**.

## Related

- [Use the domain console](../how-to/domain-console.md)
- [bluepriNNts catalog](blueprints.md)
