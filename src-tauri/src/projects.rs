//! Project folders (2.8b): folders on this computer that the user picked in the system's own
//! folder dialog, so Helium can hand them to VS Code or GitHub Desktop and read their git status.
//!
//! This is the one place the page can name a file outside the data folder, so the rules are
//! strict (decision 026):
//! - The list lives in `projects.json` in the data folder, written only by this module. The page
//!   asks by project **id** plus a path **relative** to that project; it never sends a full path.
//! - A relative path may only hold ordinary names: no `..`, no root, no drive letter, no NUL.
//! - The joined path is canonicalised (links resolved) and must still be inside the project's own
//!   canonical folder, so a symlink or junction that leads out is refused too.
//! - Nothing here runs a program; `devlinks.rs` does that, with arguments, never a shell.

use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Component, Path, PathBuf},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

const FILE: &str = "projects.json";
/// Projects one person keeps; the list is shown in full, so it stays small.
pub const MAX_PROJECTS: usize = 50;
/// Longest relative path accepted from the page, in bytes.
const MAX_REL_LEN: usize = 1024;
const MAX_NAME_CHARS: usize = 60;

static LOCK: Mutex<()> = Mutex::new(());

/// One project folder, as stored in `projects.json`.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Project {
    /// `p` plus 12 hex digits, made here
    pub id: String,
    /// shown in the app; the folder's own name unless renamed
    pub name: String,
    /// the folder, canonical when it was added, without Windows' `\\?\` prefix
    pub root: String,
    /// seconds since 1970 when it was added
    pub added: u64,
}

/// What the page is given: the stored project plus whether its folder is there right now
/// (a project on an unplugged drive stays listed).
#[derive(Serialize, Debug)]
pub struct Listed {
    #[serde(flatten)]
    pub project: Project,
    pub present: bool,
}

fn read(dir: &Path) -> Vec<Project> {
    fs::read_to_string(dir.join(FILE))
        .ok()
        .and_then(|t| serde_json::from_str::<Vec<Project>>(&t).ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|p| valid_id(&p.id) && !p.root.is_empty())
        .take(MAX_PROJECTS)
        .collect()
}

/// Written atomically: temp file, flush, rename.
fn write(dir: &Path, list: &[Project]) -> Result<(), String> {
    use std::io::Write as _;
    let tmp = dir.join(format!("{FILE}.tmp"));
    let bytes = serde_json::to_vec_pretty(list).map_err(|e| e.to_string())?;
    let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
    f.write_all(&bytes).map_err(|e| e.to_string())?;
    f.sync_all().map_err(|e| e.to_string())?;
    drop(f);
    fs::rename(&tmp, dir.join(FILE)).map_err(|e| e.to_string())
}

fn valid_id(id: &str) -> bool {
    id.len() == 13 && id.starts_with('p') && id[1..].bytes().all(|b| b.is_ascii_hexdigit())
}

fn new_id() -> Result<String, String> {
    let mut b = [0u8; 6];
    getrandom::getrandom(&mut b).map_err(|e| format!("no random numbers: {e}"))?;
    Ok(format!(
        "p{}",
        b.iter().map(|x| format!("{x:02x}")).collect::<String>()
    ))
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// `\\?\C:\x` → `C:\x` and `\\?\UNC\server\share` → `\\server\share`, so paths read normally
/// and can be handed to other programs. Anything else is left alone.
pub fn plain(p: &Path) -> PathBuf {
    let s = p.to_string_lossy();
    if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{rest}"));
    }
    if let Some(rest) = s.strip_prefix(r"\\?\") {
        if rest.as_bytes().get(1) == Some(&b':') {
            return PathBuf::from(rest);
        }
    }
    p.to_path_buf()
}

fn clean_name(name: &str) -> String {
    let n: String = name
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_NAME_CHARS)
        .collect();
    let n = n.trim().to_string();
    if n.is_empty() {
        "Project".into()
    } else {
        n
    }
}

