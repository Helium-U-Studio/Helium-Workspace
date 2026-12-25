//! The built-in R's own address (3.6.0): `heliumr:` serves the sealed frame that Lab › R runs webR in.
//!
//! - `/app/…`: the frame's page, its script and the R helper, compiled into Helium;
//! - `/webr/…`: webR as it is shipped (`r/webr` in the resource folder, scripts/fetch-webr.mjs);
//! - `/repo/…`: R packages. One host only (`REPO`), names checked, kept in `<data>/r/packages`. A
//!   file that is kept is served from there and works offline; one that is not is fetched only while
//!   the person has allowed it (`set_online`, off at every start until the page says otherwise).
//!
//! Every answer carries `POLICY`: the frame and R's worker may load from this address and nowhere
//! else. So code in R can neither reach the internet nor Helium's commands (`ipc:`), whatever it does.

use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, AtomicU64, Ordering},
    time::Duration,
};

pub const SCHEME: &str = "heliumr";
const REPO: &str = "https://repo.r-wasm.org";
/// R itself makes code as it runs (WebAssembly), and webR evaluates its own glue: allowed here, in
/// the frame, and never in Helium's page. The address is written both ways: Windows uses the second.
pub const POLICY: &str = "default-src 'none'; script-src heliumr: http://heliumr.localhost 'wasm-unsafe-eval' 'unsafe-eval'; worker-src heliumr: http://heliumr.localhost; connect-src heliumr: http://heliumr.localhost; base-uri 'none'; form-action 'none'";
/// one package; the largest today are about 40 MB
const FILE_MAX: u64 = 200 * 1024 * 1024;
const FETCH_TIME: Duration = Duration::from_secs(120);
const HTML: &str = include_str!("../r/frame.html");
const SCRIPT: &str = include_str!("../r/frame.js");
pub const HELPER: &str = include_str!("../r/helium.R");

static ONLINE: AtomicBool = AtomicBool::new(false);

/// Whether packages that are not kept yet may be fetched.
pub fn set_online(on: bool) {
    ONLINE.store(on, Ordering::Relaxed);
}

/// Stop, for R's worker: it asks `/app/stop/<its number>` while it works. Numbers only go up, so
/// "ended" is the highest number that is over; a worker the page has given up may still be running
/// (the web engine of Macs and Linux cannot end one that is in the middle of a sum) and stops by this.
static ENDED: AtomicU64 = AtomicU64::new(0);
static INTERRUPT: AtomicU64 = AtomicU64::new(0);

/// Interrupts worker `n` once; `end`: it and all before it are over.
pub fn stop(n: u64, end: bool) {
    if end {
        ENDED.fetch_max(n, Ordering::Relaxed);
    } else {
        INTERRUPT.store(n, Ordering::Relaxed);
    }
}
fn stopped(n: u64) -> bool {
    n <= ENDED.load(Ordering::Relaxed)
        || INTERRUPT
            .compare_exchange(n, 0, Ordering::Relaxed, Ordering::Relaxed)
            .is_ok()
}

/// What to answer: a status, a kind and the bytes.
pub struct Served {
    pub status: u16,
    pub mime: &'static str,
    pub body: Vec<u8>,
}
impl Served {
    fn ok(mime: &'static str, body: Vec<u8>) -> Served {
        Served {
            status: 200,
            mime,
            body,
        }
    }
    fn no(status: u16, why: &str) -> Served {
        Served {
            status,
            mime: "text/plain; charset=utf-8",
            body: why.as_bytes().to_vec(),
        }
    }
}

fn mime(name: &str) -> &'static str {
    match name.rsplit('.').next().unwrap_or("") {
        "js" => "text/javascript",
        "wasm" => "application/wasm",
        "metadata" => "application/json",
        _ => "application/octet-stream",
    }
}

/// A path made only of plain names: letters, digits and `._-+`, none starting with a dot.
fn plain(path: &str) -> Option<PathBuf> {
    let mut out = PathBuf::new();
    for part in path.split('/') {
        let ok = !part.is_empty()
            && part.len() <= 120
            && !part.starts_with('.')
            && part
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || "._-+".contains(c));
        if !ok {
            return None;
        }
        out.push(part);
    }
    Some(out)
}

