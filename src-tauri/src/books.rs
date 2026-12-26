//! Free books from public archives (3.7.0, Library › Online › Books).
//!
//! Only collections whose books may be kept: public-domain ones and books their publisher has
//! opened. Like the rest of the online library (`online.rs`, whose helpers this uses) nothing runs
//! unless it is turned on, and only the words you search for are sent.
//!
//! - `gutenberg`: Project Gutenberg, through the Gutendex catalogue, or when that does not answer
//!   through Gutenberg's own catalogue for reading apps (OPDS). EPUB.
//! - `archive`: the Internet Archive, only scans that libraries made of books printed before
//!   `PUBLIC_BEFORE`, never those that can only be borrowed. PDF.
//! - `openlibrary`: Open Library's records that have a public scan. PDF.
//! - `oapen`: the OAPEN Library: scholarly books that are open access. PDF or EPUB.
//! - `wikisource`: books typed out by volunteers, made into EPUB by Wikimedia's own exporter.
//!
//! Six more collections, three of them only to read online, are in `bookmore.rs` (3.7.2).
//!
//! Threads: every function blocks on the network; the command runs it off the window's thread.

use crate::online::{
    self, be_polite, endpoint, get_text, get_text_within, https, item, s, url_part, xml_text,
};
use serde_json::{json, Value};
use std::{
    sync::Mutex,
    time::{Duration, Instant},
};

/// Gutenberg's catalogue for reading apps. Asked only when Gutendex, which is made for programs,
/// does not answer, and only for a search someone made.
const GUTENBERG_FEED: &str = "https://www.gutenberg.org/ebooks/search.opds/";
const GUTENBERG_FEED_SIZE: u32 = 25;
const GUTENDEX_WAIT: Duration = Duration::from_secs(8);
/// After Gutendex did not answer, how long it is left alone.
const GUTENDEX_REST: Duration = Duration::from_secs(10 * 60);
static GUTENDEX_DOWN: Mutex<Option<Instant>> = Mutex::new(None);
const ARCHIVE_SEARCH: &str = "https://archive.org/advancedsearch.php";
const OAPEN: &str = "https://library.oapen.org";
const WIKISOURCE: &str = "https://en.wikisource.org/w/api.php";
pub(crate) const WIKISOURCE_EPUB: &str = "https://ws-export.wmcloud.org/";
/// Printed before this year: out of copyright in the USA, where the Archive is.
const PUBLIC_BEFORE: u32 = 1930;
/// Collections of the Archive that libraries scanned. Anyone can upload to the Archive; what is
/// not in one of these is not offered.
const ARCHIVE_COLLECTIONS: &str = "americana OR toronto OR cdl OR europeanlibraries OR library_of_congress OR biodiversity OR medicalheritagelibrary OR wellcomelibrary OR smithsonian";
const PAGES_MAX: u32 = 50;

/// What the page asks for: words to search, or a subject to look through; and which page of it.
#[derive(serde::Deserialize, Default)]
#[serde(default)]
pub struct Ask {
    pub source: String,
    pub words: String,
    pub subject: String,
    pub page: u32,
}

/// Only letters, digits, spaces and the marks inside words: none that a catalogue's own query
/// language has a meaning for.
fn plain_words(text: &str) -> String {
    let kept: String = text
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '\'' || c == '-' {
                c
            } else {
                ' '
            }
        })
        .collect();
    kept.split_whitespace()
        .map(|w| w.trim_matches(|c| c == '-' || c == '\''))
        .filter(|w| !w.is_empty() && !matches!(*w, "AND" | "OR" | "NOT"))
        .take(20)
        .collect::<Vec<_>>()
        .join(" ")
}

/// A value the Archive gives as one text, a list of them, or a number.
fn any_text(v: &Value, key: &str) -> String {
    match v.get(key) {
        Some(Value::String(t)) => t.clone(),
        Some(Value::Number(n)) => n.to_string(),
        Some(Value::Array(a)) => a
            .iter()
            .filter_map(Value::as_str)
            .take(3)
            .collect::<Vec<_>>()
            .join("; "),
        _ => String::new(),
    }
}

