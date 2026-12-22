//! The music player: runs on its own thread, owns the sound device, and plays either a
//! generated station (see synth.rs) or the user's own songs. The page talks to it through
//! commands; it reports back with "music-state" and "music-error" events.
//! When nothing is playing, the sound device is closed so it costs nothing.

use crate::synth::{Station, STATIONS};
use rodio::{
    ChannelCount, Decoder, DeviceSinkBuilder, MixerDeviceSink, Player, SampleRate, Source,
};
use serde_json::{json, Value};
use std::{
    io::BufReader,
    num::NonZero,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter};

/// What the music thread is doing right now and since when (read by the hang watchdog in main.rs)
/// How many state updates the music engine has sent to the page (for the freeze watchdog)
pub static EVENTS_SENT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
pub static BUSY: std::sync::Mutex<Option<(Instant, &'static str)>> = std::sync::Mutex::new(None);
fn busy(what: Option<&'static str>) {
    if let Ok(mut b) = BUSY.lock() {
        *b = what.map(|w| (Instant::now(), w));
    }
}

/// On Windows, make this thread a multi-threaded COM thread before the audio library touches COM.
/// Otherwise the library makes it a single-threaded ("GUI") COM thread, which Windows expects to
/// keep handling window messages; this thread waits on commands instead, so Windows ends up
/// waiting on it, which froze the app's window after the player had been used.
#[cfg(target_os = "windows")]
fn com_multithreaded() {
    #[link(name = "ole32")]
    extern "system" {
        fn CoInitializeEx(reserved: *mut core::ffi::c_void, coinit: u32) -> i32;
    }
    const COINIT_MULTITHREADED: u32 = 0;
    unsafe { CoInitializeEx(std::ptr::null_mut(), COINIT_MULTITHREADED) };
}

/// How long the sound device stays open after the music stops, so pausing and playing again
/// doesn't close and reopen it every time
const KEEP_DEVICE_OPEN: Duration = Duration::from_secs(20);

pub enum Cmd {
    Play(String),
    PlayTracks(Vec<String>, usize),
    SetTracks(Vec<String>),
    Next,
    Prev,
    Toggle(Option<String>),
    Stop,
    Volume(f32),
    State(mpsc::Sender<Value>),
    Debug(mpsc::Sender<Value>),
    /// start (true) or stop (false) the alarm chime; it plays over any music
    Alarm(bool),
    /// play through the sound output with this name (None: the system's default)
    Output(Option<String>),
}

impl Cmd {
    fn name(&self) -> &'static str {
        match self {
            Cmd::Play(_) => "play station",
            Cmd::PlayTracks(..) => "play song",
            Cmd::SetTracks(_) => "update song list",
            Cmd::Next => "next song",
            Cmd::Prev => "previous song",
            Cmd::Toggle(_) => "play/pause",
            Cmd::Stop => "stop",
            Cmd::Volume(_) => "volume",
            Cmd::State(_) => "report state",
            Cmd::Debug(_) => "report debug",
            Cmd::Alarm(_) => "alarm",
            Cmd::Output(_) => "sound output",
        }
    }
}

#[derive(Clone)]
pub struct Music(mpsc::Sender<Cmd>);
impl Music {
    pub fn send(&self, c: Cmd) {
        let _ = self.0.send(c);
    }
    pub fn ask(&self, make: impl FnOnce(mpsc::Sender<Value>) -> Cmd) -> Value {
        let (tx, rx) = mpsc::channel();
        self.send(make(tx));
        rx.recv_timeout(Duration::from_secs(2))
            .unwrap_or(Value::Null)
    }
}

/// A station as an endless stereo sound source
struct StationSource {
    st: Station,
    right: Option<f32>,
    stop: Arc<AtomicBool>,
    fading: bool,
    sr: u32,
}
impl Iterator for StationSource {
    type Item = f32;
    #[inline]
    fn next(&mut self) -> Option<f32> {
        if let Some(r) = self.right.take() {
            return Some(r);
        }
        if !self.fading && self.stop.load(Ordering::Relaxed) {
            self.st.fade_out(0.6);
            self.fading = true;
        }
        if self.fading && self.st.finished() {
            return None;
        }
        let (l, r) = self.st.frame();
        self.right = Some(r);
        Some(l)
    }
}
impl Source for StationSource {
    fn current_span_len(&self) -> Option<usize> {
        None
    }
    fn channels(&self) -> ChannelCount {
        const STEREO: ChannelCount = NonZero::<u16>::MIN.saturating_add(1);
        STEREO
    }
    fn sample_rate(&self) -> SampleRate {
        // the mixer never reports 0 Hz; 48 kHz stands in if a driver ever did
        NonZero::new(self.sr).unwrap_or(NonZero::<u32>::MIN.saturating_add(47_999))
    }
    fn total_duration(&self) -> Option<Duration> {
        None
    }
}

