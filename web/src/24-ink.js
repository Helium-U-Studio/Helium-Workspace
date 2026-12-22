  // ---------- drawing on the notes space: pen, marker, pencil, shapes, eraser ----------
  // Ink is a list of strokes in the same coordinates as the notes, drawn in one SVG layer under
  // them, so it pans and zooms with the space. While a drawing tool is picked, a transparent
  // layer over the wall takes the pointer; with the arrow tool picked the space behaves as before.
  const INK_TOOLS = {
    pen: { label: 'Pen', width: 3, opacity: 1 },
    marker: { label: 'Marker', width: 16, opacity: 0.4 },
    pencil: { label: 'Pencil', width: 1.6, opacity: 0.78 },
    line: { label: 'Line', width: 3, opacity: 1, shape: true },
    arrow: { label: 'Arrow', width: 3, opacity: 1, shape: true },
    rect: { label: 'Box', width: 3, opacity: 1, shape: true },
    ellipse: { label: 'Circle', width: 3, opacity: 1, shape: true },
  };
  const INK_COLORS = ['#e7e9ef', '#1d1f24', '#ef6b67', '#f0b35a', '#f0d35a', '#3fc59a', '#3ec3d6', '#7c9cff', '#b58cff', '#f07fbd'];
  const INK_SIZES = [['S', 0.6], ['M', 1], ['L', 2]];
  const INK_MAX_STROKES = 4000; // the oldest strokes are not dropped: drawing stops and says so
  const INK_MAX_POINTS = 3000; // per stroke; a longer drag simply ends the stroke there
  const INK_MIN_STEP = 2; // screen pixels the pointer must move before a new point is kept
  const INK_ERASE_REACH = 8; // screen pixels around the pointer that the eraser touches
  const INK_ARROW_HEAD = 14; // arrow head length, in space units, before stroke width
  const ink = { tool: null, color: INK_COLORS[7], size: 1 }; // tool null = the arrow (select and move)
  let inkLayer = null, inkCatch = null, inkBar = null;

  const r1 = (v) => Math.round(v * 10) / 10; // one decimal keeps the file small
  // A freehand stroke as a smooth path: straight to the first midpoint, then curves through midpoints.
  function freehandPath(p) {
    if (p.length < 4) return `M${p[0]} ${p[1]}l0.01 0`; // a dot
    let d = `M${p[0]} ${p[1]}`;
    for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${r1((p[i] + p[i + 2]) / 2)} ${r1((p[i + 1] + p[i + 3]) / 2)}`;
    return d + `L${p[p.length - 2]} ${p[p.length - 1]}`;
  }
  function strokePath(s) {
    const p = s.pts;
    if (!INK_TOOLS[s.tool] || !INK_TOOLS[s.tool].shape) return freehandPath(p);
    const [x1, y1, x2, y2] = p;
    if (s.tool === 'rect') return `M${x1} ${y1}H${x2}V${y2}H${x1}Z`;
    if (s.tool === 'ellipse') {
      const rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
      return `M${r1(cx - rx)} ${cy}a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(rx * 2)} 0a${r1(rx)} ${r1(ry)} 0 1 0 ${r1(-rx * 2)} 0Z`;
    }
    let d = `M${x1} ${y1}L${x2} ${y2}`;
    if (s.tool === 'arrow') {
      const a = Math.atan2(y2 - y1, x2 - x1), h = INK_ARROW_HEAD + s.w * 2;
      for (const side of [-1, 1]) d += `M${x2} ${y2}L${r1(x2 - h * Math.cos(a + side * 0.45))} ${r1(y2 - h * Math.sin(a + side * 0.45))}`;
    }
    return d;
  }
  function strokeNode(s) {
    const t = INK_TOOLS[s.tool] || INK_TOOLS.pen;
    const path = svgEl('path', { d: strokePath(s), fill: 'none', stroke: s.color, 'stroke-width': String(s.w), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: String(t.opacity) });
    path.dataset.id = s.id;
    return path;
  }
  const validStroke = (s) => s && typeof s.id === 'string' && Array.isArray(s.pts) && s.pts.length >= 2 && s.pts.length % 2 === 0
    && s.pts.every(Number.isFinite) && /^#[0-9a-f]{6}$/i.test(s.color || '') && s.w > 0 && s.w < 200;

  function paintInk() {
    if (!inkLayer) return;
    inkLayer.replaceChildren(...state.strokes.map(strokeNode));
  }

  // distance from a point to the segment a-b, squared
  function segDist2(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
    const x = ax + t * dx - px, y = ay + t * dy - py;
    return x * x + y * y;
  }
  // the points that outline a stroke, for the eraser's hit test
  function outline(s) {
    const t = INK_TOOLS[s.tool];
    if (!t || !t.shape) return s.pts;
    const [x1, y1, x2, y2] = s.pts;
    if (s.tool === 'rect') return [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1];
    if (s.tool === 'ellipse') {
      const out = [], rx = (x2 - x1) / 2, ry = (y2 - y1) / 2, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
      for (let i = 0; i <= 24; i++) out.push(cx + rx * Math.cos((i / 24) * 2 * Math.PI), cy + ry * Math.sin((i / 24) * 2 * Math.PI));
      return out;
    }
    return s.pts;
  }
  function strokeHit(s, x, y, reach) {
    const o = outline(s), lim = (reach + s.w / 2) ** 2;
    if (o.length === 2) return (o[0] - x) ** 2 + (o[1] - y) ** 2 <= lim;
    for (let i = 0; i < o.length - 2; i += 2) if (segDist2(x, y, o[i], o[i + 1], o[i + 2], o[i + 3]) <= lim) return true;
    return false;
  }

  function setInkTool(tool) {
    ink.tool = tool;
    if (inkCatch) { inkCatch.hidden = !tool; inkCatch.dataset.tool = tool || ''; }
    if (inkBar) inkBar.querySelectorAll('[data-tool]').forEach((b) => { const on = b.dataset.tool === (tool || 'select'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    if (tool) { noteSel.clear(); paintSel(); }
  }

  const INK_ICONS = {
    select: 'M5 3l13 8-6 1.5L9 19z',
    pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
    marker: 'M6 21h6M7 17l-1-3 9-10 4 4-9 9zM9 18l-2-2',
    pencil: 'M4 20l1.5-5L15 5.5l3.5 3.5L9 18.5zM5.5 15L9 18.5M13 7.5l3.5 3.5',
    line: 'M5 19L19 5',
    arrow: 'M5 19L19 5M11 5h8v8',
    rect: 'M4 6h16v12H4z',
    ellipse: 'M12 5.5c4.7 0 8.5 2.9 8.5 6.5s-3.8 6.5-8.5 6.5S3.500 15.6 3.500 12 7.300 5.500 12 5.500z',
    eraser: 'M4 16l9-10 7 6-7 8H8zM9 20h11M10 9l7 6',
  };
  function inkIcon(name) {
    const svg = svgEl('svg', { viewBox: '0 0 24 24', width: '18', height: '18', 'aria-hidden': 'true' });
    svg.append(svgEl('path', { d: INK_ICONS[name], fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return svg;
  }

  function inkToolbar() {
    const bar = el('div', 'ink-bar');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Drawing tools');
    const tool = (id, label) => {
      const b = el('button', 'ink-btn');
      b.type = 'button';
      b.dataset.tool = id;
      b.title = label;
      b.setAttribute('aria-label', label);
      b.append(inkIcon(id));
      b.onclick = () => setInkTool(id === 'select' ? null : id);
      return b;
    };
    bar.append(tool('select', 'Select and move (Esc)'));
    for (const [id, t] of Object.entries(INK_TOOLS)) bar.append(tool(id, t.label));
    bar.append(tool('eraser', 'Eraser: drag over drawing to remove it'), el('span', 'ink-sep'));
    const sizes = el('div', 'ink-sizes');
    for (const [label, mult] of INK_SIZES) {
      const b = el('button', 'ink-btn ink-size' + (ink.size === mult ? ' on' : ''), label);
      b.type = 'button';
      b.title = `Thickness: ${{ S: 'thin', M: 'medium', L: 'thick' }[label]}`;
      b.onclick = () => { ink.size = mult; sizes.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); };
      sizes.append(b);
    }
    const colors = el('div', 'ink-colors');
    const mark = () => colors.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.color === ink.color));
    for (const c of INK_COLORS) {
      const b = el('button', 'ink-color');
      b.type = 'button';
      b.dataset.color = c;
      b.style.background = c;
      b.title = `Colour ${c}`;
      b.setAttribute('aria-label', `Colour ${c}`);
      b.onclick = () => { ink.color = c; custom.value = c; mark(); };
      colors.append(b);
    }
    const custom = el('input', 'ink-custom');
    custom.type = 'color';
    custom.value = ink.color;
    custom.title = 'Any colour';
    custom.setAttribute('aria-label', 'Any colour');
    custom.oninput = () => { ink.color = custom.value; mark(); };
    const clear = el('button', 'ink-btn ink-clear', 'Clear');
    clear.type = 'button';
    clear.title = 'Remove all drawing (Ctrl + Z brings it back)';
    clear.onclick = () => {
      if (!state.strokes.length) return toast('There is no drawing to clear.');
      const before = snapshot();
      state.strokes = [];
      save();
      paintInk();
      undoable('Cleared the drawing', before);
    };
    bar.append(sizes, colors, custom, el('span', 'ink-sep'), clear);
    mark();
    return bar;
  }

  // Called by renderNotes each time the wall is rebuilt. Old nodes (and their listeners) go with the old wall.
  function mountInk(wall, space) {
    inkLayer = svgEl('svg', { class: 'ink', 'aria-hidden': 'true' });
    space.prepend(inkLayer);
    inkCatch = el('div', 'ink-catch');
    inkBar = inkToolbar();
    wall.append(inkCatch, inkBar);
    paintInk();
    setInkTool(ink.tool);

    inkCatch.addEventListener('dblclick', (e) => e.stopPropagation()); // no new note while drawing
    inkCatch.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || spaceDown) return; // middle-drag and Space + drag still move the space
      e.stopPropagation();
      e.preventDefault();
      try { inkCatch.setPointerCapture(e.pointerId); } catch { /* synthetic events in tests */ }
      const erasing = ink.tool === 'eraser';
      const meta = INK_TOOLS[ink.tool];
      const z = V().z;
      const start = toSpace(e.clientX, e.clientY);
      let lastX = e.clientX, lastY = e.clientY, live = null, stroke = null, before = null, erased = 0;

      const eraseAt = (cx, cy) => {
        const p = toSpace(cx, cy), reach = INK_ERASE_REACH / z;
        const hit = state.strokes.filter((s) => strokeHit(s, p.x, p.y, reach));
        if (!hit.length) return;
        if (!before) before = snapshot();
        const gone = new Set(hit.map((s) => s.id));
        state.strokes = state.strokes.filter((s) => !gone.has(s.id));
        inkLayer.querySelectorAll('path').forEach((n) => { if (gone.has(n.dataset.id)) n.remove(); });
        erased += hit.length;
      };

      if (erasing) eraseAt(e.clientX, e.clientY);
      else {
        if (state.strokes.length >= INK_MAX_STROKES) { toast(`This space holds ${INK_MAX_STROKES} strokes at most. Erase some to draw more.`); return; }
        stroke = { id: uid(), tool: ink.tool, color: ink.color, w: r1(meta.width * ink.size), pts: meta.shape ? [r1(start.x), r1(start.y), r1(start.x), r1(start.y)] : [r1(start.x), r1(start.y)] };
        live = strokeNode(stroke);
        inkLayer.append(live);
      }

      const move = (ev) => {
        if (erasing) return eraseAt(ev.clientX, ev.clientY);
        const p = toSpace(ev.clientX, ev.clientY);
        if (meta.shape) {
          stroke.pts[2] = r1(p.x);
          stroke.pts[3] = r1(p.y);
          // Shift keeps boxes square, circles round and lines at 45° steps
          if (ev.shiftKey) {
            const dx = p.x - stroke.pts[0], dy = p.y - stroke.pts[1];
            if (stroke.tool === 'rect' || stroke.tool === 'ellipse') { const m = Math.max(Math.abs(dx), Math.abs(dy)); stroke.pts[2] = r1(stroke.pts[0] + Math.sign(dx || 1) * m); stroke.pts[3] = r1(stroke.pts[1] + Math.sign(dy || 1) * m); }
            else { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dx, dy); stroke.pts[2] = r1(stroke.pts[0] + len * Math.cos(a)); stroke.pts[3] = r1(stroke.pts[1] + len * Math.sin(a)); }
          }
        } else {
          if (Math.hypot(ev.clientX - lastX, ev.clientY - lastY) < INK_MIN_STEP || stroke.pts.length >= INK_MAX_POINTS * 2) return;
          lastX = ev.clientX; lastY = ev.clientY;
          stroke.pts.push(r1(p.x), r1(p.y));
        }
        live.setAttribute('d', strokePath(stroke));
      };
      const up = () => {
        inkCatch.removeEventListener('pointermove', move);
        inkCatch.removeEventListener('pointerup', up);
        inkCatch.removeEventListener('pointercancel', up);
        if (erasing) {
          if (erased) { save(); undoable(`Erased ${erased} stroke${erased === 1 ? '' : 's'}`, before); }
          return;
        }
        // a shape with no size is a slip of the hand, not a shape
        if (meta.shape && Math.hypot(stroke.pts[2] - stroke.pts[0], stroke.pts[3] - stroke.pts[1]) < 3 / z) { live.remove(); return; }
        state.strokes.push(stroke);
        save();
      };
      inkCatch.addEventListener('pointermove', move);
      inkCatch.addEventListener('pointerup', up);
      inkCatch.addEventListener('pointercancel', up);
    });
  }
