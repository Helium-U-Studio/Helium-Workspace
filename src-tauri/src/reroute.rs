//! "YouTube in Discord window shares" (2.7, experimental, Windows only).
//!
//! Discord's window share hears the sound Helium.exe itself plays (the stations) but not YouTube,
//! which WebView2 plays from its own processes. The re-route captures the sound of WebView2's
//! process tree (process loopback, `AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK`) and plays it
//! again from Helium's own process, so a share of the Helium window carries it.
//!
//! Since 2.7 test 4 the capture runs in a **helper process**: this same exe started with
//! [`HELPER_ARG`]. In test 3 the capture ran inside Helium and a native crash in the Windows audio
//! calls closed the whole app, with nothing in crash.log (a native crash never reaches the Rust
//! panic hook). Now only the helper can die from it; Helium keeps running and reports what
//! happened. The helper sends raw 16-bit 48 kHz stereo on its stdout, `stage: …` / `error: …`
//! lines on its stderr (copied to `reroute.log` in the data folder, capped), and ends when its
//! stdin closes. Playback stays in Helium's process, which is the whole point: Discord only hears
//! the window's own process.
//!
//! A crash guard covers the rest: `reroute.starting` is written in the data folder while a
//! re-route is running and removed when it ends. Found at the next start, it means Helium itself
//! closed during a re-route; [`status`] then reports `crashedLast` and the page switches the
//! setting off instead of starting it again.
//!
//! Two modes: `mute` also mutes WebView2's own sessions in the Windows mixer so the music is not
//! heard twice; `keep` leaves them alone. A helper that ends without unmuting (it crashed or was
//! killed) is followed by a short `unmute` helper. Only the WebView2 processes started by this
//! Helium are captured; nothing is recorded or saved.
//!
//! Threads (all owned by one [`Run`]): `reroute-pcm` reads the helper's stdout into the play
//! buffer, owns the output device, and works out how the helper ended; `reroute-log` reads its
//! stderr. [`stop`] closes the helper's stdin, waits [`STOP_WAIT`], kills it if needed and joins.
//! Lock order: `RUN` is never held while another lock in this module is taken.

use serde_json::{json, Value};
use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, ExitStatus, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

/// the first argument that makes this exe the capture helper instead of the app
pub const HELPER_ARG: &str = "--reroute-helper";
const GUARD_FILE: &str = "reroute.starting";
const LOG_FILE: &str = "reroute.log";
const LOG_OLD: &str = "reroute.old.log";
/// reroute.log is moved to reroute.old.log past this size, so the two never pass 128 KB
const LOG_MAX: u64 = 64 * 1024;
const RATE: u32 = 48_000;
const CHANNELS: u16 = 2;
/// at most this much sound waits to be played (1 s); older sound is dropped, so the re-routed
/// music never falls behind the video
const BUFFER_MAX: usize = RATE as usize * CHANNELS as usize;
/// how long a helper gets to end by itself after its stdin closes, before it is killed
const STOP_WAIT: Duration = Duration::from_secs(3);
/// how long the unmute helper may take
const UNMUTE_WAIT: Duration = Duration::from_secs(5);
const POLL: Duration = Duration::from_millis(50);
const READ_CHUNK: usize = 16 * 1024;

static DIR: OnceLock<PathBuf> = OnceLock::new();
static CRASHED_LAST: AtomicBool = AtomicBool::new(false);
static RUN: Mutex<Option<Run>> = Mutex::new(None);
/// samples (not frames) received from the helper; `status` reports frames
static SAMPLES: AtomicU64 = AtomicU64::new(0);
/// the loudest sample since `status` last looked (f32 bits): tells sound from silence
static PEAK: AtomicU32 = AtomicU32::new(0);
static LAST_ERROR: Mutex<String> = Mutex::new(String::new());
static LAST_STAGE: Mutex<String> = Mutex::new(String::new());

/// One running re-route. Dropping it without [`stop`] would leave the helper to end on its own
/// when Helium exits (its stdin closes then), so `stop` is always used.
struct Run {
    stopping: Arc<AtomicBool>,
    alive: Arc<AtomicBool>,
    child: Arc<Mutex<Child>>,
    stdin: Option<ChildStdin>,
    thread: Option<std::thread::JoinHandle<()>>,
}

fn set(m: &Mutex<String>, v: impl Into<String>) {
    if let Ok(mut l) = m.lock() {
        *l = v.into();
    }
}
fn get(m: &Mutex<String>) -> String {
    m.lock().map(|l| l.clone()).unwrap_or_default()
}

/// Called once at start-up with the data folder: finds the crash guard of a run that never ended.
pub fn init(dir: PathBuf) {
    let guard = dir.join(GUARD_FILE);
    if guard.exists() {
        CRASHED_LAST.store(true, Ordering::SeqCst);
        let _ = std::fs::remove_file(&guard);
        log_to(
            &dir,
            "Helium closed last time while the re-route was running; it will not start by itself",
        );
    }
    let _ = DIR.set(dir);
}

