# 062: The R on the computer runs only after a yes

Date: 2026-12-24 (3.6.0)

## Context
Large data, Stan, Shiny or a package webR lacks need an R that is installed. Such an R can do whatever a program can.

## Decision
- `rproc.rs` finds it, or the person picks it. Before the first start a window of the system asks, naming the program. The page cannot answer for the person.
- The yes is for that one program file and is kept in `r/allowed.json`. Another program is asked about again. It can be taken back.
- R is started directly, without a shell, with a small loop (`serve.R`) that reads calls line by line from stdin. The same helper (`helium.R`) serves both kinds of R, so the page does not care which one runs.
- Stop ends the program and starts it again with the variables from before the run. Windows has no quiet way to interrupt a program without a console.
- It ends with Helium, with the workspace lock, and when the other kind is chosen.

## Alternatives considered
- Asking in the page: something in the page could press the button.
- Running each script with `Rscript`: no variables between runs.

## Consequences
- After Stop, what the stopped run had made is lost, and variables over 80 MB together are not kept.
- What R prints is cut at 4 million letters a run.
