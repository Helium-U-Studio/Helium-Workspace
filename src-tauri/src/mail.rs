//! Gmail new-mail alerts (needs internet; off until set up).
//!
//! Talks IMAP over TLS to imap.gmail.com with the user's Gmail address and an app password
//! (Google's "App passwords" page; the account needs 2-Step Verification). The mailbox is opened
//! read-only (`EXAMINE`) and only the From, Subject and Date header lines of the newest unread
//! messages are fetched with `BODY.PEEK`, so nothing is marked as read and no message text is
//! downloaded.
//!
//! The app password is kept in the operating system's credential store (Windows Credential
//! Manager), never in the data file or the logs. Gmail alerts are Windows-only in this version.
//! In scripted test runs a local stand-in server and an in-memory store take their place.

use base64::Engine as _;
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::TcpStream,
    time::Duration,
};

const IMAP_HOST: &str = "imap.gmail.com";
const IMAP_PORT: u16 = 993;
const TIMEOUT: Duration = Duration::from_secs(20);
/// Newest unread messages listed at most.
pub const MAIL_SHOWN: usize = 10;
/// A whole conversation with the server is cut off past this many bytes.
const MAX_READ: usize = 4 * 1024 * 1024;
const MAX_FIELD: usize = 160;
#[cfg(target_os = "windows")]
const CRED_TARGET: &str = "Helium Workspace/Gmail";

trait Stream: Read + Write {}
impl<T: Read + Write> Stream for T {}

struct Imap {
    io: BufReader<Box<dyn Stream>>,
    read: usize,
    tag: u32,
}

/// An IMAP quoted string; refuses line breaks, which would end the command.
fn quoted(s: &str) -> Result<String, String> {
    if s.contains(['\r', '\n']) {
        return Err("The email or app password contains a line break.".into());
    }
    Ok(format!(
        "\"{}\"",
        s.replace('\\', "\\\\").replace('"', "\\\"")
    ))
}

fn connect() -> Result<Box<dyn Stream>, String> {
    #[cfg(feature = "e2e")]
    if let Ok(addr) = std::env::var("CAL_TEST_IMAP") {
        let tcp = TcpStream::connect(addr).map_err(|_| "offline".to_string())?;
        tcp.set_read_timeout(Some(TIMEOUT)).ok();
        return Ok(Box::new(tcp));
    }
    let tcp = TcpStream::connect((IMAP_HOST, IMAP_PORT)).map_err(|_| "offline".to_string())?;
    tcp.set_read_timeout(Some(TIMEOUT)).ok();
    tcp.set_write_timeout(Some(TIMEOUT)).ok();
    let mut roots = rustls::RootCertStore::empty();
    roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    let config = rustls::ClientConfig::builder_with_provider(std::sync::Arc::new(
        rustls::crypto::aws_lc_rs::default_provider(),
    ))
    .with_safe_default_protocol_versions()
    .map_err(|e| format!("secure connection setup failed ({e})"))?
    .with_root_certificates(roots)
    .with_no_client_auth();
    let name = rustls::pki_types::ServerName::try_from(IMAP_HOST)
        .map_err(|e| e.to_string())?
        .to_owned();
    let conn = rustls::ClientConnection::new(std::sync::Arc::new(config), name)
        .map_err(|e| format!("secure connection setup failed ({e})"))?;
    Ok(Box::new(rustls::StreamOwned::new(conn, tcp)))
}

impl Imap {
    fn open() -> Result<Self, String> {
        let mut m = Imap {
            io: BufReader::new(connect()?),
            read: 0,
            tag: 0,
        };
        let hello = m.line()?;
        if !hello.starts_with("* OK") {
            return Err("Gmail's mail server did not answer as expected.".into());
        }
        Ok(m)
    }

    fn line(&mut self) -> Result<String, String> {
        let mut buf = Vec::new();
        let n = self
            .io
            .by_ref()
            .take((MAX_READ - self.read.min(MAX_READ)) as u64)
            .read_until(b'\n', &mut buf)
            .map_err(|_| "offline".to_string())?;
        if n == 0 {
            return Err("Gmail's mail server closed the connection.".into());
        }
        self.read += n;
        Ok(String::from_utf8_lossy(&buf)
            .trim_end_matches(['\r', '\n'])
            .to_string())
    }

