//! The online library: search open literature services and download what is free to keep.
//!
//! This is one of the few parts of the app that uses the internet. Nothing here runs unless the
//! user has turned the online library on, and every call is started by something they did
//! (a search, a download, opening the hot-topics page). No account, key or personal data is
//! sent: only the search words.
//!
//! Sources (each can be switched off on its own):
//! - `europepmc`: Europe PMC, which carries PubMed's records and PubMed Central's full texts
//! - `arxiv`: arXiv preprints (physics, maths, computing, quantitative biology…)
//! - `gutenberg`: Project Gutenberg's public-domain books, through the Gutendex catalogue
//! - `pubmed`: PubMed itself, through NCBI's E-utilities (records and links, no abstracts)
//! - `crossref`: Crossref, the DOI registry: journals and books from every field
//! - `doaj`: the Directory of Open Access Journals: open-access articles only
//! - `openlibrary`: Open Library's catalogue of books, with scans held by the Internet Archive
//!
//! Unpaywall is used differently: given a DOI, it says whether a free copy exists anywhere.
//! It asks for an email address with each request, so it is only called once the user has
//! typed one in.
//!
//! Every result is reduced to one shape with an `access` value the page can filter on:
//! - `download`: a file can be saved into the Library and read offline
//! - `online`: free to read, but only on the web (no file to keep)
//! - `paid`: the publisher's page is the only route; it may ask for payment or a login
//! - `listing`: a record only (title, authors, abstract): nothing to open
//!
//! Threads: every function here blocks on the network and is called from Tauri's async pool,
//! never the window thread. The only shared state is the per-source "last request" clock.

use serde_json::{json, Value};
use std::{
    io::Read,
    path::Path,
    sync::Mutex,
    time::{Duration, Instant},
};

const EUROPEPMC_SEARCH: &str = "https://www.ebi.ac.uk/europepmc/webservices/rest/search";
const ARXIV_QUERY: &str = "https://export.arxiv.org/api/query";
pub(crate) const GUTENDEX_BOOKS: &str = "https://gutendex.com/books";
/// Results asked for per search, per source.
pub const PAGE_SIZE: u32 = 20;
const TIMEOUT: Duration = Duration::from_secs(20);
/// arXiv asks for three seconds between calls; the others get a short gap as plain courtesy.
const ARXIV_GAP: Duration = Duration::from_secs(3);
const DEFAULT_GAP: Duration = Duration::from_millis(400);
/// Largest reply to a search that is read (a normal one is under 300 KB).
const MAX_SEARCH_BYTES: u64 = 8 * 1024 * 1024;
/// Largest file a download will save.
pub const MAX_DOWNLOAD_BYTES: u64 = 200 * 1024 * 1024;
const MAX_QUERY_CHARS: usize = 300;
const MAX_ABSTRACT_CHARS: usize = 4000;
pub const SOURCES: &[&str] = &[
    "europepmc",
    "arxiv",
    "gutenberg",
    "pubmed",
    "crossref",
    "doaj",
    "openlibrary",
    "inspire",
    "preprints",
    "stackexchange",
    "devforum",
    "ads",
    "mdn",
];
/// NASA ADS (astronomy and physics): needs the user's own API token, kept in the system's
/// credential store (Windows) or for this run only (elsewhere). https://ui.adsabs.harvard.edu/help/api/
const ADS_SEARCH: &str = "https://api.adsabs.harvard.edu/v1/search/query";
const ADS_CRED: &str = "Helium Workspace NASA ADS token";
const ADS_TOKEN_MAX: usize = 200;
/// MDN Web Docs (JavaScript, HTML, CSS and web APIs): its public search
const MDN_SEARCH: &str = "https://developer.mozilla.org/api/v1/search";
const INSPIRE_LITERATURE: &str = "https://inspirehep.net/api/literature";
const STACKEXCHANGE_SEARCH: &str = "https://api.stackexchange.com/2.3/search/advanced";
const DEVFORUM: &str = "https://devforum.roblox.com";
const EUTILS: &str = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const CROSSREF_WORKS: &str = "https://api.crossref.org/works";
/// How far back "newest" looks in Crossref.
const CROSSREF_NEW_YEARS: i64 = 2;

/// Today's date `years` years ago as `YYYY-MM-DD` (UTC), from the system clock.
fn date_years_ago(years: i64) -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let (y, m, d) = civil_from_days(secs.div_euclid(86_400));
    // 29 February goes to the 28th in a year without it
    let d = if m == 2 && d == 29 { 28 } else { d };
    format!("{:04}-{m:02}-{d:02}", y - years)
}

/// Days since 1970-01-01 to a calendar date (Howard Hinnant's algorithm).
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (yoe + era * 400 + i64::from(m <= 2), m, d)
}
const DOAJ_ARTICLES: &str = "https://doaj.org/api/search/articles";
pub(crate) const OPENLIBRARY_FIELDS: &str =
    "key,title,author_name,first_publish_year,has_fulltext,public_scan_b,ebook_access,ia";
pub(crate) const OPENLIBRARY_SEARCH: &str = "https://openlibrary.org/search.json";
const UNPAYWALL: &str = "https://api.unpaywall.org/v2";
/// The name this app gives NCBI, which asks every caller to say who it is.
pub(crate) const TOOL_NAME: &str = "HeliumWorkspace";

static LAST_CALL: Mutex<Vec<(&'static str, Instant)>> = Mutex::new(Vec::new());

/// Waits until the source's minimum gap since its last call has passed.
pub(crate) fn be_polite(source: &'static str) {
    let gap = if source == "arxiv" {
        ARXIV_GAP
    } else {
        DEFAULT_GAP
    };
    let wait = {
        let Ok(mut calls) = LAST_CALL.lock() else {
            return;
        };
        let now = Instant::now();
        let wait = calls
            .iter()
            .find(|(s, _)| *s == source)
            .map(|(_, at)| gap.saturating_sub(now.duration_since(*at)))
            .unwrap_or_default();
        calls.retain(|(s, _)| *s != source);
        calls.push((source, now + wait));
        wait
    };
    if !wait.is_zero() {
        std::thread::sleep(wait);
    }
}

/// In scripted test runs the services are stood in for by a local server.
pub(crate) fn endpoint(real: &'static str, _source: &str) -> String {
    #[cfg(feature = "e2e")]
    if let Ok(base) = std::env::var("CAL_TEST_ONLINE_BASE") {
        return format!("{base}/{_source}");
    }
    real.to_string()
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(TIMEOUT))
        .user_agent(concat!(
            "HeliumWorkspace/",
            env!("CARGO_PKG_VERSION"),
            " (desktop app; offline-first library)"
        ))
        .build()
        .into()
}

fn net_error(e: ureq::Error, who: &str) -> String {
    match e {
        ureq::Error::StatusCode(429) => {
            format!("{who} is busy and asked us to slow down. Try again in a minute.")
        }
        ureq::Error::StatusCode(code) => format!("{who} answered with an error ({code})."),
        ureq::Error::Timeout(_)
        | ureq::Error::Io(_)
        | ureq::Error::HostNotFound
        | ureq::Error::ConnectionFailed => "offline".into(),
        other => format!("{who} could not be reached ({other})."),
    }
}

pub(crate) fn get_text(url: &str, query: &[(&str, String)], who: &str) -> Result<String, String> {
    get_text_within(url, query, who, TIMEOUT)
}

/// `get_text` for a service that has a second one to fall back on: it is not waited for as long.
pub(crate) fn get_text_within(
    url: &str,
    query: &[(&str, String)],
    who: &str,
    wait: Duration,
) -> Result<String, String> {
    let mut req = agent().get(url).config().timeout_global(Some(wait)).build();
    for (k, v) in query {
        req = req.query(k, v);
    }
    let mut resp = req.call().map_err(|e| net_error(e, who))?;
    let mut text = String::new();
    resp.body_mut()
        .as_reader()
        .take(MAX_SEARCH_BYTES)
        .read_to_string(&mut text)
        .map_err(|e| format!("{who} sent a reply that could not be read ({e})."))?;
    Ok(text)
}

/// Like get_text, with an Authorization header (ADS)
fn get_text_auth(
    url: &str,
    query: &[(&str, String)],
    token: &str,
    who: &str,
) -> Result<String, String> {
    let mut req = agent()
        .get(url)
        .header("Authorization", &format!("Bearer {token}"));
    for (k, v) in query {
        req = req.query(k, v);
    }
    let mut resp = req.call().map_err(|e| match e {
        ureq::Error::StatusCode(401) | ureq::Error::StatusCode(403) => {
            format!("{who} did not accept your API token. Check it in Settings › Online.")
        }
        other => net_error(other, who),
    })?;
    let mut text = String::new();
    resp.body_mut()
        .as_reader()
        .take(MAX_SEARCH_BYTES)
        .read_to_string(&mut text)
        .map_err(|e| format!("{who} sent a reply that could not be read ({e})."))?;
    Ok(text)
}

// ---- the NASA ADS token: Credential Manager on Windows, memory elsewhere ----
#[cfg(not(target_os = "windows"))]
static ADS_TOKEN: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
/// Keeps the token (letters, digits and - _ only, as ADS issues them)
pub fn ads_set_token(token: &str) -> Result<(), String> {
    let t = token.trim();
    if t.is_empty()
        || t.len() > ADS_TOKEN_MAX
        || !t
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("That does not look like an ADS API token (letters and numbers, from your ADS account settings).".into());
    }
    #[cfg(target_os = "windows")]
    {
        crate::mail::win::write(ADS_CRED, "ads", t)
            .map_err(|_| "Windows would not store the token in Credential Manager.".to_string())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = ADS_CRED;
        *ADS_TOKEN.lock().map_err(|_| "token store broken")? = Some(t.to_string());
        Ok(())
    }
}
pub fn ads_token() -> Option<String> {
    #[cfg(feature = "e2e")]
    if let Ok(t) = std::env::var("CAL_TEST_ADS_TOKEN") {
        return Some(t);
    }
    #[cfg(target_os = "windows")]
    {
        crate::mail::win::read(ADS_CRED).map(|(_, t)| t)
    }
    #[cfg(not(target_os = "windows"))]
    {
        ADS_TOKEN.lock().ok()?.clone()
    }
}
pub fn ads_forget() {
    #[cfg(target_os = "windows")]
    crate::mail::win::delete(ADS_CRED);
    #[cfg(not(target_os = "windows"))]
    if let Ok(mut t) = ADS_TOKEN.lock() {
        *t = None;
    }
}

/// Reads an ADS search reply: response.docs with title (a list), author, year, bibcode, doi, pub
pub fn parse_ads(reply: &Value) -> Vec<Value> {
    let docs = reply
        .pointer("/response/docs")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    docs.iter()
        .filter_map(|d| {
            let bibcode = s(d, "bibcode");
            if bibcode.is_empty() || !bibcode.chars().all(|c| c.is_ascii_graphic()) {
                return None;
            }
            let first = |k: &str| {
                d.get(k)
                    .and_then(Value::as_array)
                    .and_then(|a| a.first())
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string()
            };
            let title = crate::search::plain_text(&first("title"));
            if title.is_empty() {
                return None;
            }
            let authors: Vec<&str> = d
                .get("author")
                .and_then(Value::as_array)
                .map(|a| a.iter().filter_map(Value::as_str).take(6).collect())
                .unwrap_or_default();
            let doi = first("doi");
            let page = format!(
                "https://ui.adsabs.harvard.edu/abs/{}/abstract",
                url_part(bibcode)
            );
            Some(item(
                "ads",
                bibcode,
                &title,
                &authors.join(", "),
                s(d, "year"),
                s(d, "pub"),
                &crate::search::plain_text(s(d, "abstract")),
                "online",
                None,
                "",
                Some(page),
                &doi,
            ))
        })
        .collect()
}
/// Reads an MDN search reply: documents with title, mdn_url and summary
pub fn parse_mdn(reply: &Value) -> Vec<Value> {
    let docs = reply
        .get("documents")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    docs.iter()
        .filter_map(|d| {
            let path = s(d, "mdn_url");
            if !path.starts_with('/') || path.contains("..") {
                return None;
            }
            let title = crate::search::plain_text(s(d, "title"));
            if title.is_empty() {
                return None;
            }
            Some(item(
                "mdn",
                path,
                &title,
                "",
                "",
                "MDN Web Docs",
                &crate::search::plain_text(s(d, "summary")),
                "online",
                None,
                "",
                Some(format!("https://developer.mozilla.org{path}")),
                "",
            ))
        })
        .collect()
}
/// Percent-encodes anything but unreserved characters (an ADS bibcode in a path)
pub(crate) fn url_part(t: &str) -> String {
    t.bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || b"-._~".contains(&b) {
                (b as char).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect()
}

pub(crate) fn clean_query(q: &str) -> String {
    q.chars()
        .filter(|c| !c.is_control())
        .take(MAX_QUERY_CHARS)
        .collect::<String>()
        .trim()
        .to_string()
}

fn clip(text: &str, max: usize) -> String {
    let one_line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if one_line.chars().count() <= max {
        return one_line;
    }
    let mut out: String = one_line.chars().take(max).collect();
    out.push('…');
    out
}

/// Only plain https web addresses are passed on to the page or downloaded from.
pub(crate) fn https(url: &str) -> Option<String> {
    let url = url.trim();
    let fixed = match url.strip_prefix("http://") {
        // these services still hand out http:// links to pages that are served over https
        Some(rest) => format!("https://{rest}"),
        None => url.to_string(),
    };
    let ok = fixed.starts_with("https://")
        && fixed.len() > "https://".len() + 3
        && !fixed.contains(char::is_whitespace)
        && !fixed.contains(['"', '<', '>', '\\']);
    ok.then_some(fixed)
}

pub(crate) fn s<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn item(
    source: &str,
    id: &str,
    title: &str,
    authors: &str,
    year: &str,
    venue: &str,
    summary: &str,
    access: &str,
    file_url: Option<String>,
    file_ext: &str,
    page_url: Option<String>,
    doi: &str,
) -> Value {
    json!({
        "source": source, "id": id, "title": clip(title, 400), "authors": clip(authors, 300),
        "year": year, "venue": clip(venue, 200), "summary": clip(summary, MAX_ABSTRACT_CHARS),
        "access": access, "fileUrl": file_url, "fileExt": file_ext, "pageUrl": page_url, "doi": doi,
    })
}

// ------------------------------------------------------------------ INSPIRE (high-energy physics)

fn arxiv_id_ok(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 40
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "./-".contains(c))
        && !id.contains("..")
        && !id.starts_with('/')
}

