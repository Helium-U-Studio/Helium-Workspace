//! 2.9 item 21: Windows Hello unlocks the workspace lock instead of the password.
//!
//! The approach is KeePassXC's (its "quick unlock" on Windows). A Windows Hello key, made and kept
//! by Windows (in the TPM where there is one, and never readable by Helium), signs a fixed random
//! challenge kept in `lock.json`. Windows Hello keys are RSA and sign with PKCS#1 v1.5, which
//! gives the same signature every time for the same data, so SHA-256 of the signature is a
//! secret that only this Windows account, with its fingerprint, face or PIN, can make again. That
//! secret wraps a copy of the workspace key (lock.rs `hello`), like the password and the recovery
//! key do. Nothing on disk unlocks the workspace without the Hello key.
//!
//! Each call blocks while Windows shows its own prompt, so callers run it off the async pool.
//! Windows draws that prompt in a window of its own that can open behind Helium; a short-lived
//! thread brings it to the front (as KeePassXC does).
//!
//! Touch ID on macOS is not here: nothing on this build machine can compile or run Mac code, so
//! it waits for the Mac build on GitHub Actions.

use zeroize::Zeroizing;

/// What Windows calls Helium's key (one per Windows account).
#[cfg_attr(not(windows), allow(dead_code))]
pub const KEY_NAME: &str = "Helium Workspace lock";
/// Bytes in the challenge that is signed.
pub const CHALLENGE_LEN: usize = 32;

/// What a Hello request came to.
pub enum Outcome {
    /// the secret made from the signature
    Secret(Zeroizing<[u8; 32]>),
    /// the person pressed Cancel, or closed the prompt
    Cancelled,
    /// Helium's Hello key is gone (Windows Hello was reset, or another Windows account)
    #[cfg_attr(not(windows), allow(dead_code))]
    NotSetUp,
    /// Hello cannot be used here; the reason is for the person
    Unavailable(String),
}

/// SHA-256 of a signature: the secret that wraps the workspace key.
#[cfg_attr(all(not(windows), not(feature = "e2e")), allow(dead_code))]
fn secret_of(signature: &[u8]) -> Zeroizing<[u8; 32]> {
    let d = aws_lc_rs::digest::digest(&aws_lc_rs::digest::SHA256, signature);
    let mut out = Zeroizing::new([0u8; 32]);
    out.copy_from_slice(d.as_ref());
    out
}

#[cfg(windows)]
mod win {
    use super::{secret_of, Outcome, KEY_NAME};
    use windows::core::HSTRING;
    use windows::Security::Credentials::{
        KeyCredential, KeyCredentialCreationOption, KeyCredentialManager, KeyCredentialStatus,
    };
    use windows::Security::Cryptography::CryptographicBuffer;

    /// How long the thread looks for Windows' prompt to bring it in front of Helium.
    const FRONT_TRIES: u32 = 40;
    const FRONT_WAIT_MS: u64 = 100;

    pub fn available() -> bool {
        KeyCredentialManager::IsSupportedAsync()
            .and_then(|op| op.join())
            .unwrap_or(false)
    }

    /// Windows' Hello prompt opens in a window of its own ("Credential Dialog Xaml Host") that
    /// does not always come to the front for a desktop program; this puts it there.
    fn bring_prompt_forward() {
        std::thread::spawn(|| {
            use windows_sys::Win32::UI::WindowsAndMessaging::{FindWindowW, SetForegroundWindow};
            let class: Vec<u16> = "Credential Dialog Xaml Host\0".encode_utf16().collect();
            for _ in 0..FRONT_TRIES {
                // SAFETY: a NUL-terminated UTF-16 class name; a null window name; the handle is only
                // passed back to SetForegroundWindow.
                let h = unsafe { FindWindowW(class.as_ptr(), std::ptr::null()) };
                if !h.is_null() {
                    // SAFETY: a window handle just returned by FindWindowW.
                    unsafe { SetForegroundWindow(h) };
                    return;
                }
                std::thread::sleep(std::time::Duration::from_millis(FRONT_WAIT_MS));
            }
        });
    }

    fn status_outcome(s: KeyCredentialStatus) -> Option<Outcome> {
        if s == KeyCredentialStatus::Success {
            None
        } else if s == KeyCredentialStatus::UserCanceled {
            Some(Outcome::Cancelled)
        } else if s == KeyCredentialStatus::NotFound {
            Some(Outcome::NotSetUp)
        } else if s == KeyCredentialStatus::UserPrefersPassword {
            Some(Outcome::Cancelled)
        } else {
            Some(Outcome::Unavailable(
                "Windows Hello could not be used just now. Use your password.".into(),
            ))
        }
    }

