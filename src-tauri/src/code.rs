//! Library › Code (2.7 test 2): a folder of code files edited in the app with Monaco, the editor
//! inside VS Code. The files are real files in `<data>/code` (folders allowed, so a project can
//! have its own), so they can also be opened in VS Code itself. Paths from the page are relative,
//! checked part by part (no `..`, no absolute paths, no Windows device names, at most `MAX_DEPTH`
//! folders deep) and joined onto the root, so nothing outside it can be read or written.
//! With the workspace lock on, a file is sealed on disk like the rest of Helium's data (lock.rs);
//! it is opened again when read, and VS Code is not offered then (it would see sealed bytes).
//! Deleted files go to `<data>/code/.trash` (kept until the next start), so Ctrl + Z-style undo is
//! possible from the page and a slip loses nothing at once.
//!
//! 2.8c (item 24): the same editor can work in a **project folder** (projects.rs) instead, chosen
//! by the page as a project id. There the files are the project's own: written plain (never
//! sealed, permissions kept), deleted ones go to `<data>/code-trash/<id>` (never into the repo),
//! `.git`, `node_modules` and `target` are not listed, and every path is checked again after
//! resolving links, so a link inside the project cannot lead out of it (decision 028).

use crate::lock;
use serde_json::{json, Value};
use std::fs;
use std::path::{Component, Path, PathBuf};

pub const DIR: &str = "code";
const TRASH: &str = ".trash";
/// one file the editor opens
pub const FILE_MAX: u64 = 4 * 1024 * 1024;
/// entries listed (files and folders)
const LIST_MAX: usize = 3000;
const MAX_DEPTH: usize = 8;
const NAME_MAX: usize = 120;
const RESERVED: [&str; 22] = [
    "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8",
    "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
];

pub fn root(data: &Path) -> PathBuf {
    data.join(DIR)
}

/// Where the editor works: Helium's own code folder, or a project's folder.
#[derive(Clone, Debug)]
pub struct Place {
    pub root: PathBuf,
    trash: PathBuf,
    /// sealed by the workspace lock when it is on (Helium's own folder only)
    seal: bool,
    /// a project folder: some folders are not listed, and links are checked
    project: bool,
}

/// Folders a project's listing leaves out (they are big, and not code you edit here).
const PROJECT_SKIP: [&str; 3] = [".git", "node_modules", "target"];
const PROJECT_TRASH: &str = "code-trash";

impl Place {
    pub fn helium(data: &Path) -> Place {
        let root = root(data);
        Place {
            trash: root.join(TRASH),
            root,
            seal: true,
            project: false,
        }
    }
    /// `folder` must come from projects.rs (canonical, inside the user's own pick).
    pub fn project(data: &Path, id: &str, folder: PathBuf) -> Place {
        Place {
            root: folder,
            trash: data.join(PROJECT_TRASH).join(id),
            seal: false,
            project: true,
        }
    }
    /// `resolve`, and for a project also: the part that exists, with links resolved, is still
    /// inside the folder.
    pub fn path(&self, rel: &str) -> Result<PathBuf, String> {
        let p = resolve(&self.root, rel)?;
        if self.project {
            let root = fs::canonicalize(&self.root)
                .map_err(|_| "The project's folder is not there right now.".to_string())?;
            let mut probe = p.as_path();
            while !probe.exists() {
                probe = probe
                    .parent()
                    .ok_or("That is not a name a code file can have here.")?;
            }
            let real = fs::canonicalize(probe).map_err(|e| e.to_string())?;
            if !real.starts_with(&root) {
                return Err("That leads outside the project folder (through a link), so it is not opened here.".into());
            }
        }
        Ok(p)
    }
    fn write_bytes(&self, p: &Path, b: &[u8]) -> Result<(), String> {
        if self.seal {
            lock::write_maybe_sealed(p, b)
        } else {
            write_plain(p, b)
        }
    }
}

/// The place reads as its folder, so path helpers take it directly.
impl std::ops::Deref for Place {
    type Target = Path;
    fn deref(&self) -> &Path {
        &self.root
    }
}

/// A project file saved atomically (temp file beside it, then rename), keeping its permissions.
fn write_plain(p: &Path, b: &[u8]) -> Result<(), String> {
    use std::io::Write as _;
    let name = p
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let tmp = p.with_file_name(format!(".{name}.helium-tmp"));
    let res = (|| -> std::io::Result<()> {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(b)?;
        f.sync_all()?;
        drop(f);
        if let Ok(m) = fs::metadata(p) {
            fs::set_permissions(&tmp, m.permissions())?;
        }
        fs::rename(&tmp, p)
    })();
    if res.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    res.map_err(|e| e.to_string())
}

