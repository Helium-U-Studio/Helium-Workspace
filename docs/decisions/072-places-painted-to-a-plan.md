# 072: Places are painted like the cities, to a written plan, and nobody is in them

Date: 2026-12-25 (3.7.1). Adds to 069 and 070. Replaces what 070 says about people, and 067 for all painted scenes but the sunflower field.

## Context
Seven backgrounds of 3.7.0 were drawn by shader formulas. They looked soft and simple beside the cities. People on a bridge or a quay were too
small to be well drawn and drew the eye.

## Decision
- Ten places are painted by code in the cities' worker (`places.js`), up to 3840 wide, with the same mask, mirror, lights and sheet of small pictures.
- `docs/LIVING-BACKGROUNDS.md` holds the rules: no people, one quiet mover, slow, near hides far, size follows distance, one light. Tests hold those that can be measured.
- Things that several pictures share are painted by one piece of code: a town house in true perspective, trees leaf by leaf, thin clouds, and skies of separate brush strokes.
- What is added to a picture later throws dice of its own, so that the rest stays the same to the pixel.
- Every picture is a composition of our own. The manner of a painter who died in 1890 may be followed; no work is copied.
- Ocean coast is gone; Hidden valley stands in its place, and a saved `"ocean"` shows it.

## Alternatives considered
- Photographs or bought pictures: licences, 20 MB and more, and nothing in them could move.
- Films: hundreds of MB in 4K, and a visible end.

## Consequences
- A place takes two to four seconds to paint after it is chosen. The page does not wait for it.
- `76h-scene-ocean.js` keeps its name although it holds the river of the valley.
