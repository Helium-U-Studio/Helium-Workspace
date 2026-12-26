//! More book collections (3.7.2, Library › Online › Books), beside those in `books.rs`.
//!
//! Three whose books can be kept, and three that are only read on their own pages, which Helium
//! opens inside itself (`"access": "online"`, no file):
//!
//! - `wellcome`: the Wellcome Collection, medicine and its history. PDF when its licence is an
//!   open one; the others only on its page.
//! - `loc`: the Library of Congress, the books it scanned ("selected digitized books"). PDF.
//! - `openstax`: OpenStax, university textbooks under an open licence. PDF.
//! - `bookshelf`: NCBI Bookshelf, medicine and the life sciences. Read online: most of its books
//!   may be read by anyone but not copied.
//! - `wikibooks`: Wikibooks, textbooks written by volunteers. Read online.
//! - `norway`: the National Library of Norway, only its public-domain books. Read online.
//!
//! Like `books.rs`: only the words that are searched for are sent, and every function blocks on
//! the network, so the command runs it off the window's thread.

use crate::online::{self, be_polite, endpoint, get_text, https, item, s, url_part, xml_text};
use serde_json::Value;

const WELLCOME: &str = "https://api.wellcomecollection.org/catalogue/v2/works";
const LOC: &str = "https://www.loc.gov/books/";
const OPENSTAX: &str = "https://openstax.org/apps/cms/api/v2/pages/";
const NCBI_SEARCH: &str = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi";
const NCBI_SUMMARY: &str = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi";
const WIKIBOOKS: &str = "https://en.wikibooks.org/w/api.php";
const NORWAY: &str = "https://api.nb.no/catalog/v1/items";
/// The smallest page the Library of Congress has.
const LOC_SIZE: u32 = 25;
/// Bookshelf answers with chapters; this many of them become its books (often 10 to 30).
const CHAPTERS: u32 = 60;
const WIKI_SIZE: u32 = 50;

/// What one source found on one page, and whether there is another page.
pub type Found = Result<(Vec<Value>, bool), String>;

fn list<'a>(v: &'a Value, at: &str) -> &'a [Value] {
    v.pointer(at)
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[])
}

/// The first year in a text: "[1541?]" gives "1541".
fn year_in(text: &str) -> &str {
    let b = text.as_bytes();
    (0..b.len().saturating_sub(3))
        .find(|&i| {
            b[i..i + 4].iter().all(u8::is_ascii_digit)
                && (i == 0 || !b[i - 1].is_ascii_digit())
                && b.get(i + 4).is_none_or(|c| !c.is_ascii_digit())
        })
        .map_or("", |i| &text[i..i + 4])
}

/// A name written in small letters: "inui, akio" gives "Inui, Akio".
fn as_name(text: &str) -> String {
    let mut start = true;
    text.chars()
        .map(|c| {
            let up = start && c.is_lowercase();
            start = !c.is_alphanumeric() && c != '\'';
            if up {
                c.to_uppercase().next().unwrap_or(c)
            } else {
                c
            }
        })
        .collect()
}

