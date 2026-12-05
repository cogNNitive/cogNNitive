# Delta for console-apps

An app is an experimental unit of a bluepriNNt package whose UI is a console view. This change introduces the `apps/<app-id>/app.json` contract, the consent notice, the access panel, the per-app config file and the folder contract, for the `browser` runtime only. Every promise the consent notice makes is enforced by the runtime, not only displayed.

## ADDED Requirements

### Requirement: An app is discovered by convention and inlined as a view

The exporter MUST discover every `apps/<app-id>/` folder of the bluepriNNt packages a domaiNN uses, whether a model references the package or it is installed under the domaiNN's `specs/bluepriNNts`.

Each app MUST ship `app.json` and a classic-script `view.js`, the folder name MUST equal the app id, and the view MUST be inlined like any console view under the id of the app, listed in the views header with origin `app`.

An app id that clashes with another view id MUST fail the export.

#### Scenario: An installed app becomes a tab

- GIVEN a domaiNN with the `my-blueprint` package with `apps/my-app/` installed under `specs/bluepriNNts/my-blueprint/V_0-1-0/`
- WHEN the console is exported
- THEN the page lists `my-app` in the views header with origin `app`
- AND the page registers a `my-app` tab

### Requirement: app.json is validated at export

`app.json` MUST declare `id`, `name`, `description`, `runtime`, `permissions` and `config`, and MUST NOT declare other keys.

`runtime` MUST be `browser`; the value `process` MUST be rejected with a message that it is not supported yet.

Each permission MUST have a `kind` of `read`, `modify` or `delete`, and a `folder` naming a config key of type `folder`.

The kind `execute` MUST be rejected with a message that it is not supported, and the default value of a `folder` config key MUST NOT point into `.cognnitive`.

#### Scenario: The reserved runtime is rejected

- GIVEN an `app.json` with `"runtime": "process"`
- WHEN the console is exported
- THEN the export fails naming the file and stating that runtime "process" is not supported yet

#### Scenario: An unknown permission kind is rejected

- GIVEN an `app.json` with a permission of kind `admin`
- WHEN the console is exported
- THEN the export fails listing the known kinds

#### Scenario: The execute level does not exist

- GIVEN an `app.json` with a permission of kind `execute`
- WHEN the console is exported
- THEN the export fails stating that `execute` is not supported

### Requirement: The app code runs only after consent

The console MUST NOT run the code of an app, nor mount its view, before the user approved the app, and MUST show a notice that the app is not part of the Cognitive core, that the user is responsible for enabling it, and each permission with its level.

The exported page MUST define the code of an app without executing it at load, and the runtime MUST execute it once, after the approval.

The notice MUST show the live folder values of the app, read from its `config.json`, and not the defaults of `app.json`.

#### Scenario: Unapproved code has not run

- GIVEN an exported console containing an app whose code has a side effect when it runs
- WHEN the page loads and the user opens the app tab without approving
- THEN the notice is shown and the side effect has not happened
- AND after the user approves, the code runs and the view mounts

### Requirement: Consent is asked again when the permissions, the code or a folder value change

The approval MUST be remembered per domaiNN and app together with the permission set, the hash of the code and the effective folder values it covered.

The console MUST ask again, before the app runs, when the permission set changes, when the code hash changes even if the permissions are the same, or when a folder value in `config.json` differs from the approved one.

When the code hash changed, the notice MUST say that the code changed.

#### Scenario: A widened permission set asks again

- GIVEN an app approved with `read` of a folder
- WHEN the app now also declares `delete` of that folder
- THEN the notice is shown again before the view mounts

#### Scenario: New code with the same permissions asks again

- GIVEN an approved app
- WHEN a new version of `view.js` with the same permissions is exported
- THEN the notice is shown again, stating that the code changed, and the new code does not run before approval

#### Scenario: A folder value edited outside the console asks again

- GIVEN an approved app whose `config.json` is then edited so that its folder points elsewhere
- WHEN the app tab is opened
- THEN the notice is shown again with the new folder value and the view does not mount

### Requirement: Only the console changes a folder value

