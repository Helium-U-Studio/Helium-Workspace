# 015: Code blocks with Monaco (the VS Code editor)

## Context
2.7 asks for notes formatted in a programming language, "linked to VS Code".

## Decision
- Bundle **Monaco 0.58.0** (MIT, the editor VS Code is built on) in `web/vendor/monaco`, loaded
  only when a code block is first shown. 18 MB on disk, offline.
- A code block is `<pre data-lang="…">` holding plain text: colouring is drawn on screen and never
  saved, so the HTML stays small and the sanitiser keeps only the language and the text.
- Monaco's workers are loaded from the app's own files (its default uses blob: URLs, which the
  content security policy refuses).
- "Open in VS Code" writes a copy to a Helium folder in the system temp folder and opens it with
  the `vscode://file/` link (or the usual program); "Bring back" reads only files in that folder.

## Alternatives considered
- CodeMirror 6: smaller, but not the VS Code editor the owner asked for.
- Running VS Code itself inside Helium: not possible without its server; Monaco is the editor part.

## Consequences
- When Monaco is updated, the worker file names in `web/src/51-code.js` must be updated too.