/// Reads an INSPIRE `literature` search reply. A paper with an arXiv copy downloads as that
/// PDF; one with only a DOI points at the publisher; the rest are INSPIRE's own records.
pub fn parse_inspire(reply: &Value) -> Vec<Value> {
    let hits = reply
        .pointer("/hits/hits")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let first = |m: &Value, list: &str, key: &str| {
        m.get(list)
            .and_then(Value::as_array)
            .and_then(|a| a.iter().map(|x| s(x, key)).find(|v| !v.is_empty()))
            .unwrap_or("")
            .to_string()
    };
    hits.iter()
        .filter_map(|h| {
            let m = h.get("metadata")?;
            let id = m
                .get("control_number")
                .and_then(Value::as_u64)
                .map(|n| n.to_string())
                .or_else(|| h.get("id").and_then(|v| v.as_str().map(str::to_string)))?;
            let title = first(m, "titles", "title");
            if title.is_empty() || !id.chars().all(|c| c.is_ascii_digit()) {
                return None;
            }
            let all = m
                .get("authors")
                .and_then(Value::as_array)
                .map(Vec::as_slice)
                .unwrap_or(&[]);
            let mut authors: Vec<String> = all
                .iter()
                .take(6)
                .map(|a| {
                    // INSPIRE writes "Family, Given"
                    let n = s(a, "full_name");
                    match n.split_once(", ") {
                        Some((family, given)) => format!("{given} {family}"),
                        None => n.to_string(),
                    }
                })
                .filter(|n| !n.is_empty())
                .collect();
            if all.len() > 6 {
                authors.push(format!("and {} others", all.len() - 6));
            }
            let arxiv = first(m, "arxiv_eprints", "value");
            let doi = first(m, "dois", "value");
            let year = s(m, "earliest_date").get(..4).unwrap_or("").to_string();
            let venue = match first(m, "publication_info", "journal_title") {
                v if v.is_empty() && !arxiv.is_empty() => "arXiv".to_string(),
                v => v,
            };
            let (access, file, page) = if arxiv_id_ok(&arxiv) {
                (
                    "download",
                    https(&format!("https://arxiv.org/pdf/{arxiv}")),
                    https(&format!("https://arxiv.org/abs/{arxiv}")),
                )
            } else if !doi.is_empty() {
                ("paid", None, https(&format!("https://doi.org/{doi}")))
            } else {
                (
                    "listing",
                    None,
                    https(&format!("https://inspirehep.net/literature/{id}")),
                )
            };
            Some(item(
                "inspire",
                &id,
                &crate::search::plain_text(&title),
                &authors.join(", "),
                &year,
                &venue,
                &crate::search::plain_text(&first(m, "abstracts", "value")),
                access,
                file,
                "pdf",
                page,
                &doi,
            ))
        })
        .collect()
}

// ------------------------------------------------------------------ Stack Exchange and the Roblox DevForum

/// Reads a Stack Exchange `search/advanced` reply. Questions are read on the site itself.
pub fn parse_stackexchange(reply: &Value) -> Vec<Value> {
    let items = reply
        .get("items")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    items
        .iter()
        .filter_map(|q| {
            let id = q.get("question_id").and_then(Value::as_u64)?.to_string();
            let title = crate::search::plain_text(&unescape(s(q, "title")));
            let link = https(s(q, "link"))?;
            if title.is_empty() || !link.starts_with("https://stackoverflow.com/") {
                return None;
            }
            let answers = q.get("answer_count").and_then(Value::as_u64).unwrap_or(0);
            let score = q.get("score").and_then(Value::as_i64).unwrap_or(0);
            let tags = q
                .get("tags")
                .and_then(Value::as_array)
                .map(|t| {
                    t.iter()
                        .filter_map(Value::as_str)
                        .take(5)
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .unwrap_or_default();
            let solved = q.get("is_answered").and_then(Value::as_bool) == Some(true);
            let year = q
                .get("creation_date")
                .and_then(Value::as_i64)
                .map(|t| (1970 + t / 31_556_952).to_string())
                .unwrap_or_default();
            let summary = format!(
                "{answers} answer{}{} · score {score}{}",
                if answers == 1 { "" } else { "s" },
                if solved { ", answered" } else { "" },
                if tags.is_empty() {
                    String::new()
                } else {
                    format!(" · {tags}")
                }
            );
            Some(item(
                "stackexchange",
                &id,
                &title,
                &unescape(
                    q.pointer("/owner/display_name")
                        .and_then(Value::as_str)
                        .unwrap_or(""),
                ),
                &year,
                "Stack Overflow",
                &summary,
                "online",
                None,
                "",
                Some(link),
                "",
            ))
        })
        .collect()
}

/// Reads a Discourse `search.json` reply (the Roblox Developer Forum runs Discourse). Topics
/// carry the title and address; the matching post carries a short extract.
pub fn parse_discourse(reply: &Value, host: &str, source: &str, venue: &str) -> Vec<Value> {
    let topics = reply
        .get("topics")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let posts = reply
        .get("posts")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    topics
        .iter()
        .filter_map(|t| {
            let id = t.get("id").and_then(Value::as_u64)?;
            let title = crate::search::plain_text(&unescape(s(t, "title")));
            let slug = s(t, "slug");
            if title.is_empty() || !slug.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
                return None;
            }
            let post = posts
                .iter()
                .find(|p| p.get("topic_id").and_then(Value::as_u64) == Some(id));
            let blurb = post
                .map(|p| crate::search::plain_text(&unescape(s(p, "blurb"))))
                .unwrap_or_default();
            let who = post
                .map(|p| s(p, "username").to_string())
                .unwrap_or_default();
            let year = s(t, "created_at").get(..4).unwrap_or("").to_string();
            let slug = if slug.is_empty() { "topic" } else { slug };
            Some(item(
                source,
                &id.to_string(),
                &title,
                &who,
                &year,
                venue,
                &blurb,
                "online",
                None,
                "",
                https(&format!("{host}/t/{slug}/{id}")),
                "",
            ))
        })
        .collect()
}

// ------------------------------------------------------------------ Europe PMC (PubMed, PMC)

/// Reads a Europe PMC `search` reply (`format=json`, `resultType=core`).
///
/// Access is worked out from `fullTextUrlList`: each link carries an `availabilityCode`
/// ("OA" open access, "F" free, "S" subscription) and a `documentStyle` ("pdf", "html", "doi").
pub fn parse_europepmc(reply: &Value) -> Vec<Value> {
    let results = reply
        .pointer("/resultList/result")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    results
        .iter()
        .filter_map(|r| {
            let id = s(r, "id");
            let title = s(r, "title");
            if id.is_empty() || title.is_empty() {
                return None;
            }
            let links = r
                .pointer("/fullTextUrlList/fullTextUrl")
                .and_then(Value::as_array)
                .map(Vec::as_slice)
                .unwrap_or(&[]);
            let free = |l: &&Value| matches!(s(l, "availabilityCode"), "OA" | "F");
            let pdf = links
                .iter()
                .filter(free)
                .find(|l| s(l, "documentStyle") == "pdf")
                .and_then(|l| https(s(l, "url")));
            let others: Vec<String> = links
                .iter()
                .filter(free)
                .filter(|l| s(l, "documentStyle") == "pdf")
                .filter_map(|l| https(s(l, "url")))
                .filter(|u| Some(u) != pdf.as_ref())
                .collect();
            let free_page = links
                .iter()
                .filter(free)
                .find(|l| s(l, "documentStyle") != "pdf")
                .and_then(|l| https(s(l, "url")));
            let any_page = links.iter().find_map(|l| https(s(l, "url")));
            let doi = s(r, "doi");
            let doi_page = (!doi.is_empty())
                .then(|| https(&format!("https://doi.org/{doi}")))
                .flatten();
            let record_page = https(&format!(
                "https://europepmc.org/article/{}/{}",
                s(r, "source"),
                id
            ));
            let (access, page) = if pdf.is_some() {
                ("download", free_page.or(record_page))
            } else if free_page.is_some() {
                ("online", free_page)
            } else if any_page.is_some() || doi_page.is_some() {
                ("paid", any_page.or(doi_page))
            } else {
                ("listing", record_page)
            };
            let venue = r
                .pointer("/journalInfo/journal/title")
                .and_then(Value::as_str)
                .filter(|t| !t.is_empty())
                .unwrap_or_else(|| s(r, "journalTitle"));
            let mut paper = item(
                "europepmc",
                &format!("{}:{}", s(r, "source"), id),
                title.trim_end_matches('.'),
                s(r, "authorString"),
                s(r, "pubYear"),
                venue,
                &crate::search::plain_text(s(r, "abstractText")),
                access,
                pdf,
                "pdf",
                page,
                doi,
            );
            if !others.is_empty() {
                paper["otherUrls"] = json!(others);
            }
            Some(paper)
        })
        .collect()
}

// ------------------------------------------------------------------ arXiv

pub(crate) fn xml_text(xml: &str, tag: &str) -> String {
    let open = format!("<{tag}");
    let close = format!("</{tag}>");
    let Some(start) = xml.find(&open) else {
        return String::new();
    };
    let Some(body_at) = xml[start..].find('>').map(|i| start + i + 1) else {
        return String::new();
    };
    let Some(end) = xml[body_at..].find(&close).map(|i| body_at + i) else {
        return String::new();
    };
    unescape(&xml[body_at..end])
}

fn xml_attr(element: &str, name: &str) -> String {
    let key = format!("{name}=\"");
    element
        .find(&key)
        .map(|i| i + key.len())
        .and_then(|from| {
            element[from..]
                .find('"')
                .map(|len| unescape(&element[from..from + len]))
        })
        .unwrap_or_default()
}

fn unescape(text: &str) -> String {
    text.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&#39;", "'")
        .replace("&amp;", "&")
}

// ------------------------------------------------------------------ news feeds (RSS and Atom)

const NEWS_ITEMS: usize = 30; // headlines kept from one feed
const NEWS_TITLE_CHARS: usize = 200;
const NEWS_SUMMARY_CHARS: usize = 300;

/// The text of an element, with a CDATA wrapper and any markup inside it removed.
fn feed_text(xml: &str, tag: &str) -> String {
    let raw = xml_text(xml, tag);
    let raw = raw.trim();
    let inner = raw
        .strip_prefix("<![CDATA[")
        .and_then(|r| r.strip_suffix("]]>"))
        .unwrap_or(raw);
    crate::search::plain_text(&unescape(inner))
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// A feed address the app is willing to fetch: https, a named public host. Feeds are typed
/// in by the user, so this keeps the app from being pointed at the computer itself or the
/// local network.
pub fn feed_url(url: &str) -> Option<String> {
    let url = https(url.trim())?;
    let host = url
        .strip_prefix("https://")?
        .split(['/', '?', '#'])
        .next()?;
    let host = host
        .rsplit('@')
        .next()?
        .split(':')
        .next()?
        .to_ascii_lowercase();
    let named = host.contains('.')
        && host.chars().any(|c| c.is_ascii_alphabetic())
        && host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
        && !host.ends_with(".local")
        && !host.ends_with(".localhost")
        && !host.ends_with(".internal")
        && !host.ends_with(".lan");
    (named && url.len() <= 500).then_some(url)
}

/// Reads an RSS 2.0, RSS 1.0 or Atom feed into `{ name, items: [{ title, link, date }] }`.
/// Tolerant by design: anything it cannot read is skipped, and links must be https.
pub fn parse_feed(xml: &str) -> Value {
    let atom = xml.contains("<entry");
    let mark = if atom { "<entry" } else { "<item" };
    let head = xml.split(mark).next().unwrap_or("");
    let items: Vec<Value> = xml
        .split(mark)
        .skip(1)
        // "<item" also begins "<items>" (RSS 1.0): only a real element start counts
        .filter(|chunk| chunk.starts_with('>') || chunk.starts_with(' ') || chunk.starts_with('\n'))
        .filter_map(|chunk| {
            let body = chunk
                .split(if atom { "</entry>" } else { "</item>" })
                .next()
                .unwrap_or("");
            let title: String = feed_text(body, "title").chars().take(NEWS_TITLE_CHARS).collect();
            let link = if atom {
                body.split("<link")
                    .skip(1)
                    .map(|l| l.split('>').next().unwrap_or(""))
                    .find(|l| !l.contains("rel=\"") || l.contains("rel=\"alternate\""))
                    .map(|l| unescape(&xml_attr(l, "href")))
                    .unwrap_or_default()
            } else {
                feed_text(body, "link")
            };
            let link = https(link.trim())?;
            if title.is_empty() {
                return None;
            }
            let date = ["pubDate", "updated", "published", "dc:date"]
                .iter()
                .map(|t| feed_text(body, t))
                .find(|d| !d.is_empty())
                .unwrap_or_default();
            // a one-line summary for the News card (2.7 test 5): the feed's own description or
            // summary, without its markup, cut to one sentence's worth
            let summary: String = ["description", "summary", "subtitle"]
                .iter()
                .map(|t| feed_text(body, t))
                .find(|d| !d.is_empty())
                .unwrap_or_default()
                .chars()
                .take(NEWS_SUMMARY_CHARS)
                .collect();
            let summary = if summary == title { String::new() } else { summary };
            Some(json!({ "title": title, "link": link, "date": date.chars().take(40).collect::<String>(), "summary": summary }))
        })
        .take(NEWS_ITEMS)
        .collect();
    let name: String = feed_text(head, "title").chars().take(80).collect();
    json!({ "name": name, "items": items })
}

/// Fetches one news feed the user has added.
pub fn news(url: &str) -> Result<Value, String> {
    let url = feed_url(url)
        .ok_or("That is not a feed address the app can open (it must start with https://).")?;
    be_polite("news");
    #[cfg(feature = "e2e")]
    let url = match std::env::var("CAL_TEST_ONLINE_BASE") {
        Ok(base) => format!("{base}/news?feed={}", url.len()),
        Err(_) => url,
    };
    let text = get_text(&url, &[], "The news site")?;
    let feed = parse_feed(&text);
    if feed["items"].as_array().is_none_or(Vec::is_empty) {
        return Err("That address did not give a news feed the app can read.".into());
    }
    Ok(feed)
}

/// Reads an arXiv API reply (Atom). Every arXiv paper has a PDF, so all are `download`.
pub fn parse_arxiv(atom: &str) -> Vec<Value> {
    atom.split("<entry>")
        .skip(1)
        .filter_map(|entry| {
            let entry = entry.split("</entry>").next().unwrap_or("");
            let page = xml_text(entry, "id");
            let title = xml_text(entry, "title");
            let id = page.rsplit("/abs/").next().unwrap_or("").to_string();
            if id.is_empty() || title.is_empty() || title == "Error" {
                return None;
            }
            let authors = entry
                .split("<author>")
                .skip(1)
                .map(|a| xml_text(a, "name"))
                .filter(|n| !n.is_empty())
                .collect::<Vec<_>>()
                .join(", ");
            let pdf = entry
                .split("<link")
                .skip(1)
                .map(|l| l.split('>').next().unwrap_or(""))
                .find(|l| xml_attr(l, "title") == "pdf" || xml_attr(l, "type") == "application/pdf")
                .and_then(|l| https(&xml_attr(l, "href")));
            let category = entry
                .split("<arxiv:primary_category")
                .nth(1)
                .map(|c| xml_attr(c.split('>').next().unwrap_or(""), "term"))
                .unwrap_or_default();
            let published = xml_text(entry, "published");
            let access = if pdf.is_some() { "download" } else { "online" };
            Some(item(
                "arxiv",
                &id,
                &title,
                &authors,
                published.get(..4).unwrap_or(""),
                format!("arXiv {category}").trim(),
                &xml_text(entry, "summary"),
                access,
                pdf,
                "pdf",
                https(&page),
                &xml_text(entry, "arxiv:doi"),
            ))
        })
        .collect()
}

// ------------------------------------------------------------------ Project Gutenberg

/// Reads a Gutendex `/books` reply. The best file to keep is an EPUB, then plain text.
pub fn parse_gutenberg(reply: &Value) -> Vec<Value> {
    let results = reply
        .get("results")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    results
        .iter()
        .filter_map(|b| {
            let id = b.get("id").and_then(Value::as_u64)?;
            let title = s(b, "title");
            if title.is_empty() {
                return None;
            }
            let formats = b.get("formats").and_then(Value::as_object);
            let pick = |prefix: &str| {
                formats.and_then(|f| {
                    f.iter()
                        .find(|(mime, _)| mime.starts_with(prefix))
                        .and_then(|(_, url)| url.as_str())
                        .and_then(https)
                })
            };
            // Gutendex marks books still in copyright in the USA; those are listed, not fetched
            let public_domain = b.get("copyright").and_then(Value::as_bool) != Some(true);
            let (file, ext) = match (pick("application/epub+zip"), pick("text/plain")) {
                (Some(epub), _) if public_domain => (Some(epub), "epub"),
                (None, Some(text)) if public_domain => (Some(text), "txt"),
                _ => (None, ""),
            };
            let page = https(&format!("https://www.gutenberg.org/ebooks/{id}"));
            let authors = b
                .get("authors")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .map(|p| s(p, "name"))
                        .filter(|n| !n.is_empty())
                        .collect::<Vec<_>>()
                        .join("; ")
                })
                .unwrap_or_default();
            let summary = b
                .get("summaries")
                .and_then(Value::as_array)
                .and_then(|x| x.first())
                .and_then(Value::as_str)
                .map(str::to_string)
                .unwrap_or_else(|| {
                    b.get("subjects")
                        .and_then(Value::as_array)
                        .map(|x| {
                            x.iter()
                                .filter_map(Value::as_str)
                                .collect::<Vec<_>>()
                                .join(" · ")
                        })
                        .unwrap_or_default()
                });
            let access = if file.is_some() { "download" } else { "online" };
            Some(item(
                "gutenberg",
                &id.to_string(),
                title,
                &authors,
                "",
                "Project Gutenberg",
                &summary,
                access,
                file,
                ext,
                page,
                "",
            ))
        })
        .collect()
}

