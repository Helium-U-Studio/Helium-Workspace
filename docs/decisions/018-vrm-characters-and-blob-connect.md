# 018: VRM characters, and blob: in connect-src

## Context
Character v2 was chosen as "VRM + your own Live2D core". VRM models are glTF files, drawn with
three.js and @pixiv/three-vrm (both MIT). three.js decodes a model's textures by fetching `blob:`
URLs the page made from the file, and the content security policy allowed `blob:` only for
images and media.

## Decision
- Bundle three.js 0.182.0 and three-vrm 3.6.1 as `web/vendor/vrm/helium-vrm.js` (esbuild, 720 KB),
  loaded only when a VRM character is shown. No model is shipped: the user picks their own.
- The .vrm file is copied into the media folder (kind "model") and read back through the asset
  protocol. One WebGL canvas at most 30 frames a second, still while hidden or with less motion,
  disposed (scene, textures, GPU context) when the character changes.
- `connect-src` gains `blob:`: a page can only fetch blob URLs it created itself, so this lets in
  no outside data.
- **Live2D is not in this build.** Cubism Core is a script the user supplies; loading it would
  need `script-src` to allow scripts from the data folder, which would let any file placed there
  run with the app's rights. Waiting for the owner's choice.

## Alternatives considered
- Forcing three.js to decode textures with `<img>` (allowed already): needs patching three.js.
- Allowing `script-src asset:` for Live2D: rejected for now, as above.

## Consequences
- A VRM model's own licence still applies; the app says so where it is picked.
