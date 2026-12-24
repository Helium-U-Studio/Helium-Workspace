//! 3.5.0: files saved from a web page into the person's Downloads folder.
//!
//! Until 3.4.2 a tab saved only what belongs in the Library (PDF, EPUB, text). Now any file is
//! saved, as in a browser, with the care a browser takes: the name a site sends is cleaned, nothing
//! is ever overwritten or opened, a program is saved only after the person said yes, and a site
//! cannot fill the folder with files. Pure rules here; the events are in watch.rs and reader.rs.

use std::{
    collections::VecDeque,
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

/// The longest name kept, in characters: long names keep their end, which holds the kind.
const NAME_MAX: usize = 120;
/// How many files one page may start in `FLOOD_TIME` before it is stopped.
const FLOOD_MAX: usize = 12;
const FLOOD_TIME: Duration = Duration::from_secs(60);
/// A yes to a program holds this long, for that file only.
const YES_TIME: Duration = Duration::from_secs(120);
/// "name (1)" to "name (999)"
const COPIES_MAX: u32 = 999;

/// Kinds that can run code when they are opened, on Windows, macOS or Linux.
const PROGRAMS: [&str; 57] = [
    "exe",
    "msi",
    "msix",
    "msixbundle",
    "appx",
    "appxbundle",
    "appinstaller",
    "bat",
    "cmd",
    "com",
    "scr",
    "pif",
    "cpl",
    "ps1",
    "psm1",
    "vbs",
    "vbe",
    "js",
    "jse",
    "wsf",
    "wsh",
    "hta",
    "msc",
    "reg",
    "lnk",
    "url",
    "scf",
    "inf",
    "jar",
    "jnlp",
    "gadget",
    "application",
    "dll",
    "sys",
    "iso",
    "img",
    "vhd",
    "vhdx",
    "chm",
    "xll",
    "xlam",
    "docm",
    "xlsm",
    "pptm",
    "dmg",
    "pkg",
    "mpkg",
    "command",
    "app",
    "deb",
    "rpm",
    "run",
    "sh",
    "appimage",
    "apk",
    "desktop",
    "ade",
];

/// The kind of a file: what follows its last dot, in small letters.
fn kind(name: &str) -> String {
    Path::new(name)
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

/// Can this file run code when it is opened? Then the person is asked first.
pub fn is_program(name: &str) -> bool {
    PROGRAMS.contains(&kind(name).as_str())
}

/// A name that is safe to write in a folder on every system: no folders, no control or
/// direction-changing characters (which can make "exe.jpg" of "gpj.exe"), no name Windows keeps
/// for itself, no dot or space at its ends.
pub fn safe_name(name: &str) -> String {
    let last = name.rsplit(['/', '\\']).next().unwrap_or_default();
    let clean: String = last
        .chars()
        .filter(|c| !c.is_control() && !matches!(*c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{feff}'))
        .map(|c| if "<>:\"|?*".contains(c) { '_' } else { c })
        .collect();
    let clean = clean.trim_matches(|c: char| c == '.' || c.is_whitespace());
    let skip = clean.chars().count().saturating_sub(NAME_MAX);
    let clean: String = clean.chars().skip(skip).collect();
    let clean = clean.trim_start_matches(|c: char| c == '.' || c.is_whitespace());
    if clean.is_empty() {
        return "download".into();
    }
    let stem = clean
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end()
        .to_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.ends_with(|c: char| c.is_ascii_digit()));
    if reserved {
        format!("_{clean}")
    } else {
        clean.to_string()
    }
}

/// `name` in `dir`, or "name (1).ext" and so on: a file that is there is never written over.
pub fn free_path(dir: &Path, name: &str) -> Option<PathBuf> {
    let first = dir.join(name);
    if !first.exists() {
        return Some(first);
    }
    let p = Path::new(name);
    let stem = p
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    let ext = p
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    (1..=COPIES_MAX)
        .map(|i| dir.join(format!("{stem} ({i}){ext}")))
        .find(|p| !p.exists())
}

/// What may be saved without asking: programs only after a yes, and no floods. One for the app,
/// behind a lock (`watch::GATE`); both lists stay short by themselves.
#[derive(Default)]
pub struct Gate {
    started: VecDeque<(String, Instant)>,
    yes: Vec<(String, String, Instant)>,
}

/// The answer to a page that wants to save a file.
#[derive(Debug, PartialEq, Eq)]
pub enum Verdict {
    Save,
    /// a program: ask the person
    Ask,
    /// too many files in a short time
    Flood,
}

impl Gate {
    pub const fn new() -> Self {
        Self {
            started: VecDeque::new(),
            yes: Vec::new(),
        }
    }
    /// The person said yes to this file: its address, or its name when a page makes the address
    /// anew each time (`blob:`).
    pub fn allow(&mut self, url: &str, name: &str, now: Instant) {
        self.yes.retain(|y| now.duration_since(y.2) < YES_TIME);
        self.yes.push((url.into(), name.into(), now));
    }
    /// `site`: who asks, so that one page cannot use up another's share.
    pub fn check(&mut self, site: &str, url: &str, name: &str, now: Instant) -> Verdict {
        while self
            .started
            .front()
            .is_some_and(|s| now.duration_since(s.1) >= FLOOD_TIME)
        {
            self.started.pop_front();
        }
        if is_program(name) {
            let at = self
                .yes
                .iter()
                .position(|y| now.duration_since(y.2) < YES_TIME && (y.0 == url || y.1 == name));
            match at {
                Some(i) => {
                    self.yes.swap_remove(i);
                    return Verdict::Save;
                }
                None => return Verdict::Ask,
            }
        }
        if self.started.iter().filter(|s| s.0 == site).count() >= FLOOD_MAX {
            return Verdict::Flood;
        }
        self.started.push_back((site.into(), now));
        Verdict::Save
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_from_a_site_are_made_safe() {
        for (bad, good) in [
            ("report.csv", "report.csv"),
            ("../../etc/passwd", "passwd"),
            ("C:\\Windows\\x.dll", "x.dll"),
            ("a<b>:c?.txt", "a_b__c_.txt"),
            ("photo\u{202e}gpj.exe", "photogpj.exe"),
            ("CON", "_CON"),
            ("con.txt", "_con.txt"),
            ("LPT1.log", "_LPT1.log"),
            ("console.log", "console.log"),
            ("...", "download"),
            ("", "download"),
            (" .hidden. ", "hidden"),
            ("a\n\0b.zip", "ab.zip"),
            ("Größe 学.xlsx", "Größe 学.xlsx"),
        ] {
            assert_eq!(safe_name(bad), good, "{bad:?}");
        }
        let long = safe_name(&format!("{}.tar.gz", "x".repeat(500)));
        assert!(long.ends_with(".tar.gz") && long.chars().count() == NAME_MAX);
        assert_eq!(
            safe_name(&safe_name("..\\. a?.exe .")),
            safe_name("..\\. a?.exe ."),
            "safe stays safe"
        );
    }

    #[test]
    fn programs_are_known_by_their_last_ending() {
        for p in [
            "setup.exe",
            "SETUP.EXE",
            "photo.jpg.scr",
            "a.ps1",
            "x.lnk",
            "mac.dmg",
            "book.xlsm",
        ] {
            assert!(is_program(p), "{p}");
        }
        for f in [
            "a.zip",
            "a.exe.zip",
            "data.csv",
            "plate.xlsx",
            "exe",
            "film.mp4",
            "seq.fasta",
        ] {
            assert!(!is_program(f), "{f}");
        }
    }

    #[test]
    fn a_file_that_is_there_is_kept() {
        let dir = std::env::temp_dir().join(format!("helium-save-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(free_path(&dir, "a.csv").unwrap(), dir.join("a.csv"));
        std::fs::write(dir.join("a.csv"), "1").unwrap();
        std::fs::write(dir.join("a (1).csv"), "2").unwrap();
        assert_eq!(free_path(&dir, "a.csv").unwrap(), dir.join("a (2).csv"));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn programs_need_a_yes_each_time_and_floods_stop() {
        let (mut g, t) = (Gate::new(), Instant::now());
        assert_eq!(g.check("a", "https://x/s.exe", "s.exe", t), Verdict::Ask);
        g.allow("https://x/s.exe", "s.exe", t);
        assert_eq!(
            g.check("a", "https://x/other.exe", "other.exe", t),
            Verdict::Ask,
            "a yes is for one file"
        );
        assert_eq!(
            g.check("a", "blob:new", "s.exe", t),
            Verdict::Save,
            "a page can make the address anew"
        );
        assert_eq!(
            g.check("a", "https://x/s.exe", "s.exe", t),
            Verdict::Ask,
            "and it is used up"
        );
        g.allow("https://x/s.exe", "s.exe", t);
        assert_eq!(
            g.check("a", "https://x/s.exe", "s.exe", t + YES_TIME),
            Verdict::Ask,
            "a yes does not wait for ever"
        );
        for i in 0..FLOOD_MAX {
            assert_eq!(
                g.check("a", &format!("https://x/{i}"), "f.zip", t),
                Verdict::Save
            );
        }
        assert_eq!(g.check("a", "https://x/more", "f.zip", t), Verdict::Flood);
        assert_eq!(
            g.check("b", "https://y/1", "f.zip", t),
            Verdict::Save,
            "another page has its own share"
        );
        assert_eq!(
            g.check("a", "https://x/later", "f.zip", t + FLOOD_TIME),
            Verdict::Save
        );
    }
}
