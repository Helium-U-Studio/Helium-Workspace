# 029: Standard PDF password protection with lopdf (AES-256)

## Context
Item 26, asked for in 2.6: "standard PDF password protection as well as the vault". The vault and Lock a file (`.hwlock`) only open in Helium. A standard PDF password opens in any PDF reader (Acrobat, Edge, Preview, phones).

## Decision
- **Save a copy with a password…** on a Library PDF writes a new PDF beside it, `<title> (with password).pdf`; the original is not changed. `pdfpass.rs` uses `lopdf =0.48.0` (MIT, default features off) with the PDF 2.0 standard security handler (V5, R6): AES-256, a random 32-byte file key, the chosen user password, and an owner password of random bytes nobody knows. All permissions are allowed: this is about who can read it; print and copy limits are not enforced reliably by readers and are not offered.
- Passwords: 6 characters or more, at most 127 bytes (the PDF limit), no control characters; letters beyond ASCII are allowed (lopdf prepares them as PDF 2.0 asks). Helium does not keep it.
- A PDF that already has a password is refused (Helium never removes or replaces one).
- The PDF reader now asks for the password of a protected PDF (pdf.js `onPassword`), says when it was wrong, and stops if the box is closed. The password is used for that opening only.

## Checked
- Unit tests: the copy opens with the password and not with another, the text is not readable in the file, two copies differ (fresh key each time), refusals. **Verified** with three independent readers on this machine (18 Dec 2026): qpdf 11 (`--show-encryption` reports R = 6 and the user password, `--decrypt` gives back the text, a wrong password is refused, `--check` shows no warnings), poppler's pdftotext with `-upw`, and pypdf 6.17 (wrong password 0, right password 1, text extracted). See docs/TESTING.md.
- Found while checking: lopdf and pypdf normalise a password (SASLprep) as PDF 2.0 asks, but qpdf and poppler do not, so a copy made with “correct horse ﬁ” would not open in poppler-based readers with what the person typed. A password that NFKC normalisation would change is therefore refused, with a message (unicode-normalization, already in the build through Tauri's URL handling; pinned =0.1.26). Accented letters typed the usual way (“pässwörd”) are unchanged by NFKC and opened in all four.
- lopdf left out the file identifier (`/ID`) that the standard expects in an encrypted file, and qpdf warned about it; Helium adds a random one when the PDF has none.

## Alternatives considered
- qpdf as a program: an extra program to ship on Windows and Mac, and a command line to build.
- The `pdf` or `printpdf` crates: no writing of encrypted files.
- RC4 or AES-128 (older handlers): deprecated in PDF 2.0; AES-256 opens in every current reader.

## Consequences
- lopdf reads the whole PDF into memory; files over 200 MB are refused.
- lopdf rewrites the file, so its structure (object order, compression) may differ from the original; the pages and text are the same.
