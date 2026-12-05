# Delta for blueprint-distribution-trust

## ADDED Requirements

### Requirement: A Channel Entry May Declare Itself Third Party
A channel entry MUST accept `third_party` as a boolean in addition to `name` and `distribution_url`, and MUST still refuse every other unknown field and every field that restates a version.
A value that is not a boolean MUST be refused, so a truthy substitute can never be read as consent.
The flag MUST NOT confer the label "reviewed": only the curated catalog records that decision.

#### Scenario: A first-party entry keeps its old shape
- GIVEN a channel entry that declares only `name` and `distribution_url`
- WHEN the list is validated
- THEN the entry MUST be accepted unchanged

#### Scenario: A non-boolean flag is refused
- GIVEN a channel entry whose `third_party` is the string `"true"`
- WHEN the list is validated
- THEN validation MUST fail naming the field and the required type

### Requirement: A Third-Party Channel Resolves Only With Explicit Consent
A channel declaring `third_party: true` MUST NOT be contacted unless the caller passes explicit consent, and the refusal MUST happen before any request to that channel is made.
Without consent the resolver MUST name the channel as skipped and the reason MUST be the missing consent rather than a network outcome.
When consent is given, the hit MUST carry whether its channel is third-party, and a third-party hit MUST NOT be reported as verified by the organization.

#### Scenario: Consent is checked before the network
- GIVEN a unit carried only by a third-party channel and a caller that gave no consent
- WHEN the unit is resolved
- THEN the resolver MUST report the channel as skipped for missing consent
- AND no request MUST be made to that channel

#### Scenario: A consented hit is labelled
- GIVEN the same unit and a caller that gave consent
- WHEN it resolves
- THEN the hit MUST report that its channel is third-party
- AND the hit MUST NOT be marked verified
