//! The app launcher behind the Desktop view: finds installed programs, reads their icons, and
//! starts one when asked.
//!
//! Safety rule: the page can only ask to start a program by a path this module handed it
//! (from a scan of the Start Menu or Applications folder, or from the user picking a file in
//! the system's own file dialog). Those paths are kept in `launcher-allowed.json` in the data
//! folder. Anything else is refused. No arguments are ever passed, and no shell is used.

use base64::Engine as _;
use serde_json::{json, Value};
use std::{
    collections::BTreeSet,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

const ALLOWED_FILE: &str = "launcher-allowed.json";
const MAX_ENTRIES: usize = 400; // programs listed from one scan
const MAX_ALLOWED: usize = 2000; // paths remembered as allowed
const SCAN_DEPTH: usize = 4; // folders deep inside the Start Menu
/// Start Menu entries that are not programs worth a desktop icon.
const SKIP_WORDS: &[&str] = &[
    "uninstall",
    "readme",
    "read me",
    "help",
    "website",
    "documentation",
    "release notes",
    "manual",
    "license",
    "licence",
    "support",
    "changelog",
];

static ALLOWED_LOCK: Mutex<()> = Mutex::new(());

#[cfg(target_os = "windows")]
const LAUNCH_EXT: &[&str] = &["lnk", "exe", "url"];
#[cfg(not(target_os = "windows"))]
const LAUNCH_EXT: &[&str] = &["app", "lnk", "exe"];

fn read_allowed(dir: &Path) -> BTreeSet<String> {
    fs::read_to_string(dir.join(ALLOWED_FILE))
        .ok()
        .and_then(|t| serde_json::from_str::<Vec<String>>(&t).ok())
        .unwrap_or_default()
        .into_iter()
        .collect()
}

/// Remembers paths as allowed to start (written atomically: temp file, then rename).
pub fn allow(dir: &Path, paths: &[String]) -> Result<(), String> {
    let _guard = ALLOWED_LOCK
        .lock()
        .map_err(|_| "launcher list is busy".to_string())?;
    let mut all = read_allowed(dir);
    all.extend(paths.iter().cloned());
    let list: Vec<String> = all.into_iter().rev().take(MAX_ALLOWED).collect();
    let tmp = dir.join(format!("{ALLOWED_FILE}.tmp"));
    fs::write(&tmp, serde_json::to_vec(&list).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    fs::rename(&tmp, dir.join(ALLOWED_FILE)).map_err(|e| e.to_string())
}

pub fn is_allowed(dir: &Path, path: &str) -> bool {
    match ALLOWED_LOCK.lock() {
        Ok(_guard) => read_allowed(dir).contains(path),
        Err(_) => false,
    }
}

fn launchable(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| LAUNCH_EXT.contains(&e.to_ascii_lowercase().as_str()))
}

fn display_name(path: &Path) -> String {
    path.file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Program")
        .chars()
        .take(80)
        .collect()
}

fn skip_name(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    SKIP_WORDS.iter().any(|w| n.contains(w))
}

/// Folders to look in for installed programs.
fn scan_roots() -> Vec<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Ok(dir) = std::env::var("CAL_TEST_APPS_DIR") {
        return vec![PathBuf::from(dir)];
    }
    #[cfg(target_os = "windows")]
    {
        // both Start menus, and both desktops (where games such as Minecraft often put theirs)
        let var = |k: &str| std::env::var_os(k).map(PathBuf::from);
        let start = ["APPDATA", "ProgramData"]
            .iter()
            .filter_map(|k| var(k))
            .map(|root| root.join("Microsoft\\Windows\\Start Menu\\Programs"));
        let desks = ["USERPROFILE", "PUBLIC"]
            .iter()
            .filter_map(|k| var(k))
            .map(|root| root.join("Desktop"));
        start.chain(desks).collect()
    }
    #[cfg(target_os = "macos")]
    {
        let mut roots = vec![
            PathBuf::from("/Applications"),
            PathBuf::from("/Applications/Utilities"),
            PathBuf::from("/System/Applications"),
        ];
        if let Some(home) = std::env::var_os("HOME") {
            roots.push(PathBuf::from(home).join("Applications"));
        }
        roots
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        Vec::new()
    }
}