An app MUST NOT be able to change a folder config key through `ctx.app.saveConfig`; the call MUST fail with code `folder-not-writable` when it carries a different value for a folder key, and MUST leave `config.json` unchanged.

Only the console MAY change a folder value, and the change MUST require a new approval.

The folder `.cognnitive`, and anything under it, MUST be refused as a folder value wherever a folder value is read or written, with code `reserved-path`.

While an app runs, a folder value that no longer equals the approved one MUST make `ctx.app.folder` fail with code `consent-required`.

#### Scenario: An app cannot widen its own scope

- GIVEN an approved app with the folder value `sources`
- WHEN the app calls `saveConfig` with the folder value `docs`
- THEN the call fails with code `folder-not-writable` and `config.json` is unchanged

#### Scenario: The reserved folder is refused

- GIVEN the configured folder value `.cognnitive/changes`
- WHEN the app asks for the folder
- THEN the request fails with code `reserved-path` and no handle is returned

### Requirement: Permission levels are enforced on the handle

A folder handle MUST be restricted to the level declared for the config key it was obtained for, whether the folder is configured or picked by the user.

A `read` handle MUST NOT create, change or remove anything, a `modify` handle MUST create and change files but its `removeEntry`, and that of every directory reached from it, MUST reject, and only a `delete` handle MAY remove entries.

A folder picked by the user MUST be remembered with the config key it was picked for, and MUST get the level of that key and not the highest level of the app.

#### Scenario: A modify app cannot delete

- GIVEN an app that declared `modify` for a folder
- WHEN the app calls `removeEntry` on the folder handle or on a nested directory of it
- THEN the call rejects and nothing is removed

#### Scenario: A picked folder takes the level of its key

- GIVEN an app with a `read` key and a `delete` key
- WHEN the user picks a folder for the `read` key
- THEN the app receives a read-only handle for it

### Requirement: The access panel lists the authorized folders and revokes access

Once approved, the app view MUST be preceded by a panel drawn by the console that lists the declared permissions, the status of the domaiNN folder and every folder the app can reach with its level.

The panel MUST let the user add a folder for a given config key through the browser folder picker, remove one folder, and revoke the access of the app.

Revoking MUST remove the approval and every picked folder grant of the app, MUST show the notice again, and MUST end the running instance, so that its `ctx.app` calls fail with code `revoked` even after a new approval, which yields a fresh instance.

#### Scenario: Revoke ends the running instance

- GIVEN an approved app that holds its `ctx.app`
- WHEN the user revokes the access and approves again
- THEN the old `ctx.app` calls fail with code `revoked` and the new instance works

### Requirement: Folders reach an app only through the folder contract

An app MUST obtain a folder only through `ctx.app.folder(key)`, and the key MUST be one the app declared in `permissions`.

The resolver MUST read the configured value as a path relative to the connected domaiNN folder, MUST reject absolute paths, drive paths and any `..` segment, and MUST NOT create a missing folder.

Folders MUST be resolved from the live `config.json` value at the moment of the call, and levels MUST be enforced as the requirement on permission levels states.

#### Scenario: An escaping path is refused

- GIVEN the configured folder value `../outside`
- WHEN the app asks for the folder
- THEN the request fails with code `invalid-path` and no handle is returned

### Requirement: App configuration lives in the domaiNN

An app's configuration MUST be stored as `apps/<app-id>/config.json` relative to the domaiNN root, written through the connected domaiNN folder, and the defaults of `app.json` MUST apply when the file is absent.

#### Scenario: Defaults without a config file

- GIVEN a domaiNN with no `apps/my-app/config.json`
- WHEN the app reads its configuration
- THEN it receives the defaults declared in `app.json`

### Requirement: The remote blueprint installer carries apps

The remote package fetch MUST include the `apps/` tree of a blueprint with its nested folders, and hydration MUST write it under the version folder of the installed package.

#### Scenario: A nested app survives an install

- GIVEN a published blueprint with `apps/my-app/app.json` and `apps/my-app/view.js`
- WHEN the package is fetched and hydrated
- THEN both files exist under `apps/my-app/` of the installed version folder
