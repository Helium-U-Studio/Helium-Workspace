//! TODO and FIXME list for a project folder (2.8b item 12, US-11). Offline and read-only.
//!
//! Limits, so a huge folder cannot stall Helium: at most [`MAX_FILES`] files are read and at most
//! [`MAX_RESULTS`] lines are kept; a file over [`MAX_FILE_BYTES`] is skipped, and reading stops
//! after [`MAX_TOTAL_BYTES`] in all. The answer says which limit was reached, if any.
//!
//! Skipped: `.git`, `node_modules` and `target` folders (as the design says), anything that looks
//! binary (a NUL byte near the start), and **every link**: links are not followed, so the scan
//! never reads outside the project (the same rule as projects.rs).

use serde::Serialize;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Instant;

pub const MAX_FILES: usize = 2000;
pub const MAX_RESULTS: usize = 500;
const MAX_FILE_BYTES: u64 = 512 * 1024;
const MAX_TOTAL_BYTES: u64 = 64 * 1024 * 1024;
/// Characters of the note kept after the marker.
const MAX_TEXT: usize = 200;
/// Folders never entered, compared exactly.
const SKIP_DIRS: [&str; 3] = [".git", "node_modules", "target"];
const MARKERS: [&str; 2] = ["TODO", "FIXME"];
/// How much of a file's start is checked for a NUL byte.
const SNIFF: usize = 8192;

#[derive(Serialize, Debug, PartialEq)]
pub struct Item {
    /// relative to the project, with `/` between parts
    pub path: String,
    /// counted from 1
    pub line: u32,
    /// "TODO" or "FIXME"
    pub kind: &'static str,
    /// the note after the marker, trimmed of `:` and spaces
    pub text: String,
}

#[derive(Serialize, Debug)]
pub struct Scan {
    pub items: Vec<Item>,
    /// files read
    pub files: usize,
    /// which limit stopped the scan early: "files", "results", "bytes", or empty
    pub stopped: &'static str,
    /// files skipped as too big or binary
    pub skipped: usize,
    pub ms: u64,
}

/// The marker on a line, as a whole word: `-- TODO: x` and `// FIXME(ana) y` count; `TODOS`,
/// `MASTODON` and `todo` do not.
pub fn find_marker(line: &str) -> Option<(&'static str, String)> {
    let bytes = line.as_bytes();
    for m in MARKERS {
        let mut from = 0;
        while let Some(i) = line[from..].find(m) {
            let at = from + i;
            let end = at + m.len();
            let before_ok = at == 0 || !is_word(bytes[at - 1]);
            let after_ok = end >= bytes.len() || !is_word(bytes[end]);
            if before_ok && after_ok {
                let rest = line[end..]
                    .trim_start_matches(|c: char| c == ':' || c == '-' || c.is_whitespace());
                // "(ana):" style owner tags stay in the text; trailing comment closers go
                let text: String = rest
                    .trim_end()
                    .trim_end_matches("*/")
                    .trim_end_matches("-->")
                    .trim_end()
                    .chars()
                    .take(MAX_TEXT)
                    .collect();
                return Some((m, text));
            }
            from = end;
        }
    }
    None
}

fn is_word(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

/// Scans `root` (already checked by projects.rs). Directory entries are read in name order, so
/// the same folder always gives the same list.
pub fn scan(root: &Path) -> Result<Scan, String> {
    let started = Instant::now();
    let mut out = Scan {
        items: Vec::new(),
        files: 0,
        stopped: "",
        skipped: 0,
        ms: 0,
    };
    let mut total: u64 = 0;
    let mut stack: Vec<PathBuf> = vec![PathBuf::new()];
    'walk: while let Some(rel_dir) = stack.pop() {
        let Ok(rd) = fs::read_dir(root.join(&rel_dir)) else {
            continue;
        };
        let mut entries: Vec<_> = rd.flatten().collect();
        entries.sort_by_key(|e| e.file_name());
        let mut subdirs = Vec::new();
        for e in entries {
            let name = e.file_name();
            let Ok(meta) = fs::symlink_metadata(e.path()) else {
                continue;
            };
            if meta.file_type().is_symlink() {
                continue; // never followed
            }
            let rel = rel_dir.join(&name);
            if meta.is_dir() {
                if !SKIP_DIRS.iter().any(|s| name == *s) {
                    subdirs.push(rel);
                }
                continue;
            }
            if !meta.is_file() {
                continue;
            }
            if out.files >= MAX_FILES {
                out.stopped = "files";
                break 'walk;
            }
            if meta.len() > MAX_FILE_BYTES {
                out.skipped += 1;
                continue;
            }
            if total + meta.len() > MAX_TOTAL_BYTES {
                out.stopped = "bytes";
                break 'walk;
            }
            let Some(text) = read_text(&root.join(&rel)) else {
                out.skipped += 1;
                continue;
            };
            out.files += 1;
            total += meta.len();
            let shown = rel.to_string_lossy().replace('\\', "/");
            for (n, line) in text.lines().enumerate() {
                if let Some((kind, note)) = find_marker(line) {
                    if out.items.len() >= MAX_RESULTS {
                        out.stopped = "results";
                        break 'walk;
                    }
                    out.items.push(Item {
                        path: shown.clone(),
                        line: (n + 1) as u32,
                        kind,
                        text: note,
                    });
                }
            }
        }
        // reversed, so popping visits them in name order
        stack.extend(subdirs.into_iter().rev());
    }
    out.ms = started.elapsed().as_millis() as u64;
    Ok(out)
}