/// One part of a path: a usable file or folder name on Windows, macOS and Linux
fn name_ok(n: &str) -> bool {
    let stem = n.split('.').next().unwrap_or("").to_ascii_lowercase();
    !n.is_empty()
        && n.chars().count() <= NAME_MAX
        && n != "."
        && n != ".."
        && n != TRASH
        && !n.ends_with(' ')
        && !n.ends_with('.')
        && !n
            .chars()
            .any(|c| c.is_control() || "<>:\"/\\|?*".contains(c))
        && !RESERVED.contains(&stem.as_str())
}

/// The file or folder `rel` ("src/main.lua") inside the root, or an error for anything else
pub fn resolve(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let rel = rel.replace('\\', "/");
    let parts: Vec<&str> = rel.split('/').filter(|p| !p.is_empty()).collect();
    if rel.starts_with('/')
        || parts.is_empty()
        || parts.len() > MAX_DEPTH
        || !parts.iter().all(|p| name_ok(p))
    {
        return Err("That is not a name a code file can have here.".into());
    }
    let p = parts.iter().fold(root.to_path_buf(), |p, s| p.join(s));
    // belt and braces: every part is a plain name
    if p.strip_prefix(root).map_or(true, |r| {
        r.components().any(|c| !matches!(c, Component::Normal(_)))
    }) {
        return Err("That is not a name a code file can have here.".into());
    }
    Ok(p)
}

fn rel_of(root: &Path, p: &Path) -> String {
    p.strip_prefix(root)
        .map(|r| r.to_string_lossy().replace('\\', "/"))
        .unwrap_or_default()
}

/// Everything in the folder: `{ entries: [{ path, kind: "file"|"dir", size, modified }], more }`,
/// folders before files at each level, by name. Links are not followed.
pub fn list(place: &Place) -> Result<Value, String> {
    let root = place.root.as_path();
    let skip: &[&str] = if place.project { &PROJECT_SKIP } else { &[] };
    if !place.project {
        fs::create_dir_all(root).map_err(|e| e.to_string())?;
    } else if !root.is_dir() {
        return Err("The project's folder is not there right now.".into());
    }
    let mut out = Vec::new();
    let mut more = false;
    fn walk(
        root: &Path,
        dir: &Path,
        depth: usize,
        skip: &[&str],
        out: &mut Vec<Value>,
        more: &mut bool,
    ) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        let mut items: Vec<(bool, String, PathBuf, fs::Metadata)> = rd
            .flatten()
            .filter_map(|e| {
                let name = e.file_name().to_string_lossy().into_owned();
                let meta = fs::symlink_metadata(e.path()).ok()?;
                (name_ok(&name)
                    && !meta.file_type().is_symlink()
                    && !(meta.is_dir() && skip.contains(&name.as_str())))
                .then(|| (meta.is_dir(), name, e.path(), meta))
            })
            .collect();
        items.sort_by(|a, b| {
            b.0.cmp(&a.0)
                .then_with(|| a.1.to_lowercase().cmp(&b.1.to_lowercase()))
        });
        for (is_dir, _, path, meta) in items {
            if out.len() >= LIST_MAX {
                *more = true;
                return;
            }
            let modified = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map_or(0, |d| d.as_millis() as u64);
            out.push(json!({ "path": rel_of(root, &path), "kind": if is_dir { "dir" } else { "file" }, "size": meta.len(), "modified": modified }));
            if is_dir && depth + 1 < MAX_DEPTH {
                walk(root, &path, depth + 1, skip, out, more);
            }
        }
    }
    walk(root, root, 0, skip, &mut out, &mut more);
    Ok(json!({ "entries": out, "more": more }))
}

/// The text of a file (UTF-8; a file that is not text is refused rather than garbled)
pub fn read(place: &Place, rel: &str) -> Result<String, String> {
    let p = place.path(rel)?;
    let meta = fs::metadata(&p).map_err(|_| "That file is not there any more.".to_string())?;
    if !meta.is_file() {
        return Err("That is a folder.".into());
    }
    if meta.len() > FILE_MAX * 2 {
        return Err(format!(
            "That file is larger than {} MB, too large to edit here.",
            FILE_MAX / 1024 / 1024
        ));
    }
    let raw = fs::read(&p).map_err(|e| e.to_string())?;
    let plain = lock::open_bytes(&raw)?;
    if plain.len() as u64 > FILE_MAX {
        return Err(format!(
            "That file is larger than {} MB, too large to edit here.",
            FILE_MAX / 1024 / 1024
        ));
    }
    String::from_utf8(plain.to_vec())
        .map_err(|_| "That file is not text (or not UTF-8), so it is not opened here.".to_string())
}

