# Living backgrounds: the design plan

Status: 3.7.1. This is the plan every living background that shows a place is painted by. A scene that breaks a rule here is a bug.
The rules with a number are checked by `test/places.test.js` and `test/cities.test.js`.

## 1. The feeling

> You look up from your work. It is a still picture. Then: "oh, that is moving. I had not noticed."

A quiet place that somebody has just left, or that nobody has come to yet. Warm windows, smoke from a chimney, an empty bench.
Cosy and a little lonely. It never asks for attention.

## 2. The rules

| # | Rule | How it is kept |
|---|------|----------------|
| R1 | **No people.** Not near, not far, not as a silhouette, not behind a window. What people leave behind is welcome: light, smoke, a boat at its rope, a bicycle against a wall. | A test reads the scenes' code and the names on the sheets |
| R2 | **One quiet mover.** Each scene has one thing of its own that goes somewhere or turns, slowly. | The scene sheet (section 5) names it; a test asks for it |
| R3 | **Slow.** The quiet mover goes at most 0.015 window heights a second (16 pixels a second on a 1080p screen); it needs two minutes or more to cross. Birds are small and may go at 0.06. | A test measures it |
| R4 | **Whispers.** Everything else that moves stays where it is: grass, water, smoke, a tail, a flag. At most four kinds in a scene. | The scene sheet |
| R5 | **A reason and a road.** Every mover has a cause (wind, current, an engine) and a road that makes sense: where it comes from, where it goes, what it passes behind. If either is missing, it is left out. | The gate in section 4 |
| R6 | **Near hides far.** A thing far away is behind everything nearer, always. | The mask (section 3) |
| R7 | **Size follows distance.** Two things of the same kind differ in size as much as their distance says. Nothing is larger than the place could hold: no ship on a small river. Everything in a street is measured in metres on one scale: a shop's door is 2.1, a bicycle 1.75 long, a table 0.75 high. | `METRE` in the painter; looked at in the picture |
| R8 | **One wind, one light.** Smoke, sails, flags, grass and clouds agree on the wind. There is one sun or moon; shadows and the path on the water agree with it. | The scene sheet; looked at in the picture |
| R9 | **Nothing flickers.** Light swells and fades over four seconds or more, by a tenth at most. | Reading the shader |
| R10 | **Sharp.** Painted at the width of the screen, up to 3840 pixels. | `cityFor` in `76j-scene-cities.js` |
| R11 | **An own picture.** No scene copies a painting, a photograph or a film. | Composition is written down before it is painted |

## 3. How a scene is built

### Components

```mermaid
flowchart LR
  subgraph worker["Worker: paints once, away from the page"]
    P["places.js / cities.js<br/>a painter for each scene"] --> B["brushes.js<br/>turns a picture into strokes"]
  end
  P -- "picture, mask, lights, reflections, flow, sheet" --> T["76j: textures on the graphics card"]
  S["passers(): where each mover is at time t"] --> G
  T --> G["Shader: puts the movers between the layers,<br/>water, smoke, wind, glow"]
  G --> L["76-looks: the wall behind the app"]
```

### Depth: what hides what (R6)

The mask holds one number for every point. A mover is drawn only where it belongs.

```mermaid
flowchart TB
  sky["1.00 sky: clouds, stars, birds"] --> far["0.85 the far ridge: only for what walks on it"]
  far --> land["0.70 land: houses, trees, tents"]
  land --> water["0.40 water: boats, swans, reflections"]
  water --> front["0.00 in front: grass, wall, jetty; hides everything"]
```

### Types

```mermaid
classDiagram
  class Scene {
    id
    painter(tools)
    cells
    sheet(at, pen)
    pass(tools)
  }
  class SceneSheet {
    place
    quietMover
    whispers
    wind
    light
    never
  }
  class Mover {
    picture on the sheet
    road
    speed
    size
    kind: in the air, on water, hanging, tail
  }
  class Mask {
    sky, far ridge, land, water, front
  }
  Scene "1" --> "1" SceneSheet : is painted by
  Scene "1" *-- "1..8" Mover
  Scene "1" *-- "1" Mask
  Mover ..> Mask : is hidden by
```

### The life of the quiet mover

```mermaid
stateDiagram-v2
  [*] --> Away
  Away --> Entering: its turn has come
  Entering --> Crossing: fully in the picture
  Crossing --> Hidden: behind something nearer
  Hidden --> Crossing
  Crossing --> Leaving: at the other edge
  Leaving --> Away: out of the picture
  note right of Away: it never appears or disappears in view
```

## 4. The gate: may this move?

```mermaid
flowchart TD
  A["Idea for something that moves"] --> B{"Is it a person,<br/>or does it need one in view?"}
  B -- yes --> X["Leave it out"]
  B -- no --> C{"Would it be there,<br/>at this hour, in this weather?"}
  C -- no --> X
  C -- yes --> D{"Is there a road from one edge to the other,<br/>or a fixed point it turns round?"}
  D -- no --> X
  D -- yes --> E{"Is its size right for its distance<br/>and for the place?"}
  E -- no --> F["Make it smaller or put it elsewhere"] --> E
  E -- yes --> G{"Slow enough for R3?"}
  G -- no --> H["Slow it down"] --> G
  G -- yes --> I{"Is there already a quiet mover?"}
  I -- yes --> J["It may only be a whisper: it stays where it is"]
  I -- no --> K["It is the quiet mover"]
```