/// The list, with each folder's presence checked.
pub fn list(dir: &Path) -> Result<Vec<Listed>, String> {
    let _g = LOCK.lock().map_err(|_| "the project list is busy")?;
    Ok(read(dir)
        .into_iter()
        .map(|p| {
            let present = Path::new(&p.root).is_dir();
            Listed {
                project: p,
                present,
            }
        })
        .collect())
}

/// Adds a folder the user picked in the system dialog. Adding the same folder twice returns the
/// existing project.
pub fn add(dir: &Path, picked: &Path) -> Result<Project, String> {
    let canon = fs::canonicalize(picked).map_err(|_| "That folder could not be opened.")?;
    if !canon.is_dir() {
        return Err("Pick a folder, not a file.".into());
    }
    let root = plain(&canon);
    let _g = LOCK.lock().map_err(|_| "the project list is busy")?;
    let mut all = read(dir);
    let key = root.to_string_lossy().to_string();
    if let Some(p) = all.iter().find(|p| same_path(&p.root, &key)) {
        return Ok(p.clone());
    }
    if all.len() >= MAX_PROJECTS {
        return Err(format!(
            "Helium keeps up to {MAX_PROJECTS} project folders. Remove one first."
        ));
    }
    let name = clean_name(
        &root
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| key.clone()),
    );
    let p = Project {
        id: new_id()?,
        name,
        root: key,
        added: now(),
    };
    all.push(p.clone());
    write(dir, &all)?;
    Ok(p)
}

#[cfg(target_os = "windows")]
fn same_path(a: &str, b: &str) -> bool {
    a.eq_ignore_ascii_case(b)
}
#[cfg(not(target_os = "windows"))]
fn same_path(a: &str, b: &str) -> bool {
    a == b
}

/// Takes a project off the list. Its folder is not touched.
pub fn remove(dir: &Path, id: &str) -> Result<(), String> {
    let _g = LOCK.lock().map_err(|_| "the project list is busy")?;
    let mut all = read(dir);
    let before = all.len();
    all.retain(|p| p.id != id);
    if all.len() == before {
        return Err("That project is not on the list.".into());
    }
    write(dir, &all)
}

pub fn rename(dir: &Path, id: &str, name: &str) -> Result<Project, String> {
    let _g = LOCK.lock().map_err(|_| "the project list is busy")?;
    let mut all = read(dir);
    let p = all
        .iter_mut()
        .find(|p| p.id == id)
        .ok_or("That project is not on the list.")?;
    p.name = clean_name(name);
    let out = p.clone();
    write(dir, &all)?;
    Ok(out)
}

pub fn get(dir: &Path, id: &str) -> Result<Project, String> {
    let _g = LOCK.lock().map_err(|_| "the project list is busy")?;
    read(dir)
        .into_iter()
        .find(|p| p.id == id)
        .ok_or_else(|| "That project is not on the list.".into())
}

/// Why a relative path from the page was refused. Each has its own message and its own test.
#[derive(Debug, PartialEq)]
pub enum Refused {
    TooLong,
    Parent,
    Absolute,
    Outside,
    Missing,
    RootGone,
}

impl Refused {
    pub fn message(&self, project: &str) -> String {
        match self {
            Refused::TooLong => "That path is too long.".into(),
            Refused::Parent => "Paths with “..” are not allowed: they could leave the project folder.".into(),
            Refused::Absolute => format!("Give a path inside {project}, like src/main.lua, not a full path."),
            Refused::Outside => format!("That leads outside {project} (through a link), so Helium will not open it."),
            Refused::Missing => format!("There is no such file or folder in {project}."),
            Refused::RootGone => format!("{project}'s folder is not there right now. If it is on another drive, connect it and try again."),
        }
    }
}

