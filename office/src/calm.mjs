// Less work for each key and each step of a drag (3.7.4). The editors drew every page, or the whole ribbon, anew
// for each of them. build.mjs puts these in their place. The page patcher is checked against the editor's own full
// drawing, page by page and after every edit, by test/office-pages (docs/TESTING.md, "Office pages").

/** Deep equality of the plain data a layout is made of. */
export function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return a !== a && b !== b;
  if (Array.isArray(a)) { if (!Array.isArray(b) || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false; return true; }
  if (a.constructor !== b.constructor || a instanceof Map || a instanceof Set || ArrayBuffer.isView(a)) return false;
  const keys = Object.keys(a); if (keys.length !== Object.keys(b).length) return false;
  for (const k of keys) if (!(k in b) || !same(a[k], b[k])) return false;
  return true;
}
/** Which paragraph (or part of one, over a page end) or table a block is. */
const keyOf = (box) => (box.kind === 'paragraph' ? `${box.blockId} ${box.lines[0] ? box.lines[0].sourceStart : ''}` : `t ${box.blockId ?? (box.rows && box.rows[0] && box.rows[0].cells[0] && box.rows[0].cells[0][0] ? box.rows[0].cells[0][0].blockId : '')}`);
/** Equal apart from the named keys. */
function sameBut(a, b, left) {
  if (a === b) return true;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!left.includes(k) && !same(a[k], b[k])) return false;
  return true;
}
/** Whether the sections are the same but for the text in them: a document with several gets new ones for each key. */
const sameStories = (a, b) => a === b || (!!a && !!b && a.length === b.length && a.every((s, i) => sameBut(s, b[i], ['blocks'])));
const DECOR = ':scope > .dve-print-header, :scope > .dve-print-footer, :scope > .dve-print-float[data-story], :scope > .dve-print-watermark';
const equalNodes = (a, b) => a.length === b.length && a.every((n, i) => n.isEqualNode(b[i]));

/**
 * Brings a page on the screen up to date without drawing it anew: blocks that are the same stay, those that only
 * moved get their new place, the rest is drawn. `now` and the page's last `view` hold what a page is drawn from.
 * Answers false when that cannot be done safely; the page is then drawn as before.
 */
let drawing = 0;
/** After a header or a note was written on the page itself, what stands there is no longer what was drawn: all pages anew, once. */
export function drawAnew() { drawing++; }

const TEXT_AT = ['yPx', 'sourceStart', 'sourceEnd', 'nextToken', 'nextTokenOffset', 'firstToken', 'fragments'], AT = ['sourceStart', 'sourceEnd', 'runIndex'];
/** Whether two lines look the same: they may stand elsewhere, on the page or in the text of their paragraph. */
const sameLine = (a, b) => a === b || (sameBut(a, b, TEXT_AT) && a.fragments.length === b.fragments.length && a.fragments.every((f, i) => f === b.fragments[i] || (!f.object && !b.fragments[i].object && sameBut(f, b.fragments[i], AT))));
const put = (el, line) => { const a = String(line.sourceStart ?? 0), b = String(line.sourceEnd ?? 0); if (el.dataset.sourceStart !== a) el.dataset.sourceStart = a; if (el.dataset.sourceEnd !== b) el.dataset.sourceEnd = b; };
/**
 * A paragraph that changed: only its lines that look different are drawn (3.8.1). Lines before and after the change stay
 * and learn where they stand now. False when the paragraph has to be drawn whole.
 */
function patchLines(el, was, box, draw, hits) {
  if (was.kind !== 'paragraph' || box.kind !== 'paragraph' || was.frame || box.frame || was.turnedText || box.turnedText || !sameBut(was, box, ['yPx', 'heightPx', 'lines'])) return false;
  const a = was.lines, b = box.lines, els = [...el.children]; if (els.length !== a.length || !els.every((n) => hits.has(n))) return false;
  let from = 0, end = 0; const least = Math.min(a.length, b.length);
  while (from < least && sameLine(a[from], b[from])) from++;
  while (end < least - from && sameLine(a[a.length - 1 - end], b[b.length - 1 - end])) end++;
  const keep = (n, line) => {
    const hit = hits.get(n), shown = line.fragments.filter((f) => f.object || f.leader || f.text || f.widthPx !== 0), top = `${line.yPx}px`;
    if (n.style.top !== top) n.style.top = top; put(n, line); shown.forEach((f, i) => put(hit.fragments[i].element, f));
    hits.set(n, { ...hit, sourceStart: line.sourceStart, sourceEnd: line.sourceEnd, fragments: shown.map((fragment, i) => ({ element: hit.fragments[i].element, fragment })) });
  };
  for (let i = 0; i < from; i++) keep(els[i], b[i]);
  for (let i = 1; i <= end; i++) keep(els[els.length - i], b[b.length - i]);
  for (const n of els.slice(from, els.length - end)) { hits.delete(n); n.remove(); }
  el.insertBefore(((f) => { for (const l of b.slice(from, b.length - end)) f.append(draw(l)); return f; })(document.createDocumentFragment()), end ? els[els.length - end] : null);
  const h = `${box.heightPx}px`; if (el.style.height !== h) el.style.height = h;
  return true;
}

