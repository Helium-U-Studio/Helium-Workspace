//! The Library: any file can be kept here. Files live in <data>/library, and for the kinds that
//! hold readable text a plain-text copy is kept in <data>/library/.text so search works offline.

use serde_json::{json, Value};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
};

const TEXT_EXT: &[&str] = &[
    "txt", "md", "markdown", "text", "log", "rtf", "tex", "bib", "ris", "nfo", "srt", "vtt", "csv",
    "tsv", "json", "xml", "yaml", "yml", "toml", "ini", "fasta", "fa", "fna", "faa", "ffn", "frn",
    "fas", "fastq", "fq", "gb", "gbk", "genbank", "embl", "gff", "gff3", "gtf", "vcf", "bed",
    "sam", "pdb", "nwk", "aln", "phy", "html", "htm", "xhtml", "lua", "luau", "py", "js", "ts",
    "rs", "c", "h", "cpp", "java", "cs", "sh", "bat", "ps1", "sql", "r", "css",
];
const MAX_TEXT: u64 = 12 * 1024 * 1024;

pub fn dir(data: &Path) -> PathBuf {
    data.join("library")
}
fn text_dir(data: &Path) -> PathBuf {
    dir(data).join(".text")
}
fn ext_of(p: &Path) -> String {
    p.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase()
}
fn stamp() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}
fn clean_name(name: &str) -> String {
    let s: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " ._()-".contains(c) {
                c
            } else {
                ' '
            }
        })
        .collect();
    // 3.0.1 test 4: no ".." anywhere and no leading dot, or file_path() refuses the stored name
    // and the file could never be opened again ("report..final.pdf" was enough)
    let mut s = s.trim().to_string();
    while s.contains("..") {
        s = s.replace("..", ".");
    }
    let s = s.trim_start_matches('.').trim().to_string();
    if s.is_empty() {
        "file".into()
    } else {
        s
    }
}
/// A stored file name must be a plain name inside the library folder
pub fn file_path(data: &Path, file: &str) -> Result<PathBuf, String> {
    if file.is_empty() || file.starts_with('.') || file.contains(['/', '\\']) || file.contains("..")
    {
        return Err("bad file name".into());
    }
    Ok(dir(data).join(file))
}

fn describe(file: &str, original: &Path, size: u64) -> Value {
    json!({
        "file": file,
        "name": original.file_stem().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
        "ext": ext_of(original),
        "size": size,
    })
}

fn strip_tags(html: &str) -> String {
    let mut out = String::with_capacity(html.len() / 2);
    let (mut in_tag, mut skip_until): (bool, Option<&str>) = (false, None);
    let lower = html.to_ascii_lowercase();
    let b = html.as_bytes();
    let mut i = 0;
    while i < b.len() {
        if let Some(end) = skip_until {
            match lower[i..].find(end) {
                Some(p) => {
                    i += p + end.len();
                    skip_until = None;
                }
                None => break,
            }
            continue;
        }
        if b[i] == b'<' {
            if lower[i..].starts_with("<script") {
                skip_until = Some("</script>");
                continue;
            }
            if lower[i..].starts_with("<style") {
                skip_until = Some("</style>");
                continue;
            }
            let block = [
                "<p", "</p", "<br", "<div", "</div", "<h", "</h", "<li", "</tr", "</w:p",
            ]
            .iter()
            .any(|t| lower[i..].starts_with(t));
            if block && !out.ends_with('\n') {
                out.push('\n');
            }
            in_tag = true;
        } else if b[i] == b'>' && in_tag {
            in_tag = false;
        } else if !in_tag {
            // copy one whole character
            let ch_len = html[i..].chars().next().map(|c| c.len_utf8()).unwrap_or(1);
            out.push_str(&html[i..i + ch_len]);
            i += ch_len;
            continue;
        }
        i += 1;
    }
    out.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
}

