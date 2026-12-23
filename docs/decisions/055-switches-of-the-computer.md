# 055: Switches of the computer, through each system's own ways

Date: 2026-12-23 (3.4.0).

## Context
The owner wants Wi-Fi, Bluetooth, airplane mode, sound per program, the microphone and brightness in the Control Centre and
Widgets, as on a Mac.

## Decision
- One module, `system.rs`: read, set, let go. What a computer does not allow is `null`, and the page leaves it out.
- **Windows**: WinRT `Radio` for Wi-Fi and Bluetooth, Core Audio for sound, microphone and programs, WMI for a laptop's screen
  and DDC/CI for a monitor, `SetThreadExecutionState` for keep awake. These come from the `windows` crates already in the build;
  nothing runs as administrator.
- **macOS**: `networksetup`, `osascript`, `pmset`, `caffeinate`, by fixed paths with fixed words. No private frameworks.
- **Airplane mode** is Helium's own: Windows has no public way to press its button. It turns Wi-Fi and Bluetooth off and
  brings back those that were on.
- It is asked only while something shows it: every 4 seconds, and a monitor once a minute because its cable is slow.

## Alternatives considered
- Private Apple frameworks for Bluetooth and brightness: can break with any macOS update.
- Pressing Windows' airplane key: it only flips, and nothing says which way it went.
- Events instead of asking: several COM listeners for something that is on screen for seconds.

## Consequences
- Windows' own airplane button does not light up.
- Mobile data is not touched by airplane mode.
- Some monitors need DDC/CI turned on, some do not have it; then there is no brightness slider.
- An assistant connected over MCP cannot use any of this.
