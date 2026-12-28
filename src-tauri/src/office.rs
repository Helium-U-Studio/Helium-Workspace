//! Office (3.7.3): the Word documents, PowerPoint decks and Excel workbooks that are kept in the Library and edited
//! inside Helium. The page has the editors; this file has the files.
//!
//! * A file is only opened when what is in it, unpacked, is of a sane size (a "zip bomb" is refused).
//! * A save goes to a temporary file, is flushed, and then takes the place of the old one; sealed
//!   when the workspace lock is on (`lockfiles::write`).
//! * A save says which contents it started from. If the file was changed by another program in the
//!   meantime nothing is written and the page asks what to keep.
//! * The first save of a file made elsewhere keeps the file as it came, beside it, as
//!   `original-<file>`: an ordinary file of the Library folder, so the lock and the backups cover it.

use serde_json::{json, Value};
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

/// The largest file, packed.
const MAX_FILE: u64 = 300 << 20;
/// The largest it may be once unpacked, and the most parts it may have.
const MAX_UNPACKED: u64 = 1 << 30;
const MAX_PARTS: usize = 20_000;
/// Characters of a hash (SHA-256 as hex), sent in front of the bytes of a file.
pub const PRINT_LEN: usize = 64;
pub(crate) const ORIGINAL: &str = "original-";
const EXT: [&str; 10] = [
    "docx", "dotx", "docm", "pptx", "potx", "pptm", "xlsx", "xltx", "xlsm", "xls",
];
/// The first bytes of every Office file of before 2007, and of one with a password.
const OLD: [u8; 4] = [0xD0, 0xCF, 0x11, 0xE0];
/// The largest .xls that is read (to make an .xlsx of it; it is never written).
const MAX_OLD: u64 = 60 << 20;
/// One save at a time: two at once could each find the contents they started from.
static SAVING: Mutex<()> = Mutex::new(());

fn print_of(b: &[u8]) -> String {
    aws_lc_rs::digest::digest(&aws_lc_rs::digest::SHA256, b)
        .as_ref()
        .iter()
        .map(|x| format!("{x:02x}"))
        .collect()
}

fn path_of(data: &Path, file: &str) -> Result<PathBuf, String> {
    let ext = file.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    if !EXT.contains(&ext.as_str()) {
        return Err("That is not a Word, PowerPoint or Excel file.".into());
    }
    crate::library::file_path(data, file)
}

fn is_old(file: &str) -> bool {
    file.to_ascii_lowercase().ends_with(".xls")
}

/// Says no to anything that is not a sound Office file of a sane size.
pub fn check(bytes: &[u8]) -> Result<(), String> {
    check_within(bytes, MAX_UNPACKED)
}
fn check_within(bytes: &[u8], most: u64) -> Result<(), String> {
    if bytes.starts_with(&OLD) {
        return Err("This file has a password, or is in the format used before 2007 (.doc, .ppt). Helium opens .docx, .pptx and .xlsx without a password.".into());
    }
    let broken = || "This file is damaged, or is not a Word, PowerPoint or Excel file.".to_string();
    let mut z = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|_| broken())?;
    if z.len() > MAX_PARTS {
        return Err("This file has too many parts to be opened safely.".into());
    }
    let (mut total, mut main) = (0u64, false);
    for i in 0..z.len() {
        let f = z.by_index_raw(i).map_err(|_| broken())?;
        total = total.saturating_add(f.size());
        main |= f.name().is_ok_and(|n| {
            matches!(
                n.as_ref(),
                "word/document.xml" | "ppt/presentation.xml" | "xl/workbook.xml"
            )
        });
    }
    if total > most {
        return Err(
            "This file is far larger inside than it should be, so Helium does not open it.".into(),
        );
    }
    if main {
        Ok(())
    } else {
        Err(broken())
    }
}

