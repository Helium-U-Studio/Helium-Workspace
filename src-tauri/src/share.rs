//! Share files (2.7): an item sent to a friend as a `.helium` file, or a `.helium-enc` file sealed
//! with a password of its own (AES-256-GCM, key from Argon2id; the Vault's crypto, vault.rs).
//! The page builds and reads the JSON inside; this module seals and opens it, and (2.7 test 2)
//! packs the pictures, videos and sounds an item has into it and unpacks them on the way in.

use crate::vault;
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use zeroize::Zeroizing;

const FORMAT: &str = "helium-share-enc";
const VERSION: u64 = 1;
const AAD: &[u8] = b"helium-share v1";
/// biggest share file read or written
pub const MAX_BYTES: usize = 50 * 1024 * 1024;
const SALT_LEN: usize = 16;

/// Seals the share JSON with `password`: the text of a `.helium-enc` file.
pub fn seal(text: &str, password: &str) -> Result<String, String> {
    vault::check_password(password)?;
    if text.len() > MAX_BYTES {
        return Err("That is too much to put in one share file.".into());
    }
    let salt: [u8; SALT_LEN] = vault::random()?;
    let k = vault::kdf_now();
    let key = vault::derive(password.as_bytes(), &salt, k)?;
    let mut v = vault::seal_blob(&key, AAD, text.as_bytes())?;
    v["format"] = json!(FORMAT);
    v["version"] = json!(VERSION);
    v["salt"] = json!(B64.encode(salt));
    v["kdf"] = vault::kdf_json(k);
    serde_json::to_string(&v).map_err(|e| e.to_string())
}

/// Opens a `.helium-enc` file's text: Ok(None) for a wrong password (or a changed file).
pub fn open(text: &str, password: &str) -> Result<Option<String>, String> {
    if text.len() > MAX_BYTES * 2 {
        return Err("That share file is too large.".into());
    }
    let v: Value =
        serde_json::from_str(text).map_err(|_| "That is not a Helium share file.".to_string())?;
    if v.get("format").and_then(Value::as_str) != Some(FORMAT) {
        return Err("That is not a password-protected Helium share file.".into());
    }
    if v.get("version").and_then(Value::as_u64).unwrap_or(0) > VERSION {
        return Err("That share file was made by a newer Helium. Update Helium to open it.".into());
    }
    let salt = v
        .get("salt")
        .and_then(Value::as_str)
        .and_then(|s| B64.decode(s).ok())
        .ok_or("The share file is damaged.")?;
    let k = vault::kdf_from(v.get("kdf").ok_or("The share file is damaged.")?)?;
    let key = vault::derive(password.as_bytes(), &salt, k)?;
    let Some(plain) = vault::open_blob(&key, AAD, &v)? else {
        return Ok(None);
    };
    let plain: Zeroizing<Vec<u8>> = plain;
    String::from_utf8(plain.to_vec())
        .map(Some)
        .map_err(|_| "The share file is damaged.".to_string())
}

/// all the attachments packed into one share file (before base64)
pub const FILES_MAX: u64 = 30 * 1024 * 1024;
const FILES_COUNT_MAX: usize = 500;

/// A file name in the media folder: a plain name, no folders
fn media_name_ok(n: &str) -> bool {
    !n.is_empty()
        && n.len() <= 255
        && !n.contains(['/', '\\', ':'])
        && n != "."
        && n != ".."
        && !n.starts_with('.')
}

/// The media files named (from the media folder `dir`), base64, for a share file:
/// `{ files: { name: { data, size } }, skipped: [name] }`. Files past `FILES_MAX` in all, missing
/// ones and names that are not plain media names are skipped, not an error.
pub fn pack(
    dir: &std::path::Path,
    names: &[String],
    kind_of: impl Fn(&std::path::Path) -> Option<&'static str>,
) -> Value {
    let mut files = serde_json::Map::new();
    let mut skipped = Vec::new();
    let mut total = 0u64;
    for n in names.iter().take(FILES_COUNT_MAX) {
        if files.contains_key(n) {
            continue;
        }
        let p = dir.join(n);
        let ok = media_name_ok(n) && kind_of(&p).is_some();
        let size = if ok {
            std::fs::metadata(&p).map(|m| m.len()).ok()
        } else {
            None
        };
        match size {
            Some(sz) if total + sz <= FILES_MAX => match crate::lockfiles::read(&p) {
                Ok(bytes) => {
                    total += sz;
                    files.insert(
                        n.clone(),
                        json!({ "data": B64.encode(&bytes[..]), "size": bytes.len() }),
                    );
                }
                Err(_) => skipped.push(n.clone()),
            },
            _ => skipped.push(n.clone()),
        }
    }
    skipped.extend(names.iter().skip(FILES_COUNT_MAX).cloned());
    json!({ "files": files, "skipped": skipped })
}