struct Live {
    player: Player,
    stop: Arc<AtomicBool>,
}

#[derive(PartialEq)]
enum Mode {
    Idle,
    Station(String),
    File { paused: bool },
}

struct Engine {
    app: AppHandle,
    music_dir: PathBuf,
    sink: Option<MixerDeviceSink>,
    stations: Vec<Live>, // includes ones still fading out
    file: Option<Player>,
    tracks: Vec<String>,
    index: usize,
    mode: Mode,
    last_station: String,
    last_was_file: bool,
    volume: f32,
    idle_since: Option<Instant>,
    seed: u64,
    alarm: Option<Live>,
    /// the sound output chosen in Settings; when it is missing (unplugged) the default is used
    output: Option<String>,
}

/// The names of the sound outputs on this computer, as Settings lists them.
pub fn output_names() -> Vec<String> {
    use rodio::cpal::traits::{DeviceTrait, HostTrait};
    let Ok(devices) = rodio::cpal::default_host().output_devices() else {
        return Vec::new();
    };
    let mut names: Vec<String> = devices
        .filter_map(|d| d.description().ok().map(|x| x.name().to_string()))
        .filter(|n| !n.is_empty())
        .collect();
    names.dedup();
    names
}

fn output_device(name: &str) -> Option<rodio::cpal::Device> {
    use rodio::cpal::traits::{DeviceTrait, HostTrait};
    rodio::cpal::default_host()
        .output_devices()
        .ok()?
        .find(|d| d.description().ok().is_some_and(|x| x.name() == name))
}

pub fn track_name(id: &str) -> String {
    let stem = std::path::Path::new(id)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(id);
    match stem.split_once('-') {
        Some((num, rest)) if num.len() == 13 && num.bytes().all(|b| b.is_ascii_digit()) => {
            rest.to_string()
        }
        _ => stem.to_string(),
    }
}

impl Engine {
    fn sink(&mut self) -> Result<&MixerDeviceSink, String> {
        if self.sink.is_none() {
            let mut s = match self.output.as_deref().and_then(output_device) {
                Some(dev) => DeviceSinkBuilder::from_device(dev)
                    .and_then(|b| b.open_sink_or_fallback())
                    .or_else(|_| DeviceSinkBuilder::open_default_sink()),
                None => DeviceSinkBuilder::open_default_sink(),
            }
            .map_err(|e| format!("No sound output available ({e})"))?;
            s.log_on_drop(false);
            self.sink = Some(s);
        }
        self.idle_since = None;
        self.sink
            .as_ref()
            .ok_or_else(|| "No sound output available".to_string())
    }

    fn state(&self) -> Value {
        match &self.mode {
            Mode::Idle => {
                let (kind, id, name) = if self.last_was_file && !self.tracks.is_empty() {
                    let id = &self.tracks[self.index.min(self.tracks.len() - 1)];
                    ("file", id.clone(), track_name(id))
                } else {
                    let name = STATIONS
                        .iter()
                        .find(|s| s.0 == self.last_station)
                        .map(|s| s.1)
                        .unwrap_or("");
                    ("station", self.last_station.clone(), name.to_string())
                };
                json!({ "playing": false, "kind": kind, "id": id, "name": name })
            }
            Mode::Station(id) => {
                let name = STATIONS
                    .iter()
                    .find(|s| s.0 == id)
                    .map(|s| s.1)
                    .unwrap_or("");
                json!({ "playing": true, "kind": "station", "id": id, "name": name })
            }
            Mode::File { paused } => {
                let id = self.tracks.get(self.index).cloned().unwrap_or_default();
                json!({ "playing": !paused, "kind": "file", "id": id, "name": track_name(&id) })
            }
        }
    }
    fn emit(&self) {
        EVENTS_SENT.fetch_add(1, Ordering::Relaxed);
        let _ = self.app.emit("music-state", self.state());
    }
    fn error(&self, msg: &str) {
        let _ = self.app.emit("music-error", msg);
    }

