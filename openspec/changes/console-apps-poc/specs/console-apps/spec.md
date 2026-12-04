# Delta for console-apps

An app is an experimental unit of a bluepriNNt package whose UI is a console view. This change introduces the `apps/<app-id>/app.json` contract, the consent notice, the per-app config file and the folder contract, for the `browser` runtime only.

## ADDED Requirements

### Requirement: An app is discovered by convention and inlined as a view

The exporter MUST discover every `apps/<app-id>/` folder of the bluepriNNt packages a domaiNN uses, whether a model references the package or it is installed under the domaiNN's `specs/bluepriNNts`.

Each app MUST ship `app.json` and a classic-script `view.js`, the folder name MUST equal the app id, and the view MUST be inlined like any console view under the id of the app, listed in the views header with origin `app`.

An app id that clashes with another view id MUST fail the export.

#### Scenario: An installed app becomes a tab

- GIVEN a domaiNN with the `apps-demo` package installed under `specs/bluepriNNts/apps-demo/V_0-1-0/`
- WHEN the console is exported
- THEN the page lists `file-lister` in the views header with origin `app`
- AND the page registers a `file-lister` tab

### Requirement: app.json is validated at export

`app.json` MUST declare `id`, `name`, `description`, `runtime`, `permissions` and `config`, and MUST NOT declare other keys.

`runtime` MUST be `browser`; the value `process` MUST be rejected with a message that it is not supported yet.

Each permission MUST have a `kind` of `read`, `modify`, `delete` or `execute`, and a `folder` naming a config key of type `folder`, except that `execute` MAY omit the folder.

#### Scenario: The reserved runtime is rejected

- GIVEN an `app.json` with `"runtime": "process"`
- WHEN the console is exported
- THEN the export fails naming the file and stating that runtime "process" is not supported yet

#### Scenario: An unknown permission kind is rejected

- GIVEN an `app.json` with a permission of kind `admin`
- WHEN the console is exported
- THEN the export fails listing the known kinds

### Requirement: The view mounts only after consent

The console MUST NOT mount the view of an app before the user approved the permission set it declares, and MUST show a notice that the app is not part of the Cognitive core, that the user is responsible for enabling it, and each permission with its level.

The approval MUST be remembered per domaiNN and app together with the permission set, and MUST be asked again when the permission set changes.

When only the code of the app changed, the console MUST NOT ask again and MUST show an information line.

#### Scenario: A widened permission set asks again

- GIVEN an app approved with `read` of a folder
- WHEN the app now also declares `delete` of that folder
- THEN the notice is shown again before the view mounts

### Requirement: Folders reach an app only through the folder contract

An app MUST obtain a folder only through `ctx.app.folder(key)`, and the key MUST be one the app declared in `permissions`.

The resolver MUST read the configured value as a path relative to the connected domaiNN folder, MUST reject absolute paths, drive paths and any `..` segment, and MUST NOT create a missing folder.

An app that declared only `read` for a folder MUST receive a handle that cannot write or delete.

#### Scenario: An escaping path is refused

- GIVEN the configured folder value `../outside`
- WHEN the app asks for the folder
- THEN the request fails with code `invalid-path` and no handle is returned

### Requirement: App configuration lives in the domaiNN

An app's configuration MUST be stored as `apps/<app-id>/config.json` relative to the domaiNN root, written through the connected domaiNN folder, and the defaults of `app.json` MUST apply when the file is absent.

#### Scenario: Defaults without a config file

- GIVEN a domaiNN with no `apps/file-lister/config.json`
- WHEN the app reads its configuration
- THEN it receives the defaults declared in `app.json`

### Requirement: The remote blueprint installer carries apps

The remote package fetch MUST include the `apps/` tree of a blueprint with its nested folders, and hydration MUST write it under the version folder of the installed package.

#### Scenario: A nested app survives an install

- GIVEN a published blueprint with `apps/file-lister/app.json` and `apps/file-lister/view.js`
- WHEN the package is fetched and hydrated
- THEN both files exist under `apps/file-lister/` of the installed version folder
