---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Register a curator"
slots:
  - name: person
    kind: value
    required: true
    type: string
    label: Username
    description: Lowercase letters, digits and hyphens. It becomes the element slug that reviewers, change authors and run actors carry.
  - name: display_name
    kind: value
    required: true
    type: string
    label: Display name
    description: The name the console shows for this person.
  - name: steward_of
    kind: value
    required: false
    type: string
    label: Stewardship
    description: Optional document id, element address or blueprint:<name> this person curates. Leave empty to set it later.
---

# NN Procedure

## NN Procedure: Register a curator
slug:: register-curators
short_name:: Register a curator
category:: transformation
summary:: Declare one person who curates or reviews the domaiNN as a User element, choose their role and confirm the console shows them.
tags:: [procedure, users, curator, identity]

Covers one person per run. Run it again for each further person. It declares identity for the console and the change log; it grants and enforces nothing.

### NN Step: Add the Curator
slug:: add-the-curator
step_type:: task
output:: @curator
next:: @describe-the-curator
tool:: @nn-mcp
executor:: agent

Call `propose_changeset` with an `add_element` of a `User` named `{display_name}` with slug `{person}` in the model `users`, with `{steward_of}` as `steward_of` when it is not empty. Call `apply_change` on it. Record the element as `@curator`.

### NN Step: Describe the Curator
slug:: describe-the-curator
step_type:: task
input:: @curator
output:: @curator
fills:: @curator.role
next:: @confirm-the-curator
tool:: @console
executor:: human

Choose the role of `{display_name}`: `admin` for who owns and administers the domaiNN, `member` for everyone else. Finish the step in the console.

### NN Step: Confirm the Curator
slug:: confirm-the-curator
step_type:: task
tool:: @nn-mcp
executor:: agent

Run `validate_knowledge` on the model `users`. Call `regenerate_console` so the console offers `{display_name}` as a reviewer identity. Report any diagnostic and close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person sets the role.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `propose_changeset`, `apply_change`, `validate_knowledge` and `regenerate_console`.

# NN Artifact

## NN Artifact: Curator
slug:: curator
kind:: element
at:: users@{person}
The User element of the person, with its role and stewardship.
