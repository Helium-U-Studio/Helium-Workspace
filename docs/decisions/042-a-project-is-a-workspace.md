# 042: A project is a workspace, and its milestones are events

Date: 2026-12-21 (3.1.0-alpha.1)

## Context
The Boards section becomes Projects: boards, documentation, a backlog, a roadmap and an overview for
one piece of work. The data already had workspaces, each holding boards. "Projects" was also already
the name of the code folders opened in VS Code (`62-projects.js`, `projects.json`, `events[].project`).

## Decision
- A project **is** a workspace. Its id, boards and cards are untouched; only the words on screen change.
- The section's internal mode stays `boards`, so shortcuts, saved settings and pins keep working.
- Code folders are a different thing and are left alone. In the card window their field is labelled
  "VS Code project", because "Project" beside a project's board would be read as the wrong one.
- A milestone is an all-day event with `roadmap: <project id>`; a card belongs to one through
  `milestone: <event id>`. It therefore appears in the Calendar, search, undo, reminders and exports
  with no code of its own.
- Overview and Backlog store nothing: both are worked out from the cards each time they are drawn.

## Alternatives considered
- A new level above workspaces: every existing board would need regrouping, for one person's use.
- A separate `milestones` list: a second kind of dated thing to draw, move, search, undo and back up.
- Reusing `events[].project`: it holds a code folder's id from another computer-local list.

## Consequences
- An older Helium shows a milestone as an ordinary all-day event (it opens version 9 files read-only).
- Changing a milestone's type to Task in its window makes it an ordinary task; its cards then count
  as being in no milestone.
