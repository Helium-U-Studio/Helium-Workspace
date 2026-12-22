//! Offline speech-to-text with whisper.cpp (crate `whisper-rs`; docs/SPEECH.md, decision 012).
//!
//! The page records or decodes sound, turns it into 16 kHz mono samples and sends them here;
//! nothing leaves the computer. The model is a file: the user's own (downloaded once, or picked)
//! in `<data>/speech/`, or one shipped beside the app. It is loaded for each job and dropped
//! straight after, so its ~250 MB of memory is only in use while words are being worked out.

use serde_json::{json, Value};
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

/// The model the app offers to download: English, 142 MiB, good accuracy on a laptop CPU.
pub const MODEL_FILE: &str = "ggml-base.en.bin";
/// Where whisper.cpp's own download script gets it (models/download-ggml-model.sh)
const MODEL_URL: &str =
    "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin";
/// SHA-1 published in whisper.cpp's models/README.md (commit c331e9c, 2026-12-11)
const MODEL_SHA1: &str = "137c40403d78fd54d454da0f9bd998f78703390c";
/// A model file must start with the ggml magic, 0x67676d6c, stored little-endian
const GGML_MAGIC: [u8; 4] = *b"lmgg";
const MODEL_MAX: u64 = 4 << 30;
/// Samples per second whisper.cpp expects
pub const RATE: usize = 16_000;
/// The longest sound worked on at once: 30 minutes
pub const MAX_SECONDS: usize = 30 * 60;
const MAX_THREADS: usize = 8;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
const READ_TIMEOUT: Duration = Duration::from_secs(60);
const PROGRESS_EVERY: u64 = 1 << 20;
/// Labels whisper writes for stretches with no words; they are not shown
const NOT_WORDS: &[&str] = &[
    "[BLANK_AUDIO]",
    "[ Silence ]",
    "[silence]",
    "(silence)",
    "[MUSIC]",
    "[Music]",
];

/// One job at a time; `cancel` stops a running transcription or download.
#[derive(Default)]
pub struct Stt {
    busy: AtomicBool,
    downloading: AtomicBool,
    cancel: Arc<AtomicBool>,
}

/// Clears a busy flag when the job ends, however it ends
struct Busy<'a>(&'a AtomicBool);
impl Drop for Busy<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}
fn claim<'a>(flag: &'a AtomicBool, what: &str) -> Result<Busy<'a>, String> {
    if flag.swap(true, Ordering::SeqCst) {
        return Err(format!("{what} is already running."));
    }
    Ok(Busy(flag))
}

pub fn dir(data: &Path) -> PathBuf {
    data.join("speech")
}

/// The model to use: the user's own first, then one shipped beside the app.
pub fn find_model(data: &Path, shipped: &[PathBuf]) -> Option<(PathBuf, bool)> {
    let own = fs::read_dir(dir(data))
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .find(|p| p.extension().is_some_and(|e| e == "bin") && is_model(p));
    if let Some(p) = own {
        return Some((p, false));
    }
    shipped
        .iter()
        .map(|d| d.join(MODEL_FILE))
        .find(|p| is_model(p))
        .map(|p| (p, true))
}

fn is_model(p: &Path) -> bool {
    let mut head = [0u8; 4];
    File::open(p)
        .and_then(|mut f| f.read_exact(&mut head))
        .is_ok()
        && head == GGML_MAGIC
}

/// Whether this processor can run the build: whisper.cpp is built for AVX2, FMA, F16C and BMI2
/// (Intel 2013+, AMD 2015+), the set ggml turns on when GGML_NATIVE is off
pub fn cpu_ok() -> bool {
    #[cfg(target_arch = "x86_64")]
    {
        std::arch::is_x86_feature_detected!("avx2")
            && std::arch::is_x86_feature_detected!("fma")
            && std::arch::is_x86_feature_detected!("f16c")
            && std::arch::is_x86_feature_detected!("bmi2")
    }
    #[cfg(not(target_arch = "x86_64"))]
    {
        true
    }
}