fn zip_entry(path: &Path, name: &str, max: u64) -> Option<String> {
    // sealed under the workspace lock or plain: the reader opens either (lockfiles.rs)
    let mut z = zip::ZipArchive::new(crate::lockfiles::Reader::open(path).ok()?).ok()?;
    let mut f = z.by_name(name).ok()?;
    let mut s = String::new();
    (&mut f).take(max).read_to_string(&mut s).ok()?;
    Some(s)
}
/// value of attr="…" inside one tag's text
fn attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let key = format!("{name}=\"");
    let i = tag.find(&key)? + key.len();
    let j = tag[i..].find('"')? + i;
    Some(&tag[i..j])
}
/// every <name …> opening tag in an XML text
fn tags<'a>(xml: &'a str, name: &str) -> Vec<&'a str> {
    let mut out = Vec::new();
    let open = format!("<{name}");
    let mut i = 0;
    while let Some(p) = xml[i..].find(&open) {
        let s = i + p;
        let after = xml.as_bytes().get(s + open.len()).copied().unwrap_or(b' ');
        let Some(e) = xml[s..].find('>') else { break };
        if after == b' '
            || after == b'\n'
            || after == b'\r'
            || after == b'\t'
            || after == b'/'
            || after == b'>'
        {
            out.push(&xml[s..s + e + 1]);
        }
        i = s + e + 1;
    }
    out
}
/// EPUB chapters in reading order: (title guess, xhtml)
pub fn epub_chapters(path: &Path) -> Result<Vec<(String, String)>, String> {
    let container = zip_entry(path, "META-INF/container.xml", 1 << 20).ok_or("not an EPUB")?;
    let opf_path = tags(&container, "rootfile")
        .first()
        .and_then(|t| attr(t, "full-path"))
        .ok_or("EPUB has no contents list")?
        .to_string();
    let opf = zip_entry(path, &opf_path, 8 << 20).ok_or("EPUB contents list missing")?;
    let base = opf_path
        .rsplit_once('/')
        .map(|(d, _)| format!("{d}/"))
        .unwrap_or_default();
    let items: Vec<(String, String)> = tags(&opf, "item")
        .iter()
        .chain(tags(&opf, "opf:item").iter())
        .filter_map(|t| Some((attr(t, "id")?.to_string(), attr(t, "href")?.to_string())))
        .collect();
    let mut out = Vec::new();
    for r in tags(&opf, "itemref")
        .iter()
        .chain(tags(&opf, "opf:itemref").iter())
    {
        let Some(id) = attr(r, "idref") else { continue };
        let Some((_, href)) = items.iter().find(|(i, _)| i == id) else {
            continue;
        };
        let href = href.split('#').next().unwrap_or(href).replace("%20", " ");
        let Some(x) = zip_entry(path, &format!("{base}{href}"), 6 << 20) else {
            continue;
        };
        let body = match (x.find("<body"), x.rfind("</body>")) {
            (Some(a), Some(b)) if b > a => x[a..b]
                .split_once('>')
                .map(|(_, r)| r.to_string())
                .unwrap_or_default(),
            _ => x,
        };
        let title = ["h1", "h2", "title"]
            .iter()
            .find_map(|h| {
                let t = tags(&body, h).first().copied()?;
                let s = body.find(t)? + t.len();
                let e = body[s..].find("</")? + s;
                let v = strip_tags(&body[s..e]).trim().to_string();
                (!v.is_empty()).then_some(v)
            })
            .unwrap_or_default();
        out.push((title, body));
        if out.len() >= 600 {
            break;
        }
    }
    if out.is_empty() {
        Err("this EPUB has no readable chapters".into())
    } else {
        Ok(out)
    }
}

/// A Word document without the instructions of its fields: they are not words anyone reads (a
/// citation carries all that is known about its source there).
fn without_codes(xml: &str) -> String {
    let (mut out, mut rest) = (String::with_capacity(xml.len()), xml);
    while let Some(a) = rest.find("<w:instrText") {
        out.push_str(&rest[..a]);
        match rest[a..].find("</w:instrText>") {
            Some(b) => rest = &rest[a + b + "</w:instrText>".len()..],
            None => return out,
        }
    }
    out + rest
}

