# Vault and locked files

Library › Vault keeps encrypted files in a folder you can see (since 3.4; before that they were in
the app's data folder). **Lock a file** makes one encrypted file with its own password, to keep
anywhere. Both work offline; nothing is sent anywhere. Decisions 011 (encryption) and 053 (the folder).

## Requirements

| # | Story | Acceptance (Given / When / Then) | Tier |
|---|---|---|---|
| V1 | Create a vault | Given no vault, when I enter a password twice (at least 8 characters), then a vault is made and a recovery key is shown once, with Copy and "I've written it down" | Must |
| V2 | Unlock / lock | Given a vault, when I enter the password, then the files are listed; when I press Lock, close the app, or leave it unused for the auto-lock time (default 10 minutes), then unsaved words are saved, the key is wiped from memory and opened copies are deleted | Must |
| V3 | Add files | When I add files from disk, then each is encrypted, read back and compared; only then am I asked whether to delete the original. No answer means it stays | Must |
| V4 | Move from the Library | When I move a Library item into the vault, then it is encrypted and checked, and only then removed from the Library; I am told first that the file I once added it from stays on the computer | Must |
| V5 | View without a copy on disk | When I view a vault PDF, image or text file, then it is shown from memory; nothing decrypted is written to disk | Must |
| V6 | Open in its usual program | When I open another kind of file, then after a warning a decrypted copy goes to a private temporary folder and opens; what the program saves goes back into the vault; the copy is deleted on lock, on exit and at the next start | Should |
| V7 | Save a copy, rename, delete | Save a decrypted copy where I choose; rename; delete (confirmed, cannot be undone) | Must |
| V8 | Change the password / use the recovery key | Changing the password re-wraps the key (files are not re-encrypted); the recovery key unlocks the vault and asks for a new password | Must |
| V9 | Lock a file | Given any file, when I choose a password, then `<name>.hwlock` is written beside it and read back; **Unlock a file** turns it back. Works whether the vault is locked or not | Should |
| V10 | Tampering is caught | A changed, cut-short or swapped vault file fails to open with a clear message; it never shows wrong content | Must |
| V11 | Double-click | Given the vault folder in Explorer or Finder, when I double-click a file, then Helium opens, asks for the password if it is locked, and shows the file | Must |
| V12 | Write inside | When I make a text file or document in the vault, then it is saved encrypted 0.6 s after I type; its words are never in the data file, a backup, the search or a temporary file | Must |
| V13 | Names | Names show in the folder unless I hide them; then each file is called by 32 letters and digits | Should |
| V14 | Move the vault | When I choose another folder or drive, then every file is moved; if one cannot be, all go back | Should |
| V15 | An older vault | Given a vault from before 3.4, when I unlock it, then every file is written to the folder and checked, and the old ones are kept until I delete them | Must |

Non-functional: key derivation 0.2–1 s on an ordinary laptop (Argon2id, 64 MiB); files up to
8 GiB in 1 MiB pieces, so memory stays flat; viewing is limited to 300 MB, changing text to 4 MB;
10,000 files, four folders deep. No network.

Edge cases: wrong password; empty file; a file that is an exact multiple of 1 MiB; disk full or the
app stopped while writing (the half-written `.hwvault-part` is removed, the old file is as it was);
the folder is on a drive that is not plugged in (the vault says so and offers to choose where it is);
a file renamed, copied or moved in Explorer (it still opens; the ending always comes from inside, so
renaming cannot turn a picture into a program); a file of another vault; a sync program's conflict
copy (both are listed); a header from a newer version (refused, not overwritten); a file
that belongs to the system (not taken) or to an installed program (a copy is taken, the original is not offered for deletion).

## Design

```mermaid
flowchart LR
  os["Explorer / Finder: double-click"] -- "path, by single-instance or Opened" --> cmd["main.rs commands"]
  page["41-vault.js, 41b-vault-edit.js"] -- "vault_* (numbers, never paths)" --> cmd
  cmd --> vault["vault.rs: the open vault, its key, its list"]
  vault --> kdf["Argon2id: password → key"]
  vault --> dir["vaultdir.rs: file format and folder"]
  vault --> old["vaultold.rs: storage before 3.4, read only"]
  dir --> folder[("Helium Vault/*.hwvault + key file")]
  vault --> header[("vault/vault.json: wrapped keys, where the folder is")]
  old --> kept[("vault/before-3.4/")]
  vault -- "bytes" --> page
  vault -- "asked and warned" --> tmp[("private temporary folder")]
  tmp -- "changed copy, every 30 s and on lock" --> vault
```

```mermaid
classDiagram
  class AppState { Arc~Vault~ vault }
  class Vault { Mutex~Option~Open~~ open; Mutex~Vec~Outside~~ outside; picked, originals, arrived, visits; idle; stop }
  class Open { folder; hide; Key key; Vec~Entry~ files; Vec~Entry~ guests; bad; used }
  class Entry { handle; Front front; path; name }
  class Front { id; Key key; prefix; name; added; body; size }
  class Outside { handle; name; copy; sum }
  AppState *-- Vault : Arc, shared with the watcher
  Vault *-- Open : dropped on lock, which wipes the keys
  Open *-- Entry
  Entry *-- Front
  Vault *-- Outside : copies in other programs, no key; outlives a lock while the program has the file
```

There are no reference cycles: the watcher thread holds an `Arc<Vault>` and ends when `stop` is dropped.

```mermaid
stateDiagram-v2
  [*] --> NoVault
  NoVault --> Unlocked: create (password)
  Locked --> Moving: password, vault from before 3.4
  Moving --> Unlocked: every file written and checked
  Moving --> Locked: something failed (run again at the next unlock)
  Locked --> Unlocked: password / recovery key
  Locked --> Asking: a file double-clicked
  Asking --> Unlocked: password, then the file opens
  Unlocked --> Locked: Lock / idle / exit (words saved, changed copies saved back)
  Unlocked --> Unlocked: add, write, view, rename, delete, hide names, move
```

```mermaid
sequenceDiagram
  actor U as User
  participant P as Page
  participant R as vault.rs
  participant D as Disk
  U->>P: Add files
  P->>R: vault_add
  loop each file
    R->>D: write x.hwvault-part (new key), flush
    R->>D: read it back, decrypt, compare SHA-256
    alt anything differs or fails
      R->>D: remove the part
      R-->>P: error for that file; the original is untouched
    else
      R->>D: rename to Name.ext.hwvault
    end
  end
  R-->>P: the list, and which originals may be deleted (numbers)
  P->>U: Delete these originals?
  U->>P: ticks some
  P->>R: vault_delete_originals(numbers)
  R->>D: the original is unchanged since it was added? then delete it
```

```mermaid
sequenceDiagram
  participant E as Explorer
  participant H as Helium
  participant P as Page
  E->>H: opens Plan.hdoc.hwvault
  H->>P: vault-arrived
  alt locked
    P->>P: asks for the vault password, naming the file
  end
  P->>H: vault_visit
  alt same vault
    H-->>P: the file, shown or opened for writing
  else another vault, damaged, gone
    H-->>P: what is wrong, in words
  end
```

### Keys

- A random 256-bit **vault key** is stored twice in the header, sealed (AES-256-GCM) with a key made
  from the password and with one made from the recovery key, each by Argon2id with its own 16-byte
  salt. Changing the password rewrites one sealed copy; no file is re-encrypted.
- Each file has its own random 256-bit key, sealed with the vault key at the front of that file. A
  file gets a new key every time it is saved.
- The recovery key is 20 random bytes shown as 32 letters and digits in groups of four (Crockford
  base32, no I, L, O or U).
- Only `vault.rs` and the modules it hands a key to hold one. The page gets names, sizes and
  decrypted bytes. Keys and passwords are wiped (`zeroize`) when the vault locks and when dropped.

### File format (`*.hwvault`)

| Bytes | What |
|---|---|
| 8 | `HWVAULT2` |
| 16 | the vault's id: the first 16 bytes of SHA-256(`helium-vault id` ‖ vault key) |
| 16 | the file's id, random |
| 8 | random nonce prefix of the pieces |
| 4 | length of the next part, big-endian (at most 16 KiB) |
| n | nonce ‖ sealed JSON `{ "key", "name", "added" }`, with all the bytes before the length as additional data |
| rest | pieces of 1 MiB sealed with the file's key: nonce = prefix ‖ piece number (u32), additional data = `helium-vault-file2` ‖ file id ‖ piece number ‖ last flag. The last piece is always shorter than a full one |

Cutting, reordering or swapping pieces fails the check. What anyone can see without the password:
that it is a Helium vault file, which files belong to the same vault, about how large they are, when
they were changed, and their names unless you hide them.

### The folder

`Helium Vault` holds the files and `Helium vault key - keep this.json`, a copy of the header. With
that copy and the password the folder opens on another computer: choose it when Helium asks where
the vault is. The copy has nothing readable in it, but someone who has it can try passwords.

### The header (`vault/vault.json` in the app's data)

```json
{ "format": "helium-vault", "version": 2,
  "kdf": { "alg": "argon2id", "m": 65536, "t": 3, "p": 1 },
  "pass": { "salt": "…", "nonce": "…", "sealed": "…" },
  "recovery": { "salt": "…", "nonce": "…", "sealed": "…" },
  "folder": "…/Helium Vault", "hide": false }
```

Written atomically (temporary file, flush, rename). A newer `version` is refused and left as it is.

### Documents written in the vault (`.hdoc`)

A `.hdoc` is a web page (UTF-8 HTML with its own small style). It is cleaned with the app's
sanitiser each time it is opened and saved: scripts, event handlers and outside pictures are taken
out. **Save a copy** writes it as `.html`, which any browser opens.

### Version 1 (before 3.4), read only

`vault/<id>.hwv` files (`HWV1`, prefix, pieces) and an encrypted list inside `vault.json`. At the
first unlock `vaultold.rs` writes each file into the folder and checks it; the header becomes
version 2 only when all are done, and the old files and header go to `vault/before-3.4/`. Stopped at
any point, it carries on at the next unlock. **Delete the old copies** in the vault's side panel
removes that folder. 3.3.2 and older refuse a version 2 header; to go back, put the files of
`vault/before-3.4/` back into `vault/`. What was added since then stays only in the new folder.

### Locked file (`*.hwlock`)

`HWLOCK1\n`, one line of JSON `{ "kdf": { "m", "t", "p" }, "salt", "prefix" }`, then pieces as above
with the key made from the password and salt, additional data `helium-lock` ‖ piece number ‖ last
flag. The first plaintext bytes are the original file name (u16 length, then UTF-8).

### Threads

Every vault command runs on a blocking thread, never the UI thread. One `Mutex<Option<Open>>` holds
the open vault and is taken for the whole of each command, so writes never interleave. Lock order:
`outside`, then `open`, then the small ones; no other app lock is held with them. A watcher
thread wakes every 30 s: it saves back copies that other programs changed, and locks the vault when
it has not been used for the auto-lock time. It stops when the app exits (its channel is closed).

## Limits

- Highlights are not kept for vault PDFs.
- **A deleted original can sometimes be brought back** with recovery tools, on SSDs too, until the
  drive uses the space again. Nothing an app does can rule that out. Full-disk encryption
  (BitLocker, FileVault) covers it.
- Copies made before a file was added stay where they are: cloud sync, File History, email.
- A program that opened a copy can keep its own (recent files, its own temporary copies).
- Two computers changing the same file in a synced vault folder make two files; nothing is merged.