    fn bytes(&mut self, n: usize) -> Result<Vec<u8>, String> {
        if self.read + n > MAX_READ {
            return Err("Gmail's mail server sent more than expected.".into());
        }
        let mut buf = vec![0u8; n];
        self.io
            .read_exact(&mut buf)
            .map_err(|_| "offline".to_string())?;
        self.read += n;
        Ok(buf)
    }

    /// Sends one command and returns its untagged lines, each with any literal it carried.
    fn command(&mut self, cmd: &str) -> Result<Vec<(String, Vec<u8>)>, String> {
        self.tag += 1;
        let tag = format!("H{}", self.tag);
        let stream = self.io.get_mut();
        stream
            .write_all(format!("{tag} {cmd}\r\n").as_bytes())
            .map_err(|_| "offline".to_string())?;
        stream.flush().map_err(|_| "offline".to_string())?;
        let mut out = Vec::new();
        loop {
            let line = self.line()?;
            if let Some(rest) = line.strip_prefix(&format!("{tag} ")) {
                return if rest.starts_with("OK") {
                    Ok(out)
                } else {
                    Err(rest.to_string())
                };
            }
            // `... {123}` at the end: 123 bytes follow, then the rest of the response
            let literal = line
                .strip_suffix('}')
                .and_then(|l| l.rsplit_once('{'))
                .and_then(|(_, n)| n.parse::<usize>().ok());
            match literal {
                Some(n) => {
                    let body = self.bytes(n)?;
                    let _ = self.line()?; // the closing ")" line
                    out.push((line, body));
                }
                None => out.push((line, Vec::new())),
            }
        }
    }
}

/// Decodes MIME encoded words (`=?UTF-8?B?...?=`, `=?ISO-8859-1?Q?...?=`) in a header value.
pub fn decode_words(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    let mut last_was_word = false;
    while let Some(start) = rest.find("=?") {
        let before = &rest[..start];
        // whitespace between two encoded words is dropped
        if !(last_was_word && before.trim().is_empty()) {
            out.push_str(before);
        }
        let after = &rest[start + 2..];
        let parts: Vec<&str> = after.splitn(3, '?').collect();
        let decoded = (parts.len() == 3)
            .then(|| {
                parts[2]
                    .find("?=")
                    .map(|end| (parts[0], parts[1], &parts[2][..end], end))
            })
            .flatten();
        let Some((charset, enc, text, end)) = decoded else {
            out.push_str("=?");
            rest = after;
            last_was_word = false;
            continue;
        };
        let raw: Vec<u8> = match enc.to_ascii_uppercase().as_str() {
            "B" => base64::engine::general_purpose::STANDARD
                .decode(text.trim())
                .unwrap_or_default(),
            "Q" => {
                let mut v = Vec::new();
                let b = text.as_bytes();
                let mut i = 0;
                while i < b.len() {
                    match b[i] {
                        b'_' => v.push(b' '),
                        b'=' if i + 2 < b.len() => {
                            match std::str::from_utf8(&b[i + 1..i + 3])
                                .ok()
                                .and_then(|h| u8::from_str_radix(h, 16).ok())
                                .ok_or(())
                            {
                                Ok(x) => {
                                    v.push(x);
                                    i += 2;
                                }
                                Err(_) => v.push(b'='),
                            }
                        }
                        c => v.push(c),
                    }
                    i += 1;
                }
                v
            }
            _ => text.as_bytes().to_vec(),
        };
        let cs = charset.to_ascii_lowercase();
        if cs.starts_with("iso-8859-1") || cs.starts_with("latin1") || cs == "windows-1252" {
            out.extend(raw.iter().map(|&c| c as char));
        } else {
            out.push_str(&String::from_utf8_lossy(&raw));
        }
        rest = &parts[2][end + 2..];
        last_was_word = true;
    }
    out.push_str(rest);
    out
}