/// Appends one line to reroute.log, moving a full log aside first. Errors are ignored: the log
/// only helps diagnose, it never stops the re-route.
fn log_to(dir: &std::path::Path, line: &str) {
    let path = dir.join(LOG_FILE);
    if std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0) > LOG_MAX {
        let _ = std::fs::rename(&path, dir.join(LOG_OLD));
    }
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
    {
        let _ = writeln!(f, "[{secs}] {line}");
    }
}
fn log(line: &str) {
    if let Some(d) = DIR.get() {
        log_to(d, line);
    }
}
fn guard(on: bool) {
    if let Some(d) = DIR.get() {
        let p = d.join(GUARD_FILE);
        if on {
            let _ = std::fs::write(&p, std::process::id().to_string());
        } else {
            let _ = std::fs::remove_file(&p);
        }
    }
}

/// `{ running, supported, frames, peak, error, stage, crashedLast, log }`; `peak` (0–1) is the
/// loudest sound since the last call
pub fn status() -> Value {
    let peak = f32::from_bits(PEAK.swap(0, Ordering::Relaxed));
    let running = RUN
        .lock()
        .map(|r| r.as_ref().is_some_and(|r| r.alive.load(Ordering::SeqCst)))
        .unwrap_or(false);
    json!({
        "running": running,
        "supported": cfg!(target_os = "windows"),
        "frames": SAMPLES.load(Ordering::Relaxed) / u64::from(CHANNELS),
        "peak": (f64::from(peak) * 1000.0).round() / 1000.0,
        "error": get(&LAST_ERROR),
        "stage": get(&LAST_STAGE),
        "crashedLast": CRASHED_LAST.load(Ordering::SeqCst),
        "log": DIR.get().map(|d| d.join(LOG_FILE).display().to_string()).unwrap_or_default(),
    })
}

/// A command for this exe as the helper, with no window of its own
fn helper_command(args: &[String]) -> Result<Command, String> {
    let exe = std::env::current_exe().map_err(|e| format!("Helium could not find itself ({e})"))?;
    let mut cmd = Command::new(exe);
    cmd.arg(HELPER_ARG).args(args);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    Ok(cmd)
}

/// Starts re-routing (stops a running one first). `mute`: mute WebView2's own sessions too.
pub fn start(mute: bool) -> Result<(), String> {
    if !cfg!(target_os = "windows") {
        return Err("Re-routing YouTube's sound is only possible on Windows.".into());
    }
    let me = std::process::id().to_string();
    let cmd = helper_command(&["capture".into(), me.clone(), u8::from(mute).to_string()])?;
    let unmute = if mute {
        Some(helper_command(&["unmute".into(), me])?)
    } else {
        None
    };
    start_with(cmd, unmute, true)
}

/// Starts `cmd` as the helper. `unmute` runs if the helper ends badly (mute mode). `play`: play
/// what arrives (off in the unit tests, which have no sound device).
fn start_with(mut cmd: Command, unmute: Option<Command>, play: bool) -> Result<(), String> {
    stop();
    set(&LAST_ERROR, "");
    set(&LAST_STAGE, "starting");
    SAMPLES.store(0, Ordering::Relaxed);
    PEAK.store(0, Ordering::Relaxed);
    cmd.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Could not start the re-route helper ({e})."))?;
    let (Some(stdin), Some(stdout), Some(stderr)) =
        (child.stdin.take(), child.stdout.take(), child.stderr.take())
    else {
        let _ = child.kill();
        let _ = child.wait();
        return Err("Could not talk to the re-route helper.".into());
    };
    log(&format!("helper started (pid {})", child.id()));
    guard(true);
    CRASHED_LAST.store(false, Ordering::SeqCst);
    let child = Arc::new(Mutex::new(child));
    let stopping = Arc::new(AtomicBool::new(false));
    let alive = Arc::new(AtomicBool::new(true));
    let err_thread = std::thread::Builder::new()
        .name("reroute-log".into())
        .spawn(move || read_messages(stderr))
        .map_err(|e| e.to_string())?;
    let (c, s, a) = (child.clone(), stopping.clone(), alive.clone());
    let thread = std::thread::Builder::new()
        .name("reroute-pcm".into())
        .spawn(move || {
            pump(stdout, play, &c);
            let _ = err_thread.join(); // the helper's last lines are in before its end is judged
            finish(&c, &s, unmute);
            a.store(false, Ordering::SeqCst);
        })
        .map_err(|e| e.to_string());
    let thread = match thread {
        Ok(t) => t,
        Err(e) => {
            if let Ok(mut ch) = child.lock() {
                let _ = ch.kill();
                let _ = ch.wait();
            }
            guard(false);
            return Err(e);
        }
    };
    if let Ok(mut r) = RUN.lock() {
        *r = Some(Run {
            stopping,
            alive,
            child,
            stdin: Some(stdin),
            thread: Some(thread),
        });
    }
    Ok(())
}

