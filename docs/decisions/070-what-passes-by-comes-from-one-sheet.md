# 070: What passes by in a city comes from one sheet of small pictures

Date: 2026-12-25 (3.7.1). Adds to 069.

## Context
Every living background should have something distinct in it that moves slowly. In Drammen and New York only water, snow and smoke moved. Damascus was to be added.

## Decision
- What moves is painted by the same code as the city, on one sheet, so a ship is as finely drawn as a house and has the light of the hour.
- Where it is, is worked out in JavaScript once a drawing (`Cities.passers`, pure and tested) and handed to the shader as uniforms.
- The shader puts the pictures over the scene, mirrors ships in the water, and keeps them behind what stands in front.
- Birds, cars and people are formulas: they are small, many, and change their shape.
- Things keep their real size: no ship on a river that takes small boats, and a flag that fits its tower.
- Lights stay steady. Nothing goes on and off.
- Damascus shows the flag that Syria has used since 2025: green, white and black with three red stars. A test holds its colours and their order.

## Alternatives considered
- Elements of the page over the canvas: they could not be mirrored, nor pass behind a lamp post, and Glass and Water would not see them.
- Painting them into the scene again for every drawing: 30 MB to the graphics card each time in 4K.

## Consequences
- 9 MB more on the graphics card in 4K, 2 MB in full HD.
- At most 8 pictures and 24 birds at a time.
