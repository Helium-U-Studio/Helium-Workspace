# 058: Internet saves any file

Date: 2026-12-24 (3.5.0). Replaces the part of 049 about files (only PDF, EPUB and text were kept).

## Context
A file that the Library cannot show was refused, with an offer to open the link in another browser. That failed for files behind a
sign-in, because the other browser is not signed in.

## Decision
- PDF, EPUB and text go into the Library, as before. Everything else goes into the computer's Downloads folder.
- A file that can run (.exe, .msi, .bat, .dmg, .sh and others) is refused until the person says yes, once, for that address.
- The name is made safe: only its last part, without characters or names Windows does not allow, never over a file that is there.
- One site can start 12 downloads in a minute.
- Helium never opens a downloaded file by itself. **Show it** opens the folder, no more.

## Alternatives considered
- Asking for every file: people stop reading questions that come every time.
- A folder of Helium's own: nobody would look there.

## Consequences
- Windows and macOS mark or check such files in their own way; Helium does not add or remove that mark. This has not been tried on
  either.
- A web page can put a file in Downloads without a question, as in any browser.
