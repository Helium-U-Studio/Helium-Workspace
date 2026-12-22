# 003: Reminders need the app running (tray background mode)

**Context.** Notifications only fire while a process runs.
**Decision.** Closing the window keeps the app in the tray; offer "Start with Windows / Open at login" on first run; state the limit in Settings.
**Alternatives.** OS-scheduled notifications (no chime or Snooze for alarms; macOS needs a properly signed app).
**Consequences.** Nothing fires after Quit or while the computer sleeps; missed alarms are reported at next start. Quick capture can build on the same running process. Status: accepted; the first-run prompt is not yet built.
