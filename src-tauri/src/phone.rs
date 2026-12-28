//! The screen of an iPhone or iPad, shown in Helium (3.8, decision 078).
//!
//! An iPhone gives its screen away only by AirPlay. Helium does not speak AirPlay itself: a free program does
//! (UxPlay, on Windows as `uxplay-windows`), which you install once. Its licence (GPL-3.0) and an unclear part
//! of AirPlay are why it is not in Helium's download. Helium starts it with one option of its own, `-vrtp`,
//! that hands the picture on as RTP/H.264 to a port on 127.0.0.1. The sound stays with that program.
//!
//! - `Depay` puts the packets together to whole pictures. Pure, and never trusts a length it is given.
//! - `start` binds the port (loopback only, a free one each time), writes the program's options, starts it, and
//!   sends each picture to the page through a channel: [flags, time as u32 big endian, H.264 with start codes].
//! - Ownership: `RUN` holds the one session. Its thread owns the socket and the channel, and ends within
//!   `TICK_MS` of `stop`. Only a program Helium started is ended. The options you had are put back.

use std::fs;
use std::net::{Ipv4Addr, SocketAddrV4, UdpSocket};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

/// The flags in front of each message to the page.
pub const KEY: u8 = 1; // a whole picture that needs none before it
pub const LOST: u8 = 2; // something before this one went missing
pub const WORDS: u8 = 0x80; // not a picture: a word about the session

const TICK_MS: u64 = 250;
const PACKET_MAX: usize = 65_536;
/// Larger than any picture of a phone's screen; a sender that goes on past it is not one.
const FRAME_MAX: usize = 12 * 1024 * 1024;
/// So that a burst (a whole new picture after a turn of the phone) waits in Windows, not on the floor.
const RECEIVE_BUFFER: usize = 8 * 1024 * 1024;
/// A program that ends this soon did not start: most often another copy of it is running already.
const TOO_SOON: Duration = Duration::from_secs(6);
const NAME: &str = "Helium";
const ARGUMENTS: &str = "arguments.txt";
const BEFORE: &str = "arguments.before-helium.txt";

/// One picture, as H.264 with start codes.
#[derive(Debug, PartialEq, Eq)]
pub struct Frame {
    pub key: bool,
    pub lost: bool,
    pub time: u32,
    pub data: Vec<u8>,
}

/// Puts RTP packets (RFC 3550, H.264 as in RFC 6184: single, STAP-A and FU-A) together to pictures.
#[derive(Default)]
pub struct Depay {
    next: Option<u16>,
    source: Option<u32>,
    data: Vec<u8>,
    time: u32,
    key: bool,
    lost: bool,
    /// inside a piece that began properly
    open: bool,
}

impl Depay {
    /// Takes one packet; gives the picture when it was the last of one.
    pub fn feed(&mut self, p: &[u8]) -> Option<Frame> {
        let (seq, time, source, last, body) = rtp(p)?;
        // the program was started again: everything begins anew
        if self.source != Some(source) {
            *self = Depay {
                source: Some(source),
                ..Depay::default()
            };
        }
        if let Some(want) = self.next {
            if seq != want {
                // an old one that came late, or twice
                if want.wrapping_sub(seq) < 0x8000 {
                    return None;
                }
                self.lost = true;
                self.open = false;
            }
        }
        self.next = Some(seq.wrapping_add(1));
        // the end of the last picture went missing
        if !self.data.is_empty() && time != self.time {
            self.data.clear();
            self.key = false;
            self.lost = true;
        }
        self.time = time;
        self.piece(body);
        if self.data.len() > FRAME_MAX {
            self.data = Vec::new();
            self.key = false;
            self.lost = true;
        }
        if !last || self.data.is_empty() {
            return None;
        }
        self.open = false;
        let out = Frame {
            key: self.key,
            lost: self.lost,
            time,
            data: std::mem::take(&mut self.data),
        };
        self.key = false;
        self.lost = false;
        Some(out)
    }

