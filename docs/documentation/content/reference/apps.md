# Apps (experimental)

> [!WARNING]
> Apps are an **experimental proof of concept**. The file layout, `app.json` and the console
> API described here can change without notice, and only the `browser` runtime exists.

An **app** is an independent unit that lives in `apps/<app-id>/` of a bluepriNNt package. Today it
is a console view with two extras: a consent notice before it first renders, and a small API for
configuration and folders. No bluepriNNt ships one yet: a blueprint author adds `apps/<app-id>/`
to their own package (see [A minimal app](#a-minimal-app)).

```
apps/
  my-app/
    app.json    # what the app is, what it may do, what it can be configured with
    view.js     # its UI: a console view (classic script calling registerView)
```

A view is a presentation surface; an app can do broader things. Only the view part is built.
`view.js` is trusted code with full access to the page, exactly like any other console view, and
the exported console lists it in its header comment.

## app.json

```json
{
  "id": "my-app",
  "name": "My app",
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

There is no `execute` level: an `app.json` that declares one is rejected (`permissions[0].kind
"execute" is not supported`).

The level is **enforced on the handle the app receives**, per folder key:

- `read`: a read-only handle (list and read; no write, no delete);
- `modify`: create and change files, but `removeEntry` rejects with `not-authorized`, on the folder
  and on every directory reached from it;
- `delete`: the full handle, including `removeEntry`.

That limits what the app can reach through the API; it is **not** a sandbox, because `view.js`
still runs with full page access.

## Consent

Before the view of an app first renders in a console, the console shows a notice: the app is not
part of the Cognitive core, you are responsible for enabling it, and a plain list of its
permissions with the highest level. The notice shows the folders the app would reach **as they are
now** (the value in `config.json`), not the manifest defaults. **Nothing of the app runs until you
approve**: its `view.js` is only defined when the page loads and is executed after your approval.

The approval is kept in the browser's local storage, per domaiNN and app, together with the
permission set, the code hash and the folder values it covered.

- **Permission set changed** (anything added, removed or widened): the notice is shown again.
- **Code changed** (a new `view.js` hash, even with the same permissions): the notice is shown
  again, saying the code changed.
- **A folder value changed** (for example `config.json` was edited outside the console): the notice
  is shown again, with the new value. A running app whose approved value changed fails with
  `consent-required` until the console is reloaded and the new value is approved.
- **Storage unavailable**: the notice is shown every time.

## Authorized access and revoking

Once an app is enabled, its view starts with an **Authorized access** panel, drawn by the console
(not by the app's `view.js`). It always shows:

- the declared permissions, each with its level;
- the **domaiNN folder** status, `Connected: <name>` or `Not connected`, with a **Connect domaiNN
  folder** button when it is not connected (and **Re-authorize** when the browser wants the
  permission confirmed again);
- **Authorized folders**: every folder the app can reach, with its level and name. A folder inside
  the domaiNN folder shows as `my-domain / sources / import (config "folder")`, or, while no
  domaiNN folder is connected, `will resolve to sources/import inside it`. A folder you added shows
  its name and has a **Remove** button;
- **Add folder…**, for apps that declare a folder permission.

> [!NOTE]
> A browser exposes a folder handle's **name**, never its absolute disk path, so the console cannot
> show the full path. The panel says this too.

### Adding and removing a folder

**Add folder…** opens the browser's folder picker, so you can authorize any folder on disk. The
picker is opened read-only for a `read` key, and with write access for a `modify` or `delete` key.
An app with several folder keys has one **Add folder for "<key>"…** button per key: a folder is
handed out at the level of the key it was picked for, not the highest level of the app. The handle
is kept in the console's IndexedDB, per domaiNN, app and folder name. **Remove** forgets that one
folder.

Browsers ask again for permission on a later visit. A stored folder that needs confirming shows
**Re-authorize**; it must be pressed by you (a click), because the browser only prompts then.

**Revoke access** removes the stored approval for this domaiNN and app, forgets **every** folder
you added for it, and shows the consent notice again at once, without a reload. The app view is not
usable until you approve it again, and a revoked app's `ctx.app` calls fail with the code `revoked`.
Revoking does not disconnect the domaiNN folder (the one "Save changes" uses) and does not touch
`apps/<app-id>/config.json`, so the folder inside the domaiNN comes back by itself.

The domaiNN folder status is shared with the console's own **domaiNN folder** block in the Send menu
(see [Use the domain console](../how-to/domain-console.md)): connecting, re-authorizing or
disconnecting it in either place updates the other at once. **Disconnect** there forgets only the
domaiNN folder; the folders you picked for an app stay authorized.

## Configuration

Settings are saved in the domaiNN as `apps/<app-id>/config.json` (path relative to the domaiNN
root), through the connected domaiNN folder. Without that file the `default` values of `app.json`
apply. Writing needs the folder connected with write access, the same one "Save changes" uses.

An app can save its own **string** settings with `ctx.app.saveConfig`, but **not folder keys**: a
folder value decides what the app can reach, so only the console changes it (and the app is then
asked again). `saveConfig` fails with `folder-not-writable` when it carries a different folder
value. `.cognnitive` (and anything under it) is never a valid folder value, in `app.json` defaults
and in `config.json` alike.

## Runtimes

| Runtime | Status |
|---|---|
| `browser` | Implemented: File System Access in a Chromium browser, no server. |
| `process` | Reserved. Rejected by validation; no code exists for it. |

## Folder contract

An app never handles paths. It lists what the user authorized and asks for one folder by id:

```js
const folders = await ctx.app.folders() // [{ id, kind, level, label, status }]
const dir = await ctx.app.folder(folders[0].id)
const stop = ctx.app.onFoldersChanged(() => { /* the user added, removed or connected something */ })
```

`kind` is `domain` (resolver A, id = the config key, for example `folder`) or `picked` (resolver B,
id = `picked:<name>`). `status` is `not-connected`, `needs-authorization` or `ready`. The app can only
reach what `folders()` lists: any other id fails with `not-authorized`.

Errors carry a `code`: `no-folder` (no domaiNN folder connected), `permission-denied`,
`folder-not-found`, `invalid-path`, `reserved-path` (the folder is `.cognnitive`), `not-authorized` (the
id is not an authorized folder of the app, or a `modify` handle was asked to delete), `folder-not-writable`
(the app tried to change a folder value), `consent-required` (a folder value changed after approval),
`revoked` (the approval was withdrawn).

| Resolver | Status | What the id means |
|---|---|---|
| **A** | Implemented | A config key whose value is a path **relative to the connected domaiNN folder**, for example `sources/import`. Absolute and drive paths, `..`, and anything leaving the domain root are rejected by the resolver, not by the app. A missing folder is never created. It is changed in the app's config, not removed in the panel. |
| **B** | Implemented | A folder the user picked with **Add folder…** (`showDirectoryPicker`). The handle is remembered and resolves to that folder itself. It gets the level declared for the key it was picked for; a `read` key receives a read-only handle. |

The manifest does not change for resolver B: an app that declares a folder permission can be given
more folders by the user, at the level it declared.

## A minimal app

`apps/my-app/app.json` is the manifest shown above. `apps/my-app/view.js` is a classic script that
calls `registerView`; the console wraps its `mount` with the consent notice and the **Authorized
access** panel, and adds `ctx.app`. The script only runs after approval, so the tab (its title, from
`app.json`'s `name`) exists before it; `title`, `icon`, `order` and `kind` passed to
`registerView` are not applied to the tab, only `mount` is used:

```js
registerView({
  title: 'My app',
  icon: 'folder',
  order: 900,
  kind: 'readonly',
  mount(ctx) {
    const list = ctx.doc.createElement('ul')
    ctx.container.appendChild(list)
    async function show() {
      list.textContent = ''
      for (const entry of await ctx.app.folders()) {
        if (entry.status !== 'ready') continue
        const dir = await ctx.app.folder(entry.id) // a directory handle, never a path
        for await (const [name] of dir.entries()) {
          const item = ctx.doc.createElement('li')
          item.textContent = entry.label + ' / ' + name
          list.appendChild(item)
        }
      }
    }
    ctx.app.onFoldersChanged(show)
    show()
    return {}
  },
})
```

To try it, put the two files in a bluepriNNt package, install it in a domaiNN, export the console and
open it in Chromium: the tab shows the consent notice first, then the access panel above the view.

## Related

- [Use the domain console](../how-to/domain-console.md)
- [bluepriNNts catalog](blueprints.md)
