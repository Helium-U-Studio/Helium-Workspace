//! Developer links (2.8b): hands a project folder, or a file in it, to VS Code or GitHub Desktop.
//!
//! How each program is started, and why (checked 18 Dec 2026):
//! - **VS Code**: its own program is started with the path as an argument (`Code.exe <folder>`,
//!   `--goto <file>:<line>`), the same thing its `code` command does. Not `vscode://file/…`: that
//!   link makes VS Code ask "An external application wants to open …" every time, and needs the
//!   path percent-encoded.
//! - **GitHub Desktop**: `GitHubDesktop.exe --cli-open=<folder>` and `--cli-clone=<url>`, which is
//!   exactly what its own `github` command sends (read in desktop/desktop `app/src/cli/main.ts`).
//!   On a Mac: `open -n "GitHub Desktop.app" --args …`, the same as that file does there.
//!   Not `x-github-client://openRepo/…`: that link takes a remote URL, not a folder on this PC.
//!
//! Every path comes from `projects::resolve` (inside a project, canonical, absolute), so it never
//! starts with `-` and cannot be read as an option. Programs get an argument list; no shell, no
//! `.cmd` or `.bat` file is ever run. Program locations come from the system (the registry entry
//! the program wrote for its own link scheme, or its standard install folder), never from the page.

use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub const VSCODE_DOWNLOAD: &str = "https://code.visualstudio.com/download";
pub const GITHUB_DESKTOP_DOWNLOAD: &str = "https://desktop.github.com/";
/// Highest line number accepted for "open at line".
pub const MAX_LINE: u32 = 10_000_000;
const MAX_URL: usize = 2000;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Tool {
    VsCode,
    GitHubDesktop,
}

impl Tool {
    pub fn name(self) -> &'static str {
        match self {
            Tool::VsCode => "VS Code",
            Tool::GitHubDesktop => "GitHub Desktop",
        }
    }
    fn key(self) -> &'static str {
        match self {
            Tool::VsCode => "vscode",
            Tool::GitHubDesktop => "github-desktop",
        }
    }
    fn download(self) -> &'static str {
        match self {
            Tool::VsCode => VSCODE_DOWNLOAD,
            Tool::GitHubDesktop => GITHUB_DESKTOP_DOWNLOAD,
        }
    }
}

/// The answer the page gets when a program is not there: not an error, a message with a way on.
pub fn not_installed(tool: Tool) -> Value {
    let extra = if tool == Tool::GitHubDesktop && cfg!(not(any(windows, target_os = "macos"))) {
        " GitHub Desktop is made for Windows and macOS only."
    } else {
        ""
    };
    json!({
        "missing": tool.key(),
        "message": format!("{} does not seem to be installed on this computer.{extra}", tool.name()),
        "download": tool.download(),
    })
}

#[cfg_attr(not(windows), allow(dead_code))] // read from the registry on Windows only; tested everywhere
/// The program from a registry command line such as `"C:\…\Code.exe" --open-url -- "%1"`.
pub fn exe_from_command(cmd: &str) -> Option<PathBuf> {
    let cmd = cmd.trim();
    let exe = if let Some(rest) = cmd.strip_prefix('"') {
        &rest[..rest.find('"')?]
    } else {
        cmd.split_whitespace().next()?
    };
    (!exe.is_empty()).then(|| PathBuf::from(exe))
}

#[cfg_attr(not(windows), allow(dead_code))]
fn file_name_is(p: &Path, want: &str) -> bool {
    p.file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.eq_ignore_ascii_case(want))
}

#[cfg(windows)]
fn registry_default(root: windows_sys::Win32::System::Registry::HKEY, sub: &str) -> Option<String> {
    use windows_sys::Win32::System::Registry::{RegGetValueW, RRF_RT_REG_EXPAND_SZ, RRF_RT_REG_SZ};
    let sub: Vec<u16> = sub.encode_utf16().chain(std::iter::once(0)).collect();
    let mut buf = vec![0u16; 2048];
    let mut bytes = (buf.len() * 2) as u32;
    // SAFETY: `sub` is NUL-terminated and outlives the call; `buf` is `bytes` long; a null value
    // name asks for the key's default value. RegGetValueW NUL-terminates what it writes.
    let r = unsafe {
        RegGetValueW(
            root,
            sub.as_ptr(),
            std::ptr::null(),
            RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ,
            std::ptr::null_mut(),
            buf.as_mut_ptr().cast(),
            &mut bytes,
        )
    };
    if r != 0 {
        return None;
    }
    let len = (bytes as usize / 2).min(buf.len());
    let s = String::from_utf16_lossy(&buf[..len]);
    Some(s.trim_end_matches('\0').to_string())
}

