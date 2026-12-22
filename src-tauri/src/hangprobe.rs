//! Diagnostics for window freezes (Windows only): takes a snapshot of the window thread's call
//! stack while it is frozen, so hang.log can say exactly what it was stuck in.
//!
//! The window thread is paused for a few microseconds while its stack is read. Nothing in that
//! window allocates memory (the paused thread might hold the allocator's lock), and stack memory
//! is read with ReadProcessMemory, which fails safely instead of crashing on a bad address.

#[cfg(target_os = "windows")]
use std::sync::atomic::{AtomicU32, Ordering};

#[cfg(target_os = "windows")]
static MAIN_THREAD: AtomicU32 = AtomicU32::new(0);

/// Call once from the window thread (the one that runs the event loop), before it starts.
pub fn remember_window_thread() {
    #[cfg(target_os = "windows")]
    MAIN_THREAD.store(
        unsafe { windows_sys::Win32::System::Threading::GetCurrentThreadId() },
        Ordering::Relaxed,
    );
}

/// The window thread's call stack, innermost first, as "module!symbol+0xoffset" lines.
pub fn window_thread_stack() -> Vec<String> {
    #[cfg(target_os = "windows")]
    {
        let tid = MAIN_THREAD.load(Ordering::Relaxed);
        if tid == 0 {
            return vec![];
        }
        let mut frames = [0u64; 64];
        let n = unsafe { imp::capture(tid, &mut frames) };
        frames[..n]
            .iter()
            .map(|&pc| unsafe { imp::describe(pc) })
            .collect()
    }
    #[cfg(not(target_os = "windows"))]
    vec![]
}

#[cfg(target_os = "windows")]
mod imp {
    use core::ffi::c_void;
    use windows_sys::Win32::{
        Foundation::{CloseHandle, HMODULE},
        System::{
            Diagnostics::Debug::{
                GetThreadContext, ReadProcessMemory, RtlLookupFunctionEntry, RtlVirtualUnwind,
                CONTEXT, CONTEXT_FULL_AMD64, IMAGE_NT_HEADERS64, UNW_FLAG_NHANDLER,
            },
            LibraryLoader::{
                GetModuleFileNameW, GetModuleHandleExW, GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS,
                GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            },
            SystemServices::{IMAGE_DOS_HEADER, IMAGE_EXPORT_DIRECTORY},
            Threading::{
                GetCurrentProcess, OpenThread, ResumeThread, SuspendThread, THREAD_GET_CONTEXT,
                THREAD_QUERY_INFORMATION, THREAD_SUSPEND_RESUME,
            },
        },
    };

    /// Pauses the thread, walks its stack into `out` (no allocation while paused), resumes it.
    pub unsafe fn capture(tid: u32, out: &mut [u64; 64]) -> usize {
        let h = OpenThread(
            THREAD_SUSPEND_RESUME | THREAD_GET_CONTEXT | THREAD_QUERY_INFORMATION,
            0,
            tid,
        );
        if h.is_null() {
            return 0;
        }
        let mut n = 0;
        if SuspendThread(h) != u32::MAX {
            let mut ctx: CONTEXT = core::mem::zeroed();
            ctx.ContextFlags = CONTEXT_FULL_AMD64;
            if GetThreadContext(h, &mut ctx) != 0 {
                while n < out.len() {
                    let pc = ctx.Rip;
                    if pc == 0 {
                        break;
                    }
                    out[n] = pc;
                    n += 1;
                    let mut base = 0u64;
                    let f = RtlLookupFunctionEntry(pc, &mut base, core::ptr::null_mut());
                    if f.is_null() {
                        // leaf function: the return address is on top of the stack
                        let mut ret = 0u64;
                        let mut got = 0usize;
                        let ok = ReadProcessMemory(
                            GetCurrentProcess(),
                            ctx.Rsp as *const c_void,
                            &mut ret as *mut u64 as *mut c_void,
                            8,
                            &mut got,
                        );
                        if ok == 0 || got != 8 {
                            break;
                        }
                        ctx.Rip = ret;
                        ctx.Rsp += 8;
                    } else {
                        let mut handler: *mut c_void = core::ptr::null_mut();
                        let mut frame = 0u64;
                        RtlVirtualUnwind(
                            UNW_FLAG_NHANDLER,
                            base,
                            pc,
                            f,
                            &mut ctx,
                            &mut handler,
                            &mut frame,
                            core::ptr::null_mut(),
                        );
                    }
                }
            }
            ResumeThread(h);
        }
        CloseHandle(h);
        n
    }

    /// "module.dll!NearestExport+0x12" for system DLLs, "Calendar.exe+0x1a2b3c" for the app itself.
    pub unsafe fn describe(pc: u64) -> String {
        let mut module: HMODULE = core::ptr::null_mut();
        let found = GetModuleHandleExW(
            GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            pc as *const u16,
            &mut module,
        );
        if found == 0 || module.is_null() {
            return format!("0x{pc:x}");
        }
        let mut buf = [0u16; 260];
        let len = GetModuleFileNameW(module, buf.as_mut_ptr(), buf.len() as u32) as usize;
        let path = String::from_utf16_lossy(&buf[..len.min(buf.len())]);
        let name = path.rsplit(['\\', '/']).next().unwrap_or(&path).to_string();
        let base = module as u64;
        let rva = (pc - base) as u32;
        match nearest_export(base, rva) {
            Some((sym, at)) if !name.eq_ignore_ascii_case("calendar.exe") => {
                format!("{name}!{sym}+0x{:x}", rva - at)
            }
            _ => format!("{name}+0x{rva:x}"),
        }
    }

    /// Nearest exported function at or before `rva`, read from the loaded module's export table.
    unsafe fn nearest_export(base: u64, rva: u32) -> Option<(String, u32)> {
        let dos = &*(base as *const IMAGE_DOS_HEADER);
        if dos.e_magic != 0x5A4D {
            return None;
        }
        let nt = &*((base + dos.e_lfanew as u64) as *const IMAGE_NT_HEADERS64);
        if nt.Signature != 0x4550 {
            return None;
        }
        let dir = nt.OptionalHeader.DataDirectory[0]; // exports
        if dir.VirtualAddress == 0 || dir.Size == 0 {
            return None;
        }
        let exp = &*((base + dir.VirtualAddress as u64) as *const IMAGE_EXPORT_DIRECTORY);
        let funcs = (base + exp.AddressOfFunctions as u64) as *const u32;
        let names = (base + exp.AddressOfNames as u64) as *const u32;
        let ords = (base + exp.AddressOfNameOrdinals as u64) as *const u16;
        let mut best: Option<(u32, u32)> = None; // (function rva, name index)
        for i in 0..exp.NumberOfNames.min(65535) {
            let ord = *ords.add(i as usize) as u32;
            if ord >= exp.NumberOfFunctions {
                continue;
            }
            let f = *funcs.add(ord as usize);
            if f <= rva && best.is_none_or(|(b, _)| f > b) {
                best = Some((f, i));
            }
        }
        let (at, i) = best?;
        let name_ptr = (base + *names.add(i as usize) as u64) as *const u8;
        let mut len = 0;
        while len < 120 && *name_ptr.add(len) != 0 {
            len += 1;
        }
        let sym = String::from_utf8_lossy(core::slice::from_raw_parts(name_ptr, len)).into_owned();
        Some((sym, at))
    }
}