/// The files R works with: the built-in R is given them, the R on the computer runs in this folder.
pub fn files_dir(data: &Path) -> PathBuf {
    data.join("r").join("files")
}
/// one file R is given or gives back, and all of them together
const DATA_FILE_MAX: u64 = 50 * 1024 * 1024;
const DATA_FILES_MAX: usize = 200;

/// The name of a file of R's: one plain name, as savefile.rs allows them.
fn data_file(data: &Path, name: &str) -> Result<PathBuf, String> {
    if name.is_empty() || name.starts_with('.') || crate::savefile::safe_name(name) != name {
        return Err("That is not a name a file can have here.".into());
    }
    Ok(files_dir(data).join(name))
}
/// `[{ n: name, b: size }]`, by name.
pub fn files(data: &Path) -> Vec<(String, u64)> {
    let mut v: Vec<(String, u64)> = fs::read_dir(files_dir(data))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let m = e.metadata().ok()?;
            let n = e.file_name().into_string().ok()?;
            (m.is_file() && !n.starts_with('.')).then_some((n, m.len()))
        })
        .collect();
    v.sort();
    v.truncate(DATA_FILES_MAX);
    v
}
pub fn file_read(data: &Path, name: &str) -> Result<Vec<u8>, String> {
    let p = data_file(data, name)?;
    let size = fs::metadata(&p)
        .map_err(|_| "That file is not there any more.".to_string())?
        .len();
    if size > DATA_FILE_MAX {
        return Err(
            "That file is over 50 MB. The R on this PC can read it from its folder.".into(),
        );
    }
    let raw = fs::read(&p).map_err(|e| e.to_string())?;
    Ok(crate::lock::open_bytes(&raw)?.to_vec())
}
/// Saves a file (sealed when the workspace lock is on).
pub fn file_write(data: &Path, name: &str, bytes: &[u8]) -> Result<(), String> {
    let p = data_file(data, name)?;
    if bytes.len() as u64 > DATA_FILE_MAX {
        return Err("Files over 50 MB are not kept.".into());
    }
    if !p.exists() && files(data).len() >= DATA_FILES_MAX {
        return Err("There are 200 files already. Remove some first.".into());
    }
    fs::create_dir_all(files_dir(data)).map_err(|e| e.to_string())?;
    crate::lock::write_maybe_sealed(&p, bytes)
}
pub fn file_delete(data: &Path, name: &str) -> Result<(), String> {
    fs::remove_file(data_file(data, name)?).map_err(|e| e.to_string())
}

pub fn packages_dir(data: &Path) -> PathBuf {
    data.join("r").join("packages")
}

/// `bin/emscripten/contrib/4.6/ggplot2_4.0.1.tgz` and nothing of another shape.
fn package_path(rest: &str) -> Option<(String, String)> {
    let v: Vec<&str> = rest.split('/').collect();
    let ["bin", "emscripten", "contrib", version, name] = v[..] else {
        return None;
    };
    let version_ok = version.split('.').count() == 2
        && version
            .split('.')
            .all(|n| !n.is_empty() && n.len() < 4 && n.chars().all(|c| c.is_ascii_digit()));
    let name_ok = matches!(name, "PACKAGES" | "PACKAGES.gz" | "PACKAGES.rds")
        || name.strip_suffix(".tgz").is_some_and(|n| n.contains('_'));
    (version_ok && name_ok && plain(name).is_some())
        .then(|| (version.to_string(), name.to_string()))
}

fn host() -> String {
    // the scripted tests have a stand-in for the package site
    #[cfg(feature = "e2e")]
    if let Ok(h) = std::env::var("CAL_TEST_R_REPO") {
        return h;
    }
    REPO.into()
}

fn fetch(version: &str, name: &str) -> Result<Vec<u8>, (u16, String)> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(FETCH_TIME))
        .https_only(!cfg!(feature = "e2e"))
        .user_agent(concat!("HeliumWorkspace/", env!("CARGO_PKG_VERSION")))
        .build()
        .into();
    let url = format!("{}/bin/emscripten/contrib/{version}/{name}", host());
    let mut answer = agent.get(&url).call().map_err(|e| match e {
        ureq::Error::StatusCode(c) => (c, "The package site does not have it.".to_string()),
        _ => (
            504,
            "The package site cannot be reached. Is there internet?".to_string(),
        ),
    })?;
    let mut body = Vec::new();
    answer
        .body_mut()
        .as_reader()
        .take(FILE_MAX + 1)
        .read_to_end(&mut body)
        .map_err(|e| (502, e.to_string()))?;
    if body.len() as u64 > FILE_MAX {
        return Err((413, "That package is too large.".into()));
    }
    Ok(body)
}