    fn whole(&mut self, nal: &[u8]) {
        let Some(first) = nal.first() else { return };
        self.key |= first & 31 == 5;
        self.data.extend_from_slice(&[0, 0, 0, 1]);
        self.data.extend_from_slice(nal);
    }

    fn piece(&mut self, body: &[u8]) {
        let Some(&first) = body.first() else { return };
        match first & 31 {
            1..=23 => self.whole(body),
            24 => {
                let mut rest = &body[1..];
                while let [a, b, tail @ ..] = rest {
                    let n = usize::from(u16::from_be_bytes([*a, *b]));
                    let Some(nal) = tail.get(..n) else { break };
                    self.whole(nal);
                    rest = &tail[n..];
                }
            }
            28 => {
                let [_, head, tail @ ..] = body else { return };
                if head & 0x80 != 0 {
                    self.open = true;
                    self.key |= head & 31 == 5;
                    self.data.extend_from_slice(&[0, 0, 0, 1]);
                    self.data.push((first & 0xe0) | (head & 31));
                }
                if self.open {
                    self.data.extend_from_slice(tail);
                }
                if head & 0x40 != 0 {
                    self.open = false;
                }
            }
            _ => {}
        }
    }
}

/// (sequence number, time, source, last of its picture, contents) of an RTP packet.
fn rtp(p: &[u8]) -> Option<(u16, u32, u32, bool, &[u8])> {
    if p.len() < 12 || p[0] >> 6 != 2 {
        return None;
    }
    let mut at = 12 + usize::from(p[0] & 15) * 4;
    if p[0] & 0x10 != 0 {
        let words = p.get(at + 2..at + 4)?;
        at += 4 + usize::from(u16::from_be_bytes([words[0], words[1]])) * 4;
    }
    let mut end = p.len();
    if p[0] & 0x20 != 0 {
        end = end.checked_sub(usize::from(p[p.len() - 1]))?;
    }
    let word = |i: usize| u32::from_be_bytes([p[i], p[i + 1], p[i + 2], p[i + 3]]);
    Some((
        u16::from_be_bytes([p[2], p[3]]),
        word(4),
        word(8),
        p[1] & 0x80 != 0,
        p.get(at..end).filter(|b| !b.is_empty())?,
    ))
}

// ---------------------------------------------------------------- the program

/// Whether `path` is the program Helium expects: it starts nothing else.
pub fn is_program(path: &Path) -> bool {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    matches!(
        name.as_str(),
        "uxplay-windows.exe" | "uxplay.exe" | "uxplay"
    ) && path.is_file()
}

/// Where the program is: the one you chose, or where its installer puts it.
pub fn find(chosen: Option<&Path>) -> Option<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Some(p) = std::env::var_os("CAL_TEST_PHONE") {
        return Some(PathBuf::from(p)).filter(|p| is_program(p));
    }
    let mut all: Vec<PathBuf> = chosen.map(Path::to_path_buf).into_iter().collect();
    #[cfg(windows)]
    for (var, folder) in [
        ("ProgramFiles", ""),
        ("ProgramW6432", ""),
        ("ProgramFiles(x86)", ""),
        ("LOCALAPPDATA", "Programs"),
    ] {
        if let Some(base) = std::env::var_os(var) {
            all.push(
                PathBuf::from(base)
                    .join(folder)
                    .join("uxplay-windows")
                    .join("uxplay-windows.exe"),
            );
        }
    }
    #[cfg(not(windows))]
    for p in [
        "/usr/bin/uxplay",
        "/usr/local/bin/uxplay",
        "/opt/homebrew/bin/uxplay",
    ] {
        all.push(PathBuf::from(p));
    }
    all.into_iter().find(|p| is_program(p))
}

