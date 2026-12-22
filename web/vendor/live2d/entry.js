// Helium Workspace: Live2D characters (2.7 test 2). Bundled offline from pixi.js 6.5.10 (MIT) and
// pixi-live2d-display 0.4.0 (MIT); see LICENSE.txt. Live2D Cubism Core is NOT in this file: it is
// Live2D Inc.'s, supplied by the user, and must be loaded (window.Live2DCubismCore) before this.
import * as PIXI from 'pixi.js';
import { install as noEval } from '@pixi/unsafe-eval';
import { Live2DModel } from 'pixi-live2d-display/cubism4';

// Helium's content security policy forbids eval; this makes PixiJS sync shader uniforms without it
noEval(PIXI);
Live2DModel.registerTicker(PIXI.Ticker);
const MAX_FPS = 30;

/**
 * Shows the Live2D model at `url` (its .model3.json; its files are fetched relative to it) in
 * `canvas`. Returns { pose(name), look(x, y), tap(), size(w, h), still(on), frame(zoom, shift),
 * info, dispose() }.
 */
async function mount(canvas, url, opts = {}) {
  const w0 = canvas.clientWidth || 96, h0 = canvas.clientHeight || 196;
  const app = new PIXI.Application({ view: canvas, width: w0, height: h0, backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: Math.min(2, window.devicePixelRatio || 1), powerPreference: 'low-power' });
  app.ticker.maxFPS = MAX_FPS;
  let model;
  try {
    model = await Live2DModel.from(url, { autoInteract: false, autoUpdate: true });
  } catch (e) {
    app.destroy(false, { children: true, texture: true, baseTexture: true });
    throw new Error(`That Live2D model could not be opened (${(e && e.message) || e}).`);
  }
  app.stage.addChild(model);
  const iw = model.internalModel.width || model.width, ih = model.internalModel.height || model.height;
  let w = w0, h = h0, zoom = 1, shift = 0, gone = false;
  const place = () => {
    const s = Math.min(w / iw, h / ih) * 0.98 * zoom;
    model.scale.set(s);
    model.anchor.set(0.5, 0.5);
    model.position.set(w / 2, h / 2 - shift * h);
  };
  place();
  const groups = Object.keys((model.internalModel.motionManager.definitions) || {});
  const group = (re) => groups.find((g) => re.test(g));
  const idle = group(/^idle$/i) || group(/idle/i);
  const tapG = group(/^tap.*body/i) || group(/tap/i) || group(/flick|shake/i);
  if (idle) model.motion(idle);
  const api = {
    info: { motions: groups, size: [Math.round(iw), Math.round(ih)] },
    pose(name) { if (name === 'wave' && tapG) model.motion(tapG); },
    tap() { if (tapG) model.motion(tapG); },
    look(x, y) { model.focus(w / 2 + x * w, h / 2 - y * h); },
    size(nw, nh) { w = nw; h = nh; app.renderer.resize(nw, nh); place(); },
    frame(z, sh) { zoom = Math.min(1.6, Math.max(0.6, Number(z) || 1)); shift = Math.min(0.3, Math.max(-0.3, Number(sh) || 0)); place(); },
    still(on) { if (gone) return; if (on) app.ticker.stop(); else app.ticker.start(); },
    frames: () => app.ticker.lastTime,
    dispose() {
      if (gone) return;
      gone = true;
      app.stage.removeChild(model);
      model.destroy({ children: true, texture: true, baseTexture: true });
      app.destroy(false, { children: true, texture: true, baseTexture: true });
    },
  };
  if (opts.still) api.still(true);
  return api;
}
window.HeliumLive2D = { mount, MAX_FPS };