fn package(data: &Path, rest: &str) -> Served {
    let Some((version, name)) = package_path(rest) else {
        return Served::no(404, "not a package");
    };
    let dir = packages_dir(data).join(&version);
    let at = dir.join(&name);
    if let Ok(b) = fs::read(&at) {
        return Served::ok(mime(&name), b);
    }
    if !ONLINE.load(Ordering::Relaxed) {
        return Served::no(403, "Installing packages is switched off in Helium.");
    }
    match fetch(&version, &name) {
        Ok(b) => {
            // kept for the next time, whole or not at all; if the disk is full it still works now
            let tmp = dir.join(format!(".{name}.new"));
            let _ = fs::create_dir_all(&dir)
                .and_then(|_| fs::write(&tmp, &b))
                .and_then(|_| fs::rename(&tmp, &at));
            Served::ok(mime(&name), b)
        }
        Err((status, why)) => Served::no(status, &why),
    }
}

/// Answers one request of the frame or of R's worker. `places`: where webR may be (the resource
/// folder, the program's own folder).
pub fn serve(data: &Path, places: &[PathBuf], path: &str) -> Served {
    match path {
        "/app/frame.html" => {
            return Served::ok("text/html; charset=utf-8", HTML.as_bytes().to_vec())
        }
        "/app/frame.js" => return Served::ok("text/javascript", SCRIPT.as_bytes().to_vec()),
        "/app/helium.R" => {
            return Served::ok("text/plain; charset=utf-8", HELPER.as_bytes().to_vec())
        }
        _ => {}
    }
    if let Some(n) = path.strip_prefix("/app/stop/") {
        let yes = n.parse().is_ok_and(stopped);
        return Served::ok(
            "text/plain",
            if yes { b"1".to_vec() } else { b"0".to_vec() },
        );
    }
    if let Some(rest) = path.strip_prefix("/repo/") {
        return package(data, rest);
    }
    let Some(rel) = path.strip_prefix("/webr/").and_then(plain) else {
        return Served::no(404, "nothing here");
    };
    for p in places {
        if let Ok(b) = fs::read(p.join("r").join("webr").join(&rel)) {
            return Served::ok(mime(path), b);
        }
    }
    Served::no(404, "webR is missing from this copy of Helium.")
}

/// Forgets the lists of packages, so that the newest are asked for. Kept packages stay.
pub fn forget_lists(data: &Path) {
    for d in fs::read_dir(packages_dir(data))
        .into_iter()
        .flatten()
        .flatten()
    {
        for n in ["PACKAGES", "PACKAGES.gz", "PACKAGES.rds"] {
            let _ = fs::remove_file(d.path().join(n));
        }
    }
}

/// How many packages are kept and how large they are together.
pub fn kept(data: &Path) -> (usize, u64) {
    let (mut n, mut size) = (0, 0);
    for d in fs::read_dir(packages_dir(data))
        .into_iter()
        .flatten()
        .flatten()
    {
        for f in fs::read_dir(d.path()).into_iter().flatten().flatten() {
            if let Ok(m) = f.metadata() {
                size += m.len();
                n += usize::from(f.path().extension().is_some_and(|x| x == "tgz"));
            }
        }
    }
    (n, size)
}