/// The program a link scheme opens, from HKCU then HKLM, if it is the one we expect.
#[cfg(windows)]
fn from_scheme(scheme: &str, exe_name: &str) -> Option<PathBuf> {
    use windows_sys::Win32::System::Registry::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    let sub = format!(r"Software\Classes\{scheme}\shell\open\command");
    [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE]
        .into_iter()
        .filter_map(|root| registry_default(root, &sub))
        .filter_map(|c| exe_from_command(&c))
        .find(|p| file_name_is(p, exe_name) && p.is_file())
}

#[cfg_attr(not(any(windows, target_os = "macos")), allow(dead_code))]
fn env_path(var: &str, rest: &str) -> Option<PathBuf> {
    std::env::var_os(var).map(|v| PathBuf::from(v).join(rest))
}

/// Scripted tests only: pretend VS Code ([0]) or GitHub Desktop ([1]) is not installed.
#[cfg(feature = "e2e")]
pub static TEST_HIDE: [std::sync::atomic::AtomicBool; 2] = [
    std::sync::atomic::AtomicBool::new(false),
    std::sync::atomic::AtomicBool::new(false),
];

#[cfg(feature = "e2e")]
fn test_override(tool: Tool) -> Option<Option<PathBuf>> {
    if TEST_HIDE[tool as usize].load(std::sync::atomic::Ordering::Relaxed) {
        return Some(None);
    }
    let var = match tool {
        Tool::VsCode => "CAL_TEST_VSCODE",
        Tool::GitHubDesktop => "CAL_TEST_GHDESKTOP",
    };
    // set but empty means "pretend it is not installed"
    std::env::var(var)
        .ok()
        .map(|v| (!v.is_empty()).then(|| PathBuf::from(v)))
}

/// Where the program is, or `None` when it is not installed.
pub fn find(tool: Tool) -> Option<PathBuf> {
    #[cfg(feature = "e2e")]
    if let Some(p) = test_override(tool) {
        return p;
    }
    let candidates: Vec<PathBuf> = match tool {
        Tool::VsCode => {
            #[cfg(windows)]
            {
                if let Some(p) = from_scheme("vscode", "Code.exe") {
                    return Some(p);
                }
                [
                    env_path("LOCALAPPDATA", r"Programs\Microsoft VS Code\Code.exe"),
                    env_path("ProgramFiles", r"Microsoft VS Code\Code.exe"),
                    env_path("ProgramFiles(x86)", r"Microsoft VS Code\Code.exe"),
                ]
                .into_iter()
                .flatten()
                .collect()
            }
            #[cfg(target_os = "macos")]
            {
                const BIN: &str = "Visual Studio Code.app/Contents/Resources/app/bin/code";
                [
                    Some(PathBuf::from("/Applications").join(BIN)),
                    env_path("HOME", &format!("Applications/{BIN}")),
                ]
                .into_iter()
                .flatten()
                .collect()
            }
            #[cfg(not(any(windows, target_os = "macos")))]
            {
                [
                    "/usr/bin/code",
                    "/usr/share/code/bin/code",
                    "/snap/bin/code",
                ]
                .into_iter()
                .map(PathBuf::from)
                .collect()
            }
        }
        Tool::GitHubDesktop => {
            #[cfg(windows)]
            {
                if let Some(p) = from_scheme("x-github-client", "GitHubDesktop.exe") {
                    return Some(p);
                }
                env_path("LOCALAPPDATA", r"GitHubDesktop\GitHubDesktop.exe")
                    .into_iter()
                    .collect()
            }
            #[cfg(target_os = "macos")]
            {
                [
                    Some(PathBuf::from("/Applications/GitHub Desktop.app")),
                    env_path("HOME", "Applications/GitHub Desktop.app"),
                ]
                .into_iter()
                .flatten()
                .collect()
            }
            #[cfg(not(any(windows, target_os = "macos")))]
            {
                Vec::new()
            }
        }
    };
    candidates.into_iter().find(|p| p.exists())
}

/// An argument that holds a path: absolute, so it cannot look like an option, and no NUL.
fn path_arg(p: &Path) -> Result<String, String> {
    let s = p.to_string_lossy().to_string();
    if s.is_empty() || s.starts_with('-') || s.contains('\0') || !p.is_absolute() {
        return Err("That path cannot be handed to another program.".into());
    }
    Ok(s)
}

