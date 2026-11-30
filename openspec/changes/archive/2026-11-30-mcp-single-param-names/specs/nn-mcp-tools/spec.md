# Delta for nn-mcp-tools

Scope: every nn-mcp tool parameter has one name; the alias names and the no-op parameters are gone from the schemas and the handlers.

## REMOVED Requirements

### Requirement: Tool Parameters Accept Alias Names

(Reason: the server is used by one maintainer and no caller depends on the aliases, so each alias was a second spelling for the same input with its own fallback code.)
(Migration: `root` becomes `domain`; `knowledge_id` becomes `id` on read_knowledge, validate_knowledge and apply_change; `changeset_path` becomes `changeset`; `model_id` becomes `knowledge_id`; `model_path` becomes `knowledge_path`; `model_url` becomes `knowledge_url`; `template_url` becomes `blueprint_url`; `model` becomes `knowledge_id` on resolve_sources; `workspace` becomes `scope_domain`; `blueprint_name` becomes `name` on get_blueprint; `blueprint_id` becomes `id` on validate_blueprint.)

### Requirement: Fetched Blueprints Can Be Written Inside The Domain Tree

(Reason: `in_place` restored a legacy behavior that wrote fetched specs under `specs/`; the OS temp cache is the only fetch-and-save target.)
(Migration: drop `in_place`; a caller that needs another cache directory passes `cacheDir` to the resolver.)

### Requirement: Read And Validate Calls Accept An Intent Class

(Reason: `intent` on read_knowledge and validate_knowledge was accepted and ignored.)
(Migration: drop `intent`.)

## MODIFIED Requirements

### Requirement: One Name Per Tool Parameter

Every nn-mcp tool MUST declare exactly one name for each parameter in its input schema, and its handler MUST read only that name.

#### Scenario: an alias is not read

- GIVEN the nn-mcp server
- WHEN read_knowledge is called with `knowledge_id` and no `id`
- THEN the call fails with `Missing required argument: id`

#### Scenario: no schema declares an alias

- GIVEN the tool list the server advertises
- WHEN every input schema is read
- THEN no property is named `root`, `changeset_path`, `model_id`, `model_path`, `in_place` or `intent`, and no description says "alias for"

### Requirement: A Read Failure Is Not A Missing Document

read_knowledge MUST report a read or parse failure of a document it found as an error, and MUST answer "not found" only when no document has the id.

#### Scenario: a parse failure surfaces

- GIVEN a knowledge document that cannot be parsed
- WHEN read_knowledge reads it by its id
- THEN the call fails with the parse error, not with `Knowledge document not found`
