# Vault and locked files (2.6.0-alpha.1)

Library › Vault keeps files encrypted on this computer. **Lock a file** makes one encrypted file
that can be kept anywhere. Both work offline; nothing is sent anywhere.

## Requirements

| # | Story | Acceptance (Given / When / Then) | Tier |
|---|---|---|---|
| V1 | Create a vault | Given no vault, when I enter a password twice (at least 8 characters), then a vault is made and a recovery key is shown once, with Copy and "I've written it down" | Must |
| V2 | Unlock / lock | Given a vault, when I enter the password, then the files are listed; when I press Lock, close the app, or leave it unused for the auto-lock time (default 10 minutes), then the key is wiped from memory and any opened copies are deleted | Must |
| V3 | Add files | When I add files from disk, then each is encrypted into the vault; the original is left where it was (the app says so) | Must |
| V4 | Move from the Library | When I move a Library item into the vault, then it is encrypted and checked, and only then removed from the Library | Must |
| V5 | View without a copy on disk | When I view a vault PDF, image or text file, then it is shown in the app from memory; nothing decrypted is written to disk | Must |
| V6 | Open in its usual program | When I open another kind of file, then after a warning a decrypted copy is written to a private temporary folder and opened; the copy is deleted on lock, on exit and at the next start | Should |
| V7 | Save a copy, rename, delete | Save a decrypted copy where I choose; rename; delete (confirmed, cannot be undone) | Must |
| V8 | Change the password / use the recovery key | Changing the password re-wraps the key (files are not re-encrypted); the recovery key unlocks the vault and asks for a new password | Must |
| V9 | Lock a file | Given any file, when I choose a password, then `<name>.hwlock` is written beside it (or where I choose); **Unlock a file** turns it back. Works whether the vault is locked or not | Should |
| V10 | Tampering is caught | A changed, cut-short or swapped vault file fails to open with a clear message; it never shows wrong content | Must |

Non-functional: key derivation 0.2–1 s on an ordinary laptop (Argon2id, 64 MiB); files of any
size up to 8 GiB are encrypted in 1 MiB pieces, so memory stays flat; viewing in the app is
limited to 300 MB per file. The vault is in backups and the full export as encrypted files only.

Edge cases: wrong password; empty file; a file that is an exact multiple of 1 MiB; a 0-byte
vault file; a missing vault file listed in the index; disk full while adding (the half-written
file is removed and the index is unchanged); two adds at once (one lock serialises index writes);
a `vault.json` from a newer version (refused, not overwritten); the app closed while a file is
being added (the partly written file has no index entry and is cleaned up at the next unlock).

## Design

```mermaid
flowchart LR
  page["Vault page (41-vault.js)"] -- "vault_* commands" --> cmd["main.rs commands"]
  cmd --> vault["vault.rs: Vault (key in memory)"]
  vault -- "Argon2id" --> kdf["password → key"]
  vault -- "AES-256-GCM, 1 MiB pieces" --> files[("vault/*.hwv")]
  vault --> header[("vault/vault.json: salt, wrapped keys, encrypted index")]
  page -- "bytes (vault_read)" --> pdf["PDF reader / image / text, from memory"]
```

```mermaid
stateDiagram-v2
  [*] --> NoVault
  NoVault --> Unlocked: create (password)
  Locked --> Unlocked: password / recovery key
  Unlocked --> Locked: Lock / idle timeout / exit
  Unlocked --> Unlocked: add, view, rename, delete, change password
```

```mermaid
sequenceDiagram
  participant P as Page
  participant R as vault.rs
  participant D as Disk
  P->>R: vault_add(paths)
  loop each file
    R->>R: new file key (random), new nonce prefix
    R->>D: write vault/<id>.hwv.part in 1 MiB sealed pieces
    alt write fails
      R->>D: remove .part, index unchanged
      R-->>P: error for that file
    else
      R->>D: rename .part to .hwv
      R->>D: index sealed with the vault key, vault.json written atomically
    end
  end
  R-->>P: the new list
```

### Keys

- A random 256-bit **vault key** encrypts the index; each file has its own random 256-bit key,
  kept in the index. The vault key is stored twice in `vault.json`, sealed (AES-256-GCM) with a
  key made from the password and with a key made from the recovery key, each by Argon2id with its
  own 16-byte salt. Changing the password rewrites one sealed copy; no file is re-encrypted.
- The recovery key is 20 random bytes shown as 32 letters and digits in groups of four
  (Crockford base32, no I, L, O or U), so it is easy to write down and type.
- Only `vault.rs` ever holds a key. The page gets names, sizes and decrypted bytes for viewing.
  Keys and passwords are wiped (`zeroize`) when the vault locks and when they are dropped.

### File format (`vault/<id>.hwv`)

`HWV1` (4 bytes), an 8-byte random nonce prefix, then pieces. Each piece is up to 1 MiB of the
file sealed with AES-256-GCM (16-byte tag), nonce = prefix ‖ piece number (u32, big-endian),
additional data = `helium-vault-file` ‖ id ‖ piece number ‖ last flag (1 byte). Every piece but
the last is exactly 1 MiB + 16 bytes; the last is shorter (an exact multiple of 1 MiB ends with an
empty last piece). Cutting, reordering, swapping pieces between files or dropping the last piece
fails the tag check.

### Locked file (`*.hwlock`)

`HWLOCK1\n`, one line of JSON `{ "kdf": { "m", "t", "p" }, "salt", "prefix" }`, then pieces as
above with the key made from the password and salt, additional data `helium-lock` ‖ piece number
‖ last flag. The first plaintext bytes are the original file name (u16 length, then UTF-8), so the
name is not readable from the inside.

### `vault/vault.json`

```json
{ "format": "helium-vault", "version": 1,
  "kdf": { "alg": "argon2id", "m": 65536, "t": 3, "p": 1 },
  "pass": { "salt": "…", "nonce": "…", "sealed": "…" },
  "recovery": { "salt": "…", "nonce": "…", "sealed": "…" },
  "index": { "nonce": "…", "sealed": "…" } }
```

The index, once opened: `{ "files": [ { "id", "name", "size", "kind", "added", "key" } ] }`.
It gets a new random nonce each time it is written. `vault.json` is written atomically (temp
file, flush, rename). A newer `version` is refused and left as it is.

### Threads

Every vault command runs on a blocking thread (`off_the_pool`), never the UI thread. One
`Mutex<Option<Open>>` holds the open vault; it is taken for the whole of each command, so index
writes never interleave. A watcher thread wakes every 30 s and locks the vault when it has not
been used for the auto-lock time; it stops when the app exits (its channel is closed).

## Decisions

See decision 011. In short: Argon2id (memory-hard) over PBKDF2; AES-256-GCM from `aws-lc-rs`,
which the build already has for TLS; one key per file; view from memory, and only write a copy
for another program when asked and warned.

## Limits

- Highlights are not kept for vault PDFs.
- Deleting a vault file removes its encrypted copy; a copy you saved yourself is yours to delete.
- The app cannot wipe the original of a file you add from disk. On SSDs, deleted data cannot be
  wiped reliably anyway, so the guide says to delete the original if it should not stay readable.
- A copy opened in another program can be kept by that program (recent files, its own temporary
  copies); the warning says so.
