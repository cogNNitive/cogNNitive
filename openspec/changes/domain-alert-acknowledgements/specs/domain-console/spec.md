# Delta for domain-console

## ADDED Requirements

### Requirement: Shared Domain Diagnostic Acknowledgements
The Domain console MUST present local export diagnostics in an Alerts sub-tab and identify each diagnostic by the canonical JSON encoding of its status, name, and detail values.
Acknowledging a local diagnostic MUST queue a `comment` change targeting the domaiNN model, with `evidence:: decision` and notes beginning `Domain diagnostic acknowledgement: ` followed by the URI-encoded fingerprint.
The changeset engine MUST apply this acknowledgement as a non-mutating comment and retain it in the domain changeset history.
The Alerts sub-tab MUST list a diagnostic as acknowledged only when an applied comment carries its exact fingerprint; a different fingerprint MUST make the diagnostic active again.
The Domain overview MUST NOT repeat the local diagnostic list shown by the Alerts sub-tab.

#### Scenario: Acknowledgement is shared through an applied changeset
- GIVEN a Domain export with a local diagnostic and no applied acknowledgement for its fingerprint
- WHEN a person queues the acknowledgement, exports the changeset, and applies it
- THEN the next Domain export MUST list the diagnostic under acknowledged alerts and retain the acknowledgement comment in changeset history

#### Scenario: Changed diagnostic fingerprint becomes active
- GIVEN an applied acknowledgement for a diagnostic fingerprint
- WHEN the diagnostic status, name, or detail changes
- THEN the Alerts sub-tab MUST show the changed diagnostic as active
