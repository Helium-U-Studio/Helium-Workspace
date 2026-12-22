//! 2.9 Stream privacy (decision 031): one switch that makes Helium safe to show on a stream or a
//! shared window. The page censors what it draws (00b-privacy.js); this side does what the page
//! cannot be trusted to: it keeps the switch in `privacy.json` beside the data file, so it holds
//! before the data loads, on the lock screen and after a restart, and fails closed (a file that
//! exists but cannot be read means on); it masks or holds OS notifications whatever the page sent;
//! it hides Helium's other windows (web apps, the reader, Helium Player) and every Watch tab the
//! moment Private turns on, so nothing native shows before the page has redrawn; and it owns the
//! global hotkey that turns Private on from any program.
//!
//! Threads: `Privacy` sits in `AppState`; each field has its own mutex, taken briefly and never
//! two at once. The hotkey handler runs on the main thread.

use serde::{Deserialize, Serialize};
use std::{
    collections::VecDeque,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

/// The file beside the data file.
pub const FILE: &str = "privacy.json";
/// The hotkey a new install gets.
pub const DEFAULT_HOTKEY: &str = "Ctrl+Shift+H";
/// What an OS notification says while Private is on and notifications are not held.
pub const GENERIC_TITLE: &str = "Notification";
/// 3.0.1 test 4: a generic notice still says something, but nothing of the original
pub const GENERIC_BODY: &str =
    "Something in Helium needs you. Open Helium to see it; the details stay hidden while Private is on.";
/// Notifications kept while Private is on and set to hold them; the oldest goes first.
pub const MAX_HELD: usize = 50;
/// The longest hotkey text accepted.
const MAX_HOTKEY: usize = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    /// notifications, secrets, Sensitive items, personal details, private Watch sites, other windows
    #[default]
    Standard,
    /// all that, and every title of events, tasks, notes, cards and files
    Strict,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Notices {
    /// shown, saying only "Notification"
    #[default]
    Generic,
    /// kept (in memory only) and shown when Private goes off
    Hold,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub on: bool,
    pub level: Level,
    pub notices: Notices,
    pub hotkey: String,
    /// Windows (and macOS): leave Helium's windows out of screen captures (content protection)
    pub hide_from_capture: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            on: false,
            level: Level::Standard,
            notices: Notices::Generic,
            hotkey: DEFAULT_HOTKEY.into(),
            hide_from_capture: false,
        }
    }
}

pub fn path(data_dir: &Path) -> PathBuf {
    data_dir.join(FILE)
}

/// Reads the switch. Missing: off, as a new install is. There but unreadable or not this shape:
/// **on** (fail closed), with the other settings at their defaults.
pub fn read(data_dir: &Path) -> Settings {
    let p = path(data_dir);
    match fs::read(&p) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Settings::default(),
        Err(_) => Settings {
            on: true,
            ..Settings::default()
        },
        Ok(b) => match serde_json::from_slice::<Settings>(&b) {
            Ok(mut s) => {
                if parse_hotkey(&s.hotkey).is_err() {
                    s.hotkey = DEFAULT_HOTKEY.into();
                }
                s
            }
            Err(_) => Settings {
                on: true,
                ..Settings::default()
            },
        },
    }
}

