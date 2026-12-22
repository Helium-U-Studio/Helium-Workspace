# 026: Project folders are the one scoped exception to "the page never names a file"

## Context
2.8b lets the owner open a code project (for example SkyArena) in VS Code, at a file and line, and in GitHub Desktop, and shows its git status. Until now the page could only reach files through things Rust handed it: the Library, the media folder, programs the Desktop found or the owner picked. Opening "src/Combat/StateMachine.lua at line 42" means the page has to name a file outside the data folder, and then another program is started with that path as an argument. Done carelessly, that is a way for any text in the page to start a program on any path.

## Decision
- A project is a folder the owner picked in the system's own folder dialog (`projects_add`). Rust keeps the list in `projects.json` in the data folder, written atomically, at most 50 projects (`src-tauri/src/projects.rs`). The page never sends a full path: it sends a project **id** and a path **relative** to that project.
- A relative path may hold only ordinary names. `..`, a leading `/` or `\`, a drive letter or any `:` (Windows stream names too), NUL and anything over 1,024 bytes are refused, each with its own message. `/` and `\` are both separators.
- The joined path is canonicalised (links and junctions resolved) and must still start with the project's own canonical folder, so a link that leads out is refused too. One unit test for each refusal: `..`, a path outside any project, and a link that escapes.
- Programs are found by the system, never by the page: VS Code from the registry entry it writes for its own `vscode` link, or its standard install folders; GitHub Desktop from its `x-github-client` entry or `%LOCALAPPDATA%\GitHubDesktop`. On a Mac, the standard Applications folders. They are started with an argument list, never a shell; on Windows only an `.exe` is started (never `.cmd` or `.bat`, which go through `cmd.exe`). Every path argument is absolute, so it cannot start with `-` and be read as an option.
- VS Code gets the path as an argument (`Code.exe <folder>`, `--goto <file>:<line>`), not a `vscode://file/…` link: the link makes VS Code ask "An external application wants to open …" every time and needs percent-encoding. GitHub Desktop gets `--cli-open=<folder>` and `--cli-clone=<url>`, exactly what its own `github` command sends (desktop/desktop `app/src/cli/main.ts`, read 18 Dec 2026). `x-github-client://openRepo/…` takes a remote address, not a folder, so it is not used.
- When a program is not there, the answer is not an error: "VS Code does not seem to be installed on this computer." with "Get it (needs internet)", the vendor's download page.

## Alternatives considered
- Keeping the project list in the data file (`settings.prefs.projects`, as first planned): the page writes that file, so it could add any folder as a "project" and then open anything in it. Rust has to own the list.
- `vscode://file/…` and `x-github-client://…` links handed to the system: no program lookup needed, but the prompts above, percent-encoding, and for GitHub Desktop the wrong kind of address.
- Starting `code.cmd` / `github.bat`: they run through `cmd.exe`, where quoting rules differ from every other program; Rust refuses some arguments for `.bat` files for that reason (CVE-2024-24576).

## Consequences
- `projects.json` is not in the data file, so a data backup does not carry the project list; tasks and focus sessions keep their project id and show "(a project not on this computer)" until the folder is added on the new PC. Said in DATA.md.
- A project on an unplugged drive stays listed and says so; its buttons are off until the drive is back.
- The program lookup is Windows- and Mac-specific code that is Untested on those systems from this Linux build machine (rows D1 to D4 of the test matrix).
