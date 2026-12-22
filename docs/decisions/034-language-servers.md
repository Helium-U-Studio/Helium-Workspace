# 034: Language servers in Library › Code: Rust runs them, the page sees a virtual folder

Date: 2026-12-19 (2.9.0-alpha.4, item 25)

## Context

Library › Code is Monaco, the editor inside VS Code. For Luau (Roblox), Rust and Python, the
suggestions, problems and go-to-definition that make VS Code useful come from language servers:
separate programs that speak LSP (JSON-RPC over stdin/stdout). JavaScript and TypeScript are
already covered by Monaco's own TypeScript worker. Helium is offline-first, so the Luau server
has to work without internet, and the page must never be able to start an arbitrary program.

## Decision

- **Rust starts the server, never the page.** `lsp_start(lang)` takes only a language name
  (`luau`, `rust`, `python`); Rust picks the program and its arguments (`lsp.rs`), starts it
  with no shell, in the folder the Code tab works in, and frames messages (`Content-Length`).
  At most 4 servers run; one unused for 10 minutes is stopped; all stop at exit, when the page
  reloads (including locking) and when the Code tab changes folder.
- **The page sees a virtual folder.** Files are named to the server under
  `file:///helium-root/`; Rust swaps that for the real address on the way in, and every
  spelling of the real address (drive letter case, `%3A`, lower-case escapes) for the virtual
  one on the way out. Places outside the folder (the Roblox definitions, Rust's standard
  library) are left as they are and the page does not open them.
- **luau-lsp ships with Helium**, pinned to 1.71.0 and checked by SHA-256
  (`scripts/fetch-luau-lsp.sh`), with the Roblox type definitions at PluginSecurity level
  (`globalTypes.PluginSecurity.d.luau`, from the same release's source). The binary lives in
  `src-tauri/lsp/<platform>/`, is not in the repository or the source zip, and is added by the
  platform configs (`tauri.windows.conf.json`, `tauri.macos.conf.json`) and beside the portable
  exe by `pack-windows.sh`. It is MIT-licensed. The Windows build signs the copy it ships with
  the Helium U Studios certificate, as it signs every program in the installer (Tauri's sign
  command): that signature says who distributed this copy, after its checksum matched the
  release, not who wrote it (as VS Code ships ripgrep signed by Microsoft). Its author and
  licence are in `docs/licences/luau-lsp-LICENSE.txt`.
- **Rust and Python servers are the user's own**, used only if installed: rust-analyzer (on
  PATH or in `~/.cargo/bin`); pyright (npm's, run with Node since npm installs a `.cmd` that
  would need a shell; or pip's, which is a real program) or pylsp. Each language can be turned
  off from the Code status bar.
- **Full-text sync**, 250 ms after typing stops, and before any request so answers match what
  is on screen. Files over 4 MB are edited without a server.

## Alternatives considered

- *Monaco's languages only (no servers):* no types, no Roblox API, no cross-file definitions.
- *Run the servers in the page (WebAssembly builds):* none exist for luau-lsp or rust-analyzer
  that work on real folders.
- *Bundle the Roblox API docs file (`api-docs/en-us.json`):* richer hover text, but it is
  generated from Roblox's documentation, whose licence for redistribution is unclear. Left out;
  hover shows types without the prose.
- *Give the page real paths:* simpler, but it would put the user's account folder (often their
  name) into the page, where Stream privacy and screenshots can expose it.
- *Incremental sync:* less to send per keystroke, but a source of drift bugs; full text at
  250 ms is cheap at the sizes edited here.

## Consequences

- The Windows zip grows by about 18 MB (luau-lsp.exe) plus 0.8 MB of definitions.
- rust-analyzer runs a project's build scripts and proc macros, as it does in VS Code; the
  status bar says so. Opening a Rust project you do not trust has the same risk as in VS Code.
- With the workspace lock on, Helium's own code folder is sealed on disk, so servers only see
  the open files; projects are not sealed and are seen whole.
- A server's update means a new pinned version and checksum in the fetch script.
