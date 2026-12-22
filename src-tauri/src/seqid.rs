//! Sequence ID: NCBI BLAST searches and taxonomy lookups (needs internet; see docs/SEQUENCE-ID.md).
//!
//! The page drives a search step by step (submit, check, fetch), so a search survives the app
//! closing: the request id (RID) is saved with the run. This module only talks to NCBI and reads
//! its replies; scoring and the common-ancestry check are in web/seqid.js.
//!
//! NCBI's rules for the BLAST URL API: contact the server at most once every 10 seconds, and
//! check any one search at most once a minute. Both are enforced here, whatever the page asks.
//! Only the sequence (to BLAST) and taxon ids (to E-utilities) are sent, with the app's name and,
//! if the user gave one in Settings, an email address, as NCBI asks.

use serde_json::{json, Map, Value};
use std::{
    collections::HashMap,
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};

const BLAST: &str = "https://blast.ncbi.nlm.nih.gov/Blast.cgi";
const EFETCH: &str = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi";
const TOOL: &str = "HeliumWorkspace";
/// The databases offered: NCBI's curated 16S rRNA type strains (bacteria and archaea), and the
/// general nucleotide collection. The 16S name has a second spelling, tried if the first is refused.
const DATABASES: [&str; 2] = ["rRNA_typestrains/16S_ribosomal_RNA", "core_nt"];
const DB_16S_OTHER: &str = "rRNA_typestrains/prokaryotic_16S_ribosomal_RNA";
pub const MAX_BASES: usize = 10_000;
const MAX_HITS: usize = 100;
/// HSPs kept per hit: positions in the result, alignments in the cache (3.0.1 test 4)
const HSPS_KEPT: usize = 10;
/// The longest stretch of alignment text kept for one HSP (query, midline and subject each)
const ALIGN_TEXT_MAX: usize = 20_000;
/// Alignment caches kept (one file per search); the oldest go first. Derived: deleting the
/// folder loses only the Alignments view of old searches.
const ALIGN_CACHES_KEPT: usize = 40;
const MAX_TAXIDS: usize = 100;
const MAX_REPLY: u64 = 32 * 1024 * 1024;
const TIMEOUT: Duration = Duration::from_secs(60);
const GAP: Duration = Duration::from_secs(10); // between any two BLAST requests
const POLL_GAP: Duration = Duration::from_secs(60); // between two checks of one search

static LAST_CONTACT: Mutex<Option<Instant>> = Mutex::new(None);
static LAST_POLL: Mutex<Option<HashMap<String, Instant>>> = Mutex::new(None);

fn endpoint(real: &'static str, _name: &str) -> String {
    #[cfg(feature = "e2e")]
    if let Ok(base) = std::env::var("CAL_TEST_ONLINE_BASE") {
        return format!("{base}/{_name}");
    }
    real.to_string()
}

fn gaps() -> (Duration, Duration) {
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_ONLINE_BASE").is_some() {
        return (Duration::from_millis(50), Duration::from_millis(300));
    }
    (GAP, POLL_GAP)
}

/// Waits until 10 s have passed since the last BLAST request (NCBI's rule).
fn polite() {
    let gap = gaps().0;
    let wait = {
        let Ok(mut last) = LAST_CONTACT.lock() else {
            return;
        };
        let now = Instant::now();
        let wait = last
            .map(|t| gap.saturating_sub(now.duration_since(t)))
            .unwrap_or_default();
        *last = Some(now + wait);
        wait
    };
    if !wait.is_zero() {
        std::thread::sleep(wait);
    }
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(TIMEOUT))
        .user_agent(concat!(
            "HeliumWorkspace/",
            env!("CARGO_PKG_VERSION"),
            " (desktop app; sequence identification)"
        ))
        .build()
        .into()
}

fn read_body(resp: ureq::http::Response<ureq::Body>) -> Result<String, String> {
    let mut text = String::new();
    let mut resp = resp;
    resp.body_mut()
        .as_reader()
        .take(MAX_REPLY)
        .read_to_string(&mut text)
        .map_err(|e| format!("NCBI sent a reply that could not be read ({e})."))?;
    Ok(text)
}

fn net(e: ureq::Error) -> String {
    match e {
        ureq::Error::StatusCode(429) => {
            "NCBI is busy and asked us to slow down. Try again in a few minutes.".into()
        }
        ureq::Error::StatusCode(c) => format!("NCBI answered with an error ({c})."),
        ureq::Error::Timeout(_)
        | ureq::Error::Io(_)
        | ureq::Error::HostNotFound
        | ureq::Error::ConnectionFailed => "offline".into(),
        other => format!("NCBI could not be reached ({other})."),
    }
}