/// Reads a page of Wellcome's `/works`.
pub fn parse_wellcome(reply: &Value) -> Vec<Value> {
    list(reply, "/results")
        .iter()
        .filter_map(|w| {
            let id = s(w, "id");
            // "Herbal facts and thoughts / by Arnold C. Klebs." – the second half is the author again
            let title = s(w, "title").split(" / ").next().unwrap_or("").trim();
            if title.is_empty() || id.is_empty() || !id.bytes().all(|c| c.is_ascii_alphanumeric()) {
                return None;
            }
            let scan = list(w, "/items")
                .iter()
                .flat_map(|i| list(i, "/locations"))
                .find(|l| {
                    l.pointer("/locationType/id").and_then(Value::as_str)
                        == Some("iiif-presentation")
                        && list(l, "/accessConditions").iter().any(|a| {
                            a.pointer("/status/id")
                                .and_then(Value::as_str)
                                .is_some_and(|st| st == "open" || st == "open-with-advisory")
                        })
                })?;
            let number = s(scan, "url").rsplit('/').next().unwrap_or("");
            let numbered =
                number.starts_with('b') && number[1..].bytes().all(|c| c.is_ascii_alphanumeric());
            let licence = scan
                .pointer("/license/id")
                .and_then(Value::as_str)
                .unwrap_or("");
            // public domain and Creative Commons may be kept; "in copyright" may only be read there
            let free = licence == "pdm" || licence.starts_with("cc-");
            let url = (free && numbered)
                .then(|| https(&format!("https://iiif.wellcomecollection.org/pdf/{number}")))
                .flatten();
            let people = list(w, "/contributors")
                .iter()
                .filter_map(|c| c.pointer("/agent/label").and_then(Value::as_str))
                .take(3)
                .collect::<Vec<_>>()
                .join("; ");
            let date = list(w, "/production")
                .iter()
                .flat_map(|p| list(p, "/dates"))
                .map(|d| year_in(s(d, "label")))
                .find(|y| !y.is_empty())
                .unwrap_or("");
            Some(item(
                "wellcome",
                id,
                title,
                &people,
                date,
                "Wellcome Collection",
                &crate::search::plain_text(s(w, "description")),
                if url.is_some() { "download" } else { "online" },
                url.clone(),
                if url.is_some() { "pdf" } else { "" },
                https(&format!("https://wellcomecollection.org/works/{id}/items")),
                "",
            ))
        })
        .collect()
}

/// Reads a page of the Library of Congress's `?fo=json`. Records without a scan are left out.
pub fn parse_loc(reply: &Value) -> Vec<Value> {
    list(reply, "/results")
        .iter()
        .filter_map(|r| {
            let page = s(r, "url");
            let id = page
                .strip_prefix("https://www.loc.gov/item/")?
                .trim_end_matches('/');
            let title = s(r, "title").trim();
            if id.is_empty()
                || title.is_empty()
                || r.get("access_restricted").and_then(Value::as_bool) != Some(false)
            {
                return None;
            }
            let scan = list(r, "/resources").first()?;
            let pdf = Some(s(scan, "pdf"))
                .filter(|u| u.starts_with("https://tile.loc.gov/") && u.ends_with(".pdf"))
                .and_then(https);
            let people = list(r, "/contributor")
                .iter()
                .filter_map(Value::as_str)
                .take(3)
                .map(as_name)
                .collect::<Vec<_>>()
                .join("; ");
            let about = list(r, "/item/summary")
                .first()
                .and_then(Value::as_str)
                .unwrap_or("");
            let has = pdf.is_some();
            Some(item(
                "loc",
                id,
                title,
                &people,
                year_in(s(r, "date")),
                "Library of Congress",
                &crate::search::plain_text(about),
                if has { "download" } else { "online" },
                pdf,
                if has { "pdf" } else { "" },
                https(page),
                "",
            ))
        })
        .collect()
}

/// Reads OpenStax's list of books. Books being written or taken back are left out.
pub fn parse_openstax(reply: &Value) -> Vec<Value> {
    list(reply, "/items")
        .iter()
        .filter_map(|b| {
            let slug = b.pointer("/meta/slug").and_then(Value::as_str)?;
            let title = s(b, "title").trim();
            if title.is_empty() || !matches!(s(b, "book_state"), "live" | "new_edition_available") {
                return None;
            }
            let pdf = Some(s(b, "high_resolution_pdf_url"))
                .filter(|u| u.starts_with("https://assets.openstax.org/"))
                .and_then(https);
            // read in the browser; its own page when it has no such edition
            let page = Some(s(b, "webview_rex_link"))
                .filter(|u| u.starts_with("https://openstax.org/"))
                .and_then(https)
                .or_else(|| https(&format!("https://openstax.org/details/books/{slug}")));
            let people = list(b, "/authors")
                .iter()
                .filter_map(|a| a.pointer("/value/name").and_then(Value::as_str))
                // "Kirk Rogers, Ph.D." – a title after a comma would be read as a first name
                .map(|n| n.split(',').next().unwrap_or(n).trim())
                .take(3)
                .collect::<Vec<_>>()
                .join("; ");
            let has = pdf.is_some();
            Some(item(
                "openstax",
                slug,
                title,
                &people,
                year_in(s(b, "publish_date")),
                "OpenStax",
                &crate::search::plain_text(s(b, "description")),
                if has { "download" } else { "online" },
                pdf,
                if has { "pdf" } else { "" },
                page,
                "",
            ))
        })
        .collect()
}