/// The hash of a file, then its bytes. `original`: the file as it came, before Helium changed it.
pub fn read(data: &Path, file: &str, original: bool) -> Result<Vec<u8>, String> {
    let mut path = path_of(data, file)?;
    if original {
        path.set_file_name(format!("{ORIGINAL}{file}"));
    }
    let size = crate::lockfiles::plain_len(&path).map_err(|e| {
        if e == crate::boxes::LOCKED {
            e
        } else {
            "The file is no longer in the Library folder.".to_string()
        }
    })?;
    if size > MAX_FILE {
        return Err(format!(
            "This file is {} MB. Helium opens up to {} MB.",
            size >> 20,
            MAX_FILE >> 20
        ));
    }
    let bytes = crate::lockfiles::read(&path)?;
    if is_old(file) {
        if !bytes.starts_with(&OLD) || size > MAX_OLD {
            return Err(
                "This file is damaged, or too large for an Excel file of before 2007.".into(),
            );
        }
    } else {
        check(&bytes)?;
    }
    let mut out = Vec::with_capacity(bytes.len() + PRINT_LEN);
    out.extend_from_slice(print_of(&bytes).as_bytes());
    out.extend_from_slice(&bytes);
    Ok(out)
}

/// Writes a file over the one it came from. `base` is the hash it was opened with ("" = whatever is
/// there); `keep` keeps the file as it is now, once, before it is changed for the first time.
/// Returns the new hash and size, or `Err("changed")` when another program wrote it meanwhile.
pub fn write(
    data: &Path,
    file: &str,
    base: &str,
    keep: bool,
    bytes: &[u8],
) -> Result<Value, String> {
    let path = path_of(data, file)?;
    if is_old(file) {
        return Err("An .xls file is not written. Its .xlsx is.".into());
    }
    check(bytes)?; // never let a failed save take the place of a good file
    let _one = SAVING.lock().map_err(|_| "busy")?;
    if path.exists() {
        let now = crate::lockfiles::read(&path)?;
        if !base.is_empty() && print_of(&now) != base {
            return Err("changed".into());
        }
        let old = path.with_file_name(format!("{ORIGINAL}{file}"));
        if keep && !old.exists() {
            crate::lockfiles::write_beside(&path, &old, &now)?;
        }
    } else if !base.is_empty() {
        return Err("gone".into());
    }
    crate::lockfiles::write(&path, bytes)
        .map_err(|e| format!("Could not save it (is the disk full?): {e}"))?;
    crate::library::index(data, file);
    Ok(json!({ "print": print_of(bytes), "size": bytes.len() }))
}

/// `{ print, size, original }` of a file, to notice a change from outside when Helium is looked at again.
pub fn look(data: &Path, file: &str) -> Result<Value, String> {
    let path = path_of(data, file)?;
    let bytes = crate::lockfiles::read(&path)?;
    let old = path.with_file_name(format!("{ORIGINAL}{file}"));
    Ok(json!({ "print": print_of(&bytes), "size": bytes.len(), "original": old.exists() }))
}

/// Takes the kept original away with the file it belongs to (library.rs).
pub fn forget(data: &Path, file: &str) {
    if let Ok(p) = crate::library::file_path(data, &format!("{ORIGINAL}{file}")) {
        let _ = fs::remove_file(p);
    }
}

/// The words of a deck, for the Library's search: the slides, then the notes, in order.
pub fn deck_text(r: impl Read + std::io::Seek, max: u64) -> Option<String> {
    let mut z = zip::ZipArchive::new(r).ok()?;
    let mut names: Vec<(u8, u32, String)> = z
        .file_names()
        .flatten()
        .filter_map(|n| {
            let (rank, rest) = match n.strip_prefix("ppt/slides/slide") {
                Some(r) => (0, r),
                None => (1, n.strip_prefix("ppt/notesSlides/notesSlide")?),
            };
            Some((
                rank,
                rest.strip_suffix(".xml")?.parse().ok()?,
                n.to_string(),
            ))
        })
        .collect();
    names.sort();
    let (mut out, mut left) = (String::new(), max);
    for (_, _, n) in names {
        let Ok(f) = z.by_name(&n) else { continue };
        let mut xml = String::new();
        if f.take(left).read_to_string(&mut xml).is_err() {
            continue;
        }
        left -= (xml.len() as u64).min(left);
        out.push_str(&xml.replace("</a:p>", " \n"));
        out.push('\n');
    }
    Some(out)
}