/// A DNA sequence as BLAST takes it: letters only, upper case, RNA's U as T.
/// Errs if a letter is not in the nucleotide alphabet (IUPAC codes allowed).
pub fn clean_sequence(raw: &str) -> Result<String, String> {
    let mut out = String::new();
    for c in raw.chars() {
        if c.is_whitespace() || c.is_ascii_digit() || c == '-' || c == '*' {
            continue;
        }
        let u = c.to_ascii_uppercase();
        let u = if u == 'U' { 'T' } else { u };
        if !"ACGTNRYKMSWBDHV".contains(u) {
            return Err(format!("“{c}” is not a DNA or RNA letter."));
        }
        out.push(u);
    }
    if out.is_empty() {
        return Err("The sequence is empty.".into());
    }
    if out.len() > MAX_BASES {
        return Err(format!(
            "The sequence is {} bases long; at most {MAX_BASES} can be searched at once.",
            out.len()
        ));
    }
    Ok(out)
}

/// `RID = …` and `RTOE = …` from the reply to a submission.
pub fn parse_put(reply: &str) -> Result<(String, u64), String> {
    let field = |name: &str| {
        reply.lines().find_map(|l| {
            let l = l.trim();
            let rest = l.strip_prefix(name)?.trim_start();
            rest.strip_prefix('=').map(|v| v.trim().to_string())
        })
    };
    let rid = field("RID").filter(|r| {
        !r.is_empty() && r.len() <= 40 && r.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
    });
    match rid {
        Some(rid) => Ok((
            rid,
            field("RTOE")
                .and_then(|t| t.parse().ok())
                .unwrap_or(30)
                .min(3600),
        )),
        None => {
            // NCBI puts its reason in a message on the page
            let why = reply
                .lines()
                .find(|l| l.contains("Error") || l.contains("not found") || l.contains("error"))
                .map(|l| strip_tags(l).trim().chars().take(200).collect::<String>())
                .filter(|s| !s.is_empty());
            Err(
                why.map_or("NCBI did not start the search.".to_string(), |w| {
                    format!("NCBI did not start the search: {w}")
                }),
            )
        }
    }
}

fn strip_tags(s: &str) -> String {
    let mut out = String::new();
    let mut inside = false;
    for c in s.chars() {
        match c {
            '<' => inside = true,
            '>' => inside = false,
            c if !inside => out.push(c),
            _ => {}
        }
    }
    out
}

/// Submits one sequence: `{ rid, rtoe, database }`.
/// A 300-base piece of the *Escherichia coli* 16S rRNA gene (GenBank J01695), used only by
/// `blast_check` as a query known to hit the 16S database. Short on purpose: NCBI answers a short
/// megablast quickly, so the check does not keep the user waiting.
const CHECK_QUERY: &str = "AAATTGAAGAGTTTGATCATGGCTCAGATTGAACGCTGGCGGCAGGCCTAACACATGCAAGTCGAACGGTAACAGGAAGAAGCTTGCTTCTTTGCTGACGAGTGGCGGACGGGTGAGTAATGTCTGGGAAACTGCCTGATGGAGGGGGATAACTACTGGAAACGGTAGCTAATACCGCATAACGTCGCAAGACCAAAGAGGGGGACCTTCGGGCCTCTTGCCATCGGATGTGCCCAGATGGGATTAGCTAGTAGGTGGGGTAACGGCTCACCTAGGCGACGATCCCTAGCTGGTCTGAGAGG";

