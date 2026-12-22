# 033: Library files, pictures and music are sealed in pieces and read through `heliumfile:`

## Context
2.9 item 22: with the workspace lock on, Library files, pictures, videos and music were still plain on disk (only the data file, backups and extracted text were sealed). Sealing a video whole would make the page decrypt gigabytes to seek.

## Decision
- Files in `library/`, `media/` and `music/` are kept as `HWENC2\n`, an 8-byte random prefix, then the vault's pieces: 1 MiB of plain bytes each, AES-256-GCM with the workspace key, the piece number and a "last piece" flag in the additional data (lockfiles.rs). One piece opens on its own, so a range decrypts only the pieces it touches.
- The page reads these files only through Helium's own `heliumfile:` scheme, which serves the main window and nothing else (a Watch tab, the reader or a web app window gets 403), opens sealed or plain files, answers HTTP ranges (206 with `Content-Range`, exposed to the page), and refuses while Helium is locked. The asset protocol no longer serves any folder, and the content security policy no longer allows it.
- Turning the lock on seals the folders in a background thread, after setup and after every unlock, so a large Library does not hold up the switch and an interrupted run resumes. Turning it off stops that thread and opens every file before the lock file is removed.
- Rust readers (text extraction, EPUB and Word readers, the music decoder, PDF passwords, share files) read through one decrypting reader that seeks. Only "Open in its usual program" and moving a file into the vault need a plain copy, written to the vault's private temporary folder, which is emptied when Helium starts and quits.

## Alternatives considered
- Sealing each file whole (the older `HWENC1`): simple, but seeking a video would decrypt it all. Old `HWENC1` media still reads and is re-sealed in pieces.
- Decrypting to temporary files for the page: plain copies on disk defeat the point.
- Keeping the asset protocol with a decrypting filter: it cannot answer per-webview, and it served every webview.

## Consequences
- A full export (Settings › Backup) holds these files as they are on disk: encrypted while the lock is on.
- Changes made in another program to a file opened with "Open in its usual program" do not come back into Helium while the lock is on.
- Each range answer reads at most 8 MiB for an open-ended request; a whole file asked for without a range is refused above 300 MB (players ask in ranges).