/// The readable text of a file, if it's a kind that has any
pub fn extract_text(path: &Path) -> Option<String> {
    let ext = ext_of(path);
    let size = crate::lockfiles::plain_len(path).ok()?;
    if matches!(ext.as_str(), "docx" | "dotx" | "docm") {
        return zip_entry(path, "word/document.xml", 64 << 20)
            .map(|x| strip_tags(&without_codes(&x)));
    }
    if matches!(ext.as_str(), "pptx" | "potx" | "pptm") {
        let r = crate::lockfiles::Reader::open(path).ok()?;
        return crate::office::deck_text(r, 64 << 20).map(|x| strip_tags(&x));
    }
    if matches!(ext.as_str(), "xlsx" | "xltx" | "xlsm") {
        // the texts of all sheets are kept in one place; numbers are not searched
        return zip_entry(path, "xl/sharedStrings.xml", 64 << 20)
            .map(|x| strip_tags(&x.replace("</si>", "</si>\n")));
    }
    if ext == "epub" {
        let ch = epub_chapters(path).ok()?;
        return Some(
            ch.iter()
                .map(|(_, h)| strip_tags(h))
                .collect::<Vec<_>>()
                .join("\n\n"),
        );
    }
    if !TEXT_EXT.contains(&ext.as_str()) {
        return None;
    }
    let mut buf = Vec::new();
    crate::lockfiles::Reader::open(path)
        .ok()?
        .take(MAX_TEXT.min(size))
        .read_to_end(&mut buf)
        .ok()?;
    let s = String::from_utf8_lossy(&buf).into_owned();
    Some(if matches!(ext.as_str(), "html" | "htm" | "xhtml") {
        strip_tags(&s)
    } else {
        s
    })
}

/// Removes what is kept beside a Library file for the search. For a file that gets a lock of its own.
pub fn forget_copies(data: &Path, file: &str) {
    let _ = fs::remove_file(text_dir(data).join(format!("{file}.txt")));
}

pub fn index(data: &Path, file: &str) {
    let Ok(p) = file_path(data, file) else { return };
    if crate::lockfiles::box_of(&p).is_some() {
        return; // it has a lock of its own: its words are never kept beside it
    }
    if let Some(t) = extract_text(&p) {
        let _ = fs::create_dir_all(text_dir(data));
        // sealed when the workspace lock is on (lock.rs)
        let _ = crate::lock::write_maybe_sealed(
            &text_dir(data).join(format!("{file}.txt")),
            t.as_bytes(),
        );
    }
}

/// Copies files into the library; returns [{file, name, ext, size}]
pub fn import(data: &Path, paths: Vec<PathBuf>) -> Result<Value, String> {
    fs::create_dir_all(dir(data)).map_err(|e| e.to_string())?;
    let (mut out, mut skipped) = (Vec::new(), 0);
    for (i, p) in paths.into_iter().enumerate() {
        let Ok(meta) = fs::metadata(&p) else {
            skipped += 1;
            continue;
        };
        if !meta.is_file() {
            skipped += 1;
            continue;
        }
        let file = format!(
            "{}-{}",
            stamp() + i as u128,
            clean_name(
                &p.file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default()
            )
        );
        // sealed while it is copied when the workspace lock is on (lockfiles.rs)
        if crate::lockfiles::copy_in(&p, &dir(data).join(&file)).is_ok() {
            index(data, &file);
            out.push(describe(&file, &p, meta.len()));
        } else {
            skipped += 1;
        }
    }
    Ok(json!({ "items": out, "skipped": skipped }))
}

/// Keeps the text the page read out of a PDF (with pdf.js) beside the file, where the search
/// index reads Library text from; PDFs have no text extractor on this side.
pub fn set_text(data: &Path, file: &str, text: &str) -> Result<(), String> {
    let p = file_path(data, file)?;
    if ext_of(&p) != "pdf" {
        return Err("Only a PDF's text is kept this way.".into());
    }
    if crate::lockfiles::box_of(&p).is_some() {
        return Ok(()); // it has a lock of its own: its words are never kept beside it
    }
    let mut t: String = text
        .chars()
        .filter(|c| !c.is_control() || c.is_whitespace())
        .collect();
    if t.len() > MAX_TEXT as usize {
        let mut cut = MAX_TEXT as usize;
        while !t.is_char_boundary(cut) {
            cut -= 1;
        }
        t.truncate(cut);
    }
    fs::create_dir_all(text_dir(data)).map_err(|e| e.to_string())?;
    crate::lock::write_maybe_sealed(&text_dir(data).join(format!("{file}.txt")), t.as_bytes())
}