/// Reads From, Subject and Date out of a block of header lines (folded lines joined).
pub fn parse_headers(raw: &[u8]) -> (String, String, String) {
    let text = String::from_utf8_lossy(raw);
    let mut fields: Vec<(String, String)> = Vec::new();
    for line in text.split("\r\n").flat_map(|l| l.split('\n')) {
        if line.starts_with([' ', '\t']) {
            if let Some(last) = fields.last_mut() {
                last.1.push(' ');
                last.1.push_str(line.trim());
            }
        } else if let Some((k, v)) = line.split_once(':') {
            fields.push((k.trim().to_ascii_lowercase(), v.trim().to_string()));
        }
    }
    let get = |k: &str| {
        fields
            .iter()
            .find(|(f, _)| f == k)
            .map(|(_, v)| decode_words(v))
            .unwrap_or_default()
    };
    let from = get("from");
    // "Name" <address> -> Name; a bare address stays as it is
    let from = match from.split_once('<') {
        Some((name, _)) if !name.trim().trim_matches('"').is_empty() => {
            name.trim().trim_matches('"').to_string()
        }
        Some((_, addr)) => addr.trim_end_matches('>').trim().to_string(),
        None => from,
    };
    let clip = |s: String| {
        s.chars()
            .filter(|c| !c.is_control())
            .take(MAX_FIELD)
            .collect::<String>()
    };
    (clip(from), clip(get("subject")), clip(get("date")))
}

/// Logs in, counts the unread mail in the inbox and lists the newest few:
/// `{ unread, items: [{ uid, from, subject, date }] }`, newest first.
pub fn check(email: &str, password: &str) -> Result<Value, String> {
    let mut m = Imap::open()?;
    m.command(&format!("LOGIN {} {}", quoted(email)?, quoted(password)?)).map_err(|_| {
        "Gmail did not accept that email and app password. Use an app password from your Google account (Security › 2-Step Verification › App passwords), not your normal password.".to_string()
    })?;
    m.command("EXAMINE INBOX")
        .map_err(|e| format!("Could not open the inbox ({e})."))?;
    let found = m
        .command("UID SEARCH UNSEEN")
        .map_err(|e| format!("Could not look for unread mail ({e})."))?;
    let mut uids: Vec<u64> = found
        .iter()
        .filter_map(|(l, _)| l.strip_prefix("* SEARCH"))
        .flat_map(|l| l.split_whitespace().filter_map(|n| n.parse().ok()))
        .collect();
    uids.sort_unstable();
    let unread = uids.len();
    let newest: Vec<u64> = uids.iter().rev().take(MAIL_SHOWN).copied().collect();
    let mut items = Vec::new();
    if !newest.is_empty() {
        let list = newest
            .iter()
            .map(u64::to_string)
            .collect::<Vec<_>>()
            .join(",");
        let got = m
            .command(&format!(
                "UID FETCH {list} (UID BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])"
            ))
            .map_err(|e| format!("Could not read the newest mail ({e})."))?;
        for (line, body) in got {
            let uid = line
                .split_once("UID ")
                .and_then(|(_, r)| r.split(|c: char| !c.is_ascii_digit()).next())
                .and_then(|n| n.parse::<u64>().ok());
            if let (Some(uid), false) = (uid, body.is_empty()) {
                let (from, subject, date) = parse_headers(&body);
                items.push(json!({ "uid": uid, "from": from, "subject": subject, "date": date }));
            }
        }
        items.sort_by_key(|v| std::cmp::Reverse(v["uid"].as_u64().unwrap_or(0)));
    }
    let _ = m.command("LOGOUT");
    Ok(json!({ "unread": unread, "items": items }))
}

// ---------------------------------------------------------------- the app password

#[cfg(feature = "e2e")]
static TEST_STORE: std::sync::Mutex<Option<(String, String)>> = std::sync::Mutex::new(None);
#[cfg(feature = "e2e")]
fn test_store() -> bool {
    std::env::var_os("CAL_TEST_IMAP").is_some()
}

/// Keeps the address and app password in the system's credential store.
pub fn save_secret(email: &str, password: &str) -> Result<(), String> {
    #[cfg(feature = "e2e")]
    if test_store() {
        *TEST_STORE.lock().map_err(|_| "store broken")? = Some((email.into(), password.into()));
        return Ok(());
    }
    #[cfg(target_os = "windows")]
    {
        win::write(CRED_TARGET, email, password)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (email, password);
        Err("Gmail alerts are only available on Windows in this version.".into())
    }
}

/// The saved address and app password, if any.
pub fn load_secret() -> Option<(String, String)> {
    #[cfg(feature = "e2e")]
    if test_store() {
        return TEST_STORE.lock().ok()?.clone();
    }
    #[cfg(target_os = "windows")]
    {
        win::read(CRED_TARGET)
    }
    #[cfg(not(target_os = "windows"))]
    {
        None
    }
}

