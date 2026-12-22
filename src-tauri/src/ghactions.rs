//! GitHub Actions status for one workflow of a project (2.8b item 11, US-10). Opt-in and labelled
//! "needs internet"; offline it says so and nothing else changes.
//!
//! - One request, only when the page asks (opening the Desktop at most every 5 minutes, or
//!   Refresh): `GET /repos/{owner}/{repo}/actions/workflows/{file}/runs?per_page=1[&branch=…]`,
//!   API version `2022-11-28` (supported by GitHub until 10 March 2028; checked 18 Dec 2026).
//! - A token is optional: public repositories answer without one (GitHub allows about 60 such
//!   requests an hour). For a private one, a fine-grained token with "Actions: read" only. It is
//!   kept in Windows Credential Manager (the same store as the Gmail app password), never in the
//!   data file, never sent to the page, never logged, and sent only to api.github.com.
//! - Nothing here can start, cancel or re-run a workflow: it only reads the latest run.

use serde_json::{json, Value};
use std::io::Read;
use std::time::Duration;

const API: &str = "https://api.github.com";
const API_VERSION: &str = "2022-11-28";
const TIMEOUT: Duration = Duration::from_secs(15);
const MAX_REPLY: u64 = 1024 * 1024;
const MAX_TOKEN: usize = 255;
#[cfg(target_os = "windows")]
const CRED_TARGET: &str = "Helium Workspace/GitHub Actions";

fn simple(s: &str, max: usize) -> bool {
    !s.is_empty()
        && s.len() <= max
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
}

/// `owner/name` as GitHub allows them (letters, digits, `-`, `_`, `.`; not `.` or `..`).
pub fn check_repo(repo: &str) -> Result<(String, String), String> {
    let bad =
        || "Give the repository as owner/name, for example example-studio/SkyArena.".to_string();
    let (o, n) = repo.trim().split_once('/').ok_or_else(bad)?;
    let n = n.trim_end_matches(".git");
    if simple(o, 39)
        && simple(n, 100)
        && !o.starts_with('.')
        && !n.starts_with('.')
        && !n.contains('/')
    {
        Ok((o.into(), n.into()))
    } else {
        Err(bad())
    }
}

/// A workflow file name (`build.yml`) or its number.
pub fn check_workflow(w: &str) -> Result<String, String> {
    let w = w.trim().trim_start_matches(".github/workflows/");
    let is_file =
        simple(w, 100) && (w.ends_with(".yml") || w.ends_with(".yaml")) && !w.starts_with('.');
    let is_id = !w.is_empty() && w.len() <= 20 && w.bytes().all(|b| b.is_ascii_digit());
    if is_file || is_id {
        Ok(w.into())
    } else {
        Err(
            "Give the workflow's file name, for example build.yml (it is in .github/workflows)."
                .into(),
        )
    }
}

pub fn check_branch(b: &str) -> Result<Option<String>, String> {
    let b = b.trim();
    if b.is_empty() {
        return Ok(None);
    }
    let ok = b.len() <= 200
        && b.bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"-_./".contains(&c))
        && !b.contains("..")
        && !b.starts_with('/')
        && !b.ends_with('/');
    ok.then(|| Some(b.to_string()))
        .ok_or_else(|| "That is not a branch name git allows.".into())
}

/// What a token may look like: printable ASCII, no spaces, not too long.
pub fn check_token(t: &str) -> Result<String, String> {
    let t = t.trim();
    if !t.is_empty() && t.len() <= MAX_TOKEN && t.bytes().all(|b| b.is_ascii_graphic()) {
        Ok(t.into())
    } else {
        Err("That does not look like a GitHub token (they start with github_pat_ and have no spaces).".into())
    }
}

