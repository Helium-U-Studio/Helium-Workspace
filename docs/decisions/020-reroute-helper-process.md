# 020: The YouTube re-route captures in a helper process

## Context
2.7 test 3 ran the process-loopback capture (decision 017) on a thread inside Helium. On the tester's PC, switching it on closed Helium at once, with nothing in crash.log: a native crash in the Windows audio calls (an access violation or a fail-fast) never reaches the Rust panic hook. The setting is saved and starts itself 1.5 s after launch, so Helium closed at every start. The calls could not be run on real Windows hardware during development, so the exact failing call is not known yet.

## Decision
The capture runs in a helper process: Helium's own exe started with `--reroute-helper capture <helium pid> <mute>`. `main` checks for that argument first and never starts the app in the helper. The helper writes raw PCM to stdout and `stage:` / `error:` lines to stderr, and stops when its stdin closes (so it also stops when Helium ends). Helium plays the sound from its own process, keeps the helper's lines in reroute.log, and reports how the helper ended (exit code named). A crash guard file (`reroute.starting`) switches the setting off at the next launch if Helium itself closed during a re-route.

## Alternatives considered
- Fixing the call in place: not possible to verify without the hardware, and any future native fault would close Helium again.
- Playing the sound from the helper too: Discord's window share only hears the window's own process, so the sound must come out of Helium.exe.
- Restarting a failed helper automatically: could loop on a PC where the capture always fails; it is restarted only when the person switches it on again.

## Consequences
- A native fault in the capture now costs one helper process, not the app. reroute.log names the step it reached, which finds the failing call.
- About 192 KB/s through a pipe and one extra short-lived process; nothing is written to disk but the capped log.
- If the crash is in the playback (rodio, in Helium) rather than the capture, Helium can still close, but the guard stops it repeating, and reroute.log shows that the helper had reached "sound arriving".
