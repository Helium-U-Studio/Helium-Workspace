//! 3.1: the pictures of Projects › Documentation (page banners and pictures inside pages).
//!
//! They live in `<data>/doc-media/`, not in `media/`: every version up to 3.0 empties `media/` of
//! files it does not know at start-up, even when the data file is from a newer version, so an
//! older copy of Helium opened once would have deleted them (decision 043).
//!
//! A picture no page uses is not deleted at once. At start-up it is moved to `doc-media/.unused/`,
//! comes back if a page needs it again (a restored backup, for example), and is deleted after
//! `KEEP_UNUSED_DAYS`. That is what keeps the folder from growing without limit.
//!
//! Files are sealed by the workspace lock like the other folders (lockfiles.rs). Nothing here
//! keeps state: every call works on the folder it is given, on the caller's worker thread.

use crate::lockfiles;
use std::{
    collections::HashSet,
    fs::{self, File},
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

pub const FOLDER: &str = "doc-media";
pub const UNUSED: &str = ".unused";
/// Largest picture taken. The page shrinks bigger ones before sending them.
pub const MAX_BYTES: usize = 25 * 1024 * 1024;
/// Longer than the 14 daily backups kept by default, so restoring one finds its pictures.
const KEEP_UNUSED_DAYS: u64 = 60;
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

/// The file ending for a picture, from its first bytes; `None` when it is not a PNG, JPEG, GIF
/// or WebP. The name it came with is not trusted.
fn kind_of(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("png")
    } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        Some("jpg")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("gif")
    } else if bytes.len() > 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        Some("webp")
    } else {
        None
    }
}

/// Whether `name` is one this module makes: digits, a dot and a picture ending. Anything else is
/// refused, so a name from the page can never point outside the folder.
pub fn name_ok(name: &str) -> bool {
    let Some((stem, ext)) = name.split_once('.') else {
        return false;
    };
    (1..=20).contains(&stem.len())
        && stem.bytes().all(|b| b.is_ascii_digit())
        && matches!(ext, "png" | "jpg" | "gif" | "webp")
}

/// Keeps one picture and returns its file name. `stamp` must be new for every call.
///
/// # Errors
/// A plain sentence when the bytes are not a picture, are too big, or cannot be written.
pub fn save(data: &Path, stamp: u128, bytes: &[u8]) -> Result<String, String> {
    if bytes.len() > MAX_BYTES {
        return Err("That picture is over 25 MB. Use a smaller one.".into());
    }
    let ext = kind_of(bytes).ok_or("That is not a PNG, JPEG, GIF or WebP picture.")?;
    let dir = data.join(FOLDER);
    fs::create_dir_all(&dir).map_err(|e| format!("Could not make the pictures folder: {e}"))?;
    let name = format!("{stamp}.{ext}");
    lockfiles::write(&dir.join(&name), bytes)?;
    Ok(name)
}

fn names_in(dir: &Path) -> Vec<(String, PathBuf)> {
    let Ok(rd) = fs::read_dir(dir) else {
        return Vec::new();
    };
    rd.flatten()
        .filter(|e| e.path().is_file())
        .map(|e| (e.file_name().to_string_lossy().to_string(), e.path()))
        .filter(|(n, _)| name_ok(n))
        .collect()
}

/// What a tidy did, in files.
#[derive(Debug, Default, PartialEq)]
pub struct Tidied {
    pub set_aside: u32,
    pub brought_back: u32,
    pub deleted: u32,
}