export function patchPage(pages, index, now, tools) {
  now.drawing = drawing;
  const slot = pages.pages[index], was = slot && slot.view; if (slot) slot.view = now;
  if (!was || (was.drawing || 0) !== drawing || !pages.mounted.has(index) || was.media.measurer !== now.media.measurer || was.media.model.theme !== now.media.model.theme) return false;
  const quiet = (v) => !v.labels.length && !(v.media.readOnlyParagraphs && v.media.readOnlyParagraphs.size) && !tools.revised(v.page.floats);
  if (!quiet(was) || !quiet(now) || !same(was.borders, now.borders) || !sameBut(was.page, now.page, ['columns', 'floats', 'footnotes', 'footnoteHeightPx'])) return false;
  const a = was.page.columns, b = now.page.columns, sheet = slot.sheet, cols = sheet.querySelectorAll(':scope > .dve-print-column');
  if (a.length !== b.length || cols.length !== b.length || !b.every((c, i) => sameBut(a[i], c, ['blocks']) && cols[i].childElementCount === a[i].blocks.length)) return false;
  const { hits } = tools, drop = (n) => { for (const l of n.querySelectorAll('.dve-print-line')) hits.delete(l); n.remove(); }, keep = (boxes) => { for (const h of boxes) hits.set(h.element, h); };
  b.forEach((column, i) => {
    // old and new blocks are matched by what they are, in order: one that went to the next page leaves the others alone
    const old = a[i].blocks, fresh = column.blocks, els = [...cols[i].children], where = new Map(); old.forEach((x, k) => { const id = keyOf(x); if (!where.has(id)) where.set(id, k); });
    let at = 0; // the first old block not dealt with yet
    for (const box of fresh) {
      const k = at < old.length && keyOf(old[at]) === keyOf(box) ? at : where.get(keyOf(box)) ?? -1;
      if (k >= at && old[k].kind === box.kind && els[k].style.top !== '' && sameBut(old[k], box, ['yPx'])) {
        while (at < k) drop(els[at++]);
        const top = `${box.yPx}px`; if (els[k].style.top !== top) els[k].style.top = top; at = k + 1;
      } else if (at < old.length && old[at].blockId === box.blockId && els[at].style.top !== '' && patchLines(els[at], old[at], box, (line) => { const boxes = [], n = tools.line(line, box.blockId, boxes, now.media, now.page.marginLeftPx + column.xPx + (box.xPx ?? 0)); keep(boxes); return n; }, hits)) {
        els[at++].style.top = `${box.yPx}px`;
      } else { const boxes = [], next = at < els.length ? els[at] : null; cols[i].insertBefore(tools.block(box, boxes, now.media, column.widthPx, now.page.marginLeftPx + column.xPx), next); keep(boxes); }
    }
    while (at < old.length) drop(els[at++]);
  });
  const after = cols[cols.length - 1];
  if (!same(was.page.footnotes, now.page.footnotes) || was.page.footnoteHeightPx !== now.page.footnoteHeightPx) {
    const n = sheet.querySelector(':scope > .dve-print-footnotes'); if (n) drop(n);
    if (now.page.footnotes && now.page.footnotes.length) { const boxes = []; after.after(tools.footnotes(now.page, boxes, now.media)); keep(boxes); }
  }
  if (!same(was.page.floats, now.page.floats)) {
    for (const n of sheet.querySelectorAll(':scope > .dve-print-float:not([data-story])')) n.remove();
    (sheet.querySelector(':scope > .dve-print-footnotes') || after).after(...(now.page.floats || []).map((f) => tools.float(f, now.media)));
  }
  // Headers, footers and watermarks: at once when they or the number of pages changed, else when the typing pauses.
  slot.decorate = () => {
    if (!pages.mounted.has(index) || slot.view !== now || now.drawing !== drawing || sheet.querySelector('.dve-header-footer-editing')) return;
    const stand = document.createElement('div'); now.decorate(stand, index); for (const [k, v] of Object.entries(stand.dataset)) if (sheet.dataset[k] !== v) sheet.dataset[k] = v;
    const had = [...sheet.querySelectorAll(DECOR)]; if (equalNodes(had, [...stand.children])) return;
    for (const n of had) n.remove(); now.decorate(sheet, index); pages.changed();
  };
  if (was.of !== now.of || !sameStories(was.media.model.sections, now.media.model.sections)) slot.decorate(); else (pages.decorateLater ||= calm(() => decorateNow(pages)))();
  // Lines of this page, and any that writing a note on the page took out of it.
  pages.mounted.set(index, () => { for (const l of hits.keys()) if (sheet.contains(l) || !sheet.parentNode || !sheet.parentNode.contains(l)) hits.delete(l); }); pages.changed();
  return true;
}

