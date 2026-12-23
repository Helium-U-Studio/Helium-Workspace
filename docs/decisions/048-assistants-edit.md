# 048: An assistant may edit almost everything, and the person sees each change first

Date: 2026-12-23 (3.3.0). Extends 036, which allowed reading and three kinds of additions.

## Context
The owner asked for Claude to be able to edit anything in Helium: every drop-down list on a card, documentation,
documents and other writing, everything except the sensitive parts and Watch. Decision 036 left out editing and
deleting because a wrong instruction, or one hidden in a note Claude reads, could destroy data.

## Decision
- **Four tools for every kind of item** instead of three or four for each: `describe_items` (what there is, its
  fields, the choices in its lists), `find_items`, `get_item`, `change_items`. The old tools stay as they were, with ids.
- **The rules are data, away from the page:** `web/assist-kinds.js` has one entry per kind (31 of them): its area,
  its fields, what each may hold, and what deleting it takes along. What is not in the list cannot be asked for, so
  Watch, the Vault, the lock, Gmail, tokens, Stream privacy, the assistants' own permissions, program paths, code files and
  every setting that goes online are out by not being there.
- **A list of changes is one thing:** worked out on a draft copy, all kept or none, one question, one undo step.
  Later changes may use what earlier ones made (`$ref`).
- **The question is written by Helium from the draft**, never by the assistant: each change with old and new values,
  and for a delete everything that goes with it, private things counted. When Allow is pressed the list is worked out
  again, and if the words would differ, nothing is kept.
- **Deny has the focus**, the question waits while another window is open, and it closes itself with "no" after 110
  seconds, before the door gives up (120 s). Before 3.3 a late Allow could still add something Claude had been told
  was not added.
- **Allow for 30 minutes** covers adding and changing, in memory only. Deleting always asks.
- **A new level, Edit**, and a mark per area (`full`) that its level was picked in 3.3 or later. Without it the new
  tools are refused there: "Read" used to mean titles, and what someone allowed then does not grow by itself.

## Alternatives considered
- One tool per kind and action: about ninety tools, which assistants choose from badly and which fill their context.
- Handing out the data file and taking back a changed one: no checking of single fields, and private things inside.
- Never asking: a sentence in a shared note could then delete a project.
- Asking for every single change: forty questions for a board with forty cards, answered without reading by the third.
- Whole-text replacing only: loses text sizes and pictures for a one-word fix, hence `replace_text`, `append_text`.

## Consequences
- A new kind of thing in Helium needs an entry in `assist-kinds.js` and in the KINDS line of `mcp-helper/src/main.rs`
  (a test compares them), and a line in `asstShared` (`72b-assist-edit.js`); without the last it is not shared.
- With 30 minutes allowed, a hidden instruction in something Claude reads could change things without a question. Undo
  and backups are the way back; that is why it is short and says so on the button.
- Undo does not cover settings and music links. The question says so when it matters.
- Pictures and files cannot be added by an assistant.