// ------------------------------------------------------------------ PubMed (NCBI E-utilities)

/// The PubMed ids in an ESearch reply (`retmode=json`).
pub fn parse_pubmed_ids(reply: &Value) -> Vec<String> {
    reply
        .pointer("/esearchresult/idlist")
        .and_then(Value::as_array)
        .map(|ids| {
            ids.iter()
                .filter_map(Value::as_str)
                .filter(|id| !id.is_empty() && id.chars().all(|c| c.is_ascii_digit()))
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

/// Reads an ESummary reply (`retmode=json`, `version=2.0`), in the order of `ids`.
/// ESummary has no abstract and no per-link availability, so access is worked out from the
/// identifiers: a PubMed Central id means the full text is free to read there.
pub fn parse_pubmed(reply: &Value, ids: &[String]) -> Vec<Value> {
    ids.iter()
        .filter_map(|id| {
            let r = reply.pointer(&format!("/result/{id}"))?;
            let title = s(r, "title");
            if title.is_empty() {
                return None;
            }
            let article_id = |kind: &str| {
                r.get("articleids")
                    .and_then(Value::as_array)
                    .and_then(|a| a.iter().find(|x| s(x, "idtype") == kind))
                    .map(|x| s(x, "value").to_string())
                    .filter(|v| !v.is_empty())
            };
            let doi = article_id("doi").unwrap_or_default();
            let pmc = article_id("pmc")
                .filter(|v| v.starts_with("PMC") && v[3..].chars().all(|c| c.is_ascii_digit()));
            let authors = r
                .get("authors")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .map(|x| s(x, "name"))
                        .filter(|n| !n.is_empty())
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .unwrap_or_default();
            let (access, page) = match (&pmc, doi.is_empty()) {
                (Some(pmc), _) => (
                    "online",
                    https(&format!("https://pmc.ncbi.nlm.nih.gov/articles/{pmc}/")),
                ),
                (None, false) => ("paid", https(&format!("https://doi.org/{doi}"))),
                (None, true) => (
                    "listing",
                    https(&format!("https://pubmed.ncbi.nlm.nih.gov/{id}/")),
                ),
            };
            let venue = match s(r, "fulljournalname") {
                "" => s(r, "source"),
                full => full,
            };
            Some(item(
                "pubmed",
                id,
                title.trim_end_matches('.'),
                &authors,
                s(r, "pubdate").get(..4).unwrap_or(""),
                venue,
                "",
                access,
                None,
                "",
                page,
                &doi,
            ))
        })
        .collect()
}

// ------------------------------------------------------------------ Crossref

/// Reads a Crossref `/works` reply. Crossref knows where a work lives (its DOI) but not
/// whether reading it is free, so every result points at the publisher's page; "Find a free
/// copy" (Unpaywall) can then upgrade it.
pub fn parse_crossref(reply: &Value) -> Vec<Value> {
    let items = reply
        .pointer("/message/items")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let first = |v: &Value, key: &str| {
        v.get(key)
            .and_then(Value::as_array)
            .and_then(|a| a.first())
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string()
    };
    items
        .iter()
        .filter_map(|w| {
            let doi = s(w, "DOI");
            let title = first(w, "title");
            if doi.is_empty() || title.is_empty() {
                return None;
            }
            let authors = w
                .get("author")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .map(|p| match (s(p, "given"), s(p, "family"), s(p, "name")) {
                            ("", "", name) => name.to_string(),
                            (given, family, _) => format!("{given} {family}").trim().to_string(),
                        })
                        .filter(|n| !n.is_empty())
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .unwrap_or_default();
            let year = w
                .pointer("/issued/date-parts/0/0")
                .and_then(Value::as_u64)
                .map(|y| y.to_string())
                .unwrap_or_default();
            Some(item(
                "crossref",
                doi,
                &crate::search::plain_text(&title),
                &authors,
                &year,
                &first(w, "container-title"),
                &crate::search::plain_text(s(w, "abstract")),
                "paid",
                None,
                "",
                https(&format!("https://doi.org/{doi}")),
                doi,
            ))
        })
        .collect()
}

// ------------------------------------------------------------------ DOAJ

/// Reads a DOAJ article search reply. Everything in DOAJ is open access, so a full-text link
/// means free to read online.
pub fn parse_doaj(reply: &Value) -> Vec<Value> {
    let results = reply
        .get("results")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    results
        .iter()
        .filter_map(|r| {
            let b = r.get("bibjson")?;
            let id = s(r, "id");
            let title = s(b, "title");
            if id.is_empty() || title.is_empty() {
                return None;
            }
            let list = |key: &str| {
                b.get(key)
                    .and_then(Value::as_array)
                    .map(Vec::as_slice)
                    .unwrap_or(&[])
            };
            let doi = list("identifier")
                .iter()
                .find(|x| s(x, "type").eq_ignore_ascii_case("doi"))
                .map(|x| s(x, "id").to_string())
                .unwrap_or_default();
            let full = list("link")
                .iter()
                .find(|l| s(l, "type") == "fulltext")
                .and_then(|l| https(s(l, "url")));
            let doi_page = (!doi.is_empty())
                .then(|| https(&format!("https://doi.org/{doi}")))
                .flatten();
            let page = full.or(doi_page);
            let authors = list("author")
                .iter()
                .map(|a| s(a, "name"))
                .filter(|n| !n.is_empty())
                .collect::<Vec<_>>()
                .join(", ");
            let access = if page.is_some() { "online" } else { "listing" };
            Some(item(
                "doaj",
                id,
                title,
                &authors,
                s(b, "year"),
                b.pointer("/journal/title")
                    .and_then(Value::as_str)
                    .unwrap_or(""),
                &crate::search::plain_text(s(b, "abstract")),
                access,
                None,
                "",
                page,
                &doi,
            ))
        })
        .collect()
}

// ------------------------------------------------------------------ Open Library

pub(crate) fn is_archive_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 100
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
        && !id.starts_with('.')
}

/// Reads an Open Library `search.json` reply. A book with a public scan can be downloaded as
/// a PDF from the Internet Archive; one with full text but no public scan can be read or
/// borrowed on the site; the rest are catalogue records.
pub fn parse_openlibrary(reply: &Value) -> Vec<Value> {
    let docs = reply
        .get("docs")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    docs.iter()
        .filter_map(|d| {
            let key = s(d, "key");
            let title = s(d, "title");
            if !key.starts_with("/works/") || title.is_empty() {
                return None;
            }
            let ia = d.get("ia").and_then(Value::as_array).and_then(|a| {
                a.iter()
                    .filter_map(Value::as_str)
                    .find(|id| is_archive_id(id))
            });
            // `ebook_access` is the newer way of saying what `public_scan_b` said
            let public = d.get("public_scan_b").and_then(Value::as_bool) == Some(true)
                || s(d, "ebook_access") == "public";
            let full_text = d.get("has_fulltext").and_then(Value::as_bool) == Some(true);
            let file = match (public, ia) {
                (true, Some(id)) => https(&format!("https://archive.org/download/{id}/{id}.pdf")),
                _ => None,
            };
            let access = if file.is_some() {
                "download"
            } else if full_text {
                "online"
            } else {
                "listing"
            };
            let authors = d
                .get("author_name")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .filter_map(Value::as_str)
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .unwrap_or_default();
            let year = d
                .get("first_publish_year")
                .and_then(Value::as_u64)
                .map(|y| y.to_string())
                .unwrap_or_default();
            Some(item(
                "openlibrary",
                key.trim_start_matches("/works/"),
                title,
                &authors,
                &year,
                "Open Library",
                "",
                access,
                file,
                "pdf",
                https(&format!("https://openlibrary.org{key}")),
                "",
            ))
        })
        .collect()
}

// ------------------------------------------------------------------ Unpaywall (free copy of a DOI)

fn is_doi(doi: &str) -> bool {
    doi.starts_with("10.")
        && doi.contains('/')
        && doi.len() <= 200
        && !doi.contains(char::is_whitespace)
        && !doi.contains(['?', '#', '"', '<', '>', '\\'])
}

/// A plain check that this could be an email address; Unpaywall refuses requests without one.
fn is_email(email: &str) -> bool {
    let mut parts = email.split('@');
    matches!((parts.next(), parts.next(), parts.next()), (Some(name), Some(host), None)
        if !name.is_empty() && host.contains('.') && !host.starts_with('.') && !host.ends_with('.'))
        && email.len() <= 120
        && !email.contains(char::is_whitespace)
}

/// What an Unpaywall reply says about a free copy: `{ access, fileUrl, pageUrl }`, where
/// access is `download` (a PDF link), `online` (a free page) or `paid` (none known).
pub fn parse_unpaywall(reply: &Value) -> Value {
    let best = reply.get("best_oa_location").filter(|b| b.is_object());
    let pdf = best.and_then(|b| https(s(b, "url_for_pdf")));
    let page =
        best.and_then(|b| https(s(b, "url_for_landing_page")).or_else(|| https(s(b, "url"))));
    let free = reply.get("is_oa").and_then(Value::as_bool) == Some(true);
    let access = match (free, &pdf, &page) {
        (true, Some(_), _) => "download",
        (true, None, Some(_)) => "online",
        _ => "paid",
    };
    json!({ "access": access, "fileUrl": if access == "download" { pdf } else { None },
        "pageUrl": if access == "paid" { None } else { page } })
}

/// Asks Unpaywall whether a free copy of the work with this DOI exists.
pub fn free_copy(doi: &str, email: &str) -> Result<Value, String> {
    if !is_doi(doi) {
        return Err("That result has no usable DOI.".into());
    }
    if !is_email(email) {
        return Err("Unpaywall asks for an email address. Add one in Settings › Online.".into());
    }
    be_polite("unpaywall");
    let base = endpoint(UNPAYWALL, "unpaywall");
    #[cfg(feature = "e2e")]
    let url = if std::env::var("CAL_TEST_ONLINE_BASE").is_ok() {
        base
    } else {
        format!("{base}/{doi}")
    };
    #[cfg(not(feature = "e2e"))]
    let url = format!("{base}/{doi}");
    let text = get_text(&url, &[("email", email.to_string())], "Unpaywall")?;
    let reply: Value = serde_json::from_str(&text)
        .map_err(|_| "Unpaywall sent a reply that could not be read.".to_string())?;
    Ok(parse_unpaywall(&reply))
}

// ------------------------------------------------------------------ searching

/// Searches one source. `newest` asks for the latest items instead of the best matches (used
/// by the hot-topics page). Returns `{ source, items }`.
pub fn search(source: &str, query: &str, newest: bool) -> Result<Value, String> {
    let q = clean_query(query);
    if !SOURCES.contains(&source) {
        return Err("That source is not known.".into());
    }
    if q.is_empty() {
        return Err("Type something to search for.".into());
    }
    let items = match source {
        "europepmc" => {
            be_polite("europepmc");
            // sort_date:y inside the query is Europe PMC's documented way to sort by date
            let query = if newest {
                format!("({q}) sort_date:y")
            } else {
                q
            };
            let text = get_text(
                &endpoint(EUROPEPMC_SEARCH, "europepmc"),
                &[
                    ("query", query),
                    ("format", "json".into()),
                    ("resultType", "core".into()),
                    ("pageSize", PAGE_SIZE.to_string()),
                ],
                "Europe PMC",
            )?;
            let reply: Value = serde_json::from_str(&text)
                .map_err(|_| "Europe PMC sent a reply that could not be read.".to_string())?;
            parse_europepmc(&reply)
        }
        "preprints" => {
            // bioRxiv, medRxiv and other preprint servers, as Europe PMC lists them (source PPR)
            be_polite("europepmc");
            let query = if newest {
                format!("({q}) AND SRC:PPR sort_date:y")
            } else {
                format!("({q}) AND SRC:PPR")
            };
            let text = get_text(
                &endpoint(EUROPEPMC_SEARCH, "europepmc"),
                &[
                    ("query", query),
                    ("format", "json".into()),
                    ("resultType", "core".into()),
                    ("pageSize", PAGE_SIZE.to_string()),
                ],
                "Europe PMC",
            )?;
            let reply: Value = serde_json::from_str(&text)
                .map_err(|_| "Europe PMC sent a reply that could not be read.".to_string())?;
            parse_europepmc(&reply)
                .into_iter()
                .map(|mut v| {
                    v["source"] = json!("preprints");
                    v
                })
                .collect()
        }
        "inspire" => {
            be_polite("inspire");
            let mut query = vec![
                ("q", q),
                ("size", PAGE_SIZE.to_string()),
                ("fields", "titles,authors.full_name,abstracts,arxiv_eprints,dois,publication_info,earliest_date,control_number".into()),
            ];
            if newest {
                query.push(("sort", "mostrecent".into()));
            }
            let text = get_text(&endpoint(INSPIRE_LITERATURE, "inspire"), &query, "INSPIRE")?;
            parse_inspire(
                &serde_json::from_str(&text)
                    .map_err(|_| "INSPIRE sent a reply that could not be read.".to_string())?,
            )
        }
        "ads" => {
            let token = ads_token().ok_or(
                "NASA ADS needs your own API token. Add it in Settings › Online (needs internet).",
            )?;
            be_polite("ads");
            let text = get_text_auth(
                &endpoint(ADS_SEARCH, "ads"),
                &[
                    ("q", q),
                    ("fl", "title,author,year,bibcode,doi,pub,abstract".into()),
                    ("rows", PAGE_SIZE.to_string()),
                    (
                        "sort",
                        if newest { "date desc" } else { "score desc" }.into(),
                    ),
                ],
                &token,
                "NASA ADS",
            )?;
            parse_ads(
                &serde_json::from_str(&text)
                    .map_err(|_| "NASA ADS sent a reply that could not be read.".to_string())?,
            )
        }
        "mdn" => {
            be_polite("mdn");
            let text = get_text(
                &endpoint(MDN_SEARCH, "mdn"),
                &[("q", q), ("locale", "en-US".into())],
                "MDN Web Docs",
            )?;
            parse_mdn(
                &serde_json::from_str(&text)
                    .map_err(|_| "MDN Web Docs sent a reply that could not be read.".to_string())?,
            )
        }
        "stackexchange" => {
            be_polite("stackexchange");
            let text = get_text(
                &endpoint(STACKEXCHANGE_SEARCH, "stackexchange"),
                &[
                    ("q", q),
                    ("site", "stackoverflow".into()),
                    ("order", "desc".into()),
                    ("sort", if newest { "creation" } else { "relevance" }.into()),
                    ("pagesize", PAGE_SIZE.to_string()),
                ],
                "Stack Overflow",
            )?;
            parse_stackexchange(
                &serde_json::from_str(&text).map_err(|_| {
                    "Stack Overflow sent a reply that could not be read.".to_string()
                })?,
            )
        }
        "devforum" => {
            be_polite("devforum");
            let q = if newest {
                format!("{q} order:latest")
            } else {
                q
            };
            let text = get_text(
                &format!("{}/search.json", endpoint(DEVFORUM, "devforum")),
                &[("q", q)],
                "The Roblox DevForum",
            )?;
            parse_discourse(
                &serde_json::from_str(&text).map_err(|_| {
                    "The Roblox DevForum sent a reply that could not be read.".to_string()
                })?,
                DEVFORUM,
                "devforum",
                "Roblox DevForum",
            )
        }
        "arxiv" => {
            be_polite("arxiv");
            let text = get_text(
                &endpoint(ARXIV_QUERY, "arxiv"),
                &[
                    ("search_query", format!("all:{q}")),
                    ("start", "0".into()),
                    ("max_results", PAGE_SIZE.to_string()),
                    (
                        "sortBy",
                        if newest { "submittedDate" } else { "relevance" }.into(),
                    ),
                    ("sortOrder", "descending".into()),
                ],
                "arXiv",
            )?;
            parse_arxiv(&text)
        }
        "gutenberg" => {
            be_polite("gutenberg");
            // Gutendex sorts by popularity unless told otherwise, which suits both uses
            let key = if newest { "topic" } else { "search" };
            let text = get_text(
                &endpoint(GUTENDEX_BOOKS, "gutenberg"),
                &[(key, q)],
                "Project Gutenberg's catalogue",
            )?;
            let reply: Value = serde_json::from_str(&text).map_err(|_| {
                "Project Gutenberg's catalogue sent a reply that could not be read.".to_string()
            })?;
            let mut items = parse_gutenberg(&reply);
            items.truncate(PAGE_SIZE as usize);
            items
        }
        "pubmed" => {
            be_polite("pubmed");
            let who = "PubMed";
            let common = |extra: Vec<(&'static str, String)>| {
                let mut q: Vec<(&'static str, String)> = vec![
                    ("db", "pubmed".into()),
                    ("retmode", "json".into()),
                    ("tool", TOOL_NAME.into()),
                ];
                q.extend(extra);
                q
            };
            let found = get_text(
                &format!("{}/esearch.fcgi", endpoint(EUTILS, "pubmed")),
                &common(vec![
                    ("term", q),
                    ("retmax", PAGE_SIZE.to_string()),
                    ("sort", if newest { "pub_date" } else { "relevance" }.into()),
                ]),
                who,
            )?;
            let ids = parse_pubmed_ids(
                &serde_json::from_str(&found)
                    .map_err(|_| "PubMed sent a reply that could not be read.".to_string())?,
            );
            if ids.is_empty() {
                Vec::new()
            } else {
                be_polite("pubmed");
                let summary = get_text(
                    &format!("{}/esummary.fcgi", endpoint(EUTILS, "pubmed")),
                    &common(vec![("id", ids.join(",")), ("version", "2.0".into())]),
                    who,
                )?;
                parse_pubmed(
                    &serde_json::from_str(&summary)
                        .map_err(|_| "PubMed sent a reply that could not be read.".to_string())?,
                    &ids,
                )
            }
        }
        "crossref" => {
            be_polite("crossref");
            let mut query = vec![("query", q), ("rows", PAGE_SIZE.to_string())];
            // "newest" keeps Crossref's relevance order inside the last two years, journal
            // articles only: sorting the whole registry by date put 17th-century book chapters
            // first for some words (seen 16 Dec 2026)
            if newest {
                query.push((
                    "filter",
                    format!(
                        "from-pub-date:{},type:journal-article",
                        date_years_ago(CROSSREF_NEW_YEARS)
                    ),
                ));
            }
            let text = get_text(&endpoint(CROSSREF_WORKS, "crossref"), &query, "Crossref")?;
            parse_crossref(
                &serde_json::from_str(&text)
                    .map_err(|_| "Crossref sent a reply that could not be read.".to_string())?,
            )
        }
        "doaj" => {
            be_polite("doaj");
            // the search words are part of the address here, so they are percent-encoded by hand
            let encoded: String = q
                .bytes()
                .map(|b| {
                    if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) {
                        (b as char).to_string()
                    } else {
                        format!("%{b:02X}")
                    }
                })
                .collect();
            let text = get_text(
                &format!("{}/{encoded}", endpoint(DOAJ_ARTICLES, "doaj")),
                &[("pageSize", PAGE_SIZE.to_string())],
                "DOAJ",
            )?;
            parse_doaj(
                &serde_json::from_str(&text)
                    .map_err(|_| "DOAJ sent a reply that could not be read.".to_string())?,
            )
        }
        "openlibrary" => {
            be_polite("openlibrary");
            let mut query = vec![
                ("q", q),
                ("limit", PAGE_SIZE.to_string()),
                ("fields", OPENLIBRARY_FIELDS.into()),
            ];
            if newest {
                query.push(("sort", "new".into()));
            }
            let text = get_text(
                &endpoint(OPENLIBRARY_SEARCH, "openlibrary"),
                &query,
                "Open Library",
            )?;
            parse_openlibrary(
                &serde_json::from_str(&text)
                    .map_err(|_| "Open Library sent a reply that could not be read.".to_string())?,
            )
        }
        _ => return Err("That source is not known.".into()),
    };
    Ok(json!({ "source": source, "items": items }))
}

// ------------------------------------------------------------------ YouTube song titles

const YOUTUBE_OEMBED: &str = "https://www.youtube.com/oembed";
/// Titles asked for in one call (a playlist's list fills in over a few calls).
const MAX_TITLES: usize = 60;
const TITLE_GAP: Duration = Duration::from_millis(120);

fn is_video_id(id: &str) -> bool {
    id.len() == 11
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// The title in a YouTube oEmbed reply, or `None`.
pub fn parse_oembed_title(reply: &Value) -> Option<String> {
    let title = s(reply, "title").trim();
    (!title.is_empty()).then(|| clip(title, 160))
}

/// Looks up the titles of YouTube videos through YouTube's public oEmbed address, one request
/// per video. Returns `{ id: title }` for the ones found; private or removed videos are left
/// out. Stops at the first sign of being offline. Only video ids are sent.
pub fn youtube_titles(ids: &[String]) -> Value {
    let mut out = serde_json::Map::new();
    for id in ids.iter().filter(|id| is_video_id(id)).take(MAX_TITLES) {
        let watch = format!("https://www.youtube.com/watch?v={id}");
        match get_text(
            &endpoint(YOUTUBE_OEMBED, "oembed"),
            &[("url", watch), ("format", "json".into())],
            "YouTube",
        ) {
            Ok(text) => {
                if let Some(title) = serde_json::from_str::<Value>(&text)
                    .ok()
                    .as_ref()
                    .and_then(parse_oembed_title)
                {
                    out.insert(id.clone(), Value::String(title));
                }
            }
            Err(e) if e == "offline" => break,
            Err(_) => {} // this one video is private, removed or not embeddable
        }
        std::thread::sleep(TITLE_GAP);
    }
    Value::Object(out)
}

// ------------------------------------------------------------------ YouTube: a whole playlist

// YouTube's embedded player hands the page at most 200 songs of a playlist. The full list is
// read the way YouTube's own playlist page reads it: the page carries the first 100 songs and
// a "continuation" token, and each token fetches the next 100 from the same site. This is not
// a documented API: if YouTube changes its page, the app says so and keeps the 200-song player.
const YOUTUBE_PLAYLIST: &str = "https://www.youtube.com/playlist";
const YOUTUBE_BROWSE: &str = "https://www.youtube.com/youtubei/v1/browse";
/// Songs read from one playlist at most, and continuation pages followed at most.
pub const PLAYLIST_MAX: usize = 5000;
const PLAYLIST_PAGES_MAX: usize = 60;
const PLAYLIST_GAP: Duration = Duration::from_millis(150);
/// Used only if the page does not name its own client version.
const YT_CLIENT_FALLBACK: &str = "2.20250101.00.00";

fn is_list_id(id: &str) -> bool {
    (10..=60).contains(&id.len())
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// The first JSON value in `text` after `marker` (for `var ytInitialData = {...};`).
fn json_after(text: &str, marker: &str) -> Option<Value> {
    let start = text.find(marker)? + marker.len();
    let rest = text[start..].trim_start();
    serde_json::Deserializer::from_str(rest)
        .into_iter::<Value>()
        .next()?
        .ok()
}

/// The client version a playlist page names (`"INNERTUBE_CLIENT_VERSION":"2.2025…"`).
fn client_version(html: &str) -> Option<String> {
    let key = "\"INNERTUBE_CLIENT_VERSION\":\"";
    let start = html.find(key)? + key.len();
    let end = html[start..].find('"')? + start;
    let v = &html[start..end];
    (v.len() <= 40 && v.chars().all(|c| c.is_ascii_digit() || c == '.')).then(|| v.to_string())
}

fn text_of(v: &Value) -> String {
    if let Some(t) = v.get("simpleText").and_then(Value::as_str) {
        return t.to_string();
    }
    if let Some(t) = v.get("content").and_then(Value::as_str) {
        return t.to_string();
    }
    v.get("runs")
        .and_then(Value::as_array)
        .map(|runs| {
            runs.iter()
                .filter_map(|r| r.get("text").and_then(Value::as_str))
                .collect()
        })
        .unwrap_or_default()
}

/// Walks a playlist page's data (or a continuation reply) and collects `(video id, title)` in
/// order, plus the token for the next page. Two layouts are understood: the long-standing
/// `playlistVideoRenderer` and the newer `lockupViewModel`.
pub fn collect_playlist(v: &Value, songs: &mut Vec<(String, String)>, next: &mut Option<String>) {
    match v {
        Value::Object(map) => {
            if let Some(r) = map.get("playlistVideoRenderer") {
                if let Some(id) = r
                    .get("videoId")
                    .and_then(Value::as_str)
                    .filter(|id| is_video_id(id))
                {
                    songs.push((
                        id.to_string(),
                        clip(&r.get("title").map(text_of).unwrap_or_default(), 160),
                    ));
                }
                return;
            }
            if let Some(r) = map.get("lockupViewModel") {
                let video = r.get("contentType").and_then(Value::as_str)
                    == Some("LOCKUP_CONTENT_TYPE_VIDEO");
                if let Some(id) = r
                    .get("contentId")
                    .and_then(Value::as_str)
                    .filter(|id| video && is_video_id(id))
                {
                    let title = r
                        .pointer("/metadata/lockupMetadataViewModel/title")
                        .map(text_of)
                        .unwrap_or_default();
                    songs.push((id.to_string(), clip(&title, 160)));
                }
                return;
            }
            if let Some(tok) = map
                .get("continuationCommand")
                .and_then(|c| c.get("token"))
                .and_then(Value::as_str)
            {
                if tok.len() <= 2000 {
                    *next = Some(tok.to_string());
                }
            }
            for child in map.values() {
                collect_playlist(child, songs, next);
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_playlist(child, songs, next);
            }
        }
        _ => {}
    }
}

fn post_json(url: &str, body: &Value, who: &str) -> Result<Value, String> {
    let mut resp = agent()
        .post(url)
        .header("Content-Type", "application/json")
        .header("Cookie", "SOCS=CAI") // the "reject all" cookie choice, so no consent page comes back
        .send_json(body)
        .map_err(|e| net_error(e, who))?;
    let mut text = String::new();
    resp.body_mut()
        .as_reader()
        .take(MAX_SEARCH_BYTES)
        .read_to_string(&mut text)
        .map_err(|e| format!("{who} sent a reply that could not be read ({e})."))?;
    serde_json::from_str(&text).map_err(|_| format!("{who} sent a reply that could not be read."))
}

/// Every song of a public or unlisted YouTube playlist, in order:
/// `{ ids: [..], titles: { id: title }, complete }`. `complete` is false when the list was cut
/// at `PLAYLIST_MAX` or a later page failed (the songs read so far are still returned).
/// Only the playlist id is sent, to youtube.com.
pub fn youtube_playlist(list: &str) -> Result<Value, String> {
    if !is_list_id(list) {
        return Err("That is not a YouTube playlist.".into());
    }
    let mut resp = agent()
        .get(&endpoint(YOUTUBE_PLAYLIST, "ytplaylist"))
        .query("list", list)
        .query("hl", "en")
        .header("Cookie", "SOCS=CAI")
        .call()
        .map_err(|e| net_error(e, "YouTube"))?;
    let mut html = String::new();
    resp.body_mut()
        .as_reader()
        .take(MAX_SEARCH_BYTES)
        .read_to_string(&mut html)
        .map_err(|e| format!("YouTube sent a page that could not be read ({e})."))?;
    let data = json_after(&html, "ytInitialData = ")
        .or_else(|| json_after(&html, "ytInitialData\"] = "))
        .ok_or("YouTube's playlist page has changed, so only the first 200 songs can be listed.")?;
    let version = client_version(&html).unwrap_or_else(|| YT_CLIENT_FALLBACK.to_string());
    let mut songs = Vec::new();
    let mut next = None;
    collect_playlist(&data, &mut songs, &mut next);
    if songs.is_empty() {
        return Err("This playlist is private, empty, or YouTube's page has changed.".into());
    }
    let mut complete = true;
    let mut pages = 0;
    while let Some(token) = next.take() {
        if songs.len() >= PLAYLIST_MAX || pages >= PLAYLIST_PAGES_MAX {
            complete = false;
            break;
        }
        pages += 1;
        std::thread::sleep(PLAYLIST_GAP);
        let body = json!({ "context": { "client": { "clientName": "WEB", "clientVersion": version, "hl": "en" } }, "continuation": token });
        match post_json(&endpoint(YOUTUBE_BROWSE, "ytbrowse"), &body, "YouTube") {
            Ok(reply) => {
                let before = songs.len();
                collect_playlist(&reply, &mut songs, &mut next);
                if songs.len() == before {
                    break; // nothing new: the end, or a reply we do not understand
                }
            }
            Err(_) => {
                complete = false;
                break;
            }
        }
    }
    // the same song can appear twice in a playlist; keep the order, list each once
    let mut seen = std::collections::HashSet::new();
    songs.retain(|(id, _)| seen.insert(id.clone()));
    songs.truncate(PLAYLIST_MAX);
    let titles: serde_json::Map<String, Value> = songs
        .iter()
        .filter(|(_, t)| !t.is_empty())
        .map(|(id, t)| (id.clone(), Value::String(t.clone())))
        .collect();
    Ok(
        json!({ "ids": songs.iter().map(|(id, _)| id.clone()).collect::<Vec<_>>(), "titles": titles, "complete": complete }),
    )
}

// ------------------------------------------------------------------ downloading

/// What a downloaded file must start with to be accepted as the kind it claims to be.
fn looks_like(ext: &str, head: &[u8]) -> bool {
    match ext {
        "pdf" => head.starts_with(b"%PDF-"),
        "epub" => head.starts_with(b"PK\x03\x04"),
        // plain text: no NUL bytes in the first block, and not a web page saying "sign in"
        "txt" => !head.contains(&0) && !head.trim_ascii_start().starts_with(b"<"),
        _ => false,
    }
}

fn file_title(title: &str) -> String {
    let cleaned: String = title
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " ._()-".contains(c) {
                c
            } else {
                ' '
            }
        })
        .collect();
    let short: String = cleaned
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(90)
        .collect();
    if short.trim().is_empty() {
        "Download".into()
    } else {
        short.trim().to_string()
    }
}

// PubMed Central's own copy of its open-access articles, in the cloud. Europe PMC's "render the
// PDF" links stop working for weeks at a time, so an article in PMC is fetched from here first.
// https://pmc.ncbi.nlm.nih.gov/tools/pmcaws/
const PMC_CLOUD: &str = "https://pmc-oa-opendata.s3.amazonaws.com/";
/// Links tried for one download. More would only keep the person waiting for a sure failure.
const MAX_DOWNLOAD_LINKS: usize = 6;
/// The whole of one download, not one reply: a 200 MB book on a slow line needs minutes.
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(15 * 60);
/// How long a site may take to start answering.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
/// Wikisource puts a book together when it is asked for one, which can take a minute.
const EXPORT_TIMEOUT: Duration = Duration::from_secs(120);
/// Progress is told to the page at most this often.
const PROGRESS_EVERY: Duration = Duration::from_millis(250);

/// The PMC number in a Europe PMC or PubMed Central address (`PMC10009416`), if it has one.
fn pmcid_in(url: &str) -> Option<String> {
    let host = url.strip_prefix("https://")?.split('/').next()?;
    let known = host == "europepmc.org"
        || host == "www.europepmc.org"
        || host == "pmc.ncbi.nlm.nih.gov"
        || host == "www.ncbi.nlm.nih.gov";
    if !known {
        return None;
    }
    let at = url.find("PMC")?;
    let mut from = &url[at + 3..];
    // europepmc.org/article/PMC/PMC123 names the source before the number
    if let Some(rest) = from.strip_prefix("/PMC") {
        from = rest;
    }
    let digits: String = from.chars().take_while(char::is_ascii_digit).collect();
    (!digits.is_empty() && digits.len() <= 12).then(|| format!("PMC{digits}"))
}

/// The versions of one article in PMC's cloud listing, newest first (`PMC1.2`, `PMC1.1`).
fn pmc_versions(listing: &str, pmcid: &str) -> Vec<String> {
    let start = format!("{pmcid}.");
    let mut versions: Vec<u32> = listing
        .split("<Prefix>")
        .skip(1)
        .filter_map(|p| p.split("</Prefix>").next())
        .filter_map(|p| p.trim().trim_end_matches('/').strip_prefix(&start))
        .filter_map(|v| v.parse().ok())
        .collect();
    versions.sort_unstable();
    versions.dedup();
    versions
        .iter()
        .rev()
        .map(|v| format!("{pmcid}.{v}"))
        .collect()
}

/// The addresses to try for one file, best first: PMC's own copy, the link in the search result,
/// then the other free copies the source knew about. `versions` is what PMC's listing named.
fn download_links(url: &str, others: &[String], versions: &[String]) -> Vec<String> {
    let mut out: Vec<String> = versions
        .iter()
        .map(|v| format!("{PMC_CLOUD}{v}/{v}.pdf"))
        .collect();
    for u in std::iter::once(url).chain(others.iter().map(String::as_str)) {
        if let Some(u) = https(u) {
            if !out.contains(&u) {
                out.push(u);
            }
        }
    }
    out.truncate(MAX_DOWNLOAD_LINKS);
    out
}

/// Downloads the person stopped, by the page's id for them. Emptied as each one ends.
static STOPPED: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

/// Asks a running download to stop. One that is not running is not remembered for long: the list
/// is short and the oldest ids fall off.
pub fn download_stop(id: &str) {
    let mut s = STOPPED.lock().unwrap_or_else(|e| e.into_inner());
    s.push(id.chars().take(80).collect());
    if s.len() > 50 {
        s.remove(0);
    }
}
fn download_stopped(id: &str) -> bool {
    let mut s = STOPPED.lock().unwrap_or_else(|e| e.into_inner());
    match s.iter().position(|x| x == id) {
        Some(i) => {
            s.remove(i);
            true
        }
        None => false,
    }
}

/// What the page asks to have downloaded. Every link comes from a search result.
#[derive(serde::Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct DownloadAsk {
    /// The page's own id for it, for progress and for stopping it.
    pub id: String,
    pub url: String,
    /// Other free copies of the same thing, tried when the first link fails.
    pub others: Vec<String>,
    pub ext: String,
    pub title: String,
}