/// Turns the chapters Bookshelf found into the books they are in, each once. Books with all the
/// words in their own title come first; otherwise the order is Bookshelf's.
pub fn parse_bookshelf(reply: &Value, ids: &[String], words: &str) -> Vec<Value> {
    let mut seen = std::collections::HashSet::new();
    let mut books: Vec<Value> = ids
        .iter()
        .filter_map(|id| reply.get("result")?.get(id))
        .filter_map(|r| {
            let nbk = s(r, "bookaccessionid");
            let digits = nbk.strip_prefix("NBK")?;
            if digits.is_empty()
                || !digits.bytes().all(|c| c.is_ascii_digit())
                || !seen.insert(nbk.to_string())
            {
                return None;
            }
            let info = s(r, "bookinfo");
            // the book: the parent record, or the main one when the hit is the book itself
            let about = info
                .split_once("<ParentRecord>")
                .or_else(|| info.split_once("<MainRecord>"))
                .map_or("", |(_, rest)| rest);
            let title = xml_text(about, "Title");
            let title = title
                .trim()
                .trim_end_matches('.')
                .trim_end_matches("[Internet]")
                .trim();
            if title.is_empty() {
                return None;
            }
            // "Ballarin L, Rinkevich B, editors." → "L Ballarin; …" is made by the page from "Ballarin, L"
            let people = xml_text(about, "Contributors");
            let people = people
                .trim_end_matches('.')
                .split(", ")
                .filter(|n| !matches!(*n, "editor" | "editors" | "et al" | "authors"))
                .take(3)
                .map(|n| match n.rsplit_once(' ') {
                    Some((last, first)) => format!("{last}, {first}"),
                    None => n.to_string(),
                })
                .collect::<Vec<_>>()
                .join("; ");
            let printed = xml_text(about, "PublicationStatement");
            Some(item(
                "bookshelf",
                nbk,
                title,
                &people,
                year_in(&printed),
                "NCBI Bookshelf",
                printed.trim(),
                "online",
                None,
                "",
                https(&format!("https://www.ncbi.nlm.nih.gov/books/{nbk}/")),
                "",
            ))
        })
        .collect();
    let words: Vec<String> = words
        .to_lowercase()
        .split_whitespace()
        .map(str::to_string)
        .collect();
    books.sort_by_key(|b| {
        let t = s(b, "title").to_lowercase();
        !words.iter().all(|w| t.contains(w.as_str()))
    });
    books
}

/// Reads a MediaWiki search on Wikibooks. A title with a `/` is a chapter of a book, not a book.
pub fn parse_wikibooks(reply: &Value) -> Vec<Value> {
    list(reply, "/query/search")
        .iter()
        .filter_map(|h| {
            let title = s(h, "title").trim();
            if title.is_empty() || title.contains('/') || title.contains(':') {
                return None;
            }
            let id = h.get("pageid").and_then(Value::as_u64)?.to_string();
            Some(item(
                "wikibooks",
                &id,
                title,
                "",
                "",
                "Wikibooks",
                "", // the found words are the page's menu, not about the book
                "online",
                None,
                "",
                https(&format!(
                    "https://en.wikibooks.org/wiki/{}",
                    url_part(&title.replace(' ', "_"))
                )),
                "",
            ))
        })
        .collect()
}

