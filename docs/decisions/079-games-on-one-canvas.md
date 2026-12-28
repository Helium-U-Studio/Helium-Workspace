# 079: games that run by the clock are drawn on one canvas engine

Date: 2026-12-28 (3.8.0).

## Context
Snake and Blocks were grids of small boxes, painted anew at each step of their rules: 2 to 14 times a second, whatever the screen could do. In a large window in Glass the blurred panels behind were blurred again with every frame of the game: 13 frames a second on the test machine, where the plain look had 57.

## Decision
- **One small engine** (`43b-arcade.js`): a canvas for each game, one frame callback for the one game that runs. Rules move by the time that has passed (at most 1/60 s at once), so a game is as fast at 60 as at 165 frames.
- **Rules stay pure.** Those of Snake and Blocks are unchanged; the picture glides between two of their steps. Bricks, Rocks, Rally and Climb are in `web/arcade.js`, played by tests without a screen.
- **Held keys repeat by the game's own clock**, not by the keyboard's (Blocks: after 0.16 s, every 0.036 s).
- **Large games have nothing blurred behind them** (`body.gaming`), and the living background rests while one runs.
- **Computers think in a worker** (`games4.js`), like in Chess.
- Games with squares and cards stay ordinary buttons, for the keyboard and screen readers; what moves glides by the Web Animations API, only `transform`.

## Alternatives considered
- WebGL: more to keep alive for each game; the canvas needs 0.2 to 2 ms a frame as it is.
- A game library: a megabyte for six small games.
- `requestAnimationFrame` with the old boxes: the layout of 200 boxes with every frame.

## Consequences
- With “less motion” there are no sparks, shaking or gliding; the games themselves still move.
- A canvas says nothing to a screen reader but its label and the line below it.
- Measured in Chrome on the test machine without a graphics card, a large window: Blocks in Glass 13 → 60 frames a second, and what falls moves 60 times a second instead of 2.
