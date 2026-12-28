// The slide editor as Helium uses it. As in word.mjs, everything that knows the inside of the editor
// is here, so that a new version of it has one place to be checked against.
import { createPptxViewer } from 'pptx-vanilla-viewer';
import { createImageElement } from 'ooxml-core/pptx';

// What Helium does not offer: running macros, add-ins, accounts, sharing over a server, recording.
const LESS = {
  ribbon: {
    hiddenTabs: ['record'],
    hiddenGroups: ['home.addIns', 'insert.camera', 'insert.forms', 'insert.addIns', 'design.designer', 'slideShow.captions'],
    hiddenButtons: ['share', 'broadcast', 'record', 'insert.images.screenshot', 'insert.illustrations.threeDModels', 'insert.media.screenRecording', 'review.language.translate', 'view.window.macros', 'slideShow.setUp.record'],
  },
  disabledFeatures: ['ai', 'collaboration'], hiddenDialogs: ['share', 'broadcast', 'signatures', 'passwordProtection'], capabilities: { share: false }, hiddenExportFormats: ['json'],
  backstage: { hiddenPages: ['home', 'new', 'open', 'share', 'close', 'account', 'save', 'saveAs'], hiddenCards: ['signatures', 'passwordProtection', 'versionHistory', 'saveAsPptm', 'share', 'json'] },
  options: { hiddenPages: ['addIns', 'trust', 'ai', 'save', 'language'] },
};

const dataUrl = (file) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => fail(new Error('The picture could not be read.')); r.readAsDataURL(file); });
const sizeOf = async (file) => { const b = await createImageBitmap(file), s = { w: b.width, h: b.height }; b.close(); return s; };
// A list item read from a file has its bullet as a piece of its own; one typed here has it on its first words.
const listed = (s) => !!s.bulletInfo && !s.bulletInfo.none;
const marker = (s) => listed(s) && !s.fieldType && (s.bulletInfo.autoNumType ? /^\(?(\d+|([ivxlcdm]+|[a-z]{1,2})[.)])[.)]?\s?$/i.test(s.text || '') : (s.text || '').trim() === (s.bulletInfo.char || '').trim());
const plain = (el) => (el.textSegments || []).filter((s) => !marker(s)).map((s) => s.text || '').join('');
/** The bytes behind a picture's address. Never asks the network: only what is already in the page. */
async function pictureBytes(src) {
  if (src.startsWith('data:')) { const [head, body] = src.split(','), raw = atob(body), out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return { data: out, type: head.slice(5).split(';')[0] }; }
  if (!src.startsWith('blob:')) return null;
  const b = await (await fetch(src)).blob(); return { data: new Uint8Array(await b.arrayBuffer()), type: b.type };
}

/** Helium saves by itself, always; the title bar's own switch for that says nothing true, so it goes. */
function withoutSwitch(host) {
  const seen = new WeakSet(), look = () => {
    for (const el of host.querySelectorAll('*')) {
      if (!el.shadowRoot || seen.has(el) || !el.shadowRoot.querySelector('.autosave')) continue;
      seen.add(el); const s = host.ownerDocument.createElement('style'); s.textContent = '.autosave { display: none !important; }'; el.shadowRoot.append(s);
    }
  };
  look(); const watch = new MutationObserver(look); watch.observe(host.firstElementChild || host, { childList: true }); return () => watch.disconnect();
}

/** As in PowerPoint: one click in an empty box, or in a box that is already chosen, puts the cursor in it,
 *  and so does typing with a box chosen. The editor itself only starts at a double click. */
function writeAtOnce(host, v) {
  const doc = host.ownerDocument, boxed = (id) => { const e = id && v.getElementById(id); return e && /^(text|shape)$/.test(e.type) && !(e.locks && e.locks.noTextEdit) ? e : null; };
  const idle = (at) => !v.isReadOnly?.() && !(at && at.closest && at.closest('input, textarea, select, [contenteditable="true"]'));
  const start = (node, x, y) => node.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, ...(x === undefined ? {} : { clientX: x, clientY: y }) }));
  let press = null;
  const down = (e) => { press = e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && idle(e.target) ? { x: e.clientX, y: e.clientY, was: v.getSelectedElementIds() } : null; };
  const up = (e) => {
    const p = press; press = null;
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4 || !e.target.closest || !e.target.closest('.pptxv-stage')) return;
    const now = v.getSelectedElementIds(), box = now.length === 1 && boxed(now[0]); if (!box) return;
    const empty = !!box.promptText && !String(box.text || '').trim(), again = p.was.length === 1 && p.was[0] === now[0];
    if (empty || (again && String(box.text || '').trim())) start(e.target, e.clientX, e.clientY);
  };
  const key = (e) => {
    if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !idle(doc.activeElement) || !idle(e.target)) return;
    const now = v.getSelectedElementIds(); if (now.length !== 1 || !boxed(now[0])) return;
    const node = doc.querySelector(`.pptxv-stage [data-element-id="${CSS.escape(now[0])}"]`); if (!node) return;
    start(node); if (doc.activeElement && doc.activeElement.closest('[data-inline-editor]')) e.stopPropagation(); // the letter itself lands in the box
  };
  host.addEventListener('pointerdown', down, true); host.addEventListener('click', up); host.addEventListener('keydown', key, true);
  return () => { host.removeEventListener('pointerdown', down, true); host.removeEventListener('click', up); host.removeEventListener('keydown', key, true); };
}

