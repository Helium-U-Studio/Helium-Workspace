//! Live2D characters (2.7 test 2; decision 019). Live2D's Cubism Core is Live2D Inc.'s script: the
//! user adds their own copy (it cannot be shipped), and models they import. Both live in
//! `<data>/live2d` and are served to the page by the `heliumlive2d:` scheme, which serves only
//! that folder: `/core.js` (the core) and `/models/<name>/<file>` (an imported model's files).
//! The content security policy lets scripts run from this scheme and nowhere else outside the
//! app, so the one loosening is: the core the user added runs with the page's rights.

use aws_lc_rs::digest;
use std::fs;
use std::path::{Component, Path, PathBuf};

pub const SCHEME: &str = "heliumlive2d";
const DIR: &str = "live2d";
const CORE: &str = "live2dcubismcore.min.js";
const CORE_MAX: u64 = 4 * 1024 * 1024;
const MODEL_FILES_MAX: usize = 400;
const MODEL_BYTES_MAX: u64 = 300 * 1024 * 1024;
const MODEL_DEPTH: usize = 4;
/// the kinds of file a Live2D model is made of
const MODEL_EXT: [&str; 10] = [
    "json", "moc3", "png", "jpg", "jpeg", "webp", "wav", "mp3", "ogg", "txt",
];

pub fn root(data: &Path) -> PathBuf {
    data.join(DIR)
}
fn models(data: &Path) -> PathBuf {
    root(data).join("models")
}

fn name_ok(n: &str) -> bool {
    !n.is_empty()
        && n.len() <= 120
        && n != "."
        && n != ".."
        && !n.starts_with('.')
        && !n
            .chars()
            .any(|c| c.is_control() || "<>:\"/\\|?*".contains(c))
}

fn sha256_hex(b: &[u8]) -> String {
    digest::digest(&digest::SHA256, b)
        .as_ref()
        .iter()
        .map(|x| format!("{x:02x}"))
        .collect()
}

/// `{ present, sha256, size }` of the core the user added
pub fn core_status(data: &Path) -> serde_json::Value {
    match fs::read(root(data).join(CORE)) {
        Ok(b) => serde_json::json!({ "present": true, "sha256": sha256_hex(&b), "size": b.len() }),
        Err(_) => serde_json::json!({ "present": false }),
    }
}

/// Copies the user's Cubism Core file in, after checking it looks like one (text, the size of
/// one, defines `Live2DCubismCore`). Returns its SHA-256, so the user can compare it with Live2D's.
pub fn add_core(data: &Path, from: &Path) -> Result<String, String> {
    let meta = fs::metadata(from).map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() > CORE_MAX || meta.len() < 1024 {
        return Err("That does not look like Live2D Cubism Core (live2dcubismcore.min.js).".into());
    }
    let b = fs::read(from).map_err(|e| e.to_string())?;
    let text = std::str::from_utf8(&b).map_err(|_| "That file is not a script.".to_string())?;
    if !text.contains("Live2DCubismCore") {
        return Err("That file does not define Live2DCubismCore, so it is not Live2D Cubism Core for the web.".into());
    }
    let dir = root(data);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let tmp = dir.join(format!("{CORE}.tmp"));
    fs::write(&tmp, &b).map_err(|e| e.to_string())?;
    fs::rename(&tmp, dir.join(CORE)).map_err(|e| e.to_string())?;
    Ok(sha256_hex(&b))
}

pub fn remove_core(data: &Path) {
    let _ = fs::remove_file(root(data).join(CORE));
}

/// Copies the model whose `.model3.json` is `json` (its whole folder, model files only) into
/// `<data>/live2d/models/<folder name>`, replacing an older copy. Returns `<name>/<file>.model3.json`.
pub fn import_model(data: &Path, json: &Path) -> Result<String, String> {
    let file = json.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if !file.to_ascii_lowercase().ends_with(".model3.json") || !name_ok(file) {
        return Err("Pick the model's .model3.json file (Cubism 3 or newer).".into());
    }
    let src = json.parent().ok_or("That file has no folder.")?;
    let name: String = src
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("model")
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " _-()".contains(c) {
                c
            } else {
                '_'
            }
        })
        .take(60)
        .collect::<String>()
        .trim()
        .to_string();
    let name = if name.is_empty() {
        "model".to_string()
    } else {
        name
    };
    // what to copy: model files only, no links, a few folders deep, within the limits
    let mut list: Vec<(PathBuf, PathBuf)> = Vec::new();
    let mut total = 0u64;
    fn walk(
        base: &Path,
        dir: &Path,
        depth: usize,
        list: &mut Vec<(PathBuf, PathBuf)>,
        total: &mut u64,
    ) -> Result<(), String> {
        for e in fs::read_dir(dir).map_err(|e| e.to_string())?.flatten() {
            let p = e.path();
            let meta = fs::symlink_metadata(&p).map_err(|e| e.to_string())?;
            let n = e.file_name().to_string_lossy().into_owned();
            if meta.file_type().is_symlink() || !name_ok(&n) {
                continue;
            }
            if meta.is_dir() {
                if depth + 1 < MODEL_DEPTH {
                    walk(base, &p, depth + 1, list, total)?;
                }
                continue;
            }
            let ext = p
                .extension()
                .and_then(|x| x.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if !MODEL_EXT.contains(&ext.as_str()) {
                continue;
            }
            *total += meta.len();
            if list.len() >= MODEL_FILES_MAX || *total > MODEL_BYTES_MAX {
                return Err("That model folder is too big (over 400 files or 300 MB). Pick the folder of one model.".into());
            }
            let rel = p
                .strip_prefix(base)
                .map_err(|e| e.to_string())?
                .to_path_buf();
            list.push((p, rel));
        }
        Ok(())
    }
    walk(src, src, 0, &mut list, &mut total)?;
    if !list
        .iter()
        .any(|(_, r)| r.to_string_lossy().to_ascii_lowercase().ends_with(".moc3"))
    {
        return Err("That folder has no .moc3 file, so it is not a whole Live2D model.".into());
    }
    let dest = models(data).join(&name);
    let tmp = models(data).join(format!(".{name}.importing"));
    let _ = fs::remove_dir_all(&tmp);
    for (from, rel) in &list {
        let to = tmp.join(rel);
        if let Some(d) = to.parent() {
            fs::create_dir_all(d).map_err(|e| e.to_string())?;
        }
        fs::copy(from, &to).map_err(|e| e.to_string())?;
    }
    let _ = fs::remove_dir_all(&dest);
    fs::rename(&tmp, &dest).map_err(|e| e.to_string())?;
    Ok(format!("{name}/{file}"))
}