/// The question for the Archive's search.
pub fn archive_query(words: &str, subject: &str) -> String {
    let what = if subject.is_empty() {
        format!("(title:({words}) OR creator:({words}))")
    } else {
        format!("subject:({subject})")
    };
    format!(
        "{what} AND mediatype:texts AND date:[0001-01-01 TO {}-12-31] AND collection:({ARCHIVE_COLLECTIONS}) AND format:(Text PDF) AND NOT access-restricted-item:true AND NOT collection:(inlibrary OR printdisabled)",
        PUBLIC_BEFORE - 1
    )
}

/// Reads the reply of the Archive's `advancedsearch.php` (`output=json`).
pub fn parse_archive(reply: &Value) -> Vec<Value> {
    let docs = reply
        .pointer("/response/docs")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    docs.iter()
        .filter_map(|d| {
            let id = s(d, "identifier");
            let title = any_text(d, "title");
            if !online::is_archive_id(id) || title.is_empty() {
                return None;
            }
            // asked for already; looked at again, because this is what makes it free to keep
            let year = any_text(d, "year");
            if year.trim().parse::<u32>().is_ok_and(|y| y >= PUBLIC_BEFORE) {
                return None;
            }
            let about = crate::search::plain_text(&any_text(d, "description"));
            let mut book = item(
                "archive",
                id,
                &title,
                &any_text(d, "creator"),
                year.trim(),
                "Internet Archive",
                &about,
                "download",
                https(&format!("https://archive.org/download/{id}/{id}.pdf")),
                "pdf",
                https(&format!("https://archive.org/details/{id}")),
                "",
            );
            book["otherUrls"] = json!([format!("https://archive.org/download/{id}/{id}_bw.pdf")]);
            Some(book)
        })
        .collect()
}

/// Reads a reply of OAPEN's `/rest/search?expand=metadata,bitstreams` (DSpace 6).
pub fn parse_oapen(reply: &Value) -> Vec<Value> {
    let list = reply.as_array().map(Vec::as_slice).unwrap_or(&[]);
    list.iter()
        .filter_map(|r| {
            let meta = r.get("metadata").and_then(Value::as_array)?;
            let all = |key: &str| {
                meta.iter()
                    .filter(|m| s(m, "key") == key)
                    .map(|m| s(m, "value").trim())
                    .filter(|v| !v.is_empty())
                    .collect::<Vec<_>>()
            };
            let one = |key: &str| all(key).first().copied().unwrap_or("").to_string();
            let title = one("dc.title");
            let handle = s(r, "handle");
            if title.is_empty()
                || handle.is_empty()
                || one("dc.type").eq_ignore_ascii_case("chapter")
            {
                return None;
            }
            let title = match one("dc.title.alternative") {
                sub if sub.is_empty() || title.contains(&sub) => title,
                sub => format!("{title}: {sub}"),
            };
            let files = r.get("bitstreams").and_then(Value::as_array);
            let file = |mime: &str| {
                files?.iter().find_map(|b| {
                    let link = s(b, "retrieveLink");
                    (s(b, "bundleName") == "ORIGINAL"
                        && s(b, "mimeType").starts_with(mime)
                        && (link.starts_with("/rest/bitstreams/")
                            || link.starts_with("/bitstreams/")))
                    .then(|| {
                        // either way of writing it is under /rest on the server
                        let at = link.strip_prefix("/rest").unwrap_or(link);
                        https(&format!("{OAPEN}/rest{at}"))
                    })
                    .flatten()
                })
            };
            let (url, ext) = match (file("application/epub"), file("application/pdf")) {
                (Some(u), _) => (Some(u), "epub"),
                (None, Some(u)) => (Some(u), "pdf"),
                _ => (None, ""),
            };
            let mut people = all("dc.contributor.author");
            if people.is_empty() {
                people = all("dc.contributor.editor");
            }
            people.truncate(6);
            Some(item(
                "oapen",
                handle,
                &title,
                &people.join("; "),
                one("dc.date.issued").get(..4).unwrap_or(""),
                "OAPEN Library",
                &crate::search::plain_text(&one("dc.description.abstract")),
                if url.is_some() { "download" } else { "online" },
                url,
                ext,
                https(&format!("{OAPEN}/handle/{handle}")),
                "",
            ))
        })
        .collect()
}