/** The second screen of a talk: follows the presenter's window, and brings nothing of its own. */
export const openAudience = (host) => createPptxViewer(host, { editable: false, googleFonts: false, allowExternalContent: false, autosave: false, customization: LESS });

export function openSlides(host, o) {
  let ready, failed; const opened = new Promise((a, b) => { ready = a; failed = b; });
  let settled = false;
  const v = createPptxViewer(host, {
    source: o.bytes, fileName: o.name, editable: !o.readOnly, readOnly: !!o.readOnly, googleFonts: false, allowExternalContent: false, autosave: false,
    authorName: o.author || 'You', fonts: o.fonts || [], fileProviders: [], showCompatibilityToasts: false, inspectorInitiallyOpen: false,
    ribbonAddIns: o.addIns || [], customization: LESS,
    onLoad: () => { if (!settled) { settled = true; ready(); } }, onError: (e) => { const x = e instanceof Error ? e : new Error(String((e && e.message) || e)); if (!settled) { settled = true; failed(x); } else if (o.onError) o.onError(x); },
    onDirtyChange: (d) => o.onDirty && o.onDirty(d), onChange: () => o.onChange && o.onChange(), onPresentationChange: (on) => o.onPresent && o.onPresent(on),
    ...(o.presenterSession ? { presenterSession: o.presenterSession } : {}),
  });
  // The slide after a title or a section has a title and room for content; after any other, one like it.
  globalThis.heliumNextLayout = (st) => {
    const h = v.getHandler(), all = (h && h.getLayoutOptions && h.getLayoutOptions()) || [], path = (st.slides[st.currentSlide] || {}).layoutPath, now = all.find((l) => l.path === path), body = all.find((l) => /title and content/i.test(l.name)) || all[1] || all[0];
    return !now || /title slide|section|quote/i.test(now.name) ? body : now;
  };
  v.addSlide = (after) => { if (Number.isInteger(after)) v.goToSlide(after); v.editor.getEditActions().addSlide(); };
  let unwatch = () => {}; opened.then(() => { const a = withoutSwitch(host), b = o.readOnly ? () => {} : writeAtOnce(host, v); unwatch = () => { a(); b(); }; }, () => {});
  const each = (fn) => v.getSlides().forEach((s, i) => (s.elements || []).forEach((e) => fn(e, i)));
  const api = {
    viewer: v, opened,
    async save() { const rev = v.getSaveRevision ? v.getSaveRevision() : 0, bytes = await v.save(); return { bytes, done: () => { if (v.acknowledgeSave) v.acknowledgeSave(rev); } }; },
    isDirty: () => v.isDirty(), revision: () => v.getSaveRevision(),
    setAddIns: (a) => v.setRibbonAddIns(a), setReadOnly: (r) => v.setReadOnly(r),
    count: () => v.getSlideCount(), goTo: (i) => v.goToSlide(i), at: () => v.getActiveSlideIndex(), present: () => v.enterPresentation(), stopPresenting: () => v.exitPresentation(),
    /** The presenter's view, and the slides themselves in the window that `window.open` gives. */
    presenter(second) { v.openPresenterView(); if (second) v.openAudienceWindow(); },
    pdf: (opt) => v.exportPdf(opt), destroy: () => { unwatch(); v.destroy(); },

    /** Puts a picture on this slide. `mark` is kept in the file as the picture's name. */
    async picture(file, { mark = '', alt = '', part = 0.6, back = false } = {}) {
      const src = await dataUrl(file), px = await sizeOf(file), deck = api.size(), s = back ? Math.max(deck.w / px.w, deck.h / px.h) : Math.min((deck.w * part) / px.w, (deck.h * part) / px.h), w = Math.round(px.w * s), h = Math.round(px.h * s);
      const el = createImageElement(src, { x: Math.round((deck.w - w) / 2), y: Math.round((deck.h - h) / 2), width: w, height: h, altText: alt });
      const id = v.addElement({ ...el, ...(mark ? { name: mark } : {}) });
      if (back && id) { v.selectElements([id]); v.editor.getEditActions().sendToBack(); v.clearSelection(); }
      return id;
    },
    calm: (on) => { v.setRibbonDisplay(on ? 'fullScreen' : 'always'); },
    place: () => ({ s: v.getActiveSlideIndex() }),
    async backTo({ s = 0 } = {}) { if (s > 0 && s < v.getSlideCount()) v.setActiveSlideIndex(s); },
    /** What Read aloud says: the words of this slide from top to bottom, then its notes. */
    aloud() {
      const s = v.getSlides()[v.getActiveSlideIndex()]; if (!s) return '';
      const words = [...(s.elements || [])].filter((e) => e.textSegments && !/^(sldnum|dt|ftr|hdr)$/i.test(String(e.placeholderType || ''))).sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.textSegments.filter((x) => !marker(x)).map((x) => (x.isParagraphBreak ? '\n' : x.text || '')).join(''));
      return [...words, String(s.notes || '')].map((x) => x.trim()).filter(Boolean).join('\n');
    },
    size() { const s = v.store ? v.store.get() : null, c = s && s.canvasSize; return c && c.width ? { w: c.width, h: c.height } : { w: 1280, h: 720 }; },
    pictures(prefix) { const out = []; each((e, i) => { if (String(e.name || '').startsWith(prefix)) out.push({ mark: e.name, alt: e.altText || '', id: e.id, slide: i }); }); return out; },
    pictureHere() { const id = v.getSelectedElementIds()[0], e = id && v.getElementById(id); return e && /image|picture/.test(e.type) ? { mark: e.name || '', alt: e.altText || '' } : null; },
    async redraw(mark, file) {
      const src = await dataUrl(file), px = await sizeOf(file), spots = api.pictures(mark).filter((p) => p.mark === mark), here = v.getActiveSlideIndex();
      for (const p of spots) { v.setActiveSlideIndex(p.slide); const e = v.getElementById(p.id, p.slide); if (e) v.updateElement(p.id, { imageData: src, height: Math.round((e.width * px.h) / px.w) }); }
      if (spots.length) v.setActiveSlideIndex(here);
      return spots.length;
    },
    /** What is on each slide, for a handout and for the Library: [{ title, blocks, notes }]. */
    async content() {
      const out = [];
      for (const s of v.getSlides()) {
        if (s.hidden) continue;
        const slide = { title: '', blocks: [], notes: String(s.notes || '').trim() }, order = [...(s.elements || [])].sort((a, b) => a.y - b.y || a.x - b.x);
        for (const e of order) {
          const role = String(e.placeholderType || '').toLowerCase();
          if (/^(sldnum|dt|ftr|hdr)$/.test(role)) continue;
          if (/title$/.test(role) && !/sub/.test(role) && !slide.title) { slide.title = plain(e).replace(/\s+/g, ' ').trim(); continue; }
          if (e.type === 'table' && e.tableData) { slide.blocks.push({ t: 'table', rows: (e.tableData.rows || []).map((r) => (r.cells || []).map((c) => [{ text: String(c.text || '') }])) }); continue; }
          if (/image|picture/.test(e.type) && e.imageData) {
try {
              const b = await pictureBytes(e.imageData), type = (b && b.type) || (/\.jpe?g$/i.test(e.imagePath || '') ? 'image/jpeg' : 'image/png');
              if (b && /png|jpeg|gif/.test(type)) slide.blocks.push({ t: 'img', data: b.data, type, w: e.width, h: e.height, alt: e.altText || '', mark: String(e.name || '').startsWith('helium-') ? e.name : '' });
            } catch { /* a picture that cannot be read is left out */ }
            continue;
          }
          if (!e.textSegments) continue;
          let para = [], item = null;
          const push = () => { if (para.some((r) => r.text.trim())) slide.blocks.push(item ? { t: 'li', ...item, runs: para } : { t: 'p', runs: para }); para = []; item = null; };
          for (const seg of e.textSegments) {
            if (listed(seg)) { item = { l: seg.paragraphLevel || 0, o: !!seg.bulletInfo.autoNumType }; if (marker(seg)) continue; }
            if (seg.isParagraphBreak || seg.text === '\n') { push(); continue; }
            if (seg.equationXml) continue;
            para.push({ text: seg.isLineBreak ? '\n' : seg.text || '', ...(seg.style && seg.style.bold ? { b: true } : {}), ...(seg.style && seg.style.italic ? { i: true } : {}) });
          }
          push();
        }
        out.push(slide);
      }
      return out;
    },
  };
  return api;
}