/// A file's text, or `None` if it looks binary or cannot be read.
fn read_text(path: &Path) -> Option<String> {
    let mut f = fs::File::open(path).ok()?;
    let mut buf = Vec::new();
    f.by_ref().take(MAX_FILE_BYTES).read_to_end(&mut buf).ok()?;
    if buf[..buf.len().min(SNIFF)].contains(&0) {
        return None;
    }
    Some(String::from_utf8_lossy(&buf).into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-todo-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn markers_are_whole_words() {
        assert_eq!(
            find_marker("-- TODO: tune the parry window"),
            Some(("TODO", "tune the parry window".into()))
        );
        assert_eq!(
            find_marker("x = 1 // FIXME(ana) off by one"),
            Some(("FIXME", "(ana) off by one".into()))
        );
        assert_eq!(
            find_marker("/* TODO - clean up */"),
            Some(("TODO", "clean up".into()))
        );
        assert_eq!(
            find_marker("<!-- TODO add alt text -->"),
            Some(("TODO", "add alt text".into()))
        );
        assert_eq!(find_marker("TODO"), Some(("TODO", String::new())));
        assert_eq!(find_marker("MASTODON TODOS todo _TODO TODO_x"), None);
        assert_eq!(
            find_marker("MASTODON then TODO: real"),
            Some(("TODO", "real".into())),
            "a later whole word still counts"
        );
        let long = format!("-- TODO {}", "é".repeat(300));
        assert_eq!(
            find_marker(&long).unwrap().1.chars().count(),
            MAX_TEXT,
            "multi-byte text is cut on a character"
        );
    }

    #[test]
    fn finds_lines_in_order_and_skips_what_it_should() {
        let d = tmp("walk");
        fs::create_dir_all(d.join("src/Combat")).unwrap();
        fs::write(
            d.join("src/Combat/StateMachine.lua"),
            "local a\n-- TODO: parry\nlocal b\n-- FIXME: stagger reset\n",
        )
        .unwrap();
        fs::write(d.join("README.md"), "TODO write it\n").unwrap();
        for skip in [".git", "node_modules/x", "target/debug"] {
            fs::create_dir_all(d.join(skip)).unwrap();
            fs::write(d.join(skip).join("f.txt"), "TODO hidden\n").unwrap();
        }
        fs::write(
            d.join("icon.png"),
            [0x89u8, b'P', b'N', b'G', 0, 0, b'T', b'O', b'D', b'O'],
        )
        .unwrap();
        fs::write(d.join("big.log"), "TODO\n".repeat(200_000)).unwrap(); // 1 MB: over the per-file limit
        let s = scan(&d).unwrap();
        let got: Vec<(String, u32, &str)> = s
            .items
            .iter()
            .map(|i| (i.path.clone(), i.line, i.kind))
            .collect();
        assert_eq!(
            got,
            vec![
                ("README.md".into(), 1, "TODO"),
                ("src/Combat/StateMachine.lua".into(), 2, "TODO"),
                ("src/Combat/StateMachine.lua".into(), 4, "FIXME"),
            ]
        );
        assert_eq!(s.files, 2);
        assert_eq!(s.skipped, 2, "the picture and the big file");
        assert_eq!(s.stopped, "");
    }

    #[cfg(unix)]
    #[test]
    fn links_are_not_followed() {
        let base = tmp("links");
        let root = base.join("proj");
        fs::create_dir_all(&root).unwrap();
        fs::create_dir_all(base.join("outside")).unwrap();
        fs::write(base.join("outside/secret.txt"), "TODO outside\n").unwrap();
        std::os::unix::fs::symlink(base.join("outside"), root.join("dirlink")).unwrap();
        std::os::unix::fs::symlink(base.join("outside/secret.txt"), root.join("filelink.txt"))
            .unwrap();
        let s = scan(&root).unwrap();
        assert!(s.items.is_empty(), "{:?}", s.items);
        assert_eq!(s.files, 0);
    }

    #[test]
    fn the_file_and_result_limits() {
        let d = tmp("limits");
        for i in 0..(MAX_FILES + 5) {
            fs::write(d.join(format!("f{i:05}.txt")), "nothing\n").unwrap();
        }
        let s = scan(&d).unwrap();
        assert_eq!(s.files, MAX_FILES);
        assert_eq!(s.stopped, "files");

        let d = tmp("results");
        fs::write(d.join("many.lua"), "-- TODO x\n".repeat(MAX_RESULTS + 10)).unwrap();
        let s = scan(&d).unwrap();
        assert_eq!(s.items.len(), MAX_RESULTS);
        assert_eq!(s.stopped, "results");
        assert_eq!(s.items.last().unwrap().line, MAX_RESULTS as u32);
    }

    #[test]
    fn an_empty_or_missing_folder() {
        let d = tmp("empty");
        let s = scan(&d).unwrap();
        assert!(s.items.is_empty());
        assert_eq!(s.files, 0);
        assert!(scan(&d.join("gone")).unwrap().items.is_empty());
    }
}
