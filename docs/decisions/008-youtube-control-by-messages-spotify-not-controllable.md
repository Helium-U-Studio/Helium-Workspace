# 008. YouTube playlists are driven by window messages; Spotify is not driven at all

## Context
The music player must play whole playlists with pick-a-song, repeat, shuffle and auto-next.
The content policy forbids loading remote scripts, and both services are embedded frames.

## Decision
- YouTube: talk to the embedded player with `postMessage` commands (`playVideoAt`, `nextVideo`,
  `setLoop`, `setShuffle`, ...), accepting replies only from the player frame and YouTube's
  origins. Titles come from YouTube's public oEmbed address, fetched by Rust.
- Spotify: show its own player and say plainly that the app cannot control it.

## Alternatives considered
- Load YouTube's IFrame API script: simplest, but it is remote code in the app's page.
- Spotify Web API plus Web Playback SDK: gives full control, but needs a Spotify Premium
  account, a developer application registered by the user, a sign-in flow, a stored token and a
  remote script. That is a separate, larger feature and conflicts with "no remote code".
- Spotify iFrame API: checked against Spotify's reference; it has play, pause, resume, seek and
  load, and no next, previous, shuffle, repeat or track list.

## Consequences
- The message format is YouTube's internal protocol behind its documented API. It has been
  stable for years but is not itself documented, so a change at YouTube could break the panel;
  playback inside the player would keep working.
- Repeat-one and auto-next-off are done by watching the position, so they act up to 0.8 s
  before a song's end.
