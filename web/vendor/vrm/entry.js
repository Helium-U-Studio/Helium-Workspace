// Helium Workspace: VRM characters (2.7 test 2). Bundled offline from three.js (MIT) and
// @pixiv/three-vrm (MIT); see LICENSE.txt beside this file.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const MAX_FPS = 30;
/** how much of an on-screen move the clothes feel (1 = all of it) */
const MOVE_FOLLOW = 0.7;
/** a move longer than this many body heights in one step is a jump, not a move */
const MOVE_JUMP = 1.5;

/**
 * Shows a VRM model in `canvas`. `bytes` is the .vrm file (ArrayBuffer). Returns a controller:
 * { pose(name), look(x, y), size(w, h), still(on), info, dispose() }. Nothing is fetched: the
 * model and its textures come from the bytes (textures are data inside the .glb).
 */
async function mount(canvas, bytes, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 20);
  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(0.5, 1.5, 2);
  scene.add(sun);
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  let gltf;
  try { gltf = await loader.parseAsync(bytes, ''); } catch (e) { renderer.dispose(); throw new Error('That file is not a VRM model Helium can read.'); }
  const vrm = gltf.userData.vrm;
  if (!vrm) { renderer.dispose(); throw new Error('That file is a 3D model but not a VRM character.'); }
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm); // VRM 0.x faces the other way
  vrm.scene.traverse((o) => { o.frustumCulled = false; });
  scene.add(vrm.scene);
  // frame the whole body from the skeleton: the top of the head to the soles. A model's mesh
  // bounds can be wrong (unskinned bounds, hidden helper meshes), which framed only the torso of
  // some VRoid models (2.7 test 2); the bones are where the body really is.
  vrm.scene.updateMatrixWorld(true);
  const raw = (n) => (vrm.humanoid ? vrm.humanoid.getRawBoneNode(n) : null);
  const at = (n) => { const b = raw(n); return b ? new THREE.Vector3().setFromMatrixPosition(b.matrixWorld) : null; };
  const head = at('head'), neck = at('neck') || at('upperChest') || at('chest'), feet = [at('leftFoot'), at('rightFoot'), at('leftToes'), at('rightToes')].filter(Boolean);
  const meshBox = new THREE.Box3().setFromObject(vrm.scene);
  let bottom, top;
  if (head && feet.length) {
    const headSize = neck ? Math.max(0.08, (head.y - neck.y) * 2.4) : 0.22;
    top = head.y + headSize;
    bottom = Math.min(...feet.map((f) => f.y)) - 0.06;
  } else { bottom = meshBox.min.y; top = meshBox.max.y; }
  const h = Math.max(0.3, top - bottom);
  const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
  let aspect = 0.5, zoom = 1, shift = 0, camDist = 3;
  // where the character is on the screen, as a move of the whole scene (camera included, so the
  // picture stays put): hair and clothes with spring bones then trail behind when it walks, is
  // dragged or flies, as they would on a real move
  let ox = 0, oy = 0, flipped = null;
  const lookTarget = new THREE.Object3D();
  scene.add(lookTarget);
  const place = () => {
    // fit the height, and the width (arms down, about 40% of the height) on a narrow canvas
    const fitH = (h / 2) / tanHalf;
    const fitW = (h * 0.42 / 2) / (tanHalf * Math.max(0.2, aspect));
    const dist = Math.max(fitH, fitW) * 1.06 / zoom;
    camDist = dist;
    const midY = bottom + h / 2 + shift * h;
    vrm.scene.position.set(ox, oy, 0);
    camera.position.set(ox, midY + oy, dist);
    camera.lookAt(ox, midY + oy, 0);
    lookTarget.position.set(ox, bottom + h * 0.9 + oy, dist);
  };
  place();
  if (vrm.lookAt) vrm.lookAt.target = lookTarget;
  // spring bones (hair, skirts, ribbons, coats) are the model's own. Chest ones are frozen: Helium's
  // characters have no chest physics (Helium U Studios' rule), whatever model is imported
  const springs = vrm.springBoneManager || null;
  let frozenSprings = 0;
  if (springs) {
    for (const j of [...springs.joints]) {
      if (/bust|breast|oppai/i.test((j.bone && j.bone.name) || '')) { springs.deleteJoint(j); frozenSprings++; }
    }
  }
  const bone = (n) => (vrm.humanoid ? vrm.humanoid.getNormalizedBoneNode(n) : null);
  // the hips' rest height: the normalized hips sit at the model's hip height, not at 0. Setting
  // them to 0 (2.7 tests 2 and 3) dropped the whole body by its hip height, so only the head and
  // chest were left in the frame, and the hair sprang up from the sudden fall
  const hipsNode = bone('hips');
  const hipsRestY = hipsNode ? hipsNode.position.y : 0;
  // arms down from the T-pose
  const arms = () => { const l = bone('leftUpperArm'), r = bone('rightUpperArm'); if (l) l.rotation.z = -1.2; if (r) r.rotation.z = 1.2; };
  arms();
  let pose = 'idle', still = !!opts.still, raf = 0, last = performance.now(), t = 0, blinkAt = 2, gone = false, poseT = 0;
  const clock = () => {
    raf = 0;
    if (gone) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    if (now - last < 1000 / MAX_FPS - 1) { raf = requestAnimationFrame(clock); return; }
    last = now;
    t += dt; poseT += dt;
    // breathing, a little sway, walking, a wave, being held
    const spine = bone('spine'), chest = bone('chest') || bone('upperChest'), head = bone('head'), hips = bone('hips');
    const ra = bone('rightUpperArm'), la = bone('leftUpperArm'), rl = bone('rightUpperLeg'), ll = bone('leftUpperLeg'), rf = bone('rightLowerArm');
    arms();
    if (chest) chest.rotation.x = Math.sin(t * 1.6) * 0.02;
    if (spine) spine.rotation.z = Math.sin(t * 0.7) * 0.02;
    if (head) head.rotation.z = Math.sin(t * 0.5) * 0.03;
    if (rl) rl.rotation.x = 0; if (ll) ll.rotation.x = 0;
    if (rf) rf.rotation.z = 0;
    if (hips) hips.position.y = hipsRestY;
    if (pose === 'walk') {
      const s = Math.sin(t * 7);
      if (rl) rl.rotation.x = s * 0.45; if (ll) ll.rotation.x = -s * 0.45;
      if (ra) ra.rotation.x = -s * 0.35; if (la) la.rotation.x = s * 0.35;
      if (hips) hips.position.y = hipsRestY + Math.abs(Math.cos(t * 7)) * 0.02;
    } else { if (ra) ra.rotation.x = 0; if (la) la.rotation.x = 0; }
    if (pose === 'wave' && ra) {
      ra.rotation.z = -1.1; ra.rotation.x = 0; if (rf) rf.rotation.z = -0.6 + Math.sin(poseT * 10) * 0.35;
      if (poseT > 2.2) pose = 'idle';
    }
    if (pose === 'held') { if (ra) ra.rotation.z = -0.9; if (la) la.rotation.z = 0.9; if (rl) rl.rotation.x = Math.sin(t * 5) * 0.2; if (ll) ll.rotation.x = -Math.sin(t * 5) * 0.2; }
    // blink every few seconds
    const em = vrm.expressionManager;
    if (em) {
      blinkAt -= dt;
      const b = blinkAt < 0 ? Math.max(0, 1 - Math.abs(blinkAt + 0.08) / 0.08) : 0;
      if (blinkAt < -0.16) blinkAt = 2 + Math.random() * 3;
      em.setValue('blink', b);
      em.setValue('happy', pose === 'wave' ? 0.6 : 0);
    }
    vrm.update(dt);
    renderer.render(scene, camera);
    if (!still) raf = requestAnimationFrame(clock);
  };
  const kick = () => { if (!raf && !gone) { last = performance.now() - 1000; raf = requestAnimationFrame(clock); } };
  const api = {
    info: { name: (vrm.meta && (vrm.meta.name || vrm.meta.title)) || '', version: vrm.meta && vrm.meta.metaVersion === '1' ? '1.0' : '0.x', author: (vrm.meta && (Array.isArray(vrm.meta.authors) ? vrm.meta.authors.join(', ') : vrm.meta.author)) || '' },
    pose(name) { if (pose !== name) { pose = name; poseT = 0; } kick(); },
    look(x, y) { lookTarget.position.x = ox + x * 1.2; lookTarget.position.y = oy + bottom + h * (0.9 + y * 0.3); kick(); },
    /**
     * The character's place on the screen (CSS px) and whether it is drawn mirrored. Moves the
     * scene by the same distance in the model's world (MOVE_FOLLOW of it), so its spring bones
     * swing; a jump (first call, a flip, a teleport) puts them straight instead of whipping them.
     */
    move(px, py, flip) {
      const wpp = (2 * camDist * tanHalf) / Math.max(1, canvas.clientHeight || 124);
      const nx = (flip ? -px : px) * wpp * MOVE_FOLLOW, ny = -py * wpp * MOVE_FOLLOW;
      const jump = flipped !== !!flip || Math.hypot(nx - ox, ny - oy) > MOVE_JUMP * h;
      if (nx === ox && ny === oy && !jump) return;
      ox = nx; oy = ny; flipped = !!flip;
      place();
      if (springs && (jump || still)) { vrm.scene.updateMatrixWorld(true); springs.reset(); }
      kick();
    },
    springs: () => ({ joints: springs ? springs.joints.size : 0, frozen: frozenSprings }),
    size(w, hh) { renderer.setSize(w, hh, false); aspect = w / Math.max(1, hh); camera.aspect = aspect; camera.updateProjectionMatrix(); place(); kick(); },
    /** zoom 0.6–1.6 (1 = the whole body), shift -0.3–0.3 of its height (up is positive) */
    frame(z, sh) { zoom = Math.min(1.6, Math.max(0.6, Number(z) || 1)); shift = Math.min(0.3, Math.max(-0.3, Number(sh) || 0)); place(); kick(); },
    framing: () => ({ height: +h.toFixed(3), bottom: +bottom.toFixed(3), fromBones: !!(head && feet.length), meshHeight: +(meshBox.max.y - meshBox.min.y).toFixed(3) }),
    still(on) { still = !!on; kick(); },
    frames: () => Math.round(t * MAX_FPS),
    dispose() {
      gone = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      scene.remove(vrm.scene);
      VRMUtils.deepDispose(vrm.scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  api.size(canvas.clientWidth || 160, canvas.clientHeight || 240);
  kick();
  return api;
}

window.HeliumVRM = { mount, MAX_FPS };