// ---- files handed to Helium ("Open with", or a file as an argument) ----
/// Waiting until the page asks: Helium may only just be starting.
static ARRIVED: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());
const ARRIVED_MAX: usize = 20;
/// Keeps the Word, PowerPoint and Excel files among `args`. True when there are any for the page to fetch.
pub fn arrive(args: impl IntoIterator<Item = PathBuf>) -> bool {
    let Ok(mut all) = ARRIVED.lock() else {
        return false;
    };
    for p in args {
        let ours = p
            .extension()
            .is_some_and(|x| EXT.contains(&x.to_string_lossy().to_ascii_lowercase().as_str()));
        if ours && p.is_file() && all.len() < ARRIVED_MAX && !all.contains(&p) {
            all.push(p);
        }
    }
    !all.is_empty()
}
/// Copies what arrived into the Library: `{ items, skipped }`, as any import. Each file is given once.
pub fn arrivals(data: &Path) -> Result<Value, String> {
    let all = std::mem::take(&mut *ARRIVED.lock().map_err(|_| "busy")?);
    crate::library::import(data, all)
}

// ---- the fonts of this computer ----
// A PDF holds the fonts it is written in, and the editor has to be handed them. Nothing is
// downloaded: only what is installed is used.
fn fonts() -> &'static fontdb::Database {
    static DB: OnceLock<fontdb::Database> = OnceLock::new();
    DB.get_or_init(|| {
        let mut db = fontdb::Database::new();
        db.load_system_fonts();
        db
    })
}
fn face(family: &str, bold: bool, italic: bool) -> Option<&'static fontdb::FaceInfo> {
    let db = fonts();
    let id = db.query(&fontdb::Query {
        families: &[fontdb::Family::Name(family)],
        weight: if bold {
            fontdb::Weight::BOLD
        } else {
            fontdb::Weight::NORMAL
        },
        stretch: fontdb::Stretch::Normal,
        style: if italic {
            fontdb::Style::Italic
        } else {
            fontdb::Style::Normal
        },
    })?;
    db.face(id)
}
/// Which of these fonts are not on this computer.
pub fn fonts_missing(names: &[String]) -> Vec<String> {
    names
        .iter()
        .take(200)
        .filter(|n| face(n, false, false).is_none())
        .cloned()
        .collect()
}
/// The bytes of one font (one face of a collection is taken out of it), or nothing if this
/// computer has no such face, or its maker does not allow it in a document.
pub fn font(family: &str, bold: bool, italic: bool) -> Vec<u8> {
    let Some(f) = face(family, bold, italic) else {
        return Vec::new();
    };
    if (f.weight.0 >= 600) != bold || (f.style != fontdb::Style::Normal) != italic {
        return Vec::new(); // only a near one: the editor slants or thickens the plain one instead
    }
    fonts()
        .with_face_data(f.id, |data, index| {
            let one = if data.starts_with(b"ttcf") {
                from_collection(data, index).unwrap_or_default()
            } else {
                data.to_vec()
            };
            if may_be_embedded(&one) {
                one
            } else {
                Vec::new()
            }
        })
        .unwrap_or_default()
}
/// What the maker of a font says in it (OS/2, fsType): 2 alone means "not in any document".
fn may_be_embedded(d: &[u8]) -> bool {
    let u16_at = |o: usize| Some(u16::from_be_bytes(d.get(o..o + 2)?.try_into().ok()?));
    let kind = || {
        let n = u16_at(4)? as usize;
        let rec = (0..n)
            .map(|i| 12 + 16 * i)
            .find(|r| d.get(*r..r + 4) == Some(b"OS/2"))?;
        let at = u32::from_be_bytes(d.get(rec + 8..rec + 12)?.try_into().ok()?) as usize;
        u16_at(at.checked_add(8)?)
    };
    !d.is_empty() && kind().is_none_or(|k| k & 0xF != 2)
}
/// One font of a .ttc as a file of its own: its table list, with the tables copied behind it.
fn from_collection(d: &[u8], index: u32) -> Option<Vec<u8>> {
    let u32_at = |o: usize| Some(u32::from_be_bytes(d.get(o..o + 4)?.try_into().ok()?));
    let at = u32_at(12 + 4 * index as usize)? as usize;
    let n = u16::from_be_bytes(d.get(at + 4..at + 6)?.try_into().ok()?) as usize;
    let mut out = d.get(at..at + 12 + 16 * n)?.to_vec();
    for i in 0..n {
        let rec = at + 12 + 16 * i;
        let (from, len) = (u32_at(rec + 8)? as usize, u32_at(rec + 12)? as usize);
        let to = u32::try_from(out.len()).ok()?;
        out[12 + 16 * i + 8..12 + 16 * i + 12].copy_from_slice(&to.to_be_bytes());
        out.extend_from_slice(d.get(from..from.checked_add(len)?)?);
        out.resize(out.len().next_multiple_of(4), 0);
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    struct Tmp(PathBuf);
    impl Tmp {
        fn new(n: &str) -> Tmp {
            let p = std::env::temp_dir().join(format!("helium-office-{n}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&p);
            fs::create_dir_all(p.join("library")).expect("dir");
            Tmp(p)
        }
    }
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn pack(parts: &[(&str, &str)]) -> Vec<u8> {
        let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (n, t) in parts {
            z.start_file(*n, zip::write::SimpleFileOptions::default())
                .expect("start");
            z.write_all(t.as_bytes()).expect("write");
        }
        z.finish().expect("finish").into_inner()
    }
    fn word(t: &str) -> Vec<u8> {
        pack(&[("word/document.xml", &format!("<w:p><w:t>{t}</w:t></w:p>"))])
    }

    #[test]
    fn a_save_keeps_the_original_once_and_refuses_what_another_program_changed() {
        let t = Tmp::new("save");
        let (d, f) = (&t.0, "1-Report.docx");
        fs::write(d.join("library").join(f), word("one")).expect("w");
        let got = read(d, f, false).expect("read");
        let print = String::from_utf8(got[..PRINT_LEN].to_vec()).expect("hex");
        assert_eq!(&got[PRINT_LEN..], word("one"));
        let two = write(d, f, &print, true, &word("two")).expect("save");
        let print2 = two["print"].as_str().expect("print").to_string();
        write(d, f, &print2, true, &word("three")).expect("save again");
        assert_eq!(
            &read(d, f, true).expect("original")[PRINT_LEN..],
            word("one")
        );
        assert_eq!(look(d, f).expect("look")["original"], true);
        fs::write(d.join("library").join(f), word("from Word")).expect("w");
        assert_eq!(
            write(d, f, &print2, true, &word("four")),
            Err("changed".into())
        );
        assert_eq!(
            &read(d, f, false).expect("read")[PRINT_LEN..],
            word("from Word")
        );
        write(d, f, "", true, &word("four")).expect("mine, whatever is there");
        crate::library::remove(d, f).expect("remove");
        assert!(
            fs::read_dir(d.join("library"))
                .expect("dir")
                .flatten()
                .all(|e| e.path().is_dir()),
            "the original goes with it"
        );
        assert_eq!(write(d, f, &print2, true, &word("x")), Err("gone".into()));
    }

    #[test]
    fn a_file_that_is_not_sound_is_never_opened_or_written() {
        let t = Tmp::new("bad");
        let (d, f) = (&t.0, "1-a.docx");
        fs::write(d.join("library").join(f), word("good")).expect("w");
        for bad in [
            b"".to_vec(),
            b"hello".to_vec(),
            pack(&[("x.txt", "y")]),
            word("z")[..40].to_vec(),
        ] {
            assert!(write(d, f, "", true, &bad).is_err());
        }
        assert_eq!(
            &read(d, f, false).expect("still there")[PRINT_LEN..],
            word("good")
        );
        assert!(check(&[0xD0, 0xCF, 0x11, 0xE0, 0, 0])
            .expect_err("old")
            .contains("password"));
        for name in [
            "../x.docx",
            "a/b.docx",
            ".x.docx",
            "calendar-data.json",
            "a.txt",
            "",
        ] {
            assert!(read(d, name, false).is_err(), "{name}");
        }
    }

    #[test]
    fn an_excel_file_is_kept_like_the_others_and_an_old_one_is_only_read() {
        let t = Tmp::new("xl");
        let d = &t.0;
        let book = |s: &str| {
            pack(&[
                ("xl/workbook.xml", s),
                (
                    "xl/sharedStrings.xml",
                    "<si><t>one</t></si><si><t>two</t></si>",
                ),
            ])
        };
        fs::write(d.join("library").join("1-b.xlsx"), book("<a/>")).expect("w");
        let got = read(d, "1-b.xlsx", false).expect("read");
        let print = String::from_utf8_lossy(&got[..PRINT_LEN]).into_owned();
        write(d, "1-b.xlsx", &print, true, &book("<b/>")).expect("save");
        assert_eq!(
            &read(d, "1-b.xlsx", true).expect("original")[PRINT_LEN..],
            book("<a/>")
        );
        let text = crate::library::extract_text(&d.join("library").join("1-b.xlsx")).expect("text");
        assert!(text.contains("one") && text.contains("two") && !text.contains("onetwo"));

        let old = [&OLD[..], b"rest"].concat();
        fs::write(d.join("library").join("2-c.xls"), &old).expect("w");
        assert_eq!(&read(d, "2-c.xls", false).expect("old")[PRINT_LEN..], old);
        assert!(write(d, "2-c.xls", "", true, &book("<b/>")).is_err());
        fs::write(d.join("library").join("3-c.xls"), b"<html>").expect("w");
        assert!(read(d, "3-c.xls", false).is_err());
    }

    #[test]
    fn a_file_far_larger_inside_than_out_is_refused() {
        // forty parts of a megabyte of zeros pack into about forty kilobytes
        let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let zeros = vec![0u8; 1 << 20];
        z.start_file(
            "word/document.xml",
            zip::write::SimpleFileOptions::default(),
        )
        .expect("s");
        for i in 0..40 {
            z.start_file(
                format!("x/{i}"),
                zip::write::SimpleFileOptions::default()
                    .compression_method(zip::CompressionMethod::Deflated),
            )
            .expect("s");
            z.write_all(&zeros).expect("w");
        }
        let b = z.finish().expect("f").into_inner();
        assert!(b.len() < 1 << 20 && check(&b).is_ok());
        assert!(check_within(&b, 39 << 20)
            .expect_err("bomb")
            .contains("far larger inside"));
    }

    #[test]
    fn a_file_handed_over_is_copied_in_once_and_nothing_else_is_taken() {
        let t = Tmp::new("arrive");
        let (doc, other) = (t.0.join("Mine.DOCX"), t.0.join("secret.txt"));
        fs::write(&doc, word("hello")).expect("w");
        fs::write(&other, b"x").expect("w");
        assert!(!arrive([
            other,
            t.0.join("gone.docx"),
            t.0.clone(),
            PathBuf::from("--hidden")
        ]));
        assert!(arrive([doc.clone()]) && arrive([doc]));
        let got = arrivals(&t.0).expect("in");
        assert_eq!(got["items"].as_array().map(Vec::len), Some(1));
        assert_eq!(got["items"][0]["name"], "Mine");
        assert_eq!(arrivals(&t.0).expect("again")["items"], json!([]));
    }

    #[test]
    fn the_words_of_a_deck_can_be_searched() {
        let b = pack(&[
            ("ppt/presentation.xml", ""),
            ("ppt/slides/slide10.xml", "<a:p><a:t>last</a:t></a:p>"),
            ("ppt/slides/slide2.xml", "<a:p><a:t>first</a:t></a:p>"),
            ("ppt/notesSlides/notesSlide1.xml", "<a:t>said</a:t>"),
        ]);
        let t = deck_text(Cursor::new(b), 1 << 20).expect("text");
        assert!(t.find("first") < t.find("last") && t.find("last") < t.find("said"));
    }

    #[test]
    fn a_font_that_is_not_here_is_named_and_one_from_a_collection_stands_alone() {
        let none = "No Such Font 3.7.3".to_string();
        assert_eq!(
            fonts_missing(std::slice::from_ref(&none)),
            vec![none.clone()]
        );
        assert!(font(&none, false, false).is_empty());
        // a collection of one made by hand: header, one directory, one table
        let mut c = b"ttcf\0\x01\0\0\0\0\0\x01\0\0\0\x10".to_vec();
        c.extend_from_slice(b"\0\x01\0\0\0\x01\0\0\0\0\0\0cmap\0\0\0\0\0\0\0\x2c\0\0\0\x03abc");
        let one = from_collection(&c, 0).expect("one");
        assert_eq!(&one[one.len() - 4..], b"abc\0");
        assert_eq!(
            u32::from_be_bytes(one[20..24].try_into().expect("4")) as usize,
            28
        );
        assert!(from_collection(&c[..30], 0).is_none());
        let mut os2 = b"\0\x01\0\0\0\x01\0\0\0\0\0\0OS/2\0\0\0\0\0\0\0\x1c\0\0\0\x0a".to_vec();
        os2.extend_from_slice(&[0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
        assert!(!may_be_embedded(&os2));
        *os2.last_mut().expect("last") = 8;
        assert!(may_be_embedded(&os2) && !may_be_embedded(b""));
    }
}
