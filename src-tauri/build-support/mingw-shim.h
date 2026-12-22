/* Force-included into whisper.cpp's C files for the Windows build made with MinGW-w64 13
 * (CFLAGS_x86_64_pc_windows_gnu, see docs/RELEASE.md). Those headers lack the Windows 11
 * thread power-throttling definitions that ggml-cpu.c uses; Microsoft documents them in
 * processthreadsapi.h (SetThreadInformation, THREAD_POWER_THROTTLING_STATE). Nothing here
 * applies when the headers already have them. */
#ifndef HELIUM_MINGW_SHIM_H
#define HELIUM_MINGW_SHIM_H
#if defined(_WIN32) && defined(__MINGW32__)
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#ifndef THREAD_POWER_THROTTLING_CURRENT_VERSION
typedef struct _THREAD_POWER_THROTTLING_STATE {
    ULONG Version;
    ULONG ControlMask;
    ULONG StateMask;
} THREAD_POWER_THROTTLING_STATE;
#define THREAD_POWER_THROTTLING_CURRENT_VERSION 1
#define THREAD_POWER_THROTTLING_EXECUTION_SPEED 0x1
#endif
#endif
#endif
