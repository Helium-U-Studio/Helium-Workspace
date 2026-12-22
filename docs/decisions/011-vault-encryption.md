# 011: Vault encryption

## Context
Stage 4 asks for encrypted files and PDFs and an encryption vault. The app is offline-first, so
the protection has to come from a password alone, on one computer, with no server.

## Decision
- Password to key: **Argon2id**, 64 MiB, 3 passes, 1 lane (crate `argon2` 0.6, RustCrypto, pure
  Rust, MIT/Apache-2.0). The settings are stored with the vault, so they can be raised later
  without breaking older vaults.
- Encryption: **AES-256-GCM** from `aws-lc-rs` 1.20, which is already compiled into the app for
  TLS (Gmail, online library), so no second cipher library is added.
- A random vault key, sealed twice (password, recovery key), and a random key per file. Files
  are sealed in 1 MiB pieces with the piece number and a last-piece flag in the additional data.
- Viewing happens from memory; a decrypted copy is written only for "Open in its usual program",
  after a warning, into a private temporary folder that is cleared on lock, exit and next start.

## Alternatives considered
- PBKDF2-SHA256 (in `aws-lc-rs`, no new crate): much cheaper to attack on GPUs at the same delay.
- ChaCha20-Poly1305: equally sound; AES-GCM is hardware-accelerated on the target machines and
  FIPS-approved in `aws-lc-rs`.
- age / rage format: a good file format, but a larger dependency tree and no built-in index.
- Standard PDF password encryption (opens in any PDF reader): a weaker, different scheme that
  needs a PDF writer; asked about separately, not part of this decision.
- Windows DPAPI or the macOS keychain to keep the key: would tie the vault to one user account
  and lose it on a reinstall; a password vault can be restored from a backup on any computer.

## Consequences
- A forgotten password and a lost recovery key mean the files are gone. The app says so before
  creating the vault and shows the recovery key once.
- Unlocking takes about half a second and 64 MiB of memory for that moment.
- `argon2` brings `blake2`, `base64ct` and the RustCrypto `digest` stack (about 60 KB of code).