pub fn forget_secret() {
    #[cfg(feature = "e2e")]
    if test_store() {
        if let Ok(mut s) = TEST_STORE.lock() {
            *s = None;
        }
        return;
    }
    forget_saved();
}

fn forget_saved() {
    #[cfg(target_os = "windows")]
    win::delete(CRED_TARGET);
}

#[cfg(target_os = "windows")]
pub(crate) mod win {
    use windows_sys::Win32::Security::Credentials::{
        CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE,
        CRED_TYPE_GENERIC,
    };

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn write(target: &str, user: &str, secret: &str) -> Result<(), String> {
        let mut t = wide(target);
        let mut u = wide(user);
        let mut blob = secret.as_bytes().to_vec();
        let cred = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: t.as_mut_ptr(),
            UserName: u.as_mut_ptr(),
            CredentialBlobSize: u32::try_from(blob.len()).map_err(|_| "app password too long")?,
            CredentialBlob: blob.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            ..Default::default()
        };
        // SAFETY: every pointer in `cred` points into a buffer that lives until after the call
        let ok = unsafe { CredWriteW(&cred, 0) };
        blob.iter_mut().for_each(|b| *b = 0);
        if ok == 0 {
            return Err("Windows would not store the app password in Credential Manager.".into());
        }
        Ok(())
    }

    pub fn read(target: &str) -> Option<(String, String)> {
        let t = wide(target);
        let mut p: *mut CREDENTIALW = std::ptr::null_mut();
        // SAFETY: `t` is NUL-terminated; on success Windows hands back one block we free below
        if unsafe { CredReadW(t.as_ptr(), CRED_TYPE_GENERIC, 0, &mut p) } == 0 || p.is_null() {
            return None;
        }
        // SAFETY: `p` is a valid CREDENTIALW from CredReadW until CredFree
        let out = unsafe {
            let c = &*p;
            let secret =
                std::slice::from_raw_parts(c.CredentialBlob, c.CredentialBlobSize as usize);
            let mut n = 0;
            while !c.UserName.is_null() && *c.UserName.add(n) != 0 {
                n += 1;
            }
            let user = if c.UserName.is_null() {
                String::new()
            } else {
                String::from_utf16_lossy(std::slice::from_raw_parts(c.UserName, n))
            };
            (user, String::from_utf8_lossy(secret).into_owned())
        };
        // SAFETY: frees the block CredReadW allocated, once
        unsafe { CredFree(p as *const core::ffi::c_void) };
        Some(out)
    }

    pub fn delete(target: &str) {
        let t = wide(target);
        // SAFETY: `t` is NUL-terminated
        unsafe { CredDeleteW(t.as_ptr(), CRED_TYPE_GENERIC, 0) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encoded_words_are_decoded() {
        assert_eq!(
            decode_words("=?UTF-8?B?Q2Fmw6kgbWVldGluZw==?="),
            "Café meeting"
        );
        assert_eq!(decode_words("=?ISO-8859-1?Q?Caf=E9_today?="), "Café today");
        assert_eq!(
            decode_words("=?UTF-8?Q?a?= =?UTF-8?Q?b?="),
            "ab",
            "space between encoded words dropped"
        );
        assert_eq!(decode_words("plain =?bad"), "plain =?bad");
    }

    #[test]
    fn headers_give_sender_name_subject_and_date() {
        let raw = b"From: \"Ada Lovelace\" <ada@example.org>\r\nSubject: Lab results\r\n are in\r\nDate: Wed, 16 Dec 2026 09:00:00 +0000\r\n\r\n";
        let (from, subject, date) = parse_headers(raw);
        assert_eq!(from, "Ada Lovelace");
        assert_eq!(subject, "Lab results are in");
        assert!(date.starts_with("Wed, 16 Dec 2026"));
        let (from, _, _) = parse_headers(b"From: <bob@example.org>\r\n");
        assert_eq!(from, "bob@example.org");
    }

    #[test]
    fn quoting_refuses_line_breaks() {
        assert_eq!(quoted(r#"a"b\c"#).as_deref(), Ok(r#""a\"b\\c""#));
        assert!(quoted("x\r\nH9 LOGOUT").is_err());
    }
}