/// Reads a MediaWiki search on Wikisource. A title with a `/` is a chapter of a book, not a book.
pub fn parse_wikisource(reply: &Value) -> Vec<Value> {
    let hits = reply
        .pointer("/query/search")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    hits.iter()
        .filter_map(|h| {
            let title = s(h, "title").trim();
            if title.is_empty() || title.contains('/') || title.contains(':') {
                return None;
            }
            let page = url_part(&title.replace(' ', "_"));
            let id = h.get("pageid").and_then(Value::as_u64)?.to_string();
            // a book's page starts "Title (year) by Author", then its own number
            let about = crate::search::plain_text(&s(h, "snippet").replace('\u{a0}', " "));
            let who = about
                .split_once(&id)
                .and_then(|(head, _)| head.rsplit_once(" by "))
                .map(|(_, who)| who.trim())
                .filter(|w| w.len() < 80)
                .unwrap_or("");
            // the year is in brackets, in the title or after it: "Frankenstein (First Edition, 1818)"
            let bracket = |t: &str| {
                let b = &t[t.rfind(" (")?..];
                b.split(|c: char| !c.is_ascii_digit())
                    .find(|n| n.len() == 4)
                    .map(str::to_string)
            };
            let year = bracket(title)
                .or_else(|| bracket(about.split_once(&id)?.0))
                .unwrap_or_default();
            Some(item(
                "wikisource",
                &id,
                title,
                who,
                &year,
                "Wikisource",
                about
                    .split_once(&id)
                    .map_or(about.as_str(), |(_, rest)| rest),
                "download",
                https(&format!(
                    "{WIKISOURCE_EPUB}?format=epub&lang=en&page={page}"
                )),
                "epub",
                https(&format!("https://en.wikisource.org/wiki/{page}")),
                "",
            ))
        })
        .collect()
}

/// Reads Gutenberg's own catalogue feed. Entries that are not books (authors, subjects) are left out.
pub fn parse_gutenberg_feed(xml: &str) -> Vec<Value> {
    xml.split("<entry>")
        .skip(1)
        .filter_map(|e| {
            let id = xml_text(e, "id");
            let n = id
                .trim()
                .strip_suffix(".opds")
                .and_then(|t| t.rsplit_once("/ebooks/"))
                .map(|(_, n)| n)
                .filter(|n| {
                    !n.is_empty() && n.len() < 9 && n.bytes().all(|b| b.is_ascii_digit())
                })?;
            let title = xml_text(e, "title");
            if title.trim().is_empty() {
                return None;
            }
            // the second line is the author, or for a book without one how often it was downloaded
            let who = xml_text(e, "content");
            let who = if who.ends_with(" downloads") || who.ends_with(" download") {
                ""
            } else {
                who.trim()
            };
            let mut book = item(
                "gutenberg",
                n,
                title.trim(),
                who,
                "",
                "Project Gutenberg",
                "",
                "download",
                https(&format!(
                    "https://www.gutenberg.org/ebooks/{n}.epub3.images"
                )),
                "epub",
                https(&format!("https://www.gutenberg.org/ebooks/{n}")),
                "",
            );
            book["otherUrls"] = json!([format!(
                "https://www.gutenberg.org/ebooks/{n}.epub.noimages"
            )]);
            Some(book)
        })
        .collect()
}

