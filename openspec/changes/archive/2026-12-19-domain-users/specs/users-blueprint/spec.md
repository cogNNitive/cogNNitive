# Delta for users-blueprint

## ADDED Requirements

### Requirement: Users Core BluepriNNt
cogNNitive MUST publish a core `users` bluepriNNt declaring one `User` concept whose element name is the display name and whose element slug is the username, with the fields `role` (select: admin, member), `avatar` (domaiNN-relative image path) and `steward_of` (open multi-select of document ids, element addresses and `blueprint:<name>` values).
Every new domaiNN MUST install `users` with the other core bluepriNNts, and the offline canonical registry MUST resolve it by name and by its published URL.
The bluepriNNt MUST stay declarative: no tool MAY grant, refuse or authenticate anything by role, stewardship or chosen identity.

#### Scenario: A new domaiNN carries the users bluepriNNt
- GIVEN an empty folder
- WHEN `init_domain` scaffolds a domaiNN in it
- THEN the domaiNN MUST carry the `users` bluepriNNt with a lock entry, like every other core bluepriNNt

### Requirement: Console Identity From Users
The console MUST offer the domaiNN's users as the reviewer identity together with free text, MUST start with no identity chosen, and MUST remember a chosen identity per domaiNN, shared by every scoped console of that domaiNN.
A `#user=<username>` deep link MUST set the identity on open and MUST win over a remembered one.
The usernames reviewer, agent, engine and unknown MUST never be offered or matched as a user.

#### Scenario: Deep link wins over the remembered identity
- GIVEN a console that remembers the identity `ana`
- WHEN it is opened with `#user=lucas`
- THEN the reviewer identity MUST be `lucas`

### Requirement: Stewardship By Containment
A unit's stewards MUST be the users whose `steward_of` lists the nearest node of its containment chain (element, ancestor elements, document, bluepriNNt); a direct declaration MUST replace what the node would inherit, and two users on one node MUST both be stewards.
References and matrices MUST NOT carry stewardship.
A change whose target does not exist yet MUST belong to the stewards of the deepest existing node of its target.

#### Scenario: A bluepriNNt steward covers a later document
- GIVEN a user whose `steward_of` lists `blueprint:stakeholders`
- WHEN a new stakeholders instance document is added
- THEN that user MUST be a steward of every element of the new document
