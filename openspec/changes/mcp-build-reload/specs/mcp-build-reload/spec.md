# Delta for mcp-build-reload

## ADDED Requirements

### Requirement: A running nn-mcp serves a newer installed build
A running nn-mcp built from a bundle MUST compare the version in the banner of the file it runs from with its own build version on every `tools/list` and `tools/call`.
When the banner names a different version, the process MUST import that file under a URL that carries the version and the file's mtime and size, and MUST answer through the imported build.
The module the stdio transport is connected to MUST remain the only owner of the server; the imported module MUST NOT start a second stdio server.
The imported module MUST export `dispatchTool`, `toolDefinitions` and a build version equal to the banner version, and MUST be refused otherwise.
Concurrent calls MUST share one import.
A later update MUST be imported directly from the original module, not through the previous import.

#### Scenario: A newer bundle is installed while a client is connected
- GIVEN an nn-mcp process running build 1.0.0 whose file on disk now names 1.1.0
- WHEN the client sends `tools/call`
- THEN the call MUST be answered by build 1.1.0 and MUST NOT be refused with `RESTART_REQUIRED`

#### Scenario: The list is served by the newer build
- GIVEN the same process after the file moved on to 1.1.0
- WHEN the client sends `tools/list`
- THEN the tools MUST be the `toolDefinitions` of build 1.1.0

#### Scenario: Two calls arrive during the switch
- GIVEN a file that names a version the process has not loaded
- WHEN two calls arrive before the import settles
- THEN the file MUST be imported once and both calls MUST be answered by it

### Requirement: Clients are told the tool list may have changed
The server MUST declare `capabilities.tools.listChanged` as true.
After each successful switch to a newer build the server MUST send `notifications/tools/list_changed` once.
A failure to send the notification MUST NOT fail the call that triggered the switch.

#### Scenario: The switch is announced once
- GIVEN a process that has just switched to build 1.1.0
- WHEN further calls are answered by the same build
- THEN exactly one `notifications/tools/list_changed` MUST have been sent

### Requirement: A build that cannot be loaded keeps the restart refusal
When the newer file cannot be imported, or the imported module does not satisfy the export contract, the call MUST be refused with `RESTART_REQUIRED` naming both versions.
A URL that failed MUST NOT be imported again.
A file rewritten after a failure has a new mtime or size, so it MUST be treated as a new URL and attempted again.

#### Scenario: The import fails
- GIVEN a file that names 1.1.0 and an import that throws
- WHEN the client sends `tools/call` twice
- THEN both calls MUST answer `RESTART_REQUIRED` and the file MUST have been imported once

#### Scenario: The file is rewritten
- GIVEN a failed import of a file that is then rewritten with a new mtime
- WHEN the client sends `tools/call`
- THEN the new URL MUST be imported

### Requirement: A source run never reloads
A process with no baked-in build version, such as one imported from source or run by tests, MUST serve every call itself.
Such a process MUST NOT import another build and MUST NOT emit a restart notice.

#### Scenario: Tests import the server from source
- GIVEN a server module imported from source
- WHEN a tool is dispatched
- THEN no other build MUST be imported and no `RESTART_REQUIRED` MUST be returned
