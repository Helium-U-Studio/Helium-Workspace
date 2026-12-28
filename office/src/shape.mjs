// Most letters leave a paragraph in its shape: as many lines, each as high as before. Then every other line of the
// document stands where it stood, and laying the pages out again only finds that out (3.8.1). A document whose sections
// go on in the same page, such as a paper in two columns, was laid out whole for each key.
// Nothing is guessed: what was placed for the paragraph must be its old layout, line by line, and whatever is not
// known here goes the editor's own way. test/office-pages compares every shortcut with the full layout.
import { same } from './calm.mjs';

const sameBut = (a, b, left) => { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!left.has(k) && !same(a[k], b[k])) return false; return true; };
const RUNS = new Set(['runs', 'blankLastLineFont']), PLACED = new Set(['yPx', 'spaceAfterPx']);
const TEXT = new Set(['fragments', 'sourceStart', 'sourceEnd', 'firstToken', 'nextToken', 'nextTokenOffset', 'horizontalAlignment']); // what may differ in a line of the same shape
const ROWS = new Set(['rows']), CELLS = new Set(['cells']), PARTS = new Set(['paragraphs', 'blocks']);
const BREAKS = new Set(['lines', 'pageBreakAfterLine', 'columnBreakAfterLine']);
const plain = (p) => p.kind === 'paragraph' && !(p.floats && p.floats.length) && !(p.footnotes && p.footnotes.length) && !p.textFrame && p.runs.every((r) => !r.footnoteReferenceId && !r.object && !r.breakAfter);
const written = (line) => line.fragments.some((f) => f.text || f.object);

/** The one changed paragraph of two blocks, also inside the cells of a table: { old, now, tables }, or null. */
function changed(old, now, tables, tools) {
  if (old.id !== now.id || old.kind !== now.kind) return null;
  if (old.kind === 'paragraph') return plain(old) && plain(now) && sameBut(old, now, RUNS) ? { old, now, tables } : null;
  if (old.kind !== 'table' || old.floating || old.rows.length !== now.rows.length || !sameBut(old, now, ROWS)) return null;
  let found = null;
  for (let r = 0; r < old.rows.length; r++) {
    const a = old.rows[r], b = now.rows[r]; if (a === b || tools.same(a, b)) continue;
    if (found || a.cells.length !== b.cells.length || !sameBut(a, b, CELLS)) return null;
    for (let c = 0; c < a.cells.length; c++) {
      const x = a.cells[c], y = b.cells[c]; if (x === y || tools.same(x, y)) continue;
      if (found || x.textRotation || !sameBut(x, y, PARTS) || !x.blocks !== !y.blocks) return null;
      const one = differs(x.blocks || x.paragraphs, y.blocks || y.paragraphs, tools); if (!one) return null;
      found = changed(one.old, one.now, [...tables, { old, now }], tools); if (!found) return null;
      if (x.blocks) { const p = differs(x.paragraphs, y.paragraphs, tools); if (!p || p.old.id !== found.old.id) return null; }
    }
  }
  return found;
}
/** The one entry in which two lists differ. */
function differs(a, b, tools) {
  if (a.length !== b.length) return null; let one = null;
  for (let j = 0; j < b.length; j++) { if (a[j] === b[j] || tools.same(a[j], b[j])) continue; if (one) return null; one = { old: a[j], now: b[j] }; }
  return one;
}
/** A table whose columns follow what is written in them keeps its shape only when they come out as wide as before. */
const keepsColumns = (tables, width, tools) => tables.every(({ old, now }, depth) => {
  if (!now.autofit && now.fixedWidthFraction === undefined) return true;
  if (depth) return false; // the room of a table in a table is not known here
  const a = tools.table(old, width), b = tools.table(now, width);
  return a.widthPx === b.widthPx && a.rows.every((r, i) => r.cells.every((c, k) => c.widthPx === b.rows[i].cells[k].widthPx && c.xPx === b.rows[i].cells[k].xPx));
});
/** Where a paragraph stands in a placed block: calls `hit(box, width)`; what it gives takes the place of the box. */
function swap(box, id, width, hit) {
  if (box.kind === 'paragraph') return box.blockId === id ? hit(box, width) : box;
  if (box.kind !== 'table' || !box.rows) return box;
  let rows = null;
  box.rows.forEach((row, r) => {
    const put = (key, c, k, fresh) => { rows ||= [...box.rows]; const now = rows[r] === row ? (rows[r] = { ...row }) : rows[r]; if (now[key] === row[key]) now[key] = [...row[key]]; if (now[key][c] === row[key][c]) now[key][c] = [...row[key][c]]; now[key][c][k] = fresh; };
    for (const key of ['cells', 'cellTables']) (row[key] || []).forEach((boxes, c) => { const g = row.geometry && row.geometry[c]; if (!g) return; boxes.forEach((inner, k) => { const fresh = swap(inner, id, Math.max(1, g.widthPx - g.paddingLeftPx - g.paddingRightPx), hit); if (fresh !== inner) put(key, c, k, fresh); }); });
  });
  return rows ? { ...box, rows } : box;
}

