  // ---------- the desktop character ----------
  // A small original creature that lives on top of the window: pick it up, throw it, pet it.
  // It watches the pointer, wanders when bored, dozes when left alone, dances to music and
  // reacts to reminders, finished tasks and focus sessions. pet.js decides its mood; this part
  // draws it. Off by default; switched on from the Character card in Widgets. No network.
  const PET_SIZE = 96; // pixels wide at size 1
  const PET_HEIGHTS = { girl: 196, rin: 196, vrm: 196, l2d: 196 }; // pixels tall; the others are 124
  // the two women: both original designs
  const PET_WOMEN = {
    girl: { hair: '#d58ab4', eye: '#2f9fb8', top: '#e9e3f2', legs: '#2a2b36', shoes: '#4a3a48', clip: '#f2c14e' },
    rin: { bob: true, trousers: true, hair: '#2a3044', eye: '#d9a03a', top: '#f1ece4', coat: '#2e3a59', trim: '#c9a24a', legs: '#262a35', shoes: '#2a2a30' },
  };
  // Size (Widgets › Character): how big the character is on the screen, 1 = as it was. It never
  // grows past most of the window's height or half its width, so it can always be picked up.
  const PET_SCALE_MIN = 0.6, PET_SCALE_MAX = 3, PET_FIT_H = 0.85, PET_FIT_W = 0.5;
  const petBaseH = () => PET_HEIGHTS[petPrefs().kind] || 124;
  const petScale = () => {
    const s = Number(petPrefs().size);
    const want = Number.isFinite(s) ? Math.min(PET_SCALE_MAX, Math.max(PET_SCALE_MIN, s)) : 1;
    return Math.max(PET_SCALE_MIN, Math.min(want, (innerHeight * PET_FIT_H) / petBaseH(), (innerWidth * PET_FIT_W) / PET_SIZE));
  };
  const petW = () => Math.round(PET_SIZE * petScale());
  const petH = () => Math.round(petBaseH() * petScale());
  const PET_FACE_Y = 36; // how far down the face is at size 1, for where it looks
  const PET_HAIR = [34, 4.6]; // a looser spring: hair, ears and limbs trail and keep swinging longer
  const PET_HOVER_SAY_MS = 8000; // it does not greet the pointer more often than this
  const PET_CHAT_MS = [35000, 75000]; // it says something by itself between this long and this long
  const PET_FLOOR_GAP = 6; // how far above the bottom edge it stands
  const PET_WALK_SPEED = 70; // pixels per second
  const PET_THINK_MS = 1000; // how often it reconsiders its mood
  const PET_WANDER_CHANCE = 0.2; // per think, while bored
  const PET_SAY_MS = 3200;
  const PET_BOUNCE = 0.42; // a soft body keeps less of its speed than a ball
  const PET_JIGGLE = [220, 9]; // spring stiffness and damping of the squash-and-stretch
  const PET_SWING = [60, 5]; // and of the swing while it dangles from the hand
  const PET_SWING_MAX = 55; // degrees
  const PET_TAP_PX = 6; // a press that moves less than this is a pat, not a carry
  const PET_KINDS = [['girl', 'Mika'], ['rin', 'Rin'], ['bear', 'Bear'], ['panda', 'Panda'], ['own', 'My own picture'], ['vrm', 'My VRM character (3D)'], ['l2d', 'My Live2D character (2D)']];
  const PET_LOOK = { bear: { fur: '#a9774f', ear: '#8a5d3b', patch: 'none', muzzle: '#e9cfae' }, panda: { fur: '#f4f4f1', ear: '#23262d', patch: '#23262d', muzzle: '#ffffff' } };
  const pet = { el: null, x: 0, y: 0, fly: null, walkTo: null, raf: 0, last: 0, think: 0, sayTimer: 0, lookRaf: 0, held: null, lastTouch: 0, happyUntil: 0, dizzyUntil: 0, shockUntil: 0, crossUntil: 0, mood: 'idle', saidLate: '', jig: { p: 0, v: 0 }, swing: { p: 0, v: 0 }, hair: { p: 0, v: 0 }, hoverSaid: 0, nextChat: 0 };
  const petPrefs = () => { const p = state.settings.pet; return p && typeof p === 'object' ? p : (state.settings.pet = { on: false, kind: 'girl', img: '' }); };
  const petCalm = () => document.body.classList.contains('calm');
  const petFloor = () => Math.max(0, innerHeight - petH() - PET_FLOOR_GAP);
  const petLine = (kind) => Pet.line(kind, Math.random());

  // The drawings: fixed shapes and colours written here, so nothing from outside goes into
  // them. Parts that should lag behind the body (hair, ears, arms, legs, skirt) carry a class;
  // the stylesheet turns them by the springs' current values (--sway, --hair).
  const PET_FACE = (x1, x2, y, r) => `<g class="pet-eyes"><circle cx="${x1}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x2}" cy="${y}" r="${r}" fill="#fff"/>
      <g class="pet-pupils"><circle cx="${x1}" cy="${y}" r="${r * 0.56}" fill="#20232b"/><circle cx="${x2}" cy="${y}" r="${r * 0.56}" fill="#20232b"/><circle cx="${x1 + 1.2}" cy="${y - 1.4}" r="${r * 0.2}" fill="#fff"/><circle cx="${x2 + 1.2}" cy="${y - 1.4}" r="${r * 0.2}" fill="#fff"/></g></g>
      <g class="pet-lids"><path d="M${x1 - r} ${y + 1} q${r} ${r * 0.8} ${r * 2} 0"/><path d="M${x2 - r} ${y + 1} q${r} ${r * 0.8} ${r * 2} 0"/></g>
      <g class="pet-x"><path d="M${x1 - 4} ${y - 4} l8 8 m0 -8 l-8 8"/><path d="M${x2 - 4} ${y - 4} l8 8 m0 -8 l-8 8"/></g>
      <circle class="pet-cheek" cx="${x1 - r - 2}" cy="${y + r + 3}" r="4"/><circle class="pet-cheek" cx="${x2 + r + 2}" cy="${y + r + 3}" r="4"/>`;
  // a lighter (amount > 0) or darker (amount < 0) version of a #rrggbb colour
  function petTone(hex, amount) {
    const n = parseInt(hex.slice(1), 16), to = amount > 0 ? 255 : 0, k = Math.abs(amount);
    const ch = (v) => Math.round(v + (to - v) * k).toString(16).padStart(2, '0');
    return `#${ch(n >> 16 & 255)}${ch(n >> 8 & 255)}${ch(n & 255)}`;
  }
  function petSvg(kind) {
    const open = '<svg viewBox="0 0 100 130" aria-hidden="true"><ellipse class="pet-shadow" cx="50" cy="126" rx="24" ry="3.5"/>';
    if (PET_WOMEN[kind]) return petWoman(kind, PET_WOMEN[kind]);
    const c = PET_LOOK[kind] || PET_LOOK.bear;
    return `${open}<rect class="pet-leg pet-leg-l" x="34" y="100" width="13" height="24" rx="6.5" fill="${c.ear}"/><rect class="pet-leg pet-leg-r" x="53" y="100" width="13" height="24" rx="6.5" fill="${c.ear}"/>
      <rect class="pet-arm pet-arm-l" x="20" y="68" width="13" height="28" rx="6.5" fill="${c.ear}"/><rect class="pet-arm pet-arm-r" x="67" y="68" width="13" height="28" rx="6.5" fill="${c.ear}"/>
      <ellipse cx="50" cy="88" rx="24" ry="25" fill="${c.fur}" stroke="#0002"/><ellipse cx="50" cy="92" rx="14" ry="15" fill="${c.muzzle}"/>
      <g class="pet-head"><circle class="pet-ear" cx="28" cy="16" r="10" fill="${c.ear}"/><circle class="pet-ear" cx="72" cy="16" r="10" fill="${c.ear}"/>
      <ellipse cx="50" cy="38" rx="30" ry="27" fill="${c.fur}" stroke="#0002"/>
      <ellipse cx="38" cy="35" rx="8.5" ry="10" fill="${c.patch}"/><ellipse cx="62" cy="35" rx="8.5" ry="10" fill="${c.patch}"/>
      ${PET_FACE(38, 62, 35, 5.4)}
      <ellipse cx="50" cy="47" rx="10" ry="8" fill="${c.muzzle}"/><ellipse cx="50" cy="44" rx="3.4" ry="2.5" fill="#2a2d35"/>
      <path class="pet-mouth" d="M45.500 49 q4.500 4 9 0"/><path class="pet-smile" d="M44 48 q6 8 12 0 z"/><ellipse class="pet-o" cx="50" cy="51" rx="2.6" ry="3.2"/></g></svg>`;
  }
  // squash and stretch, and the swing: both are springs that settle back to nothing
  const petSprung = () => pet.jig.p !== 0 || pet.jig.v !== 0 || pet.swing.p !== 0 || pet.swing.v !== 0 || pet.hair.p !== 0 || pet.hair.v !== 0;
  function petKnock(jiggle, swing = 0) {
    if (petCalm()) return;
    pet.jig.v += jiggle;
    pet.swing.v += swing;
    pet.hair.v += swing * 1.8 + jiggle * 6;
    petRun();
  }
  function petPose() {
    const face = pet.el && pet.el.querySelector('.pet-face');
    if (!face) return;
    const s = Math.max(-0.35, Math.min(0.35, pet.jig.p)), a = Math.max(-PET_SWING_MAX, Math.min(PET_SWING_MAX, pet.swing.p));
    face.style.transform = s || a ? `rotate(${a.toFixed(2)}deg) scale(${(1 - s * 0.6).toFixed(3)}, ${(1 + s).toFixed(3)})` : '';
    const h = Math.max(-70, Math.min(70, pet.hair.p));
    pet.el.style.setProperty('--hair', h.toFixed(2));
    pet.el.style.setProperty('--sway', a.toFixed(2));
  }
  // the character's box (and a VRM or Live2D canvas in it) at the chosen size; then its place
  function petFit() {
    if (!pet.el) return;
    const w = petW(), h = petH();
    pet.el.style.width = `${w}px`;
    pet.el.style.height = `${h}px`;
    if (pet.vrm && pet.vrm.size) pet.vrm.size(w, h);
    petPlace();
  }
  // Widgets › Character › Size: the whole character bigger or smaller (Zoom only frames it)
  function petSizeSlider() {
    const l = el('label', 'pet-vrm-row');
    const r = el('input'); r.type = 'range'; r.min = String(PET_SCALE_MIN); r.max = String(PET_SCALE_MAX); r.step = '0.05';
    const cur = Number(petPrefs().size);
    r.value = String(Number.isFinite(cur) ? cur : 1);
    r.setAttribute('aria-label', 'Character size');
    const shown = el('span', 'set-hint', '');
    const say = () => { shown.textContent = `${Math.round(petScale() * 100)}%`; r.setAttribute('aria-valuetext', shown.textContent); };
    r.oninput = () => { petPrefs().size = Number(r.value); petFit(); say(); };
    r.onchange = () => save();
    say();
    l.append(el('span', 'set-hint', 'Size'), r, shown);
    return l;
  }
  function petPlace() {
    if (!pet.el) return;
    pet.x = Math.max(0, Math.min(Math.max(0, innerWidth - petW()), pet.x));
    pet.y = Math.max(0, Math.min(petFloor(), pet.y));
    pet.el.style.transform = `translate(${pet.x.toFixed(1)}px, ${pet.y.toFixed(1)}px)`;
    // a VRM character's hair and clothes swing with its moves (helium-vrm.js move)
    if (pet.vrm && pet.vrm.move) pet.vrm.move(pet.x, pet.y, pet.el.classList.contains('flip'));
  }
  function petMood() {
    if (!pet.el) return;
    const now = Date.now();
    pet.mood = Pet.mood({ now, lastTouch: pet.lastTouch, happyUntil: pet.happyUntil, dizzyUntil: pet.dizzyUntil, shockUntil: pet.shockUntil, crossUntil: pet.crossUntil, held: !!pet.held, flying: !!pet.fly, music: Music.state().playing || (!!onlineNow && (yt.state === 1 || onlineNow.kind === 'spotify')), hour: new Date(now).getHours() });
    // walking whenever it is on its way somewhere (it used to glide unless bored)
    pet.el.dataset.mood = pet.walkTo != null && !pet.held && !pet.fly ? 'walking' : pet.mood;
    petVrmPose();
  }
  function petSay(text, ms = PET_SAY_MS) {
    if (!pet.el) return;
    const b = pet.el.querySelector('.pet-say');
    b.textContent = text;
    b.hidden = false;
    b.classList.toggle('left', pet.x > innerWidth / 2);
    clearTimeout(pet.sayTimer);
    pet.sayTimer = setTimeout(() => { b.hidden = true; }, ms);
  }
  // something good happened in the app: wake up, look pleased, say it
  function petReact(text) {
    if (PANE) return paneAsk('petReact', text);
    if (!pet.el) return;
    pet.lastTouch = Date.now();
    pet.happyUntil = Date.now() + Pet.HAPPY_MS;
    petMood();
    petSay(text);
    petKnock(1.6);
  }
  function petTick(now) {
    pet.raf = 0;
    if (!pet.el || document.hidden) return;
    const dt = Math.min(Fidget.STEP_MAX, Math.max(0, (now - pet.last) / 1000));
    pet.last = now;
    if (pet.fly) {
      const r = petW() / 2;
      const speed = Math.hypot(pet.fly.vx, pet.fly.vy);
      const hard = pet.fly.hard || speed > Pet.DIZZY_SPEED;
      const vx0 = pet.fly.vx;
      pet.fly = Fidget.ballStep(pet.fly, dt, { w: innerWidth, h: petFloor() + petH() }, r, PET_BOUNCE);
      pet.fly.hard = hard;
      pet.x = pet.fly.x - r; pet.y = pet.fly.y + r - petH();
      if (pet.fly.hit) {
        const wall = vx0 !== 0 && Math.sign(vx0) !== Math.sign(pet.fly.vx);
        petKnock(-Math.min(6, pet.fly.hit / 260), wall ? Math.sign(vx0) * Math.min(40, pet.fly.hit / 30) : 0); // it squashes against whatever it hit
        if (pet.fly.hit > 500) { pet.shockUntil = Date.now() + Pet.SHOCK_MS; petSay(petLine(wall ? 'wall' : 'floor'), 1500); petMood(); setTimeout(petMood, Pet.SHOCK_MS + 30); }
      }
      pet.swing.v += (-pet.fly.vx * 0.02 - pet.swing.p) * dt * 4; // and leans back against the way it is going
      if (pet.fly.rest) { if (hard) { pet.dizzyUntil = Date.now() + Pet.DIZZY_MS; pet.crossUntil = pet.dizzyUntil + Pet.CROSS_MS; petSay('Whoa…', Pet.DIZZY_MS); setTimeout(() => { if (pet.el && Date.now() < pet.crossUntil) { petMood(); petSay(petLine('cross'), 1800); } }, Pet.DIZZY_MS + 40); } pet.fly = null; pet.lastTouch = Date.now(); petMood(); }
    } else if (pet.walkTo != null) {
      const step = PET_WALK_SPEED * dt, d = pet.walkTo - pet.x;
      pet.el.classList.toggle('flip', d < 0);
      if (Math.abs(d) <= step) { pet.x = pet.walkTo; pet.walkTo = null; pet.lastTouch = Date.now() - Pet.BORED_AFTER_MS / 2; petMood(); } else pet.x += Math.sign(d) * step;
    }
    pet.jig = Fidget.springStep(pet.jig, dt, ...PET_JIGGLE);
    // these two are in degrees, so they count as settled well before the tiny default threshold
    const settle = (s) => (Math.abs(s.p) < 0.08 && Math.abs(s.v) < 0.8 ? { p: 0, v: 0 } : s);
    pet.swing = settle(Fidget.springStep(pet.swing, dt, ...PET_SWING));
    pet.hair = settle(Fidget.springStep(pet.hair, dt, ...PET_HAIR));
    petPose();
    petPlace();
    if (pet.fly || pet.walkTo != null || petSprung()) pet.raf = requestAnimationFrame(petTick);
  }
  function petRun() {
    if (pet.raf || !pet.el || document.hidden || (!pet.fly && pet.walkTo == null && !petSprung())) return;
    pet.last = performance.now();
    pet.raf = requestAnimationFrame(petTick);
  }
  function petThink() {
    if (!pet.el || document.hidden) return;
    petMood();
    if (pet.mood === 'bored' && pet.walkTo == null && !petCalm() && Math.random() < PET_WANDER_CHANCE) { pet.walkTo = Pet.wanderTarget(pet.x, innerWidth, petW(), Math.random()); petMood(); petRun(); }
    const d = new Date(), night = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (d.getHours() === 23 && pet.saidLate !== night) { pet.saidLate = night; petSay('It’s getting late…'); }
    // now and then it says something by itself, unless it is asleep or busy
    const now = Date.now();
    if (!pet.nextChat) pet.nextChat = now + PET_CHAT_MS[0] + Math.random() * (PET_CHAT_MS[1] - PET_CHAT_MS[0]);
    if (now >= pet.nextChat && ['idle', 'bored', 'dancing'].includes(pet.mood)) { pet.nextChat = 0; petSay(petLine(pet.mood === 'dancing' ? 'music' : 'idle'), 4200); petKnock(0.8); }
  }
  function petLook(e) {
    if (!pet.el || pet.lookRaf) return;
    const px = e.clientX, py = e.clientY;
    pet.lookRaf = requestAnimationFrame(() => {
      pet.lookRaf = 0;
      const pupils = pet.el ? [...pet.el.querySelectorAll('.pet-pupils')] : [];
      if (!pupils.length && !pet.vrm) return;
      const g = Pet.gaze(pet.x + petW() / 2, pet.y + PET_FACE_Y * petScale(), px, py);
      if (pet.vrm) pet.vrm.look((pet.el.classList.contains('flip') ? -1 : 1) * Math.max(-1, Math.min(1, g.x / 3)), Math.max(-1, Math.min(1, -g.y / 3)));
      const mirrored = pet.el.classList.contains('flip') ? -1 : 1; // the drawing is flipped when it has walked left
      for (const p of pupils) p.setAttribute('transform', `translate(${(g.x * 1.6 * mirrored).toFixed(2)} ${(g.y * 1.4).toFixed(2)})`);
    });
  }
  function petBuild() {
    const p = petPrefs();
    const node = el('button', 'pet');
    node.type = 'button';
    node.id = 'pet';
    node.dataset.kind = p.kind;
    node.setAttribute('aria-label', 'Your character. Press to pet it; drag to carry or throw it');
    const face = el('span', 'pet-face');
    if (p.kind === 'own' && /^data:image\/(png|jpeg|gif|webp);base64,/.test(p.img || '')) { const img = el('img'); img.src = p.img; img.alt = ''; img.draggable = false; face.append(img); } else if (p.kind === 'vrm' && petVrmOk(p.vrm) && api && api.mediaUrl) petVrmMount(face); else if (p.kind === 'l2d' && petL2dOk(p.l2d) && api) petL2dMount(face); else face.innerHTML = petSvg(p.kind === 'vrm' || p.kind === 'l2d' ? 'girl' : p.kind);
    const say = el('span', 'pet-say');
    say.hidden = true;
    say.setAttribute('role', 'status');
    node.append(face, say);
    let trail = [], startAt = null;
    node.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      pet.held = { dx: e.clientX - pet.x, dy: e.clientY - pet.y };
      pet.fly = null; pet.walkTo = null;
      startAt = { x: e.clientX, y: e.clientY };
      petKnock(2.2); // it stretches as it is lifted
      trail = [{ t: performance.now(), x: e.clientX, y: e.clientY }];
      try { node.setPointerCapture(e.pointerId); } catch { /* still follows while the pointer is over it */ }
      petMood();
    });
    node.addEventListener('pointermove', (e) => {
      if (!pet.held) return;
      const now = performance.now();
      const prev = trail[trail.length - 1];
      pet.x = e.clientX - pet.held.dx; pet.y = e.clientY - pet.held.dy;
      petKnock(0, -(e.clientX - prev.x) * 1.6); // the body trails behind the hand
      trail.push({ t: now, x: e.clientX, y: e.clientY });
      while (trail.length > 2 && now - trail[0].t > FIDGET_FLICK_MS) trail.shift();
      petPlace();
    });
    const letGo = () => {
      if (!pet.held) return;
      pet.held = null;
      pet.lastTouch = Date.now();
      const a = trail[0], b = trail[trail.length - 1];
      const carried = startAt && Math.hypot(b.x - startAt.x, b.y - startAt.y) >= PET_TAP_PX;
      if (!carried) { pet.crossUntil = 0; pet.happyUntil = Date.now() + Pet.HAPPY_MS; nar('pet'); petSay(petLine('pet'), 1600); petKnock(-2.4); }
      const secs = Math.max(0.016, (b.t - a.t) / 1000), r = petW() / 2;
      const cap = (v) => Math.max(-Fidget.BALL_MAX, Math.min(Fidget.BALL_MAX, v));
      // let go in the air and it falls; thrown, it flies and bounces
      if (carried || pet.y < petFloor()) { pet.fly = { x: pet.x + r, y: pet.y + petH() - r, vx: carried && !petCalm() ? cap((b.x - a.x) / secs) : 0, vy: carried && !petCalm() ? cap((b.y - a.y) / secs) : 0, rest: false }; if (Math.hypot(pet.fly.vx, pet.fly.vy) > 500) petSay(petLine('thrown'), 1500); petRun(); }
      petMood();
    };
    node.addEventListener('pointerup', letGo);
    node.addEventListener('pointercancel', letGo);
    node.addEventListener('lostpointercapture', letGo);
    node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pet.lastTouch = Date.now(); pet.crossUntil = 0; pet.happyUntil = Date.now() + Pet.HAPPY_MS; nar('pet'); petSay(petLine('pet'), 1600); petKnock(-2.4); petMood(); } });
    // the pointer coming near: it notices, perks up, and sometimes says hello
    node.addEventListener('pointerenter', () => {
      node.dataset.hover = '1';
      const now = Date.now(), wasAsleep = pet.mood === 'asleep';
      pet.lastTouch = now;
      petKnock(0.9, 6);
      if (!pet.held && now - pet.hoverSaid > PET_HOVER_SAY_MS) { pet.hoverSaid = now; petSay(petLine(wasAsleep ? 'wake' : 'hover'), 1800); }
      petMood();
    });
    node.addEventListener('pointerleave', () => { delete node.dataset.hover; });
    return node;
  }
  // (re)creates or removes the character to match the setting; safe to call at any time
  function petApply() {
    if (PANE) return paneAsk('petApply');
    const p = petPrefs();
    petVrmDrop();
    if (pet.el) { pet.el.remove(); pet.el = null; }
    clearInterval(pet.think); clearTimeout(pet.sayTimer); cancelAnimationFrame(pet.raf); cancelAnimationFrame(pet.lookRaf);
    Object.assign(pet, { think: 0, raf: 0, lookRaf: 0, fly: null, walkTo: null, held: null, shockUntil: 0, crossUntil: 0, dizzyUntil: 0, jig: { p: 0, v: 0 }, swing: { p: 0, v: 0 }, hair: { p: 0, v: 0 }, hoverSaid: 0, nextChat: 0 });
    window.removeEventListener('pointermove', petLook);
    window.removeEventListener('resize', petFit);
    if (!p.on) return;
    pet.el = petBuild();
    document.body.append(pet.el);
    petFit();
    if (!pet.x && !pet.y) pet.x = Math.max(0, innerWidth - petW() - 40);
    pet.y = petFloor();
    pet.lastTouch = Date.now();
    petPlace();
    petMood();
    pet.think = setInterval(petThink, PET_THINK_MS);
    window.addEventListener('pointermove', petLook, { passive: true });
    window.addEventListener('resize', petFit);
  }
  function petCard() {
    const p = petPrefs();
    const card = el('section', 'wg');
    const turn = (v) => { p.on = v; save(); petApply(); paintWidgets(); if (v) petSay('Hello!'); };
    // picking a character is asking to see it: the choices are always here, and picking one turns it on
    const picked = () => { if (!p.on) return turn(true); save(); petApply(); paintWidgets(); };
    const head = el('div', 'wg-head');
    head.append(el('h3', null, 'Character'), switchCtl(!!p.on, turn));
    card.append(head);
    if (!p.on) card.append(el('div', 'set-hint', 'A little companion that lives on the window. Pet it, carry it, throw it. Pick one, or use your own picture or model.'));
    const row = el('div', 'wg-row');
    const pick = el('select', 'lib-sort');
    pick.id = 'pet-kind';
    pick.setAttribute('aria-label', 'Which character');
    for (const [v, l] of PET_KINDS) pick.append(new Option(l, v));
    pick.value = p.kind;
    const file = el('input');
    file.type = 'file'; file.accept = 'image/png,image/jpeg,image/gif,image/webp'; file.hidden = true;
    file.onchange = async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      try { p.img = await shrinkImage(f); p.kind = 'own'; picked(); } catch { toast('Could not use that picture.'); }
    };
    const vfile = el('input');
    vfile.type = 'file'; vfile.accept = '.vrm'; vfile.hidden = true;
    vfile.onchange = () => { const f = vfile.files[0]; vfile.value = ''; petVrmPick(f); };
    pick.onchange = () => {
      if (pick.value === 'own' && !p.img) { pick.value = p.kind; return file.click(); }
      if (pick.value === 'vrm' && !petVrmOk(p.vrm)) { pick.value = p.kind; return vfile.click(); }
      if (pick.value === 'l2d' && !petL2dOk(p.l2d)) { pick.value = p.kind; return petL2dPick(); }
      p.kind = pick.value; picked();
    };
    const call = el('button', 'btn ghost wg-mini', 'Call it over');
    call.id = 'pet-call';
    call.onclick = () => { pet.walkTo = null; pet.fly = null; pet.x = Math.max(0, Math.min(innerWidth - petW(), innerWidth / 2 - petW() / 2)); pet.y = petFloor(); petPlace(); petReact('Here!'); };
    row.append(pick, file, vfile);
    if (p.on) row.append(call);
    // the two things people look for first, as buttons rather than lines in a list
    const own = el('div', 'wg-row');
    for (const [label, tip, fn] of [['Add a picture…', 'A PNG, JPEG, GIF or WebP of your own', () => file.click()], ['Add a VRM model…', 'A 3D character of your own (.vrm)', () => vfile.click()], ['Add a Live2D model…', 'A Cubism 3 or newer model of your own', () => petL2dPick()]]) {
      const b = el('button', 'btn ghost wg-mini', label);
      b.type = 'button';
      b.title = tip;
      b.onclick = fn;
      own.append(b);
    }
    own.id = 'pet-own';
    card.append(row, own, petSizeSlider());
    if (p.kind === 'own') { const change = el('button', 'link', 'Choose another picture'); change.onclick = () => file.click(); card.append(change); }
    if (p.kind === 'l2d') {
      const change = el('button', 'link', 'Choose another Live2D model'); change.onclick = () => petL2dPick();
      card.append(change, petVrmSliders(), el('div', 'set-hint', 'A Live2D (Cubism 3 or newer) model of your own, kept on this computer. Use one whose licence lets you.'));
    }
    if (p.kind === 'vrm') {
      const change = el('button', 'link', 'Choose another VRM file'); change.onclick = () => vfile.click();
      const who = pet.vrm && pet.vrm.info && pet.vrm.info.name ? `${pet.vrm.info.name}${pet.vrm.info.author ? ` by ${pet.vrm.info.author}` : ''} · ` : '';
      card.append(change, petVrmSliders(), el('div', 'set-hint', `${who}A VRM 0.x or 1.0 model of your own, kept on this computer. Use one whose licence lets you.`));
    }
    return card;
  }

  // ---------- mini games: 2048 ----------
  // The rules are in g2048.js. The board and the best score are kept in settings, so a game
  // survives closing the panel or the app. The card is built once and updated in place, so
  // the keyboard focus stays on the board while playing.
  const game = { card: null, animate: false };
  function gameState() {
    const g = state.settings.games && typeof state.settings.games === 'object' ? state.settings.games : (state.settings.games = {});
    if (!G2048.valid(g.board)) { g.board = G2048.start(Math.random); g.score = 0; }
    g.score = Number.isFinite(g.score) && g.score >= 0 ? g.score : 0;
    g.best = Number.isFinite(g.best) && g.best >= 0 ? g.best : 0;
    return g;
  }
  function gamePaint() {
    const g = gameState(), c = game.card;
    c.querySelectorAll('.g-board > .g-cell').forEach((cell, i) => { // not the copies that slide over them
      const v = g.board[i], was = Number(cell.textContent) || 0;
      cell.classList.remove('new', 'bump');
      if (game.animate && v && v !== was) { void cell.offsetWidth; cell.classList.add(was && v === was * 2 ? 'bump' : 'new'); } // restart the little animation
      cell.textContent = v ? String(v) : '';
      cell.dataset.v = String(Math.min(v, 4096));
    });
    game.animate = false; gameSlide();
    c.querySelector('.g-score').textContent = `Score ${g.score} · Best ${g.best} · Moves ${g.moves || 0}`;
    c.querySelector('#g-undo').disabled = !G2048.valid(g.prev);
    const over = !G2048.canMove(g.board);
    c.querySelector('.g-note').textContent = over ? 'No moves left. Start a new game.' : G2048.won(g.board) ? 'You made 2048! Keep going if you like.' : 'Arrow keys or swipe';
    c.querySelector('.g-board').setAttribute('aria-label', `2048 board. ${g.board.filter(Boolean).length} tiles, highest ${Math.max(...g.board)}. Score ${g.score}`);
  }
  // 2048: each tile slides to its place (a copy of it does, over the board), and only then the new board shows (3.8)
  const SLIDE_MS = 105;
  function gameSlide() {
    const all = game.slide, board = game.card.querySelector('.g-board'), old = board.querySelector('.g-fly'); game.slide = null; if (old) old.remove(); // a quick next move does not wait for the last one
    if (!all || calmMotion() || !gameSeen('2048')) return;
    const cells = board.querySelectorAll(':scope > .g-cell'), layer = el('div', 'g-fly'); if (!cells[0].offsetWidth) return;
    for (const m of all) { const a = cells[m.from], b = cells[m.to], n = el('div', 'g-cell', String(m.v)); n.dataset.v = String(Math.min(m.v, 4096)); n.style.cssText = `left:${a.offsetLeft}px;top:${a.offsetTop}px;width:${a.offsetWidth}px;height:${a.offsetHeight}px`; layer.append(n); if (m.from !== m.to) n.animate([{ transform: 'none' }, { transform: `translate(${b.offsetLeft - a.offsetLeft}px, ${b.offsetTop - a.offsetTop}px)` }], { duration: SLIDE_MS, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' }); }
    board.append(layer); setTimeout(() => layer.remove(), SLIDE_MS);
  }
  function gameMove(dir) {
    const g = gameState();
    const m = G2048.move(g.board, dir);
    if (!m.moved) return;
    game.slide = G2048.paths(g.board, dir);
    const wasWon = G2048.won(g.board);
    g.prev = [...g.board]; g.prevScore = g.score; // one step of undo
    g.board = G2048.addTile(m.board, Math.random);
    g.score += m.gained;
    g.moves = (g.moves || 0) + 1;
    game.animate = true;
    g.best = Math.max(g.best, g.score);
    gSave();
    gamePaint();
    if (!wasWon && G2048.won(g.board)) petReact('2048!');
  }
  // is this game on the screen now: in Widgets, or large. What runs by a clock stops when it is not
  const gameSeen = (tab) => !!game.card && game.card.isConnected && (!$('#widgets').hidden || !!game.big) && !document.hidden && gameState().tab === tab;
  // ----- large (3.7.0) -----
  // The card itself moves into a window over the page, so a game goes on where it was; closing puts it back.
  // Every board grows as a whole (CSS zoom) until it fills the room there is. In a widget that was pulled wide it grows too.
  const GAME_ROOM = 330, GAME_ZOOM = [1, 3.4]; // the width the boards were made for; how much smaller or larger they may get
  function gameFit() {
    const card = game.card, p = card && card.querySelector('.g-pane:not([hidden])');
    if (!p || !card.isConnected) return;
    p.style.zoom = '';
    const box = game.big ? game.big.querySelector('.gb-room') : card, wide = (box.clientWidth - (game.big ? 24 : 32)) / GAME_ROOM;
    let k = wide;
    if (game.big) { p.style.width = `${GAME_ROOM}px`; k = Math.min(wide, (box.clientHeight - card.querySelector('.wg-head').offsetHeight - 56) / Math.max(120, p.offsetHeight)); } else p.style.width = '';
    k = Math.max(GAME_ZOOM[0], Math.min(GAME_ZOOM[1], k)); if (game.big && Math.min(wide, k) < 1) k = Math.max(0.6, Math.min(wide, k));
    p.style.zoom = k > 1.04 || k < 0.98 ? k.toFixed(3) : '';
    const a = arUI.all.get(p.dataset.game); if (a) { a.k = 0; if (!a.on) a.paint(); } // drawn again as sharp as it is large now
  }
  // its button: arrows that point outwards while the card is small, inwards while it is large (3.7.2)
  const gameArrows = (b, large) => sizeArrows(b, large, large ? 'Back to Widgets (Esc)' : 'Play large');
  function gameLarge() {
    if (game.big) return gameSmall();
    const card = game.card, over = el('div', 'overlay game-big'), box = el('div', 'modal gb-box'), room = el('div', 'gb-room'), was = document.activeElement; over.id = 'game-big';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Games');
    game.hold = el('section', 'wg gb-hold'); game.hold.append(el('h3', null, 'Games'), el('p', 'set-hint', 'Playing in the large window.'));
    const back = el('button', 'btn ghost wg-mini', 'Bring it back'); back.type = 'button'; back.onclick = gameSmall; game.hold.append(back);
    game.hold.style.cssText = card.style.cssText; if (card.dataset.wg) game.hold.dataset.wg = card.dataset.wg; // the same room in the panel, so nothing there moves
    card.replaceWith(game.hold);
    game.big = over; game.was = was; document.body.classList.add('gaming'); nar('play');
    room.append(card); box.append(room); over.append(box); document.body.append(over);
    over.addEventListener('pointerdown', (e) => { if (e.target === over) gameSmall(); });
    game.esc = (e) => { if (e.key === 'Escape' && !(gz.solSel || cz2.sel >= 0 || cz2.promo)) { // what is picked up in a game is put down first
      e.preventDefault(); e.stopImmediatePropagation(); gameSmall(); } };
    window.addEventListener('keydown', game.esc, true);
    game.watch = new ResizeObserver(() => gameFit()); game.watch.observe(room);
    gameArrows(game.largeBtn, true);
    gameFit();
    const first = card.querySelector('.g-pane:not([hidden]) [tabindex="0"], .g-pane:not([hidden]) button:not(:disabled)'); if (first) first.focus();
    return undefined;
  }
  function gameSmall() {
    if (!game.big) return;
    const over = game.big; game.watch.disconnect(); window.removeEventListener('keydown', game.esc, true); game.big = game.watch = game.esc = null;
    if (game.hold.isConnected) game.hold.replaceWith(game.card);
    game.hold = null; over.remove(); document.body.classList.remove('gaming'); wallRun();
    gameArrows(game.largeBtn, false);
    gameFit(); gamesShow(game.card, gameState().tab);
    if (game.was && game.was.isConnected) game.was.focus();
    game.was = null;
  }
  function gamesCard() {
    if (game.card) { gamePaint(); if (game.big) return game.hold; gamesShow(game.card, gameState().tab); return game.card; }
    const card = el('section', 'wg');
    game.card = card;
    const head = el('div', 'wg-head');
    const fresh = el('button', 'btn ghost wg-mini', 'New game');
    fresh.id = 'g-new';
    fresh.onclick = () => { const g = gameState(); g.board = G2048.start(Math.random); g.score = 0; g.moves = 0; g.prev = null; game.animate = true; gSave(); gamePaint(); board.focus(); };
    const undo = el('button', 'btn ghost wg-mini', 'Undo');
    undo.id = 'g-undo';
    undo.title = 'Take back the last move (Z)';
    const undoMove = () => { const g = gameState(); if (!G2048.valid(g.prev)) return; g.board = g.prev; g.score = Number.isFinite(g.prevScore) ? g.prevScore : g.score; g.moves = Math.max(0, (g.moves || 0) - 1); g.prev = null; gSave(); gamePaint(); board.focus(); };
    undo.onclick = undoMove;
    const tools = el('div', 'g-tools');
    tools.append(undo, fresh);
    const large = el('button', 'icon-btn g-large'); large.type = 'button'; gameArrows(large, false); large.onclick = gameLarge; game.largeBtn = large;
    head.append(el('h3', null, 'Games'), large, gamesTabs(card));
    const board = el('div', 'g-board');
    board.tabIndex = 0;
    board.setAttribute('role', 'application');
    for (let i = 0; i < G2048.SIZE * G2048.SIZE; i++) board.append(el('div', 'g-cell'));
    const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
    board.addEventListener('keydown', (e) => { if ((e.key === 'z' || e.key === 'Z') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); return undoMove(); } const dir = KEYS[e.key]; if (!dir || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); gameMove(dir); });
    let from = null;
    board.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; board.focus(); });
    board.addEventListener('pointerup', (e) => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      from = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      gameMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    });
    const foot = el('div', 'fg-foot');
    foot.append(el('span', 'set-hint g-note'), el('span', 'set-hint g-score'));
    const p2048 = el('div', 'g-pane');
    p2048.dataset.game = '2048';
    const top = el('div', 'g-top');
    top.append(el('span', 'set-hint', 'Arrows, W A S D or swipe · Z undoes'), tools);
    p2048.append(top, board, foot);
    card.append(head, p2048, minesPane(), snakePane(), pairsPane(), ...morePanes(), ...cardPanes(), chessPane(), ...arcadePanes(), ...boardPanes());
    gamesShow(card, gameState().tab);
    gamePaint();
    return card;
  }
  function wirePlay() {
    petApply();
    document.addEventListener('visibilitychange', petRun);
    window.heliumDiagnostics.petWalk = (to) => { if (!pet.el) return false; pet.lastTouch = Date.now() - Pet.BORED_AFTER_MS * 2; pet.walkTo = to; petMood(); petRun(); return true; };
    window.heliumDiagnostics.pet = () => ({ on: !!pet.el, x: pet.x, y: pet.y, floor: petFloor(), mood: pet.el ? pet.el.dataset.mood : '', fly: pet.fly ? { ...pet.fly } : null, jiggle: pet.jig.p, swing: pet.swing.p, hair: pet.hair.p, hover: !!(pet.el && pet.el.dataset.hover), pose: pet.el ? pet.el.querySelector('.pet-face').style.transform : '', flying: !!pet.fly, walking: pet.walkTo != null, running: !!pet.raf, thinking: !!pet.think, says: pet.el && !pet.el.querySelector('.pet-say').hidden ? pet.el.querySelector('.pet-say').textContent : '' });
    window.heliumDiagnostics.petTest = (patch) => { Object.assign(pet, patch); petThink(); }; // tests move its clock instead of waiting
  }

  // ---------- Settings -> Updates: what changed in each version, and what is planned ----------
  // The text is built into the app from CHANGELOG.md and docs/COMING.md (web/whatsnew.js).
  let newsTab = 'changes';
  // **bold** and `code` only; everything else stays plain text
  function newsLine(text) {
    const li = el('li');
    for (const piece of String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
      if (/^\*\*[^*]+\*\*$/.test(piece)) li.append(el('b', null, piece.slice(2, -2)));
      else if (/^`[^`]+`$/.test(piece)) li.append(el('code', null, piece.slice(1, -1)));
      else if (piece) li.append(piece);
    }
    return li;
  }
  function paintNews() {
    const data = window.HELIUM_NEWS || { changes: [], coming: [] };
    const body = $('#news-body');
    body.replaceChildren();
    for (const id of ['changes', 'coming']) { const b = $(`#news-tab-${id}`); b.classList.toggle('on', id === newsTab); b.setAttribute('aria-selected', id === newsTab ? 'true' : 'false'); }
    const list = (items) => { const ul = el('ul'); for (const i of items) ul.append(newsLine(i)); return ul; };
    if (newsTab === 'coming') {
      body.append(el('p', 'set-hint', 'Planned, in rough order. None of this is in the app yet, and plans change.'));
      for (const s of data.coming) body.append(el('h3', null, s.title), list(s.items));
    } else {
      for (const v of data.changes) {
        body.append(el('h3', null, v.title));
        for (const g of v.groups) { if (g.title) body.append(el('h4', null, g.title)); body.append(list(g.items)); }
      }
    }
    if (!body.children.length) body.append(el('p', 'set-hint', 'Nothing to show.'));
    body.scrollTop = 0;
  }
  function openNews(tab) {
    const o = $('#news-overlay');
    if (tab === false) { o.hidden = true; return; }
    newsTab = tab === 'coming' ? 'coming' : 'changes';
    o.hidden = false;
    paintNews();
    $('#news-close').focus();
  }
  function wireNews() {
    $('#news-close').onclick = () => openNews(false);
    $('#news-tab-changes').onclick = () => openNews('changes');
    $('#news-tab-coming').onclick = () => openNews('coming');
    $('#news-overlay').addEventListener('mousedown', (e) => { if (e.target === $('#news-overlay')) openNews(false); });
    $('#news-overlay').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); openNews(false); } });
  }

  // ---------- news (Widgets; needs internet; off until switched on) ----------
  // Headlines from RSS or Atom feeds the user picks. Rust fetches and reads each feed; this
  // part keeps the last headlines so they still show offline, and opens a story in the browser.
  const NEWS_FEEDS_MAX = 12;
  const NEWS_STALE_MS = 30 * 60 * 1000; // feeds are fetched again when the card is shown after this long
  const NEWS_SHOWN = 8; // headlines shown before “more” is pressed
  const NEWS_DEFAULTS = [['BBC News', 'https://feeds.bbci.co.uk/news/rss.xml'], ['BBC Science', 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml'], ['Nature', 'https://www.nature.com/nature.rss'], ['Hacker News', 'https://news.ycombinator.com/rss']];
  const NEWS_MORE = 10; // how many more headlines each “more” adds
  const newsUI = { busy: false, note: '', only: '', shown: NEWS_SHOWN };
  function newsState() {
    const n = state.settings.news && typeof state.settings.news === 'object' ? state.settings.news : (state.settings.news = {});
    if (!Array.isArray(n.feeds)) n.feeds = NEWS_DEFAULTS.map(([name, url]) => ({ name, url }));
    n.feeds = n.feeds.filter((f) => f && typeof f.url === 'string').slice(0, NEWS_FEEDS_MAX);
    if (!n.cache || typeof n.cache !== 'object') n.cache = {};
    for (const url of Object.keys(n.cache)) if (!n.feeds.some((f) => f.url === url)) delete n.cache[url]; // nothing is kept for a feed that was removed
    return n;
  }
  async function newsRefresh(force) {
    const n = newsState();
    if (!state.settings.newsOn || newsUI.busy || !api || !api.newsFeed) return;
    const due = n.feeds.filter((f) => force || !n.cache[f.url] || Date.now() - n.cache[f.url].at > NEWS_STALE_MS);
    if (!due.length) return;
    newsUI.busy = true; newsUI.note = '';
    paintWidgets();
    if (state.mode === 'desktop') renderDesktop();
    const failed = [];
    await Promise.all(due.map(async (f) => {
      try {
        const r = await api.newsFeed(f.url);
        const items = (Array.isArray(r.items) ? r.items : []).map((i) => ({ title: String(i.title || '').slice(0, 200), link: safeLink(i.link), date: String(i.date || '').slice(0, 40), summary: String(i.summary || '').slice(0, 300) })).filter((i) => i.title && i.link);
        n.cache[f.url] = { at: Date.now(), items };
        if (!f.name && r.name) f.name = String(r.name).slice(0, 60);
      } catch (e) { failed.push(`${f.name || f.url}: ${String(e && e.message || e) === 'offline' ? 'no internet connection' : String(e && e.message || e)}`); }
    }));
    newsUI.busy = false;
    newsUI.note = failed.join(' · ');
    save();
    paintWidgets();
    if (state.mode === 'desktop') renderDesktop(); // the Desktop's News card too
  }
  // One list, newest first, across every feed; a chip picks one source. Each headline shows where
  // it came from and how old it is (2.7 test 5; before that it was a flat list of plain titles).
  const newsWhen = (i) => { const t = Date.parse(i.date || ''); return Number.isFinite(t) ? t : 0; };
  function newsItems(n, only) {
    const out = [];
    for (const f of n.feeds) {
      if (only && f.url !== only) continue;
      const c = n.cache[f.url];
      for (const i of (c && c.items) || []) out.push({ ...i, feed: f, at: newsWhen(i) });
    }
    // feeds that give no date keep their own order, after the dated ones
    return out.sort((a, b) => b.at - a.at);
  }
  const newsSource = (f) => f.name || f.url.replace(/^https:\/\/(www\.)?/, '').split('/')[0];
  function newsRow(x) {
    const row = el('button', 'news-item');
    row.type = 'button';
    row.title = `${x.title}\n${x.link}\nOpens in your web browser`;
    const meta = el('div', 'news-meta');
    meta.append(el('span', 'news-src', newsSource(x.feed)));
    if (x.at) meta.append(el('span', 'news-when', fmtAgo(x.at)));
    row.append(meta, el('div', 'news-title', x.title));
    if (x.summary) row.append(el('div', 'news-sum', x.summary));
    row.onclick = () => { const url = safeLink(x.link); if (url && api) api.openExternal(url).catch(() => toast('Could not open the link.')); };
    return row;
  }
  function newsCard() {
    const card = el('section', 'wg news');
    const head = el('div', 'wg-head');
    const on = !!state.settings.newsOn;
    head.append(el('h3', null, 'News'), el('span', 'set-hint', 'needs internet'), switchCtl(on, (v) => { state.settings.newsOn = v; save(); paintWidgets(); if (state.mode === 'desktop') renderDesktop(); if (v) newsRefresh(false); }));
    card.append(head);
    if (!on) { card.append(el('div', 'set-hint', 'Headlines from news feeds you choose. Nothing is fetched until you switch this on; only the feed addresses are contacted.')); return card; }
    const n = newsState();
    if (newsUI.only && !n.feeds.some((f) => f.url === newsUI.only)) newsUI.only = '';
    const newest = Math.max(0, ...n.feeds.map((f) => (n.cache[f.url] ? n.cache[f.url].at : 0)));
    const bar = el('div', 'wg-row news-bar');
    const refresh = el('button', 'btn ghost wg-mini', newsUI.busy ? 'Fetching…' : 'Refresh');
    refresh.id = 'news-refresh';
    refresh.disabled = newsUI.busy;
    refresh.onclick = () => newsRefresh(true);
    const add = el('button', 'btn ghost wg-mini', '+ Feed');
    add.id = 'news-add';
    add.title = 'Add the address of an RSS or Atom feed';
    add.onclick = () => {
      if (n.feeds.length >= NEWS_FEEDS_MAX) return toast(`That is ${NEWS_FEEDS_MAX} feeds. Remove one first.`);
      askName({ heading: 'Add a news feed', name: '', maxLength: 500, placeholder: 'https://… (an RSS or Atom address)',
        onSave: (text) => {
          const url = safeLink(text);
          if (!url || !url.startsWith('https://')) return toast('A feed address has to start with https://');
          if (n.feeds.some((f) => f.url === url)) return toast('That feed is already in your list.');
          n.feeds.push({ name: '', url });
          save();
          newsRefresh(false);
          paintWidgets();
        } });
    };
    bar.append(refresh, add, el('span', 'set-hint news-when', newsUI.busy ? 'fetching…' : newest ? `updated ${fmtAgo(newest)}` : 'not fetched yet'));
    card.append(bar);
    // the sources, as chips: All, then one per feed (× removes it)
    if (n.feeds.length) {
      const chips = el('div', 'news-chips');
      const chip = (label, url) => {
        const b = el('button', 'news-chip' + (newsUI.only === url ? ' on' : ''), label);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(newsUI.only === url));
        b.onclick = () => { newsUI.only = newsUI.only === url ? '' : url; newsUI.shown = NEWS_SHOWN; paintWidgets(); };
        return b;
      };
      chips.append(chip('All', ''));
      for (const f of n.feeds) {
        const c = chip(newsSource(f), f.url);
        const x = el('span', 'news-x', '×');
        x.title = `Remove ${newsSource(f)}`;
        x.onclick = (e) => {
          e.stopPropagation();
          const at = n.feeds.indexOf(f), kept = n.cache[f.url];
          n.feeds.splice(at, 1); delete n.cache[f.url];
          if (newsUI.only === f.url) newsUI.only = '';
          save(); paintWidgets();
          toast('Feed removed.', { label: 'Undo', fn: () => { n.feeds.splice(at, 0, f); if (kept) n.cache[f.url] = kept; save(); paintWidgets(); } });
        };
        c.append(x);
        chips.append(c);
      }
      card.append(chips);
    }
    if (newsUI.note) card.append(el('div', 'wx-offline', newsUI.note));
    const all = newsItems(n, newsUI.only);
    const list = el('div', 'news-list');
    for (const x of all.slice(0, newsUI.shown)) list.append(newsRow(x));
    card.append(list);
    if (all.length > newsUI.shown) {
      const m = el('button', 'link', `${all.length - newsUI.shown} more`);
      m.onclick = () => { newsUI.shown += NEWS_MORE; paintWidgets(); };
      card.append(m);
    }
    if (!n.feeds.length) card.append(el('div', 'set-hint', 'No feeds yet. Press + Feed.'));
    else if (!all.length && !newsUI.busy) card.append(el('div', 'set-hint', 'No headlines yet. Press Refresh.'));
    queueMicrotask(() => newsRefresh(false));
    return card;
  }

  const fmtAgo = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