/// One page of Gutenberg's books, and whether there are more.
fn gutenberg(words: &str, subject: &str, page: u32) -> Result<(Vec<Value>, bool), String> {
    let who = "Project Gutenberg's catalogue";
    let resting = |set: Option<Instant>| {
        let mut down = GUTENDEX_DOWN.lock().unwrap_or_else(|e| e.into_inner());
        if set.is_some() {
            *down = set;
        }
        down.is_some_and(|at| at.elapsed() < GUTENDEX_REST)
    };
    if !resting(None) {
        be_polite("gutenberg");
        let what = if words.is_empty() {
            ("topic", subject.to_string())
        } else {
            ("search", words.to_string())
        };
        let query = [
            ("copyright", "false".to_string()),
            ("page", page.to_string()),
            what,
        ];
        let at = endpoint(online::GUTENDEX_BOOKS, "gutenberg");
        let got = get_text_within(&at, &query, who, GUTENDEX_WAIT).and_then(|t| read(&t, who));
        match got {
            Ok(reply) => {
                let more = reply.get("next").is_some_and(Value::is_string);
                return Ok((online::parse_gutenberg(&reply), more));
            }
            Err(e) if e == "offline" => return Err(e),
            Err(_) => {
                resting(Some(Instant::now()));
            }
        }
    }
    be_polite("gutenberg");
    let query = [
        (
            "query",
            if words.is_empty() { subject } else { words }.to_string(),
        ),
        ("sort_order", "downloads".into()),
        (
            "start_index",
            ((page - 1) * GUTENBERG_FEED_SIZE + 1).to_string(),
        ),
    ];
    let xml = get_text(&endpoint(GUTENBERG_FEED, "gutenberg-feed"), &query, who)?;
    let items = parse_gutenberg_feed(&xml);
    // authors and subjects can take up to three of a page's places
    let more = items.len() + 3 >= GUTENBERG_FEED_SIZE as usize;
    Ok((items, more))
}

fn read(text: &str, who: &str) -> Result<Value, String> {
    serde_json::from_str(text).map_err(|_| format!("{who} sent a reply that could not be read."))
}

