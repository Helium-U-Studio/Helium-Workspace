# 065: Large scenes of the living backgrounds have programs of their own

Date: 2026-12-25 (3.7.0). Adds to 051; the other backgrounds stay in the shared shader.

## Context
All living backgrounds were one shader that chose its picture by a number. With every new scene the graphics driver had more to compile
before it could show any of them, and the window to choose a background stood still while it drew all the small pictures at once.

## Decision
- Snow, lake, blossom and rain are two programs each, made when that scene is first shown: one for what stands still, one for what moves.
- The page never waits for the driver. It asks whether the programs are done and shows what it had until then.
- A scene that does not compile on a graphics card is written to the log and Aurora is shown in its place.
- The small pictures are drawn one at a time and kept while Helium is open.

## Alternatives considered
- Pictures or videos in the app: larger, not sharp on every screen, and they do not follow the time of day.
- One program for each of all backgrounds: cleaner, but the small ones cost little together and would have had to be tested again.

## Consequences
- A new scene is one file and one line in `76z-scenes.js`; it cannot slow down the others.
- The first time a scene is chosen there can be a short moment in which the background before it is still seen.
- What scenes have in common is in `76b-scene-parts.js`; a change there changes all four.
