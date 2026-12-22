//! Standard PDF password protection (2.8c item 26): a copy of a PDF that any PDF reader opens with
//! a password. AES-256 (the PDF 2.0 standard security handler, V5/R6) through lopdf; the original
//! file is left as it is.
//!
//! The user password is the one you choose. The owner password (which, in PDF readers that honour
//! it, controls permissions) is 32 random bytes nobody knows, and every permission is allowed:
//! this is about who can read the file, not about stopping printing or copying, which PDF readers
//! do not enforce reliably anyway.

use lopdf::encryption::crypt_filters::{Aes256CryptFilter, CryptFilter};
use lopdf::{Document, EncryptionState, EncryptionVersion, Object, Permissions, StringFormat};
use std::collections::BTreeMap;
use std::sync::Arc;

pub const MIN_PASSWORD: usize = 6;
pub const MAX_PASSWORD: usize = 127; // the PDF 2.0 limit, in bytes after preparation
/// The largest PDF this will rewrite (it is read into memory whole).
pub const MAX_BYTES: usize = 200 * 1024 * 1024;

fn random(n: usize) -> Result<Vec<u8>, String> {
    let mut b = vec![0u8; n];
    getrandom::getrandom(&mut b).map_err(|e| format!("no random numbers: {e}"))?;
    Ok(b)
}

pub fn check_password(p: &str) -> Result<(), String> {
    let chars = p.chars().count();
    if chars < MIN_PASSWORD {
        return Err(format!("Use at least {MIN_PASSWORD} characters."));
    }
    if p.len() > MAX_PASSWORD {
        return Err("That password is too long for a PDF (at most 127 bytes).".into());
    }
    if p.chars().any(char::is_control) {
        return Err("A PDF password cannot hold control characters.".into());
    }
    // PDF 2.0 readers are meant to normalise a password (SASLprep, which includes NFKC); lopdf and
    // pypdf do, qpdf and poppler (used by many readers) do not. A password normalising leaves as it
    // is opens everywhere; one it would change (ligatures like "ﬁ", letters typed as a letter plus
    // a separate accent) might not, so it is refused. Checked with all four on 18 Dec 2026.
    use unicode_normalization::UnicodeNormalization as _;
    if p.nfkc().collect::<String>() != p {
        return Err("That password has characters some PDF readers read differently (like “ﬁ” or an accent typed separately). Use ordinary letters, numbers and symbols.".into());
    }
    Ok(())
}