/// The latest run from GitHub's answer, with only the fields the page shows. The run's address
/// is kept only if it is on https://github.com, since the page offers to open it.
pub fn latest_run(reply: &Value) -> Value {
    let Some(r) = reply["workflow_runs"].as_array().and_then(|a| a.first()) else {
        return Value::Null;
    };
    let url = r["html_url"].as_str().filter(|u| {
        u.starts_with("https://github.com/")
            && u.len() <= 500
            && u.bytes().all(|b| b.is_ascii_graphic())
    });
    let text = |k: &str, max: usize| -> Value {
        r[k].as_str()
            .map(|s| Value::String(s.chars().filter(|c| !c.is_control()).take(max).collect()))
            .unwrap_or(Value::Null)
    };
    json!({
        "status": text("status", 30),
        "conclusion": text("conclusion", 30),
        "url": url,
        "number": r["run_number"].as_u64(),
        "branch": text("head_branch", 200),
        "updated": text("updated_at", 30),
        "title": text("display_title", 200),
    })
}

fn base() -> String {
    #[cfg(feature = "e2e")]
    if let Ok(b) = std::env::var("CAL_TEST_ONLINE_BASE") {
        return format!("{b}/github");
    }
    API.into()
}

/// The latest run of a workflow: `{ run: {…} | null, token: bool }`, or `Err("offline")` and
/// other plain messages.
pub fn status(repo: &str, workflow: &str, branch: &str) -> Result<Value, String> {
    let (owner, name) = check_repo(repo)?;
    let wf = check_workflow(workflow)?;
    let branch = check_branch(branch)?;
    let url = format!(
        "{}/repos/{owner}/{name}/actions/workflows/{wf}/runs",
        base()
    );
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(TIMEOUT))
        .user_agent(concat!("HeliumWorkspace/", env!("CARGO_PKG_VERSION")))
        .build()
        .into();
    let mut req = agent
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", API_VERSION)
        .query("per_page", "1");
    if let Some(b) = &branch {
        req = req.query("branch", b);
    }
    let token = load_token();
    if let Some(t) = &token {
        req = req.header("Authorization", &format!("Bearer {t}"));
    }
    let mut resp = req.call().map_err(|e| match e {
        ureq::Error::StatusCode(401) => "GitHub did not accept the saved token. Make a new one (Actions: read) and save it again.".to_string(),
        ureq::Error::StatusCode(403) | ureq::Error::StatusCode(429) => {
            if token.is_some() {
                "GitHub says this token may not read that repository's Actions, or its limit is used up for now.".into()
            } else {
                "GitHub's limit for requests without a token is used up for now (about 60 an hour). Try later, or save a token.".into()
            }
        }
        ureq::Error::StatusCode(404) => {
            if token.is_some() {
                "GitHub found no such repository or workflow, or the token cannot see it.".into()
            } else {
                "GitHub found no such repository or workflow. If the repository is private, save a token.".into()
            }
        }
        ureq::Error::StatusCode(c) => format!("GitHub answered with an error ({c})."),
        ureq::Error::Timeout(_) | ureq::Error::Io(_) | ureq::Error::HostNotFound | ureq::Error::ConnectionFailed => "offline".into(),
        other => format!("GitHub could not be reached ({other})."),
    })?;
    let mut text = String::new();
    resp.body_mut()
        .as_reader()
        .take(MAX_REPLY)
        .read_to_string(&mut text)
        .map_err(|_| "GitHub sent a reply that could not be read.".to_string())?;
    let v: Value = serde_json::from_str(&text)
        .map_err(|_| "GitHub sent a reply that could not be read.".to_string())?;
    Ok(json!({ "run": latest_run(&v), "token": token.is_some() }))
}

// ---------------------------------------------------------------- the token

#[cfg(feature = "e2e")]
static TEST_TOKEN: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

pub fn save_token(t: &str) -> Result<(), String> {
    let t = check_token(t)?;
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_ONLINE_BASE").is_some() {
        *TEST_TOKEN.lock().map_err(|_| "store broken")? = Some(t);
        return Ok(());
    }
    #[cfg(target_os = "windows")]
    {
        crate::mail::win::write(CRED_TARGET, "github", &t)
            .map_err(|_| "Windows would not store the token in Credential Manager.".to_string())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = t;
        Err("Saving a GitHub token is only available on Windows in this version. Public repositories work without one.".into())
    }
}