/// Fetches one link. `Err` holds a sentence for the person, or "offline" or "stopped".
fn fetch_file(
    url: &str,
    ask: &DownloadAsk,
    progress: &dyn Fn(u64, u64),
) -> Result<Vec<u8>, String> {
    #[cfg(feature = "e2e")]
    let url = &match std::env::var("CAL_TEST_ONLINE_BASE") {
        Ok(base) => format!("{base}/file.{}?from={}", ask.ext, url_part(url)),
        Err(_) => url.to_string(),
    };
    let answer = if url.starts_with(crate::books::WIKISOURCE_EPUB) {
        EXPORT_TIMEOUT
    } else {
        CONNECT_TIMEOUT
    };
    let mut resp = agent()
        .get(url)
        .config()
        .timeout_global(Some(DOWNLOAD_TIMEOUT))
        .timeout_connect(Some(CONNECT_TIMEOUT))
        .timeout_recv_response(Some(answer))
        .timeout_per_read(Some(CONNECT_TIMEOUT)) // a line that goes dead part-way
        .build()
        .call()
        .map_err(|e| net_error(e, "The site holding the file"))?;
    let total = resp.body().content_length().unwrap_or(0);
    let mut reader = resp.body_mut().as_reader();
    let mut bytes = Vec::new();
    let mut buf = vec![0u8; 64 * 1024];
    let mut told = std::time::Instant::now();
    progress(0, total);
    loop {
        if download_stopped(&ask.id) {
            return Err("stopped".into());
        }
        let n = reader
            .read(&mut buf)
            .map_err(|e| format!("The download stopped part-way ({e})."))?;
        if n == 0 {
            break;
        }
        bytes.extend_from_slice(&buf[..n]);
        if bytes.len() as u64 > MAX_DOWNLOAD_BYTES {
            return Err(
                "That file is over 200 MB, which is more than the app will download.".into(),
            );
        }
        if told.elapsed() >= PROGRESS_EVERY {
            told = std::time::Instant::now();
            progress(bytes.len() as u64, total);
        }
    }
    let head = &bytes[..bytes.len().min(1024)];
    if bytes.is_empty() || !looks_like(&ask.ext, head) {
        return Err(
            "The site sent a web page instead of the file (it may want a login or a click on its own page)."
                .into(),
        );
    }
    Ok(bytes)
}

