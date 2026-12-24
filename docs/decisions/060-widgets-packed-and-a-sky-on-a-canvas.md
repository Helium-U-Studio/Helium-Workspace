# 060: Widgets are packed in a grid, and the weather's sky is a small 2D canvas

Date: 2026-12-24 (3.5.0)

## Context
The Widgets panel had a fixed width and one order. The owner wants to widen it, move and size widgets, and a weather card with a live
sky that can be turned off.

## Decision
- A CSS grid with rows of 4 px, where each card takes as many as it is high. The browser places the cards; Helium only measures.
- Sizes are kept in columns, not in pixels, so that they fit any width of the panel.
- The sky is drawn on a 2D canvas, about 30 times a second, only while it is on the screen. A setting makes it still or removes it.
- White words lie on it in both themes, and a test holds every sky dark enough for them.

## Alternatives considered
- Free places as on the Desktop: too fiddly in a narrow panel, and holes when a card grows.
- CSS masonry: not in the web views Helium runs in.
- The sky in WebGL: a third context beside the wallpaper's two, for something 400 px wide.
- Videos of weather: tens of megabytes, and they do not follow the time of day.

## Consequences
- A card that grows makes the ones under it move.
- Cards kept between drawings must not keep the state of Edit (`inert`).
