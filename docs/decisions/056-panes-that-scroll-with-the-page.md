# 056: The Desktop's panes are drawn on a canvas that scrolls with them

Date: 2026-12-23 (3.4.1). Replaces part of 051 (one canvas behind the page).

## Context
In 3.4.0 a card in Water shook while the page scrolled or bounced, and everything looked coarse. The browser scrolls and animates
the words on its own thread; the canvas behind the page was drawn by script, a frame or more later. And a check for slow computers
compared the time between drawings (80 ms, by design) with 42 ms, so every computer was found slow and drew at 0.4 of its pixels.

## Decision
- Two canvases: one behind the page for the wallpaper and what stands still, one inside the scrolled Desktop for its cards.
- One quad for each pane instead of one shader over the whole window. Glass takes its soft picture from there too.
- The wallpapers are drawn at the screen's size. What does not move is drawn once.
- A picture or a video is an element of the page, not a texture: shown at its own quality, played without a script.
- The bounce is one spring that is never restarted.
- "Slow" means later than asked for. The size never goes below 0.75 where there is a graphics card.

## Alternatives considered
- Scrolling by script, so that both move together: every scroll would wait for the page's thread, and stutter whenever that is busy.
- `backdrop-filter` for all panes: always in place, but a blur for each card on every frame, and no bending outside Chromium.
- A canvas in every card: about 16 contexts are allowed.

## Consequences
- The wallpaper is made twice, once for each context. The second is small, except with clear glass.
- Measured without a graphics card (Chrome 158, 1600 x 900, per frame): scrolling Water 132 to 36 ms, Glass 41 to 18 ms, the bounce 84
  to 17 ms.
- Something new on the Desktop that should be a pane has to be in `WALL_CARDS`.
- A GIF as background makes both looks plain CSS, which is slower.
