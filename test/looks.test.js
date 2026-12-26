// Every surface, menu and control in styles.css has a Glass and a Water form in looks.css.
// What is listed under LEFT has a meaning of its own (a game piece, a colour that says something)
// or only shows inside something that is covered.
const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (f) => readFileSync(join(__dirname, '..', 'web', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const LEFT = new Set(['wx-bar', 'tg-ev', 'wo-tile', 'wo-key', 'pc', 'xo-cell', 'die', 'pip', 'marquee', 'hd-ic', 'lab-mark', 'pj-todo-kind', 'ch-pr', 'lit-net', 'lit-badge', 'watch-dot', 'road-dot', 'sel-count', 'note-colors',
  'switch', 'lp-current', 'lp-glass', 'look-opt', 'ym-grid', 'box', 'hd-hero', 'flash-thumb', 'split-zone', 'split-mini', 'dpin-row', 'ws-docs', 'gene-aln', 'mcp-switch', 'pv-btn', 'sh-well', 'sh-figview', 'rt-size-grid',  'cc-dot', 'mcp-dot', 'hb-dot', 'seq-conf', 'pf-print', 'of-sheet']);

test('no surface, menu or control is left in the Helium look', () => {
  const styles = read('styles.css'), looks = read('looks.css') + (styles.match(/[^{}]*look-(g|glass|water)[^{}]*\{/g) || []).join('\n');
  const classes = new Set([...looks.matchAll(/[.#]([a-z][\w-]*)/gi)].map((m) => m[1]));
  const missing = [];
  for (const m of styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim().replace(/\s+/g, ' '), body = m[2];
    if (/^@|look-|^body\.(light|hc)|^from|^to|%$|::|:hover|:focus|:active|:disabled/.test(sel)) continue;
    const bg = /background(-color)?:\s*(var\(--(panel|panel-2|line)\)|color-mix\(in srgb, var\(--(panel|panel-2|text)\))/.test(body);
    const frame = /border:\s*[\d.]+px (solid|dashed)/.test(body), round = /border-radius/.test(body);
    if (!((bg && (round || frame)) || (frame && round))) continue;
    for (const one of sel.split(',')) {
      const names = [...one.matchAll(/[.#]([a-z][\w-]*)/gi)].map((x) => x[1]);
      if (names.length && !names.some((n) => classes.has(n) || LEFT.has(n))) missing.push(one.trim());
    }
  }
  assert.deepEqual([...new Set(missing)], []);
});

// a knob that is wider than it is high looks squashed at the end of its switch
test('the knobs of switches and sliders are round, with the same gap on every side', () => {
  const looks = read('looks.css');
  for (const look of ['glass', 'water']) {
    const rule = new RegExp(`body\\.look-${look} \\.switch span::after \\{ top: (\\d+)px; left: (\\d+)px; width: (\\d+)px; height: (\\d+)px;`).exec(looks);
    assert.ok(rule, `${look}: the switch's knob`);
    const [top, left, w, h] = rule.slice(1).map(Number);
    assert.equal(w, h); assert.equal(top, left);
    const box = new RegExp(`body\\.look-${look} \\.switch \\{ width: (\\d+)px; height: (\\d+)px;`).exec(looks);
    const [bw, bh] = box ? box.slice(1).map(Number) : [40, 22]; // else as in styles.css
const go = new RegExp(`body\\.look-${look} \\.switch \\{[^}]*--sw-go: (\\d+)px`).exec(looks), to = go ? Number(go[1]) : 18; // else as in styles.css
    assert.equal(h + 2 * top, bh); assert.equal(left + to + w + left, bw);
  }
  for (const [, w, h] of looks.matchAll(/--s-w: (\d+)px; --s-h: (\d+)px/g)) assert.equal(w, h);
});

// 3.6: `body:has(…)` makes the browser work out the style of the whole page again after every small
// change anywhere, the clock's second included (7 to 10 ms each time). A class does the same for nothing.
test('no style rule watches the whole page with :has()', () => {
  for (const f of ['styles.css', 'looks.css']) {
    const css = readFileSync(join(__dirname, '..', 'web', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.deepEqual((css.match(/(^|[\s,{}(])(html|body|#view|#app|main)[^\s,{}]*:has\([^{]*/g) || []).map((x) => x.trim()), [], f);
  }
});