impl Stt {
    /// `{ model: { name, size, shipped } | null, cpuOk, busy, downloading, offer: { name, mb } }`
    pub fn status(&self, data: &Path, shipped: &[PathBuf]) -> Value {
        let model = find_model(data, shipped).map(|(p, shipped)| {
            json!({
                "name": p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
                "size": fs::metadata(&p).map(|m| m.len()).unwrap_or(0),
                "shipped": shipped,
            })
        });
        json!({
            "model": model, "cpuOk": cpu_ok(),
            "busy": self.busy.load(Ordering::SeqCst), "downloading": self.downloading.load(Ordering::SeqCst),
            "offer": { "name": MODEL_FILE, "mb": 142 },
        })
    }

    /// Stops a running transcription or download soon after.
    pub fn cancel(&self) {
        self.cancel.store(true, Ordering::SeqCst);
    }

    /// Turns `samples` (16 kHz mono, -1..1) into text. Empty when no words were heard.
    pub fn transcribe(&self, model: &Path, samples: &[f32]) -> Result<String, String> {
        if !cpu_ok() {
            return Err("This computer's processor is too old for offline speech-to-text (it needs AVX2: Intel from 2013 or AMD from 2015 on).".into());
        }
        if samples.is_empty() {
            return Ok(String::new());
        }
        if samples.len() > RATE * MAX_SECONDS {
            return Err("That is longer than 30 minutes. Split it into shorter parts.".into());
        }
        let _busy = claim(&self.busy, "Speech-to-text")?;
        // whisper.cpp's console output goes into the (silent) Rust log instead; safe to repeat
        whisper_rs::install_logging_hooks();
        self.cancel.store(false, Ordering::SeqCst);
        let english_only = model
            .file_name()
            .is_some_and(|n| n.to_string_lossy().contains(".en"));
        let ctx = WhisperContext::new_with_params(model, WhisperContextParameters::default())
            .map_err(|e| format!("The speech model could not be loaded ({e:?}). Get it again in Settings › Speech to text."))?;
        let mut st = ctx
            .create_state()
            .map_err(|e| format!("Speech-to-text could not start ({e:?})."))?;
        let mut p = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
        p.set_language(Some(if english_only { "en" } else { "auto" }));
        let threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(2)
            .clamp(1, MAX_THREADS);
        p.set_n_threads(threads as i32);
        p.set_print_progress(false);
        p.set_print_realtime(false);
        p.set_print_special(false);
        p.set_print_timestamps(false);
        p.set_suppress_blank(true);
        // whisper-rs 0.16's set_abort_callback_safe reads its boxed closure as the wrong type
        // (undefined behaviour: it sometimes stops at once) and never frees it, so the plain C
        // callback is used. SAFETY: `should_stop` only reads the AtomicBool behind `flag`, and
        // `self.cancel` keeps it alive for the whole of `full`, the only call that runs it.
        let flag = Arc::as_ptr(&self.cancel) as *mut std::ffi::c_void;
        unsafe {
            p.set_abort_callback(Some(should_stop));
            p.set_abort_callback_user_data(flag);
        }
        let ran = st.full(p, samples);
        if self.cancel.load(Ordering::SeqCst) {
            return Err("Stopped.".into());
        }
        ran.map_err(|e| format!("Speech-to-text failed ({e:?})."))?;
        let mut text = String::new();
        for seg in st.as_iter() {
            if let Ok(s) = seg.to_str_lossy() {
                text.push(' ');
                text.push_str(&s);
            }
        }
        drop(st);
        drop(ctx);
        give_back_memory();
        Ok(tidy(&text))
    }