/// Checks the whole BLAST chain against the real NCBI, step by step, and says what worked.
///
/// This exists because "is BLAST connected?" cannot be answered by reading code: it depends on
/// the machine's DNS, its TLS, whatever proxy or firewall sits in front of it, and NCBI's own
/// mood. So each step is tried for real and reported separately, with the time it took, and a
/// step that fails says what to do about it rather than only that it failed.
///
/// What it does NOT do is wait for a search to finish — that takes minutes and proves nothing
/// extra. It submits a short query known to hit the 16S database, reads the RID back, and polls
/// once; a RID that comes back and a status that parses mean the submit, the form, the reply
/// parser and the rate limiter are all working. Fetching and reading a finished result is covered
/// by the app's own test suite against a stand-in server.
///
/// Returns `{ ok, steps: [{ step, ok, detail, ms }], rid }`. Never errs: a failure is a step with
/// `ok: false`, because the point of the check is to report rather than to stop.
pub fn blast_check(email: &str) -> Value {
    let mut steps: Vec<Value> = Vec::new();
    let mut rid = String::new();
    let mut all_ok = true;
    let step = |steps: &mut Vec<Value>,
                all_ok: &mut bool,
                name: &str,
                ok: bool,
                detail: String,
                ms: u128| {
        if !ok {
            *all_ok = false;
        }
        steps.push(json!({ "step": name, "ok": ok, "detail": detail, "ms": ms }));
    };

    // 1. the BLAST host answers at all
    let t0 = Instant::now();
    let reach = agent()
        .get(&format!("{}?CMD=Info", endpoint(BLAST, "blast")))
        .call();
    let ms = t0.elapsed().as_millis();
    match reach {
        Ok(r) => {
            let code = r.status().as_u16();
            step(
                &mut steps,
                &mut all_ok,
                "Reach blast.ncbi.nlm.nih.gov",
                code < 400,
                format!("HTTP {code}"),
                ms,
            );
        }
        Err(e) => {
            let why = net(e);
            let detail = if why == "offline" {
                "Could not connect. Check this computer is online, and that no firewall or proxy is blocking blast.ncbi.nlm.nih.gov.".to_string()
            } else {
                why
            };
            step(
                &mut steps,
                &mut all_ok,
                "Reach blast.ncbi.nlm.nih.gov",
                false,
                detail,
                ms,
            );
            // nothing else can work if the host is unreachable
            return json!({ "ok": false, "steps": steps, "rid": rid });
        }
    }

    // 2. a real submit: 300 bases of E. coli 16S against the 16S type-strain database
    let t1 = Instant::now();
    let put = blast_put(CHECK_QUERY, DATABASES[0], email);
    let ms = t1.elapsed().as_millis();
    match &put {
        Ok(v) => {
            rid = v["rid"].as_str().unwrap_or_default().to_string();
            let rtoe = v["rtoe"].as_u64().unwrap_or(0);
            step(
                &mut steps,
                &mut all_ok,
                "Submit a 300-base test query",
                !rid.is_empty(),
                format!(
                    "NCBI gave the search the identifier {rid} and expects about {rtoe} s for it"
                ),
                ms,
            );
        }
        Err(e) => {
            step(
                &mut steps,
                &mut all_ok,
                "Submit a 300-base test query",
                false,
                if e == "offline" {
                    "Could not reach NCBI to submit.".into()
                } else {
                    e.clone()
                },
                ms,
            );
            return json!({ "ok": false, "steps": steps, "rid": rid });
        }
    }

    // 3. one status poll. Waiting is the expected answer this soon, and is a pass: it means the
    //    identifier was accepted and the status reply parsed.
    let t2 = Instant::now();
    let status = blast_status(&rid);
    let ms = t2.elapsed().as_millis();
    match &status {
        Ok(v) => {
            // parse_status answers in upper case: WAITING, READY, NOHITS, FAILED or UNKNOWN.
            // Waiting is the expected answer this soon and counts as a pass; so does a search that
            // has already finished, with hits or without.
            let st = v["status"].as_str().unwrap_or("");
            let ok = matches!(st, "WAITING" | "READY" | "NOHITS");
            step(
                &mut steps,
                &mut all_ok,
                "Ask how the search is getting on",
                ok,
                match st {
                    "WAITING" => {
                        "Still running, which is what NCBI should say this soon after submitting."
                            .to_string()
                    }
                    "READY" => "Already finished, with hits.".to_string(),
                    "NOHITS" => "Already finished, having found nothing. That is odd for this query, but it is not the connection at fault.".to_string(),
                    "FAILED" => "NCBI says the search itself failed.".to_string(),
                    other => format!("NCBI answered something this app does not know ({other})."),
                },
                ms,
            );
        }
        Err(e) => step(
            &mut steps,
            &mut all_ok,
            "Ask how the search is getting on",
            false,
            e.clone(),
            ms,
        ),
    }

    // 4. the other host: E-utilities, which fills in the taxonomy beside each hit
    let t3 = Instant::now();
    let tax = taxonomy(&[562], email);
    let ms = t3.elapsed().as_millis();
    match &tax {
        Ok(v) => {
            let got = v
                .get("562")
                .and_then(|x| x.as_array())
                .map(|a| a.len())
                .unwrap_or(0);
            step(
                &mut steps,
                &mut all_ok,
                "Reach eutils.ncbi.nlm.nih.gov for taxonomy",
                got > 0,
                if got > 0 {
                    format!("Read a lineage of {got} ranks for Escherichia coli.")
                } else {
                    "Connected, but the reply had no lineage in it.".to_string()
                },
                ms,
            );
        }
        Err(e) => step(
            &mut steps,
            &mut all_ok,
            "Reach eutils.ncbi.nlm.nih.gov for taxonomy",
            false,
            if e == "offline" {
                "Could not connect. BLAST itself may still work: this host only supplies the taxonomy shown beside each hit.".into()
            } else {
                e.clone()
            },
            ms,
        ),
    }

    json!({ "ok": all_ok, "steps": steps, "rid": rid })
}