pub fn save_bytes(data: &Path, name: &str, bytes: &[u8]) -> Result<Value, String> {
    fs::create_dir_all(dir(data)).map_err(|e| e.to_string())?;
    let file = format!("{}-{}", stamp(), clean_name(name));
    crate::lockfiles::write(&dir(data).join(&file), bytes)?;
    index(data, &file);
    Ok(describe(&file, Path::new(name), bytes.len() as u64))
}

// ---- 3.0.1 test 4: a dropped file saved in parts ----
// A file dropped on the page arrives as bytes (the web view gives no path). A big one is sent in
// parts and appended to <data>/library/.incoming/<token>.part, so neither side ever holds the
// whole file; when the last part is in, it is copied into the library (sealed under the
// workspace lock, as any import) and the part file goes. Part files left by a crash are removed
// when Helium starts (clean_incoming).
const UPLOADS_MAX: usize = 16; // uploads in progress at once
const UPLOAD_MAX_BYTES: u64 = 64 * 1024 * 1024 * 1024; // one file
/// token -> (the part file, the file's name, bytes so far)
type Uploads = std::collections::HashMap<String, (PathBuf, String, u64)>;
static UPLOADS: std::sync::Mutex<Option<Uploads>> = std::sync::Mutex::new(None);
fn incoming_dir(data: &Path) -> PathBuf {
    dir(data).join(".incoming")
}
/// Starts a saved-in-parts file: returns its token.
pub fn upload_begin(data: &Path, name: &str) -> Result<String, String> {
    let mut guard = UPLOADS.lock().map_err(|_| "busy")?;
    let map = guard.get_or_insert_with(Default::default);
    if map.len() >= UPLOADS_MAX {
        return Err("Too many files are being saved at once. Try again in a moment.".into());
    }
    fs::create_dir_all(incoming_dir(data)).map_err(|e| e.to_string())?;
    let token = format!(
        "{:x}{:x}",
        stamp(),
        map.len() as u128 ^ std::process::id() as u128
    );
    let part = incoming_dir(data).join(format!("{token}.part"));
    fs::File::create(&part).map_err(|e| e.to_string())?;
    map.insert(token.clone(), (part, name.to_string(), 0));
    Ok(token)
}
/// Appends one part of a file being saved.
pub fn upload_part(token: &str, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let mut guard = UPLOADS.lock().map_err(|_| "busy")?;
    let map = guard.get_or_insert_with(Default::default);
    let (part, _, size) = map
        .get_mut(token)
        .ok_or("That file is no longer being saved.")?;
    *size += bytes.len() as u64;
    if *size > UPLOAD_MAX_BYTES {
        return Err("That file is too big to keep in the Library.".into());
    }
    let mut f = fs::OpenOptions::new()
        .append(true)
        .open(&*part)
        .map_err(|e| e.to_string())?;
    f.write_all(bytes)
        .map_err(|e| format!("Could not write it (is the disk full?): {e}"))
}
/// Finishes a file being saved: copies it into the library and returns {file, name, ext, size}.
pub fn upload_end(data: &Path, token: &str) -> Result<Value, String> {
    let (part, name, size) = UPLOADS
        .lock()
        .map_err(|_| "busy")?
        .get_or_insert_with(Default::default)
        .remove(token)
        .ok_or("That file is no longer being saved.")?;
    let file = format!("{}-{}", stamp(), clean_name(&name));
    let done = crate::lockfiles::copy_in(&part, &dir(data).join(&file));
    let _ = fs::remove_file(&part);
    done?;
    index(data, &file);
    Ok(describe(&file, Path::new(&name), size))
}
/// Gives up on a file being saved, and removes what had arrived.
pub fn upload_abort(token: &str) {
    if let Ok(mut g) = UPLOADS.lock() {
        if let Some((part, _, _)) = g.get_or_insert_with(Default::default).remove(token) {
            let _ = fs::remove_file(part);
        }
    }
}
/// Removes part files a crash left behind (called once at start).
pub fn clean_incoming(data: &Path) {
    if let Ok(rd) = fs::read_dir(incoming_dir(data)) {
        for e in rd.flatten() {
            let _ = fs::remove_file(e.path());
        }
    }
}