/// What the program is told: its name on the phone, up to 60 pictures a second, and where the picture goes.
pub fn options(port: u16) -> Vec<String> {
    [
        "-n",
        NAME,
        "-nh",
        "-fps",
        "60",
        "-vrtp",
        &format!("config-interval=1 ! udpsink host=127.0.0.1 port={port}"),
    ]
    .map(String::from)
    .to_vec()
}

/// The same as one line of `arguments.txt`, where a part with spaces stands in quotes.
fn as_line(options: &[String]) -> String {
    options
        .iter()
        .map(|o| {
            if o.contains(' ') {
                format!("\"{o}\"")
            } else {
                o.clone()
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}
fn is_ours(text: &str) -> bool {
    text.contains("-vrtp") && text.contains("udpsink host=127.0.0.1")
}

/// Writes the options into the program's own folder, and keeps yours beside them, once.
fn write_options(folder: &Path, port: u16) -> Result<(), String> {
    let fail = |e: std::io::Error| format!("Could not write the program's options: {e}");
    fs::create_dir_all(folder).map_err(fail)?;
    let at = folder.join(ARGUMENTS);
    if let Ok(now) = fs::read_to_string(&at) {
        if !is_ours(&now) {
            fs::write(folder.join(BEFORE), now).map_err(fail)?;
        }
    }
    let part = folder.join("arguments.helium.tmp");
    fs::write(&part, as_line(&options(port))).map_err(fail)?;
    fs::rename(&part, &at).map_err(fail)
}
/// Puts back what stood there before. Leaves a file alone that you changed meanwhile.
fn restore_options(folder: &Path) {
    let (at, before) = (folder.join(ARGUMENTS), folder.join(BEFORE));
    if !fs::read_to_string(&at).is_ok_and(|t| is_ours(&t)) {
        return;
    }
    let done = if before.is_file() {
        fs::rename(&before, &at)
    } else {
        fs::remove_file(&at)
    };
    if let Err(e) = done {
        eprintln!("phone: could not put the options back: {e}");
    }
}
/// The folder the Windows program reads its options from; `None` where they are given when starting it.
fn options_folder(program: &Path) -> Option<PathBuf> {
    let name = program.file_name()?.to_string_lossy().to_lowercase();
    if name != "uxplay-windows.exe" {
        return None;
    }
    std::env::var_os("APPDATA").map(|d| PathBuf::from(d).join("leapbtw").join("uxplay-windows"))
}
/// A file for the whole computer comes before yours: then the program would not hear what Helium asks.
fn machine_options() -> bool {
    cfg!(windows)
        && std::env::var_os("ProgramData").is_some_and(|d| {
            PathBuf::from(d)
                .join("uxplay-windows")
                .join(ARGUMENTS)
                .is_file()
        })
}

/// The program you chose yourself, kept in a small file of its own: it is about this computer, not about your data.
const CHOSEN: &str = "phone-program.txt";
pub fn chosen(data: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(data.join(CHOSEN)).ok()?;
    Some(PathBuf::from(text.trim())).filter(|p| p.is_absolute())
}
pub fn choose(data: &Path, program: &Path) -> Result<(), String> {
    if !is_program(program) {
        return Err("That is not it. The program is called uxplay-windows.exe.".into());
    }
    crate::vault::write_atomic(&data.join(CHOSEN), program.to_string_lossy().as_bytes())
        .map_err(|e| e.to_string())
}

// ---------------------------------------------------------------- a session

struct Run {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
    folder: Option<PathBuf>,
}
static RUN: Mutex<Option<Run>> = Mutex::new(None);
fn run() -> MutexGuard<'static, Option<Run>> {
    // a session is either there or not: nothing half-changed can be left by a panic
    RUN.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn running() -> bool {
    run()
        .as_ref()
        .is_some_and(|r| r.thread.as_ref().is_some_and(|t| !t.is_finished()))
}

fn socket() -> Result<UdpSocket, String> {
    let fail = |e: std::io::Error| format!("Could not open a port on this computer: {e}");
    let s = UdpSocket::bind(SocketAddrV4::new(Ipv4Addr::LOCALHOST, 0)).map_err(fail)?;
    // less than was asked for is no reason to stop
    if let Err(e) = socket2::SockRef::from(&s).set_recv_buffer_size(RECEIVE_BUFFER) {
        eprintln!("phone: receive buffer: {e}");
    }
    s.set_read_timeout(Some(Duration::from_millis(TICK_MS)))
        .map_err(fail)?;
    Ok(s)
}

/// Starts `program` and sends its pictures to `send` until `stop`, or until the program ends.
/// `send` gives false when nobody listens any more.
pub fn start(
    program: &Path,
    send: impl Fn(Vec<u8>) -> bool + Send + 'static,
) -> Result<(), String> {
    stop();
    if machine_options() {
        return Err("There is an arguments.txt for the whole computer in ProgramData\\uxplay-windows. The program reads that one instead of what Helium asks for. Move it away, then try again.".into());
    }
    let socket = socket()?;
    let port = socket.local_addr().map_err(|e| e.to_string())?.port();
    let mut cmd = Command::new(program);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let folder = options_folder(program);
    if let Some(folder) = &folder {
        write_options(folder, port)?;
    } else {
        cmd.args(options(port));
    }
    if let Some(home) = program.parent().filter(|p| p.is_dir()) {
        cmd.current_dir(home);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    let child = cmd.spawn().map_err(|e| {
        if let Some(folder) = &folder {
            restore_options(folder);
        }
        format!("The program did not start: {e}")
    })?;
    let stop = Arc::new(AtomicBool::new(false));
    let halt = Arc::clone(&stop);
    let thread = std::thread::Builder::new()
        .name("phone-screen".into())
        .spawn(move || receive(&socket, child, &halt, &send))
        .map_err(|e| format!("Could not start: {e}"))?;
    *run() = Some(Run {
        stop,
        thread: Some(thread),
        folder,
    });
    Ok(())
}

fn receive(
    socket: &UdpSocket,
    mut child: Child,
    halt: &AtomicBool,
    send: &impl Fn(Vec<u8>) -> bool,
) {
    let (mut depay, mut packet) = (Depay::default(), vec![0u8; PACKET_MAX]);
    let began = Instant::now();
    let mut looked = began;
    while !halt.load(Ordering::Relaxed) {
        // only from this computer: the socket is bound to the loopback address
        if let Ok(n) = socket.recv(&mut packet) {
            if let Some(f) = depay.feed(&packet[..n]) {
                if !send(message(&f)) {
                    break;
                }
            }
        }
        if looked.elapsed() >= Duration::from_millis(TICK_MS) {
            looked = Instant::now();
            if let Ok(Some(_)) = child.try_wait() {
                let word: &[u8] = if began.elapsed() < TOO_SOON {
                    b"soon"
                } else {
                    b"ended"
                };
                send([&[WORDS], word].concat());
                return;
            }
        }
    }
    end(&mut child);
}

fn message(f: &Frame) -> Vec<u8> {
    let mut out = Vec::with_capacity(f.data.len() + 5);
    out.push(if f.key { KEY } else { 0 } | if f.lost { LOST } else { 0 });
    out.extend_from_slice(&f.time.to_be_bytes());
    out.extend_from_slice(&f.data);
    out
}

/// Ends the program Helium started, with the helpers it started itself.
fn end(child: &mut Child) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let tool = std::env::var_os("SystemRoot")
            .map(|r| PathBuf::from(r).join("System32").join("taskkill.exe"))
            .unwrap_or_else(|| PathBuf::from("taskkill.exe"));
        let _ = Command::new(tool)
            .args(["/PID", &child.id().to_string(), "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW)
            .status();
    }
    // elsewhere the helpers share its group (see `start`); it is asked first, so that it can say goodbye to the phone
    #[cfg(unix)]
    {
        let _ = Command::new("/bin/kill")
            .args(["-TERM", "--", &format!("-{}", child.id())])
            .stderr(Stdio::null())
            .status();
        for _ in 0..20 {
            if !matches!(child.try_wait(), Ok(None)) {
                break;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
    }
    let _ = child.kill(); // gone already is fine
    let _ = child.wait();
}

/// Ends the session, waits for its thread, and puts the program's options back.
pub fn stop() {
    let Some(mut r) = run().take() else { return };
    r.stop.store(true, Ordering::Relaxed);
    if let Some(t) = r.thread.take() {
        let _ = t.join();
    }
    if let Some(folder) = &r.folder {
        restore_options(folder);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fresh(name: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("hw-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&p);
        fs::create_dir_all(&p).expect("temp dir");
        p
    }
    fn packet(seq: u16, time: u32, last: bool, body: &[u8]) -> Vec<u8> {
        let mut p = vec![0x80, 96 | if last { 0x80 } else { 0 }];
        p.extend_from_slice(&seq.to_be_bytes());
        p.extend_from_slice(&time.to_be_bytes());
        p.extend_from_slice(&7u32.to_be_bytes());
        p.extend_from_slice(body);
        p
    }

    #[test]
    fn single_aggregated_and_cut_pieces_become_pictures() {
        let mut d = Depay::default();
        // the two parameter sets in one packet, then a whole picture in three pieces
        assert_eq!(
            d.feed(&packet(
                65_534,
                9,
                false,
                &[24, 0, 2, 0x67, 1, 0, 2, 0x68, 2]
            )),
            None
        );
        assert_eq!(d.feed(&packet(65_535, 9, false, &[0x7c, 0x85, 10])), None);
        assert_eq!(d.feed(&packet(0, 9, false, &[0x7c, 0x05, 11])), None);
        let f = d.feed(&packet(1, 9, true, &[0x7c, 0x45, 12])).unwrap();
        assert_eq!(
            f.data,
            [0, 0, 0, 1, 0x67, 1, 0, 0, 0, 1, 0x68, 2, 0, 0, 0, 1, 0x65, 10, 11, 12]
        );
        assert!(f.key && !f.lost && f.time == 9);
        let f = d.feed(&packet(2, 10, true, &[0x41, 5])).unwrap();
        assert_eq!((f.key, f.lost, f.data.len()), (false, false, 6));
    }

    #[test]
    fn a_missing_packet_is_told_and_half_a_piece_is_not_kept() {
        let mut d = Depay::default();
        assert!(d.feed(&packet(1, 1, true, &[0x65, 1])).is_some());
        assert_eq!(d.feed(&packet(2, 2, false, &[0x7c, 0x81, 1])), None);
        // 3 is missing: the end of that piece must not be glued to its start
        let f = d.feed(&packet(4, 2, true, &[0x7c, 0x41, 9])).unwrap();
        assert!(f.lost && !f.data.contains(&9));
        // one that comes twice, or late, changes nothing
        assert_eq!(d.feed(&packet(4, 2, true, &[0x41, 9])), None);
        assert_eq!(d.feed(&packet(3, 2, true, &[0x41, 9])), None);
        assert!(!d.feed(&packet(5, 3, true, &[0x41, 9])).unwrap().lost);
        // the last packet of picture 4 never came
        assert_eq!(d.feed(&packet(6, 4, false, &[0x41, 1])), None);
        let f = d.feed(&packet(7, 5, true, &[0x41, 2])).unwrap();
        assert!(f.lost && f.data == [0, 0, 0, 1, 0x41, 2]);
    }

    #[test]
    fn rubbish_never_stops_it() {
        let mut d = Depay::default();
        let mut seed = 1u32;
        for i in 0..60_000u32 {
            let mut next = || {
                seed ^= seed << 13;
                seed ^= seed >> 17;
                seed ^= seed << 5;
                seed
            };
            let n = (next() % 60) as usize;
            let mut p: Vec<u8> = (0..n).map(|_| next() as u8).collect();
            if i % 2 == 0 && n > 0 {
                p[0] = 0x80 | (p[0] & 0x3f);
            }
            let _ = d.feed(&p);
            assert!(d.data.len() <= FRAME_MAX);
        }
        assert_eq!(rtp(&[0x90; 13]).map(|x| x.0), None); // an extension longer than the packet
        assert_eq!(rtp(&packet(1, 1, true, &[])), None);
    }

    #[test]
    fn your_options_are_kept_and_put_back() {
        let d = fresh("phone-options");
        fs::write(d.join(ARGUMENTS), "-n Mine -nh").unwrap();
        write_options(&d, 5001).unwrap();
        let line = fs::read_to_string(d.join(ARGUMENTS)).unwrap();
        assert_eq!(
            line,
            "-n Helium -nh -fps 60 -vrtp \"config-interval=1 ! udpsink host=127.0.0.1 port=5001\""
        );
        write_options(&d, 5002).unwrap(); // again, as after a crash: yours are still the ones kept
        restore_options(&d);
        assert_eq!(
            fs::read_to_string(d.join(ARGUMENTS)).unwrap(),
            "-n Mine -nh"
        );
        assert!(!d.join(BEFORE).exists());
        // changed by you meanwhile: left alone
        write_options(&d, 5003).unwrap();
        fs::write(d.join(ARGUMENTS), "-n New").unwrap();
        restore_options(&d);
        assert_eq!(fs::read_to_string(d.join(ARGUMENTS)).unwrap(), "-n New");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn starts_nothing_but_the_program_it_knows() {
        let d = fresh("phone-program");
        for n in ["uxplay", "UxPlay-Windows.exe", "calc.exe", "uxplay.sh"] {
            fs::write(d.join(n), "x").unwrap();
        }
        assert!(is_program(&d.join("uxplay")) && is_program(&d.join("UxPlay-Windows.exe")));
        assert!(!is_program(&d.join("calc.exe")) && !is_program(&d.join("uxplay.sh")));
        assert!(!is_program(&d) && !is_program(&d.join("uxplay.exe")));
        let _ = fs::remove_dir_all(d);
    }

    /// The whole way, with a script in the place of the program: pictures come, and stopping ends it.
    #[cfg(unix)]
    #[test]
    fn a_session_starts_receives_and_ends_the_program() {
        use std::os::unix::fs::PermissionsExt;
        let d = fresh("phone-run");
        let p = d.join("uxplay");
        // the last option ends in port=N: one packet with a small whole picture goes there, then it waits
        fs::write(&p, "#!/bin/bash\nfor a; do l=\"$a\"; done\nport=${l##*port=}\necho $$ > pid\nwhile true; do printf '\\x80\\xe0\\x00\\x01\\x00\\x00\\x00\\x05\\x00\\x00\\x00\\x07\\x65\\x01' > /dev/udp/127.0.0.1/$port; sleep 0.05; done\n").unwrap();
        fs::set_permissions(&p, fs::Permissions::from_mode(0o755)).unwrap();
        let got = Arc::new(Mutex::new(Vec::new()));
        let to = Arc::clone(&got);
        start(&p, move |m| {
            to.lock().unwrap().push(m);
            true
        })
        .unwrap();
        for _ in 0..100 {
            if !got.lock().unwrap().is_empty() {
                break;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        assert_eq!(
            got.lock().unwrap().first().cloned(),
            Some(vec![KEY, 0, 0, 0, 5, 0, 0, 0, 1, 0x65, 1])
        );
        assert!(running());
        let pid = fs::read_to_string(d.join("pid")).unwrap();
        stop();
        assert!(!running());
        assert!(
            !Path::new(&format!("/proc/{}", pid.trim())).exists() || !cfg!(target_os = "linux")
        );
        let _ = fs::remove_dir_all(d);
    }
}