/// VS Code's arguments: the folder, and the file at a line when one is given (`--goto` wants
/// `file:line`; it reads the number after the last colon, so Windows drive letters are fine).
pub fn vscode_args(
    root: &Path,
    file: Option<&Path>,
    line: Option<u32>,
) -> Result<Vec<String>, String> {
    let mut args = vec![path_arg(root)?];
    if let Some(f) = file {
        let f = path_arg(f)?;
        match line {
            Some(n) if (1..=MAX_LINE).contains(&n) => {
                args.push("--goto".into());
                args.push(format!("{f}:{n}"));
            }
            Some(_) => return Err(format!("Give a line from 1 to {MAX_LINE}.")),
            None => args.push(f),
        }
    }
    Ok(args)
}

/// A repository address for "Clone in GitHub Desktop": `owner/name`, or an https address made of
/// plain characters (nothing a command line could split on).
pub fn clone_url(text: &str) -> Result<String, String> {
    let t = text.trim();
    let bad =
        || "Give an https address, like https://github.com/owner/repo, or owner/repo.".to_string();
    let simple = |s: &str| {
        !s.is_empty()
            && s.len() <= 100
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
    };
    if let Some((owner, name)) = t.split_once('/') {
        if !t.contains(':')
            && simple(owner)
            && simple(name.trim_end_matches(".git"))
            && !owner.starts_with('.')
            && !name.starts_with('.')
        {
            return Ok(format!("https://github.com/{owner}/{name}"));
        }
    }
    // refused as typed, before the parser could percent-encode them into something harmless
    if t.chars()
        .any(|c| c.is_whitespace() || c.is_control() || matches!(c, '"' | '\'' | '`'))
    {
        return Err(bad());
    }
    let url = tauri::Url::parse(t).map_err(|_| bad())?;
    let s = url.as_str();
    let ok = url.scheme() == "https"
        && url.host_str().is_some_and(|h| !h.is_empty())
        && url.username().is_empty()
        && url.password().is_none()
        && s.len() <= MAX_URL
        && s.bytes().all(|b| {
            b.is_ascii_graphic() && !matches!(b, b'"' | b'\\' | b'^' | b'`' | b'<' | b'>' | b'|')
        });
    if ok {
        Ok(s.to_string())
    } else {
        Err(bad())
    }
}

pub fn github_desktop_open_args(root: &Path) -> Result<Vec<String>, String> {
    Ok(vec![format!("--cli-open={}", path_arg(root)?)])
}

pub fn github_desktop_clone_args(url: &str) -> Result<Vec<String>, String> {
    Ok(vec![format!("--cli-clone={}", clone_url(url)?)])
}

