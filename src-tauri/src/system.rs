//! Switches of the computer itself (3.4): Wi-Fi, Bluetooth, sound for the whole computer and for
//! each program, the microphone, brightness, keep awake, battery. Shown in the Control Centre and
//! in Widgets. Decision 055.
//!
//! What a system does not let a program do is absent (`null`), and the page leaves it out. Nothing
//! is polled here: every call reads or sets once and lets go of what it used. The two things that
//! last are `Kept`: the "keep awake" request, and which radios airplane mode turned off.
//! All calls block (some take tens of milliseconds) and belong on a blocking thread.

use serde_json::{json, Value};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// What outlives a call. Dropped with the app, which ends "keep awake".
#[derive(Default)]
pub struct Kept {
    awake: Mutex<Option<awake::Awake>>,
    /// while Helium's airplane mode is on: the radios it turned off, to turn on again
    plane: Mutex<Option<Vec<Radio>>>,
    #[cfg(feature = "e2e")]
    fake: Mutex<Option<Value>>,
    /// a monitor answers over its cable slowly, so it is asked once a minute
    bright: Mutex<Option<(Instant, Option<u32>)>>,
    /// processor time at the last look: idle, all
    cpu: Mutex<Option<(u64, u64)>>,
}

const BRIGHT_EVERY: Duration = Duration::from_secs(60);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Radio {
    Wifi,
    Bluetooth,
}
impl Radio {
    const ALL: [Radio; 2] = [Radio::Wifi, Radio::Bluetooth];
    fn key(self) -> &'static str {
        match self {
            Radio::Wifi => "wifi",
            Radio::Bluetooth => "bluetooth",
        }
    }
}

fn guard<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    // a panic elsewhere while holding the lock leaves plain data; carry on with it
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// A percentage from the page, kept within 0 to 100
fn percent(v: &Value) -> Result<u32, String> {
    v.as_f64()
        .filter(|x| x.is_finite())
        .map(|x| x.round().clamp(0.0, 100.0) as u32)
        .ok_or_else(|| "A number was expected.".to_string())
}
fn on_off(v: &Value) -> Result<bool, String> {
    v.as_bool()
        .ok_or_else(|| "On or off was expected.".to_string())
}

/// How busy the processor was between two looks at (idle, all) time, in percent
fn busy(was: (u64, u64), now: (u64, u64)) -> Option<u32> {
    let all = now.1.checked_sub(was.1).filter(|a| *a > 0)?;
    let idle = now.0.checked_sub(was.0)?.min(all);
    Some((100 - idle * 100 / all) as u32)
}

impl Kept {
    /// Everything but the programs: `{ wifi: { on, name } | null, bluetooth: { on } | null, sound:
    /// { volume, mute, device } | null, mic: { mute } | null, brightness | null, battery:
    /// { percent, charging } | null, awake | null, airplane | null, dark | null, lock, screenOff }`
    pub fn status(&self) -> Value {
        #[cfg(feature = "e2e")]
        if let Some(v) = self.fake() {
            return v;
        }
        let mut v = imp::status();
        v["brightness"] = json!(self.brightness());
        v["usage"] = self.usage();
        v["awake"] = if awake::CAN {
            json!(guard(&self.awake).is_some())
        } else {
            Value::Null
        };
        let radios = !v["wifi"].is_null() || !v["bluetooth"].is_null();
        // a radio turned on by hand since then ends airplane mode
        let on = |r: Radio| v[r.key()]["on"] == true;
        if radios && Radio::ALL.into_iter().any(on) {
            guard(&self.plane).take();
        }
        v["airplane"] = if radios {
            json!(guard(&self.plane).is_some())
        } else {
            Value::Null
        };
        v
    }

    fn brightness(&self) -> Option<u32> {
        let mut g = guard(&self.bright);
        match *g {
            Some((at, b)) if at.elapsed() < BRIGHT_EVERY => b,
            _ => {
                let b = imp::brightness();
                *g = Some((Instant::now(), b));
                b
            }
        }
    }
    /// `{ cpu, memory, disk }` in percent, or null; the processor needs two looks
    fn usage(&self) -> Value {
        let Some((times, memory, disk)) = imp::usage() else {
            return Value::Null;
        };
        let was = guard(&self.cpu).replace(times);
        json!({ "cpu": was.and_then(|w| busy(w, times)), "memory": memory, "disk": disk })
    }

    /// Programs making sound: `[{ id, name, volume, mute }]`, or null where this is not possible
    pub fn apps(&self) -> Value {
        #[cfg(feature = "e2e")]
        if let Some(v) = self.fake() {
            return v["apps"].clone();
        }
        imp::apps()
    }

