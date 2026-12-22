# 017: YouTube in Discord window shares by process loopback (Windows)

## Context
Test 1: a Discord share of the Helium window carried Helium's stations but not YouTube. Discord's
window share captures the audio of the window's own process; YouTube is played by WebView2's
processes (msedgewebview2.exe), which are not Helium.exe.

## Decision
- An experimental setting (Settings › Music, off by default) starts reroute.rs: it captures the
  audio of Helium's WebView2 process tree with `ActivateAudioInterfaceAsync` and
  `AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK` (`PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE`)
  and plays it again through rodio from Helium.exe, so the share hears it.
- "On" also mutes WebView2's own sessions in the Windows mixer (put back when it stops), so the
  music is not heard twice. "On, without muting" is there in case muting also silences the capture.
- At most one second of sound waits to be played; older sound is dropped, so it never drifts behind.
- Uses the `windows` 0.62.2 crate, already built for Tauri's WebView2 bindings.

## Alternatives considered
- Playing YouTube's audio in Helium.exe directly: needs the audio stream, which YouTube's player
  does not give (and downloading it would break YouTube's terms).
- Telling the user to share the whole screen: works today, but shares everything else too.

## Consequences
- Process loopback is documented from Windows build 20348 (Windows 11; reported to work on
  Windows 10 2004 too). Where Windows refuses it, the setting says it could not start. Not tested on real hardware by the developer: test 2 checks it.
- A little delay (tens of milliseconds) between the video and its re-routed sound in the share.
