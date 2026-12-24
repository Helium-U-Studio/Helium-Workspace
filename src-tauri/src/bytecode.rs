//! 3.5.0: compiled code for Library › Code's bytecode view, from compilers the person has installed.
//!
//! Luau does not come through here: luau-lsp, which ships with Helium, answers for it. Python and
//! Rust are only compiled, never run: Python's `compile()` and `dis` read the text without starting
//! it, and `rustc` is given one file and asked for its middle form or assembly. The text goes in by
//! stdin, no shell is used, the program is found by its full path, and it is stopped after
//! `TIME_MAX`. Nothing is written but what rustc puts in a folder of ours, which is deleted.

use std::{
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::{Duration, Instant},
};

const TEXT_MAX: usize = 1 << 20;
const OUT_MAX: u64 = 4 << 20;
const TIME_MAX: Duration = Duration::from_secs(20);
const POLL: Duration = Duration::from_millis(20);

/// Prints the bytecode of the program on stdin in the form luau-lsp uses: a heading for each
/// function, the source line, then its instructions. `compile` does not run what it reads.
const PYTHON: &str = r#"
import sys, dis, types, warnings
warnings.simplefilter('ignore')
src = sys.stdin.buffer.read().decode('utf-8', 'replace')
try:
    top = compile(src, 'file', 'exec', dont_inherit=True, optimize=int(sys.argv[1]))
except (SyntaxError, ValueError) as e:
    print('SyntaxError(%d,%d): %s' % (getattr(e, 'lineno', 1) or 1, getattr(e, 'offset', 1) or 1, getattr(e, 'msg', str(e))))
    sys.exit(0)
rows, todo, n, out = src.splitlines(), [top], 0, []
while todo:
    c = todo.pop(0)
    out.append('Function %d (%s):' % (n, getattr(c, 'co_qualname', c.co_name))); n += 1
    was = None
    for i in dis.get_instructions(c):
        line = getattr(i, 'line_number', None) if hasattr(i, 'line_number') else i.starts_line
        if line and line is not True and line != was:
            was = line
            out.append('%5d: %s' % (line, rows[line - 1] if 0 < line <= len(rows) else ''))
        arg = '' if i.arg is None else ('%-5s %s' % (i.arg, ('(%s)' % i.argrepr) if i.argrepr else ''))
        out.append('%s %4d  %-24s %s' % ('>>' if i.is_jump_target else '  ', i.offset, i.opname, arg))
    out.append('')
    todo = [k for k in c.co_consts if isinstance(k, types.CodeType)] + todo
sys.stdout.buffer.write('\n'.join(out).encode('utf-8', 'replace'))
"#;

/// Which program, and what it is asked for. Anything else is refused.
fn plan(lang: &str, form: &str, level: u8, dir: &Path) -> Result<(PathBuf, Vec<String>), String> {
    let level = level.min(3);
    match (lang, form) {
        ("python", "bytecode") => {
            let program = ["python3", "python", "py"]
                .iter()
                .find_map(|n| real_program(n, &[]))
                .ok_or("Python is not installed here. Get it from python.org; Helium only needs it for this view.")?;
            Ok((
                program,
                ["-I", "-S", "-X", "utf8", "-c", PYTHON]
                    .map(String::from)
                    .into_iter()
                    .chain([level.min(2).to_string()])
                    .collect(),
            ))
        }
        ("rust", "mir" | "asm") => {
            let cargo: Vec<PathBuf> = crate::lsp::home()
                .map(|h| h.join(".cargo").join("bin"))
                .into_iter()
                .collect();
            let program = real_program("rustc", &cargo).ok_or("Rust is not installed here. Get it from rustup.rs; Helium only needs it for this view.")?;
            let args = [
                "--crate-type",
                "lib",
                "--crate-name",
                "file",
                "--edition",
                "2021",
                "--cap-lints",
                "allow",
                "--color",
                "never",
                "-C",
                &format!("opt-level={level}"),
                // small functions too, which rustc else leaves for other crates to inline
                "-C",
                "link-dead-code=yes",
                "--emit",
                form,
                "-o",
            ]
            .map(String::from);
            Ok((
                program,
                args.into_iter()
                    .chain([dir.join("out").to_string_lossy().into_owned(), "-".into()])
                    .collect(),
            ))
        }
        _ => Err("Helium cannot show compiled code for this language.".into()),
    }
}

/// A program on this computer. Windows puts empty stand-ins in `WindowsApps` that open the Store
/// instead of starting anything: those do not count.
fn real_program(name: &str, extra: &[PathBuf]) -> Option<PathBuf> {
    crate::lsp::find_program(name, extra).filter(|p| {
        !p.to_string_lossy()
            .to_lowercase()
            .contains("\\windowsapps\\")
    })
}

/// The compiled form of `text`, or a sentence that says why not. Blocks for up to `TIME_MAX`: call
/// it from an async command.
pub fn compile(lang: &str, form: &str, level: u8, text: &str) -> Result<String, String> {
    if text.len() > TEXT_MAX {
        return Err("This file is too long for the bytecode view (over 1 MB).".into());
    }
    let dir = std::env::temp_dir().join(format!(
        "helium-bytecode-{}-{:x}",
        std::process::id(),
        Instant::now().elapsed().as_nanos() ^ text.len() as u128 ^ (text.as_ptr() as usize as u128)
    ));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let r =
        plan(lang, form, level, &dir).and_then(|(program, args)| run(&program, &args, text, &dir));
    let r = r.and_then(|(out, err)| match (lang, std::fs::read(dir.join("out"))) {
        ("rust", Ok(b)) if form == "asm" => Ok(tidy(&String::from_utf8_lossy(&b))),
        ("rust", Ok(b)) => Ok(String::from_utf8_lossy(&b).into_owned()),
        ("rust", Err(_)) => Ok(rust_error(&err)),
        _ if out.is_empty() => Err(err
            .lines()
            .last()
            .unwrap_or("The compiler said nothing.")
            .chars()
            .take(300)
            .collect()),
        _ => Ok(out),
    });
    let _ = std::fs::remove_dir_all(&dir);
    r
}

