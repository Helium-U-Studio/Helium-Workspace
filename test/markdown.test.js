// What web/markdown.js makes of what people write.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../web/markdown.js');

test('a sentence broken over two lines goes on, in a paragraph and in a list', () => {
  assert.equal(M.toHtml('One\ntwo'), '<p>One two</p>');
  assert.equal(M.toHtml('- Any kind of file: books\nand sequence files.\n- Two\n  more'), '<ul><li>Any kind of file: books and sequence files.</li><li>Two more</li></ul>');
  assert.equal(M.toHtml('One  \ntwo\\\nthree'), '<p>One<br>two<br>three</p>');
});
test('headings, rules and the block of settings at the top', () => {
  assert.equal(M.toHtml('# A\n## B ##\n###### C\nD\n==='), '<h1>A</h1><h2>B</h2><h4>C</h4><h1>D</h1>');
  assert.equal(M.toHtml('a\n\n---\n\n* * *'), '<p>a</p><hr><hr>');
  assert.equal(M.toHtml('---\ntitle: X\n---\ntext'), '<p>text</p>');
  assert.equal(M.toHtml('#tag'), '<p>#tag</p>');
});
test('lists in lists, checklists, and a list after words', () => {
  assert.equal(M.toHtml('- a\n  - b\n    - c\n- d'), '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li><li>d</li></ul>');
  assert.equal(M.toHtml('1. a\n2. b\n   - c'), '<ol><li>a</li><li>b<ul><li>c</li></ul></li></ol>');
  assert.equal(M.toHtml('- [ ] a\n- [x] b'), '<ul><li data-check="0">a</li><li data-check="1">b</li></ul>');
  assert.equal(M.toHtml('Words:\n- a\n\n- b\n\nmore'), '<p>Words:</p><ul><li>a</li><li>b</li></ul><p>more</p>');
  assert.equal(M.toHtml('- a\n\n  more of a\n- b'), '<ul><li>a<p>more of a</p></li><li>b</li></ul>');
  assert.equal(M.toHtml('It was in\n1984. A year'), '<p>It was in 1984. A year</p>');
  assert.equal(M.toHtml('- a\n1. b'), '<ul><li>a</li></ul><ol><li>b</li></ol>');
});
test('code is left as it is', () => {
  assert.equal(M.toHtml('```js\na < b && **c**\n\n- x\n```\nend'), '<pre data-lang="javascript">a &lt; b &amp;&amp; **c**\n\n- x</pre><p>end</p>');
  assert.equal(M.toHtml('```\nnever closed'), '<pre>never closed</pre>');
  assert.equal(M.inline('`**a**` and ``b`c``'), '<code>**a**</code> and <code>b`c</code>');
});
test('tables', () => {
  assert.equal(M.toHtml('| A | B |\n|:--|--:|\n| 1 | `x|y` |\n| \\| |\n\nafter'), '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td><code>x|y</code></td></tr><tr><td>|</td><td></td></tr></tbody></table><p>after</p>');
  assert.equal(M.toHtml('a | b\nc'), '<p>a | b c</p>');
});
test('quotes and callouts', () => {
  assert.equal(M.toHtml('> a\n> b\n\nc'), '<blockquote><p>a b</p></blockquote><p>c</p>');
  assert.equal(M.toHtml('> [!WARNING] Careful\n> It is hot'), '<blockquote data-kind="warn"><p><b>Careful</b></p><p>It is hot</p></blockquote>');
  assert.equal(M.toHtml('> [!NOPE] a'), '<blockquote><p>[!NOPE] a</p></blockquote>');
});
test('words: bold, italic, struck, marked, links; names_with_lines stay whole', () => {
  assert.equal(M.inline('**a** *b* ***c*** __d__ _e_ ~~f~~ ==g=='), '<b>a</b> <i>b</i> <b><i>c</i></b> <b>d</b> <i>e</i> <s>f</s> <mark>g</mark>');
  assert.equal(M.inline('snake_case_name and 2 * 3 * 4'), 'snake_case_name and 2 * 3 * 4');
  assert.equal(M.inline('[a *b*](https://x.org/a_b_c?d=1&e=2)'), '<a href="https://x.org/a_b_c?d=1&amp;e=2">a <i>b</i></a>');
  assert.equal(M.inline('see https://x.org/a_b.'), 'see <a href="https://x.org/a_b">https://x.org/a_b</a>.');
  assert.equal(M.inline('![A cat](cat.png)'), '<i>[A cat]</i>');
  assert.equal(M.inline('\\*not\\*'), '*not*');
});
test('nothing written becomes a tag of its own, and nothing hangs', () => {
  for (const bad of ['<script>x</script>', '<img src=x onerror=y>', '[a](javascript:alert(1))', '[a](https://x" onclick="y)', '`<b>`', '# <i>', '| <u> |\n|--|\n| <u> |', '```"><script>\n</pre><script>\n```', '> [!"><script>]']) {
    const h = M.toHtml(bad);
    assert.ok(!/<(script|img|u)\b/i.test(h) && !/<[^>]*\son\w+=/i.test(h), `${bad} -> ${h}`);
  }
  // any mixture of marks comes back, closed, and in time
  let seed = 7;
  const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const bits = ['- ', '  ', '\n', '\n\n', '> ', '`', '```', '*', '**', '_', '[a](', ')', '|', '|-|', '1. ', '# ', 'word', ' ', '\t', '~~', '[x] ', '<', '\u0001', '\\'];
  const t0 = performance.now();
  for (let k = 0; k < 3000; k++) {
    const src = Array.from({ length: 1 + rnd(60) }, () => bits[rnd(bits.length)]).join('');
    const h = M.toHtml(src);
    for (const tag of ['ul', 'ol', 'li', 'blockquote', 'table', 'pre', 'p']) assert.equal((h.match(new RegExp(`<${tag}[ >]`, 'g')) || []).length, (h.match(new RegExp(`</${tag}>`, 'g')) || []).length, `${tag} in ${JSON.stringify(src)}`);
  }
  M.toHtml('*'.repeat(50000)); M.toHtml('- '.repeat(5000)); M.toHtml('> '.repeat(5000)); M.toHtml('[a]('.repeat(9000)); M.toHtml('`'.repeat(20001) + 'a'); M.toHtml('**a '.repeat(9000));
  const quick = require('./quick.js');
  quick(t0, 1500, '3000 random texts and six long ones');
});