    /// Downloads the English model from whisper.cpp's model page (needs internet, once) and
    /// checks it against the published SHA-1 before keeping it.
    pub fn download(&self, data: &Path, progress: impl Fn(u64, Option<u64>)) -> Result<(), String> {
        let _busy = claim(&self.downloading, "The download")?;
        self.cancel.store(false, Ordering::SeqCst);
        let (url, want) = model_source();
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .timeout_connect(Some(CONNECT_TIMEOUT))
            .timeout_per_read(Some(READ_TIMEOUT))
            .user_agent(concat!(
                "HeliumWorkspace/",
                env!("CARGO_PKG_VERSION"),
                " (offline speech-to-text model)"
            ))
            .build()
            .into();
        let mut resp = agent.get(&url).call().map_err(|e| match e {
            ureq::Error::StatusCode(c) => format!("The model page answered with an error ({c}). Try again later, or use a model file you have."),
            _ => "Could not reach the model page. Check the internet connection, or use a model file you have.".to_string(),
        })?;
        let total = resp
            .headers()
            .get("content-length")
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse::<u64>().ok());
        if total.is_some_and(|t| t > MODEL_MAX) {
            return Err("The model page sent something far bigger than the model.".into());
        }
        let folder = dir(data);
        fs::create_dir_all(&folder)
            .map_err(|e| format!("Could not make the speech folder: {e}"))?;
        let part = folder.join(format!("{MODEL_FILE}.part"));
        let mut r = resp.body_mut().with_config().limit(MODEL_MAX).reader();
        let done =
            fetch_into(&self.cancel, &mut r, &part, total, &progress, &want).and_then(|got| {
                fs::rename(&part, folder.join(MODEL_FILE))
                    .map_err(|e| format!("Could not save the model: {e}"))?;
                progress(got, total);
                Ok(())
            });
        if done.is_err() {
            let _ = fs::remove_file(&part);
        }
        done
    }
}

/// Streams the download into `part`, flushed to disk; it must match `want` (SHA-1, hex) and be a
/// model. Returns the number of bytes.
fn fetch_into(
    cancel: &AtomicBool,
    r: &mut impl Read,
    part: &Path,
    total: Option<u64>,
    progress: &impl Fn(u64, Option<u64>),
    want: &str,
) -> Result<u64, String> {
    let mut w = io::BufWriter::new(
        File::create(part).map_err(|e| format!("Could not save the model: {e}"))?,
    );
    let mut sha = aws_lc_rs::digest::Context::new(&aws_lc_rs::digest::SHA1_FOR_LEGACY_USE_ONLY);
    let mut buf = vec![0u8; 256 * 1024];
    let (mut got, mut shown) = (0u64, 0u64);
    loop {
        if cancel.load(Ordering::SeqCst) {
            return Err("Stopped.".into());
        }
        let n = r
            .read(&mut buf)
            .map_err(|_| "The download was cut off. Try again.".to_string())?;
        if n == 0 {
            break;
        }
        sha.update(&buf[..n]);
        w.write_all(&buf[..n])
            .map_err(|e| format!("Could not save the model: {e}"))?;
        got += n as u64;
        if got - shown >= PROGRESS_EVERY {
            shown = got;
            progress(got, total);
        }
    }
    w.into_inner()
        .map_err(|e| e.to_string())?
        .sync_all()
        .map_err(|e| e.to_string())?;
    let hex: String = sha
        .finish()
        .as_ref()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if hex != want {
        return Err("The downloaded model did not match the published checksum, so it was not kept. Try again later.".into());
    }
    if !is_model(part) {
        return Err("The download is not a speech model.".into());
    }
    Ok(got)
}

/// Hands freed memory back to the system after a job. whisper.cpp frees a few hundred MB of
/// buffers when the model is dropped; glibc on Linux keeps those pages for the process unless
/// asked (measured: +170 MB that stayed after one job). Windows' and macOS's allocators return
/// blocks this large by themselves, so nothing is needed there.
fn give_back_memory() {
    #[cfg(all(target_os = "linux", target_env = "gnu"))]
    {
        extern "C" {
            fn malloc_trim(pad: usize) -> i32;
        }
        // SAFETY: glibc's malloc_trim takes a byte count, touches only the allocator's own free
        // lists and is safe to call from any thread at any time
        unsafe {
            malloc_trim(0);
        }
    }
}

/// whisper.cpp asks this between steps whether to stop; `data` is the running job's AtomicBool.
unsafe extern "C" fn should_stop(data: *mut std::ffi::c_void) -> bool {
    // SAFETY: `data` is `Arc::as_ptr` of `Stt::cancel`, alive for the call (see `transcribe`)
    unsafe { (*(data as *const AtomicBool)).load(Ordering::SeqCst) }
}