    fn stop_all(&mut self) {
        for l in &self.stations {
            l.stop.store(true, Ordering::Relaxed); // fades out, then ends by itself
        }
        if let Some(p) = self.file.take() {
            p.stop();
        }
        self.mode = Mode::Idle;
    }

    fn play_station(&mut self, id: &str) {
        if !STATIONS.iter().any(|s| s.0 == id) {
            return;
        }
        self.stop_all();
        let volume = self.volume;
        self.seed = self.seed.wrapping_add(0x9E37_79B9);
        let seed = self.seed;
        let sink = match self.sink() {
            Ok(s) => s,
            Err(e) => return self.error(&e),
        };
        let sr = sink.mixer_sample_rate();
        let Some(st) = Station::new(id, sr, seed) else {
            return;
        };
        let player = Player::connect_new(sink.mixer());
        player.set_volume(volume);
        let stop = Arc::new(AtomicBool::new(false));
        player.append(StationSource {
            st,
            right: None,
            stop: stop.clone(),
            fading: false,
            sr,
        });
        self.stations.push(Live { player, stop });
        self.mode = Mode::Station(id.to_string());
        self.last_station = id.to_string();
        self.last_was_file = false;
        self.emit();
    }

    fn start_track(&mut self, i: isize) {
        if self.tracks.is_empty() {
            self.stop_all();
            return self.emit();
        }
        let n = self.tracks.len() as isize;
        self.index = (((i % n) + n) % n) as usize;
        let id = self.tracks[self.index].clone();
        if let Some(p) = self.file.take() {
            p.stop();
        }
        let path = self.music_dir.join(&id);
        let decoded = crate::lockfiles::Reader::open(&path)
            .map_err(|e| e.to_string())
            .and_then(|f| Decoder::new(BufReader::new(f)).map_err(|e| e.to_string()));
        let src = match decoded {
            Ok(d) => d,
            Err(_) => {
                self.mode = Mode::Idle;
                self.emit();
                return self.error("Could not play that file. It may be damaged or in a format that isn’t supported.");
            }
        };
        let volume = self.volume;
        let sink = match self.sink() {
            Ok(s) => s,
            Err(e) => return self.error(&e),
        };
        let player = Player::connect_new(sink.mixer());
        player.set_volume(volume);
        player.append(src);
        self.file = Some(player);
        self.mode = Mode::File { paused: false };
        self.last_was_file = true;
        self.emit();
    }

    fn toggle(&mut self, fallback: Option<String>) {
        match &mut self.mode {
            Mode::File { paused } => {
                if let Some(p) = &self.file {
                    if *paused {
                        p.play()
                    } else {
                        p.pause()
                    }
                }
                *paused = !*paused;
                self.emit();
            }
            Mode::Station(_) => {
                self.stop_all();
                self.emit();
            }
            Mode::Idle => {
                if self.last_was_file && !self.tracks.is_empty() {
                    self.start_track(self.index as isize);
                } else {
                    let id = fallback
                        .filter(|f| STATIONS.iter().any(|s| s.0 == f))
                        .unwrap_or_else(|| self.last_station.clone());
                    self.play_station(&id);
                }
            }
        }
    }