/// The protected copy's bytes.
pub fn protect(pdf: &[u8], password: &str) -> Result<Vec<u8>, String> {
    check_password(password)?;
    if pdf.len() > MAX_BYTES {
        return Err("That PDF is over 200 MB, too large to protect here.".into());
    }
    let mut doc = Document::load_mem(pdf).map_err(|e| match e {
        lopdf::Error::Decryption(_) | lopdf::Error::InvalidPassword => {
            "This PDF already has a password. Open it in a PDF reader to change that.".to_string()
        }
        _ => "This file could not be read as a PDF.".to_string(),
    })?;
    if doc.is_encrypted() {
        return Err(
            "This PDF already has a password. Open it in a PDF reader to change that.".into(),
        );
    }
    // a file identifier, which the standard expects in an encrypted file (qpdf warns without one)
    if doc.trailer.get(b"ID").is_err() {
        let id = Object::String(random(16)?, StringFormat::Hexadecimal);
        doc.trailer.set("ID", vec![id.clone(), id]);
    }
    let key = random(32)?;
    let owner: String = random(24)?.iter().map(|b| format!("{b:02x}")).collect();
    let filter: Arc<dyn CryptFilter> = Arc::new(Aes256CryptFilter);
    let state = EncryptionState::try_from(EncryptionVersion::V5 {
        encrypt_metadata: true,
        crypt_filters: BTreeMap::from([(b"StdCF".to_vec(), filter)]),
        file_encryption_key: &key,
        stream_filter: b"StdCF".to_vec(),
        string_filter: b"StdCF".to_vec(),
        owner_password: &owner,
        user_password: password,
        permissions: Permissions::all(),
    })
    .map_err(|e| format!("The PDF could not be protected ({e})."))?;
    doc.encrypt(&state)
        .map_err(|e| format!("The PDF could not be protected ({e})."))?;
    let mut out = Vec::new();
    doc.save_to(&mut out)
        .map_err(|e| format!("The protected PDF could not be written ({e})."))?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::{dictionary, Stream};

    /// A one-page PDF with some text, made here.
    pub(crate) fn sample(text: &str) -> Vec<u8> {
        let mut doc = Document::with_version("1.7");
        let pages_id = doc.new_object_id();
        let font_id = doc.add_object(
            dictionary! { "Type" => "Font", "Subtype" => "Type1", "BaseFont" => "Helvetica" },
        );
        let content = format!("BT /F1 18 Tf 72 720 Td ({text}) Tj ET");
        let content_id = doc.add_object(Stream::new(dictionary! {}, content.into_bytes()));
        let page_id = doc.add_object(dictionary! {
            "Type" => "Page", "Parent" => pages_id, "Contents" => content_id,
            "Resources" => dictionary! { "Font" => dictionary! { "F1" => font_id } },
            "MediaBox" => vec![0.into(), 0.into(), 612.into(), 792.into()],
        });
        doc.objects.insert(
            pages_id,
            Object::Dictionary(
                dictionary! { "Type" => "Pages", "Kids" => vec![page_id.into()], "Count" => 1 },
            ),
        );
        let catalog_id = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
        doc.trailer.set("Root", catalog_id);
        let mut out = Vec::new();
        doc.save_to(&mut out).unwrap();
        out
    }

    #[test]
    fn the_copy_opens_with_the_password_only() {
        let plain = sample("Parry window frames six to eleven");
        let locked = protect(&plain, "correct horse").unwrap();
        assert!(
            !locked.windows(5).any(|w| w == b"Parry"),
            "the text is not readable without the password"
        );
        let opened = Document::load_mem_with_options(
            &locked,
            lopdf::LoadOptions::with_password("correct horse"),
        )
        .unwrap();
        assert!(!opened.is_encrypted());
        assert!(opened.extract_text(&[1]).unwrap().contains("Parry window"));
        assert!(Document::load_mem_with_options(
            &locked,
            lopdf::LoadOptions::with_password("wrong horse")
        )
        .is_err());
        let as_is = Document::load_mem(&locked);
        assert!(
            as_is.is_err() || as_is.unwrap().is_encrypted(),
            "without a password it does not open as plain"
        );
        // a different key and owner password every time
        assert_ne!(protect(&plain, "correct horse").unwrap(), locked);
    }

    #[test]
    fn refusals() {
        let plain = sample("x");
        assert!(protect(&plain, "short").unwrap_err().contains("at least 6"));
        assert!(protect(&plain, &"x".repeat(128))
            .unwrap_err()
            .contains("too long"));
        assert!(protect(&plain, "tab\there").is_err());
        assert!(protect(b"not a pdf at all", "correct horse")
            .unwrap_err()
            .contains("could not be read"));
        let locked = protect(&plain, "correct horse").unwrap();
        assert!(protect(&locked, "another one")
            .unwrap_err()
            .contains("already has a password"));
        assert!(
            protect(&plain, "pässwörd Ünïcode").is_ok(),
            "letters beyond ASCII are fine"
        );
        assert!(
            protect(&plain, "correct horse ﬁ")
                .unwrap_err()
                .contains("read differently"),
            "a ligature is refused"
        );
        assert!(
            protect(&plain, "pa\u{0308}sswort")
                .unwrap_err()
                .contains("read differently"),
            "a separate accent is refused"
        );
    }

    /// Writes a protected sample for checking with other PDF readers (qpdf, pdftotext, pypdf):
    /// `cargo test --features e2e pdfpass -- --ignored`, then see docs/TESTING.md.
    #[test]
    #[ignore]
    fn write_a_sample_for_other_readers() {
        let dir = std::env::temp_dir();
        let plain = sample("Parry window frames six to eleven");
        std::fs::write(dir.join("helium-pdfpass-plain.pdf"), &plain).unwrap();
        std::fs::write(
            dir.join("helium-pdfpass-ascii.pdf"),
            protect(&plain, "correct horse").unwrap(),
        )
        .unwrap();
        std::fs::write(
            dir.join("helium-pdfpass-accents.pdf"),
            protect(&plain, "pässwörd Ünïcode").unwrap(),
        )
        .unwrap();
    }
}
