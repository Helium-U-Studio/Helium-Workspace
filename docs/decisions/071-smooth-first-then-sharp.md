# 071: A living background gives up pixels before it gives up movement

Date: 2026-12-25 (3.7.1). Changes the steps of 063.

## Context
Since 3.7.0 the backgrounds are drawn at the screen's full resolution. On some computers they were blurry and stuttered all the same: one late
drawing after another halved the drawings a second at once, then took a quarter of the pixels away, and a step up was tried only after a minute.
On computers with two graphics cards the slower one was asked for.

## Decision
- First fewer pixels, in steps of whole sizes (3840, 2560, 1920 wide), then 30 drawings a second. A smaller drawing is sharpened when it is made larger, never beyond what lies round a point.
- It is only the graphics card's fault when the card really was at work (a third of the time). Otherwise nothing is changed.
- The first four seconds are not judged: programs are still being built then. A step up is tried after ten seconds.
- Smooth asks the browser for the fast graphics card, Save power for the other.

## Alternatives considered
- Always full resolution at 30 a second: slow things look uneven at 30 on a 60 Hz screen.
- A setting for the resolution: nobody should have to know it.

## Consequences
- More power is used on laptops with two graphics cards while a background moves. Settings › Appearance › Moving background › Save power avoids that.