/// The address and checksum; scripted tests use the stand-in server and its checksum.
fn model_source() -> (String, String) {
    #[cfg(feature = "e2e")]
    if let (Ok(base), Ok(sha)) = (
        std::env::var("CAL_TEST_ONLINE_BASE"),
        std::env::var("CAL_TEST_STT_SHA1"),
    ) {
        return (format!("{base}/speech-model.bin"), sha);
    }
    (MODEL_URL.to_string(), MODEL_SHA1.to_string())
}

/// Copies a model file the user has into the speech folder, replacing any model there.
pub fn import(data: &Path, src: &Path) -> Result<String, String> {
    let meta = fs::metadata(src).map_err(|e| format!("Could not read it: {e}"))?;
    if meta.len() > MODEL_MAX {
        return Err("That file is far bigger than a speech model.".into());
    }
    if !is_model(src) {
        return Err("That is not a whisper.cpp speech model (a ggml .bin file).".into());
    }
    let name = src
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .filter(|n| n.ends_with(".bin"))
        .unwrap_or_else(|| MODEL_FILE.to_string());
    let folder = dir(data);
    fs::create_dir_all(&folder).map_err(|e| format!("Could not make the speech folder: {e}"))?;
    let part = folder.join(format!("{name}.part"));
    let copied = fs::copy(src, &part).map_err(|e| format!("Could not copy it: {e}"));
    if let Err(e) = copied {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    remove(data);
    fs::rename(&part, folder.join(&name)).map_err(|e| format!("Could not keep it: {e}"))?;
    Ok(name)
}

/// Deletes the user's own models (a model shipped with the app stays).
pub fn remove(data: &Path) {
    for e in fs::read_dir(dir(data)).into_iter().flatten().flatten() {
        if e.path().extension().is_some_and(|x| x == "bin") {
            let _ = fs::remove_file(e.path());
        }
    }
}

/// Little-endian 32-bit floats from the page into samples, refusing anything not a whole number
/// of them, non-finite values, or more than 30 minutes.
pub fn samples_from_bytes(bytes: &[u8]) -> Result<Vec<f32>, String> {
    if !bytes.len().is_multiple_of(4) {
        return Err("The sound arrived broken.".into());
    }
    if bytes.len() / 4 > RATE * MAX_SECONDS {
        return Err("That is longer than 30 minutes. Split it into shorter parts.".into());
    }
    Ok(bytes
        .chunks_exact(4)
        .map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]]))
        .map(|x| {
            if x.is_finite() {
                x.clamp(-1.0, 1.0)
            } else {
                0.0
            }
        })
        .collect())
}

