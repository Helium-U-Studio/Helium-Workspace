# 059: Bytecode is made by the language's own compiler, and nothing is run

Date: 2026-12-24 (3.5.0)

## Context
The owner wants to see the bytecode of the code being written.

## Decision
- Luau: luau-lsp, which Helium already ships and runs, has requests for bytecode, machine code and compiler remarks.
- Python: the person's own Python with `compile` and `dis`. Rust: the person's own `rustc` with `--emit mir` or `asm`.
- The text goes in by stdin. Only rustc writes, into a temporary folder that is deleted afterwards. No shell, 20 seconds at most.
- The program is compiled and never run. Importing a module or building a Cargo project would run code, so neither is done.

## Alternatives considered
- Compilers inside Helium: another 100 MB for Python and Rust.
- `cargo build` for a whole project: it runs build scripts.

## Consequences
- A Rust file that uses other crates cannot be shown; the message says why.
- Python's instructions differ between versions. An instruction Helium does not know is shown without an explanation.