fn walk(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for e in entries.flatten() {
        if out.len() >= MAX_ENTRIES {
            return;
        }
        let path = e.path();
        let is_app_bundle = path.extension().is_some_and(|x| x == "app");
        if path.is_dir() && !is_app_bundle {
            if depth > 0 {
                walk(&path, depth - 1, out);
            }
        } else if launchable(&path) {
            out.push(path);
        }
    }
}

/// Lists installed programs: `[{ name, path, icon }]`, where `icon` is a PNG data address or
/// empty. Every path listed becomes allowed to start.
pub fn scan(dir: &Path) -> Result<Value, String> {
    let mut found = Vec::new();
    for root in scan_roots() {
        walk(&root, SCAN_DEPTH, &mut found);
    }
    let mut seen = BTreeSet::new();
    let mut list = Vec::new();
    for path in found {
        let name = display_name(&path);
        if skip_name(&name) || !seen.insert(name.to_lowercase()) {
            continue;
        }
        let path_text = path.to_string_lossy().to_string();
        list.push(json!({ "name": name, "path": path_text, "icon": icon_of(&path) }));
    }
    list.sort_by(|a, b| {
        a["name"]
            .as_str()
            .unwrap_or("")
            .to_lowercase()
            .cmp(&b["name"].as_str().unwrap_or("").to_lowercase())
    });
    let paths: Vec<String> = list
        .iter()
        .filter_map(|v| v["path"].as_str().map(str::to_string))
        .collect();
    allow(dir, &paths)?;
    Ok(Value::Array(list))
}

/// One program the user chose in the file dialog, made allowed to start.
pub fn add_picked(dir: &Path, path: &Path) -> Result<Value, String> {
    if !launchable(path) || !path.exists() {
        return Err("That is not a program the desktop can start.".into());
    }
    let path_text = path.to_string_lossy().to_string();
    allow(dir, std::slice::from_ref(&path_text))?;
    Ok(json!({ "name": display_name(path), "path": path_text, "icon": icon_of(path) }))
}

/// Starts a program the user put on the desktop.
pub fn open(dir: &Path, path: &str) -> Result<(), String> {
    if !is_allowed(dir, path) {
        return Err("Only programs found by the desktop or chosen by you can be started.".into());
    }
    let p = Path::new(path);
    if !p.exists() {
        return Err(
            "That program is no longer there. It may have been uninstalled or moved.".into(),
        );
    }
    if !launchable(p) {
        return Err("That is not a program the desktop can start.".into());
    }
    start(p)
}

/// Whether a Desktop program is Opera GX (by its shortcut or program name).
pub fn is_opera_gx(path: &Path) -> bool {
    let n = display_name(path).to_ascii_lowercase();
    n == "opera gx" || n == "opera gx browser"
}

/// An address safe to hand Opera GX as its one argument: https, already percent-encoded by the
/// URL parser, and nothing in it a command line could split on or treat as an option.
pub fn safe_url_arg(url: &tauri::Url) -> Option<String> {
    let s = url.as_str();
    let ok = url.scheme() == "https"
        && url.host_str().is_some_and(|h| !h.is_empty())
        && s.len() <= 2000
        && s.bytes().all(|b| {
            b.is_ascii_graphic() && !matches!(b, b'"' | b'\\' | b'^' | b'`' | b'<' | b'>' | b'|')
        });
    ok.then(|| s.to_string())
}

/// "Open this tab in Opera GX" (2.8): the one place a program gets an argument. The program must
/// be on the Desktop's allowed list and be Opera GX; the address is one Helium built itself
/// (watch.rs takes it from the tab), checked again here. Still no shell.
pub fn open_url_in_opera_gx(dir: &Path, url: &tauri::Url) -> Result<(), String> {
    let arg = safe_url_arg(url).ok_or("That address cannot be handed to Opera GX.")?;
    let gx = read_allowed(dir)
        .into_iter()
        .find(|p| is_opera_gx(Path::new(p)) && Path::new(p).exists())
        .ok_or("Opera GX was not found. When it is installed, it appears on the Desktop by itself; or add it with + Program.")?;
    start_with(Path::new(&gx), Some(&arg))
}

#[cfg(target_os = "windows")]
fn start(path: &Path) -> Result<(), String> {
    start_with(path, None)
}

#[cfg(not(target_os = "windows"))]
fn start(path: &Path) -> Result<(), String> {
    start_with(path, None)
}

