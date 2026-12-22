# 032: Windows Hello unlocks the workspace with a key derived from a Hello signature

## Context
2.9 item 21: unlock Helium's workspace lock with Windows Hello (fingerprint, face or PIN) instead of typing the password, with the password and the recovery key still working (owner's choice, 18 Dec 2026). The workspace key must never sit on disk where anything but the right person can open it.

## Decision
- Helium makes one Windows Hello key with `KeyCredentialManager::RequestCreateAsync("Helium Workspace lock")`. Windows keeps it (in the TPM where there is one); Helium never sees it.
- To unlock, the Hello key signs a fixed 32-byte random challenge stored in `lock.json` (`helloChallenge`). Windows Hello keys are RSA signing with PKCS#1 v1.5, which is deterministic, so the signature is the same every time; SHA-256 of it is a secret that wraps a third copy of the workspace key (`hello`, with Argon2id, beside `pass` and `recovery`). This is KeePassXC's Windows quick-unlock approach.
- A new password and a recovery both remove the Hello copy (it is turned on again by choice). Turning it off removes it and deletes the Hello key from Windows.
- Windows' prompt can open behind a desktop program, so a short thread looks for its window ("Credential Dialog Xaml Host") and brings it to the front, as KeePassXC does.

## Alternatives considered
- `UserConsentVerifier` (Hello as a yes/no check) plus the key stored in Credential Manager: anything running as the user can read Credential Manager, so the Hello check would be a door with the key under the mat.
- DPAPI: no Hello prompt at all; any program running as the user can unprotect.
- Touch ID on macOS (LocalAuthentication with a keychain item): not built. Nothing on the build machine can compile or run Mac code, so it waits for the Mac build on GitHub Actions.

## Consequences
- If Windows Hello is reset or the PC changes, Hello no longer opens the workspace; the password does, and Hello can be turned on again.
- Turning it on asks for Hello twice (making the key, then signing), which Windows requires.
- Verified here only with a stand-in (CAL_TEST_HELLO in scripted runs) and a Windows compile; real Hello is rows H1 to H4.