/// The helper's stderr: `stage: …` and `error: …` lines, all copied to reroute.log
fn read_messages(stderr: impl Read) {
    for line in BufReader::new(stderr).lines().map_while(Result::ok) {
        log(&format!("helper: {line}"));
        if let Some(s) = line.strip_prefix("stage: ") {
            set(&LAST_STAGE, s);
        } else if let Some(e) = line.strip_prefix("error: ") {
            set(&LAST_ERROR, e);
        }
    }
}

/// Reads the helper's sound until it closes its stdout, playing it from this process
fn pump(mut stdout: impl Read, play: bool, child: &Mutex<Child>) {
    let buf = Arc::new(Mutex::new(VecDeque::with_capacity(BUFFER_MAX)));
    let feed_stop = Arc::new(AtomicBool::new(false));
    // the output device lives as long as this function; dropped at its end
    let _out = if play {
        match playback::open(buf.clone(), feed_stop.clone()) {
            Ok(o) => Some(o),
            Err(e) => {
                set(&LAST_ERROR, e);
                if let Ok(mut c) = child.lock() {
                    let _ = c.kill();
                }
                None
            }
        }
    } else {
        None
    };
    let mut chunk = vec![0u8; READ_CHUNK];
    let mut odd: Option<u8> = None; // half a sample left over from the last read
    loop {
        let n = match stdout.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(n) => n,
        };
        let mut bytes = &chunk[..n];
        let mut samples: Vec<f32> = Vec::with_capacity(n / 2 + 1);
        if let Some(lo) = odd.take() {
            samples.push(f32::from(i16::from_le_bytes([lo, bytes[0]])) / 32768.0);
            bytes = &bytes[1..];
        }
        let pairs = bytes.chunks_exact(2);
        if let [b] = pairs.remainder() {
            odd = Some(*b);
        }
        samples.extend(pairs.map(|p| f32::from(i16::from_le_bytes([p[0], p[1]])) / 32768.0));
        SAMPLES.fetch_add(samples.len() as u64, Ordering::Relaxed);
        let loudest = samples.iter().fold(0.0f32, |m, x| m.max(x.abs()));
        let _ = PEAK.fetch_update(Ordering::Relaxed, Ordering::Relaxed, |p| {
            (loudest > f32::from_bits(p)).then_some(loudest.to_bits())
        });
        if play {
            if let Ok(mut b) = buf.lock() {
                b.extend(samples);
                let extra = b.len().saturating_sub(BUFFER_MAX);
                b.drain(..extra);
            }
        }
    }
    feed_stop.store(true, Ordering::SeqCst);
}

/// Waits up to `limit` for the child to end, then kills it. `None` if it had to be killed.
fn wait_for(child: &Mutex<Child>, limit: Duration) -> Option<ExitStatus> {
    let until = Instant::now() + limit;
    loop {
        {
            let Ok(mut c) = child.lock() else {
                return None;
            };
            if let Ok(Some(s)) = c.try_wait() {
                return Some(s);
            }
            if Instant::now() >= until {
                let _ = c.kill();
                let _ = c.wait();
                return None;
            }
        }
        std::thread::sleep(POLL);
    }
}

/// How the helper ended, for the person and for reroute.log
fn describe(s: Option<ExitStatus>) -> String {
    let Some(s) = s else {
        return "it stopped answering and was closed".into();
    };
    if let Some(c) = s.code() {
        let u = c as u32;
        let name = match u {
            0 => return "it ended by itself".into(),
            0xC000_0005 => " (access violation)",
            0xC000_0409 => " (fail-fast)",
            0xC000_00FD => " (stack overflow)",
            0xC000_0374 => " (heap corruption)",
            0x8000_0003 => " (breakpoint)",
            _ => "",
        };
        return if u > 0xFF {
            format!("it crashed, exit code {u:#010X}{name}")
        } else {
            format!("exit code {c}")
        };
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::ExitStatusExt;
        if let Some(sig) = s.signal() {
            return format!("it crashed, signal {sig}");
        }
    }
    "it ended".into()
}

/// After the helper's stdout closed: how it ended, any unmute, the guard removed
fn finish(child: &Mutex<Child>, stopping: &AtomicBool, unmute: Option<Command>) {
    let status = wait_for(child, STOP_WAIT);
    let clean = status.is_some_and(|s| s.success());
    let why = describe(status);
    log(&format!("helper ended: {why}"));
    if !stopping.load(Ordering::SeqCst) {
        let helper_said = get(&LAST_ERROR);
        let stage = get(&LAST_STAGE);
        set(
            &LAST_ERROR,
            if helper_said.is_empty() {
                format!(
                    "The re-route stopped: {why} (last step: {stage}). Helium itself kept running."
                )
            } else {
                format!("{helper_said} ({why}, last step: {stage})")
            },
        );
    }
    if !clean {
        if let Some(mut cmd) = unmute {
            // the helper could not put WebView2's sessions back itself
            cmd.stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null());
            if let Ok(c) = cmd.spawn() {
                let c = Mutex::new(c);
                log(&format!(
                    "unmute helper: {}",
                    describe(wait_for(&c, UNMUTE_WAIT))
                ));
            }
        }
    }
    guard(false);
}