pub fn load_token() -> Option<String> {
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_ONLINE_BASE").is_some() {
        return TEST_TOKEN.lock().ok()?.clone();
    }
    #[cfg(target_os = "windows")]
    {
        crate::mail::win::read(CRED_TARGET).map(|(_, t)| t)
    }
    #[cfg(not(target_os = "windows"))]
    {
        None
    }
}

pub fn forget_token() {
    #[cfg(feature = "e2e")]
    if std::env::var_os("CAL_TEST_ONLINE_BASE").is_some() {
        if let Ok(mut t) = TEST_TOKEN.lock() {
            *t = None;
        }
        return forget_saved_if_any(false);
    }
    forget_saved_if_any(true);
}

/// The real store's copy, on Windows. `really` is false in scripted runs, which never touch it.
fn forget_saved_if_any(really: bool) {
    #[cfg(target_os = "windows")]
    if really {
        crate::mail::win::delete(CRED_TARGET);
    }
    let _ = really;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn repositories_workflows_and_branches() {
        assert_eq!(
            check_repo("example-studio/SkyArena").unwrap(),
            ("example-studio".into(), "SkyArena".into())
        );
        assert_eq!(
            check_repo(" a-b/c.d.git ").unwrap(),
            ("a-b".into(), "c.d".into())
        );
        for bad in [
            "SkyArena", "a/b/c", "../b", "a/..", "a b/c", "a/b?x=1", "", "/b", "a/",
        ] {
            assert!(check_repo(bad).is_err(), "{bad}");
        }
        assert_eq!(check_workflow("build.yml").unwrap(), "build.yml");
        assert_eq!(
            check_workflow(".github/workflows/mac.yaml").unwrap(),
            "mac.yaml"
        );
        assert_eq!(check_workflow("123456").unwrap(), "123456");
        for bad in ["build", "../x.yml", "a/b.yml", "x.yml?y", ".yml", ""] {
            assert!(check_workflow(bad).is_err(), "{bad}");
        }
        assert_eq!(check_branch("").unwrap(), None);
        assert_eq!(
            check_branch("feature/parry").unwrap(),
            Some("feature/parry".into())
        );
        for bad in ["a..b", "/a", "a/", "a b", "a&b=c"] {
            assert!(check_branch(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn tokens() {
        assert_eq!(
            check_token(" github_pat_11ABC ").unwrap(),
            "github_pat_11ABC"
        );
        assert!(check_token("has space").is_err());
        assert!(check_token("").is_err());
        assert!(check_token(&"x".repeat(MAX_TOKEN + 1)).is_err());
        assert!(check_token("line\nbreak").is_err());
    }

    #[test]
    fn the_latest_run_is_trimmed_to_what_is_shown() {
        let reply = json!({ "total_count": 2, "workflow_runs": [
            { "status": "completed", "conclusion": "success", "html_url": "https://github.com/a/b/actions/runs/1", "run_number": 41,
              "head_branch": "main", "updated_at": "2026-12-18T09:00:00Z", "display_title": "Add parry\u{7} window", "head_commit": { "author": { "email": "x@y" } } },
            { "status": "completed", "conclusion": "failure" } ] });
        let r = latest_run(&reply);
        assert_eq!(r["conclusion"], "success");
        assert_eq!(r["number"], 41);
        assert_eq!(r["title"], "Add parry window", "control characters dropped");
        assert_eq!(r["url"], "https://github.com/a/b/actions/runs/1");
        assert!(r.get("head_commit").is_none(), "nothing else is passed on");
        let evil =
            json!({ "workflow_runs": [{ "html_url": "javascript:alert(1)", "status": "queued" }] });
        assert!(latest_run(&evil)["url"].is_null());
        assert!(latest_run(&json!({ "workflow_runs": [] })).is_null());
        assert!(latest_run(&json!({ "message": "Not Found" })).is_null());
    }
}