/// One page of books from one source. Returns `{ source, items, more }`.
pub fn find(ask: &Ask) -> Result<Value, String> {
    let words = plain_words(&online::clean_query(&ask.words));
    let subject = plain_words(&online::clean_query(&ask.subject));
    let page = ask.page.clamp(1, PAGES_MAX);
    if words.is_empty() && subject.is_empty() {
        return Err("Type something to search for.".into());
    }
    let size = online::PAGE_SIZE;
    let (items, more) = match ask.source.as_str() {
        "gutenberg" => gutenberg(&words, &subject, page)?,
        "archive" => {
            be_polite("archive");
            let mut query = vec![
                (
                    "q",
                    archive_query(&words, if words.is_empty() { &subject } else { "" }),
                ),
                ("rows", size.to_string()),
                ("page", page.to_string()),
                ("output", "json".into()),
                ("sort[]", "downloads desc".into()),
            ];
            for f in ["identifier", "title", "creator", "year", "description"] {
                query.push(("fl[]", f.into()));
            }
            let who = "The Internet Archive";
            let reply = read(
                &get_text(&endpoint(ARCHIVE_SEARCH, "archive"), &query, who)?,
                who,
            )?;
            let all = reply
                .pointer("/response/numFound")
                .and_then(Value::as_u64)
                .unwrap_or(0);
            (parse_archive(&reply), all > u64::from(page * size))
        }
        "openlibrary" => {
            be_polite("openlibrary");
            let q = if words.is_empty() {
                format!("subject:({subject})")
            } else {
                words
            };
            let query = [
                ("q", format!("{q} ebook_access:public")),
                ("limit", size.to_string()),
                ("page", page.to_string()),
                ("fields", online::OPENLIBRARY_FIELDS.into()),
            ];
            let who = "Open Library";
            let reply = read(
                &get_text(
                    &endpoint(online::OPENLIBRARY_SEARCH, "openlibrary"),
                    &query,
                    who,
                )?,
                who,
            )?;
            let got = online::parse_openlibrary(&reply);
            let more = reply
                .get("numFound")
                .and_then(Value::as_u64)
                .is_some_and(|n| n > u64::from(page * size));
            let free = got.into_iter().filter(|b| s(b, "access") == "download");
            (free.collect(), more)
        }
        "oapen" => {
            be_polite("oapen");
            let q = if words.is_empty() { subject } else { words };
            let query = [
                ("query", q.replace(' ', " AND ")),
                ("expand", "metadata,bitstreams".into()),
                ("limit", size.to_string()),
                ("offset", ((page - 1) * size).to_string()),
            ];
            let who = "The OAPEN Library";
            let at = if cfg!(feature = "e2e") && std::env::var("CAL_TEST_ONLINE_BASE").is_ok() {
                endpoint(OAPEN, "oapen")
            } else {
                format!("{OAPEN}/rest/search")
            };
            let reply = read(&get_text(&at, &query, who)?, who)?;
            let full = reply.as_array().is_some_and(|a| a.len() >= size as usize);
            (parse_oapen(&reply), full)
        }
        "wikisource" => {
            // it has no subjects one could look through
            if words.is_empty() {
                return Ok(json!({ "source": ask.source, "items": [], "more": false }));
            }
            be_polite("wikisource");
            let query = [
                ("action", "query".to_string()),
                ("list", "search".into()),
                (
                    "srsearch",
                    format!(
                        "intitle:{} -hastemplate:versions -hastemplate:disambiguation",
                        words.replace(' ', " intitle:")
                    ),
                ),
                ("srnamespace", "0".into()),
                ("srlimit", "50".into()),
                ("sroffset", ((page - 1) * 50).to_string()),
                ("format", "json".into()),
            ];
            let who = "Wikisource";
            let reply = read(
                &get_text(&endpoint(WIKISOURCE, "wikisource"), &query, who)?,
                who,
            )?;
            let more = reply.pointer("/continue/sroffset").is_some();
            (parse_wikisource(&reply), more)
        }
        other => crate::bookmore::find(other, &words, &subject, page)
            .unwrap_or_else(|| Err("That source is not known.".into()))?,
    };
    Ok(json!({ "source": ask.source, "items": items, "more": more }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn words_carry_no_query_language() {
        assert_eq!(plain_words("  origin of species "), "origin of species");
        assert_eq!(
            plain_words("a) OR collection:(inlibrary) AND \"x\" d'Urberville -y"),
            "a collection inlibrary x d'Urberville y"
        );
        assert_eq!(plain_words("()[]*?~^"), "");
        let q = archive_query("on the origin", "");
        assert!(
            q.starts_with("(title:(on the origin) OR creator:(on the origin)) AND mediatype:texts")
        );
        assert!(q.contains("TO 1929-12-31]") && q.contains("NOT access-restricted-item:true"));
        assert!(archive_query("", "botany").starts_with("subject:(botany) AND"));
    }

    #[test]
    fn the_archive_gives_old_books_only() {
        let reply = json!({ "response": { "numFound": 4, "docs": [
            { "identifier": "originofspecies00darw", "title": "On the origin of species", "creator": ["Darwin, Charles", "Someone"], "year": "1859", "description": "<p>First <b>edition</b></p>" },
            { "identifier": "newbook", "title": "Too new", "year": 1999 },
            { "identifier": "../etc", "title": "Bad name" },
            { "identifier": "noyear", "title": ["Two", "titles"] }
        ] } });
        let got = parse_archive(&reply);
        assert_eq!(got.len(), 2);
        assert_eq!(got[0]["authors"], "Darwin, Charles; Someone");
        assert_eq!(
            got[0]["fileUrl"],
            "https://archive.org/download/originofspecies00darw/originofspecies00darw.pdf"
        );
        assert_eq!(got[0]["access"], "download");
        assert!(!got[0]["summary"].as_str().unwrap().contains('<'));
        assert_eq!(got[1]["title"], "Two; titles");
        assert!(parse_archive(&json!({ "error": "x" })).is_empty());
    }

    #[test]
    fn oapen_books_with_their_files() {
        let m = |k: &str, v: &str| json!({ "key": k, "value": v });
        let b = |bundle: &str, mime: &str, link: &str| json!({ "bundleName": bundle, "mimeType": mime, "retrieveLink": link });
        let reply = json!([
            { "handle": "20.500.12657/1", "metadata": [m("dc.title", "Microbes"), m("dc.title.alternative", "A history"), m("dc.contributor.author", "Doe, Jane"), m("dc.contributor.author", "Roe, Rik"), m("dc.date.issued", "2021-03-01")],
              "bitstreams": [b("THUMBNAIL", "image/jpeg", "/rest/bitstreams/t/retrieve"), b("ORIGINAL", "application/pdf", "/rest/bitstreams/p/retrieve")] },
            { "handle": "20.500.12657/2", "metadata": [m("dc.title", "Both"), m("dc.contributor.editor", "Ed")], "bitstreams": [b("ORIGINAL", "application/pdf", "/rest/bitstreams/p/retrieve"), b("ORIGINAL", "application/epub+zip", "/rest/bitstreams/e/retrieve")] },
            { "handle": "20.500.12657/3", "metadata": [m("dc.title", "A part"), m("dc.type", "chapter")], "bitstreams": [] },
            { "handle": "20.500.12657/4", "metadata": [m("dc.title", "Elsewhere")], "bitstreams": [b("ORIGINAL", "application/pdf", "https://evil.example/x.pdf")] },
            { "nothing": true }
        ]);
        let got = parse_oapen(&reply);
        assert_eq!(got.len(), 3);
        assert_eq!(got[0]["title"], "Microbes: A history");
        assert_eq!(got[0]["authors"], "Doe, Jane; Roe, Rik");
        assert_eq!(got[0]["year"], "2021");
        assert_eq!(
            got[0]["fileUrl"],
            "https://library.oapen.org/rest/bitstreams/p/retrieve"
        );
        assert_eq!(
            (&got[1]["fileExt"], &got[1]["authors"]),
            (&json!("epub"), &json!("Ed"))
        );
        assert_eq!(
            (&got[2]["access"], &got[2]["fileUrl"]),
            (&json!("online"), &Value::Null)
        );
    }

    #[test]
    fn wikisource_books_not_their_chapters() {
        // as the service sent it on 25 December 2026, with a chapter and a portal added
        let reply = json!({ "query": { "search": [
            { "title": "Frankenstein, or the Modern Prometheus (Revised Edition, 1831)", "pageid": 8223, "snippet": "<span class=\"searchmatch\">Frankenstein</span>, or the Modern Prometheus (1831) by\u{a0}Mary Shelley 8223Frankenstein" },
            { "title": "1911 Encyclopædia Britannica/Frankenstein", "pageid": 8 },
            { "title": "Portal:Frankenstein", "pageid": 9 },
            { "title": "Walden & more", "pageid": 10 }
        ] } });
        let got = parse_wikisource(&reply);
        assert_eq!(got.len(), 2);
        assert_eq!(
            (&got[0]["authors"], &got[0]["year"], &got[0]["summary"]),
            (
                &json!("Mary Shelley"),
                &json!("1831"),
                &json!("Frankenstein")
            )
        );
        assert!(got[0]["fileUrl"].as_str().unwrap().ends_with(
            "&page=Frankenstein%2C_or_the_Modern_Prometheus_%28Revised_Edition%2C_1831%29"
        ));
        assert!(got[1]["fileUrl"]
            .as_str()
            .unwrap()
            .ends_with("page=Walden_%26_more"));
        assert_eq!(got[1]["authors"], "");
    }

    #[test]
    fn gutenbergs_own_feed() {
        let entry = |id: &str, title: &str, content: &str| {
            format!("<entry> <id>https://www.gutenberg.org/ebooks/{id}</id> <title>{title}</title> <content type=\"text\">{content}</content> </entry>")
        };
        let xml = format!(
            "<feed><id>x</id><title>Books: frankenstein</title>{}{}{}{}</feed>",
            entry(
                "authors/search.opds/?query=x",
                "Authors",
                "One author name matches your search."
            ),
            entry(
                "84.opds",
                "Frankenstein; or, The modern Prometheus",
                "Mary Wollstonecraft Shelley"
            ),
            entry(
                "11659.opds",
                "The World's Greatest Books &amp; more",
                "904 downloads"
            ),
            entry("8x.opds", "Bad number", "Nobody"),
        );
        let got = parse_gutenberg_feed(&xml);
        assert_eq!(got.len(), 2);
        assert_eq!(got[0]["authors"], "Mary Wollstonecraft Shelley");
        assert_eq!(
            got[0]["fileUrl"],
            "https://www.gutenberg.org/ebooks/84.epub3.images"
        );
        assert_eq!(
            (&got[1]["title"], &got[1]["authors"]),
            (&json!("The World's Greatest Books & more"), &json!(""))
        );
        assert!(parse_gutenberg_feed("nothing").is_empty());
    }

    #[test]
    fn nothing_is_asked_without_words() {
        assert!(find(&Ask {
            source: "archive".into(),
            words: " () ".into(),
            ..Ask::default()
        })
        .is_err());
        assert!(find(&Ask {
            source: "nowhere".into(),
            words: "x".into(),
            ..Ask::default()
        })
        .is_err());
    }
}