/// Downloads one file into the Library. Every link must be an https address taken from a search
/// result, and `ext` one of pdf, epub, txt. Links are tried in turn, and the file is checked to
/// be what it claims before it is kept, so a login page or an error page is never saved as a
/// "paper". `progress` hears (bytes so far, bytes in all or 0).
/// Returns the same `{ file, name, ext, size }` the other Library imports return.
///
/// # Errors
/// "offline" with no connection, "stopped" when the person stopped it, else a sentence to show.
pub fn download(
    data: &Path,
    ask: &DownloadAsk,
    progress: &dyn Fn(u64, u64),
) -> Result<Value, String> {
    if !matches!(ask.ext.as_str(), "pdf" | "epub" | "txt") {
        return Err("That kind of file can’t be downloaded.".into());
    }
    let first = https(&ask.url).ok_or("That is not a web address the app can download from.")?;
    let mut versions = Vec::new();
    if ask.ext == "pdf" {
        if let Some(pmcid) = pmcid_in(&first) {
            // not reaching the listing is no failure: the other links are still there to try
            #[cfg(feature = "e2e")]
            let list_at = std::env::var("CAL_TEST_ONLINE_BASE")
                .map(|b| format!("{b}/pmc-cloud"))
                .unwrap_or_else(|_| PMC_CLOUD.into());
            #[cfg(not(feature = "e2e"))]
            let list_at = PMC_CLOUD.to_string();
            let query = [
                ("list-type", "2".to_string()),
                ("prefix", format!("{pmcid}.")),
                ("delimiter", "/".to_string()),
            ];
            if let Ok(xml) = get_text(&list_at, &query, "PubMed Central") {
                versions = pmc_versions(&xml, &pmcid);
            }
        }
    }
    let mut why = String::new();
    for url in download_links(&first, &ask.others, &versions) {
        match fetch_file(&url, ask, progress) {
            Ok(bytes) => {
                let name = format!("{}.{}", file_title(&ask.title), ask.ext);
                return crate::library::save_bytes(data, &name, &bytes);
            }
            Err(e) if e == "stopped" => return Err(e),
            Err(e) => {
                // the first real answer explains more than a later "offline"
                if why.is_empty() || why == "offline" {
                    why = e;
                }
            }
        }
    }
    Err(why)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pmc_article_is_fetched_from_pmcs_own_copy_first() {
        for (url, want) in [
            (
                "https://europepmc.org/articles/PMC10009416?pdf=render",
                Some("PMC10009416"),
            ),
            ("https://europepmc.org/article/PMC/PMC77", Some("PMC77")),
            (
                "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC123/pdf/",
                Some("PMC123"),
            ),
            ("https://pmc.ncbi.nlm.nih.gov/articles/PMC5/", Some("PMC5")),
            ("https://europepmc.org/article/MED/123", None),
            ("https://example.org/PMC123", None), // some other site's number
            ("https://europepmc.org.evil.example/PMC123", None),
            ("ftp://europepmc.org/PMC123", None),
        ] {
            assert_eq!(pmcid_in(url).as_deref(), want, "{url}");
        }
        let listing = "<ListBucketResult><Prefix>PMC7.</Prefix><CommonPrefixes><Prefix>PMC7.1/</Prefix></CommonPrefixes>\
            <CommonPrefixes><Prefix>PMC7.10/</Prefix></CommonPrefixes><CommonPrefixes><Prefix>PMC7.2/</Prefix></CommonPrefixes>\
            <CommonPrefixes><Prefix>PMC70.1/</Prefix></CommonPrefixes><CommonPrefixes><Prefix>PMC7.x/../</Prefix></CommonPrefixes></ListBucketResult>";
        let v = pmc_versions(listing, "PMC7");
        assert_eq!(
            v,
            ["PMC7.10", "PMC7.2", "PMC7.1"],
            "newest first, by number"
        );
        assert!(pmc_versions("not a listing", "PMC7").is_empty());
        let links = download_links(
            "https://europepmc.org/articles/PMC7?pdf=render",
            &[
                "http://journal.example/a.pdf".into(),
                "javascript:alert(1)".into(),
                "https://europepmc.org/articles/PMC7?pdf=render".into(),
            ],
            &v[..1],
        );
        assert_eq!(
            links,
            [
                "https://pmc-oa-opendata.s3.amazonaws.com/PMC7.10/PMC7.10.pdf",
                "https://europepmc.org/articles/PMC7?pdf=render",
                "https://journal.example/a.pdf"
            ]
        );
        assert_eq!(
            download_links(
                "https://a.example/x",
                &vec!["https://b.example/y".into(); 40],
                &v
            )
            .len(),
            5
        );
        let many: Vec<String> = (0..40).map(|i| format!("https://b.example/{i}")).collect();
        assert_eq!(
            download_links("https://a.example/x", &many, &v).len(),
            MAX_DOWNLOAD_LINKS
        );
    }

    #[test]
    fn a_stopped_download_is_remembered_once() {
        download_stop("one-that-is-running");
        assert!(download_stopped("one-that-is-running"));
        assert!(!download_stopped("one-that-is-running"));
        for i in 0..60 {
            download_stop(&format!("old-{i}"));
        }
        assert!(!download_stopped("old-0"), "the oldest falls off");
        assert!(download_stopped("old-59"));
    }

    #[test]
    fn ads_and_mdn_replies_are_read_and_checked() {
        let ads: Value = serde_json::from_str(r#"{"response":{"docs":[
            {"bibcode":"2019ApJ...882L..24A","title":["Black hole <b>shadow</b>"],"author":["Akiyama, K.","Bob"],"year":"2019","pub":"ApJL","doi":["10.3847/2041-8213/ab0ec7"],"abstract":"We image."},
            {"bibcode":"","title":["no id"]},{"bibcode":"bad code","title":["space"]},{"bibcode":"X","title":[]}]}}"#).expect("json");
        let a = parse_ads(&ads);
        assert_eq!(a.len(), 1);
        assert_eq!(a[0]["title"], "Black hole shadow");
        assert_eq!(
            a[0]["pageUrl"],
            "https://ui.adsabs.harvard.edu/abs/2019ApJ...882L..24A/abstract"
        );
        assert_eq!(a[0]["doi"], "10.3847/2041-8213/ab0ec7");
        let mdn: Value = serde_json::from_str(r#"{"documents":[{"title":"Array.prototype.map()","mdn_url":"/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map","summary":"Creates a new array."},{"title":"evil","mdn_url":"https://evil.example/x"},{"title":"up","mdn_url":"/en-US/../../x"}]}"#).expect("json");
        let m = parse_mdn(&mdn);
        assert_eq!(m.len(), 1);
        assert_eq!(m[0]["pageUrl"], "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map");
        assert!(ads_set_token("has spaces in it").is_err() && ads_set_token("").is_err());
        assert_eq!(url_part("a b/c"), "a%20b%2Fc");
    }

    fn access_of(items: &[Value]) -> Vec<String> {
        items
            .iter()
            .map(|i| {
                format!(
                    "{}={}",
                    i["id"].as_str().unwrap_or(""),
                    i["access"].as_str().unwrap_or("")
                )
            })
            .collect()
    }

    #[test]
    fn europepmc_results_are_sorted_into_four_kinds_of_access() {
        let reply = json!({ "hitCount": 5, "resultList": { "result": [
            { "id": "111", "source": "MED", "pmcid": "PMC1", "title": "Open paper with a PDF.", "authorString": "Ada L, Bo K.", "pubYear": "2026",
              "journalInfo": { "journal": { "title": "Journal of Tests" } }, "abstractText": "<h4>Background</h4>Cells <i>divide</i>.", "doi": "10.1/a", "isOpenAccess": "Y",
              "fullTextUrlList": { "fullTextUrl": [
                { "availability": "Open access", "availabilityCode": "OA", "documentStyle": "html", "site": "Europe_PMC", "url": "https://europepmc.org/articles/PMC1" },
                { "availability": "Open access", "availabilityCode": "OA", "documentStyle": "pdf", "site": "Europe_PMC", "url": "https://europepmc.org/articles/PMC1?pdf=render" } ] } },
            { "id": "222", "source": "MED", "title": "Free to read, no PDF", "pubYear": "2025", "doi": "10.1/b",
              "fullTextUrlList": { "fullTextUrl": [ { "availabilityCode": "F", "documentStyle": "html", "url": "http://example.org/free" } ] } },
            { "id": "333", "source": "MED", "title": "Subscription only", "doi": "10.1/c",
              "fullTextUrlList": { "fullTextUrl": [ { "availabilityCode": "S", "documentStyle": "doi", "url": "https://doi.org/10.1/c" },
                { "availabilityCode": "S", "documentStyle": "pdf", "url": "https://publisher.example/c.pdf" } ] } },
            { "id": "444", "source": "MED", "title": "Only a DOI", "doi": "10.1/d", "fullTextUrlList": null },
            { "id": "555", "source": "PAT", "title": "A bare record" },
            { "id": "", "title": "no id" }, { "id": "666", "title": "" },
            { "id": "777", "source": "MED", "title": "Bad link", "fullTextUrlList": { "fullTextUrl": [ { "availabilityCode": "OA", "documentStyle": "pdf", "url": "javascript:alert(1)" } ] } }
        ] } });
        let items = parse_europepmc(&reply);
        assert_eq!(
            access_of(&items),
            [
                "MED:111=download",
                "MED:222=online",
                "MED:333=paid",
                "MED:444=paid",
                "PAT:555=listing",
                "MED:777=listing"
            ]
        );
        assert_eq!(
            items[0]["fileUrl"],
            "https://europepmc.org/articles/PMC1?pdf=render"
        );
        assert_eq!(items[0]["title"], "Open paper with a PDF");
        assert_eq!(items[0]["venue"], "Journal of Tests");
        assert_eq!(items[0]["summary"], "Background Cells divide .");
        assert_eq!(
            items[1]["pageUrl"], "https://example.org/free",
            "http links are upgraded"
        );
        assert_eq!(
            items[2]["fileUrl"],
            Value::Null,
            "a subscription PDF is never offered as a download"
        );
        assert_eq!(items[3]["pageUrl"], "https://doi.org/10.1/d");
        assert_eq!(items[5]["fileUrl"], Value::Null);
        assert!(parse_europepmc(&json!({})).is_empty());
        assert!(parse_europepmc(&json!({ "resultList": { "result": "oops" } })).is_empty());
    }

    #[test]
    fn arxiv_feed_is_read() {
        let atom = r#"<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title type="html">ArXiv Query</title>
  <entry>
    <id>http://arxiv.org/abs/2612.01234v2</id>
    <updated>2026-12-10T00:00:00Z</updated>
    <published>2026-12-01T12:00:00Z</published>
    <title>Growth curves &amp; lag phases
      in mixed cultures</title>
    <summary>  We model &lt;i&gt;E. coli&lt;/i&gt; growth.
    </summary>
    <author><name>Ada Lovelace</name></author>
    <author><name>Bo Kim</name><arxiv:affiliation>X</arxiv:affiliation></author>
    <arxiv:doi xmlns:arxiv="http://arxiv.org/schemas/atom">10.1000/xyz</arxiv:doi>
    <link href="http://arxiv.org/abs/2612.01234v2" rel="alternate" type="text/html"/>
    <link title="pdf" href="http://arxiv.org/pdf/2612.01234v2" rel="related" type="application/pdf"/>
    <arxiv:primary_category xmlns:arxiv="http://arxiv.org/schemas/atom" term="q-bio.PE" scheme="http://arxiv.org/schemas/atom"/>
  </entry>
  <entry>
    <id>http://arxiv.org/api/errors#bad</id>
    <title>Error</title>
    <summary>incorrect id format</summary>
  </entry>
</feed>"#;
        let items = parse_arxiv(atom);
        assert_eq!(items.len(), 1);
        let it = &items[0];
        assert_eq!(it["id"], "2612.01234v2");
        assert_eq!(it["title"], "Growth curves & lag phases in mixed cultures");
        assert_eq!(it["authors"], "Ada Lovelace, Bo Kim");
        assert_eq!(it["year"], "2026");
        assert_eq!(it["venue"], "arXiv q-bio.PE");
        assert_eq!(it["access"], "download");
        assert_eq!(it["fileUrl"], "https://arxiv.org/pdf/2612.01234v2");
        assert_eq!(it["pageUrl"], "https://arxiv.org/abs/2612.01234v2");
        assert_eq!(it["doi"], "10.1000/xyz");
        assert_eq!(
            it["summary"], "We model <i>E. coli</i> growth.",
            "kept as text; the page shows it as text"
        );
        assert!(parse_arxiv("").is_empty());
        assert!(parse_arxiv("<feed><entry><id>x").is_empty());
    }

    #[test]
    fn gutenberg_books_prefer_epub_and_respect_copyright() {
        let reply = json!({ "count": 4, "results": [
            { "id": 84, "title": "Frankenstein; Or, The Modern Prometheus", "authors": [{ "name": "Shelley, Mary Wollstonecraft" }], "copyright": false,
              "subjects": ["Gothic fiction", "Science fiction"], "summaries": ["A scientist makes a creature."],
              "formats": { "text/html": "https://www.gutenberg.org/ebooks/84.html.images", "application/epub+zip": "https://www.gutenberg.org/ebooks/84.epub3.images", "text/plain; charset=us-ascii": "https://www.gutenberg.org/ebooks/84.txt.utf-8" } },
            { "id": 2, "title": "Text only", "authors": [], "copyright": false, "subjects": ["Essays"], "formats": { "text/plain; charset=utf-8": "http://www.gutenberg.org/ebooks/2.txt.utf-8" } },
            { "id": 3, "title": "Still in copyright", "copyright": true, "formats": { "application/epub+zip": "https://www.gutenberg.org/ebooks/3.epub3.images" } },
            { "id": 4, "title": "Web page only", "copyright": null, "formats": { "text/html": "https://www.gutenberg.org/ebooks/4.html.images" } },
            { "title": "no id" }
        ] });
        let items = parse_gutenberg(&reply);
        assert_eq!(
            access_of(&items),
            ["84=download", "2=download", "3=online", "4=online"]
        );
        assert_eq!(items[0]["fileExt"], "epub");
        assert_eq!(items[0]["authors"], "Shelley, Mary Wollstonecraft");
        assert_eq!(items[0]["summary"], "A scientist makes a creature.");
        assert_eq!(items[1]["fileExt"], "txt");
        assert_eq!(
            items[1]["fileUrl"],
            "https://www.gutenberg.org/ebooks/2.txt.utf-8"
        );
        assert_eq!(items[1]["summary"], "Essays");
        assert_eq!(items[2]["fileUrl"], Value::Null);
        assert_eq!(items[3]["pageUrl"], "https://www.gutenberg.org/ebooks/4");
    }

    #[test]
    fn pubmed_ids_then_summaries() {
        let ids = parse_pubmed_ids(
            &json!({ "esearchresult": { "count": "3", "idlist": ["31452104", "x1", "", "29999999", "30000000"] } }),
        );
        assert_eq!(ids, ["31452104", "29999999", "30000000"]);
        assert!(parse_pubmed_ids(&json!({ "error": "x" })).is_empty());
        let reply = json!({ "result": { "uids": ["31452104", "29999999", "30000000"],
            "31452104": { "uid": "31452104", "title": "Phage therapy revisited.", "pubdate": "2019 Aug", "fulljournalname": "The Lancet Infectious Diseases", "source": "Lancet Infect Dis",
                "authors": [{ "name": "Ada L", "authtype": "Author" }, { "name": "Bo K" }], "articleids": [{ "idtype": "pubmed", "value": "31452104" }, { "idtype": "doi", "value": "10.1016/x" }, { "idtype": "pmc", "value": "PMC6700000" }] },
            "29999999": { "title": "Paywalled", "pubdate": "2018", "source": "Cell", "articleids": [{ "idtype": "doi", "value": "10.1016/y" }, { "idtype": "pmc", "value": "pmc-id: PMC1;embargo" }] },
            "30000000": { "title": "Record only", "articleids": [] } } });
        let items = parse_pubmed(&reply, &ids);
        assert_eq!(
            access_of(&items),
            ["31452104=online", "29999999=paid", "30000000=listing"]
        );
        assert_eq!(
            items[0]["pageUrl"],
            "https://pmc.ncbi.nlm.nih.gov/articles/PMC6700000/"
        );
        assert_eq!(items[0]["title"], "Phage therapy revisited");
        assert_eq!(items[0]["authors"], "Ada L, Bo K");
        assert_eq!(items[0]["year"], "2019");
        assert_eq!(items[0]["venue"], "The Lancet Infectious Diseases");
        assert_eq!(
            items[1]["pageUrl"], "https://doi.org/10.1016/y",
            "an odd PMC value is not trusted"
        );
        assert_eq!(items[1]["venue"], "Cell");
        assert_eq!(
            items[2]["pageUrl"],
            "https://pubmed.ncbi.nlm.nih.gov/30000000/"
        );
        assert!(parse_pubmed(&json!({}), &ids).is_empty());
    }

    #[test]
    fn crossref_doaj_and_open_library_replies_are_read() {
        let cr = parse_crossref(&json!({ "status": "ok", "message": { "items": [
            { "DOI": "10.1000/abc", "title": ["A <i>titled</i> work"], "container-title": ["Journal of Things"], "author": [{ "given": "Ada", "family": "Lovelace" }, { "name": "The Consortium" }],
              "issued": { "date-parts": [[2025, 3, 1]] }, "abstract": "<jats:p>Short abstract.</jats:p>" },
            { "DOI": "10.1000/no-title", "title": [] }, { "title": ["no doi"] } ] } }));
        assert_eq!(access_of(&cr), ["10.1000/abc=paid"]);
        assert_eq!(cr[0]["title"], "A titled work");
        assert_eq!(cr[0]["authors"], "Ada Lovelace, The Consortium");
        assert_eq!(cr[0]["year"], "2025");
        assert_eq!(cr[0]["summary"], "Short abstract.");
        assert_eq!(cr[0]["pageUrl"], "https://doi.org/10.1000/abc");

        let dj = parse_doaj(&json!({ "total": 2, "results": [
            { "id": "abc123", "bibjson": { "title": "Open article", "year": "2024", "abstract": "Free for all.", "journal": { "title": "Open Journal" }, "author": [{ "name": "Cy D" }],
              "link": [{ "type": "fulltext", "url": "https://openjournal.example/1", "content_type": "HTML" }], "identifier": [{ "type": "eissn", "id": "1234-5678" }, { "type": "doi", "id": "10.5/x" }] } },
            { "id": "def456", "bibjson": { "title": "No links at all" } },
            { "id": "", "bibjson": { "title": "no id" } }, { "id": "zzz" } ] }));
        assert_eq!(access_of(&dj), ["abc123=online", "def456=listing"]);
        assert_eq!(dj[0]["pageUrl"], "https://openjournal.example/1");
        assert_eq!(dj[0]["doi"], "10.5/x");
        assert_eq!(dj[0]["venue"], "Open Journal");

        let ol = parse_openlibrary(&json!({ "numFound": 4, "docs": [
            { "key": "/works/OL1W", "title": "On the Origin of Species", "author_name": ["Charles Darwin"], "first_publish_year": 1859, "has_fulltext": true, "public_scan_b": true, "ia": ["bad id!", "originofspecies00darwuoft"] },
            { "key": "/works/OL2W", "title": "A modern textbook", "has_fulltext": true, "public_scan_b": false, "ia": ["modern00text"] },
            { "key": "/works/OL3W", "title": "Catalogue record" },
            { "key": "/authors/OL9A", "title": "not a work" } ] }));
        assert_eq!(
            access_of(&ol),
            ["OL1W=download", "OL2W=online", "OL3W=listing"]
        );
        assert_eq!(
            ol[0]["fileUrl"],
            "https://archive.org/download/originofspecies00darwuoft/originofspecies00darwuoft.pdf"
        );
        assert_eq!(ol[0]["pageUrl"], "https://openlibrary.org/works/OL1W");
        assert_eq!(ol[0]["year"], "1859");
        assert_eq!(
            ol[1]["fileUrl"],
            Value::Null,
            "a lending copy is never fetched"
        );
        assert!(
            !is_archive_id("../etc")
                && !is_archive_id("a/b")
                && !is_archive_id("")
                && is_archive_id("abc_1.2-x")
        );
    }

    #[test]
    fn unpaywall_says_whether_a_free_copy_exists() {
        let pdf = parse_unpaywall(
            &json!({ "is_oa": true, "best_oa_location": { "url": "https://repo.example/1", "url_for_pdf": "https://repo.example/1.pdf", "url_for_landing_page": "https://repo.example/1" } }),
        );
        assert_eq!(
            pdf,
            json!({ "access": "download", "fileUrl": "https://repo.example/1.pdf", "pageUrl": "https://repo.example/1" })
        );
        let page = parse_unpaywall(
            &json!({ "is_oa": true, "best_oa_location": { "url": "https://repo.example/2", "url_for_pdf": null } }),
        );
        assert_eq!(
            page,
            json!({ "access": "online", "fileUrl": null, "pageUrl": "https://repo.example/2" })
        );
        for closed in [
            json!({ "is_oa": false, "best_oa_location": null }),
            json!({}),
            json!({ "is_oa": true, "best_oa_location": { "url_for_pdf": "javascript:x" } }),
        ] {
            assert_eq!(
                parse_unpaywall(&closed),
                json!({ "access": "paid", "fileUrl": null, "pageUrl": null })
            );
        }
        assert!(
            is_doi("10.1016/j.cell.2020.01.001")
                && !is_doi("11.1/x")
                && !is_doi("10.1")
                && !is_doi("10.1/a b")
                && !is_doi("10.1/a?x=1")
        );
        assert!(
            is_email("me@example.org")
                && !is_email("me")
                && !is_email("me@host")
                && !is_email("a b@x.org")
                && !is_email("a@b@c.org")
                && !is_email("@x.org")
        );
        assert!(free_copy("not a doi", "me@example.org").is_err());
        assert!(free_copy("10.1/x", "nobody").unwrap_err().contains("email"));
    }

    #[test]
    fn news_feeds_are_read_in_three_dialects_and_bad_parts_are_dropped() {
        let rss = r#"<?xml version="1.0"?><rss version="2.0"><channel><title>BBC &amp; Co</title><link>https://example.org/</link>
          <item><title><![CDATA[Phage therapy <b>trial</b> begins]]></title><link>https://example.org/a?x=1&amp;y=2</link><pubDate>Wed, 16 Dec 2026 09:00:00 GMT</pubDate><description>&lt;p&gt;Trials in Georgia begin this week.&lt;/p&gt;</description></item>
          <item><title>Plain &lt;title&gt;</title><link> https://example.org/b </link><description>Plain</description></item>
          <item><title>Script link</title><link>javascript:alert(1)</link></item>
          <item><title></title><link>https://example.org/none</link></item>
          <item><title>Insecure is upgraded</title><link>http://example.org/c</link></item></channel></rss>"#;
        let f = parse_feed(rss);
        assert_eq!(f["name"], "BBC & Co");
        let titles: Vec<&str> = f["items"]
            .as_array()
            .expect("items")
            .iter()
            .map(|i| i["title"].as_str().unwrap_or(""))
            .collect();
        assert_eq!(
            titles,
            [
                "Phage therapy trial begins",
                "Plain",
                "Insecure is upgraded"
            ]
        );
        assert_eq!(f["items"][0]["link"], "https://example.org/a?x=1&y=2");
        assert_eq!(f["items"][0]["date"], "Wed, 16 Dec 2026 09:00:00 GMT");
        assert_eq!(
            f["items"][0]["summary"],
            "Trials in Georgia begin this week."
        );
        assert_eq!(
            f["items"][1]["summary"], "",
            "a summary the same as the title is dropped"
        );
        assert_eq!(f["items"][2]["link"], "https://example.org/c");

        let atom = r#"<feed xmlns="http://www.w3.org/2005/Atom"><title type="text">Nature</title>
          <entry><title type="html">A &lt;i&gt;new&lt;/i&gt; enzyme</title><link rel="self" href="https://example.org/self"/><link rel="alternate" href="https://example.org/paper"/><updated>2026-12-16T08:00:00Z</updated></entry>
          <entry><title>No rel</title><link href="https://example.org/two"/><published>2026-12-15T08:00:00Z</published></entry></feed>"#;
        let f = parse_feed(atom);
        assert_eq!(f["name"], "Nature");
        assert_eq!(
            f["items"][0],
            json!({ "title": "A new enzyme", "link": "https://example.org/paper", "date": "2026-12-16T08:00:00Z", "summary": "" })
        );
        assert_eq!(f["items"][1]["link"], "https://example.org/two");

        let rdf = r#"<rdf:RDF><channel><title>Old style</title><items><rdf:Seq/></items></channel>
          <item rdf:about="https://example.org/1"><title>One</title><link>https://example.org/1</link><dc:date>2026-12-16</dc:date></item></rdf:RDF>"#;
        let f = parse_feed(rdf);
        assert_eq!(
            f["items"].as_array().map(Vec::len),
            Some(1),
            "the <items> list is not an item"
        );
        assert_eq!(f["items"][0]["date"], "2026-12-16");

        let many: String = (0..80)
            .map(|i| {
                format!("<item><title>T{i}</title><link>https://example.org/{i}</link></item>")
            })
            .collect();
        assert_eq!(
            parse_feed(&many)["items"].as_array().map(Vec::len),
            Some(NEWS_ITEMS)
        );
        assert_eq!(parse_feed("not a feed")["items"], json!([]));
    }

    #[test]
    fn feed_addresses_must_be_public_https() {
        assert_eq!(
            feed_url(" https://feeds.bbci.co.uk/news/rss.xml ").as_deref(),
            Some("https://feeds.bbci.co.uk/news/rss.xml")
        );
        assert_eq!(
            feed_url("http://www.nature.com/nature.rss").as_deref(),
            Some("https://www.nature.com/nature.rss")
        );
        for bad in [
            "https://localhost/feed",
            "https://127.0.0.1/feed",
            "https://192.168.1.10/rss",
            "https://printer.local/rss",
            "https://nas.lan/x",
            "https://[::1]/x",
            "https://user@10.0.0.1/x",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "ftp://example.org/feed",
            "",
            "https://",
            "https://intranet/feed",
        ] {
            assert_eq!(feed_url(bad), None, "{bad}");
        }
        assert!(news("https://localhost/feed").is_err());
    }

    #[test]
    fn inspire_stackexchange_and_devforum_replies_are_read() {
        let ins = parse_inspire(&json!({ "hits": { "total": 3, "hits": [
            { "id": "2650000", "metadata": { "control_number": 2650000, "titles": [{ "title": "Dark matter at the <i>LHC</i>" }], "earliest_date": "2025-03-01",
              "authors": [{ "full_name": "Curie, Marie" }, { "full_name": "Bohr" }, { "full_name": "A, a" }, { "full_name": "B, b" }, { "full_name": "C, c" }, { "full_name": "D, d" }, { "full_name": "E, e" }],
              "arxiv_eprints": [{ "value": "2503.01234" }], "abstracts": [{ "value": "We look." }] } },
            { "metadata": { "control_number": 2650001, "titles": [{ "title": "Published only" }], "dois": [{ "value": "10.1103/x" }], "publication_info": [{ "journal_title": "Phys.Rev.D", "year": 2024 }], "earliest_date": "2024" } },
            { "metadata": { "control_number": 2650002, "titles": [{ "title": "Bad eprint" }], "arxiv_eprints": [{ "value": "../../etc" }] } },
            { "metadata": { "titles": [{ "title": "no number" }] } } ] } }));
        assert_eq!(
            access_of(&ins),
            ["2650000=download", "2650001=paid", "2650002=listing"]
        );
        assert_eq!(ins[0]["fileUrl"], "https://arxiv.org/pdf/2503.01234");
        assert_eq!(ins[0]["title"], "Dark matter at the LHC");
        assert_eq!(
            ins[0]["authors"],
            "Marie Curie, Bohr, a A, b B, c C, d D, and 1 others"
        );
        assert_eq!(ins[0]["venue"], "arXiv");
        assert_eq!(ins[1]["venue"], "Phys.Rev.D");
        assert_eq!(
            ins[2]["pageUrl"],
            "https://inspirehep.net/literature/2650002"
        );

        let se = parse_stackexchange(&json!({ "items": [
            { "question_id": 1, "title": "Luau &quot;type&quot; checking &amp; generics", "link": "https://stackoverflow.com/questions/1/luau", "answer_count": 2, "score": 7, "is_answered": true, "tags": ["lua", "roblox"], "owner": { "display_name": "dev&#39;s" }, "creation_date": 1735689600 },
            { "question_id": 2, "title": "Elsewhere", "link": "https://evil.example/q" },
            { "question_id": 3, "title": "Insecure link", "link": "javascript:alert(1)" } ], "quota_remaining": 299 }));
        assert_eq!(access_of(&se), ["1=online"]);
        assert_eq!(se[0]["title"], "Luau \"type\" checking & generics");
        assert_eq!(
            se[0]["summary"],
            "2 answers, answered · score 7 · lua, roblox"
        );
        assert_eq!(se[0]["authors"], "dev's");
        assert_eq!(se[0]["year"], "2025");

        let df = parse_discourse(
            &json!({ "topics": [{ "id": 42, "title": "How do I use RemoteEvents?", "slug": "how-do-i-use-remoteevents", "created_at": "2024-05-01T00:00:00Z" }, { "id": 43, "title": "Odd slug", "slug": "../x" }],
            "posts": [{ "topic_id": 42, "blurb": "Use <b>FireServer</b> from the client…", "username": "builderman" }] }),
            DEVFORUM,
            "devforum",
            "Roblox DevForum",
        );
        assert_eq!(access_of(&df), ["42=online"]);
        assert_eq!(
            df[0]["pageUrl"],
            "https://devforum.roblox.com/t/how-do-i-use-remoteevents/42"
        );
        assert_eq!(df[0]["summary"], "Use FireServer from the client…");
        assert_eq!(df[0]["authors"], "builderman");
        assert!(parse_discourse(&json!({}), DEVFORUM, "devforum", "x").is_empty());
        assert!(
            arxiv_id_ok("hep-th/9901001")
                && !arxiv_id_ok("")
                && !arxiv_id_ok("/x")
                && !arxiv_id_ok("a b")
        );
    }

    #[test]
    fn youtube_ids_and_titles_are_checked() {
        assert!(is_video_id("dQw4w9WgXcQ"));
        assert!(is_video_id("a_b-c_d-e_1"));
        for bad in [
            "",
            "short",
            "dQw4w9WgXcQ1",
            "dQw4w9WgXc?",
            "../../../../",
            "dQw4w9 gXcQ",
        ] {
            assert!(!is_video_id(bad), "{bad:?}");
        }
        assert_eq!(
            parse_oembed_title(&json!({ "title": "  A song  ", "author_name": "X" })).as_deref(),
            Some("A song")
        );
        assert_eq!(parse_oembed_title(&json!({ "title": "" })), None);
        assert_eq!(parse_oembed_title(&json!({ "error": "nope" })), None);
        assert_eq!(
            parse_oembed_title(&json!({ "title": "x".repeat(500) })).map(|t| t.chars().count()),
            Some(161)
        );
        // nothing valid to ask about: no request is made, and the answer is empty
        assert_eq!(youtube_titles(&["bad id".into(), "../x".into()]), json!({}));
    }

    #[test]
    fn only_plain_https_addresses_pass() {
        assert_eq!(
            https("https://a.org/x?y=1").as_deref(),
            Some("https://a.org/x?y=1")
        );
        assert_eq!(
            https(" http://a.org/x ").as_deref(),
            Some("https://a.org/x")
        );
        for bad in [
            "",
            "ftp://a.org/x",
            "javascript:alert(1)",
            "file:///etc/passwd",
            "https://",
            "https://a b.org",
            "https://a.org/\"x",
            "data:text/html,x",
            "//a.org/x",
        ] {
            assert_eq!(https(bad), None, "{bad:?}");
        }
    }

    #[test]
    fn a_download_must_be_what_it_claims() {
        assert!(looks_like("pdf", b"%PDF-1.7\n..."));
        assert!(!looks_like("pdf", b"<!DOCTYPE html><title>Sign in</title>"));
        assert!(looks_like(
            "epub",
            b"PK\x03\x04mimetypeapplication/epub+zip"
        ));
        assert!(!looks_like("epub", b"%PDF-1.7"));
        assert!(looks_like("txt", b"The Project Gutenberg eBook of ..."));
        assert!(!looks_like("txt", b"  <html><body>Error"));
        assert!(!looks_like("txt", b"abc\0def"));
        assert!(!looks_like("exe", b"MZ"));
    }

    #[test]
    fn file_names_and_queries_are_cleaned() {
        assert_eq!(
            file_title("Growth: curves / lag\\phases? <2026>"),
            "Growth curves lag phases 2026"
        );
        assert_eq!(file_title("../../etc/passwd"), ".. .. etc passwd");
        assert_eq!(file_title("???"), "Download");
        assert_eq!(file_title(&"x".repeat(300)).chars().count(), 90);
        assert_eq!(clean_query("  mito\u{0}chondria\n "), "mitochondria");
        assert_eq!(clean_query(&"q".repeat(1000)).len(), MAX_QUERY_CHARS);
        assert_eq!(clip("a   b\n c", 100), "a b c");
        assert_eq!(clip("abcdef", 3), "abc…");
        assert!(search("europepmc", "   ", false).is_err());
        assert!(search("somewhere", "x", false).is_err());
    }

    #[test]
    fn download_refuses_bad_kinds_and_addresses_before_any_network_use() {
        let dir = std::env::temp_dir();
        let get_it = |url: &str, ext: &str| {
            let ask = DownloadAsk {
                url: url.into(),
                ext: ext.into(),
                ..Default::default()
            };
            download(&dir, &ask, &|_, _| {})
        };
        assert!(get_it("https://a.org/x.exe", "exe").is_err());
        assert!(get_it("file:///etc/passwd", "pdf").is_err());
        assert!(get_it("javascript:alert(1)", "txt").is_err());
    }

    #[test]
    fn a_playlist_page_and_its_continuation_are_read_in_order() {
        let html = r#"<script>var ytInitialData = {"contents":{"a":[{"playlistVideoRenderer":{"videoId":"aaaaaaaaaaa","title":{"runs":[{"text":"First song"}]}}},{"playlistVideoRenderer":{"videoId":"bbbbbbbbbbb","title":{"simpleText":"Second"}}},{"continuationItemRenderer":{"continuationEndpoint":{"continuationCommand":{"token":"TOKEN1"}}}}]}};</script><script>ytcfg.set({"INNERTUBE_CLIENT_VERSION":"2.20251201.01.00"});</script>"#;
        let data = json_after(html, "ytInitialData = ").expect("page data");
        assert_eq!(client_version(html).as_deref(), Some("2.20251201.01.00"));
        let (mut songs, mut next) = (Vec::new(), None);
        collect_playlist(&data, &mut songs, &mut next);
        assert_eq!(
            songs,
            vec![
                ("aaaaaaaaaaa".to_string(), "First song".to_string()),
                ("bbbbbbbbbbb".to_string(), "Second".to_string())
            ]
        );
        assert_eq!(next.as_deref(), Some("TOKEN1"));
        // a continuation reply in the newer layout, ending the list (no token)
        let reply = json!({"onResponseReceivedActions":[{"appendContinuationItemsAction":{"continuationItems":[
            {"lockupViewModel":{"contentId":"ccccccccccc","contentType":"LOCKUP_CONTENT_TYPE_VIDEO","metadata":{"lockupMetadataViewModel":{"title":{"content":"Third"}}}}},
            {"lockupViewModel":{"contentId":"PLxxxxxxxxxxxx","contentType":"LOCKUP_CONTENT_TYPE_PLAYLIST"}},
            {"playlistVideoRenderer":{"videoId":"not-an-id"}}]}}]});
        collect_playlist(&reply, &mut songs, &mut next);
        assert_eq!(songs.len(), 3, "only real video ids are kept");
        assert_eq!(songs[2].1, "Third");
        assert!(!is_list_id("bad id!"));
        assert!(is_list_id("PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"));
    }

    #[test]
    fn days_become_calendar_dates() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(19_782), (2024, 2, 29)); // a leap day
        assert_eq!(civil_from_days(20_804), (2026, 12, 17));
        assert_eq!(date_years_ago(0).len(), 10);
    }
}
