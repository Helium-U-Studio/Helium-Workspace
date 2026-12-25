//! The R on this computer (3.6.0), for Lab › R: found, asked about, started and stopped.
//!
//! Safety: a script run by a real R can do whatever a program can, so R is started only after the
//! person said yes in a system window (`allowed`, kept per program in `<data>/r/allowed.json`). The
//! page can neither name a program nor a folder: both come from a search or the system's own dialog.
//! No shell is used, and the arguments are fixed.
//!
//! R reads one line at a time from Helium (`r/serve.R`), and what it prints comes back as events.
//! Threads: one reads R's output, one hands it on in pieces; both end when R does. `RUNNING` holds
//! the one R there is; it is taken out, killed and waited for by `stop`, also when Helium closes.
//! Each R has a folder of its own in the system's temporary folder, where it also keeps its
//! temporary files; it is deleted when that R ends.

use serde_json::json;
use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Child, ChildStdin, Command, Stdio},
    sync::{mpsc, Mutex},
    time::Duration,
};

const SERVE: &str = include_str!("../r/serve.R");
const ALLOWED: &str = "allowed.json";
/// plain text one run may print; Helium's own messages always pass
const RUN_BYTES_MAX: usize = 4_000_000;
/// one call: a script, quoted
const LINE_MAX: usize = 16 << 20;
const GATHER: Duration = Duration::from_millis(30);
const KEPT: &str = "helium-keep.RData";
#[cfg(windows)]
const R: &str = "Rterm.exe";
#[cfg(not(windows))]
const R: &str = "R";

struct Running {
    id: u32,
    child: Child,
    stdin: ChildStdin,
    dir: PathBuf,
}
static RUNNING: Mutex<Option<Running>> = Mutex::new(None);
static NEXT: Mutex<u32> = Mutex::new(0);

// ------------------------------------------------------------------ finding it