pub fn blast_put(seq: &str, database: &str, email: &str) -> Result<Value, String> {
    let seq = clean_sequence(seq)?;
    if !DATABASES.contains(&database) {
        return Err("That is not a database this app searches.".into());
    }
    let try_db = |db: &str| -> Result<(String, u64), String> {
        polite();
        let mut form = vec![
            ("CMD", "Put".to_string()),
            ("PROGRAM", "blastn".into()),
            ("MEGABLAST", "on".into()),
            ("DATABASE", db.to_string()),
            ("QUERY", seq.clone()),
            ("HITLIST_SIZE", MAX_HITS.to_string()),
            ("TOOL", TOOL.into()),
        ];
        let email = email.trim();
        if email.contains('@') && email.len() <= 120 && !email.contains(char::is_whitespace) {
            form.push(("EMAIL", email.to_string()));
        }
        let resp = agent()
            .post(&endpoint(BLAST, "blast"))
            .send_form(form.iter().map(|(k, v)| (*k, v.as_str())))
            .map_err(net)?;
        parse_put(&read_body(resp)?)
    };
    let (rid, rtoe, db) = match try_db(database) {
        Ok((r, t)) => (r, t, database.to_string()),
        Err(e) if database == DATABASES[0] && e != "offline" => {
            let (r, t) = try_db(DB_16S_OTHER).map_err(|_| e)?;
            (r, t, DB_16S_OTHER.to_string())
        }
        Err(e) => return Err(e),
    };
    Ok(json!({ "rid": rid, "rtoe": rtoe, "database": db }))
}

fn rid_ok(rid: &str) -> bool {
    !rid.is_empty() && rid.len() <= 40 && rid.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

/// `Status=WAITING|READY|FAILED|UNKNOWN` from a status reply.
pub fn parse_status(reply: &str) -> &'static str {
    let s = reply
        .lines()
        .find_map(|l| l.trim().strip_prefix("Status="))
        .map(str::trim)
        .unwrap_or("");
    match s {
        "READY" => {
            // READY with "ThereAreHits=no" is a finished search that found nothing
            if reply.lines().any(|l| l.trim() == "ThereAreHits=no") {
                "NOHITS"
            } else {
                "READY"
            }
        }
        "WAITING" => "WAITING",
        "FAILED" => "FAILED",
        _ => "UNKNOWN",
    }
}

/// Checks a search: `{ status, wait }`. Asked again within a minute, it answers WAITING with the
/// seconds left, without contacting NCBI.
pub fn blast_status(rid: &str) -> Result<Value, String> {
    if !rid_ok(rid) {
        return Err("That is not a BLAST search id.".into());
    }
    let poll_gap = gaps().1;
    {
        let mut map = LAST_POLL.lock().map_err(|_| "broken")?;
        let map = map.get_or_insert_with(HashMap::new);
        if let Some(t) = map.get(rid) {
            let since = t.elapsed();
            if since < poll_gap {
                return Ok(
                    json!({ "status": "WAITING", "wait": (poll_gap - since).as_secs() + 1 }),
                );
            }
        }
        map.insert(rid.to_string(), Instant::now());
    }
    polite();
    let resp = agent()
        .get(&endpoint(BLAST, "blast"))
        .query("CMD", "Get")
        .query("FORMAT_OBJECT", "SearchInfo")
        .query("RID", rid)
        .call()
        .map_err(net)?;
    Ok(json!({ "status": parse_status(&read_body(resp)?), "wait": poll_gap.as_secs() }))
}

fn num(v: &Value, k: &str) -> f64 {
    v.get(k).and_then(Value::as_f64).unwrap_or(0.0)
}