    fn handle(&mut self, cmd: Cmd) {
        match cmd {
            Cmd::Output(name) => {
                if name == self.output {
                    return;
                }
                // reopen the output on the new device and carry on with what was playing
                let resume = match &self.mode {
                    Mode::Station(id) => Some(Ok(id.clone())),
                    Mode::File { paused: false } => Some(Err(self.index)),
                    _ => None,
                };
                self.stop_all();
                self.alarm = None;
                self.output = name;
                self.sink = None;
                match resume {
                    Some(Ok(id)) => self.play_station(&id),
                    Some(Err(i)) => self.start_track(i as isize),
                    None => {}
                }
            }
            Cmd::Play(id) => self.play_station(&id),
            Cmd::PlayTracks(ids, i) => {
                self.stop_all();
                self.tracks = ids;
                self.start_track(i as isize);
            }
            Cmd::SetTracks(ids) => {
                let cur = self.tracks.get(self.index).cloned();
                let playing_removed = matches!(self.mode, Mode::File { .. })
                    && cur.as_ref().is_some_and(|c| !ids.contains(c));
                self.tracks = ids;
                self.index = cur
                    .and_then(|c| self.tracks.iter().position(|t| *t == c))
                    .unwrap_or(0);
                if playing_removed {
                    self.stop_all();
                    self.emit();
                }
            }
            Cmd::Next => {
                if matches!(self.mode, Mode::File { .. }) {
                    self.start_track(self.index as isize + 1);
                }
            }
            Cmd::Prev => {
                if matches!(self.mode, Mode::File { .. }) {
                    self.start_track(self.index as isize - 1);
                }
            }
            Cmd::Toggle(fallback) => self.toggle(fallback),
            Cmd::Stop => {
                self.stop_all();
                self.emit();
            }
            Cmd::Volume(v) => {
                self.volume = v.clamp(0.0, 1.0);
                for l in &self.stations {
                    l.player.set_volume(self.volume);
                }
                if let Some(p) = &self.file {
                    p.set_volume(self.volume);
                }
            }
            Cmd::Alarm(on) => {
                if on && self.alarm.is_none() {
                    let seed = self.seed;
                    let sink = match self.sink() {
                        Ok(s) => s,
                        Err(e) => return self.error(&e),
                    };
                    let sr = sink.mixer_sample_rate();
                    if let Some(st) = Station::new("alarm", sr, seed) {
                        let player = Player::connect_new(sink.mixer());
                        player.set_volume(0.9); // loud enough to hear whatever the music volume is
                        let stop = Arc::new(AtomicBool::new(false));
                        player.append(StationSource {
                            st,
                            right: None,
                            stop: stop.clone(),
                            fading: false,
                            sr,
                        });
                        self.alarm = Some(Live { player, stop });
                    }
                } else if !on {
                    if let Some(a) = self.alarm.take() {
                        a.player.stop();
                    }
                }
            }
            Cmd::State(tx) => {
                let _ = tx.send(self.state());
            }
            Cmd::Debug(tx) => {
                let live = self
                    .stations
                    .iter()
                    .filter(|l| !l.stop.load(Ordering::Relaxed))
                    .count();
                let position = self.file.as_ref().map(|p| p.get_pos().as_secs_f64());
                let _ = tx.send(json!({
                    "device": if self.sink.is_some() { "open" } else { "closed" },
                    "live": live,
                    "fading": self.stations.len() - live,
                    "current": match &self.mode { Mode::Idle => Value::Null, Mode::Station(id) => json!(id), Mode::File { .. } => json!("file") },
                    "position": position,
                }));
            }
        }
    }

    fn tick(&mut self) {
        self.stations.retain(|l| !l.player.empty());
        if let Mode::File { paused: false } = self.mode {
            if self.file.as_ref().is_some_and(|p| p.empty()) {
                self.start_track(self.index as isize + 1); // song finished: next one
            }
        }
        let silent = self.mode == Mode::Idle
            && self.stations.is_empty()
            && self.file.is_none()
            && self.alarm.is_none();
        if silent && self.sink.is_some() {
            match self.idle_since {
                None => self.idle_since = Some(Instant::now()),
                Some(t) if t.elapsed() > KEEP_DEVICE_OPEN => {
                    self.sink = None; // closes the sound device
                    self.idle_since = None;
                }
                _ => {}
            }
        }
    }
}

trait MixerRate {
    fn mixer_sample_rate(&self) -> u32;
}
impl MixerRate for MixerDeviceSink {
    fn mixer_sample_rate(&self) -> u32 {
        self.config().sample_rate().get()
    }
}

/// Starts the music thread. Fails only if the system cannot create a thread.
pub fn start(app: AppHandle, music_dir: PathBuf) -> std::io::Result<Music> {
    let (tx, rx) = mpsc::channel::<Cmd>();
    thread::Builder::new().name("music".into()).spawn(move || {
        #[cfg(target_os = "windows")]
        com_multithreaded();
        let mut e = Engine {
            app,
            music_dir,
            sink: None,
            output: None,
            stations: Vec::new(),
            file: None,
            tracks: Vec::new(),
            index: 0,
            mode: Mode::Idle,
            last_station: "lofi".into(),
            last_was_file: false,
            volume: 0.6,
            idle_since: None,
            alarm: None,
            seed: std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos() as u64)
                .unwrap_or(1),
        };
        loop {
            match rx.recv_timeout(Duration::from_millis(150)) {
                Ok(cmd) => {
                    busy(Some(cmd.name()));
                    e.handle(cmd);
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
            }
            busy(Some("housekeeping"));
            e.tick();
            busy(None);
        }
    })?;
    Ok(Music(tx))
}
