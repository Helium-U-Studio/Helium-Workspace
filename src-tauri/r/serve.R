# The R on this computer: reads one line at a time from Helium, each a call to the helper, and does
# it. Started by rproc.rs with the helper's path. Ends when Helium closes its side.
local({
  args <- commandArgs(TRUE)
  source(args[1L], local = new.env(), encoding = "UTF-8")
  sink(stdout(), type = "message")
  from <- file("stdin", open = "r", blocking = TRUE)
  repeat {
    line <- readLines(from, n = 1L, warn = FALSE)
    if (!length(line)) break
    if (!nzchar(line)) next
    tryCatch(eval(parse(text = line, keep.source = FALSE), as.environment("tools:helium")), error = function(e) get(".hw", "tools:helium")$tell("broke", m = conditionMessage(e)))
  }
})