    /// Changes one thing. `what` is a key of `status`, or `app` with `{ id, volume? , mute? }`.
    pub fn set(&self, what: &str, v: &Value) -> Result<(), String> {
        #[cfg(feature = "e2e")]
        if self.fake().is_some() {
            return self.set_fake(what, v);
        }
        match what {
            "wifi" => imp::set_radio(Radio::Wifi, on_off(v)?),
            "bluetooth" => imp::set_radio(Radio::Bluetooth, on_off(v)?),
            "airplane" => self.airplane(on_off(v)?),
            "volume" => imp::set_volume(percent(v)?),
            "mute" => imp::set_mute(on_off(v)?),
            "mic" => imp::set_mic_mute(on_off(v)?),
            "brightness" => {
                let p = percent(v)?;
                imp::set_brightness(p)?;
                *guard(&self.bright) = Some((Instant::now(), Some(p)));
                Ok(())
            }
            "dark" => imp::set_dark(on_off(v)?),
            "awake" => {
                let on = on_off(v)?;
                let mut g = guard(&self.awake);
                match (on, g.is_some()) {
                    (true, false) => *g = Some(awake::Awake::start()?),
                    (false, _) => *g = None,
                    _ => {}
                }
                Ok(())
            }
            "app" => {
                let id = v["id"].as_str().ok_or("Which program?")?;
                let volume = v.get("volume").map(percent).transpose()?;
                let mute = v.get("mute").map(on_off).transpose()?;
                imp::set_app(id, volume, mute)
            }
            "lock" => imp::lock_screen(),
            "screenOff" => imp::screen_off(),
            _ => Err("This is not something Helium can change.".into()),
        }
    }

    /// No system lets a program press its own airplane switch, so this turns the radios off and
    /// remembers which were on.
    fn airplane(&self, on: bool) -> Result<(), String> {
        let mut g = guard(&self.plane);
        if on {
            let now = imp::status();
            let were: Vec<Radio> = Radio::ALL
                .into_iter()
                .filter(|r| now[r.key()]["on"] == true)
                .collect();
            for r in &were {
                imp::set_radio(*r, false)?;
            }
            *g = Some(were);
            return Ok(());
        }
        for r in g.take().unwrap_or_default() {
            imp::set_radio(r, true)?;
        }
        Ok(())
    }

    // -------- a stand-in for scripted tests: they must not change the computer they run on

    #[cfg(feature = "e2e")]
    fn fake(&self) -> Option<Value> {
        std::env::var_os("CAL_TEST_SYSTEM")?;
        Some(
            guard(&self.fake)
                .get_or_insert_with(|| {
                    json!({
                        "wifi": { "on": true, "name": "Test network" }, "bluetooth": { "on": false },
                        "sound": { "volume": 40, "mute": false, "device": "Speakers" },
                        "mic": { "mute": false }, "brightness": 70,
                        "usage": { "cpu": 12, "memory": 48, "disk": 63 },
                        "battery": { "percent": 81, "charging": true }, "awake": false,
                        "airplane": false, "dark": true, "lock": true, "screenOff": true,
                        "apps": [{ "id": "player", "name": "Player", "volume": 100, "mute": false },
                                 { "id": "game", "name": "Game", "volume": 60, "mute": true }],
                    })
                })
                .clone(),
        )
    }
    #[cfg(feature = "e2e")]
    fn set_fake(&self, what: &str, v: &Value) -> Result<(), String> {
        let mut g = guard(&self.fake);
        let f = g.as_mut().ok_or("no stand-in")?;
        match what {
            "wifi" | "bluetooth" => f[what]["on"] = json!(on_off(v)?),
            "volume" => f["sound"]["volume"] = json!(percent(v)?),
            "mute" => f["sound"]["mute"] = json!(on_off(v)?),
            "mic" => f["mic"]["mute"] = json!(on_off(v)?),
            "brightness" => f["brightness"] = json!(percent(v)?),
            "awake" | "dark" => f[what] = json!(on_off(v)?),
            "airplane" => {
                f["airplane"] = json!(on_off(v)?);
                f["wifi"]["on"] = json!(!on_off(v)?);
            }
            "app" => {
                let id = v["id"].clone();
                let apps = f["apps"].as_array_mut().ok_or("no programs")?;
                let a = apps.iter_mut().find(|a| a["id"] == id);
                let a = a.ok_or("That program is not making sound any more.")?;
                if let Some(x) = v.get("volume") {
                    a["volume"] = json!(percent(x)?);
                }
                if let Some(x) = v.get("mute") {
                    a["mute"] = json!(on_off(x)?);
                }
            }
            _ => return Err("not in the stand-in".into()),
        }
        Ok(())
    }
}

// ---------------------------------------------------------------- keep awake

/// The screen and the computer stay on while an `Awake` lives.
#[cfg(target_os = "windows")]
mod awake {
    use std::sync::mpsc::{self, Sender};
    use windows_sys::Win32::System::Power::{
        SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
    };
    pub const CAN: bool = true;
    /// Windows ties the request to a thread, so one waits here until this is dropped
    pub struct Awake {
        _stop: Sender<()>,
    }
    impl Awake {
        pub fn start() -> Result<Awake, String> {
            let (tx, rx) = mpsc::channel::<()>();
            std::thread::Builder::new()
                .name("keep-awake".into())
                .spawn(move || {
                    // SAFETY: sets a flag of this thread; no pointers
                    unsafe {
                        SetThreadExecutionState(
                            ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED,
                        );
                    }
                    let _ = rx.recv(); // ends when the sender is dropped
                    unsafe {
                        SetThreadExecutionState(ES_CONTINUOUS);
                    }
                })
                .map_err(|e| format!("Could not keep the computer awake: {e}"))?;
            Ok(Awake { _stop: tx })
        }
    }
}
#[cfg(target_os = "macos")]
mod awake {
    use std::process::{Child, Command, Stdio};
    pub const CAN: bool = true;
    pub struct Awake(Child);
    impl Awake {
        pub fn start() -> Result<Awake, String> {
            // -w: it also ends by itself if Helium is gone
            Command::new("/usr/bin/caffeinate")
                .args(["-d", "-i", "-w", &std::process::id().to_string()])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .map(Awake)
                .map_err(|e| format!("Could not keep the computer awake: {e}"))
        }
    }
    impl Drop for Awake {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }
}
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
mod awake {
    pub const CAN: bool = false;
    pub struct Awake;
    impl Awake {
        pub fn start() -> Result<Awake, String> {
            Err("Not possible on this system.".into())
        }
    }
}

