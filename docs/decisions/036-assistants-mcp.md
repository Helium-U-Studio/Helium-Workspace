# 036: Assistants: a stdio helper and a loopback door, the page decides what is shared

Date: 2026-12-19 (3.0.0-alpha.2)

## Context

The owner wants to connect Claude (first) and ChatGPT to Helium, reading and, with their Allow,
writing. Helium is local-only: nothing may listen on the network, and private things (Sensitive,
the streaming hide-list, locked notes, the Vault) must never leave. Claude Desktop and Claude Code
start local MCP servers as programs speaking JSON-RPC over stdio. ChatGPT's Developer mode
connects only to remote HTTPS MCP servers.

## Decision

- **`helium-mcp`** (`mcp-helper/`, its own tiny crate: std and serde_json, about 340 KB): the
  MCP server Claude starts. It holds no data and no logic about sharing. It lists ten tools,
  reads `mcp.json` (port and token) from the data folder given as `--data`, connects to
  127.0.0.1 and passes each `tools/call` through. Helium not running or Assistants off is a tool
  error in words.
- **The door** (`src-tauri/src/mcp.rs`): only while Assistants is on, Helium listens on
  127.0.0.1 at a port the system picks and writes the port and a fresh 256-bit token to
  `mcp.json` (0600 on Unix; inside the account's AppData on Windows). The first line of a
  connection must be the token (compared in constant time) or it is closed without an answer.
  At most 4 connections, 1 MiB per request, 3 MiB per answer, 15 minutes idle. Turning it off or
  leaving Helium closes the listener and the connections, fails waiting calls and deletes the file.
  A locked workspace answers "locked" without asking the page.
- **The page decides** (`web/src/72-assistants.js`): areas are off / read / read and add; every
  list goes through `asstShare`, which drops Sensitive and locked items and applies the hide-list
  whether or not Private is on (`pvAlways`). Tool names must be ones the page defines.
- **Writes are additions only, each confirmed in Helium** (Allow / Deny, one question at a time,
  up to 5 waiting, 2 minutes). Text from the assistant is length-capped and escaped; it can be
  undone. No edit, no delete, no file access in v1.
- **Text returned is data.** The helper's instructions tell the client so; Helium cannot stop a
  model being influenced by a note's text, which is why writes always ask.
- **ChatGPT later:** it needs a tunnel from the internet to this PC. That is a separate,
  labelled "needs internet" switch with its own token, designed once the Claude path works on
  their PC.

## Alternatives considered

- *An HTTP MCP server inside Helium:* works for both clients in principle, but Claude Desktop's
  local servers are stdio, and an HTTP server invites browser-based attacks (DNS rebinding) that
  the token-first raw TCP line protocol does not have to defend against.
- *The helper reads the data file itself:* it would need the lock key, would bypass the page's
  rules, and would work while Helium is closed. Rejected.
- *A named pipe / Unix socket instead of TCP:* tighter by default, but two code paths; loopback
  with a 256-bit token in a file only the account can read gives the same boundary (another
  program running as the user can read their files either way).
- *Let the assistant edit and delete:* a wrong or injected instruction could destroy data;
  additions are undoable and each is seen first.

## Consequences

- The zip grows by about 0.3 MB (`mcp/helium-mcp.exe`, signed by the build as distributor).
- Another program running as the same Windows user could read `mcp.json` and ask for what the
  areas allow while Assistants is on. That program could already read the unlocked data folder;
  with the workspace lock on it gains only what the areas allow. Turn Assistants off when not
  in use if that matters.
- What Claude reads is sent to Anthropic as part of the conversation. Settings says so.
- New tools must be added in both `mcp-helper/src/main.rs` (the list) and `72-assistants.js`
  (the code); a tool only in the helper answers "no such tool".