/// Files that ship with the app (the "starter-library" folder): each is added once
pub fn starter(data: &Path, folders: &[PathBuf]) -> Value {
    let done_path = dir(data).join(".starter-done");
    let mut done: Vec<String> = fs::read_to_string(&done_path)
        .map(|s| s.lines().map(String::from).collect())
        .unwrap_or_default();
    let mut fresh = Vec::new();
    for folder in folders {
        let Ok(rd) = fs::read_dir(folder) else {
            continue;
        };
        let mut files: Vec<PathBuf> = rd
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.is_file())
            .collect();
        files.sort();
        for p in files {
            let name = p
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            if name.starts_with('.')
                || name.eq_ignore_ascii_case("PUT FILES HERE.txt")
                || done.contains(&name)
            {
                continue;
            }
            if let Ok(v) = import(data, vec![p]) {
                if let Some(items) = v.get("items").and_then(|i| i.as_array()) {
                    fresh.extend(items.iter().cloned());
                }
                done.push(name);
            }
        }
        break; // the first folder that exists is the one
    }
    if !fresh.is_empty() {
        let _ = fs::write(&done_path, done.join("\n"));
    }
    Value::Array(fresh)
}

pub fn remove(data: &Path, file: &str) -> Result<(), String> {
    let p = file_path(data, file)?;
    let _ = fs::remove_file(text_dir(data).join(format!("{file}.txt")));
    crate::office::forget(data, file);
    fs::remove_file(p).map_err(|e| e.to_string())
}

/// Text for the in-app viewers (first 4 MB)
pub fn text(data: &Path, file: &str) -> Result<Value, String> {
    let p = file_path(data, file)?;
    let cached = text_dir(data).join(format!("{file}.txt"));
    let from_cache = matches!(
        ext_of(&p).as_str(),
        "docx"
            | "dotx"
            | "docm"
            | "pptx"
            | "potx"
            | "pptm"
            | "xlsx"
            | "xltx"
            | "xlsm"
            | "html"
            | "htm"
            | "xhtml"
    ) && cached.exists();
    let src = if from_cache { cached } else { p };
    let cap = 4 * 1024 * 1024;
    if from_cache {
        // the cache may be sealed (workspace lock): it is small, so it is read whole
        let all = crate::lock::open_bytes(&fs::read(&src).map_err(|e| e.to_string())?)?;
        let size = all.len() as u64;
        let end = all.len().min(cap as usize);
        return Ok(
            json!({ "text": String::from_utf8_lossy(&all[..end]), "truncated": size > cap, "size": size }),
        );
    }
    let size = crate::lockfiles::plain_len(&src)?;
    let mut buf = Vec::new();
    crate::lockfiles::Reader::open(&src)?
        .take(cap)
        .read_to_end(&mut buf)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "text": String::from_utf8_lossy(&buf), "truncated": size > cap, "size": size }))
}