/// Assembly without the lines meant for the assembler (sections, alignment, unwinding).
fn tidy(asm: &str) -> String {
    const NOISE: [&str; 18] = [
        ".cfi",
        ".section",
        ".text",
        ".p2align",
        ".type",
        ".size",
        ".ident",
        ".file",
        ".globl",
        ".seh",
        ".def",
        ".scl",
        ".endef",
        ".intel_syntax",
        ".build_version",
        ".subsections",
        ".hidden",
        ".addrsig",
    ];
    asm.lines()
        .filter(|l| !NOISE.iter().any(|n| l.trim_start().starts_with(n)))
        .collect::<Vec<_>>()
        .join("\n")
}

/// The first mistake rustc found, as `SyntaxError(line,column): what`.
fn rust_error(err: &str) -> String {
    let what = err
        .lines()
        .find(|l| l.starts_with("error"))
        .unwrap_or("error: it does not compile");
    let what = what.split_once(": ").map_or(what, |x| x.1);
    let at = err
        .lines()
        .find_map(|l| l.trim().strip_prefix("--> <anon>:"));
    let mut n = at
        .unwrap_or("1:1")
        .split(':')
        .map(|x| x.parse::<u32>().unwrap_or(1));
    format!(
        "SyntaxError({},{}): {what}",
        n.next().unwrap_or(1),
        n.next().unwrap_or(1)
    )
}

fn run(
    program: &Path,
    args: &[String],
    text: &str,
    dir: &Path,
) -> Result<(String, String), String> {
    let mut cmd = Command::new(program);
    cmd.args(args)
        .current_dir(dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("The compiler could not start ({e})."))?;
    // each pipe has its own thread, so that none can fill up and stop the others; all of them end
    // when the program does, and it is stopped below if it does not
    let (mut input, body) = (child.stdin.take(), text.as_bytes().to_vec());
    let feed = std::thread::spawn(move || {
        if let Some(i) = input.as_mut() {
            let _ = i.write_all(&body);
        }
    });
    let out = child.stdout.take().map(reader);
    let err = child.stderr.take().map(reader);
    let start = Instant::now();
    let ended = loop {
        match child.try_wait() {
            Ok(Some(_)) => break true,
            Ok(None) if start.elapsed() < TIME_MAX => std::thread::sleep(POLL),
            _ => break false,
        }
    };
    if !ended {
        let _ = child.kill();
        let _ = child.wait();
    }
    let _ = feed.join();
    let text = |h: Option<std::thread::JoinHandle<Vec<u8>>>| {
        String::from_utf8_lossy(&h.and_then(|h| h.join().ok()).unwrap_or_default()).into_owned()
    };
    let (out, err) = (text(out), text(err));
    if ended {
        Ok((out, err))
    } else {
        Err("The compiler took too long and was stopped.".into())
    }
}

fn reader<R: Read + Send + 'static>(r: R) -> std::thread::JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut v = Vec::new();
        let mut r = r;
        let _ = r.by_ref().take(OUT_MAX).read_to_end(&mut v);
        // the rest is read and thrown away: a program with a full pipe would never end
        let _ = std::io::copy(&mut r, &mut std::io::sink());
        v
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn python_is_compiled_and_not_run() {
        if real_program("python3", &[]).is_none() {
            return;
        }
        let mark = std::env::temp_dir().join(format!("helium-ran-{}", std::process::id()));
        let src = format!(
            "open({:?}, 'w').write('x')\ndef add(a, b):\n    return a + b\n",
            mark.to_string_lossy()
        );
        let t = compile("python", "bytecode", 0, &src).unwrap();
        assert!(
            t.contains("Function 0 (<module>):")
                && t.contains("(add):")
                && t.contains("    3:     return a + b"),
            "{t}"
        );
        assert!(!mark.exists(), "the program was read, not started");
        assert!(compile("python", "bytecode", 0, "def (:\n")
            .unwrap()
            .starts_with("SyntaxError(1,"));
        assert!(
            compile("python", "bytecode", 0, &"x = 1\n".repeat(40000)).is_ok(),
            "a long listing does not get stuck"
        );
    }

    #[test]
    fn rust_gives_its_middle_form_and_its_mistakes() {
        let cargo: Vec<PathBuf> = crate::lsp::home()
            .map(|h| h.join(".cargo").join("bin"))
            .into_iter()
            .collect();
        if real_program("rustc", &cargo).is_none() {
            return;
        }
        let ok = "pub fn add(a: i32, b: i32) -> i32 { a.wrapping_add(b) }";
        assert!(compile("rust", "mir", 0, ok).unwrap().contains("fn add("));
        assert!(compile("rust", "asm", 2, ok).unwrap().contains("ret"));
        let bad = compile("rust", "mir", 0, "\npub fn f() -> i32 { \"x\" }").unwrap();
        assert!(bad.starts_with("SyntaxError(2,"), "{bad}");
    }

    #[test]
    fn only_these_forms_are_known() {
        for (l, f) in [
            ("rust", "link"),
            ("python", "exec"),
            ("sh", "bytecode"),
            ("rust", "--emit=link"),
        ] {
            assert!(compile(l, f, 0, "").is_err(), "{l} {f}");
        }
    }
}