/// Stops re-routing: closes the helper's stdin (it unmutes and ends), kills it after
/// [`STOP_WAIT`] if it does not, and waits for the reader thread.
pub fn stop() {
    let run = RUN.lock().ok().and_then(|mut r| r.take());
    if let Some(mut r) = run {
        r.stopping.store(true, Ordering::SeqCst);
        drop(r.stdin.take());
        // a helper stuck in a Windows call never closes its stdout; killing it ends the read
        let _ = wait_for(&r.child, STOP_WAIT);
        if let Some(t) = r.thread.take() {
            let _ = t.join();
        }
    }
}

/// The re-routed sound, played from Helium's own process (the reason for all of this)
mod playback {
    use super::{CHANNELS, RATE};
    use rodio::{ChannelCount, DeviceSinkBuilder, MixerDeviceSink, Player, SampleRate, Source};
    use std::collections::VecDeque;
    use std::num::NonZero;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Mutex};
    use std::time::Duration;

    /// Keeps the output device open; dropping it ends the sound
    pub struct Out {
        _sink: MixerDeviceSink,
        player: Player,
    }
    impl Drop for Out {
        fn drop(&mut self) {
            self.player.stop();
        }
    }

    pub fn open(buf: Arc<Mutex<VecDeque<f32>>>, stop: Arc<AtomicBool>) -> Result<Out, String> {
        let sink = DeviceSinkBuilder::open_default_sink()
            .map_err(|e| format!("No sound output available ({e})"))?;
        let player = Player::connect_new(sink.mixer());
        player.append(Feed { buf, stop });
        Ok(Out {
            _sink: sink,
            player,
        })
    }

    struct Feed {
        buf: Arc<Mutex<VecDeque<f32>>>,
        stop: Arc<AtomicBool>,
    }
    impl Iterator for Feed {
        type Item = f32;
        fn next(&mut self) -> Option<f32> {
            if self.stop.load(Ordering::Relaxed) {
                return None;
            }
            // silence while nothing has arrived keeps the stream open without a gap in the mixer
            Some(
                self.buf
                    .lock()
                    .ok()
                    .and_then(|mut b| b.pop_front())
                    .unwrap_or(0.0),
            )
        }
    }
    impl Source for Feed {
        fn current_span_len(&self) -> Option<usize> {
            None
        }
        fn channels(&self) -> ChannelCount {
            NonZero::new(CHANNELS).unwrap_or(NonZero::<u16>::MIN)
        }
        fn sample_rate(&self) -> SampleRate {
            NonZero::new(RATE).unwrap_or(NonZero::<u32>::MIN)
        }
        fn total_duration(&self) -> Option<Duration> {
            None
        }
    }
}

/// Called first in `main`: `Some(exit code)` when this process was started as the helper.
pub fn helper_main() -> Option<i32> {
    let mut args = std::env::args().skip(1);
    if args.next().as_deref() != Some(HELPER_ARG) {
        return None;
    }
    // no message box in the helper: Helium reads this line and reports it
    std::panic::set_hook(Box::new(|info| say(&format!("error: {info}"))));
    let rest: Vec<String> = args.collect();
    Some(match helper::run(&rest) {
        Ok(()) => 0,
        Err(e) => {
            say(&format!("error: {e}"));
            1
        }
    })
}

/// One line to Helium on stderr
fn say(line: &str) {
    let mut e = std::io::stderr().lock();
    let _ = writeln!(e, "{line}");
    let _ = e.flush();
}

#[cfg(not(target_os = "windows"))]
mod helper {
    pub fn run(_args: &[String]) -> Result<(), String> {
        Err("Re-routing YouTube's sound is only possible on Windows.".into())
    }
}