/// Reads a BLAST JSON2_S reply: `{ queryLen, hits: [...] }`, the best HSP of each hit.
pub fn parse_result(reply: &Value) -> Result<Value, String> {
    let search = reply
        .pointer("/BlastOutput2/0/report/results/search")
        .or_else(|| reply.pointer("/BlastOutput2/report/results/search"))
        .ok_or("NCBI's reply did not hold a search result.")?;
    let qlen = num(search, "query_len").max(1.0);
    let mut hits = Vec::new();
    for h in search
        .get("hits")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .take(MAX_HITS)
    {
        let d = h.pointer("/description/0").cloned().unwrap_or(Value::Null);
        let best = h
            .get("hsps")
            .and_then(Value::as_array)
            .and_then(|hs| {
                hs.iter()
                    .max_by(|a, b| num(a, "bit_score").total_cmp(&num(b, "bit_score")))
            })
            .cloned()
            .unwrap_or(Value::Null);
        let align = num(&best, "align_len").max(1.0);
        let covered = (num(&best, "query_to") - num(&best, "query_from")).abs() + 1.0;
        // 3.0.1 test 4: every HSP's place, for the graphic summary, total score and query cover
        // (NCBI's "Query Cover" counts the query covered by all of a hit's HSPs, not the best one)
        let mut hsps: Vec<&Value> = h
            .get("hsps")
            .and_then(Value::as_array)
            .map(|a| a.iter().collect())
            .unwrap_or_default();
        hsps.sort_by(|a, b| num(b, "bit_score").total_cmp(&num(a, "bit_score")));
        let total: f64 = hsps.iter().map(|x| num(x, "bit_score")).sum();
        let places: Vec<Value> = hsps
            .iter()
            .take(HSPS_KEPT)
            .map(|x| {
                json!({
                    "qf": num(x, "query_from"), "qt": num(x, "query_to"),
                    "hf": num(x, "hit_from"), "ht": num(x, "hit_to"),
                    "bits": num(x, "bit_score"), "evalue": num(x, "evalue"),
                })
            })
            .collect();
        let cover_all = covered_by(&hsps, qlen);
        let s = |k: &str| {
            d.get(k)
                .and_then(Value::as_str)
                .unwrap_or("")
                .chars()
                .take(300)
                .collect::<String>()
        };
        hits.push(json!({
            "accession": s("accession"),
            "title": s("title"),
            "taxid": d.get("taxid").and_then(Value::as_u64).unwrap_or(0),
            "sciname": s("sciname"),
            "identity": (num(&best, "identity") / align * 1000.0).round() / 10.0,
            "cover": ((covered / qlen).min(1.0) * 1000.0).round() / 10.0,
            "evalue": num(&best, "evalue"),
            "bits": num(&best, "bit_score"),
            "alignLen": align,
            "hitLen": num(h, "len"),
            "totalBits": (total * 10.0).round() / 10.0,
            "coverAll": (cover_all * 1000.0).round() / 10.0,
            "hsps": places,
        }));
    }
    Ok(json!({ "queryLen": qlen, "hits": hits }))
}

/// The share of the query (0 to 1) covered by the union of the HSPs' query ranges.
fn covered_by(hsps: &[&Value], qlen: f64) -> f64 {
    let mut spans: Vec<(f64, f64)> = hsps
        .iter()
        .map(|x| {
            let (a, b) = (num(x, "query_from"), num(x, "query_to"));
            (a.min(b), a.max(b))
        })
        .collect();
    spans.sort_by(|a, b| a.0.total_cmp(&b.0));
    let (mut sum, mut end) = (0.0, f64::MIN);
    for (a, b) in spans {
        if b <= end {
            continue;
        }
        let from = a.max(end + 1.0);
        sum += b - from + 1.0;
        end = b;
    }
    (sum / qlen.max(1.0)).min(1.0)
}

/// The alignment text of each hit's HSPs, in the order of the hits in the result:
/// `[[{ qseq, hseq, midline, qf, qt, hf, ht, qs, hs, bits, score, evalue, identity, positive,
/// gaps, alignLen }…]…]`. Text longer than ALIGN_TEXT_MAX is cut (and says so).
pub fn parse_alignments(reply: &Value) -> Value {
    let Some(search) = reply
        .pointer("/BlastOutput2/0/report/results/search")
        .or_else(|| reply.pointer("/BlastOutput2/report/results/search"))
    else {
        return json!([]);
    };
    let text = |x: &Value, k: &str| {
        let s = x.get(k).and_then(Value::as_str).unwrap_or("");
        s.chars().take(ALIGN_TEXT_MAX).collect::<String>()
    };
    let word = |x: &Value, k: &str| {
        x.get(k)
            .and_then(Value::as_str)
            .unwrap_or("Plus")
            .chars()
            .take(8)
            .collect::<String>()
    };
    let hits: Vec<Value> = search
        .get("hits")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .take(MAX_HITS)
        .map(|h| {
            let mut hsps: Vec<&Value> = h
                .get("hsps")
                .and_then(Value::as_array)
                .map(|a| a.iter().collect())
                .unwrap_or_default();
            hsps.sort_by(|a, b| num(b, "bit_score").total_cmp(&num(a, "bit_score")));
            Value::Array(
                hsps.iter()
                    .take(HSPS_KEPT)
                    .map(|x| {
                        let q = text(x, "qseq");
                        json!({
                            "qseq": q, "hseq": text(x, "hseq"), "midline": text(x, "midline"),
                            "cut": x.get("qseq").and_then(Value::as_str).map(|s| s.chars().count() > ALIGN_TEXT_MAX).unwrap_or(false),
                            "qf": num(x, "query_from"), "qt": num(x, "query_to"),
                            "hf": num(x, "hit_from"), "ht": num(x, "hit_to"),
                            "qs": word(x, "query_strand"), "hs": word(x, "hit_strand"),
                            "bits": num(x, "bit_score"), "score": num(x, "score"), "evalue": num(x, "evalue"),
                            "identity": num(x, "identity"), "positive": num(x, "positive"),
                            "gaps": num(x, "gaps"), "alignLen": num(x, "align_len"),
                        })
                    })
                    .collect(),
            )
        })
        .collect();
    Value::Array(hits)
}