    fn sign_with(cred: &KeyCredential, challenge: &[u8]) -> Outcome {
        let run = || -> windows::core::Result<Outcome> {
            let buf = CryptographicBuffer::CreateFromByteArray(challenge)?;
            bring_prompt_forward();
            let r = cred.RequestSignAsync(&buf)?.join()?;
            if let Some(o) = status_outcome(r.Status()?) {
                return Ok(o);
            }
            let mut sig = windows::core::Array::<u8>::new();
            CryptographicBuffer::CopyToByteArray(&r.Result()?, &mut sig)?;
            Ok(Outcome::Secret(secret_of(&sig)))
        };
        run().unwrap_or_else(|e| {
            Outcome::Unavailable(format!("Windows Hello said: {}", e.message()))
        })
    }

    /// Makes Helium's Hello key (replacing an old one) and signs the challenge with it.
    pub fn create_and_sign(challenge: &[u8]) -> Outcome {
        let run = || -> windows::core::Result<Outcome> {
            bring_prompt_forward();
            let r = KeyCredentialManager::RequestCreateAsync(
                &HSTRING::from(KEY_NAME),
                KeyCredentialCreationOption::ReplaceExisting,
            )?
            .join()?;
            if let Some(o) = status_outcome(r.Status()?) {
                return Ok(o);
            }
            Ok(sign_with(&r.Credential()?, challenge))
        };
        run().unwrap_or_else(|e| {
            Outcome::Unavailable(format!("Windows Hello said: {}", e.message()))
        })
    }

    /// Signs the challenge with the Hello key made before.
    pub fn sign(challenge: &[u8]) -> Outcome {
        let run = || -> windows::core::Result<Outcome> {
            let r = KeyCredentialManager::OpenAsync(&HSTRING::from(KEY_NAME))?.join()?;
            if let Some(o) = status_outcome(r.Status()?) {
                return Ok(o);
            }
            Ok(sign_with(&r.Credential()?, challenge))
        };
        run().unwrap_or_else(|e| {
            Outcome::Unavailable(format!("Windows Hello said: {}", e.message()))
        })
    }

    /// Deletes Helium's Hello key from Windows.
    pub fn forget() {
        if let Ok(op) = KeyCredentialManager::DeleteAsync(&HSTRING::from(KEY_NAME)) {
            let _ = op.join();
        }
    }
}

#[cfg(windows)]
pub use win::{available, create_and_sign, forget, sign};

/// Scripted tests only (not Windows): CAL_TEST_HELLO stands in for Windows Hello. Its text plays
/// the part of the Hello key ("cancel" presses Cancel), so the lock screen and Settings can be
/// tested here. The secret mixes in the challenge, as a real signature would.
#[cfg(all(not(windows), feature = "e2e"))]
fn stand_in(challenge: &[u8]) -> Option<Outcome> {
    let key = std::env::var("CAL_TEST_HELLO").ok()?;
    if key == "cancel" {
        return Some(Outcome::Cancelled);
    }
    Some(Outcome::Secret(secret_of(
        &[key.as_bytes(), challenge].concat(),
    )))
}
#[cfg(all(not(windows), not(feature = "e2e")))]
fn stand_in(_challenge: &[u8]) -> Option<Outcome> {
    None
}
#[cfg(not(windows))]
pub fn available() -> bool {
    stand_in(&[]).is_some()
}
#[cfg(not(windows))]
pub fn create_and_sign(challenge: &[u8]) -> Outcome {
    stand_in(challenge)
        .unwrap_or_else(|| Outcome::Unavailable("Windows Hello is only on Windows.".into()))
}
#[cfg(not(windows))]
pub fn sign(challenge: &[u8]) -> Outcome {
    stand_in(challenge)
        .unwrap_or_else(|| Outcome::Unavailable("Windows Hello is only on Windows.".into()))
}
#[cfg(not(windows))]
pub fn forget() {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_same_signature_gives_the_same_secret_and_others_do_not() {
        let a = secret_of(b"signature one");
        assert_eq!(
            *a,
            *secret_of(b"signature one"),
            "a PKCS#1 v1.5 signature repeats, so its secret does"
        );
        assert_ne!(*a, *secret_of(b"signature two"));
        assert_ne!(*a, [0u8; 32]);
    }
}
