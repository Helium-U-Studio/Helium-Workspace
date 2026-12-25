# 067: Paintings are painted by code, and moved by a shader

Date: 2026-12-25 (3.7.0). Adds to 051 and 065.

## Context
Covers, bookmarks and four living backgrounds were to look painted: strokes that follow the form of what they show. Every size is needed, from a ribbon 42 px wide to a 4K screen, in light and dark.

## Decision
- `web/painted.js` holds the scenes as rules for strokes: where, in which direction, how long, which colour. The same seed gives the same painting. It is pure, so it is tested without a screen.
- `05d-painted.js` paints them on a canvas for covers and ribbons, in small sizes that are cached.
- For a background (`76g-scene-painted.js`) the painting is made once, a few milliseconds at a time between frames, and given to the graphics card with a small map of its directions. The shader moves the paint along those directions. At most two paintings are kept.

## Alternatives considered
- Pictures in the app: larger, one size, and their rights would have to be cleared.
- Painting every stroke in the shader: far too much for each picture sixty times a second.

## Consequences
- The first time a painted background is chosen it takes a moment to be finished; what was shown before stays until then.
- The paintings are Helium's own and are covered by its licence.
