# Helium Workspace's helper inside R (3.6.0). The same file runs in the built-in R (webR, in a sealed
# frame) and in the R on the computer (rproc.rs). It runs code, and tells Helium what happened in
# messages hidden in the output: \001{json}\002 and a new line. Everything else printed is shown as it
# is. Only base R is used, from 3.6 on. Nothing here is visible as a variable: it is attached as
# "tools:helium", like RStudio's own helpers.
local({
  hw <- new.env(parent = baseenv())
  dir <- normalizePath(tempdir(), winslash = "/")

  # ----- talking to Helium -----
  js_str <- function(x) {
    x <- enc2utf8(as.character(x)); x[is.na(x)] <- "NA"
    x <- gsub("\\", "\\\\", x, fixed = TRUE); x <- gsub("\"", "\\\"", x, fixed = TRUE)
    x <- gsub("\n", "\\n", x, fixed = TRUE); x <- gsub("\r", "\\r", x, fixed = TRUE); x <- gsub("\t", "\\t", x, fixed = TRUE)
    x <- gsub("[\001-\037\177]", " ", x, useBytes = TRUE); Encoding(x) <- "UTF-8"
    bad <- !validUTF8(x); if (any(bad)) x[bad] <- iconv(x[bad], "UTF-8", "ASCII", sub = "?")
    paste0("\"", x, "\"")
  }
  js <- function(x) {
    if (is.null(x)) return("null")
    if (is.list(x)) {
      v <- vapply(x, js, "")
      if (is.null(names(x))) return(paste0("[", paste(v, collapse = ","), "]"))
      return(paste0("{", paste0(js_str(names(x)), ":", v, collapse = ","), "}"))
    }
    if (!length(x)) return("[]")
    one <- length(x) == 1 && !inherits(x, "AsIs")
    v <- if (is.logical(x)) ifelse(is.na(x), "null", ifelse(x, "true", "false"))
      else if (is.numeric(x)) ifelse(is.finite(x), format(as.numeric(x), digits = 15, trim = TRUE, scientific = FALSE, justify = "none"), "null")
      else js_str(x)
    if (one) v else paste0("[", paste(v, collapse = ","), "]")
  }
  hw$tell <- function(t, ...) {
    cat("\001", js(c(list(t = t), list(...))), "\002\n", sep = "")
    flush(stdout())
  }
  tell <- hw$tell
  short <- function(x, n = 300L) { x <- paste(x, collapse = "\n"); if (nchar(x, "chars", allowNA = TRUE) %in% NA) return("?"); if (nchar(x) > n) paste0(substr(x, 1L, n), "...") else x }
  # a file as text that JSON can hold; pictures are small, so twice their size is no matter
  hex <- function(file) paste(as.character(readBin(file, "raw", file.size(file))), collapse = "")
  text_of <- function(file) paste(readLines(file, warn = FALSE, encoding = "UTF-8"), collapse = "\n")
  quiet <- function(e) suppressWarnings(suppressMessages(e))

  # ----- plots -----
  # Drawn on a device that keeps what was drawn, then drawn again as a picture of the size Helium
  # shows. The last PLOTS_MAX are kept, so an old one can be shown larger or saved.
  PLOTS_MAX <- 30L
  P <- new.env(); P$all <- list(); P$last <- 0L; P$dev <- 0L; P$fresh <- TRUE; P$w <- 640; P$h <- 460; P$scale <- 1.5; P$shown <- NULL; P$back <- FALSE
  RES <- 96
  open_dev <- function(...) {
    grDevices::png(filename = file.path(tempdir(), "helium-dev-%03d.png"), width = P$w, height = P$h, res = RES, ...)
    grDevices::dev.control(displaylist = "enable")
    P$dev <- grDevices::dev.cur(); P$fresh <- TRUE; P$shown <- NULL
    # the pane has another size, so this is a new page: the last plot goes on it, for lines() and the like
    if (P$back) { P$back <- FALSE; if (length(P$all)) quiet(tryCatch({ last <- P$all[[length(P$all)]]; grDevices::replayPlot(last); P$shown <- grDevices::recordPlot()[[1L]]; P$fresh <- FALSE }, error = function(e) NULL)) }
    invisible()
  }
  on_ours <- function() P$dev > 1L && grDevices::dev.cur() == P$dev && identical(names(grDevices::dev.cur()), names(P$dev))
  drawn <- function() { if (!on_ours()) return(NULL); r <- grDevices::recordPlot(); if (is.null(r) || length(r[[1L]]) == 0L) NULL else r }
  # is there more on it than the empty page a new plot starts with?
  anything <- function(r) {
    skip <- c("C_plot_new", "palette", "palette2", "C_layout", "C_par", "L_newpage", "L_newpagerecording", "C_strWidth", "C_strHeight")
    calls <- vapply(r[[1L]], function(x) { f <- tryCatch(x[[2L]][[1L]]$name, error = function(e) NULL); if (is.null(f)) "?" else as.character(f)[1L] }, "")
    !all(calls %in% skip)
  }
  draw_file <- function(rec, file, fmt, w, h, scale = 1) {
    old <- grDevices::dev.cur()
    if (fmt == "png") grDevices::png(file, width = w * scale, height = h * scale, res = RES * scale)
    else if (fmt == "svg") grDevices::svg(file, width = w / RES, height = h / RES)
    else if (capabilities("cairo")) grDevices::cairo_pdf(file, width = w / RES, height = h / RES)
    else grDevices::pdf(file, width = w / RES, height = h / RES)
    mine <- grDevices::dev.cur()
    on.exit({ if (mine %in% grDevices::dev.list()) grDevices::dev.off(mine); if (old > 1L && old %in% grDevices::dev.list()) grDevices::dev.set(old) })
    quiet(grDevices::replayPlot(rec))
    invisible(file)
  }
  keep_plot <- function() {
    r <- tryCatch(drawn(), error = function(e) NULL)
    if (is.null(r) || identical(r[[1L]], P$shown) || !anything(r)) return(invisible())
    new <- P$fresh || !length(P$all)
    if (new) P$last <- P$last + 1L
    P$all[[as.character(P$last)]] <- r
    if (length(P$all) > PLOTS_MAX) P$all <- utils::tail(P$all, PLOTS_MAX)
    P$fresh <- FALSE; P$shown <- r[[1L]]
    hw$plot(P$last, new)
  }
  hw$plot <- function(id, new = FALSE, w = P$w, h = P$h) {
    rec <- P$all[[as.character(id)]]; if (is.null(rec)) return(invisible())
    file <- file.path(dir, sprintf("helium-plot-%d.png", id))
    ok <- tryCatch({ draw_file(rec, file, "png", w, h, P$scale); TRUE }, error = function(e) { tell("plotbad", id = id, m = conditionMessage(e)); FALSE })
    if (ok) { tell("plot", id = id, new = new, w = w, h = h, hex = hex(file)); unlink(file) }
    invisible()
  }
  before_page <- function(...) { if (on_ours()) { keep_plot(); P$fresh <- TRUE }; invisible() }
  # with par(mfrow), several plots share one page
  before_plot <- function(...) if (on_ours() && isTRUE(graphics::par("page"))) before_page()
  hw$size <- function(w, h, scale) { P$w <- max(200, w); P$h <- max(150, h); P$scale <- scale; if (P$dev > 1L && P$dev %in% grDevices::dev.list()) { grDevices::dev.off(P$dev); P$back <- TRUE }; P$dev <- 0L; invisible() }
  hw$export <- function(id, fmt, w, h, scale = 1, ask = 0) {
    file <- file.path(dir, sprintf("helium-export-%d.%s", id, fmt)); rec <- P$all[[as.character(id)]]
    m <- tryCatch({ if (is.null(rec)) stop("That plot is no longer kept."); draw_file(rec, file, fmt, w, h, scale); NULL }, error = conditionMessage)
    if (is.null(m)) { tell("exported", ask = ask, id = id, fmt = fmt, hex = hex(file)); unlink(file) } else tell("exportbad", ask = ask, id = id, m = m)
    invisible()
  }
  hw$forget <- function(id) { P$all[[as.character(id)]] <- NULL; invisible() }

  # ----- running code -----
  # what each kind of value prints like at the prompt; help pages go to Helium's Help
  show_value <- function(v) {
    if (inherits(v, "help_files_with_topic")) return(hw$help_files(v))
    if (inherits(v, "hsearch")) return(print_search(v))
    if (P$report && is.data.frame(v) && nrow(v) > 0L && ncol(v) > 0L) return(report_table(v))
    if (isS4(v)) methods::show(v) else print(v)
  }
  # ----- reports: an empty workspace for the time they run, data frames as tables, `r code` in the text -----
  P$report <- FALSE; P$aside <- NULL
  hw$aside <- function(on) {
    n <- ls(globalenv(), all.names = TRUE)
    if (on) { P$aside <- mget(n, envir = globalenv()); rm(list = n, envir = globalenv()) }
    else if (!is.null(P$aside)) { rm(list = n, envir = globalenv()); list2env(P$aside, globalenv()); P$aside <- NULL }
    P$report <- on; if (P$dev > 1L && P$dev %in% grDevices::dev.list()) grDevices::dev.off(P$dev); P$dev <- 0L; P$back <- FALSE; P$fresh <- TRUE; invisible()
  }
  hw$inline <- function(code, ask) { r <- tryCatch(paste(format(eval(parse(text = code), globalenv()), digits = 4L, big.mark = ","), collapse = ", "), error = function(e) paste0("[", conditionMessage(e), "]")); tell("inline", ask = ask, s = r) }
  report_table <- function(d, most = 200L) {
    p <- utils::head(d, most); num <- vapply(p, is.numeric, NA); rn <- if (is.character(attr(d, "row.names"))) row.names(p)
    tell("rtable", head = I(names(p)), num = I(unname(num)), rn = if (is.null(rn)) NULL else I(rn), rows = nrow(d), data = lapply(unname(as.list(p)), function(k) { s <- if (is.numeric(k)) format(k, digits = 5L, trim = TRUE) else cell(k); lapply(unname(s), function(y) if (is.na(y)) "" else y) }))
  }
  tidy_call <- function(cl) { if (is.null(cl)) return(NULL); s <- tryCatch(deparse(cl, width.cutoff = 100L, nlines = 1L)[1L], error = function(e) ""); if (grepl("^(eval|withVisible|doTryCatch|show_value)\\(", s)) NULL else short(s, 160L) }
  trace_of <- function(calls) {
    s <- vapply(calls, function(cl) short(tryCatch(deparse(cl, nlines = 1L)[1L], error = function(e) "?"), 140L), "")
    at <- which(s == "eval(ex, globalenv())"); if (length(at)) s <- s[-seq_len(at[length(at)])]
    s <- s[!grepl("^(\\.handleSimpleError|h\\(simpleError|withCallingHandlers|withVisible|tryCatch|doTryCatch|tryCatchOne|tryCatchList|stop\\(|\\(function|value\\[\\[|signalCondition)", s)]
    utils::head(rev(s), 12L)
  }
  # Runs `code`. id: Helium's number for this run; first: the line of the script it starts on; echo:
  # show the lines as they run. Stops at the first error, like R's own console with a pasted script.
  hw$run <- function(code, id, first = 1L, echo = TRUE, file = "console") {
    lines <- strsplit(code, "\n", fixed = TRUE)[[1L]]
    tell("start", id = id)
    done <- FALSE; on.exit(if (!done) tell("done", id = id, ok = FALSE))
    keep <- options(keep.source = TRUE); on.exit(options(keep), add = TRUE)
    ok <- tryCatch({
      exprs <- parse(text = lines, keep.source = TRUE, srcfile = srcfilecopy(file, lines))
      refs <- attr(exprs, "srcref"); TRUE
    }, error = function(e) {
      m <- conditionMessage(e); where <- "^[^\n]*?:([0-9]+):[0-9]+: "
      at <- if (grepl(where, m, perl = TRUE)) as.integer(sub(paste0("(?s)", where, ".*"), "\\1", m, perl = TRUE)) else NA
      m <- sub(where, "", m, perl = TRUE)
      tell("err", id = id, m = paste("I cannot read this:", m), line = if (is.na(at)) NULL else at + first - 1L, call = NULL, trace = I(character()))
      FALSE
    })
    if (ok) for (i in seq_along(exprs)) {
      a <- refs[[i]][1L]; b <- refs[[i]][3L]
      if (echo) tell("src", id = id, a = a + first - 1L, b = b + first - 1L, code = I(as.character(refs[[i]], useSource = TRUE)))
      ok <- one(exprs[[i]], id, a + first - 1L); keep_plot()
      if (!ok) break
    }
    hw$keep()
    done <- TRUE; tell("done", id = id, ok = ok)
    invisible()
  }
  one <- function(ex, id, line) {
    trace <- character()
    tryCatch({
      withCallingHandlers({
        v <- withVisible(eval(ex, globalenv()))
        if (v$visible) show_value(v$value)
        assign(".Last.value", v$value, envir = hw)
      },
      warning = function(w) { tell("warn", id = id, m = short(conditionMessage(w), 2000L), call = tidy_call(conditionCall(w))); if (!is.null(findRestart("muffleWarning"))) invokeRestart("muffleWarning") },
      message = function(m) { tell("msg", id = id, m = sub("\n$", "", short(conditionMessage(m), 4000L))); if (!is.null(findRestart("muffleMessage"))) invokeRestart("muffleMessage") },
      error = function(e) trace <<- trace_of(sys.calls()))
      TRUE
    }, error = function(e) {
      pkg <- if (inherits(e, "packageNotFoundError")) e$package else sub(".*there is no package called .(.*?)[\u2019'].*", "\\1", conditionMessage(e))
      need <- if (inherits(e, "packageNotFoundError") || grepl("there is no package called", conditionMessage(e), fixed = TRUE)) pkg
      tell("err", id = id, m = short(conditionMessage(e), 4000L), call = tidy_call(conditionCall(e)), line = line, trace = I(trace), need = need)
      FALSE
    }, interrupt = function(e) FALSE) # Stop: what the code had made by then stays
  }

  # ----- variables, tables -----
  one_line <- function(v) {
    if (is.function(v)) return(short(trimws(sub("^function ", "function", deparse(args(v), nlines = 1L)[1L])), 90L))
    if (is.data.frame(v)) return(sprintf("%s rows, %s columns", format(nrow(v), big.mark = ","), format(ncol(v), big.mark = ",")))
    if (is.factor(v)) return(short(paste0(nlevels(v), " levels: ", paste(utils::head(levels(v), 5L), collapse = ", ")), 90L))
    if (is.atomic(v) && is.null(dim(v))) {
      n <- length(v); if (!n) return("empty")
      s <- if (is.character(v)) paste0("\"", substr(utils::head(v, 8L), 1L, 40L), "\"") else tryCatch(format(utils::head(v, 8L), digits = 4L, trim = TRUE), error = function(e) "")
      return(short(paste0(paste(s, collapse = if (is.character(v)) ", " else "  "), if (n > 8L) " ..." else ""), 90L))
    }
    if (is.array(v)) return(paste(dim(v), collapse = " \u00d7 "))
    if (inherits(v, "formula")) return(short(deparse(v)[1L], 90L))
    if (is.list(v)) return(paste(length(v), if (length(v) == 1L) "part" else "parts"))
    short(tryCatch(utils::capture.output(utils::str(v, max.level = 0L))[1L], error = function(e) ""), 90L)
  }
  hw$vars <- function(ask = 0) {
    n <- ls(globalenv()); many <- length(n); n <- utils::head(n, 500L)
    v <- lapply(n, function(k) {
      if (bindingIsActive(as.symbol(k), globalenv())) return(list(n = k, c = "active", k = "value", b = 0, s = ""))
      x <- tryCatch(get(k, envir = globalenv()), error = function(e) NULL)
      list(n = k, c = class(x)[1L], k = if (is.function(x)) "function" else if (is.data.frame(x) || is.matrix(x)) "table" else "value",
        b = as.numeric(utils::object.size(x)), s = tryCatch(one_line(x), error = function(e) ""), l = length(x))
    })
    tell("vars", ask = ask, many = many, list = v)
  }
  cell <- function(x) {
    if (is.list(x) && !is.data.frame(x)) return(vapply(x, function(y) short(tryCatch(one_line(y), error = function(e) "?"), 60L), ""))
    if (is.numeric(x) && !inherits(x, c("Date", "POSIXct", "difftime"))) { s <- vapply(x, function(y) format(y, digits = 7L, trim = TRUE), ""); s[is.na(x) & !is.nan(x)] <- NA; return(s) }
    s <- as.character(x); long <- !is.na(s) & nchar(s, allowNA = TRUE) > 500L; long[is.na(long)] <- FALSE; s[long] <- paste0(substr(s[long], 1L, 500L), "..."); s
  }
  as_table <- function(x) {
    if (is.matrix(x)) { d <- as.data.frame(x, stringsAsFactors = FALSE); if (is.null(colnames(x))) names(d) <- paste0("[,", seq_len(ncol(x)), "]"); return(d) }
    if (is.data.frame(x)) return(x)
    if (is.table(x)) return(as.data.frame(x, stringsAsFactors = FALSE))
    if (is.atomic(x) && length(x)) return(if (is.null(names(x))) data.frame(value = x, stringsAsFactors = FALSE) else data.frame(name = names(x), value = unname(x), stringsAsFactors = FALSE))
    stop("This is not a table.")
  }
  # part of a table: rows from..from+n-1, in the order of column `by` when that is not 0
  hw$table <- function(name, from = 1, n = 100, by = 0, down = FALSE, ask = 0, cols = 60) {
    d <- tryCatch(as_table(eval(parse(text = name)[[1L]], globalenv())), error = function(e) conditionMessage(e))
    if (is.character(d)) return(tell("tablebad", ask = ask, name = name, m = d))
    rows <- seq_len(nrow(d))
    if (by > 0 && by <= ncol(d)) rows <- tryCatch(order(xtfrm(d[[by]]), decreasing = down), error = function(e) rows)
    at <- rows[rows_in(from, n, nrow(d))]; keep <- seq_len(min(ncol(d), cols)); p <- d[at, keep, drop = FALSE]
    rn <- if (is.integer(attr(d, "row.names"))) as.character(at) else row.names(d)[at]
    tell("table", ask = ask, name = name, rows = nrow(d), cols = ncol(d), from = from, by = by, down = down, head = I(names(p)), kind = I(vapply(p, function(k) class(k)[1L], "")), num = I(vapply(p, is.numeric, NA)),
      rn = I(rn), data = lapply(unname(as.list(p)), function(k) { s <- unname(cell(k)); lapply(s, function(y) if (is.na(y)) NULL else y) }))
  }
  rows_in <- function(from, n, all) if (from > all) integer() else seq(from, min(all, from + n - 1))
  View <- function(x, title) { nm <- deparse(substitute(x), nlines = 1L)[1L]; tell("view", name = nm); invisible() }

  # ----- sheets: Helium writes them to a file before a run that names them, and reads what comes back -----
  sheets <- Sys.getenv("HELIUM_SHEETS", file.path(dir, "helium-sheets"))
  # a name may hold anything, so its file is called by a number made of it (sheetFile in rtalk.js)
  sheet_file <- function(name) { n <- utf8ToInt(enc2utf8(name)); h <- 7; for (k in n) h <- (h * 31 + k) %% 2147483647; sprintf("s%.0f-%d.csv", h, length(n)) }
  read_sheet <- function(name) {
    f <- file.path(sheets, sheet_file(name))
    if (!file.exists(f)) stop("There is no sheet called \"", name, "\" in Helium. Write its name in quotes, just as it is on its tab.", call. = FALSE)
    utils::read.csv(f, check.names = FALSE, stringsAsFactors = FALSE, na.strings = c("", "NA"), encoding = "UTF-8")
  }
  write_sheet <- function(x, name = deparse(substitute(x))[1L]) {
    d <- as_table(x)
    if (is.character(attr(d, "row.names")) && !identical(row.names(d), as.character(seq_len(nrow(d))))) d <- cbind(name = row.names(d), d)
    if ((nrow(d) + 1) * ncol(d) > 20000) stop("A sheet holds 20,000 cells; this has ", format((nrow(d) + 1) * ncol(d), big.mark = ","), ". Write a part of it, such as head(x, 500).", call. = FALSE)
    d[] <- lapply(d, function(k) if (is.list(k)) cell(k) else if (is.factor(k)) as.character(k) else k)
    P$sheets <- (if (is.null(P$sheets)) 0L else P$sheets) + 1L
    f <- file.path(dir, sprintf("helium-out-%d.csv", P$sheets))
    utils::write.csv(d, f, row.names = FALSE, na = "", fileEncoding = "UTF-8")
    tell("sheet", name = short(name, 80L), csv = text_of(f)); unlink(f)
    invisible(x)
  }

  # ----- help, completion, packages -----
  hw$help_files <- function(h) {
    f <- as.character(h); topic <- attr(h, "topic")
    if (!length(f)) return(tell("nohelp", topic = topic))
    out <- file.path(dir, "helium-help.html"); pkg <- basename(dirname(dirname(f[1L])))
    m <- tryCatch({ quiet(tools::Rd2HTML(utils:::.getHelpFile(f[1L]), out = out, package = pkg, stages = c("build", "install", "render"))); NULL }, error = conditionMessage)
    if (is.null(m)) tell("help", topic = topic, pkg = pkg, html = text_of(out), more = I(basename(dirname(dirname(f[-1L]))))) else tell("nohelp", topic = topic, m = m)
  }
  hw$help <- function(topic, pkg = NULL) {
    h <- tryCatch(if (is.null(pkg)) utils::help((topic), try.all.packages = FALSE) else utils::help((topic), package = (pkg)), error = function(e) NULL)
    if (is.null(h)) tell("nohelp", topic = topic) else hw$help_files(h)
  }
  print_search <- function(v) { m <- v$matches; if (!nrow(m)) return(tell("nohelp", topic = v$pattern)); m <- unique(m[c("Package", "Topic", "Title")]); tell("search", topic = v$pattern, list = lapply(seq_len(min(60L, nrow(m))), function(i) list(p = m$Package[i], n = m$Topic[i], s = m$Title[i]))) }
  hw$complete <- function(line, pos, ask) {
    r <- tryCatch({
      utils:::.assignLinebuffer(line); utils:::.assignEnd(pos); tok <- utils:::.guessTokenFromLine(); utils:::.completeToken()
      list(tok, utils::head(utils:::.retrieveCompletions(), 120L))
    }, error = function(e) list("", character()))
    tell("complete", ask = ask, token = if (length(r[[1L]])) r[[1L]][1L] else "", list = I(as.character(r[[2L]])))
  }
  hw$packages <- function(ask = 0) {
    p <- quiet(utils::installed.packages(noCache = TRUE, fields = "Title")); p <- p[!duplicated(p[, "Package"]) & !(boxed & p[, "Package"] %in% c("webr", "translations")), , drop = FALSE]; on <- .packages()
    tell("packages", ask = ask, list = lapply(seq_len(nrow(p)), function(i) list(n = p[i, "Package"][[1L]], v = p[i, "Version"][[1L]], s = p[i, "Title"][[1L]], on = p[i, "Package"][[1L]] %in% on, base = p[i, "Priority"][[1L]] %in% "base")))
  }

  # Installing. The built-in R takes packages from Helium's own store, which gets them from one place
  # on the internet when that is allowed; the R on the computer from CRAN, into the person's library.
  boxed <- identical(R.version$os, "emscripten")
  hw$installed <- function() {
    p <- utils::installed.packages(noCache = TRUE); p <- p[!p[, "Priority"] %in% "base" & p[, "Package"] != "webr" & p[, "Package"] != "translations", , drop = FALSE]
    I(unname(paste0(p[, "Package"], "_", p[, "Version"])))
  }
  hw$install <- function(pkgs, ask = 0) {
    m <- tryCatch({
      if (boxed) quiet_webr(webr::install(pkgs)) else {
        lib <- .libPaths()[1L]
        if (file.access(lib, 2L) != 0L) { lib <- strsplit(Sys.getenv("R_LIBS_USER"), .Platform$path.sep, fixed = TRUE)[[1L]][1L]; dir.create(lib, recursive = TRUE, showWarnings = FALSE); .libPaths(c(lib, .libPaths())) }
        utils::install.packages(pkgs, lib = lib, quiet = TRUE)
      }
      gone <- pkgs[!vapply(pkgs, function(p) length(find.package(p, quiet = TRUE)) > 0L, NA)]
      if (length(gone)) stop("Not found, or it could not be installed: ", paste(gone, collapse = ", "), call. = FALSE)
      NULL
    }, error = conditionMessage)
    tell("installed", ask = ask, pkgs = I(pkgs), ok = is.null(m), m = m, all = if (boxed) hw$installed() else NULL)
    invisible(is.null(m))
  }
  quiet_webr <- function(e) withCallingHandlers(e, warning = function(w) invokeRestart("muffleWarning"), message = function(m) { tell("msg", id = 0, m = sub("Downloading webR package", "Getting", sub("\n$", "", conditionMessage(m)))); invokeRestart("muffleMessage") })
  # packages from the store of earlier days: "ggplot2_4.0.1". One that fails is left out and named
  hw$mount <- function(all) {
    from <- sprintf("%s/bin/emscripten/contrib/%s/", sub("/$", "", getOption("webr_pkg_repos")[1L]), sub("\\.[^.]+$", "", as.character(getRversion())))
    bad <- all[!vapply(all, function(n) { p <- sub("_.*", "", n); tryCatch({ quiet(webr::mount(file.path(.libPaths()[1L], p), paste0(from, n, ".tgz"))); TRUE }, error = function(e) tryCatch({ quiet(webr:::install_tgz(sub("/$", "", from), .libPaths()[1L], p, sub("^[^_]*_", "", n))); TRUE }, error = function(e) FALSE)) }, NA)]
    tell("mounted", n = length(all) - length(bad), bad = I(bad))
  }
  install.packages <- function(pkgs, ...) { if (!is.character(pkgs)) stop("Write the names in quotes, like install.packages(\"ggplot2\").", call. = FALSE); if (length(list(...)) && !boxed) return(utils::install.packages(pkgs, ...)); if (!hw$install(pkgs)) stop("Not installed.", call. = FALSE); invisible() }

  # ----- what survives Stop: the variables after the last run, and which packages were on -----
  KEEP_MAX <- if (boxed) 10e6 else 80e6 # written after every run, so it has to be quick
  hw$keep <- function() {
    n <- ls(globalenv(), all.names = TRUE)
    size <- sum(vapply(n, function(k) if (bindingIsActive(as.symbol(k), globalenv())) 0 else as.numeric(utils::object.size(get(k, envir = globalenv()))), 0))
    f <- file.path(dir, "helium-keep.RData"); tmp <- paste0(f, ".new")
    ok <- size <= KEEP_MAX && tryCatch({ if (length(n)) save(list = n, envir = globalenv(), file = tmp, compress = FALSE) else file.create(tmp); file.rename(tmp, f) }, error = function(e) FALSE)
    tell("kept", ok = isTRUE(ok), size = size, n = length(n), file = f, pkgs = I(rev(.packages())))
  }
  hw$restore <- function(file, pkgs) {
    for (p in pkgs) if (!p %in% .packages()) tryCatch(quiet(library(p, character.only = TRUE)), error = function(e) NULL)
    n <- if (file.exists(file) && file.size(file) > 0) tryCatch(length(load(file, envir = globalenv())), error = function(e) 0L) else 0L
    tell("restored", n = n)
  }
  hw$files <- function(ask = 0) { f <- file.info(list.files(".", all.files = FALSE), extra_cols = FALSE); f <- f[f$isdir %in% FALSE & row.names(f) != "default.profraw", , drop = FALSE]; tell("files", ask = ask, wd = getwd(), list = lapply(seq_len(min(500L, nrow(f))), function(i) list(n = row.names(f)[i], b = f$size[i], m = as.numeric(f$mtime[i])))) }

  q <- quit <- function(...) stop("To end R, press Restart. Helium keeps it running for you.", call. = FALSE)

  environment(hw$run) <- environment()
  while ("tools:helium" %in% search()) detach("tools:helium", character.only = TRUE)
  tools <- attach(NULL, name = "tools:helium", warn.conflicts = FALSE)
  for (n in c("View", "read_sheet", "write_sheet", "install.packages", "q", "quit")) assign(n, get(n), envir = tools)
  assign(".hw", hw, envir = tools)
  makeActiveBinding(".Last.value", function() hw$.Last.value, tools)
  options(help.htmlmath = FALSE, help.htmltoc = FALSE, device = open_dev, warn = 0, help_type = "text", width = 80L, digits = 7L, menu.graphics = FALSE, browser = function(url) tell("browse", url = url[1L]), max.print = 5000L, scipen = 0)
  if (!boxed) {
    if (identical(unname(getOption("repos")["CRAN"]), "@CRAN@")) options(repos = c(CRAN = "https://cloud.r-project.org"))
    options(install.packages.compile.from.source = "never")
  }
  setHook("before.plot.new", before_plot, "append"); setHook("before.grid.newpage", before_page, "append")
  dir.create(sheets, showWarnings = FALSE)
  tell("ready", version = paste(R.version$major, R.version$minor, sep = "."), name = R.version.string, platform = R.version$platform, dir = dir, sheets = sheets, wd = getwd(), lib = I(.libPaths()))
})