/// Saves a file (atomically; sealed when the workspace lock is on). Its folder must exist.
pub fn write(place: &Place, rel: &str, text: &str) -> Result<(), String> {
    if text.len() as u64 > FILE_MAX {
        return Err(format!(
            "That is more than {} MB of code, too large to save here.",
            FILE_MAX / 1024 / 1024
        ));
    }
    if !place.project {
        fs::create_dir_all(&place.root).map_err(|e| e.to_string())?; // the code folder itself may not be made yet
    }
    let p = place.path(rel)?;
    if p.is_dir() {
        return Err("That is a folder.".into());
    }
    if !p.parent().is_some_and(Path::is_dir) {
        return Err("Its folder is not there any more.".into());
    }
    place.write_bytes(&p, text.as_bytes())
}

/// Makes an empty file, or a folder (`dir`); refuses a name that is taken
pub fn create(place: &Place, rel: &str, dir: bool) -> Result<(), String> {
    if !place.project {
        fs::create_dir_all(&place.root).map_err(|e| e.to_string())?;
    }
    let p = place.path(rel)?;
    if p.exists() {
        return Err("Something with that name is already there.".into());
    }
    if !p.parent().is_some_and(Path::is_dir) {
        return Err("Its folder is not there any more.".into());
    }
    if dir {
        fs::create_dir(&p).map_err(|e| e.to_string())
    } else {
        place.write_bytes(&p, b"")
    }
}

/// Renames or moves a file or folder (not into itself, not over something else)
pub fn rename(place: &Place, from: &str, to: &str) -> Result<(), String> {
    let a = place.path(from)?;
    let b = place.path(to)?;
    if !a.exists() {
        return Err("That is not there any more.".into());
    }
    if b.exists() && a.to_string_lossy().to_lowercase() != b.to_string_lossy().to_lowercase() {
        return Err("Something with that name is already there.".into());
    }
    if b.starts_with(&a) && a != b {
        return Err("A folder cannot go inside itself.".into());
    }
    if !b.parent().is_some_and(Path::is_dir) {
        return Err("That folder is not there.".into());
    }
    fs::rename(&a, &b).map_err(|e| e.to_string())
}

/// Moves a file or folder to the trash; returns its name there, for undo
pub fn delete(place: &Place, rel: &str) -> Result<String, String> {
    let p = place.path(rel)?;
    if !p.exists() {
        return Err("That is not there any more.".into());
    }
    let trash = place.trash.clone();
    fs::create_dir_all(&trash).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    let leaf = p
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let kept = format!("{stamp}-{leaf}");
    move_or_copy(&p, &trash.join(&kept))?;
    Ok(kept)
}

/// Brings back something deleted (`kept` from `delete`) to `rel`
pub fn undelete(place: &Place, kept: &str, rel: &str) -> Result<(), String> {
    if !name_ok(kept) {
        return Err("That is not in the trash.".into());
    }
    let from = place.trash.join(kept);
    if !from.exists() {
        return Err("That is not in the trash any more.".into());
    }
    let to = place.path(rel)?;
    if to.exists() {
        return Err("Something with that name is already there.".into());
    }
    if let Some(dir) = to.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    move_or_copy(&from, &to)
}

/// A rename, or for a project on another drive than Helium's data (rename cannot cross drives)
/// a copy then delete.
fn move_or_copy(from: &Path, to: &Path) -> Result<(), String> {
    if fs::rename(from, to).is_ok() {
        return Ok(());
    }
    fn copy(a: &Path, b: &Path) -> std::io::Result<()> {
        let m = fs::symlink_metadata(a)?;
        if m.file_type().is_symlink() {
            return Ok(()); // links are not carried along
        }
        if m.is_dir() {
            fs::create_dir_all(b)?;
            for e in fs::read_dir(a)? {
                let e = e?;
                copy(&e.path(), &b.join(e.file_name()))?;
            }
            Ok(())
        } else {
            fs::copy(a, b).map(|_| ())
        }
    }
    copy(from, to).map_err(|e| e.to_string())?;
    let gone = if from.is_dir() {
        fs::remove_dir_all(from)
    } else {
        fs::remove_file(from)
    };
    gone.map_err(|e| e.to_string())
}