/// Writes the switch atomically (temporary file, flush, rename). It holds no content, only the
/// settings above.
pub fn write(data_dir: &Path, s: &Settings) -> Result<(), String> {
    let p = path(data_dir);
    let tmp = p.with_extension("json.tmp");
    let bytes = serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?;
    {
        use std::io::Write;
        let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(&bytes).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    fs::rename(&tmp, &p).map_err(|e| e.to_string())
}

/// A hotkey typed the way people write it ("Ctrl+Shift+H", "Alt+F9") in the form the global
/// shortcut plugin reads. It must have Ctrl, Alt or Cmd (Shift alone would catch ordinary typing)
/// and exactly one key: a letter, a digit or F1 to F24.
pub fn parse_hotkey(text: &str) -> Result<String, String> {
    let t = text.trim();
    if t.is_empty() || t.len() > MAX_HOTKEY {
        return Err("Type a shortcut such as Ctrl+Shift+H.".into());
    }
    let mut mods: Vec<&str> = Vec::new();
    let mut key: Option<String> = None;
    for part in t.split('+').map(str::trim) {
        let lower = part.to_ascii_lowercase();
        let m = match lower.as_str() {
            "ctrl" | "control" => Some("ctrl"),
            "alt" | "option" => Some("alt"),
            "shift" => Some("shift"),
            "cmd" | "command" | "super" | "meta" | "win" => Some("super"),
            _ => None,
        };
        if let Some(m) = m {
            if mods.contains(&m) {
                return Err(format!("{part} is in that shortcut twice."));
            }
            mods.push(m);
            continue;
        }
        if key.is_some() {
            return Err("A shortcut has one key besides Ctrl, Alt, Shift or Cmd.".into());
        }
        let c: Vec<char> = part.chars().collect();
        key = Some(if c.len() == 1 && c[0].is_ascii_alphabetic() {
            format!("Key{}", c[0].to_ascii_uppercase())
        } else if c.len() == 1 && c[0].is_ascii_digit() {
            format!("Digit{}", c[0])
        } else if lower.starts_with('f')
            && lower[1..]
                .parse::<u8>()
                .is_ok_and(|n| (1..=24).contains(&n))
        {
            format!("F{}", &lower[1..])
        } else {
            return Err(format!(
                "“{part}” is not a key Helium can use: use a letter, a digit or F1 to F24."
            ));
        });
    }
    let key = key.ok_or("A shortcut needs a key as well, such as H.")?;
    if !mods.iter().any(|m| matches!(*m, "ctrl" | "alt" | "super")) {
        return Err("A shortcut needs Ctrl, Alt or Cmd, or it would fire while you type.".into());
    }
    let mut out: Vec<String> = mods.iter().map(|m| m.to_string()).collect();
    out.push(key);
    Ok(out.join("+"))
}

/// What to do with an OS notification.
#[derive(Debug, PartialEq, Eq)]
pub enum Notice {
    Show { title: String, body: String },
    Held,
}

/// The switch as the running app knows it, the held notifications, and the windows it hid.
#[derive(Default)]
pub struct Privacy {
    settings: Mutex<Settings>,
    held: Mutex<VecDeque<(String, String)>>,
    hid: Mutex<Vec<String>>,
}

impl Privacy {
    pub fn new(s: Settings) -> Self {
        Privacy {
            settings: Mutex::new(s),
            ..Default::default()
        }
    }
    pub fn get(&self) -> Settings {
        self.settings.lock().map(|s| s.clone()).unwrap_or(Settings {
            on: true, // a poisoned lock means something panicked holding it: stay private
            ..Settings::default()
        })
    }
    pub fn is_on(&self) -> bool {
        self.get().on
    }
    pub fn set(&self, s: Settings) {
        if let Ok(mut g) = self.settings.lock() {
            *g = s;
        }
    }
    /// An OS notification, masked or held while Private is on.
    pub fn notice(&self, title: String, body: String) -> Notice {
        let s = self.get();
        if !s.on {
            return Notice::Show { title, body };
        }
        match s.notices {
            Notices::Generic => Notice::Show {
                title: GENERIC_TITLE.into(),
                body: GENERIC_BODY.into(),
            },
            Notices::Hold => {
                if let Ok(mut h) = self.held.lock() {
                    while h.len() >= MAX_HELD {
                        h.pop_front();
                    }
                    h.push_back((title, body));
                }
                Notice::Held
            }
        }
    }
    /// The notifications held while Private was on, oldest first; the queue is emptied.
    pub fn take_held(&self) -> Vec<(String, String)> {
        self.held
            .lock()
            .map(|mut h| h.drain(..).collect())
            .unwrap_or_default()
    }
    pub fn held_count(&self) -> usize {
        self.held.lock().map(|h| h.len()).unwrap_or(0)
    }
    /// Remembers a window Private hid, to show it again when Private goes off.
    pub fn hid(&self, label: String) {
        if let Ok(mut h) = self.hid.lock() {
            if !h.contains(&label) {
                h.push(label);
            }
        }
    }
    pub fn take_hid(&self) -> Vec<String> {
        self.hid
            .lock()
            .map(|mut h| std::mem::take(&mut *h))
            .unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-privacy-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn missing_is_off_and_unreadable_is_on() {
        let d = tmp("read");
        assert!(!read(&d).on, "a new install starts off");
        fs::write(path(&d), b"{ not json").unwrap();
        assert!(read(&d).on, "a damaged file fails closed");
        fs::write(path(&d), b"[1, 2]").unwrap();
        assert!(read(&d).on, "the wrong shape fails closed");
        let s = Settings {
            on: true,
            level: Level::Strict,
            notices: Notices::Hold,
            hotkey: "Alt+F9".into(),
            hide_from_capture: true,
        };
        write(&d, &s).unwrap();
        assert_eq!(read(&d), s, "a written file reads back the same");
        fs::write(path(&d), br#"{"on": false, "hotkey": "Shift+H"}"#).unwrap();
        let r = read(&d);
        assert!(!r.on);
        assert_eq!(
            r.hotkey, DEFAULT_HOTKEY,
            "a hotkey that cannot be used falls back"
        );
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn hotkeys_as_people_type_them() {
        assert_eq!(parse_hotkey("Ctrl+Shift+H").unwrap(), "ctrl+shift+KeyH");
        assert_eq!(parse_hotkey(" alt + f9 ").unwrap(), "alt+F9");
        assert_eq!(parse_hotkey("Cmd+Option+7").unwrap(), "super+alt+Digit7");
        for bad in [
            "",
            "H",
            "Shift+H",
            "Ctrl+Shift",
            "Ctrl+H+J",
            "Ctrl+Ctrl+H",
            "Ctrl+Space",
            "Ctrl+F25",
            "Ctrl+é",
        ] {
            assert!(parse_hotkey(bad).is_err(), "{bad}");
        }
        // and the plugin reads what this gives it
        for ok in ["Ctrl+Shift+H", "Alt+F9", "Ctrl+Alt+7"] {
            let s = parse_hotkey(ok).unwrap();
            assert!(
                s.parse::<tauri_plugin_global_shortcut::Shortcut>().is_ok(),
                "{s}"
            );
        }
    }

    #[test]
    fn notifications_masked_or_held_while_on() {
        let p = Privacy::new(Settings::default());
        assert_eq!(
            p.notice("Dentist".into(), "at 3".into()),
            Notice::Show {
                title: "Dentist".into(),
                body: "at 3".into()
            }
        );
        p.set(Settings {
            on: true,
            ..Settings::default()
        });
        assert_eq!(
            p.notice("Dentist".into(), "at 3".into()),
            Notice::Show {
                title: GENERIC_TITLE.into(),
                body: GENERIC_BODY.into()
            },
            "nothing of the original goes to the system"
        );
        p.set(Settings {
            on: true,
            notices: Notices::Hold,
            ..Settings::default()
        });
        for i in 0..(MAX_HELD + 5) {
            assert_eq!(p.notice(format!("t{i}"), "b".into()), Notice::Held);
        }
        assert_eq!(p.held_count(), MAX_HELD, "the queue is capped");
        let held = p.take_held();
        assert_eq!(held.first().unwrap().0, "t5", "the oldest went first");
        assert_eq!(p.held_count(), 0);
    }
}