#[cfg(target_os = "windows")]
mod helper {
    use super::{say, CHANNELS, RATE};
    use std::io::Write;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Condvar, Mutex};
    use std::time::Duration;
    use windows::core::{implement, Interface, HRESULT, PCWSTR};
    use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
    use windows::Win32::Media::Audio::{
        eConsole, eRender, ActivateAudioInterfaceAsync, IActivateAudioInterfaceAsyncOperation,
        IActivateAudioInterfaceCompletionHandler, IActivateAudioInterfaceCompletionHandler_Impl,
        IAudioCaptureClient, IAudioClient, IAudioSessionControl2, IAudioSessionManager2,
        IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, AUDCLNT_SHAREMODE_SHARED,
        AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM, AUDCLNT_STREAMFLAGS_EVENTCALLBACK,
        AUDCLNT_STREAMFLAGS_LOOPBACK, AUDIOCLIENT_ACTIVATION_PARAMS,
        AUDIOCLIENT_ACTIVATION_PARAMS_0, AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
        AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS, PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE,
        VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, WAVEFORMATEX,
    };
    use windows::Win32::System::Com::StructuredStorage::{
        PROPVARIANT, PROPVARIANT_0, PROPVARIANT_0_0, PROPVARIANT_0_0_0,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, BLOB, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Threading::{CreateEventW, WaitForSingleObject};
    use windows::Win32::System::Variant::VT_BLOB;

    /// how long the capture waits for sound before looking again (and at the stop flag)
    const WAIT_MS: u32 = 200;
    /// how often WebView2's mixer sessions are looked at again to mute new ones
    const MUTE_EVERY: u32 = 10; // waits
    /// the activation callback is waited for this long (in 100 ms steps)
    const ACTIVATE_WAITS: u32 = 50;
    const OUT_BUFFER: usize = 64 * 1024;
    const SILENT: u32 = 0x2; // AUDCLNT_BUFFERFLAGS_SILENT

    fn stage(s: &str) {
        say(&format!("stage: {s}"));
    }

    /// `capture <helium pid> <mute 0|1>` or `unmute <helium pid>`
    pub fn run(args: &[String]) -> Result<(), String> {
        let mode = args.first().map(String::as_str).unwrap_or("");
        let helium: u32 = args
            .get(1)
            .and_then(|s| s.parse().ok())
            .ok_or("the helper was started without Helium's process id")?;
        stage("com");
        // SAFETY: this thread's own COM apartment, ended below
        unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }
            .ok()
            .map_err(|e| e.to_string())?;
        let result = match mode {
            "capture" => capture(helium, args.get(2).map(String::as_str) == Some("1")),
            "unmute" => {
                set_session_mute(&webview_processes(helium), false);
                Ok(())
            }
            _ => Err(format!("unknown helper mode {mode:?}")),
        };
        // SAFETY: pairs with the CoInitializeEx above; every COM object of this thread is dropped
        unsafe { CoUninitialize() };
        result
    }

    /// Process ids of the WebView2 browser processes started by `parent` (msedgewebview2.exe
    /// children), and of all their descendants: the first is a browser process.
    fn webview_processes(parent: u32) -> Vec<u32> {
        let mut all: Vec<(u32, u32, String)> = Vec::new();
        // SAFETY: a process snapshot is read with the documented first/next calls and closed once
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return Vec::new();
            };
            let mut e = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            if Process32FirstW(snap, &mut e).is_ok() {
                loop {
                    let len = e
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(e.szExeFile.len());
                    all.push((
                        e.th32ProcessID,
                        e.th32ParentProcessID,
                        String::from_utf16_lossy(&e.szExeFile[..len]).to_lowercase(),
                    ));
                    if Process32NextW(snap, &mut e).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
        }
        let mut out: Vec<u32> = all
            .iter()
            .filter(|(_, p, n)| *p == parent && n == "msedgewebview2.exe")
            .map(|(id, _, _)| *id)
            .collect();
        let mut i = 0;
        while i < out.len() && out.len() < 256 {
            let p = out[i];
            out.extend(
                all.iter()
                    .filter(|(id, pp, _)| *pp == p && !out.contains(id))
                    .map(|(id, _, _)| *id)
                    .collect::<Vec<_>>(),
            );
            i += 1;
        }
        out
    }

    // ---- the asynchronous activation, waited for on this thread ----
    #[implement(IActivateAudioInterfaceCompletionHandler)]
    struct Done(Arc<(Mutex<bool>, Condvar)>);
    impl IActivateAudioInterfaceCompletionHandler_Impl for Done_Impl {
        fn ActivateCompleted(
            &self,
            _op: windows::core::Ref<'_, IActivateAudioInterfaceAsyncOperation>,
        ) -> windows::core::Result<()> {
            let (m, cv) = &*self.0;
            if let Ok(mut d) = m.lock() {
                *d = true;
            }
            cv.notify_all();
            Ok(())
        }
    }

    /// The activation request as `ActivateAudioInterfaceAsync` wants it: a VT_BLOB variant over
    /// `params`, which stays the caller's own memory.
    ///
    /// The variant is [`std::mem::ManuallyDrop`] because `windows` 0.62 gives PROPVARIANT a Drop
    /// that calls PropVariantClear, and for VT_BLOB that hands pBlobData to CoTaskMemFree. Here
    /// pBlobData is the caller's stack, so a drop frees a stack address and Windows ends the
    /// process with 0xC0000374 (heap corruption) the moment activation returns — what 2.7 test 4
    /// and test 5 recorded in reroute.log. Nothing in it is allocated, so nothing needs clearing.
    fn loopback_variant(
        params: &mut AUDIOCLIENT_ACTIVATION_PARAMS,
    ) -> std::mem::ManuallyDrop<PROPVARIANT> {
        std::mem::ManuallyDrop::new(PROPVARIANT {
            Anonymous: PROPVARIANT_0 {
                Anonymous: std::mem::ManuallyDrop::new(PROPVARIANT_0_0 {
                    vt: VT_BLOB,
                    Anonymous: PROPVARIANT_0_0_0 {
                        blob: BLOB {
                            cbSize: std::mem::size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>() as u32,
                            pBlobData: (params as *mut AUDIOCLIENT_ACTIVATION_PARAMS).cast::<u8>(),
                        },
                    },
                    ..Default::default()
                }),
            },
        })
    }

    fn activate(pid: u32) -> Result<IAudioClient, String> {
        let mut params = AUDIOCLIENT_ACTIVATION_PARAMS {
            ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
            Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 {
                ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS {
                    TargetProcessId: pid,
                    ProcessLoopbackMode: PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE,
                },
            },
        };
        let var = loopback_variant(&mut params);
        let sync = Arc::new((Mutex::new(false), Condvar::new()));
        let handler: IActivateAudioInterfaceCompletionHandler = Done(sync.clone()).into();
        // SAFETY: `params` and `var` live until the activation has completed (waited for below),
        // and `var` is never cleared, so the stack blob it points at is never freed
        let op = unsafe { ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, &IAudioClient::IID, Some(&*var), &handler) }
            .map_err(|e| format!("Windows refused to capture WebView2's sound ({e}). It needs Windows 11, or an up-to-date Windows 10."))?;
        let (m, cv) = &*sync;
        let mut done = m.lock().map_err(|_| "broken lock".to_string())?;
        let mut waited = 0;
        while !*done && waited < ACTIVATE_WAITS {
            done = cv
                .wait_timeout(done, Duration::from_millis(100))
                .map_err(|_| "broken lock".to_string())?
                .0;
            waited += 1;
        }
        if !*done {
            return Err("Windows did not answer the request to capture WebView2's sound.".into());
        }
        drop(done);
        let mut hr = HRESULT(0);
        let mut unk = None;
        // SAFETY: the operation has completed; GetActivateResult hands back the interface once
        unsafe { op.GetActivateResult(&mut hr, &mut unk) }.map_err(|e| e.to_string())?;
        hr.ok()
            .map_err(|e| format!("Windows refused to capture WebView2's sound ({e})."))?;
        unk.ok_or("no audio client")?
            .cast::<IAudioClient>()
            .map_err(|e| e.to_string())
    }

    /// Mutes (or unmutes) the mixer sessions of these processes on the default output
    fn set_session_mute(pids: &[u32], mute: bool) {
        // SAFETY: COM calls on interfaces this function owns; all are released when dropped
        unsafe {
            let Ok(en) =
                CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
            else {
                return;
            };
            let Ok(dev) = en.GetDefaultAudioEndpoint(eRender, eConsole) else {
                return;
            };
            let Ok(mgr) = dev.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                return;
            };
            let Ok(list) = mgr.GetSessionEnumerator() else {
                return;
            };
            let n = list.GetCount().unwrap_or(0);
            for i in 0..n {
                let Ok(ctl) = list.GetSession(i) else {
                    continue;
                };
                let Ok(ctl2) = ctl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                let Ok(pid) = ctl2.GetProcessId() else {
                    continue;
                };
                if pids.contains(&pid) {
                    if let Ok(vol) = ctl.cast::<ISimpleAudioVolume>() {
                        let _ = vol.SetMute(mute, std::ptr::null());
                    }
                }
            }
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        /// Guards the 2.7 test 4/5 crash: the activation variant must never be cleared, because
        /// its blob is the caller's stack. Runs only on Windows, where this module is built.
        #[test]
        fn the_activation_variant_is_never_cleared() {
            assert!(
                std::mem::needs_drop::<PROPVARIANT>(),
                "windows' PROPVARIANT clears itself; the variant below must stay ManuallyDrop"
            );
            let mut params = AUDIOCLIENT_ACTIVATION_PARAMS {
                ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
                Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 {
                    ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS {
                        TargetProcessId: 1234,
                        ProcessLoopbackMode: PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE,
                    },
                },
            };
            let want = (&mut params as *mut AUDIOCLIENT_ACTIVATION_PARAMS).cast::<u8>();
            assert!(
                !std::mem::needs_drop::<std::mem::ManuallyDrop<PROPVARIANT>>(),
                "the variant must not run PropVariantClear"
            );
            {
                let var = loopback_variant(&mut params);
                // SAFETY: the variant was built as VT_BLOB just above
                unsafe {
                    let inner = &*var.Anonymous.Anonymous;
                    assert_eq!(inner.vt, VT_BLOB);
                    assert_eq!(
                        inner.Anonymous.blob.cbSize as usize,
                        std::mem::size_of::<AUDIOCLIENT_ACTIVATION_PARAMS>()
                    );
                    assert_eq!(
                        inner.Anonymous.blob.pBlobData, want,
                        "it points at `params`"
                    );
                }
            } // the variant goes out of scope here and frees nothing
            assert_eq!(
                unsafe { params.Anonymous.ProcessLoopbackParams.TargetProcessId },
                1234
            );
        }
    }

    fn capture(helium: u32, mute: bool) -> Result<(), String> {
        stage("find WebView2");
        let Some(&root) = webview_processes(helium).first() else {
            return Err("No WebView2 process of Helium was found yet. Play something on YouTube first, then try again.".into());
        };
        // Helium closing the helper's stdin (or Helium ending) is the signal to stop
        let stop = Arc::new(AtomicBool::new(false));
        let flag = stop.clone();
        std::thread::Builder::new()
            .name("reroute-stdin".into())
            .spawn(move || {
                let _ = std::io::copy(&mut std::io::stdin().lock(), &mut std::io::sink());
                flag.store(true, Ordering::SeqCst);
            })
            .map_err(|e| e.to_string())?;
        stage(&format!("activate (WebView2 {root})"));
        let client = activate(root)?;
        let block = CHANNELS * 2; // 16-bit
        let fmt = WAVEFORMATEX {
            wFormatTag: 1, // PCM
            nChannels: CHANNELS,
            nSamplesPerSec: RATE,
            nAvgBytesPerSec: RATE * u32::from(block),
            nBlockAlign: block,
            wBitsPerSample: 16,
            cbSize: 0,
        };
        stage("initialize");
        // SAFETY: the event handle is closed on every path below
        let event = unsafe { CreateEventW(None, false, false, PCWSTR::null()) }
            .map_err(|e| e.to_string())?;
        // SAFETY: `fmt` lives across the call
        let init = unsafe {
            client
                .Initialize(
                    AUDCLNT_SHAREMODE_SHARED,
                    AUDCLNT_STREAMFLAGS_LOOPBACK
                        | AUDCLNT_STREAMFLAGS_EVENTCALLBACK
                        | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,
                    200_000,
                    0,
                    &fmt,
                    None,
                )
                .and_then(|_| client.SetEventHandle(event))
                .and_then(|_| client.GetService::<IAudioCaptureClient>())
                .and_then(|c| client.Start().map(|_| c))
        };
        let cap = match init {
            Ok(c) => c,
            Err(e) => {
                // SAFETY: the handle from CreateEventW
                unsafe {
                    let _ = CloseHandle(event);
                }
                return Err(format!("Could not start capturing WebView2's sound ({e})."));
            }
        };
        stage("capturing");
        let mut out = std::io::BufWriter::with_capacity(OUT_BUFFER, std::io::stdout().lock());
        let mut waits = 0u32;
        let mut first = true;
        'run: while !stop.load(Ordering::Relaxed) {
            if mute && waits.is_multiple_of(MUTE_EVERY) {
                set_session_mute(&webview_processes(helium), true);
            }
            waits = waits.wrapping_add(1);
            // SAFETY: waiting on our own event handle
            if unsafe { WaitForSingleObject(event, WAIT_MS) } != WAIT_OBJECT_0 {
                continue;
            }
            loop {
                // SAFETY: the capture client hands out one packet at a time; each is released
                let size = unsafe { cap.GetNextPacketSize() }.unwrap_or(0);
                if size == 0 {
                    break;
                }
                let mut data = std::ptr::null_mut();
                let mut frames = 0u32;
                let mut flags = 0u32;
                // SAFETY: out-pointers to locals
                if unsafe { cap.GetBuffer(&mut data, &mut frames, &mut flags, None, None) }.is_err()
                {
                    break;
                }
                let len = frames as usize * usize::from(block);
                let wrote = if flags & SILENT != 0 || data.is_null() {
                    out.write_all(&vec![0u8; len])
                } else {
                    // SAFETY: GetBuffer gave `frames` frames of 16-bit stereo at `data`, valid
                    // until ReleaseBuffer below
                    out.write_all(unsafe { std::slice::from_raw_parts(data as *const u8, len) })
                };
                // SAFETY: releases the packet taken above
                let _ = unsafe { cap.ReleaseBuffer(frames) };
                if wrote.is_err() {
                    break 'run; // Helium has gone
                }
                if first {
                    stage("sound arriving");
                    first = false;
                }
            }
            if out.flush().is_err() {
                break;
            }
        }
        stage("stopping");
        // SAFETY: stopping our own client and closing our own handle
        unsafe {
            let _ = client.Stop();
            let _ = CloseHandle(event);
        }
        if mute {
            set_session_mute(&webview_processes(helium), false);
        }
        Ok(())
    }
}