// ---------------------------------------------------------------- Windows

#[cfg(target_os = "windows")]
mod imp {
    use super::Radio;
    use serde_json::{json, Value};
    use std::collections::BTreeMap;
    use windows::core::{w, Interface, BSTR, PWSTR};
    use windows::Devices::Radios::{Radio as WinRadio, RadioAccessStatus, RadioKind, RadioState};
    use windows::Networking::Connectivity::NetworkInformation;
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
    };
    use windows::Win32::Devices::Properties::DEVPKEY_Device_FriendlyName;
    use windows::Win32::Foundation::{CloseHandle, LPARAM, PROPERTYKEY, RECT};
    use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, HDC, HMONITOR};
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCapture, eConsole, eRender, AudioSessionStateActive, AudioSessionStateExpired, EDataFlow,
        IAudioSessionControl2, IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator,
        ISimpleAudioVolume, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoSetProxyBlanket, CoUninitialize, CLSCTX_ALL,
        CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL,
        RPC_C_IMP_LEVEL_IMPERSONATE, STGM_READ,
    };
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::System::Variant::VARIANT;
    use windows::Win32::System::Wmi::{
        IWbemClassObject, IWbemLocator, IWbemServices, WbemLocator, WBEM_FLAG_FORWARD_ONLY,
        WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_INFINITE,
    };

    /// COM for the length of one call on this thread
    struct Com(bool);
    impl Com {
        fn new() -> Com {
            // SAFETY: paired with CoUninitialize in drop, on the same thread
            Com(unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok())
        }
    }
    impl Drop for Com {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() }
            }
        }
    }
    fn say(what: &str) -> impl Fn(windows::core::Error) -> String + '_ {
        move |e| format!("{what} ({})", e.message())
    }

    // -------- radios

    fn radios() -> windows::core::Result<Vec<WinRadio>> {
        Ok(WinRadio::GetRadiosAsync()?.join()?.into_iter().collect())
    }
    fn kind(r: Radio) -> RadioKind {
        match r {
            Radio::Wifi => RadioKind::WiFi,
            Radio::Bluetooth => RadioKind::Bluetooth,
        }
    }
    fn radio_status(all: &[WinRadio], r: Radio) -> Value {
        let mut states = all
            .iter()
            .filter(|x| x.Kind().is_ok_and(|k| k == kind(r)))
            .filter_map(|x| x.State().ok())
            .peekable();
        if states.peek().is_none() {
            return Value::Null;
        }
        json!({ "on": states.any(|s| s == RadioState::On) })
    }
    fn wifi_name() -> Option<String> {
        let p = NetworkInformation::GetInternetConnectionProfile().ok()?;
        if !p.IsWlanConnectionProfile().ok()? {
            return None;
        }
        Some(p.ProfileName().ok()?.to_string_lossy()).filter(|n| !n.is_empty())
    }
    pub fn set_radio(r: Radio, on: bool) -> Result<(), String> {
        let _com = Com::new();
        let no = say("Windows did not allow it");
        let may = WinRadio::RequestAccessAsync()
            .and_then(|op| op.join())
            .map_err(&no)?;
        if may != RadioAccessStatus::Allowed {
            return Err("Windows does not let apps change this. Allow it in Windows Settings › Privacy & security › Radios.".into());
        }
        let state = if on { RadioState::On } else { RadioState::Off };
        let mut any = false;
        for x in radios().map_err(&no)? {
            if x.Kind().is_ok_and(|k| k == kind(r)) {
                let done = x
                    .SetStateAsync(state)
                    .and_then(|op| op.join())
                    .map_err(&no)?;
                if done != RadioAccessStatus::Allowed {
                    return Err(
                        "Windows said no. The switch may be off on the computer itself, or in Windows' own airplane mode.".into(),
                    );
                }
                any = true;
            }
        }
        any.then_some(())
            .ok_or_else(|| "This computer has none.".into())
    }

    // -------- sound

    fn device(flow: EDataFlow) -> windows::core::Result<IMMDevice> {
        // SAFETY: plain COM calls on interfaces owned here and released when dropped
        unsafe {
            CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)?
                .GetDefaultAudioEndpoint(flow, eConsole)
        }
    }
    fn endpoint(flow: EDataFlow) -> windows::core::Result<IAudioEndpointVolume> {
        unsafe { device(flow)?.Activate(CLSCTX_ALL, None) }
    }
    fn device_name(d: &IMMDevice) -> Option<String> {
        let key = PROPERTYKEY {
            fmtid: DEVPKEY_Device_FriendlyName.fmtid,
            pid: DEVPKEY_Device_FriendlyName.pid,
        };
        unsafe {
            let v = d.OpenPropertyStore(STGM_READ).ok()?.GetValue(&key).ok()?;
            Some(v.to_string()).filter(|s| !s.is_empty())
        }
    }
    fn sound() -> Option<Value> {
        unsafe {
            let d = device(eRender).ok()?;
            let v: IAudioEndpointVolume = d.Activate(CLSCTX_ALL, None).ok()?;
            Some(json!({
                "volume": (v.GetMasterVolumeLevelScalar().ok()? * 100.0).round() as u32,
                "mute": v.GetMute().ok()?.as_bool(), "device": device_name(&d),
            }))
        }
    }
    const NO_SOUND: &str = "Windows did not change the sound";
    pub fn set_volume(p: u32) -> Result<(), String> {
        let _com = Com::new();
        unsafe {
            endpoint(eRender)
                .and_then(|v| v.SetMasterVolumeLevelScalar(p as f32 / 100.0, std::ptr::null()))
        }
        .map_err(say(NO_SOUND))
    }
    pub fn set_mute(on: bool) -> Result<(), String> {
        let _com = Com::new();
        unsafe { endpoint(eRender).and_then(|v| v.SetMute(on, std::ptr::null())) }
            .map_err(say(NO_SOUND))
    }
    pub fn set_mic_mute(on: bool) -> Result<(), String> {
        let _com = Com::new();
        unsafe { endpoint(eCapture).and_then(|v| v.SetMute(on, std::ptr::null())) }
            .map_err(say(NO_SOUND))
    }

    /// Every program's sessions in the mixer of the default output: its id, its name, the session
    fn sessions() -> windows::core::Result<Vec<(String, String, ISimpleAudioVolume)>> {
        let mut out = Vec::new();
        unsafe {
            let mgr: IAudioSessionManager2 = device(eRender)?.Activate(CLSCTX_ALL, None)?;
            let list = mgr.GetSessionEnumerator()?;
            for i in 0..list.GetCount()? {
                let Ok(ctl) = list.GetSession(i) else {
                    continue;
                };
                let (Ok(c2), Ok(vol)) = (
                    ctl.cast::<IAudioSessionControl2>(),
                    ctl.cast::<ISimpleAudioVolume>(),
                ) else {
                    continue;
                };
                if ctl.GetState().is_ok_and(|s| s == AudioSessionStateExpired) {
                    continue;
                }
                let (id, name) = if c2.IsSystemSoundsSession().0 == 0 {
                    ("system-sounds".into(), "System sounds".into())
                } else {
                    let Some(n) = c2.GetProcessId().ok().and_then(program) else {
                        continue;
                    };
                    n
                };
                out.push((id, name, vol));
            }
        }
        Ok(out)
    }
    /// Whether anything records from the default microphone at this moment, as in a call. Only that, not which program.
    pub fn mic_in_use() -> bool {
        let _com = Com::new();
        let look = || -> windows::core::Result<bool> {
            unsafe {
                let mgr: IAudioSessionManager2 = device(eCapture)?.Activate(CLSCTX_ALL, None)?;
                let list = mgr.GetSessionEnumerator()?;
                for i in 0..list.GetCount()? {
                    if list.GetSession(i)?.GetState()? == AudioSessionStateActive {
                        return Ok(true);
                    }
                }
            }
            Ok(false)
        };
        look().unwrap_or(false) // no microphone: nobody uses it
    }
    /// A program's id (its file name) and a name to show
    fn program(pid: u32) -> Option<(String, String)> {
        unsafe {
            let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let mut buf = [0u16; 1024];
            let mut len = buf.len() as u32;
            let got = QueryFullProcessImageNameW(
                h,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            );
            let _ = CloseHandle(h);
            got.ok()?;
            let path = String::from_utf16_lossy(&buf[..len as usize]);
            let stem = std::path::Path::new(&path)
                .file_stem()?
                .to_string_lossy()
                .to_string();
            Some((stem.to_lowercase(), super::program_name(&stem)))
        }
    }
    pub fn apps() -> Value {
        let _com = Com::new();
        let mut all: BTreeMap<String, Value> = BTreeMap::new();
        for (id, name, vol) in sessions().unwrap_or_default() {
            let (Ok(v), Ok(m)) = (unsafe { vol.GetMasterVolume() }, unsafe { vol.GetMute() })
            else {
                continue;
            };
            let v = (v * 100.0).round() as u32;
            // a program with several sessions shows its loudest, and is mute when all of them are
            let e = all
                .entry(id.clone())
                .or_insert_with(|| json!({ "id": id, "name": name, "volume": 0, "mute": true }));
            e["volume"] = json!(v.max(e["volume"].as_u64().unwrap_or(0) as u32));
            e["mute"] = json!(e["mute"] == true && m.as_bool());
        }
        all.into_values().collect()
    }
    pub fn set_app(id: &str, volume: Option<u32>, mute: Option<bool>) -> Result<(), String> {
        let _com = Com::new();
        let mut any = false;
        for (_, _, vol) in sessions()
            .map_err(say(NO_SOUND))?
            .into_iter()
            .filter(|s| s.0 == id)
        {
            unsafe {
                if let Some(p) = volume {
                    vol.SetMasterVolume(p as f32 / 100.0, std::ptr::null())
                        .map_err(say(NO_SOUND))?;
                }
                if let Some(m) = mute {
                    vol.SetMute(m, std::ptr::null()).map_err(say(NO_SOUND))?;
                }
            }
            any = true;
        }
        any.then_some(())
            .ok_or_else(|| "That program is not making sound any more.".into())
    }

    // -------- brightness. A laptop's own screen answers through WMI, others through their cable

    fn wmi() -> windows::core::Result<IWbemServices> {
        unsafe {
            let l: IWbemLocator = CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER)?;
            let e = BSTR::new();
            let s = l.ConnectServer(&BSTR::from("ROOT\\WMI"), &e, &e, &e, 0, &e, None)?;
            // 10 and 0: Windows' own sign-in (RPC_C_AUTHN_WINNT), no authorisation service
            CoSetProxyBlanket(
                &s,
                10,
                0,
                None,
                RPC_C_AUTHN_LEVEL_CALL,
                RPC_C_IMP_LEVEL_IMPERSONATE,
                None,
                EOAC_NONE,
            )?;
            Ok(s)
        }
    }
    fn wmi_first(s: &IWbemServices, query: &str) -> windows::core::Result<IWbemClassObject> {
        unsafe {
            let e = s.ExecQuery(
                &BSTR::from("WQL"),
                &BSTR::from(query),
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                None,
            )?;
            let mut row = [None];
            let mut n = 0;
            e.Next(WBEM_INFINITE, &mut row, &mut n).ok()?;
            let [first] = row;
            first.ok_or_else(windows::core::Error::empty)
        }
    }
    fn laptop_brightness() -> Option<u32> {
        let o = wmi_first(
            &wmi().ok()?,
            "SELECT CurrentBrightness FROM WmiMonitorBrightness",
        )
        .ok()?;
        let mut v = VARIANT::default();
        unsafe { o.Get(w!("CurrentBrightness"), 0, &mut v, None, None).ok()? };
        // WMI gives a byte, which the conversion to a number does not take directly
        v.to_string().parse().ok().filter(|p| *p <= 100)
    }
    fn set_laptop_brightness(p: u32) -> windows::core::Result<()> {
        let s = wmi()?;
        let o = wmi_first(&s, "SELECT * FROM WmiMonitorBrightnessMethods")?;
        unsafe {
            let mut path = VARIANT::default();
            o.Get(w!("__PATH"), 0, &mut path, None, None)?;
            let mut class = None;
            s.GetObject(
                &BSTR::from("WmiMonitorBrightnessMethods"),
                Default::default(),
                None,
                Some(&mut class),
                None,
            )?;
            let class = class.ok_or_else(windows::core::Error::empty)?;
            let mut takes = None;
            let mut gives = None;
            class.GetMethod(w!("WmiSetBrightness"), 0, &mut takes, &mut gives)?;
            let args = takes
                .ok_or_else(windows::core::Error::empty)?
                .SpawnInstance(0)?;
            args.Put(w!("Timeout"), 0, &VARIANT::from(1i32), 0)?;
            args.Put(w!("Brightness"), 0, &VARIANT::from(p.min(100) as u8), 0)?;
            s.ExecMethod(
                &BSTR::try_from(&path)?,
                &BSTR::from("WmiSetBrightness"),
                Default::default(),
                None,
                &args,
                None,
                None,
            )
        }
    }
    unsafe extern "system" fn collect(
        m: HMONITOR,
        _: HDC,
        _: *mut RECT,
        list: LPARAM,
    ) -> windows::core::BOOL {
        // SAFETY: `list` is the Vec that `monitors` below lends for the length of the call
        unsafe { (*(list.0 as *mut Vec<HMONITOR>)).push(m) };
        true.into()
    }
    /// Runs `f` with every monitor that can be spoken to over its cable
    fn monitors(mut f: impl FnMut(&PHYSICAL_MONITOR)) {
        let mut all: Vec<HMONITOR> = Vec::new();
        unsafe {
            let _ = EnumDisplayMonitors(
                None,
                None,
                Some(collect),
                LPARAM(std::ptr::from_mut(&mut all) as isize),
            );
            for m in all {
                let mut n = 0;
                if GetNumberOfPhysicalMonitorsFromHMONITOR(m, &mut n).is_err() || n == 0 {
                    continue;
                }
                let mut list = vec![PHYSICAL_MONITOR::default(); n as usize];
                if GetPhysicalMonitorsFromHMONITOR(m, &mut list).is_ok() {
                    list.iter().for_each(&mut f);
                    let _ = DestroyPhysicalMonitors(&list);
                }
            }
        }
    }
    /// lowest, now, highest of one monitor; the handle may be unaligned in its packed struct
    fn range(m: &PHYSICAL_MONITOR) -> Option<(u32, u32, u32)> {
        let h = m.hPhysicalMonitor;
        let (mut lo, mut now, mut hi) = (0, 0, 0);
        let ok = unsafe { GetMonitorBrightness(h, &mut lo, &mut now, &mut hi) };
        (ok != 0 && hi > lo).then_some((lo, now, hi))
    }
    pub fn brightness() -> Option<u32> {
        let _com = Com::new();
        if let Some(p) = laptop_brightness() {
            return Some(p);
        }
        let mut first = None;
        monitors(|m| {
            if first.is_none() {
                first = range(m).map(|(lo, now, hi)| {
                    (now.saturating_sub(lo) * 100 + (hi - lo) / 2) / (hi - lo)
                });
            }
        });
        first
    }
    pub fn set_brightness(p: u32) -> Result<(), String> {
        let _com = Com::new();
        let mut any = set_laptop_brightness(p).is_ok();
        monitors(|m| {
            if let Some((lo, _, hi)) = range(m) {
                let to = lo + (hi - lo) * p.min(100) / 100;
                let h = m.hPhysicalMonitor;
                any |= unsafe { SetMonitorBrightness(h, to) } != 0;
            }
        });
        any.then_some(()).ok_or_else(|| {
            "The screen did not answer. Monitors need “DDC/CI” turned on in their own menu.".into()
        })
    }

    // -------- the rest

    fn battery() -> Value {
        let mut s = SYSTEM_POWER_STATUS::default();
        // 128: there is no battery, 255: not known
        if unsafe { GetSystemPowerStatus(&mut s) }.is_err()
            || s.BatteryFlag & 128 != 0
            || s.BatteryLifePercent > 100
        {
            return Value::Null;
        }
        json!({ "percent": s.BatteryLifePercent, "charging": s.ACLineStatus == 1 })
    }

    /// (idle, all) processor time, memory used, and how full the drive Windows is on is
    pub fn usage() -> Option<((u64, u64), u32, Option<u32>)> {
        use windows_sys::Win32::Foundation::FILETIME;
        use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
        use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
        use windows_sys::Win32::System::Threading::GetSystemTimes;
        let zero = FILETIME {
            dwLowDateTime: 0,
            dwHighDateTime: 0,
        };
        let (mut idle, mut kernel, mut user) = (zero, zero, zero);
        // SAFETY: MEMORYSTATUSEX is plain numbers, for which all zeroes is a valid value
        let mut mem: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
        mem.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        // SAFETY: every pointer is to a value on this stack that outlives the call
        let ok = unsafe {
            GetSystemTimes(&mut idle, &mut kernel, &mut user) != 0
                && GlobalMemoryStatusEx(&mut mem) != 0
        };
        if !ok {
            return None;
        }
        let n = |t: FILETIME| u64::from(t.dwHighDateTime) << 32 | u64::from(t.dwLowDateTime);
        let drive = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".into()) + "\\";
        let (mut free, mut total) = (0u64, 0u64);
        let got = unsafe {
            GetDiskFreeSpaceExW(
                wide(&drive).as_ptr(),
                std::ptr::null_mut(),
                &mut total,
                &mut free,
            )
        };
        let disk = (got != 0 && total > 0).then(|| (100 - free.min(total) * 100 / total) as u32);
        // Windows counts idle time as part of the kernel's
        Some(((n(idle), n(kernel) + n(user)), mem.dwMemoryLoad, disk))
    }

    const PERSONALIZE: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize";
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(Some(0)).collect()
    }
    fn dark() -> Value {
        use windows_sys::Win32::System::Registry::{
            RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD,
        };
        let (mut v, mut n) = (0u32, 4u32);
        // SAFETY: both strings end in 0 and live through the call; `v` has the 4 bytes promised
        let r = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                wide(PERSONALIZE).as_ptr(),
                wide("AppsUseLightTheme").as_ptr(),
                RRF_RT_REG_DWORD,
                std::ptr::null_mut(),
                std::ptr::from_mut(&mut v).cast(),
                &mut n,
            )
        };
        if r == 0 {
            json!(v == 0)
        } else {
            Value::Null
        }
    }
    pub fn set_dark(on: bool) -> Result<(), String> {
        use windows_sys::Win32::System::Registry::{RegSetKeyValueW, HKEY_CURRENT_USER, REG_DWORD};
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE,
        };
        let v = u32::from(!on);
        for name in ["AppsUseLightTheme", "SystemUsesLightTheme"] {
            // SAFETY: as in `dark`
            let r = unsafe {
                RegSetKeyValueW(
                    HKEY_CURRENT_USER,
                    wide(PERSONALIZE).as_ptr(),
                    wide(name).as_ptr(),
                    REG_DWORD,
                    std::ptr::from_ref(&v).cast(),
                    4,
                )
            };
            if r != 0 {
                return Err(format!("Windows did not change its theme (error {r})."));
            }
        }
        // tells open programs; one that hangs is not waited for
        unsafe {
            SendMessageTimeoutW(
                HWND_BROADCAST,
                WM_SETTINGCHANGE,
                0,
                wide("ImmersiveColorSet").as_ptr() as isize,
                SMTO_ABORTIFHUNG,
                200,
                std::ptr::null_mut(),
            );
        }
        Ok(())
    }
    pub fn lock_screen() -> Result<(), String> {
        if unsafe { windows_sys::Win32::System::Shutdown::LockWorkStation() } == 0 {
            return Err("Windows did not lock the computer.".into());
        }
        Ok(())
    }
    pub fn screen_off() -> Result<(), String> {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            PostMessageW, HWND_BROADCAST, SC_MONITORPOWER, WM_SYSCOMMAND,
        };
        // the hand has to be off the mouse first, or its last movement wakes the screen again
        std::thread::sleep(std::time::Duration::from_millis(900));
        // 2: off
        if unsafe { PostMessageW(HWND_BROADCAST, WM_SYSCOMMAND, SC_MONITORPOWER as usize, 2) } == 0
        {
            return Err("Windows did not turn the screen off.".into());
        }
        Ok(())
    }

    pub fn status() -> Value {
        let _com = Com::new();
        let all = radios().unwrap_or_default();
        let mut wifi = radio_status(&all, Radio::Wifi);
        if wifi["on"] == true {
            wifi["name"] = json!(wifi_name());
        }
        let mic = endpoint(eCapture)
            .and_then(|v| unsafe { v.GetMute() })
            .map(|m| json!({ "mute": m.as_bool() }));
        json!({
            "wifi": wifi, "bluetooth": radio_status(&all, Radio::Bluetooth), "sound": sound(),
            "mic": mic.unwrap_or(Value::Null), "battery": battery(),
            "dark": dark(), "lock": true, "screenOff": true,
        })
    }
}