/// Where a search's alignments are kept: <data>/seqid-cache/<rid>.json
fn cache_dir(data: &Path) -> PathBuf {
    data.join("seqid-cache")
}
/// Keeps a finished search's alignments, and lets the oldest caches go past ALIGN_CACHES_KEPT.
pub fn keep_alignments(data: &Path, rid: &str, alignments: &Value) -> Result<(), String> {
    if !rid_ok(rid) {
        return Err("That is not a BLAST search id.".into());
    }
    let dir = cache_dir(data);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let bytes = serde_json::to_vec(alignments).map_err(|e| e.to_string())?;
    // sealed when the workspace lock is on, like the rest of the data folder
    crate::lockfiles::write(&dir.join(format!("{rid}.json")), &bytes)?;
    let mut files: Vec<(std::time::SystemTime, PathBuf)> = fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    files.sort_by_key(|f| std::cmp::Reverse(f.0));
    for (_, old) in files.into_iter().skip(ALIGN_CACHES_KEPT) {
        let _ = fs::remove_file(old);
    }
    Ok(())
}
/// One hit's alignments from a search's cache (`hit` counts from 0, in the result's order), or
/// null when the cache is gone (deleted, or a search older than this feature).
pub fn alignments_of(data: &Path, rid: &str, hit: usize) -> Result<Value, String> {
    if !rid_ok(rid) {
        return Err("That is not a BLAST search id.".into());
    }
    let p = cache_dir(data).join(format!("{rid}.json"));
    if !p.exists() {
        return Ok(Value::Null);
    }
    let bytes = crate::lockfiles::read(&p)?;
    let all: Value = serde_json::from_slice(&bytes)
        .map_err(|_| "The kept alignments could not be read.".to_string())?;
    Ok(all.get(hit).cloned().unwrap_or(Value::Null))
}

/// Fetches a finished search's hits; its alignments go to the cache (keep_alignments).
pub fn blast_result(data: &Path, rid: &str) -> Result<Value, String> {
    if !rid_ok(rid) {
        return Err("That is not a BLAST search id.".into());
    }
    polite();
    let resp = agent()
        .get(&endpoint(BLAST, "blast"))
        .query("CMD", "Get")
        .query("RID", rid)
        .query("FORMAT_TYPE", "JSON2_S")
        .query("HITLIST_SIZE", MAX_HITS.to_string())
        .call()
        .map_err(net)?;
    let text = read_body(resp)?;
    let v: Value = serde_json::from_str(&text)
        .map_err(|_| "NCBI's result could not be read (it may not be finished).".to_string())?;
    let out = parse_result(&v)?;
    // the Alignments view needs this; the hits are still good without it
    if let Err(e) = keep_alignments(data, rid, &parse_alignments(&v)) {
        eprintln!("seqid: could not keep the alignments of {rid}: {e}");
    }
    Ok(out)
}

/// The text between `<tag>` and `</tag>` at the start of `s` (after whitespace), and the rest.
fn tag_text<'a>(s: &'a str, tag: &str) -> Option<&'a str> {
    let open = format!("<{tag}>");
    let close = format!("</{tag}>");
    let start = s.find(&open)? + open.len();
    let end = s[start..].find(&close)? + start;
    Some(&s[start..end])
}

fn unescape(s: &str) -> String {
    s.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&amp;", "&")
}