/// Starts a program with an argument list (no shell) and lets it run on its own. A thread waits
/// for it so it never lingers as a finished-but-unreaped process.
pub fn launch(tool: Tool, program: &Path, args: &[String]) -> Result<(), String> {
    #[cfg(windows)]
    if !program
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("exe"))
    {
        return Err(format!(
            "{} was found, but not as a program file.",
            tool.name()
        ));
    }
    let mut cmd = mac_wrapper(tool, program, args);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP: not tied to Helium's console or Ctrl+C
        cmd.creation_flags(0x0000_0008 | 0x0000_0200);
    }
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("{} could not be started: {e}", tool.name()))?;
    std::thread::Builder::new()
        .name("devlink-wait".into())
        .spawn(move || {
            let _ = child.wait();
        })
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// On a Mac GitHub Desktop is an app bundle, started through `open`, the way its own command
/// does it. Everything else is started directly.
fn mac_wrapper(tool: Tool, program: &Path, args: &[String]) -> Command {
    let is_bundle = program.extension().is_some_and(|e| e == "app");
    if cfg!(target_os = "macos") && tool == Tool::GitHubDesktop && is_bundle {
        let mut c = Command::new("/usr/bin/open");
        c.arg("-n").arg(program).arg("--args").args(args);
        c
    } else {
        let mut c = Command::new(program);
        c.args(args);
        c
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_commands_give_the_program() {
        assert_eq!(
            exe_from_command(
                r#""C:\Users\L\AppData\Local\Programs\Microsoft VS Code\Code.exe" --open-url -- "%1""#
            ),
            Some(PathBuf::from(
                r"C:\Users\L\AppData\Local\Programs\Microsoft VS Code\Code.exe"
            ))
        );
        assert_eq!(
            exe_from_command(r#"C:\GH\app-3.5.0\GitHubDesktop.exe --protocol-launcher "%1""#),
            Some(PathBuf::from(r"C:\GH\app-3.5.0\GitHubDesktop.exe"))
        );
        assert_eq!(exe_from_command(r#""unterminated"#), None);
        assert_eq!(exe_from_command("   "), None);
        #[cfg(windows)]
        assert!(file_name_is(Path::new(r"C:\x\code.EXE"), "Code.exe"));
        #[cfg(not(windows))]
        assert!(file_name_is(Path::new("/x/code.EXE"), "Code.exe"));
    }

    #[test]
    fn vscode_arguments() {
        let root = std::env::temp_dir();
        let file = root.join("main.lua");
        let r = root.to_string_lossy().to_string();
        let f = file.to_string_lossy().to_string();
        assert_eq!(vscode_args(&root, None, None).unwrap(), vec![r.clone()]);
        assert_eq!(
            vscode_args(&root, Some(&file), None).unwrap(),
            vec![r.clone(), f.clone()]
        );
        assert_eq!(
            vscode_args(&root, Some(&file), Some(42)).unwrap(),
            vec![r, "--goto".into(), format!("{f}:42")]
        );
        assert!(vscode_args(&root, Some(&file), Some(0)).is_err());
        assert!(vscode_args(&root, Some(&file), Some(MAX_LINE + 1)).is_err());
        assert!(vscode_args(Path::new("relative"), None, None).is_err());
        assert!(vscode_args(Path::new("--inspect=1"), None, None).is_err());
    }

    #[test]
    fn clone_addresses() {
        assert_eq!(
            clone_url("example-studio/SkyArena").unwrap(),
            "https://github.com/example-studio/SkyArena"
        );
        assert_eq!(
            clone_url(" https://github.com/a/b.git ").unwrap(),
            "https://github.com/a/b.git"
        );
        assert_eq!(
            clone_url("https://gitlab.com/a/b").unwrap(),
            "https://gitlab.com/a/b"
        );
        for bad in [
            "http://github.com/a/b",
            "file:///C:/x",
            "git@github.com:a/b.git",
            "https://user:pw@github.com/a/b",
            "a/b c",
            "../x",
            "a/b/c",
            "https://github.com/a/b\" --x",
            "",
            "--cli-open=C:/",
        ] {
            assert!(clone_url(bad).is_err(), "{bad} should be refused");
        }
        assert_eq!(
            github_desktop_clone_args("a/b").unwrap(),
            vec!["--cli-clone=https://github.com/a/b".to_string()]
        );
        let root = std::env::temp_dir();
        assert_eq!(
            github_desktop_open_args(&root).unwrap(),
            vec![format!("--cli-open={}", root.to_string_lossy())]
        );
    }

    #[test]
    fn not_installed_has_a_way_on() {
        let v = not_installed(Tool::VsCode);
        assert_eq!(v["missing"], "vscode");
        assert_eq!(v["download"], VSCODE_DOWNLOAD);
        assert!(v["message"]
            .as_str()
            .unwrap()
            .starts_with("VS Code does not seem to be installed"));
        assert_eq!(
            not_installed(Tool::GitHubDesktop)["download"],
            GITHUB_DESKTOP_DOWNLOAD
        );
    }

    #[cfg(unix)]
    #[test]
    fn launch_runs_the_program_with_its_arguments_and_no_shell() {
        use std::os::unix::fs::PermissionsExt;
        let d = std::env::temp_dir().join(format!("helium-devlink-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let log = d.join("args.txt");
        let prog = d.join("stand-in");
        std::fs::write(
            &prog,
            format!(
                "#!/bin/sh\nfor a in \"$@\"; do printf '%s\\n' \"$a\"; done > '{}'\n",
                log.display()
            ),
        )
        .unwrap();
        std::fs::set_permissions(&prog, std::fs::Permissions::from_mode(0o755)).unwrap();
        // shell characters arrive as plain text: nothing runs them
        let args = vec![
            "/tmp/a b; touch /tmp/helium-pwned".to_string(),
            "--goto".into(),
        ];
        launch(Tool::VsCode, &prog, &args).unwrap();
        for _ in 0..50 {
            if std::fs::read_to_string(&log)
                .map(|t| t.lines().count() == 2)
                .unwrap_or(false)
            {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(50));
        }
        assert_eq!(
            std::fs::read_to_string(&log).unwrap(),
            "/tmp/a b; touch /tmp/helium-pwned\n--goto\n"
        );
        assert!(!Path::new("/tmp/helium-pwned").exists());
        assert!(launch(Tool::VsCode, &d.join("not-there"), &[]).is_err());
    }
}