fn mime(p: &Path) -> &'static str {
    match p
        .extension()
        .and_then(|x| x.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "js" => "text/javascript",
        "json" => "application/json",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        _ => "application/octet-stream",
    }
}

/// What the scheme serves for a request path: `/core.js`, or `/models/...` inside the models
/// folder. Anything else (or anything outside, or a link) is `None`.
pub fn serve(data: &Path, path: &str) -> Option<(Vec<u8>, &'static str)> {
    let path = percent_decode(path);
    if path == "/core.js" {
        return fs::read(root(data).join(CORE))
            .ok()
            .map(|b| (b, "text/javascript"));
    }
    let rel = path.strip_prefix("/models/")?;
    let parts: Vec<&str> = rel.split('/').filter(|p| !p.is_empty()).collect();
    if parts.is_empty() || parts.len() > MODEL_DEPTH + 1 || !parts.iter().all(|p| name_ok(p)) {
        return None;
    }
    let base = models(data);
    let p = parts.iter().fold(base.clone(), |p, s| p.join(s));
    if p.strip_prefix(&base).map_or(true, |r| {
        r.components().any(|c| !matches!(c, Component::Normal(_)))
    }) {
        return None;
    }
    let meta = fs::symlink_metadata(&p).ok()?;
    if !meta.is_file() {
        return None;
    }
    fs::read(&p).ok().map(|b| (b, mime(&p)))
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(n: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-l2d-{n}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn the_core_is_checked_and_only_the_live2d_folder_is_served() {
        let data = tmp("data");
        let src = tmp("src");
        assert_eq!(core_status(&data)["present"], false);
        fs::write(src.join("not.js"), "x".repeat(2000)).unwrap();
        assert!(
            add_core(&data, &src.join("not.js")).is_err(),
            "no Live2DCubismCore in it"
        );
        let core = format!("var Live2DCubismCore;{}", " ".repeat(2000));
        fs::write(src.join("live2dcubismcore.min.js"), &core).unwrap();
        let sha = add_core(&data, &src.join("live2dcubismcore.min.js")).unwrap();
        assert_eq!(sha.len(), 64);
        assert_eq!(core_status(&data)["sha256"], sha);
        assert_eq!(serve(&data, "/core.js").unwrap().1, "text/javascript");
        // a model folder: model files only, then served
        let m = src.join("Haru Model");
        fs::create_dir_all(m.join("Haru.4096")).unwrap();
        fs::write(m.join("Haru.model3.json"), "{}").unwrap();
        fs::write(m.join("Haru.moc3"), [1u8, 2, 3]).unwrap();
        fs::write(m.join("Haru.4096/texture_00.png"), [137u8, 80]).unwrap();
        fs::write(m.join("run.exe"), [0u8]).unwrap();
        assert!(
            import_model(&data, &m.join("Haru.moc3")).is_err(),
            "the .model3.json is picked"
        );
        let r = import_model(&data, &m.join("Haru.model3.json")).unwrap();
        assert_eq!(r, "Haru Model/Haru.model3.json");
        assert_eq!(
            serve(&data, "/models/Haru%20Model/Haru.4096/texture_00.png").unwrap(),
            (vec![137u8, 80], "image/png")
        );
        assert!(
            serve(&data, "/models/Haru%20Model/run.exe").is_none(),
            "only model files were copied"
        );
        for bad in [
            "/models/../live2dcubismcore.min.js",
            "/models/%2e%2e/x",
            "/etc/passwd",
            "/models/",
            "/core.js.tmp",
            "/models/a/b/c/d/e/f/g.png",
        ] {
            assert!(serve(&data, bad).is_none(), "{bad} refused");
        }
        // a folder without a .moc3 is not a model
        let e = src.join("empty");
        fs::create_dir_all(&e).unwrap();
        fs::write(e.join("x.model3.json"), "{}").unwrap();
        assert!(import_model(&data, &e.join("x.model3.json"))
            .unwrap_err()
            .contains(".moc3"));
        remove_core(&data);
        assert!(serve(&data, "/core.js").is_none());
        let _ = fs::remove_dir_all(&data);
        let _ = fs::remove_dir_all(&src);
    }
}
