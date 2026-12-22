# 019: Live2D through a scheme that serves only the user's core and models

Supersedes the Live2D part of decision 018.

## Context
The owner chose Live2D as well as VRM (17 Dec). Live2D models need Live2D Cubism Core for Web, a
script owned by Live2D Inc. that cannot be shipped. Helium's content security policy only runs
the app's own scripts.

## Decision
- The user adds their own `live2dcubismcore.min.js` after a dialog that says what it is, where to
  get it, and that it runs with Helium's rights. Helium checks it is a script that defines
  `Live2DCubismCore` (1 KB to 4 MB), keeps it in `<data>/live2d`, and shows its SHA-256 in
  Settings › Privacy, where it can be removed.
- Models: the user picks a `.model3.json`; its folder (model files only: json, moc3, pictures,
  sounds; at most 400 files, 300 MB, 4 folders deep, no links) is copied to `<data>/live2d/models`.
- A private scheme, `heliumlive2d:` (live2d.rs), serves only `/core.js` and `/models/…` from that
  folder, every path part checked, with `X-Content-Type-Options: nosniff`, so only the core (served
  as JavaScript) can run as a script. `script-src`, `img-src` and `connect-src` allow that scheme.
- Drawn by pixi.js 6.5.10 and pixi-live2d-display 0.4.0 (MIT) with `@pixi/unsafe-eval`, which lets
  PixiJS run without `eval` (the policy still forbids eval).

## Alternatives considered
- `script-src asset:`: would let any file in the asset scope (Library, media) run as a script.
- Not offering Live2D: the owner chose to allow it.

## Consequences
- The core the user adds runs with the page's rights. That is the one loosening, limited to one
  file the user chose.
- Real Live2D rendering is not tested by the developer (the core cannot be downloaded there); the
  scheme, the policy, the checks and the error path are.
