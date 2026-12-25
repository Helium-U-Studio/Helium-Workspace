# 069: Cities are painted in a worker, once, and only what moves is drawn again

Date: 2026-12-25 (3.7.0). Adds to 051, 065 and 067.

## Context
Drammen and New York have thousands of windows, trees, bricks and cables. As a shader each of them would be worked out for every point of every
picture. They were wanted in 4K, by day, at sunset and at night, and must work offline.

## Decision
- `web/cities.js` draws a city with ordinary canvas calls, three pictures at once: the picture, a mask (sky, land, water, in front) and the
  lights by themselves. It is a generator, pure but for the canvases handed to it, so Node can test it.
- It runs in a worker with an `OffscreenCanvas`: the page does not wait for the 2 to 10 seconds this takes. The same file is the worker's script.
  Where that is not possible, the same generator runs on the page in slices of 7 ms.
- The shader adds what moves: water that mirrors a second picture without the foreground, ice, haze, smoke, snow, northern lights. The windows stand still.
- One painting is kept in memory. The size is the screen's, at most 3840 x 2160.
- All living backgrounds may now be drawn up to 3840 wide (2560 before). Once the graphics card has to be asked for less, it is 2560 again,
  except for the cities, whose drawing costs little.

## Alternatives considered
- Pictures or films in the app: 14 MB for each picture in 4K, six of them, or 40 MB for each film, and a loop that can be noticed.
- All of it in a shader, like the ocean: too slow at this much detail.
- Lights that go on and off: tried, and not liked.

## Consequences
- A city appears a few seconds after it is chosen, and again when the hour changes its light or Helium starts. What was shown before stays until then.
- The views are Helium's own compositions, not copies of a photograph. Distances are shortened so that the landmarks fit one picture.