/// Joins whisper's pieces into plain text: single spaces, no labels for silence or music.
fn tidy(raw: &str) -> String {
    let mut s = raw.to_string();
    for w in NOT_WORDS {
        s = s.replace(w, " ");
    }
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tidy_drops_silence_labels_and_spaces() {
        assert_eq!(
            tidy("  Hello there.  [BLANK_AUDIO]  How are you? "),
            "Hello there. How are you?"
        );
        assert_eq!(tidy("[BLANK_AUDIO]"), "");
    }

    #[test]
    fn a_download_that_does_not_match_the_checksum_is_refused() {
        let t = std::env::temp_dir().join(format!("hw-stt-dl-{}", std::process::id()));
        fs::create_dir_all(&t).expect("dir");
        let part = t.join("m.part");
        let mut body = GGML_MAGIC.to_vec();
        body.extend_from_slice(&[7u8; 5000]);
        let no = AtomicBool::new(false);
        let r = fetch_into(
            &no,
            &mut body.as_slice(),
            &part,
            None,
            &|_, _| {},
            "0000000000000000000000000000000000000000",
        );
        assert!(r.unwrap_err().contains("did not match"));
        let mut sha = aws_lc_rs::digest::Context::new(&aws_lc_rs::digest::SHA1_FOR_LEGACY_USE_ONLY);
        sha.update(&body);
        let hex: String = sha
            .finish()
            .as_ref()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        assert_eq!(
            fetch_into(&no, &mut body.as_slice(), &part, None, &|_, _| {}, &hex),
            Ok(body.len() as u64)
        );
        let stop = AtomicBool::new(true);
        assert_eq!(
            fetch_into(&stop, &mut body.as_slice(), &part, None, &|_, _| {}, &hex),
            Err("Stopped.".to_string())
        );
        let _ = fs::remove_dir_all(&t);
    }

    #[test]
    fn samples_are_checked() {
        let one: Vec<u8> = [0.5f32, f32::NAN, 3.0, -2.0]
            .iter()
            .flat_map(|x| x.to_le_bytes())
            .collect();
        assert_eq!(
            samples_from_bytes(&one).expect("ok"),
            vec![0.5, 0.0, 1.0, -1.0]
        );
        assert!(samples_from_bytes(&[0, 0, 0]).is_err());
    }

    #[test]
    fn models_are_found_imported_and_removed() {
        let t = std::env::temp_dir().join(format!("hw-stt-{}", std::process::id()));
        let _ = fs::remove_dir_all(&t);
        fs::create_dir_all(t.join("ship")).expect("dir");
        let fake = t.join("not a model.bin");
        fs::write(&fake, b"hello").expect("w");
        assert!(import(&t, &fake).is_err());
        let mut m = GGML_MAGIC.to_vec();
        m.extend_from_slice(&[0u8; 64]);
        fs::write(t.join("ship").join(MODEL_FILE), &m).expect("w");
        let shipped = [t.join("ship")];
        assert_eq!(
            find_model(&t, &shipped).map(|(_, s)| s),
            Some(true),
            "the shipped one when the user has none"
        );
        let mine = t.join("ggml-small.en.bin");
        fs::write(&mine, &m).expect("w");
        assert_eq!(import(&t, &mine).expect("import"), "ggml-small.en.bin");
        let (p, shipped_one) = find_model(&t, &shipped).expect("found");
        assert!(
            !shipped_one && p.ends_with("ggml-small.en.bin"),
            "the user's own comes first"
        );
        remove(&t);
        assert_eq!(find_model(&t, &shipped).map(|(_, s)| s), Some(true));
        let _ = fs::remove_dir_all(&t);
    }

    /// whisper.cpp's own test model (random weights) runs the whole pipeline; set
    /// CAL_TEST_STT_MODEL to its path. Words cannot be checked without the real model.
    #[test]
    fn a_test_model_runs_end_to_end() {
        let Ok(path) = std::env::var("CAL_TEST_STT_MODEL") else {
            return;
        };
        let s = Stt::default();
        let tone: Vec<f32> = (0..RATE * 2)
            .map(|i| (i as f32 * 0.05).sin() * 0.1)
            .collect();
        let text = s.transcribe(Path::new(&path), &tone).expect("runs");
        assert!(text.len() < 2000);
        assert!(!s.busy.load(Ordering::SeqCst), "the busy flag is cleared");
        assert!(s
            .transcribe(Path::new("/no/such/model.bin"), &tone)
            .is_err());
    }

    /// Stop interrupts a running job (whisper-rs's own abort callback could not be trusted)
    #[test]
    fn stop_interrupts_a_running_job() {
        let Ok(path) = std::env::var("CAL_TEST_STT_MODEL") else {
            return;
        };
        let s = Arc::new(Stt::default());
        let long: Vec<f32> = (0..RATE * 60)
            .map(|i| (i as f32 * 0.05).sin() * 0.1)
            .collect();
        let stopper = Arc::clone(&s);
        let t = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(400));
            stopper.cancel();
        });
        let started = std::time::Instant::now();
        assert_eq!(
            s.transcribe(Path::new(&path), &long),
            Err("Stopped.".to_string())
        );
        assert!(
            started.elapsed() < Duration::from_secs(20),
            "stopped soon after"
        );
        t.join().expect("join");
        assert!(!s.busy.load(Ordering::SeqCst));
    }
}