/// The checks on the text alone: ordinary names only. `/` and `\` are both separators here, so
/// a Windows-style path typed on a Mac is read the same way.
pub fn check_rel(rel: &str) -> Result<PathBuf, Refused> {
    if rel.len() > MAX_REL_LEN || rel.contains('\0') {
        return Err(Refused::TooLong);
    }
    let unified = rel.replace('\\', "/");
    if unified.starts_with('/') {
        return Err(Refused::Absolute);
    }
    let mut out = PathBuf::new();
    for part in unified.split('/') {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." {
            return Err(Refused::Parent);
        }
        // a drive letter ("C:") or a Windows stream name ("file:stream") is not an ordinary name
        if part.contains(':') {
            return Err(Refused::Absolute);
        }
        for c in Path::new(part).components() {
            match c {
                Component::Normal(_) => {}
                Component::ParentDir => return Err(Refused::Parent),
                _ => return Err(Refused::Absolute),
            }
        }
        out.push(part);
    }
    Ok(out)
}

/// The project's folder joined with a checked relative path, canonicalised and confirmed to be
/// inside the folder. An empty `rel` means the folder itself.
pub fn resolve_in(root: &Path, rel: &str) -> Result<PathBuf, Refused> {
    let rel = check_rel(rel)?;
    let root = fs::canonicalize(root).map_err(|_| Refused::RootGone)?;
    let full = fs::canonicalize(root.join(&rel)).map_err(|_| Refused::Missing)?;
    if !full.starts_with(&root) {
        return Err(Refused::Outside);
    }
    Ok(plain(&full))
}