#[cfg(all(test, unix))]
mod tests {
    //! The helper is stood in for by small shell scripts: the parts tested are the ones that keep
    //! Helium alive and honest when the helper misbehaves, which are the same on every system.
    use super::*;

    /// the statics are shared, so these tests run one at a time
    static ONE: Mutex<()> = Mutex::new(());

    fn sh(script: &str) -> Command {
        let mut c = Command::new("sh");
        c.arg("-c").arg(script);
        c
    }
    fn dir() -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-reroute-test-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&d);
        let _ = DIR.set(d.clone());
        DIR.get().cloned().unwrap_or(d)
    }
    fn until_stopped() {
        let t = Instant::now();
        // not through `status`, which would use up the loudness reading
        let alive = || {
            RUN.lock()
                .map(|r| r.as_ref().is_some_and(|r| r.alive.load(Ordering::SeqCst)))
                .unwrap_or(false)
        };
        while alive() && t.elapsed() < Duration::from_secs(10) {
            std::thread::sleep(POLL);
        }
    }

    #[test]
    fn a_helper_that_crashes_is_reported_and_this_process_carries_on() {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        let d = dir();
        // 4800 frames of sound (19 200 bytes, read in odd-sized pieces), then a native crash
        let script = "echo 'stage: capturing' >&2; head -c 19201 /dev/zero; kill -SEGV $$";
        start_with(sh(script), None, false).expect("starts");
        assert!(d.join(GUARD_FILE).exists(), "the guard is up while it runs");
        until_stopped();
        let s = status();
        assert_eq!(s["running"], false);
        assert_eq!(s["frames"], 4800, "{s}");
        let e = s["error"].as_str().unwrap_or("");
        assert!(e.contains("crashed, signal 11"), "{e}");
        assert!(e.contains("last step: capturing"), "{e}");
        assert!(
            !d.join(GUARD_FILE).exists(),
            "the guard is gone once it ended"
        );
        let log = std::fs::read_to_string(d.join(LOG_FILE)).unwrap_or_default();
        assert!(log.contains("helper: stage: capturing") && log.contains("helper ended"));
    }

    #[test]
    fn stop_closes_the_helpers_input_and_reports_nothing() {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        dir();
        start_with(sh("cat > /dev/null"), None, false).expect("starts");
        std::thread::sleep(Duration::from_millis(200));
        assert_eq!(status()["running"], true);
        let t = Instant::now();
        stop();
        assert!(t.elapsed() < STOP_WAIT, "it ended when its input closed");
        assert_eq!(status()["running"], false);
        assert_eq!(status()["error"], "");
    }

    #[test]
    fn a_helper_that_ignores_stop_is_killed() {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        dir();
        start_with(sh("trap '' TERM; exec sleep 60 < /dev/null"), None, false).expect("starts");
        std::thread::sleep(Duration::from_millis(200));
        let t = Instant::now();
        stop();
        assert!(t.elapsed() < STOP_WAIT + Duration::from_secs(2));
        assert_eq!(status()["running"], false);
    }

    #[test]
    fn the_unmute_helper_runs_only_after_a_bad_ending() {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        let d = dir();
        let mark = d.join("unmuted");
        let unmute = || sh(&format!("touch '{}'", mark.display()));
        let _ = std::fs::remove_file(&mark);
        start_with(
            sh("echo 'error: Windows refused' >&2; exit 1"),
            Some(unmute()),
            false,
        )
        .expect("starts");
        until_stopped();
        assert!(mark.exists(), "unmuted after exit code 1");
        let e = status()["error"].as_str().unwrap_or("").to_string();
        assert!(e.starts_with("Windows refused (exit code 1"), "{e}");
        let _ = std::fs::remove_file(&mark);
        start_with(sh("cat > /dev/null"), Some(unmute()), false).expect("starts");
        stop();
        assert!(!mark.exists(), "a clean stop unmutes by itself");
    }

    #[test]
    fn a_guard_left_behind_means_helium_closed_during_a_re_route() {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        let d = dir();
        std::fs::write(d.join(GUARD_FILE), "1").expect("write");
        CRASHED_LAST.store(false, Ordering::SeqCst);
        init(d.clone());
        assert_eq!(status()["crashedLast"], true);
        assert!(!d.join(GUARD_FILE).exists());
        // a new start that works clears it
        start_with(sh("cat > /dev/null"), None, false).expect("starts");
        assert_eq!(status()["crashedLast"], false);
        stop();
    }

    #[test]
    fn the_loudest_sound_is_reported_once() {
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        dir();
        // two samples of 16384 (half volume), then silence
        start_with(
            sh("printf '\\000\\100\\000\\100'; head -c 400 /dev/zero"),
            None,
            false,
        )
        .expect("starts");
        until_stopped();
        assert_eq!(status()["peak"], 0.5);
        assert_eq!(status()["peak"], 0.0, "read once");
    }

    #[test]
    fn exit_codes_are_named() {
        assert_eq!(describe(None), "it stopped answering and was closed");
        let ok = sh("exit 0").status().expect("runs");
        assert_eq!(describe(Some(ok)), "it ended by itself");
        let one = sh("exit 3").status().expect("runs");
        assert_eq!(describe(Some(one)), "exit code 3");
    }

    #[test]
    fn this_exe_is_not_a_helper_without_the_argument() {
        assert!(helper_main().is_none());
    }
}