/// Reads the National Library of Norway's catalogue. Only what anyone anywhere may read.
pub fn parse_norway(reply: &Value) -> Vec<Value> {
    list(reply, "/_embedded/items")
        .iter()
        .filter_map(|b| {
            let access = b.get("accessInfo")?;
            if access.get("isPublicDomain").and_then(Value::as_bool) != Some(true)
                || s(access, "accessAllowedFrom") != "EVERYWHERE"
            {
                return None;
            }
            let meta = b.get("metadata")?;
            let urn = meta.pointer("/identifiers/urn").and_then(Value::as_str)?;
            let known = urn.starts_with("URN:NBN:no-nb_")
                && urn
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b":-_".contains(&c));
            let title = s(meta, "title").trim();
            if !known || title.is_empty() {
                return None;
            }
            let people = list(meta, "/creators")
                .iter()
                .filter_map(Value::as_str)
                .take(3)
                .collect::<Vec<_>>()
                .join("; ");
            let issued = meta
                .pointer("/originInfo/issued")
                .and_then(Value::as_str)
                .unwrap_or("");
            Some(item(
                "norway",
                urn,
                title,
                &people,
                year_in(issued),
                "National Library of Norway",
                "",
                "online",
                None,
                "",
                https(&format!("https://www.nb.no/items/{urn}")),
                "",
            ))
        })
        .collect()
}