/// Reads an E-utilities taxonomy reply: `{ taxid: [{ rank, name, taxid }…] }`, the lineage from
/// the top down, ending with the taxon itself.
pub fn parse_taxonomy(xml: &str) -> Map<String, Value> {
    let mut out = Map::new();
    // each record is a top-level <Taxon> ... </Taxon> whose <LineageEx> holds inner <Taxon>s
    let mut rest = xml;
    while let Some(start) = rest.find("<Taxon>") {
        let body_start = start + "<Taxon>".len();
        // the record ends at the </Taxon> that balances it
        let mut depth = 1;
        let mut i = body_start;
        let bytes = rest.as_bytes();
        let mut end = None;
        while i < rest.len() {
            if rest[i..].starts_with("<Taxon>") {
                depth += 1;
                i += 7;
            } else if rest[i..].starts_with("</Taxon>") {
                depth -= 1;
                if depth == 0 {
                    end = Some(i);
                    break;
                }
                i += 8;
            } else {
                i += 1;
                while i < bytes.len() && !rest.is_char_boundary(i) {
                    i += 1;
                }
            }
        }
        let Some(end) = end else { break };
        let rec = &rest[body_start..end];
        // its own fields come before <LineageEx>
        let head = rec.split("<LineageEx>").next().unwrap_or(rec);
        let id = tag_text(head, "TaxId").map(str::trim).unwrap_or("");
        let name = unescape(tag_text(head, "ScientificName").unwrap_or("").trim());
        let rank = tag_text(head, "Rank").unwrap_or("").trim().to_string();
        let mut lineage = Vec::new();
        if let Some(lin) = tag_text(rec, "LineageEx") {
            for t in lin.split("<Taxon>").skip(1) {
                let tid = tag_text(t, "TaxId").map(str::trim).unwrap_or("");
                lineage.push(json!({ "taxid": tid.parse::<u64>().unwrap_or(0), "name": unescape(tag_text(t, "ScientificName").unwrap_or("").trim()), "rank": tag_text(t, "Rank").unwrap_or("").trim() }));
            }
        }
        lineage
            .push(json!({ "taxid": id.parse::<u64>().unwrap_or(0), "name": name, "rank": rank }));
        if !id.is_empty() {
            out.insert(id.to_string(), Value::Array(lineage));
        }
        rest = &rest[end + "</Taxon>".len()..];
    }
    out
}

