# 063: Backgrounds in step with the screen, and three things that made Helium stutter

Date: 2026-12-24 (3.6.0). Changes the pace of 054 and 056.

## Context
Helium felt slow. Measured with 3,000 entries and the Glass look (Chromium, two processor cores, no graphics card):
- A moving background was drawn by a timer of 33 ms. On a screen of 60 Hz its pictures came now two, now three frames apart.
- One rule, `body:has(.dock) .toast`, made the browser work out the style of the whole page again after every small change, the clock's second included: 7 to 12 ms each second.
- `#view` had a wheel listener that may stop the wheel, in every section. The browser then asks the page before every bit of scrolling.
- Going to another section wrote all data, took an undo copy and dropped every remembered result, although nothing had changed.

## Decision
- The background is drawn on frames of the screen: up to 60 a second on the Desktop, 30 in other sections, 20 behind another program. The graphics card's own time is measured where it can be (`EXT_disjoint_timer_query`); over 40% of the time between two pictures it goes down a step. **Save power** in Settings halves it.
- No `:has()` on `body` or `#view`. `test/looks.test.js` fails if one comes back.
- The wheel is only taken over in Projects, Month and Year (`wheelMode`).
- `save({ place: true })` for where the person is: no undo step, the write after 1.5 s.
- `keepPlace` does not look through a page that is on its way out.

## Alternatives considered
- 60 pictures everywhere: twice the work where the background is behind glass.
- Fewer pictures during a scroll: it was seen as the background stopping (3.4.2).

## Consequences
- A change of section takes about half the work: the script alone took 18 to 84 ms before and 5 to 30 ms after.
- A closed program within 1.5 s of a change of section may open in the section before.