## 5. The scene sheets

| Scene (light theme's name) | The place | Quiet mover, its cause and road | Whispers | Never here |
|---|---|---|---|---|
| **Drammen** | A river town in the snow, a cable bridge, a hill with houses | A small river boat, up the river, passing before the far bank | Swans in slow turns, falling snow, smoke, northern lights | A large ship, walkers |
| **New York** | A great bridge over the river in the snow | An airship, far away, above the towers | The ferry far off, cars on the bridge as points of light, snow, steam | Anyone on the quay |
| **Damascus** | Old roofs by a slow river, a mountain behind | A kite high over the old town by day and at sunset; at night the lanterns in their arches | A small flag, petals on the water, the cat's tail | A fountain in the river, birds |
| **Painted night** (Painted meadow) | A lake among hills, a village on the far shore, trees on its banks, a cat on a wall | A small sailing boat, along the shore, with the wind | The strokes of the sky, lights in the water, the cat's tail, smoke | More than one moon |
| **River lights** (River at sunset) | An old quay with gas lamps; its street runs to a church, where a stone bridge comes ashore | A narrow canal boat with a lit cabin, along the quay | Two swans, lamps in the water, smoke | Walkers, rowers, rays round the lamps |
| **Sunflower field** | As it was in 3.7.0. It is not changed | The strokes of field and sky | None | Any change |
| **Sunflower mill** (new) | Between the flowers at the edge of a field, a windmill on the rise, a farmhouse | The mill's sails: one turn in a minute or more, always the same way | Flower heads in the wind, the strokes of the sky, smoke | A second mill that turns at another speed |
| **Wheat field** (new) | Ripe wheat, sheaves on the cut field, blue hills, a railway on arches across the valley | A small steam train, from behind the left hill to behind the right one; everything nearer hides it | Wheat and poppies in the wind, the strokes of the sky, smoke | Two trains, a train on the road |
| **Lavender hills** (Lavender sunset) | Rows of lavender over a rise, two cypresses, a farmhouse, an old tree | The strokes of the sky | A swing in the wind, the lavender, a few birds by day, smoke | Rows that are flat |
| **Hidden valley** (Valley morning) | A long valley seen from a meadow on its side, snow on the mountains at its end; no house, no path | An eagle over the valley, one round in five minutes; at night the river alone | Mist over the river, ripples, shadows of clouds | Buildings, a lake with straight edges |
| **Desert oasis** (Golden dunes) | A pool under palms, two tents, a fire | A line of camels without riders on the farthest ridge, small, behind every tree and tent | Palm leaves, the fire's glow, ripples on the pool, sand blown from a crest | Camels in front of anything near |
| **Rainy town** (After the rain) | A narrow street with cobbles that runs to a church, a bookshop and a café, closed for the night but lit | A paper boat in the water of the gutter, down the street | Rain, rings in the puddles, a hanging sign, the tail of a cat asleep on a dry ledge, smoke | Walkers, umbrellas that move by themselves |
| **Firefly meadow** (Summer meadow) | A meadow at the edge of a wood, an old oak, birches, a fence that has seen better days | At night the fireflies, each on a small round of its own; by day two butterflies | Shadows of clouds, mist, seeds in the air | Fireflies that blink together |
| **Blossom garden** (Blossom morning) | A pond before the great mountain, a red bridge over an arm of it, a pagoda, a tea house, an old cherry tree close by | At night paper lanterns that drift over the pond, by day a pair of ducks | Petals in the air and on the water, three carp, ripples | A bridge that stands before land |
| **Norwegian snowfall**, **Lantern lake** | As in 3.7.0 | Snow over the fjord; lanterns or balloons that drift | As before | People |

### Skies of separate strokes

Painted night, River lights and Lavender hills have the same kind of sky (`dashes` in `places.js`): a dark ground, and on it short thick strokes
that do not touch, so that the ground shows between them. *Ribbons* of strokes come from the edge or out of one curl and roll up in another,
half as large after each turn. Round every star lie rings of still shorter strokes. All else follows the way of the nearest ribbon or star
(`dashWay`). The same map tells the shader which way the paint moves. Each picture has an arrangement of its own (R11).

## 6. Drawing one picture

```mermaid
sequenceDiagram
  participant W as The wall (76-looks)
  participant C as City layer (76j)
  participant K as Worker
  participant G as Graphics card
  W->>C: draw this scene, this size, this hour
  alt not painted yet
    C->>K: paint(id, width, height, mode)
    Note over W: what was there stays
    K-->>C: picture, mask, lights, flow, sheet
    C->>G: textures, once
  else the worker fails
    C->>C: paint here, a few milliseconds at a time
  end
  loop for each picture
    C->>C: passers(id, mode, t)
    C->>G: places of the movers
    G-->>W: the picture
  end
```

## 7. Before a scene is done

1. Its sheet in section 5 is written, and the painted picture agrees with it.
2. Looked at in every version (day, sunset, night, light theme) at full size, corner by corner: joints, feet, shadows, what is in front of what.
3. Looked at in moves: thirty pictures over two minutes. Nothing appears, disappears, jumps, or goes through something.
4. The tests for R1, R2, R3 and R6 pass.
5. Its cost is measured: no dearer than Norwegian snowfall.
