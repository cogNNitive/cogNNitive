---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
blueprint_version: "V_0-32-6"
title: "Create a Character"
---


The file-level authoring guide for a coNNtent Character: the folder, its poses, its voice per
language and how a series or scene uses it. The `Define a Character` wizard in
`usage_procedures_NN.md` decides who the character is, and this procedure states what is
written where. A character is used through the cascade fields `character`, `pose` and
`background` and through `avatar` Layers. It adds no field of its own to a document. Each step
declares its `executor`: `agent`, `engine` or `human`, a person deciding or acting in the
console section the step names. Engine commands are relative to the installed `nn-conntent`
skill folder (`skills/nn-conntent/` in the coNNtent bluepriNNt package).

# NN Procedure

## NN Procedure: Author a Character
slug:: author-a-character
short_name:: Author a character
summary:: Produces `library/characters/<slug>/` with `CHARACTER.md`, its avatar poses and a catalog Voice for every language the character speaks.
outputs_expected:: @character-folder
level:: domaiNN or series

Covers `library/characters/<slug>/` from its slug and images to its applied proposal:
`CHARACTER.md`, the avatar poses and a catalog Voice per language. It does not cover the
narration a character speaks, which Plan an Episode writes. It starts when Set up the Domain is
applied and the character name is new at the chosen level.

### NN Work: Choose the slug and level
slug:: choose-the-slug-and-level
next:: @collect-the-source-images
step_type:: decision
executor:: human
decision:: the character slug (kebab-case; it is the `character::` value) and whether it lives at the domaiNN (`library/characters/<slug>/`) or in one series (`series/<s>/library/characters/<slug>/`)
scope:: internal
A series-level character shadows a domaiNN-level one with the same slug.

### NN Work: Collect the source images
slug:: collect-the-source-images
next:: @ask-for-a-file-path
step_type:: decision
executor:: human
decision:: the image file for each pose (for example `front`, `side`) and, optionally, each background
scope:: internal
Every pose is one image file on disk. A prompt-generated pose is produced first and saved as a
file before it becomes a pose.

### NN Work: Ask for a file path
slug:: ask-for-a-file-path
next:: @clone-or-select-a-voice-per-language
step_type:: decision
executor:: human
decision:: the absolute file path of every image the person supplied in the chat
scope:: internal
An image pasted in the chat is not a file on disk, and no script can read it. A photo supplied
in the chat needs the path of its original file, saved first. The image is never described,
recreated or guessed in place of the file.

### NN Work: Clone or select a voice per language
slug:: clone-or-select-a-voice-per-language
next:: @build-the-character-folder
step_type:: task
executor:: engine
command:: node scripts/voice-clone.mjs <name> <sample-audio> --language <code> [--series <slug>]
scope:: internal
The command runs once per language, each with its own sample, and writes a catalog Voice. It
never edits `CHARACTER.md`; Build the character folder records each Voice slug. An existing
catalog Voice whose `language` matches is selected instead of a clone. A Voice of another
language is refused for a slot, and there is no fallback voice. A re-clone of an existing name
needs `--force`, which is never assumed.

### NN Work: Build the character folder
slug:: build-the-character-folder
next:: @use-the-character
step_type:: task
executor:: agent
produces:: `library/characters/<slug>/CHARACTER.md`, one image per pose in `avatars/<pose>.<ext>`, optional `backgrounds/<name>.<ext>`, and `voice/` holding the voice samples
scope:: internal
`CHARACTER.md` frontmatter declares `name`, equal to the folder slug. `voices` is a map of
ISO 639-1 language code to the Voice slug chosen for that language. It also declares
`default_pose`, a file name in `avatars/` without extension. Optionally it declares
`avatar_model`, `avatar_resolution` and `default_background`, a file name in `backgrounds/`
without extension. The prose states the speaking and narrative style, the things the character
never says and a few examples. Plan an Episode reads it before writing any narration. Copy the
images from the paths supplied for them. Never write a field the engine does not read: there is
no `variant`.

### NN Work: Use the character
slug:: use-the-character
next:: @deliver-the-character-proposal
step_type:: task
executor:: agent
produces:: `character:: <slug>` on the Series element (the host) or on a Scene (a guest), `pose::` and `background::` only where they differ from the defaults, and a `type:: avatar` Layer in each scene where the character speaks on screen (its required fields follow the bluepriNNt's Conditional Fields table)
scope:: internal
The character supplies the voice for the episode language, the pose and the avatar model
through the cascade. With a host character, `voice` and `avatar` stay out of every Preset. An
`avatar` Layer takes no `placement::`, since `placement` is defined only for `media` Layers. An
`avatar` Layer is a paid lip-sync job and needs the Scene's narration. The pre-compile guard
therefore refuses one in a Scene with no narration (`avatar-requires-narration`). A character
who appears but does not speak is a `type:: media` Layer with `asset::` pointing at the pose
file. It takes `placement:: full` and `timing:: scene`. `pose::` and `background::` resolve no
path on their own.

### NN Work: Deliver the character proposal
slug:: deliver-the-character-proposal
next:: @approve-the-character-proposal
step_type:: task
executor:: agent
produces:: a sealed `proposed` changeset written with `writeProposedChangeset` covering the catalog Voice entries and the `character` reference, plus one `produce_artifact` record with the sha256 of each created file
scope:: internal
Dry-apply the changeset. Then check one episode that uses the character with
`node scripts/produce.mjs <episode> --dry-run`. It reports the resolved voice, pose and avatar
image. The changeset is never applied inside this step.

### NN Work: Approve the character proposal
slug:: approve-the-character-proposal
step_type:: decision
executor:: human
decision:: approve or reject the proposed changeset in the console (`Series > Config`) or by replying OK
scope:: internal
Approve once the folder and its Voices are complete. A character whose proposal is not applied
is not used by any episode.

# NN Artifact

## NN Artifact: Character Folder
slug:: character-folder