#[cfg(target_os = "windows")]
fn start_with(path: &Path, arg: Option<&str>) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let wide: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let verb: Vec<u16> = "open\0".encode_utf16().collect();
    // the one argument, quoted (safe_url_arg has already refused quotes inside it)
    let params: Option<Vec<u16>> = arg.map(|a| {
        format!("\"{a}\"")
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect()
    });
    // SAFETY: every string is NUL-terminated UTF-16 that outlives the call; the other
    // pointers are null, which ShellExecuteW documents as "none".
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            wide.as_ptr(),
            params.as_ref().map_or(std::ptr::null(), |p| p.as_ptr()),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    // ShellExecuteW reports success as a value above 32
    if (result as usize) > 32 {
        Ok(())
    } else {
        Err(format!(
            "Windows could not start it (code {}).",
            result as usize
        ))
    }
}

#[cfg(target_os = "macos")]
fn start_with(path: &Path, arg: Option<&str>) -> Result<(), String> {
    let mut cmd = std::process::Command::new("/usr/bin/open");
    match arg {
        // `open -a App url`: the address goes to that app, as a document, not as an option
        Some(a) => cmd.arg("-a").arg(path).arg("--").arg(a),
        None => cmd.arg(path),
    };
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Could not start it: {e}"))?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn start_with(_path: &Path, _arg: Option<&str>) -> Result<(), String> {
    Err("Starting programs is only set up for Windows and macOS.".into())
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))] // only Windows icons are read so far
fn png_data_url(width: u32, height: u32, rgba: &[u8]) -> String {
    let mut out = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut out, width, height);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        let Ok(mut w) = enc.write_header() else {
            return String::new();
        };
        if w.write_image_data(rgba).is_err() {
            return String::new();
        }
    }
    format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(out)
    )
}

/// The program's own icon as a PNG data address, or "" when it cannot be read.
#[cfg(target_os = "windows")]
fn icon_of(path: &Path) -> String {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
    };
    use windows_sys::Win32::Storage::FileSystem::FILE_ATTRIBUTE_NORMAL;
    use windows_sys::Win32::System::Com::{
        CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED,
    };
    use windows_sys::Win32::UI::Shell::{SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON};
    use windows_sys::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, ICONINFO};

    let wide: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    // SAFETY: every handle obtained below is checked before use and released on every path;
    // buffers are sized from the bitmap's own reported dimensions.
    unsafe {
        let com = CoInitializeEx(std::ptr::null(), COINIT_APARTMENTTHREADED as u32);
        let mut info: SHFILEINFOW = std::mem::zeroed();
        let got = SHGetFileInfoW(
            wide.as_ptr(),
            FILE_ATTRIBUTE_NORMAL,
            &mut info,
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        );
        let mut out = String::new();
        if got != 0 && !info.hIcon.is_null() {
            let mut ii: ICONINFO = std::mem::zeroed();
            if GetIconInfo(info.hIcon, &mut ii) != 0 {
                let mut bm: BITMAP = std::mem::zeroed();
                let color = ii.hbmColor;
                if !color.is_null()
                    && GetObjectW(
                        color,
                        std::mem::size_of::<BITMAP>() as i32,
                        (&mut bm as *mut BITMAP).cast(),
                    ) != 0
                {
                    let (w, h) = (bm.bmWidth, bm.bmHeight);
                    if w > 0 && h > 0 && w <= 256 && h <= 256 {
                        let mut bmi: BITMAPINFO = std::mem::zeroed();
                        bmi.bmiHeader = BITMAPINFOHEADER {
                            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                            biWidth: w,
                            biHeight: -h, // top row first
                            biPlanes: 1,
                            biBitCount: 32,
                            biCompression: BI_RGB,
                            ..std::mem::zeroed()
                        };
                        let mut px = vec![0u8; (w * h * 4) as usize];
                        let dc = CreateCompatibleDC(std::ptr::null_mut());
                        if !dc.is_null() {
                            if GetDIBits(
                                dc,
                                color,
                                0,
                                h as u32,
                                px.as_mut_ptr().cast(),
                                &mut bmi,
                                DIB_RGB_COLORS,
                            ) == h
                            {
                                let has_alpha = px.chunks(4).any(|p| p[3] != 0);
                                for p in px.chunks_mut(4) {
                                    p.swap(0, 2); // BGRA -> RGBA
                                    if !has_alpha {
                                        p[3] = 255; // old icons without transparency
                                    }
                                }
                                out = png_data_url(w as u32, h as u32, &px);
                            }
                            DeleteDC(dc);
                        }
                    }
                }
                if !ii.hbmColor.is_null() {
                    DeleteObject(ii.hbmColor);
                }
                if !ii.hbmMask.is_null() {
                    DeleteObject(ii.hbmMask);
                }
            }
            DestroyIcon(info.hIcon);
        }
        if com >= 0 {
            CoUninitialize();
        }
        out
    }
}