/// Offline search through everything readable: [{file, count, snippet}]
pub fn search(data: &Path, query: &str) -> Value {
    let q = query.trim().as_bytes().to_ascii_lowercase();
    let mut out = Vec::new();
    if q.len() < 2 {
        return json!(out);
    }
    let Ok(rd) = fs::read_dir(text_dir(data)) else {
        return json!(out);
    };
    for e in rd.flatten() {
        let Ok(raw) = fs::read(e.path()) else {
            continue;
        };
        let Ok(bytes) = crate::lock::open_bytes(&raw) else {
            continue; // sealed and Helium is locked
        };
        let lower = bytes.to_ascii_lowercase();
        let mut count = 0usize;
        let mut first = None;
        let mut i = 0;
        while i + q.len() <= lower.len() {
            if lower[i..i + q.len()] == q[..] {
                if first.is_none() {
                    first = Some(i);
                }
                count += 1;
                i += q.len();
                if count >= 999 {
                    break;
                }
            } else {
                i += 1;
            }
        }
        if let Some(at) = first {
            let (mut a, mut b) = (at.saturating_sub(70), (at + q.len() + 90).min(bytes.len()));
            while a > 0 && (bytes[a] & 0xC0) == 0x80 {
                a -= 1;
            }
            while b < bytes.len() && (bytes[b] & 0xC0) == 0x80 {
                b += 1;
            }
            let snippet = String::from_utf8_lossy(&bytes[a..b])
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ");
            let file = e
                .file_name()
                .to_string_lossy()
                .trim_end_matches(".txt")
                .to_string();
            out.push(json!({ "file": file, "count": count, "snippet": snippet }));
        }
    }
    json!(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    // 3.0.1 test 4: a big dropped file arrives in parts and comes out whole, under a clean name
    #[test]
    fn a_file_saved_in_parts_comes_out_whole_and_leaves_no_part_file() {
        let data = std::env::temp_dir().join(format!("helium-upload-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&data);
        let token = upload_begin(&data, "run 1/../reads.fastq").expect("begin");
        upload_part(&token, b"@r1\nACGT\n").expect("part 1");
        upload_part(&token, b"+\nIIII\n").expect("part 2");
        let item = upload_end(&data, &token).expect("end");
        assert!(
            file_path(&data, item["file"].as_str().unwrap_or("")).is_ok(),
            "the stored name can be opened"
        );
        let file = item["file"].as_str().expect("file");
        assert!(
            !file.contains('/') && !file.contains(".."),
            "a plain name: {file}"
        );
        assert_eq!(item["size"], 16);
        assert_eq!(item["ext"], "fastq");
        assert_eq!(
            fs::read(dir(&data).join(file)).expect("kept"),
            b"@r1\nACGT\n+\nIIII\n"
        );
        assert_eq!(
            fs::read_dir(incoming_dir(&data)).expect("dir").count(),
            0,
            "the part file is gone"
        );
        assert!(
            upload_part(&token, b"x").is_err(),
            "a finished token takes no more"
        );
        // given up: what had arrived goes
        let t2 = upload_begin(&data, "b.bin").expect("begin");
        upload_part(&t2, b"abc").expect("part");
        upload_abort(&t2);
        assert_eq!(fs::read_dir(incoming_dir(&data)).expect("dir").count(), 0);
        // a crash's leftovers go at the next start
        fs::write(incoming_dir(&data).join("old.part"), b"x").expect("write");
        clean_incoming(&data);
        assert_eq!(fs::read_dir(incoming_dir(&data)).expect("dir").count(), 0);
        let _ = fs::remove_dir_all(&data);
    }
    #[test]
    fn stored_names_never_hold_two_dots_in_a_row() {
        for n in [
            "report..final.pdf",
            "...hidden",
            "a/../b.txt",
            "..",
            "x.. .y",
        ] {
            let c = clean_name(n);
            assert!(
                !c.contains("..") && !c.starts_with('.') && !c.is_empty(),
                "{n} -> {c}"
            );
        }
        assert_eq!(clean_name("report..final.pdf"), "report.final.pdf");
    }
    #[test]
    fn strips_html_and_keeps_text() {
        let t = strip_tags("<html><style>p{}</style><body><h1>Títle</h1><p>One &amp; two</p><script>x()</script><p>three</p></body></html>");
        assert!(
            t.contains("Títle")
                && t.contains("One & two")
                && t.contains("three")
                && !t.contains("x()")
                && !t.contains("p{}"),
            "{t}"
        );
    }
    #[test]
    fn reads_tags_and_attrs() {
        let x = r#"<manifest><item id="a" href="ch 1.xhtml"/><itemx id="no"/><item href="b.xhtml" id="b"></item></manifest>"#;
        let t = tags(x, "item");
        assert_eq!(t.len(), 2);
        assert_eq!(attr(t[0], "href"), Some("ch 1.xhtml"));
        assert_eq!(attr(t[1], "id"), Some("b"));
    }
    #[test]
    fn rejects_paths_outside_the_library() {
        let d = Path::new("/tmp/x");
        assert!(
            file_path(d, "../secret").is_err()
                && file_path(d, "a/b").is_err()
                && file_path(d, ".text").is_err()
                && file_path(d, "1-book.pdf").is_ok()
        );
    }
}
