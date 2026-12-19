---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/users/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
blueprint_version: "V_0-2-0"
title: "Users Blueprint"
description: "Level-2 blueprint declaring the people who curate and review a domaiNN's kNNowledge: one compact document, one User element per person, used by the console for identity, attribution, avatars and stewardship. Declarative only: it grants and enforces nothing."
relationship_types:
  hierarchy:
    enabled: true
    via: "index block"
  evaluable_matrix:
    enabled: false
  graph_edge:
    enabled: false
  sequence:
    enabled: false
---

# NN index

* [[User]]

# NN Concept Definition

## NN Concept Definition: User
icon:: user
type:: list
color:: blue
weight:: 100

# NN Field Definition

## NN Field Definition: role
concept:: User
type:: select
options:: [admin, member]
description:: admin marks who owns and administers the domaiNN; member is everyone else. Data only: no tool grants or refuses anything by role. An empty role reads as member.

## NN Field Definition: avatar
concept:: User
type:: string
description:: domaiNN-relative path of a small PNG, JPEG, GIF or WebP image (at most 48 KB) the console embeds as the user's picture. Empty, missing, larger, outside the domaiNN or not such an image: the console shows the user's initials instead. Never a URL.

## NN Field Definition: steward_of
concept:: User
type:: select
multiple:: true
description:: The parts of the domaiNN this user curates. Each value is a kNNowledge document id (its file name without _NN.md, exactly as change targets write it, e.g. Acme_projects), an element address (Acme_projects@phase-1) or blueprint:<name>. A unit's stewards are the users who list its nearest node on its containment chain: the element, its ancestor elements, its document, then the document's bluepriNNt. References and matrices are not containment.

# Users Blueprint

## A blueprint for declaring who curates a domaiNN

## Philosophy

A domaiNN is read and changed by people and by agents working for them. The console needs to know who is reviewing, the change log needs to say who proposed and who approved, and a person opening the console wants to find their own part of it. The Users Blueprint gives each of those a name, a face and an area, as plain kNNowledge: the users document is reviewed, versioned and referenced like any other.

It is declarative. A domaiNN has no login and needs no git, so nothing here is a permission: anyone who can open the files can change them, this document included. A role, a stewardship or a chosen identity guides the interface and the people using it; it authenticates no one.

## Specification

- A person who curates or reviews this domaiNN's kNNowledge in cogNNitive. The element name is the display name; the element slug is the username, the value a reviewer, a change author or a run actor carries. A User is not a domain Person: a Person (or a field such as a manager) is who acts in the business the kNNowledge describes, a User is who curates that kNNowledge. They may be the same human and are never linked.
- A domaiNN holds its users in one compact document whose parent is this bluepriNNt; each User is one element of it.
- The element slug is the username. A username is matched exactly and case-insensitively against a reviewer, a change author or a run actor; a reviewer written as origin:name (chat:lucas) is matched by its name part.
- The usernames reviewer, agent, engine and unknown name nobody (the changeset gate and the runner use them as placeholders): a User with one of these slugs is never offered as an identity and never matched.
- A match is display-only: a free-text name equal to a username is shown as that user, and that is accepted.
- The console offers the users as the reviewer identity, together with free text for anyone not listed, and never requires a user to be chosen to read the domaiNN.
- steward_of is resolved over containment only: an element inherits the stewards of its nearest ancestor that has any, then of its document, then of its bluepriNNt. A direct declaration on a node replaces what it would inherit. Two users on the same node are both stewards.
- A change that targets a unit which does not exist yet (add_element, add_model) belongs to the stewards of the deepest existing node of its target.
- A published console shows users as they are. A user who wants no picture leaves avatar empty.