fn ask(
    real: &'static str,
    source: &'static str,
    who: &str,
    query: &[(&'static str, String)],
) -> Result<Value, String> {
    be_polite(source);
    serde_json::from_str(&get_text(&endpoint(real, source), query, who)?)
        .map_err(|_| format!("{who} sent a reply that could not be read."))
}

/// One page from one of these collections; `None` when the name is not one of theirs. `words` and
/// `subject` are clean already (`books::find`); at least one of them is there.
pub fn find(source: &str, words: &str, subject: &str, page: u32) -> Option<Found> {
    let what = if words.is_empty() { subject } else { words };
    Some(match source {
        "wellcome" => wellcome(what, page),
        "loc" => loc(what, page),
        "openstax" => openstax(what, page),
        "bookshelf" => bookshelf(what, page),
        "wikibooks" => wikibooks(what, page),
        // its subjects are Norwegian words: the page's English ones would find next to nothing
        "norway" if words.is_empty() => Ok((Vec::new(), false)),
        "norway" => norway(words, page),
        _ => return None,
    })
}

fn wellcome(what: &str, page: u32) -> Found {
    let reply = ask(
        WELLCOME,
        "wellcome",
        "The Wellcome Collection",
        &[
            ("query", what.into()),
            ("workType", "a".into()),
            ("items.locations.locationType", "iiif-presentation".into()),
            (
                "items.locations.accessConditions.status",
                "open,open-with-advisory".into(),
            ),
            ("include", "items,contributors,production".into()),
            ("pageSize", online::PAGE_SIZE.to_string()),
            ("page", page.to_string()),
        ],
    )?;
    let more = reply.get("nextPage").is_some_and(Value::is_string);
    Ok((parse_wellcome(&reply), more))
}

fn loc(what: &str, page: u32) -> Found {
    let reply = ask(
        LOC,
        "loc",
        "The Library of Congress",
        &[
            ("q", what.into()),
            ("fo", "json".into()),
            ("fa", "partof:selected digitized books".into()),
            ("at", "results,pagination".into()),
            ("c", LOC_SIZE.to_string()),
            ("sp", page.to_string()),
        ],
    )?;
    let more = reply
        .pointer("/pagination/next")
        .is_some_and(Value::is_string);
    Ok((parse_loc(&reply), more))
}

fn openstax(what: &str, page: u32) -> Found {
    let size = online::PAGE_SIZE;
    let reply = ask(OPENSTAX, "openstax", "OpenStax", &[
        ("type", "books.Book".into()),
        ("fields", "title,book_state,high_resolution_pdf_url,webview_rex_link,description,authors,publish_date".into()),
        ("search", what.into()),
        ("limit", size.to_string()),
        ("offset", ((page - 1) * size).to_string()),
    ])?;
    let all = reply
        .pointer("/meta/total_count")
        .and_then(Value::as_u64)
        .unwrap_or(0);
    Ok((parse_openstax(&reply), all > u64::from(page * size)))
}

fn bookshelf(what: &str, page: u32) -> Found {
    let who = "NCBI Bookshelf";
    let common = |more: Vec<(&'static str, String)>| {
        let mut q: Vec<(&'static str, String)> = vec![
            ("db", "books".into()),
            ("retmode", "json".into()),
            ("tool", online::TOOL_NAME.into()),
        ];
        q.extend(more);
        q
    };
    let found = ask(
        NCBI_SEARCH,
        "bookshelf",
        who,
        &common(vec![
            ("term", format!("({what}) AND book[ResourceType]")),
            ("sort", "relevance".into()),
            ("retmax", CHAPTERS.to_string()),
            ("retstart", ((page - 1) * CHAPTERS).to_string()),
        ]),
    )?;
    let ids = online::parse_pubmed_ids(&found);
    if ids.is_empty() {
        return Ok((Vec::new(), false));
    }
    let more = found
        .pointer("/esearchresult/count")
        .and_then(Value::as_str)
        .and_then(|n| n.parse::<u64>().ok())
        .is_some_and(|n| n > u64::from(page * CHAPTERS));
    let reply = ask(
        NCBI_SUMMARY,
        "bookshelf-books",
        who,
        &common(vec![("id", ids.join(","))]),
    )?;
    Ok((parse_bookshelf(&reply, &ids, what), more))
}

fn wikibooks(what: &str, page: u32) -> Found {
    let reply = ask(
        WIKIBOOKS,
        "wikibooks",
        "Wikibooks",
        &[
            ("action", "query".into()),
            ("list", "search".into()),
            (
                "srsearch",
                format!("intitle:{}", what.replace(' ', " intitle:")),
            ),
            ("srnamespace", "0".into()),
            ("srlimit", WIKI_SIZE.to_string()),
            ("sroffset", ((page - 1) * WIKI_SIZE).to_string()),
            ("format", "json".into()),
        ],
    )?;
    let more = reply.pointer("/continue/sroffset").is_some();
    Ok((parse_wikibooks(&reply), more))
}

fn norway(words: &str, page: u32) -> Found {
    let reply = ask(
        NORWAY,
        "norway",
        "The National Library of Norway",
        &[
            ("q", words.into()),
            ("filter", "mediatype:bøker".into()),
            ("filter", "contentClasses:publicdomain".into()),
            ("digitalAccessibleOnly", "true".into()),
            ("size", online::PAGE_SIZE.to_string()),
            ("page", (page - 1).to_string()),
        ],
    )?;
    let more = reply.pointer("/_links/next").is_some();
    Ok((parse_norway(&reply), more))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    // the replies below are cut from what each service sent on 26 December 2026

    #[test]
    fn years_and_names() {
        assert_eq!(
            (
                year_in("[1541?]"),
                year_in("London, 1869."),
                year_in("n.d.")
            ),
            ("1541", "1869", "")
        );
        assert_eq!((year_in("20031"), year_in("é 1920")), ("", "1920"));
        assert_eq!(as_name("inui, akio"), "Inui, Akio");
        assert_eq!(as_name("o'neil, éva"), "O'neil, Éva");
    }

    #[test]
    fn wellcome_keeps_the_licence() {
        let work = |id: &str, licence: &str, status: &str| {
            json!({ "id": id, "title": "Herbal facts and thoughts / by Arnold C. Klebs.", "contributors": [{ "agent": { "label": "Arnold Klebs" } }],
                "production": [{ "dates": [{ "label": "[1925]" }] }],
                "items": [{ "locations": [{ "locationType": { "id": "closed-stores" } },
                    { "url": "https://iiif.wellcomecollection.org/presentation/v2/b33456252", "license": { "id": licence }, "locationType": { "id": "iiif-presentation" }, "accessConditions": [{ "status": { "id": status } }] }] }] })
        };
        let got = parse_wellcome(
            &json!({ "results": [work("cxs4aztp", "pdm", "open"), work("abc", "inc", "open"), work("def", "pdm", "restricted"), { "id": "../x", "title": "Bad" }] }),
        );
        assert_eq!(got.len(), 2);
        assert_eq!(
            (&got[0]["title"], &got[0]["authors"], &got[0]["year"]),
            (
                &json!("Herbal facts and thoughts"),
                &json!("Arnold Klebs"),
                &json!("1925")
            )
        );
        assert_eq!(
            got[0]["fileUrl"],
            "https://iiif.wellcomecollection.org/pdf/b33456252"
        );
        assert_eq!(
            (&got[1]["access"], &got[1]["fileUrl"]),
            (&json!("online"), &Value::Null)
        );
        assert_eq!(
            got[1]["pageUrl"],
            "https://wellcomecollection.org/works/abc/items"
        );
    }

    #[test]
    fn congress_gives_its_scans_only() {
        let pdf = "https://tile.loc.gov/storage-services/public/gdcmassbookdig/x/x.pdf";
        let got = parse_loc(&json!({ "results": [
            { "url": "https://www.loc.gov/item/07010234/", "title": "Our family physician", "date": "1869", "access_restricted": false, "contributor": ["goodman, j. s."], "resources": [{ "pdf": pdf }] },
            { "url": "https://www.loc.gov/item/1/", "title": "Pictures only", "access_restricted": false, "resources": [{ "pdf": "https://evil.example/x.pdf" }] },
            { "url": "https://www.loc.gov/item/2/", "title": "Locked", "access_restricted": true, "resources": [{ "pdf": pdf }] },
            { "url": "//lccn.loc.gov/2016946606", "title": "A record", "access_restricted": false, "resources": [] }
        ] }));
        assert_eq!(got.len(), 2);
        assert_eq!(
            (&got[0]["fileUrl"], &got[0]["authors"], &got[0]["id"]),
            (&json!(pdf), &json!("Goodman, J. S."), &json!("07010234"))
        );
        assert_eq!(got[1]["access"], "online");
    }

    #[test]
    fn openstax_books_that_are_out() {
        let got = parse_openstax(&json!({ "items": [
            { "meta": { "slug": "microbiology" }, "title": "Microbiology", "book_state": "live", "publish_date": "2016-11-01", "description": "<p>For <i>students</i></p>",
              "authors": [{ "value": { "name": "Nina Parker, Ph.D." } }], "high_resolution_pdf_url": "https://assets.openstax.org/a/microbiology_-_WEB.pdf", "webview_rex_link": "https://openstax.org/books/microbiology/pages/1-introduction" },
            { "meta": { "slug": "soon" }, "title": "Soon", "book_state": "coming_soon" },
            { "meta": { "slug": "old" }, "title": "Old", "book_state": "retired" }
        ] }));
        assert_eq!(got.len(), 1);
        assert_eq!(
            (&got[0]["authors"], &got[0]["year"], &got[0]["summary"]),
            (
                &json!("Nina Parker"),
                &json!("2016"),
                &json!("For students")
            )
        );
        assert_eq!(
            got[0]["pageUrl"],
            "https://openstax.org/books/microbiology/pages/1-introduction"
        );
    }

    #[test]
    fn bookshelf_chapters_become_books() {
        let hit = |nbk: &str, book: &str| json!({ "bookaccessionid": nbk, "bookinfo": format!("<Info><Citation><MainRecord><Title>A chapter.</Title><Contributors>Nobody N.</Contributors></MainRecord><ParentRecord><Title>{book}</Title><Contributors>Lapage SP, Sneath PHA, Lessel EF, et al., editors.</Contributors><PublicationStatement>Washington (DC): ASM Press; 1992.</PublicationStatement></ParentRecord></Citation></Info>") });
        let reply = json!({ "result": { "uids": ["1", "2", "3", "4", "5"],
            "1": hit("NBK8817", "International Code of Nomenclature of Bacteria: Bacteriological Code, 1990 Revision."),
            "2": hit("NBK8817", "International Code of Nomenclature of Bacteria: Bacteriological Code, 1990 Revision."),
            "3": hit("NBK7627", "Medical Microbiology [Internet]."), "4": hit("../x", "Bad"),
            "5": { "bookaccessionid": "NBK5", "bookinfo": "<Info><Citation><MainRecord><Title>The book &amp; itself.</Title></MainRecord></Citation></Info>" } } });
        let ids: Vec<String> = ["1", "2", "3", "4", "5", "9"].map(String::from).to_vec();
        let got = parse_bookshelf(&reply, &ids, "microbiology");
        assert_eq!(
            got.iter().map(|b| s(b, "title")).collect::<Vec<_>>(),
            [
                "Medical Microbiology",
                "International Code of Nomenclature of Bacteria: Bacteriological Code, 1990 Revision",
                "The book & itself"
            ]
        );
        assert_eq!(
            (&got[0]["authors"], &got[0]["year"], &got[0]["access"]),
            (
                &json!("Lapage, SP; Sneath, PHA; Lessel, EF"),
                &json!("1992"),
                &json!("online")
            )
        );
        assert_eq!(
            got[0]["pageUrl"],
            "https://www.ncbi.nlm.nih.gov/books/NBK7627/"
        );
    }

    #[test]
    fn wikibooks_and_norway_are_read_on_their_pages() {
        let got = parse_wikibooks(
            &json!({ "query": { "search": [{ "title": "Cell Biology", "pageid": 75, "snippet": "Glossary" }, { "title": "General Biology/Additional Material", "pageid": 2 }] } }),
        );
        assert_eq!(got.len(), 1);
        assert_eq!(
            got[0]["pageUrl"],
            "https://en.wikibooks.org/wiki/Cell_Biology"
        );
        let book = |free: bool, from: &str, urn: &str| json!({ "accessInfo": { "isPublicDomain": free, "accessAllowedFrom": from }, "metadata": { "title": "Ibsen. I", "creators": ["Ibsen, Henrik"], "identifiers": { "urn": urn }, "originInfo": { "issued": "1920" } } });
        let urn = "URN:NBN:no-nb_digibok_2010093020005";
        let got = parse_norway(
            &json!({ "_embedded": { "items": [book(true, "EVERYWHERE", urn), book(false, "EVERYWHERE", urn), book(true, "NORWAY", urn), book(true, "EVERYWHERE", "URN:NBN:no-nb_x/../y")] } }),
        );
        assert_eq!(got.len(), 1);
        assert_eq!(
            got[0]["pageUrl"],
            "https://www.nb.no/items/URN:NBN:no-nb_digibok_2010093020005"
        );
        assert_eq!(got[0]["fileUrl"], Value::Null);
    }

    #[test]
    fn a_bad_reply_gives_nothing() {
        for reply in [
            json!(null),
            json!([]),
            json!({ "results": 4, "items": "x" }),
        ] {
            assert!(parse_wellcome(&reply).is_empty() && parse_loc(&reply).is_empty());
            assert!(parse_openstax(&reply).is_empty() && parse_norway(&reply).is_empty());
            assert!(parse_wikibooks(&reply).is_empty());
            assert!(parse_bookshelf(&reply, &["1".into()], "x").is_empty());
        }
        assert!(find("nowhere", "x", "", 1).is_none());
    }
}