/// Whether a program records from the microphone now (Windows): the narrator is silent in a call (3.8).
pub fn mic_in_use() -> bool {
    imp::mic_in_use()
}

/// A program's file name as a name to show: `spotify` is Spotify, `msedgewebview2` a web view
#[cfg_attr(not(any(test, target_os = "windows")), allow(dead_code))]
fn program_name(stem: &str) -> String {
    match stem.to_lowercase().as_str() {
        "msedgewebview2" => "Helium and web pages in apps".into(),
        "msedge" => "Microsoft Edge".into(),
        "chrome" => "Google Chrome".into(),
        _ => {
            let mut c = stem.chars();
            c.next()
                .map(|f| f.to_uppercase().collect::<String>() + c.as_str())
                .unwrap_or_default()
        }
    }
}

// ---------------------------------------------------------------- macOS

/// Apple has no public way to set Bluetooth, brightness or the sound of one program, so those are
/// absent there. The rest goes through the tools that come with macOS.
#[cfg(target_os = "macos")]
mod imp {
    use super::Radio;
    use serde_json::{json, Value};
    use std::process::{Command, Stdio};

    fn run(program: &str, args: &[&str]) -> Result<String, String> {
        let out = Command::new(program)
            .args(args)
            .stdin(Stdio::null())
            .output()
            .map_err(|e| format!("macOS did not do it: {e}"))?;
        if !out.status.success() {
            return Err("macOS did not do it.".into());
        }
        Ok(String::from_utf8_lossy(&out.stdout).to_string())
    }
    fn wifi_port() -> Option<String> {
        super::wifi_port_of(&run("/usr/sbin/networksetup", &["-listallhardwareports"]).ok()?)
    }
    pub fn status() -> Value {
        let wifi = wifi_port()
            .and_then(|p| run("/usr/sbin/networksetup", &["-getairportpower", &p]).ok())
            .map(|t| json!({ "on": t.trim_end().ends_with("On") }));
        let sound = run("/usr/bin/osascript", &["-e", "get volume settings"])
            .ok()
            .and_then(|t| super::mac_sound(&t));
        let battery = run("/usr/bin/pmset", &["-g", "batt"])
            .ok()
            .and_then(|t| super::mac_battery(&t));
        json!({ "wifi": wifi, "bluetooth": null, "sound": sound, "mic": null,
            "battery": battery, "dark": null, "lock": false, "screenOff": true })
    }
    pub fn apps() -> Value {
        Value::Null
    }
    pub fn brightness() -> Option<u32> {
        None
    }
    pub fn usage() -> Option<((u64, u64), u32, Option<u32>)> {
        None
    }
    pub fn set_radio(r: Radio, on: bool) -> Result<(), String> {
        if r == Radio::Bluetooth {
            return no();
        }
        let port = wifi_port().ok_or("This Mac has no Wi-Fi.")?;
        let to = if on { "on" } else { "off" };
        run("/usr/sbin/networksetup", &["-setairportpower", &port, to]).map(|_| ())
    }
    pub fn set_volume(p: u32) -> Result<(), String> {
        let s = format!("set volume output volume {p}");
        run("/usr/bin/osascript", &["-e", &s]).map(|_| ())
    }
    pub fn set_mute(on: bool) -> Result<(), String> {
        let s = format!("set volume output muted {on}");
        run("/usr/bin/osascript", &["-e", &s]).map(|_| ())
    }
    fn no() -> Result<(), String> {
        Err("macOS does not let apps change this.".into())
    }
    pub fn mic_in_use() -> bool {
        false // not known here
    }
    pub fn set_mic_mute(_: bool) -> Result<(), String> {
        no()
    }
    pub fn set_brightness(_: u32) -> Result<(), String> {
        no()
    }
    pub fn set_dark(_: bool) -> Result<(), String> {
        no()
    }
    pub fn set_app(_: &str, _: Option<u32>, _: Option<bool>) -> Result<(), String> {
        no()
    }
    pub fn lock_screen() -> Result<(), String> {
        no()
    }
    pub fn screen_off() -> Result<(), String> {
        run("/usr/bin/pmset", &["displaysleepnow"]).map(|_| ())
    }
}

