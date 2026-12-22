# 021: VRM hair and clothes follow the character's moves; chest spring bones are switched off

## Context
2.7 test 4 feedback asked for a VRM character's clothes to move with it. A VRM model carries its own spring bones (hair, skirts, coats, ribbons), simulated by three-vrm, but the character moves across the screen as a CSS translation of its element, which the 3D scene never felt. Some models also have spring bones on the chest. Helium U Studios' standing rule is that characters are not sexualised and have no chest physics.

## Decision
The page passes the character's screen position to `helium-vrm.js` (`move`). The whole scene, camera included, is moved by the same distance in the model's world (70% of it), so the picture stays put while the spring bones swing and settle. A jump (the first call, a flip, a teleport over 1.5 body heights) resets the springs instead of whipping them. Spring joints whose bone names contain "bust", "breast" or "oppai" are deleted when the model is loaded, whatever the model.

## Alternatives considered
- Faking sway with extra bone rotations: does not use the model's own spring settings, so it looks wrong on most models.
- Leaving chest springs to the model: against the studio rule.
- A setting to turn chest springs on: not offered, for the same reason.

## Consequences
- Moves look physical with no per-model setup; the cost is the springs' own simulation, already run every frame.
- A model that names its chest springs otherwise keeps them. Names are matched, not shapes.