/// The lineages of up to 100 taxon ids, from NCBI's taxonomy.
pub fn taxonomy(ids: &[u64], email: &str) -> Result<Value, String> {
    let ids: Vec<String> = ids
        .iter()
        .filter(|&&i| i > 0)
        .take(MAX_TAXIDS)
        .map(u64::to_string)
        .collect();
    if ids.is_empty() {
        return Ok(json!({}));
    }
    let mut req = agent()
        .get(&endpoint(EFETCH, "taxonomy"))
        .query("db", "taxonomy")
        .query("id", ids.join(","))
        .query("retmode", "xml")
        .query("tool", TOOL);
    let email = email.trim();
    if email.contains('@') && email.len() <= 120 {
        req = req.query("email", email);
    }
    let resp = req.call().map_err(net)?;
    Ok(Value::Object(parse_taxonomy(&read_body(resp)?)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sequences_are_cleaned_and_checked() {
        assert_eq!(
            clean_sequence("acgu\nAC GT 12 -").as_deref(),
            Ok("ACGTACGT")
        );
        assert!(clean_sequence("ACGTX").unwrap_err().contains("“X”"));
        assert!(clean_sequence("  \n").is_err());
        assert!(clean_sequence(&"A".repeat(MAX_BASES + 1)).is_err());
    }

    #[test]
    fn submission_and_status_replies_are_read() {
        let put =
            "<!--QBlastInfoBegin\n    RID = 6ZK0DPVA013  \n    RTOE = 21  \nQBlastInfoEnd\n-->";
        assert_eq!(parse_put(put), Ok(("6ZK0DPVA013".to_string(), 21)));
        assert!(
            parse_put("<p class=\"error\">Error: Database not found</p>")
                .unwrap_err()
                .contains("Database not found")
        );
        assert_eq!(
            parse_status("QBlastInfoBegin\n\tStatus=WAITING\nQBlastInfoEnd"),
            "WAITING"
        );
        assert_eq!(parse_status("\tStatus=READY\n\tThereAreHits=yes"), "READY");
        assert_eq!(parse_status("\tStatus=READY\n\tThereAreHits=no"), "NOHITS");
        assert_eq!(parse_status("Status=UNKNOWN"), "UNKNOWN");
        assert_eq!(parse_status("<html>nothing</html>"), "UNKNOWN");
    }

    #[test]
    fn results_keep_the_best_hsp_of_each_hit() {
        let r = json!({ "BlastOutput2": [{ "report": { "results": { "search": { "query_len": 1000, "hits": [
            { "description": [{ "accession": "NR_118997.2", "title": "Staphylococcus aureus strain ATCC 12600 16S ribosomal RNA", "taxid": 1280, "sciname": "Staphylococcus aureus" }],
              "hsps": [{ "bit_score": 1500.0, "identity": 990, "align_len": 1000, "query_from": 1, "query_to": 1000, "evalue": 0.0 },
                       { "bit_score": 50.0, "identity": 30, "align_len": 40, "query_from": 1, "query_to": 40, "evalue": 1e-5 }] } ] } } } }] });
        let p = parse_result(&r).expect("parsed");
        let h = &p["hits"][0];
        assert_eq!(h["taxid"], 1280);
        assert_eq!(h["identity"], 99.0);
        assert_eq!(h["cover"], 100.0);
        assert_eq!(h["bits"], 1500.0);
        assert!(parse_result(&json!({ "nothing": 1 })).is_err());
    }

    // 3.0.1 test 4: what the four result views need
    fn two_hsp_reply() -> Value {
        json!({ "BlastOutput2": [{ "report": { "results": { "search": { "query_len": 1000, "hits": [
            { "description": [{ "accession": "A1", "title": "t", "taxid": 1, "sciname": "s" }], "len": 1450,
              "hsps": [{ "bit_score": 50.0, "identity": 38, "align_len": 40, "query_from": 901, "query_to": 940, "hit_from": 40, "hit_to": 1, "hit_strand": "Minus", "evalue": 1e-5, "qseq": "AC", "hseq": "AG", "midline": "| " },
                       { "bit_score": 1500.0, "identity": 495, "align_len": 500, "query_from": 1, "query_to": 500, "hit_from": 11, "hit_to": 510, "evalue": 0.0, "qseq": "ACGT", "hseq": "ACGT", "midline": "||||" },
                       { "bit_score": 400.0, "identity": 199, "align_len": 200, "query_from": 451, "query_to": 650, "hit_from": 600, "hit_to": 799, "evalue": 1e-100, "qseq": "A", "hseq": "A", "midline": "|" }] } ] } } } }] })
    }

    #[test]
    fn results_keep_every_hsp_place_the_total_score_and_the_union_cover() {
        let p = parse_result(&two_hsp_reply()).expect("parsed");
        let h = &p["hits"][0];
        assert_eq!(
            h["bits"], 1500.0,
            "the best HSP still decides the ranking fields"
        );
        assert_eq!(h["cover"], 50.0);
        assert_eq!(h["totalBits"], 1950.0);
        assert_eq!(h["hitLen"], 1450.0);
        // 1-500 and 451-650 overlap (1-650 = 650) plus 901-940 (40): 690 of 1000
        assert_eq!(h["coverAll"], 69.0);
        let places = h["hsps"].as_array().expect("hsps");
        assert_eq!(places.len(), 3);
        assert_eq!(places[0]["bits"], 1500.0, "best first");
        assert_eq!(places[2]["hf"], 40.0);
    }

    #[test]
    fn alignments_are_kept_per_search_read_per_hit_and_pruned() {
        let dir = std::env::temp_dir().join(format!("helium-seqid-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let al = parse_alignments(&two_hsp_reply());
        assert_eq!(al[0][0]["qseq"], "ACGT", "best HSP first");
        assert_eq!(al[0][2]["hs"], "Minus");
        assert_eq!(al[0][1]["qs"], "Plus", "a missing strand reads as Plus");
        assert!(
            alignments_of(&dir, "RIDNONE", 0).expect("ok").is_null(),
            "no cache: null, not an error"
        );
        keep_alignments(&dir, "RIDA1", &al).expect("kept");
        assert_eq!(
            alignments_of(&dir, "RIDA1", 0).expect("read")[0]["midline"],
            "||||"
        );
        assert!(
            alignments_of(&dir, "RIDA1", 5).expect("read").is_null(),
            "a hit past the end: null"
        );
        assert!(
            alignments_of(&dir, "../x", 0).is_err(),
            "only plain search ids"
        );
        for i in 0..(ALIGN_CACHES_KEPT + 5) {
            keep_alignments(&dir, &format!("RIDP{i}"), &al).expect("kept");
        }
        let n = fs::read_dir(cache_dir(&dir)).expect("dir").count();
        assert_eq!(n, ALIGN_CACHES_KEPT);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn taxonomy_replies_give_lineages_ending_with_the_taxon() {
        let xml = "<?xml version=\"1.0\" ?><TaxaSet><Taxon><TaxId>1280</TaxId><ScientificName>Staphylococcus aureus</ScientificName><Rank>species</Rank>\
            <LineageEx><Taxon><TaxId>2</TaxId><ScientificName>Bacteria</ScientificName><Rank>domain</Rank></Taxon>\
            <Taxon><TaxId>1279</TaxId><ScientificName>Staphylococcus</ScientificName><Rank>genus</Rank></Taxon></LineageEx></Taxon>\
            <Taxon><TaxId>562</TaxId><ScientificName>Escherichia coli</ScientificName><Rank>species</Rank><LineageEx>\
            <Taxon><TaxId>561</TaxId><ScientificName>Escherichia</ScientificName><Rank>genus</Rank></Taxon></LineageEx></Taxon></TaxaSet>";
        let t = parse_taxonomy(xml);
        assert_eq!(t.len(), 2);
        let sa = t["1280"].as_array().expect("lineage");
        assert_eq!(sa.len(), 3);
        assert_eq!(sa[1]["name"], "Staphylococcus");
        assert_eq!(sa[2]["rank"], "species");
        assert_eq!(t["562"][0]["name"], "Escherichia");
    }
}
