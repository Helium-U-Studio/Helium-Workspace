// Only in a build made with HELIUM_OFFICE_CHECK=1 (test/office-pages): after each patch the page is drawn in full
// as well, and both must be the same, down to where a click in each line puts the cursor.
import { patchPage, decorateNow } from './calm.mjs';
export { decorateNow };

const seen = (globalThis.heliumPages = { patched: 0, full: 0, wrong: [] });
const plain = (hit) => JSON.stringify(hit, (k, v) => (v instanceof Element ? v.outerHTML : v));
/** What a page shows, part by part. The order of parts laid over each other is part of it. */
const OVER = '.dve-print-float-frame, .dve-word-art-adjust'; // laid over the page by the editor, which takes them away itself
const state = (sheet, hits) => [...sheet.children].filter((n) => !n.matches(OVER)).map((n) => n.outerHTML).concat([...sheet.querySelectorAll('.dve-print-line')].map((l) => plain(hits.get(l)))).map(unnumbered);
/** Drawn shapes get a new number each time. */
const unnumbered = (s) => String(s).replace(/\b(office-[a-z-]+|[a-z]+(?:-[a-z]+)+)-\d+(?=["')&\\])/g, '$1');

export function checkedPatch(pages, index, now, tools, draw) {
  const ok = patchPage(pages, index, now, tools), slot = pages.pages[index];
  if (!ok) { if (pages.mounted.has(index)) seen.full++; return ok; }
  seen.patched++;
  if (slot.decorate) { const d = slot.decorate; slot.decorate = null; d(); }
  const { sheet } = slot, { hits } = tools, mine = [...sheet.childNodes], got = state(sheet, hits), size = hits.size;
  sheet.replaceChildren(); const undo = draw(), want = state(sheet, hits); undo(); sheet.replaceChildren(...mine);
  if (hits.size !== size) seen.wrong.push({ index, why: `hits ${size} -> ${hits.size}` });
  for (const line of hits.keys()) if (!line.isConnected) { seen.wrong.push({ index, why: 'a line that is gone is still kept' }); break; }
  const i = want.findIndex((x, k) => x !== got[k]);
  if (i >= 0 || got.length !== want.length) seen.wrong.push({ index, why: `part ${i} of ${want.length} (${got.length})`, want: String(want[i]).slice(0, 3000), got: String(got[i]).slice(0, 3000) });
  return ok;
}