#[cfg(any(not(target_os = "windows"), test))]
/// The largest icon at most this many bytes is used (a 256 or 128 px PNG is a few tens of KB).
const ICON_MAX_BYTES: usize = 400 * 1024;

/// macOS: the PNG picture inside the app's `.icns` file, as a data URL. Modern `.icns` files hold
/// PNG images under these types (128, 256 and 512 px; 64 and 32 px retina pairs); the first one
/// found from this list is used, so no image library is needed. Anything else gives "" and the
/// page draws a letter tile.
#[cfg(not(target_os = "windows"))]
fn icon_of(path: &Path) -> String {
    let res = path.join("Contents").join("Resources");
    let Ok(entries) = fs::read_dir(&res) else {
        return String::new();
    };
    let mut icns: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "icns"))
        .collect();
    // the app's own icon is usually named after the app or "AppIcon"; prefer those
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    icns.sort_by_key(|p| {
        let n = p
            .file_stem()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        (n != "appicon" && n != stem, n)
    });
    icns.iter()
        .find_map(|p| fs::read(p).ok().and_then(|b| icns_png(&b)))
        .map(|png| {
            format!(
                "data:image/png;base64,{}",
                base64::engine::general_purpose::STANDARD.encode(png)
            )
        })
        .unwrap_or_default()
}