/// One file from a share file into the media folder under a fresh name (`stamp` makes it unique):
/// `Some({ file, kind })`, or `None` for anything that is not a picture, video or sound, or too big.
pub fn unpack(
    dir: &std::path::Path,
    name: &str,
    data: &str,
    stamp: u128,
    kind_of: impl Fn(&std::path::Path) -> Option<&'static str>,
) -> Result<Option<Value>, String> {
    if data.len() as u64 > FILES_MAX / 3 * 4 + 8 || !media_name_ok(name) {
        return Ok(None);
    }
    let Some(kind) = kind_of(std::path::Path::new(name)) else {
        return Ok(None);
    };
    let Ok(bytes) = B64.decode(data.as_bytes()) else {
        return Ok(None);
    };
    // the name it had on the sender's computer, without their time stamp
    let base: String = name
        .split_once('-')
        .filter(|(a, _)| a.chars().all(|c| c.is_ascii_digit()))
        .map_or(name, |(_, b)| b)
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " ._()-".contains(c) {
                c
            } else {
                ' '
            }
        })
        .take(120)
        .collect();
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let file = format!("{stamp}-{}", base.trim());
    crate::lockfiles::write(&dir.join(&file), &bytes)?;
    Ok(Some(json!({ "file": file, "kind": kind })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seal_and_open_round_trip_and_refusals() {
        let doc = r#"{"format":"helium-share","kind":"event","items":[{"title":"Café ☕"}]}"#;
        let sealed = seal(doc, "a good password").expect("seal");
        assert!(!sealed.contains("Café"), "nothing readable");
        assert_eq!(
            open(&sealed, "a good password").expect("open").as_deref(),
            Some(doc)
        );
        assert_eq!(open(&sealed, "the wrong one").expect("no error"), None);
        assert!(seal(doc, "short").is_err(), "passwords need 8 characters");
        assert!(open("{\"format\":\"other\"}", "a good password").is_err());
        assert!(open("not json", "a good password").is_err());
        let mut v: Value = serde_json::from_str(&sealed).expect("json");
        v["version"] = json!(9);
        assert!(open(&v.to_string(), "a good password")
            .unwrap_err()
            .contains("newer"));
    }

    #[test]
    fn attachments_are_packed_and_unpacked_with_limits() {
        let dir = std::env::temp_dir().join(format!("helium-share-files-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let kind = |p: &std::path::Path| match p.extension().and_then(|e| e.to_str()) {
            Some("png") => Some("image"),
            Some("mp3") => Some("audio"),
            _ => None,
        };
        std::fs::write(dir.join("111-gram stain.png"), [137, 80, 78, 71, 1, 2, 3]).unwrap();
        std::fs::write(dir.join("222-song.mp3"), vec![7u8; 1000]).unwrap();
        std::fs::write(dir.join("notes.txt"), b"x").unwrap();
        let names: Vec<String> = [
            "111-gram stain.png",
            "222-song.mp3",
            "notes.txt",
            "../secret.png",
            "gone.png",
            "111-gram stain.png",
        ]
        .iter()
        .map(|s| s.to_string())
        .collect();
        let v = pack(&dir, &names, kind);
        let files = v["files"].as_object().unwrap();
        assert_eq!(files.len(), 2, "{v}");
        assert_eq!(
            v["skipped"],
            json!(["notes.txt", "../secret.png", "gone.png"])
        );
        let data = files["111-gram stain.png"]["data"].as_str().unwrap();
        let into = dir.join("in");
        let got = unpack(&into, "111-gram stain.png", data, 999, kind)
            .unwrap()
            .unwrap();
        assert_eq!(
            got,
            json!({ "file": "999-gram stain.png", "kind": "image" })
        );
        assert_eq!(
            std::fs::read(into.join("999-gram stain.png")).unwrap(),
            [137, 80, 78, 71, 1, 2, 3]
        );
        assert!(
            unpack(&into, "x.exe", data, 1, kind).unwrap().is_none(),
            "only media"
        );
        assert!(
            unpack(&into, "../x.png", data, 1, kind).unwrap().is_none(),
            "plain names only"
        );
        assert!(unpack(&into, "x.png", "not base64!!", 1, kind)
            .unwrap()
            .is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