/** Draws the headers and footers that are still waiting: before printing, and for the small pages at the side. */
export function decorateNow(pages) { for (const s of pages.pages) if (s.decorate) { const d = s.decorate; s.decorate = null; d(); } }

const CALM_MS = 140, CALM_MOST_MS = 1200, PRESSED_MS = 400, AT_ONCE_MS = 30;
let pressed = -PRESSED_MS;
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { pressed = performance.now(); }, { capture: true, passive: true });
/**
 * `run`, once a little after the last call, and while the calls go on at most every CALM_MOST_MS; while `held()` (a drag) it waits.
 * After a press of the mouse it comes as soon as the press itself is on the screen.
 */
export function calm(run, held = () => false, ms = CALM_MS) {
  let timer = 0, since = 0;
  const go = () => { if (held()) { timer = setTimeout(go, ms); return; } timer = 0; since = 0; run(); };
  return () => { const t = performance.now(); since = since || t; clearTimeout(timer); timer = setTimeout(go, t - pressed < PRESSED_MS ? AT_ONCE_MS : Math.max(0, Math.min(ms, since + CALM_MOST_MS - t))); };
}
/**
 * How long to wait with the next layout: a letter shows only after it. Hardly at all when the last one was quick;
 * when it took long, long enough for the next key to be taken in between.
 */
export const layoutWait = (tookMs) => (tookMs < 12 ? 0 : Math.min(48, tookMs * 0.6));
/** A function that is only made when it is first called. */
export function lazy(make) { let f; return (...a) => (f ||= make())(...a); }

/** The bytes in a data address. One way for all the editors, so that no other part unpacks files by itself. */
export function dataBytes(url) { const t = atob(url.slice(url.indexOf(',') + 1)), out = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) out[i] = t.charCodeAt(i); return out; }

/**
 * The slide editor looks at all its panels again after each change in them. A role that is written again as it was, or
 * other words on a button, need no such look; words within `inside` do. True when the change means nothing.
 */
export const moot = (r, inside) => (r.type === 'attributes' ? r.oldValue === r.target.getAttribute(r.attributeName) : [...r.addedNodes, ...r.removedNodes].every((n) => n.nodeType === 3) && !r.target.closest(inside));

const GLIDE_MS = 80, GLIDE_PX = 220;
const glides = new WeakMap(), still = () => document.documentElement.dataset.still === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The caret runs to its next place in the line instead of jumping there. From where it is seen, if it is still on its way. */
export function glide(layer, caret) {
  const x = parseFloat(caret.style.left), y = parseFloat(caret.style.top), h = parseFloat(caret.style.height), was = glides.get(layer), t = performance.now(); let from = x;
  if (was && was.y === y && was.h === h) { const part = Math.min(1, (t - was.t) / GLIDE_MS); from = was.from + (was.x - was.from) * (1 - (1 - part) ** 3); }
  if (from !== x && Math.abs(from - x) < GLIDE_PX && caret.animate && !still()) caret.animate([{ transform: `translateX(${from - x}px)` }, { transform: 'none' }], { duration: GLIDE_MS, easing: 'cubic-bezier(.22,.61,.36,1)' }); else from = x;
  glides.set(layer, { x, y, h, from, t });
}