/// The first PNG image in an `.icns` file, trying these sizes in order.
#[cfg(any(not(target_os = "windows"), test))]
pub fn icns_png(bytes: &[u8]) -> Option<Vec<u8>> {
    const PREFER: [&[u8; 4]; 5] = [b"ic08", b"ic07", b"ic13", b"ic09", b"ic12"];
    const PNG: &[u8] = b"\x89PNG\r\n\x1a\n";
    if bytes.len() < 8 || &bytes[..4] != b"icns" {
        return None;
    }
    let mut found: Vec<(&[u8], &[u8])> = Vec::new();
    let mut at = 8;
    while at + 8 <= bytes.len() {
        let kind = &bytes[at..at + 4];
        let len = u32::from_be_bytes([bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]])
            as usize;
        if len < 8 || at + len > bytes.len() {
            break;
        }
        found.push((kind, &bytes[at + 8..at + len]));
        at += len;
    }
    PREFER.iter().find_map(|want| {
        found
            .iter()
            .find(|(k, data)| *k == *want && data.starts_with(PNG) && data.len() <= ICON_MAX_BYTES)
            .map(|(_, data)| data.to_vec())
    })
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_opera_gx_by_name() {
        assert!(is_opera_gx(Path::new("C:/x/Opera GX Browser.lnk")));
        assert!(is_opera_gx(Path::new("/Applications/Opera GX.app")));
        for p in [
            "C:/x/Opera.lnk",
            "C:/x/Opera GX Uninstall.lnk",
            "C:/x/cmd.exe",
            "C:/x/Not Opera GX.lnk",
        ] {
            assert!(!is_opera_gx(Path::new(p)), "{p}");
        }
    }

    #[test]
    fn only_plain_https_addresses_go_to_opera_gx() {
        let u = |s: &str| tauri::Url::parse(s).unwrap();
        assert_eq!(
            safe_url_arg(&u("https://www.youtube.com/watch?v=abc&t=10")).as_deref(),
            Some("https://www.youtube.com/watch?v=abc&t=10")
        );
        // the parser percent-encodes what a command line could split on
        let spaced = safe_url_arg(&u("https://example.org/a b\"c")).unwrap();
        assert!(!spaced.contains(' ') && !spaced.contains('"'), "{spaced}");
        for bad in [
            "http://example.org/",
            "file:///C:/Windows/system32/cmd.exe",
            "javascript:alert(1)",
        ] {
            assert!(safe_url_arg(&u(bad)).is_none(), "{bad}");
        }
        assert!(safe_url_arg(&u(&format!("https://example.org/{}", "a".repeat(2100)))).is_none());
        assert!(
            safe_url_arg(&u("https://example.org/x|y")).is_none()
                || !safe_url_arg(&u("https://example.org/x|y"))
                    .unwrap()
                    .contains('|')
        );
    }

    #[test]
    fn opera_gx_needs_it_on_the_allowed_list() {
        let dir = std::env::temp_dir().join(format!("helium-gx-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let err = open_url_in_opera_gx(&dir, &tauri::Url::parse("https://example.org/").unwrap())
            .unwrap_err();
        assert!(err.contains("Opera GX was not found"), "{err}");
        let _ = fs::remove_dir_all(&dir);
    }

    use super::*;

    #[test]
    fn only_listed_or_picked_programs_can_start() {
        let dir = std::env::temp_dir().join(format!("helium-launch-{}", std::process::id()));
        let apps = dir.join("apps");
        fs::create_dir_all(apps.join("Games")).expect("dirs");
        for f in [
            "Discord.lnk",
            "Games/Steam.lnk",
            "Uninstall Steam.lnk",
            "notes.txt",
            "Discord.exe",
        ] {
            fs::write(apps.join(f), b"x").expect("file");
        }
        let mut found = Vec::new();
        walk(&apps, SCAN_DEPTH, &mut found);
        let names: BTreeSet<String> = found
            .iter()
            .map(|p| display_name(p))
            .filter(|n| !skip_name(n))
            .collect();
        assert_eq!(
            names.into_iter().collect::<Vec<_>>(),
            ["Discord", "Steam"],
            "no text files, no uninstallers, duplicates once"
        );

        let steam = apps.join("Games/Steam.lnk").to_string_lossy().to_string();
        assert!(!is_allowed(&dir, &steam));
        assert!(open(&dir, &steam).unwrap_err().contains("Only programs"));
        allow(&dir, std::slice::from_ref(&steam)).expect("allow");
        assert!(is_allowed(&dir, &steam));
        assert!(
            !is_allowed(&dir, &format!("{steam} --evil")),
            "exact paths only"
        );
        // allowed, so it gets as far as starting it; on this test machine that is refused
        #[cfg(not(any(target_os = "windows", target_os = "macos")))]
        assert!(open(&dir, &steam)
            .unwrap_err()
            .contains("only set up for Windows and macOS"));
        assert!(
            add_picked(&dir, &apps.join("notes.txt")).is_err(),
            "a text file is not a program"
        );
        assert!(add_picked(&dir, &apps.join("missing.exe")).is_err());
        let picked = add_picked(&dir, &apps.join("Discord.exe")).expect("picked");
        assert_eq!(picked["name"], "Discord");
        assert!(is_allowed(&dir, picked["path"].as_str().unwrap_or("")));
        fs::remove_file(apps.join("Games/Steam.lnk")).expect("rm");
        assert!(open(&dir, &steam).unwrap_err().contains("no longer there"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn icons_are_encoded_as_png() {
        let url = png_data_url(2, 1, &[255, 0, 0, 255, 0, 0, 255, 128]);
        assert!(url.starts_with("data:image/png;base64,iVBORw0KGgo"));
        assert_eq!(
            png_data_url(2, 2, &[0; 4]),
            "",
            "too little data gives no icon"
        );
    }

    #[test]
    fn icns_files_give_their_png_picture() {
        let png = b"\x89PNG\r\n\x1a\nfake-image".to_vec();
        let chunk = |kind: &[u8; 4], data: &[u8]| {
            let mut c = kind.to_vec();
            c.extend(((data.len() + 8) as u32).to_be_bytes());
            c.extend(data);
            c
        };
        let mut body = chunk(b"is32", b"old-style-bitmap");
        body.extend(chunk(b"ic07", &png));
        let mut file = b"icns".to_vec();
        file.extend(((body.len() + 8) as u32).to_be_bytes());
        file.extend(body);
        assert_eq!(icns_png(&file), Some(png));
        assert_eq!(icns_png(b"not an icon"), None);
        let mut broken = file.clone();
        broken.truncate(20);
        assert_eq!(
            icns_png(&broken),
            None,
            "a cut-off file gives nothing, not a panic"
        );
    }
}
