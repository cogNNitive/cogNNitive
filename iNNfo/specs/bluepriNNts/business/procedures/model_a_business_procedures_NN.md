---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "Modeling a Business"
---

# NN Procedure

## NN Procedure: Modeling a Business
slug:: modeling-a-business
short_name:: Model a business
summary:: Walk the business from its segments to its numbers, gating each step on the previous one.
inputs_required:: @business-model
outputs_expected:: @validated-business-model

Covers one business from its customer segments to its quantified goals, in the order that turns five apps into one model. It does not cover the guidance the apps it composes already give. It starts when a business has to be described end to end.

### NN Work: Name the Segments and the Value Proposition
slug:: name-the-segments-and-the-value-proposition
step_type:: task
next:: @close-the-exchange
condition:: No Customer segments declared yet
input:: @business-model
output:: [@customer-segments, @balanced-exchange]
tool:: @console
executor:: human
scope:: internal
Declare the Customer segments, the Value propositions and the Problems they address. For each segment, declare the Contributions it makes and the Compensations it receives. Keep Analysis closed until a segment exists to serve: a suggestion with no segment is noise.

### NN Work: Close the Exchange
slug:: close-the-exchange
step_type:: decision
next:: [@describe-the-capabilities, @close-the-open-segments]
condition:: Every Customer segment has at least one Contribution and one Compensation
input:: @balanced-exchange
tool:: @console
executor:: human
decision:: Is the exchange closed: does every Customer segment have at least one Contribution and one Compensation?
scope:: internal
Contributions and Compensations are the two halves of one exchange (business-model guidance); a contribution with no compensation is an unpriced dependency. Record `closed` when every Customer segment has at least one Contribution and one Compensation. Record `open` when a segment lacks either half. An open segment goes back to its Contributions and Compensations, never forward.

### NN Work: Close the Open Segments
slug:: close-the-open-segments
step_type:: task
next:: @close-the-exchange
condition:: outcome == open
input:: @balanced-exchange
tool:: @console
executor:: human
scope:: internal
Add the missing Contribution or Compensation to every segment the gate found open. Take the exchange back to the gate once each segment has both halves.

### NN Work: Describe the Capabilities
slug:: describe-the-capabilities
step_type:: task
next:: @test-the-analysis
condition:: outcome == closed
input:: @balanced-exchange
output:: @keys-and-resources
tool:: @console
executor:: human
scope:: internal
Declare the Keys, Resources and Activities that deliver the value proposition. Declare the Key partners that supply what the venture does not own.

### NN Work: Test the Analysis
slug:: test-the-analysis
step_type:: decision
next:: [@staff-the-model, @record-the-missing-validations]
condition:: Every Key and Suggestion has a Validation entry or is marked a hypothesis
input:: @keys-and-resources
tool:: @console
executor:: human
decision:: Does every Key and Suggestion have a Validation entry, or is it marked a hypothesis?
scope:: internal
Analysis guidance requires evidence behind each claim, so a Key with no validation entry is a hypothesis the model must label as one. The validation procedure supplies that evidence. Record `evidenced` when every Key and Suggestion has a validation entry or is marked a hypothesis. Record `unevidenced` when any of them lacks both. An unevidenced analysis goes back to its validations.

### NN Work: Record the Missing Validations
slug:: record-the-missing-validations
step_type:: task
next:: @test-the-analysis
condition:: outcome == unevidenced
input:: @keys-and-resources
tool:: @console
executor:: human
scope:: internal
Give a Validation entry to each Key and Suggestion the gate flagged. Mark as a hypothesis any that has no evidence to cite. Take the analysis back to the gate afterwards.

### NN Work: Staff the Model
slug:: staff-the-model
step_type:: task
next:: @quantify-the-model
condition:: outcome == evidenced
input:: @keys-and-resources
output:: @organization-chart
tool:: @console
executor:: human
scope:: internal
Assign the roles that own each capability. Name the decision a role owns, never the activities it performs (organization app, Project roles guidance).

### NN Work: Quantify the Model
slug:: quantify-the-model
step_type:: task
next:: @plan-the-delivery
condition:: Roles and capabilities are declared
input:: @organization-chart
output:: @measured-business
tool:: @console
executor:: human
scope:: internal
Populate the metrics app with the variables and the revenue model. A metric that no Key or Contribution justifies is a number looking for a reason.

### NN Work: Plan the Delivery
slug:: plan-the-delivery
step_type:: task
next:: @review-the-model
condition:: The model has at least one quantified goal
input:: @measured-business
output:: @project-plan
tool:: @console
executor:: human
scope:: internal
Create the project and its milestones with the projects app. Order the Phases with the `order` field. Each milestone names the artifact that proves it.

### NN Work: Review the Model
slug:: review-the-model
step_type:: decision
next:: [@confirm-the-validated-model, @fix-the-reported-diagnostics]
condition:: Every gate above was passed
input:: @project-plan
tool:: @console
executor:: human
decision:: Does validation over the whole domain report no PARENT_CONCEPT_GUIDANCE_INCOMPLETE and no dangling reference?
scope:: internal
Validation over the whole domain reports no PARENT_CONCEPT_GUIDANCE_INCOMPLETE and no dangling reference. A reported diagnostic is fixed at the source blueprint or in the model, never by silencing the check. Record `valid` when that check reports neither finding. Only a valid model is recorded as the validated deliverable. Record `invalid` when it reports either one.

### NN Work: Fix the Reported Diagnostics
slug:: fix-the-reported-diagnostics
step_type:: task
next:: @review-the-model
condition:: outcome == invalid
input:: @project-plan
tool:: @console
executor:: human
scope:: internal
Fix each reported diagnostic at the source blueprint or in the model. Then run the review again.

### NN Work: Confirm the Validated Model
slug:: confirm-the-validated-model
step_type:: task
condition:: outcome == valid
input:: @project-plan
output:: @validated-business-model
tool:: @console
executor:: human
scope:: internal
Record the whole domain, validated with no incomplete guidance and no dangling reference, as the deliverable.

# NN Tools

## NN Tools: Console
slug:: console
scope:: internal
The domaiNN console, where a person fills the model step by step.

# NN Artifact

## NN Artifact: Business Model
slug:: business-model
The model on the Business blueprint, with the apps it composes.

## NN Artifact: Customer segments
slug:: customer-segments
The Customer segments, Value propositions and Problems they address.

## NN Artifact: Balanced exchange
slug:: balanced-exchange
Every Customer segment closed with at least one Contribution and one Compensation.

## NN Artifact: Keys and Resources
slug:: keys-and-resources
The Keys, Resources, Activities and Key partners that deliver the value proposition.

## NN Artifact: Organization chart
slug:: organization-chart
The roles that own each capability.

## NN Artifact: Measured business
slug:: measured-business
The metrics app variables and the revenue model.

## NN Artifact: Project plan
slug:: project-plan
The project, its milestones and its ordered Phases.

## NN Artifact: Validated Business Model
slug:: validated-business-model
verify:: human
The whole domain, validated with no incomplete guidance and no dangling reference.
