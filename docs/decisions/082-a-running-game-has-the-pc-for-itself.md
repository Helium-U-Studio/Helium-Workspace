# 082: A running game has the PC for itself

Date: 2026-12-29 (3.8.2). Adds to 079, which stays as it is.

## Context
Arcade games felt slow, although their own work is under one millisecond a frame. Measured in the Glass look with a living background: in the panel a game got 40 to 45 of 60 frames, and the graphics work for a frame was 26 ms, against 14 in the large window. Two things took it: the living background (which rested only for the large window), and the blur behind the panel, which has to be made again for the whole panel whenever anything in it changes. Apart from that, a turn in Snake took 100 ms on average to show, because it waited for the next cell, and a piece in Blocks took 75 ms to glide to where it already was.

## Decision
- While a game runs by the clock (`arUI.on`), `<body>` has `arcade-on`: the living background and the live sky stand still, the panel is solid and has no blur, and round the large window it is dark (light in light mode), so that nothing under it is put together with each frame. All of it comes back when the game pauses or ends.
- The picture follows the rules at once sideways (Blocks), and a late turn counts for the step before (`Games.snake.late`), unless that step ate, turned, or the turn would end the game.
- Boards that stay the same for many frames are painted once on a canvas of their own (`arLayer`) and copied; it goes when the game is left.
- Games are saved with `save({ place: true })`: they are no part of undo, so a move needs no picture of all data.

## Alternatives considered
- Only drawing the background less often: the blur over it would still be made with every frame of the game.
- A canvas that goes round the browser's own frame queue (`desynchronized`): may save one more frame on Windows, but can tear or flicker, and could not be tried here.
- Steering Snake without cells: another game.

## Consequences
- The background stops while a game runs, also in the panel. The panel changes from glass to solid for that time.
- Snake forgives a turn that is up to 45% of a step late.
