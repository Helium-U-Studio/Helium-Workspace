//! Lets Windows show the app's notifications when it runs straight from its folder (the zip).
//!
//! Windows shows a notification only for an app identity (AUMID) it knows. The installer's
//! Start-menu shortcut carries one; the zip has no shortcut, so every notification was dropped
//! without an error. Microsoft documents a second way for unpackaged apps: a key under
//! `Software\Classes\AppUserModelId\<AUMID>` with `DisplayName` and `IconUri`
//! ("Send a local toast notification from other types of unpackaged apps"). It is written under
//! the current user (no administrator rights), on each start, so a moved folder keeps its icon.

/// The identity the notification plugin uses (tauri.conf.json `identifier`)
#[cfg(windows)]
pub const AUMID: &str = "com.heliumustudios.calendar";
#[cfg(windows)]
const DISPLAY_NAME: &str = "Helium Workspace";
/// The app's icon, written beside the data so the key can point at a real file
#[cfg(windows)]
const ICON: &[u8] = include_bytes!("../icons/128x128.png");

/// Registers the identity with the app's name and icon. Failures are returned for the log only:
/// the app works without it, notifications just stay hidden as before.
#[cfg(windows)]
pub fn register(data_dir: &std::path::Path) -> Result<(), String> {
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_WRITE,
        REG_EXPAND_SZ, REG_OPTION_NON_VOLATILE,
    };
    let icon = data_dir.join("notification-icon.png");
    if std::fs::read(&icon).ok().as_deref() != Some(ICON) {
        std::fs::write(&icon, ICON).map_err(|e| format!("icon: {e}"))?;
    }
    let wide = |s: &str| {
        s.encode_utf16()
            .chain(std::iter::once(0))
            .collect::<Vec<u16>>()
    };
    let key_path = wide(&format!("Software\\Classes\\AppUserModelId\\{AUMID}"));
    let mut key: HKEY = std::ptr::null_mut();
    // SAFETY: every pointer is a live, NUL-terminated UTF-16 buffer or a valid out pointer;
    // the key opened here is closed below on every path
    let rc = unsafe {
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            key_path.as_ptr(),
            0,
            std::ptr::null(),
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            std::ptr::null(),
            &mut key,
            std::ptr::null_mut(),
        )
    };
    if rc != 0 {
        return Err(format!("RegCreateKeyExW failed ({rc})"));
    }
    let mut result = Ok(());
    for (name, value) in [
        ("DisplayName", DISPLAY_NAME.to_string()),
        ("IconUri", icon.to_string_lossy().to_string()),
    ] {
        let n = wide(name);
        let v = wide(&value);
        // SAFETY: `key` is open for writing; `v` holds `v.len()` UTF-16 units including the NUL
        let rc = unsafe {
            RegSetValueExW(
                key,
                n.as_ptr(),
                0,
                REG_EXPAND_SZ,
                v.as_ptr() as *const u8,
                (v.len() * 2) as u32,
            )
        };
        if rc != 0 {
            result = Err(format!("RegSetValueExW {name} failed ({rc})"));
        }
    }
    // SAFETY: closes the key opened above, once
    unsafe { RegCloseKey(key) };
    result
}

#[cfg(not(windows))]
pub fn register(_data_dir: &std::path::Path) -> Result<(), String> {
    Ok(())
}