/// Sets aside pictures not in `keep`, brings back ones that are, and deletes those set aside more
/// than `KEEP_UNUSED_DAYS` before `now`. Only touches names `name_ok` accepts. A file that cannot
/// be moved is left where it is and tried again at the next start.
pub fn tidy(data: &Path, keep: &[String], now: SystemTime) -> Tidied {
    let keep: HashSet<&str> = keep.iter().map(String::as_str).collect();
    let dir = data.join(FOLDER);
    let unused = dir.join(UNUSED);
    let mut done = Tidied::default();
    for (name, path) in names_in(&unused) {
        if keep.contains(name.as_str()) {
            let home = dir.join(&name);
            if !home.exists() && fs::rename(&path, &home).is_ok() {
                done.brought_back += 1;
            }
            continue;
        }
        let since = fs::metadata(&path)
            .and_then(|m| m.modified())
            .unwrap_or(UNIX_EPOCH);
        // a clock set back makes the time negative: then it is kept
        let old = now
            .duration_since(since)
            .is_ok_and(|age| age > DAY * KEEP_UNUSED_DAYS as u32);
        if old && fs::remove_file(&path).is_ok() {
            done.deleted += 1;
        }
    }
    for (name, path) in names_in(&dir) {
        // the page does not know the files of what is locked (boxes.rs)
        if keep.contains(name.as_str())
            || lockfiles::box_of(&path).is_some()
            || fs::create_dir_all(&unused).is_err()
        {
            continue;
        }
        // the clock for the 60 days starts now, not when the picture was added; set before the
        // move, so a failure can never leave an old date on a file just set aside
        let dated = File::options()
            .write(true)
            .open(&path)
            .and_then(|f| f.set_modified(now));
        if dated.is_ok() && fs::rename(&path, unused.join(&name)).is_ok() {
            done.set_aside += 1;
        }
    }
    done
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Temp(PathBuf);
    impl Temp {
        fn new(name: &str) -> Temp {
            let d =
                std::env::temp_dir().join(format!("helium-docmedia-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&d);
            fs::create_dir_all(&d).expect("temp folder");
            Temp(d)
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    const PNG: &[u8] = b"\x89PNG\r\n\x1a\nrest";
    fn at(days: u64) -> SystemTime {
        UNIX_EPOCH + DAY * (20_000 + days) as u32
    }
    fn has(d: &Temp, name: &str) -> bool {
        d.0.join(FOLDER).join(name).is_file()
    }

    #[test]
    fn pictures_are_known_by_their_bytes_not_their_name() {
        let d = Temp::new("kinds");
        assert_eq!(save(&d.0, 1, PNG).as_deref(), Ok("1.png"));
        assert_eq!(
            save(&d.0, 2, &[0xff, 0xd8, 0xff, 0xe0]).as_deref(),
            Ok("2.jpg")
        );
        assert_eq!(save(&d.0, 3, b"GIF89a..").as_deref(), Ok("3.gif"));
        assert_eq!(
            save(&d.0, 4, b"RIFF\0\0\0\0WEBPVP8 ").as_deref(),
            Ok("4.webp")
        );
        for bad in [&b"<svg onload=x>"[..], b"", b"RIFF", b"MZ\x90"] {
            assert!(save(&d.0, 5, bad).is_err());
        }
        assert!(save(&d.0, 6, &vec![0; MAX_BYTES + 1]).is_err());
        assert_eq!(fs::read(d.0.join(FOLDER).join("1.png")).expect("read"), PNG);
    }

    #[test]
    fn only_names_made_here_are_accepted() {
        for ok in ["1.png", "1797882030602.webp"] {
            assert!(name_ok(ok), "{ok}");
        }
        for bad in [
            "",
            ".png",
            "1",
            "1.svg",
            "../1.png",
            "1.png/..",
            "a.png",
            "1.png.exe",
            "..\\1.png",
            "123456789012345678901.png",
        ] {
            assert!(!name_ok(bad), "{bad}");
        }
    }

    #[test]
    fn unused_pictures_are_set_aside_come_back_and_go_after_sixty_days() {
        let d = Temp::new("tidy");
        for n in 1..=3 {
            save(&d.0, n, PNG).expect("save");
        }
        let keep = |names: &[&str]| names.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let t = tidy(&d.0, &keep(&["1.png"]), at(0));
        assert_eq!(
            t,
            Tidied {
                set_aside: 2,
                ..Default::default()
            }
        );
        assert!(has(&d, "1.png") && !has(&d, "2.png") && has(&d, ".unused/2.png"));
        // a restored backup needs 2 again
        let t = tidy(&d.0, &keep(&["1.png", "2.png"]), at(30));
        assert_eq!(
            t,
            Tidied {
                brought_back: 1,
                ..Default::default()
            }
        );
        assert!(has(&d, "2.png"));
        // sixty days: kept on the day, gone after it
        assert_eq!(
            tidy(&d.0, &keep(&["1.png", "2.png"]), at(60)),
            Tidied::default()
        );
        assert!(has(&d, ".unused/3.png"));
        let t = tidy(&d.0, &keep(&["1.png", "2.png"]), at(61));
        assert_eq!(
            t,
            Tidied {
                deleted: 1,
                ..Default::default()
            }
        );
        // running it again changes nothing
        assert_eq!(
            tidy(&d.0, &keep(&["1.png", "2.png"]), at(61)),
            Tidied::default()
        );
    }

    #[test]
    fn a_clock_set_back_and_strange_files_delete_nothing() {
        let d = Temp::new("clock");
        save(&d.0, 7, PNG).expect("save");
        tidy(&d.0, &[], at(100));
        fs::write(d.0.join(FOLDER).join("notes.txt"), "mine").expect("write");
        assert_eq!(tidy(&d.0, &[], at(0)), Tidied::default());
        assert!(has(&d, ".unused/7.png") && has(&d, "notes.txt"));
        assert_eq!(tidy(&d.0.join("missing"), &[], at(0)), Tidied::default());
    }

    /// Why the folder is not `media/`: this is what 3.0.1's `media_prune` does at every start,
    /// also with a data file from a newer version, given the list it can build (no pages in it).
    #[test]
    fn an_older_helium_cannot_delete_page_pictures() {
        let d = Temp::new("older");
        let picture = save(&d.0, 9, PNG).expect("save");
        fs::create_dir_all(d.0.join("media")).expect("media");
        fs::write(d.0.join("media").join(&picture), PNG).expect("write");
        let keep_in_3_0: Vec<String> = Vec::new();
        for e in fs::read_dir(d.0.join("media")).expect("read").flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if !keep_in_3_0.contains(&name) && e.path().is_file() {
                fs::remove_file(e.path()).expect("remove");
            }
        }
        assert!(
            !d.0.join("media").join(&picture).exists(),
            "in media/ it would be gone"
        );
        assert!(has(&d, &picture), "in doc-media/ it is untouched");
    }
}