/// `resolve_in` for a project on the list, with the message for the person.
pub fn resolve(dir: &Path, id: &str, rel: &str) -> Result<(Project, PathBuf), String> {
    let p = get(dir, id)?;
    let path = resolve_in(Path::new(&p.root), rel).map_err(|r| r.message(&p.name))?;
    Ok((p, path))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-proj-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn project_tree(name: &str) -> (PathBuf, PathBuf) {
        let base = tmp(name);
        let root = base.join("SkyArena");
        fs::create_dir_all(root.join("src")).unwrap();
        fs::write(root.join("src/main.lua"), "print(1)\n").unwrap();
        fs::write(base.join("secret.txt"), "outside").unwrap();
        (base, root)
    }

    #[test]
    fn a_file_inside_is_found() {
        let (_b, root) = project_tree("inside");
        let p = resolve_in(&root, "src/main.lua").unwrap();
        assert!(p.ends_with("src/main.lua"));
        assert_eq!(
            resolve_in(&root, "").unwrap(),
            plain(&fs::canonicalize(&root).unwrap())
        );
        assert!(
            resolve_in(&root, "src\\main.lua").is_ok(),
            "backslashes are separators"
        );
        assert!(resolve_in(&root, "./src/./main.lua").is_ok());
    }

    #[test]
    fn rejection_1_dot_dot() {
        let (_b, root) = project_tree("dotdot");
        assert_eq!(resolve_in(&root, "../secret.txt"), Err(Refused::Parent));
        assert_eq!(
            resolve_in(&root, "src/../../secret.txt"),
            Err(Refused::Parent)
        );
        assert_eq!(
            resolve_in(&root, "src\\..\\..\\secret.txt"),
            Err(Refused::Parent)
        );
        assert_eq!(
            resolve_in(&root, "src/.."),
            Err(Refused::Parent),
            "even when it would stay inside"
        );
    }

    #[test]
    fn rejection_2_outside_any_root() {
        let (b, root) = project_tree("absolute");
        let full = b.join("secret.txt").to_string_lossy().to_string();
        assert_eq!(resolve_in(&root, &full), Err(Refused::Absolute));
        assert_eq!(resolve_in(&root, "/etc/passwd"), Err(Refused::Absolute));
        assert_eq!(
            resolve_in(&root, "C:\\Windows\\win.ini"),
            Err(Refused::Absolute)
        );
        assert_eq!(
            resolve_in(&root, "\\\\server\\share"),
            Err(Refused::Absolute)
        );
        assert_eq!(
            resolve_in(&root, "src/main.lua:stream"),
            Err(Refused::Absolute)
        );
        // and a project id that is not on the list
        let dir = tmp("absolute-data");
        assert!(resolve(&dir, "p000000000000", "src").is_err());
    }

    #[cfg(unix)]
    #[test]
    fn rejection_3_symlink_that_leaves() {
        let (b, root) = project_tree("symlink");
        std::os::unix::fs::symlink(b.join("secret.txt"), root.join("src/link.txt")).unwrap();
        std::os::unix::fs::symlink(&b, root.join("up")).unwrap();
        assert_eq!(resolve_in(&root, "src/link.txt"), Err(Refused::Outside));
        assert_eq!(resolve_in(&root, "up/secret.txt"), Err(Refused::Outside));
        assert_eq!(resolve_in(&root, "up"), Err(Refused::Outside));
        // a link that stays inside is fine
        std::os::unix::fs::symlink(root.join("src/main.lua"), root.join("here.lua")).unwrap();
        assert!(resolve_in(&root, "here.lua").is_ok());
    }

    #[test]
    fn missing_long_and_gone() {
        let (b, root) = project_tree("missing");
        assert_eq!(resolve_in(&root, "src/nope.lua"), Err(Refused::Missing));
        assert_eq!(resolve_in(&root, &"a/".repeat(600)), Err(Refused::TooLong));
        assert_eq!(resolve_in(&root, "a\0b"), Err(Refused::TooLong));
        assert_eq!(
            resolve_in(&b.join("not-there"), "src"),
            Err(Refused::RootGone)
        );
    }

    #[test]
    fn list_add_rename_remove_round_trip() {
        let (b, root) = project_tree("list");
        let dir = tmp("list-data");
        let p = add(&dir, &root).unwrap();
        assert!(valid_id(&p.id));
        assert_eq!(p.name, "SkyArena");
        assert_eq!(
            add(&dir, &root.join("src/..")).unwrap().id,
            p.id,
            "the same folder twice"
        );
        assert!(
            add(&dir, &root.join("src/main.lua")).is_err(),
            "a file is not a project"
        );
        let r = rename(&dir, &p.id, "  SkyArena\u{7}  ").unwrap();
        assert_eq!(r.name, "SkyArena");
        let l = list(&dir).unwrap();
        assert_eq!(l.len(), 1);
        assert!(l[0].present);
        let (_, path) = resolve(&dir, &p.id, "src/main.lua").unwrap();
        assert!(path.ends_with("main.lua"));
        fs::rename(&root, b.join("moved")).unwrap();
        assert!(
            !list(&dir).unwrap()[0].present,
            "a folder that went away stays listed"
        );
        assert!(resolve(&dir, &p.id, "")
            .unwrap_err()
            .contains("not there right now"));
        remove(&dir, &p.id).unwrap();
        assert!(list(&dir).unwrap().is_empty());
        assert!(remove(&dir, &p.id).is_err());
    }

    #[test]
    fn a_damaged_list_reads_as_empty_and_bad_ids_are_dropped() {
        let dir = tmp("damaged");
        fs::write(dir.join(FILE), "{ not json").unwrap();
        assert!(list(&dir).unwrap().is_empty());
        fs::write(
            dir.join(FILE),
            r#"[{"id":"../x","name":"a","root":"/","added":0},{"id":"p0123456789ab","name":"b","root":"/tmp","added":0}]"#,
        )
        .unwrap();
        let l = list(&dir).unwrap();
        assert_eq!(l.len(), 1);
        assert_eq!(l[0].project.name, "b");
    }

    #[test]
    fn windows_prefixes_are_made_plain() {
        assert_eq!(
            plain(Path::new(r"\\?\C:\Work\SkyArena")),
            PathBuf::from(r"C:\Work\SkyArena")
        );
        assert_eq!(
            plain(Path::new(r"\\?\UNC\nas\share\x")),
            PathBuf::from(r"\\nas\share\x")
        );
        assert_eq!(plain(Path::new("/home/x")), PathBuf::from("/home/x"));
    }
}