/// The program that belongs to `home` (a folder with `bin` in it).
fn in_home(home: &Path) -> Option<PathBuf> {
    ["bin/x64", "bin", "bin/arm64"]
        .iter()
        .map(|b| home.join(b).join(R))
        .find(|p| p.is_file())
}
/// `4.5.1` out of `R-4.5.1`, to pick the newest.
fn version_of(name: &str) -> Vec<u32> {
    name.trim_start_matches("R-")
        .split(|c: char| !c.is_ascii_digit())
        .filter_map(|n| n.parse().ok())
        .collect()
}
/// The newest `R-x.y.z` in a folder.
fn newest_in(folder: &Path) -> Option<PathBuf> {
    let mut v: Vec<(Vec<u32>, PathBuf)> = fs::read_dir(folder)
        .ok()?
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("R-"))
        .filter_map(|e| {
            in_home(&e.path()).map(|p| (version_of(&e.file_name().to_string_lossy()), p))
        })
        .collect();
    v.sort();
    v.pop().map(|(_, p)| p)
}
/// The R that would be started: the one the person picked, else the newest that is installed.
pub fn find(data: &Path) -> Option<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Some(p) = std::env::var_os("CAL_TEST_R") {
        return Some(PathBuf::from(p)).filter(|p| p.is_file());
    }
    if let Some(p) = read_allowed(data).picked.filter(|p| p.is_file()) {
        return Some(p);
    }
    if let Some(p) = std::env::var_os("R_HOME").and_then(|h| in_home(Path::new(&h))) {
        return Some(p);
    }
    let mut folders = Vec::new();
    for v in ["ProgramFiles", "ProgramW6432"] {
        if let Some(p) = std::env::var_os(v) {
            folders.push(PathBuf::from(p).join("R"));
        }
    }
    if let Some(p) = std::env::var_os("LOCALAPPDATA") {
        folders.push(PathBuf::from(p).join("Programs").join("R"));
    }
    if cfg!(windows) {
        if let Some(p) = folders.iter().find_map(|f| newest_in(f)) {
            return Some(p);
        }
    }
    // a Mac program does not see the paths of the person's terminal
    let extra = [
        "/Library/Frameworks/R.framework/Resources/bin",
        "/opt/homebrew/bin",
        "/usr/local/bin",
    ]
    .map(PathBuf::from);
    crate::lsp::find_program(
        R.trim_end_matches(".exe"),
        if cfg!(windows) { &[] } else { &extra },
    )
}
/// The R that a file the person picked belongs to (R.exe, Rgui.exe, Rscript, the folder's own R).
pub fn from_pick(file: &Path) -> Result<PathBuf, String> {
    let name = file
        .file_stem()
        .map(|n| n.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if ["r", "rterm", "rgui", "rscript"].contains(&name.as_str()) {
        // the folder itself, then upwards: bin/x64 and bin both lead to the home folder
        for d in file.ancestors().skip(1).take(3) {
            if d.join(R).is_file() {
                return Ok(d.join(R));
            }
            if let Some(p) = in_home(d) {
                return Ok(p);
            }
        }
    }
    Err("That is not R. Pick the file called R (or R.exe) in the folder R was installed in.".into())
}

// ------------------------------------------------------------------ what the person allowed

#[derive(Default, serde::Serialize, serde::Deserialize)]
struct Allowed {
    /// the program the person said yes to
    #[serde(default)]
    program: Option<PathBuf>,
    /// the program they picked instead of the one found
    #[serde(default)]
    picked: Option<PathBuf>,
    /// the folder they want R to work in
    #[serde(default)]
    folder: Option<PathBuf>,
}
fn read_allowed(data: &Path) -> Allowed {
    fs::read(data.join("r").join(ALLOWED))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}
fn write_allowed(data: &Path, a: &Allowed) -> Result<(), String> {
    let dir = data.join("r");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let tmp = dir.join(format!("{ALLOWED}.new"));
    fs::write(&tmp, serde_json::to_vec(a).map_err(|e| e.to_string())?)
        .and_then(|_| fs::rename(&tmp, dir.join(ALLOWED)))
        .map_err(|e| e.to_string())
}
pub fn is_allowed(data: &Path, program: &Path) -> bool {
    read_allowed(data).program.as_deref() == Some(program)
}
/// Remembers the yes to one program; `None` takes it back.
pub fn allow(data: &Path, program: Option<&Path>) -> Result<(), String> {
    let mut a = read_allowed(data);
    a.program = program.map(Path::to_path_buf);
    write_allowed(data, &a)
}
pub fn set_picked(data: &Path, program: Option<PathBuf>) -> Result<(), String> {
    let mut a = read_allowed(data);
    a.picked = program;
    write_allowed(data, &a)
}
pub fn set_folder(data: &Path, folder: Option<PathBuf>) -> Result<(), String> {
    let mut a = read_allowed(data);
    a.folder = folder;
    write_allowed(data, &a)
}
/// Where R works: the folder the person chose, else Helium's folder for R's files.
pub fn folder(data: &Path) -> (PathBuf, bool) {
    match read_allowed(data).folder.filter(|f| f.is_dir()) {
        Some(f) => (f, true),
        None => (crate::rbox::files_dir(data), false),
    }
}

// ------------------------------------------------------------------ running it

/// Cuts plain text after `RUN_BYTES_MAX` bytes of one run, and passes every message (`\x01…\x02`).
#[derive(Default)]
struct Gate {
    inside: bool,
    plain: usize,
    message: Vec<u8>,
}
impl Gate {
    fn pass(&mut self, from: &[u8]) -> Vec<u8> {
        const RUN: &[u8] = b"{\"t\":\"start\"";
        let mut out = Vec::with_capacity(from.len());
        for &b in from {
            if b == 1 {
                self.inside = true;
                self.message.clear();
            }
            if self.inside {
                out.push(b);
                if self.message.len() <= RUN.len() {
                    self.message.push(b);
                    if self.message.get(1..) == Some(RUN) {
                        self.plain = 0;
                    }
                }
                if b == 2 {
                    self.inside = false;
                }
                continue;
            }
            self.plain += 1;
            if self.plain <= RUN_BYTES_MAX {
                out.push(b);
            } else if self.plain == RUN_BYTES_MAX + 1 {
                out.extend_from_slice(b"\x01{\"t\":\"toomuch\"}\x02\n");
            }
        }
        out
    }
}

/// Whole characters out of the front of `buf`; the start of one that is still coming stays in it.
fn whole_text(buf: &mut Vec<u8>) -> String {
    let end = match std::str::from_utf8(buf) {
        Ok(_) => buf.len(),
        // `None`: the text ends in the middle of a character
        Err(e) if e.error_len().is_none() => e.valid_up_to(),
        Err(_) => buf.len(),
    };
    let rest = buf.split_off(end);
    String::from_utf8_lossy(&std::mem::replace(buf, rest)).into_owned()
}

/// What `start` gives the page: the number of this R, and the variables kept from the last one.
pub struct Started {
    pub id: u32,
    pub kept: Option<PathBuf>,
}

/// Starts R. `keep`: the page wants the variables that the R before kept. `emit` gets what it
/// prints, and `None` when it has ended. An R that is still running is stopped first.
pub fn start(
    program: &Path,
    work: &Path,
    keep: bool,
    emit: impl Fn(u32, Option<String>) + Send + 'static,
) -> Result<Started, String> {
    let kept = stop_and_keep(None);
    let id = {
        let mut n = NEXT.lock().map_err(|e| e.to_string())?;
        *n = n.wrapping_add(1).max(1);
        *n
    };
    let dir = std::env::temp_dir().join(format!("helium-r-{}-{id}", std::process::id()));
    let made = (|| {
        fs::create_dir_all(dir.join("tmp"))?;
        fs::create_dir_all(dir.join("sheets"))?;
        fs::create_dir_all(work)?;
        fs::write(dir.join("helium.R"), crate::rbox::HELPER)?;
        fs::write(dir.join("serve.R"), SERVE)?;
        match &kept {
            Some(b) if keep => fs::write(dir.join(KEPT), b).map(|_| Some(dir.join(KEPT))),
            _ => Ok(None),
        }
    })()
    .map_err(|e: std::io::Error| format!("R's folder could not be made ({e})."));
    let kept = match made {
        Ok(k) => k,
        Err(e) => {
            let _ = fs::remove_dir_all(&dir);
            return Err(e);
        }
    };
    let mut cmd = Command::new(program);
    cmd.args(["--no-echo", "--no-restore", "--no-save"])
        .arg(format!("--file={}", dir.join("serve.R").display()))
        .arg("--args")
        .arg(dir.join("helium.R"))
        .current_dir(work)
        // its temporary folder is inside ours, so nothing is left when it is stopped
        .env("TMPDIR", dir.join("tmp"))
        .env("TMP", dir.join("tmp"))
        .env("TEMP", dir.join("tmp"))
        .env("HELIUM_SHEETS", dir.join("sheets"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    // a program started from the Dock has no language set, and R would then not know letters like é
    #[cfg(unix)]
    if ["LC_ALL", "LC_CTYPE", "LANG"]
        .iter()
        .all(|v| std::env::var_os(v).is_none_or(|x| x.is_empty()))
    {
        cmd.env("LANG", "en_US.UTF-8");
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let started = cmd.spawn().map_err(|e| format!("R could not start ({e})."));
    let mut child = match started {
        Ok(c) => c,
        Err(e) => {
            let _ = fs::remove_dir_all(&dir);
            return Err(e);
        }
    };
    let (Some(stdin), Some(out), Some(err)) =
        (child.stdin.take(), child.stdout.take(), child.stderr.take())
    else {
        let _ = child.kill();
        let _ = child.wait();
        let _ = fs::remove_dir_all(&dir);
        return Err("R could not be connected to Helium.".into());
    };
    // Few places in line: when the page is behind, R waits, and nothing piles up
    let (tx, rx) = mpsc::sync_channel::<Vec<u8>>(16);
    let from_err = tx.clone();
    read_on("r-out", out, tx, Gate::default());
    // only what R says before the helper takes over (the rest goes to its output): why it failed
    read_on("r-err", err, from_err, Gate::default());
    std::thread::Builder::new()
        .name("r-emit".into())
        .spawn(move || {
            let mut buf = Vec::new();
            while let Ok(b) = rx.recv() {
                buf.extend(b);
                std::thread::sleep(GATHER);
                while let Ok(b) = rx.try_recv() {
                    buf.extend(b);
                }
                let text = whole_text(&mut buf);
                if !text.is_empty() {
                    emit(id, Some(text));
                }
            }
            emit(id, None);
        })
        .map_err(|e| e.to_string())?;
    *RUNNING.lock().map_err(|e| e.to_string())? = Some(Running {
        id,
        child,
        stdin,
        dir,
    });
    Ok(Started { id, kept })
}
fn read_on(
    name: &str,
    mut from: impl Read + Send + 'static,
    to: mpsc::SyncSender<Vec<u8>>,
    mut gate: Gate,
) {
    let _ = std::thread::Builder::new()
        .name(name.into())
        .spawn(move || {
            let mut buf = vec![0u8; 64 * 1024];
            while let Ok(n) = from.read(&mut buf) {
                if n == 0 || to.send(gate.pass(&buf[..n])).is_err() {
                    break;
                }
            }
        });
}

/// Hands R one call (a line).
pub fn send(id: u32, line: &str) -> Result<(), String> {
    if line.len() > LINE_MAX || line.contains('\n') {
        return Err("That is too much for one run.".into());
    }
    let mut r = RUNNING.lock().map_err(|e| e.to_string())?;
    let r = r.as_mut().filter(|r| r.id == id).ok_or("R has stopped.")?;
    r.stdin
        .write_all(line.as_bytes())
        .and_then(|_| r.stdin.write_all(b"\n"))
        .and_then(|_| r.stdin.flush())
        .map_err(|_| "R has stopped.".to_string())
}

/// Puts a sheet where `read_sheet` finds it. `name` is made by rtalk.js: `s<number>-<number>.csv`.
pub fn put_sheet(id: u32, name: &str, csv: &str) -> Result<(), String> {
    let plain = name
        .strip_prefix('s')
        .and_then(|n| n.strip_suffix(".csv"))
        .is_some_and(|n| n.len() < 40 && n.chars().all(|c| c.is_ascii_digit() || c == '-'));
    if !plain {
        return Err("not a sheet".into());
    }
    let r = RUNNING.lock().map_err(|e| e.to_string())?;
    let r = r.as_ref().filter(|r| r.id == id).ok_or("R has stopped.")?;
    fs::write(r.dir.join("sheets").join(name), csv).map_err(|e| e.to_string())
}

/// The variables R kept after its last run: `<dir>/tmp/Rtmp…/helium-keep.RData`.
fn kept_in(dir: &Path) -> Option<Vec<u8>> {
    fs::read_dir(dir.join("tmp"))
        .ok()?
        .flatten()
        .find_map(|e| fs::read(e.path().join(KEPT)).ok())
}
fn stop_and_keep(id: Option<u32>) -> Option<Vec<u8>> {
    let mut r = {
        let mut slot = RUNNING.lock().ok()?;
        if id.is_some_and(|id| slot.as_ref().is_some_and(|r| r.id != id)) {
            return None; // that one has ended; another is running
        }
        slot.take()?
    };
    let _ = r.child.kill();
    let _ = r.child.wait();
    let kept = kept_in(&r.dir);
    let _ = fs::remove_dir_all(&r.dir);
    kept
}
/// Ends R, whatever it is doing.
pub fn stop(id: Option<u32>) {
    let _ = stop_and_keep(id);
}
/// What to tell the page about the R on this computer.
pub fn status(data: &Path) -> serde_json::Value {
    let (at, chosen) = folder(data);
    match find(data) {
        Some(p) => {
            json!({ "found": true, "program": p.display().to_string(), "allowed": is_allowed(data, &p), "folder": at.display().to_string(), "chosen": chosen })
        }
        None => json!({ "found": false, "folder": at.display().to_string(), "chosen": chosen }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_newest_r_is_the_newest() {
        assert!(version_of("R-4.10.0") > version_of("R-4.9.3"));
        assert!(version_of("R-4.5.1patched") > version_of("R-4.5.0"));
        let d = std::env::temp_dir().join(format!("helium-rfind-{}", std::process::id()));
        for (v, b) in [
            ("R-4.4.3", "bin/x64"),
            ("R-4.10.0", "bin"),
            ("other", "bin"),
        ] {
            fs::create_dir_all(d.join(v).join(b)).unwrap();
            fs::write(d.join(v).join(b).join(R), b"").unwrap();
        }
        fs::create_dir_all(d.join("R-9.9.9")).unwrap(); // removed, its folder stayed
        assert_eq!(newest_in(&d), Some(d.join("R-4.10.0/bin").join(R)));
        // from any file of that R
        fs::write(d.join("R-4.4.3/bin/Rscript"), b"").unwrap();
        assert_eq!(
            from_pick(&d.join("R-4.4.3/bin/Rscript")).unwrap(),
            d.join("R-4.4.3/bin/x64").join(R)
        );
        assert!(from_pick(&d.join("R-4.4.3/bin/notes.txt")).is_err());
        assert!(from_pick(Path::new("/bin/sh")).is_err());
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn a_yes_is_for_one_program() {
        let d = std::env::temp_dir().join(format!("helium-rallow-{}", std::process::id()));
        let (a, b) = (Path::new("/a/R"), Path::new("/b/R"));
        assert!(!is_allowed(&d, a));
        allow(&d, Some(a)).unwrap();
        assert!(is_allowed(&d, a) && !is_allowed(&d, b));
        set_folder(&d, Some(d.clone())).unwrap();
        assert!(is_allowed(&d, a), "the folder does not change the yes");
        assert_eq!(folder(&d), (d.clone(), true));
        allow(&d, None).unwrap();
        assert!(!is_allowed(&d, a));
        fs::write(d.join("r").join(ALLOWED), b"{broken").unwrap();
        assert!(!is_allowed(&d, a), "a damaged file means no");
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn too_much_text_is_cut_and_messages_pass() {
        let mut g = Gate::default();
        let long = vec![b'x'; RUN_BYTES_MAX + 10];
        let out = g.pass(&long);
        assert!(out.len() < RUN_BYTES_MAX + 40 && out.ends_with(b"{\"t\":\"toomuch\"}\x02\n"));
        assert_eq!(
            g.pass(b"more\x01{\"t\":\"plot\"}\x02more"),
            b"\x01{\"t\":\"plot\"}\x02"
        );
        // a new run may print again; the message may come in pieces
        assert_eq!(g.pass(b"\x01{\"t\":\"sta"), b"\x01{\"t\":\"sta");
        assert_eq!(
            g.pass(b"rt\",\"id\":2}\x02hello"),
            b"rt\",\"id\":2}\x02hello"
        );
    }

    #[test]
    fn letters_cut_in_two_are_put_together() {
        let mut b = "é中".as_bytes()[..3].to_vec();
        assert_eq!(whole_text(&mut b), "é");
        b.extend(&"é中".as_bytes()[3..]);
        assert_eq!(whole_text(&mut b), "中");
        let mut bad = vec![b'a', 0xff, b'b'];
        assert_eq!(whole_text(&mut bad), "a\u{fffd}b");
        assert!(bad.is_empty());
    }

    /// With a real R, where there is one: runs, keeps its variables through a stop, leaves nothing.
    #[test]
    fn a_real_r_runs_stops_and_gives_its_variables_back() {
        let Some(program) = crate::lsp::find_program(R.trim_end_matches(".exe"), &[]) else {
            return;
        };
        let work = std::env::temp_dir().join(format!("helium-rwork-{}", std::process::id()));
        let (tx, rx) = mpsc::channel::<(u32, Option<String>)>();
        let wait = |id: u32, what: &str| -> String {
            let mut all = String::new();
            while !all.contains(what) {
                match rx.recv_timeout(Duration::from_secs(30)) {
                    Ok((i, _)) if i != id => {} // the one before, on its way out
                    Ok((_, Some(t))) => all.push_str(&t),
                    other => panic!("waiting for {what}: {other:?} after {all}"),
                }
            }
            all
        };
        let to = tx.clone();
        let a = start(&program, &work, false, move |i, t| {
            let _ = to.send((i, t));
        })
        .unwrap();
        assert!(a.kept.is_none());
        wait(a.id, "\"t\":\"ready\"");
        send(a.id, ".hw$run(\"x <- 41 + 1\\nprint(x)\", 1)").unwrap();
        assert!(wait(a.id, "\"t\":\"done\"").contains("[1] 42"));
        send(a.id, ".hw$run(\"repeat Sys.sleep(1)\", 2)").unwrap();
        std::thread::sleep(Duration::from_millis(300));
        // stopped in the middle; the next one has the variable
        let b = start(&program, &work, true, move |i, t| {
            let _ = tx.send((i, t));
        })
        .unwrap();
        let kept = b.kept.expect("the variables");
        assert!(send(a.id, "1").is_err(), "the first one has gone");
        wait(b.id, "\"t\":\"ready\"");
        send(b.id, &format!(".hw$restore(\"{}\", c())", kept.display())).unwrap();
        send(b.id, ".hw$run(\"x\", 3)").unwrap();
        assert!(wait(b.id, "\"t\":\"done\"").contains("[1] 42"));
        assert!(put_sheet(b.id, "../x.csv", "").is_err());
        put_sheet(b.id, "s12-3.csv", "a\n1").unwrap();
        let dir = kept.parent().unwrap().to_path_buf();
        assert!(dir.is_dir());
        stop(Some(b.id));
        assert!(!dir.exists() && send(b.id, "1").is_err());
        let _ = fs::remove_dir_all(&work);
    }
}