/// The Wi-Fi device (`en0`) in the output of `networksetup -listallhardwareports`
#[cfg_attr(not(any(test, target_os = "macos")), allow(dead_code))]
fn wifi_port_of(text: &str) -> Option<String> {
    let mut lines = text.lines();
    lines.find(|l| l.starts_with("Hardware Port:") && l.contains("Wi-Fi"))?;
    let port = lines.next()?.strip_prefix("Device: ")?.trim();
    (!port.is_empty() && port.chars().all(|c| c.is_ascii_alphanumeric())).then(|| port.to_string())
}
/// `output volume:44, input volume:50, alert volume:100, output muted:false`
#[cfg_attr(not(any(test, target_os = "macos")), allow(dead_code))]
fn mac_sound(text: &str) -> Option<Value> {
    let part = |k: &str| {
        text.split(", ")
            .find_map(|p| p.trim().strip_prefix(k))
            .map(str::to_string)
    };
    let volume: u32 = part("output volume:")?.parse().ok()?; // "missing value" on some screens
    Some(
        json!({ "volume": volume.min(100), "mute": part("output muted:")? == "true", "device": null }),
    )
}
/// ` -InternalBattery-0 (id=1)\t81%; charging; 0:40 remaining present: true`
#[cfg_attr(not(any(test, target_os = "macos")), allow(dead_code))]
fn mac_battery(text: &str) -> Option<Value> {
    let line = text.lines().find(|l| l.contains("InternalBattery"))?;
    let before = &line[..line.find('%')?];
    let digits = before.rsplit(|c: char| !c.is_ascii_digit()).next()?;
    let percent: u32 = digits.parse().ok()?;
    Some(json!({ "percent": percent.min(100), "charging": text.contains("AC Power") }))
}

