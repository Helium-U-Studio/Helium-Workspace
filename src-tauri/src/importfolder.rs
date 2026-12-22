//! Reading a folder of Markdown notes for the importer (2.8c item 16): Obsidian vaults and any
//! folder of `.md` files. Read-only, offline, inside the picked folder only.
//!
//! Limits: at most [`MAX_FILES`] notes, [`MAX_FILE_BYTES`] each, [`MAX_TOTAL_BYTES`] in all.
//! Skipped: `.obsidian`, `.git`, `.trash`, `node_modules` and any other folder starting with a dot,
//! every link (never followed), and files that are not valid UTF-8 text.

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

pub const MAX_FILES: usize = 2000;
const MAX_FILE_BYTES: u64 = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 64 * 1024 * 1024;
const MAX_DEPTH: usize = 32;

#[derive(Serialize, Debug)]
pub struct Note {
    /// relative to the folder, `/` between parts
    pub path: String,
    pub text: String,
}

#[derive(Serialize, Debug)]
pub struct Read {
    /// the folder's own name
    pub folder: String,
    pub files: Vec<Note>,
    /// files left out: too big, not text, or past a limit
    pub skipped: usize,
    /// "files" or "bytes" when a limit stopped the reading early, else empty
    pub stopped: &'static str,
}

fn is_note(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    n.ends_with(".md") || n.ends_with(".markdown")
}

/// Every note under `root`: a folder's own notes first, in name order, then its subfolders in
/// name order, so the result is the same every time.
pub fn read(root: &Path) -> Result<Read, String> {
    let meta = fs::symlink_metadata(root).map_err(|_| "That folder could not be opened.")?;
    if !meta.is_dir() {
        return Err("Pick a folder.".into());
    }
    let folder = root
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Notes".into());
    let mut out = Read {
        folder,
        files: Vec::new(),
        skipped: 0,
        stopped: "",
    };
    let mut total = 0u64;
    let mut stack: Vec<(PathBuf, usize)> = vec![(PathBuf::new(), 0)];
    'walk: while let Some((rel, depth)) = stack.pop() {
        let Ok(rd) = fs::read_dir(root.join(&rel)) else {
            continue;
        };
        let mut entries: Vec<_> = rd.flatten().collect();
        entries.sort_by_key(|e| e.file_name());
        let mut dirs = Vec::new();
        for e in entries {
            let name = e.file_name().to_string_lossy().into_owned();
            let Ok(m) = fs::symlink_metadata(e.path()) else {
                continue;
            };
            if m.file_type().is_symlink() {
                continue;
            }
            let here = rel.join(&name);
            if m.is_dir() {
                if !name.starts_with('.') && name != "node_modules" && depth < MAX_DEPTH {
                    dirs.push((here, depth + 1));
                }
                continue;
            }
            if !m.is_file() || !is_note(&name) {
                continue;
            }
            if out.files.len() >= MAX_FILES {
                out.stopped = "files";
                break 'walk;
            }
            if m.len() > MAX_FILE_BYTES {
                out.skipped += 1;
                continue;
            }
            if total + m.len() > MAX_TOTAL_BYTES {
                out.stopped = "bytes";
                break 'walk;
            }
            let Ok(text) = fs::read_to_string(root.join(&here)) else {
                out.skipped += 1;
                continue;
            };
            total += m.len();
            out.files.push(Note {
                path: here.to_string_lossy().replace('\\', "/"),
                text,
            });
        }
        stack.extend(dirs.into_iter().rev());
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-mdimport-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn reads_notes_in_order_and_skips_the_rest() {
        let d = tmp("vault");
        fs::create_dir_all(d.join("Combat/Parry")).unwrap();
        fs::create_dir_all(d.join(".obsidian")).unwrap();
        fs::create_dir_all(d.join(".trash")).unwrap();
        fs::write(d.join("Index.md"), "# Index\n[[State machine]]").unwrap();
        fs::write(d.join("Combat/State machine.md"), "states").unwrap();
        fs::write(d.join("Combat/Parry/Window.markdown"), "frames").unwrap();
        fs::write(d.join(".obsidian/workspace.md"), "no").unwrap();
        fs::write(d.join(".trash/old.md"), "no").unwrap();
        fs::write(d.join("picture.png"), [0u8, 1, 2]).unwrap();
        fs::write(d.join("bad.md"), [0xffu8, 0xfe, 0x00]).unwrap();
        fs::write(d.join("huge.md"), "x".repeat((MAX_FILE_BYTES + 1) as usize)).unwrap();
        let r = read(&d).unwrap();
        let paths: Vec<&str> = r.files.iter().map(|f| f.path.as_str()).collect();
        assert_eq!(
            paths,
            vec![
                "Index.md",
                "Combat/State machine.md",
                "Combat/Parry/Window.markdown"
            ]
        );
        assert_eq!(r.skipped, 2, "the file that is not text and the huge one");
        assert_eq!(r.stopped, "");
        assert!(r.folder.starts_with("helium-mdimport-vault"));
        assert!(read(&d.join("Index.md")).is_err(), "a file is not a folder");
    }

    #[cfg(unix)]
    #[test]
    fn links_are_not_followed() {
        let base = tmp("links");
        let root = base.join("vault");
        fs::create_dir_all(&root).unwrap();
        fs::create_dir_all(base.join("outside")).unwrap();
        fs::write(base.join("outside/secret.md"), "secret").unwrap();
        std::os::unix::fs::symlink(base.join("outside"), root.join("dir")).unwrap();
        std::os::unix::fs::symlink(base.join("outside/secret.md"), root.join("file.md")).unwrap();
        assert!(read(&root).unwrap().files.is_empty());
    }

    #[test]
    fn the_file_limit() {
        let d = tmp("many");
        for i in 0..(MAX_FILES + 3) {
            fs::write(d.join(format!("n{i:05}.md")), "x").unwrap();
        }
        let r = read(&d).unwrap();
        assert_eq!(r.files.len(), MAX_FILES);
        assert_eq!(r.stopped, "files");
    }
}
