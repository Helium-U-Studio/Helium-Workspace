# 028: Library › Code can work in a project folder, by project id

## Context
Item 24 ("a code folder you choose"). Library › Code edits files in Helium's own `<data>/code` folder. The owner keeps real projects elsewhere (SkyArena on another drive) and since 2.8b adds them as project folders (decision 026). Letting the page name any folder would undo 026's rule that the page never sends a full path.

## Decision
- The Code tab offers "Helium's code folder" and each project folder that is present. The page sends a **project id** with each Code call (`bridge.js` `codeUse`); Rust looks the folder up in `projects.json` (`projects::resolve`). No path from the page.
- In a project folder (`code::Place::project`):
  - every path is checked as before (plain names, no `..`, at most 8 folders deep), **and** the part of it that exists is canonicalised and must still be inside the project, so a link or junction that leads out is refused, for reading, writing, creating, renaming and deleting alike;
  - files are written plain, never sealed by the workspace lock (they are the project's own; VS Code, git and Roblox Studio must read them), atomically (temp file beside it, then rename) with the old file's permissions kept;
  - deleted files go to `<data>/code-trash/<project id>/`, never into the project (no `.trash` folder appears in a repository); if the project is on another drive, they are copied there and then removed; Undo brings them back; the trash is emptied at the next start, as Helium's own;
  - `.git`, `node_modules` and `target` are not listed;
  - "Open in VS Code" starts VS Code directly (devlinks.rs) and is offered with the workspace lock on, since nothing is sealed.
- Helium's own folder works exactly as before.

## Alternatives considered
- A free choice of folder through the system dialog, kept as a path in the data file: the page could then point the Code tab anywhere by editing that setting.
- Sealing project files under the workspace lock: VS Code, git and Studio would see scrambled bytes; a project folder is the user's, not Helium's.

## Consequences
- With the workspace lock on, the Code tab says that a project's files are not sealed.
- A file saved here replaces the old one by rename, so other programs that hold it open see a new file (as with most editors' safe save).
- Windows-only behaviour (junctions, a project on another drive, read-only files) is Untested here.