// ---------------------------------------------------------------- elsewhere

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
mod imp {
    use super::Radio;
    use serde_json::{json, Value};
    fn no() -> Result<(), String> {
        Err("Not possible on this system.".into())
    }
    pub fn status() -> Value {
        json!({ "wifi": null, "bluetooth": null, "sound": null, "mic": null, "battery": null, "dark": null, "lock": false, "screenOff": false })
    }
    pub fn apps() -> Value {
        Value::Null
    }
    pub fn brightness() -> Option<u32> {
        None
    }
    pub fn usage() -> Option<((u64, u64), u32, Option<u32>)> {
        None
    }
    pub fn set_radio(_: Radio, _: bool) -> Result<(), String> {
        no()
    }
    pub fn set_volume(_: u32) -> Result<(), String> {
        no()
    }
    pub fn set_mute(_: bool) -> Result<(), String> {
        no()
    }
    pub fn mic_in_use() -> bool {
        false // not known here
    }
    pub fn set_mic_mute(_: bool) -> Result<(), String> {
        no()
    }
    pub fn set_brightness(_: u32) -> Result<(), String> {
        no()
    }
    pub fn set_dark(_: bool) -> Result<(), String> {
        no()
    }
    pub fn set_app(_: &str, _: Option<u32>, _: Option<bool>) -> Result<(), String> {
        no()
    }
    pub fn lock_screen() -> Result<(), String> {
        no()
    }
    pub fn screen_off() -> Result<(), String> {
        no()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn values_from_the_page_are_checked() {
        assert_eq!(percent(&json!(40.4)), Ok(40));
        assert_eq!(percent(&json!(-3)), Ok(0));
        assert_eq!(percent(&json!(900)), Ok(100));
        assert!(percent(&json!("40")).is_err() && percent(&Value::Null).is_err());
        assert!(on_off(&json!(1)).is_err());
        let k = Kept::default();
        assert!(k.set("shutdown", &json!(true)).is_err());
        assert!(k.set("volume", &json!(true)).is_err());
        assert!(k.set("app", &json!({ "volume": 10 })).is_err());
    }

    #[test]
    fn the_processor_is_busy_for_what_is_not_idle() {
        assert_eq!(busy((0, 0), (75, 100)), Some(25));
        assert_eq!(busy((10, 100), (10, 200)), Some(100));
        assert_eq!(busy((10, 100), (10, 100)), None, "no time between");
        assert_eq!(busy((50, 100), (10, 90)), None, "a counter went back");
        assert_eq!(busy((0, 0), (500, 100)), Some(0));
    }

    #[test]
    fn programs_get_readable_names() {
        assert_eq!(program_name("spotify"), "Spotify");
        assert_eq!(program_name("Chrome"), "Google Chrome");
        assert_eq!(program_name("élan"), "Élan");
        assert_eq!(program_name(""), "");
    }

    #[test]
    fn mac_tools_are_read_and_odd_output_is_refused() {
        let ports = "\nHardware Port: Ethernet\nDevice: en5\nEthernet Address: x\n\nHardware Port: Wi-Fi\nDevice: en0\nEthernet Address: y\n";
        assert_eq!(wifi_port_of(ports).as_deref(), Some("en0"));
        assert_eq!(
            wifi_port_of("Hardware Port: Wi-Fi\nDevice: en0; rm -rf"),
            None
        );
        assert_eq!(wifi_port_of(""), None);
        let v = mac_sound(
            "output volume:44, input volume:50, alert volume:100, output muted:false\n".trim(),
        )
        .expect("sound");
        assert_eq!((&v["volume"], &v["mute"]), (&json!(44), &json!(false)));
        assert!(mac_sound("output volume:missing value, output muted:missing value").is_none());
        let b = mac_battery("Now drawing from 'AC Power'\n -InternalBattery-0 (id=1234)\t81%; charging; 0:40 remaining present: true").expect("battery");
        assert_eq!((&b["percent"], &b["charging"]), (&json!(81), &json!(true)));
        assert!(mac_battery("Now drawing from 'AC Power'").is_none());
    }
}
