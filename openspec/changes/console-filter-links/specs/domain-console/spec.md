# Delta for domain-console

## ADDED Requirements

### Requirement: Filtered views have reproducible links
The console MUST encode and decode view links with one URL parameter codec.
Updating a query or sort MUST preserve parameters owned by the active view and MUST NOT create a history entry for each filter change.
The filter bar MUST provide a way to copy a link with the current query and sort.
An element link MUST reveal its target without replacing an active filter, and MUST tell the reader when the target is outside that filter.

#### Scenario: An element is outside the current filter
- GIVEN an active query that excludes a linked element
- WHEN the reader opens that element link
- THEN the console MUST show the element with an explanation and MUST keep the active query

#### Scenario: A copied URL contains encoded spaces
- GIVEN a view link with a query containing spaces encoded as `+` or `%20`
- WHEN the reader opens that link
- THEN the console MUST restore the same query