const footersFit = (input, pages) => !input.storyMargins || pages.every((page, i) => input.storyMargins(pages.slice(0, i + 1)).footerInsetPx === page.footerInsetPx);
/** The pages of `was` with the one changed paragraph in them, or null when they have to be laid out. */
export function reshape(was, input, keys, tools) {
  if (was.keys.length !== keys.length) return null;
  let one = null;
  for (let i = 0; i < keys.length; i++) {
    const a = was.blocks[i], b = input.sections[i].blocks; if (was.keys[i] !== keys[i] || a.length !== b.length) return null;
    for (let j = 0; j < b.length; j++) { if (a[j] === b[j] || tools.same(a[j], b[j])) continue; if (one) return null; one = [a[j], b[j]]; }
  }
  // a header or footer that grew is not in the keys: the room a footer takes stands in each page
  if (!footersFit(input, was.result.pages)) return null;
  if (!one) return was.result;
  const pair = changed(one[0], one[1], [], tools); if (!pair) return null;
  const { old, now } = pair, at = [], within = pair.tables.length ? pair.tables[0].now.id : now.id;
  let columnWidth = null, fits = true;
  const each = (hit) => was.result.pages.map((page) => {
    let columns = null;
    page.columns.forEach((column, c) => column.blocks.forEach((box, k) => {
      if (box.blockId !== within) return;
      if (columnWidth === null) columnWidth = column.widthPx; else if (columnWidth !== column.widthPx) fits = false;
      const fresh = swap(box, now.id, column.widthPx, hit); if (fresh === box) return;
      columns ||= [...page.columns]; if (columns[c] === column) columns[c] = { ...column, blocks: [...column.blocks] }; columns[c].blocks[k] = fresh;
    }));
    return columns ? { ...page, columns } : page;
  });
  each((box, width) => { at.push({ box, width }); return box; });
  if (!fits || !at.length || at.some((x) => x.box.turnedText || x.width !== at[0].width) || !keepsColumns(pair.tables, columnWidth, tools)) return null;
  let told = false; const lay = (p) => tools.paragraph(p, at[0].width, () => { told = true; }), a = lay(old), b = lay(now);
  const { lines } = a, placed = at.flatMap((x) => x.box.lines);
  if (told || a.pageBreakAfterLine.size || b.pageBreakAfterLine.size || a.columnBreakAfterLine.size || b.columnBreakAfterLine.size || !sameBut(a, b, BREAKS)) return null;
  if (!lines.length || lines.length !== b.lines.length || lines.length !== placed.length) return null;
  for (let i = 0; i < lines.length; i++) if (!sameBut(placed[i], lines[i], PLACED) || !sameBut(lines[i], b.lines[i], TEXT) || lines[i].autoHyphenated || written(lines[i]) !== written(b.lines[i])) return null;
  let i = 0;
  const pages = each((box) => ({ ...box, lines: box.lines.map((l) => ({ ...b.lines[i++], yPx: l.yPx, ...('spaceAfterPx' in l ? { spaceAfterPx: l.spaceAfterPx } : {}) })) }));
  return { ...was.result, pages };
}
/** The layout of a document: the last one with a changed paragraph in it where that is enough, else `tools.full()`. */
export function shaped(input, memory, tools) {
  const keys = input.storyWrap ? null : tools.keys(), was = memory.helium;
  const result = (was && keys && reshape(was, input, keys, tools)) || null;
  if (result && tools.checked) tools.checked(result);
  let done = result || tools.full(); if (result) memory.stats = { mode: 'shape', placed: 1, fromPage: 0 };
  if (!result && memory.last && !footersFit(input, done.pages)) { memory.last = undefined; done = tools.full(); } // the editor keeps pages with the room of the footer as it was
  memory.helium = keys ? { keys, blocks: input.sections.map((s) => s.blocks), result: done } : undefined;
  return done;
}
