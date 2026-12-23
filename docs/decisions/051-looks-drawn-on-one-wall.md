# 051: Glass is CSS, Water is drawn on one canvas behind the page

Date: 2026-12-23 (3.3.2).

## Context
The owner asked for see-through Glass and Water looks like a Mac's, with Water bending the background and rippling when touched,
kept beside the current look. It has to work in WebView2 (Chromium), WKWebView and WebKitGTK, and stay readable.

## Decision
- One element, `#wall`, lies behind the whole page and shows the Desktop's background.
- Glass uses `backdrop-filter`.
- Water draws the background and the panes lying on it with one WebGL canvas in `#wall`: a wallpaper pass, a blurred copy,
  and a screen pass that bends, tints and lights each pane's box. The page's own elements there have no background.
- The living wallpapers are the same canvas with a moving wallpaper pass.
- Pages that are read or written on stay solid. High contrast and "reduce transparency" keep the current look.

## Alternatives considered
- `backdrop-filter: url(#filter)` with an SVG displacement map: bends anything behind an element, dialogs included, but only
  Chromium draws it. On a Mac and on Linux Water would have been plain Glass.
- One small canvas per card: a context each (browsers allow about 16) and the background drawn many times.
- A library for the effect: another dependency for three short shaders.

## Consequences
- Only panes that lie directly on the background bend it. Dialogs, menus and the Dock lie over the page, so they get the shine
  and a drawn ring instead.
- A pane's box is read when something changes. While a card moves by a CSS animation the canvas is asked to follow for that
  long; new code that moves a pane has to call `wallLater()`.
- Without WebGL, or when the graphics driver is reset, Water shows as Glass.