/// At start-up: what was deleted last time is really deleted now
pub fn empty_trash(data: &Path) {
    let _ = fs::remove_dir_all(root(data).join(TRASH));
    let _ = fs::remove_dir_all(data.join(PROJECT_TRASH));
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Helium's own kind of place, at a test folder
    fn at(root: PathBuf) -> Place {
        Place {
            trash: root.join(TRASH),
            root,
            seal: true,
            project: false,
        }
    }

    fn tmp(name: &str) -> PathBuf {
        let d =
            std::env::temp_dir().join(format!("helium-code-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn names_and_paths_stay_inside_the_folder() {
        let r = tmp("paths");
        for bad in [
            "",
            "..",
            "../x.lua",
            "a/../../x",
            "/etc/passwd",
            "C:\\x.txt",
            "a:b.lua",
            "con.lua",
            "LPT1",
            "x.",
            "x ",
            ".trash",
            "a\u{7}b",
            &"n".repeat(121),
            "1/2/3/4/5/6/7/8/9.txt",
        ] {
            assert!(resolve(&r, bad).is_err(), "{bad:?} refused");
        }
        assert_eq!(
            resolve(&r, "src/main.lua").unwrap(),
            r.join("src").join("main.lua")
        );
        assert_eq!(
            resolve(&r, "src\\util.lua").unwrap(),
            r.join("src").join("util.lua")
        );
        assert!(resolve(&r, ".gitignore").is_ok() && resolve(&r, "Módulo ñ.py").is_ok());
        let _ = fs::remove_dir_all(&r);
    }

    #[test]
    fn files_are_made_saved_listed_renamed_and_deleted() {
        let r = Place::helium(&tmp("files")); // <test>/code, as in a real data folder
        create(&r, "game", true).unwrap();
        create(&r, "game/Server.luau", false).unwrap();
        assert!(create(&r, "game/Server.luau", false).is_err(), "taken");
        assert!(create(&r, "missing/x.lua", false).is_err(), "no folder");
        write(&r, "game/Server.luau", "print(\"hi\")\r\n-- ✓\n").unwrap();
        assert_eq!(
            read(&r, "game/Server.luau").unwrap(),
            "print(\"hi\")\r\n-- ✓\n",
            "kept byte for byte"
        );
        write(&r, "notes.md", "# a").unwrap();
        let fresh = at(tmp("fresh").join("not-made-yet"));
        write(&fresh, "first.lua", "x").unwrap();
        assert_eq!(
            read(&fresh, "first.lua").unwrap(),
            "x",
            "the code folder is made on the first save"
        );
        let l = list(&r).unwrap();
        let paths: Vec<_> = l["entries"]
            .as_array()
            .unwrap()
            .iter()
            .map(|e| {
                format!(
                    "{}:{}",
                    e["kind"].as_str().unwrap(),
                    e["path"].as_str().unwrap()
                )
            })
            .collect();
        assert_eq!(
            paths,
            ["dir:game", "file:game/Server.luau", "file:notes.md"],
            "folders first"
        );
        assert!(
            read(&r, "game").is_err() && write(&r, "game", "x").is_err(),
            "a folder is not a file"
        );
        fs::write(r.join("bin.dat"), [0xff, 0xfe, 0x00, 0x80]).unwrap();
        assert!(read(&r, "bin.dat").unwrap_err().contains("not text"));
        assert!(write(&r, "big.txt", &"x".repeat(FILE_MAX as usize + 1)).is_err());
        rename(&r, "game/Server.luau", "game/Main.luau").unwrap();
        assert!(rename(&r, "game", "game/inner").is_err(), "not into itself");
        assert!(
            rename(&r, "notes.md", "game/Main.luau").is_err(),
            "not over another file"
        );
        rename(&r, "game", "project").unwrap();
        assert_eq!(
            read(&r, "project/Main.luau").unwrap().lines().next(),
            Some("print(\"hi\")")
        );
        let kept = delete(&r, "project").unwrap();
        assert!(!r.join("project").exists() && r.join(TRASH).join(&kept).exists());
        assert!(
            list(&r).unwrap()["entries"]
                .as_array()
                .unwrap()
                .iter()
                .all(|e| !e["path"].as_str().unwrap().starts_with(".trash")),
            "the trash is not listed"
        );
        undelete(&r, &kept, "project").unwrap();
        assert!(r.join("project/Main.luau").exists());
        assert!(undelete(&r, "../x", "y").is_err());
        empty_trash(r.parent().unwrap());
        assert!(!r.join(TRASH).exists());
        let _ = fs::remove_dir_all(&*r);
    }

    #[test]
    fn the_workspace_lock_seals_code_files() {
        let r = at(tmp("lock"));
        let data = tmp("lockdata");
        lock::reset_for_tests();
        let _recovery = lock::setup(&data, "correct horse battery").unwrap();
        write(&r, "secret.py", "API_KEY = 'x'").unwrap();
        let raw = fs::read(r.join("secret.py")).unwrap();
        assert!(
            lock::is_sealed_bytes(&raw) && !String::from_utf8_lossy(&raw).contains("API_KEY"),
            "sealed on disk"
        );
        assert_eq!(read(&r, "secret.py").unwrap(), "API_KEY = 'x'");
        lock::reset_for_tests();
        let _ = fs::remove_dir_all(&*r);
        let _ = fs::remove_dir_all(&data);
    }

    #[test]
    fn a_project_place_writes_plain_keeps_permissions_trashes_outside_and_hides_big_folders() {
        let data = tmp("projdata");
        let proj = tmp("proj");
        fs::create_dir_all(proj.join(".git")).unwrap();
        fs::create_dir_all(proj.join("node_modules/x")).unwrap();
        fs::create_dir_all(proj.join("src")).unwrap();
        fs::write(proj.join("src/main.lua"), "old").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(proj.join("src/main.lua"), fs::Permissions::from_mode(0o755))
                .unwrap();
        }
        let pl = Place::project(&data, "p0123456789ab", fs::canonicalize(&proj).unwrap());
        lock::reset_for_tests();
        let _recovery = lock::setup(&data, "correct horse battery").unwrap();
        write(&pl, "src/main.lua", "new").unwrap();
        assert_eq!(
            fs::read_to_string(proj.join("src/main.lua")).unwrap(),
            "new",
            "plain on disk even with the lock on"
        );
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(proj.join("src/main.lua"))
                    .unwrap()
                    .permissions()
                    .mode()
                    & 0o777,
                0o755,
                "permissions kept"
            );
        }
        assert!(!fs::read_dir(proj.join("src")).unwrap().any(|e| e
            .unwrap()
            .file_name()
            .to_string_lossy()
            .contains("helium-tmp")));
        let listed: Vec<String> = list(&pl).unwrap()["entries"]
            .as_array()
            .unwrap()
            .iter()
            .map(|e| e["path"].as_str().unwrap().to_string())
            .collect();
        assert_eq!(
            listed,
            vec!["src".to_string(), "src/main.lua".to_string()],
            ".git and node_modules are not listed"
        );
        let kept = delete(&pl, "src/main.lua").unwrap();
        assert!(!proj.join("src/main.lua").exists());
        assert!(!proj.join(TRASH).exists(), "nothing is put in the project");
        assert!(data
            .join(PROJECT_TRASH)
            .join("p0123456789ab")
            .join(&kept)
            .exists());
        undelete(&pl, &kept, "src/main.lua").unwrap();
        assert_eq!(
            fs::read_to_string(proj.join("src/main.lua")).unwrap(),
            "new"
        );
        empty_trash(&data);
        assert!(!data.join(PROJECT_TRASH).exists());
        lock::reset_for_tests();
    }

    #[cfg(unix)]
    #[test]
    fn a_link_in_a_project_does_not_lead_out() {
        let data = tmp("linkdata");
        let base = tmp("linkbase");
        let proj = base.join("proj");
        fs::create_dir_all(&proj).unwrap();
        fs::create_dir_all(base.join("outside")).unwrap();
        fs::write(base.join("outside/secret.lua"), "secret").unwrap();
        std::os::unix::fs::symlink(base.join("outside"), proj.join("out")).unwrap();
        std::os::unix::fs::symlink(base.join("outside/secret.lua"), proj.join("s.lua")).unwrap();
        let pl = Place::project(&data, "p0123456789ab", fs::canonicalize(&proj).unwrap());
        assert!(read(&pl, "out/secret.lua")
            .unwrap_err()
            .contains("outside the project"));
        assert!(read(&pl, "s.lua")
            .unwrap_err()
            .contains("outside the project"));
        assert!(
            write(&pl, "out/new.lua", "x")
                .unwrap_err()
                .contains("outside the project"),
            "not even a new file"
        );
        assert!(!base.join("outside/new.lua").exists());
        assert!(create(&pl, "out/dir", true).is_err());
        assert!(
            delete(&pl, "out").is_err(),
            "a link that leads out is not moved either"
        );
        assert!(
            base.join("outside/secret.lua").exists(),
            "nothing outside was touched"
        );
        // Helium's own folder is unchanged: no link checks needed there, and it still works
        let h = Place::helium(&data);
        write(&h, "a.lua", "x").unwrap();
        assert_eq!(read(&h, "a.lua").unwrap(), "x");
    }
}