/// Removes every kept package.
pub fn remove_all(data: &Path) -> Result<(), String> {
    match fs::remove_dir_all(packages_dir(data)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn stop_reaches_the_right_worker_once() {
        let ask = |n: u64| super::serve(Path::new("/"), &[], &format!("/app/stop/{n}")).body;
        assert_eq!(ask(1000), b"0");
        super::stop(1000, false);
        assert_eq!(ask(1001), b"0", "another worker");
        assert_eq!(ask(1000), b"1");
        assert_eq!(ask(1000), b"0", "an interrupt is given once");
        super::stop(1000, true);
        assert_eq!(
            (ask(999), ask(1000), ask(1000)),
            (b"1".to_vec(), b"1".to_vec(), b"1".to_vec())
        );
        assert_eq!(ask(1002), b"0", "the next one");
        assert_eq!(super::serve(Path::new("/"), &[], "/app/stop/x").body, b"0");
    }

    use super::*;

    #[test]
    fn only_packages_of_the_right_shape() {
        let good = "bin/emscripten/contrib/4.6/";
        for n in [
            "PACKAGES",
            "PACKAGES.gz",
            "PACKAGES.rds",
            "ggplot2_4.0.1.tgz",
            "R6_2.6-1.tgz",
        ] {
            assert!(package_path(&format!("{good}{n}")).is_some(), "{n}");
        }
        for bad in [
            "",
            "PACKAGES",
            "bin/emscripten/contrib/4.6/../x_1.tgz",
            "bin/emscripten/contrib/4.6/x.tgz",
            "bin/emscripten/contrib/4.6/x_1.tgz?y",
            "bin/emscripten/contrib/4.6/x_1.exe",
            "bin/emscripten/contrib/../x_1.tgz",
            "bin/emscripten/contrib/4.6.1/x_1.tgz",
            "bin/emscripten/contrib/4.6/a/x_1.tgz",
            "bin/windows/contrib/4.6/x_1.tgz",
            "bin/emscripten/contrib/4.6/.x_1.tgz",
            "bin/emscripten/contrib/4.6/x%2f_1.tgz",
        ] {
            assert!(package_path(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn serves_its_own_folder_only_and_nothing_online_until_allowed() {
        let d = std::env::temp_dir().join(format!("helium-rbox-{}", std::process::id()));
        let webr = d.join("res/r/webr/vfs/usr");
        fs::create_dir_all(&webr).unwrap();
        fs::write(webr.join("a.data.gz"), b"yes").unwrap();
        fs::write(d.join("res/secret"), b"no").unwrap();
        let places = [d.join("nowhere"), d.join("res")];
        let get = |p: &str| serve(&d, &places, p);
        assert_eq!(get("/webr/vfs/usr/a.data.gz").body, b"yes");
        for bad in [
            "/webr/../../secret",
            "/webr/..",
            "/webr/",
            "/webr//etc/passwd",
            "/webr/vfs/%2e%2e/x",
            "/webr/vfs\\usr",
            "/",
            "/secret",
            "/app/x",
        ] {
            assert_eq!(get(bad).status, 404, "{bad}");
        }
        assert!(get("/app/frame.html").body.starts_with(b"<!doctype"));
        // a package that is not kept is refused, one that is kept is served
        let p = "/repo/bin/emscripten/contrib/4.6/x_1.tgz";
        assert_eq!(get(p).status, 403);
        let kept_at = packages_dir(&d).join("4.6");
        fs::create_dir_all(&kept_at).unwrap();
        fs::write(kept_at.join("x_1.tgz"), b"pack").unwrap();
        fs::write(kept_at.join("PACKAGES"), b"list").unwrap();
        assert_eq!(get(p).body, b"pack");
        assert_eq!(kept(&d), (1, 8));
        forget_lists(&d);
        assert_eq!(kept(&d), (1, 4));
        remove_all(&d).unwrap();
        remove_all(&d).unwrap();
        assert_eq!(kept(&d), (0, 0));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn data_files_have_plain_names() {
        let d = std::env::temp_dir().join(format!("helium-rfiles-{}", std::process::id()));
        for bad in [
            "", "..", "../a.csv", "a/b.csv", ".hidden", "a\\b", "con", "a:b", "x.",
        ] {
            assert!(file_write(&d, bad, b"x").is_err(), "{bad}");
        }
        file_write(&d, "growth 1.csv", b"a,b").unwrap();
        assert_eq!(files(&d), vec![("growth 1.csv".to_string(), 3)]);
        assert_eq!(file_read(&d, "growth 1.csv").unwrap(), b"a,b");
        file_delete(&d, "growth 1.csv").unwrap();
        assert!(files(&d).is_empty() && file_read(&d, "growth 1.csv").is_err());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn the_frame_may_load_from_its_own_address_and_nowhere_else() {
        for part in POLICY.split("; ").skip(1) {
            for w in part.split(' ').skip(1) {
                assert!(
                    w.starts_with('\'') || w == "heliumr:" || w == "http://heliumr.localhost",
                    "{w}"
                );
            }
        }
        assert!(POLICY.starts_with("default-src 'none'"));
        assert!(!POLICY.contains("ipc") && !POLICY.contains("https:"));
    }
}
