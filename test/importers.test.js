const test = require('node:test');
const assert = require('node:assert');
const I = require('../web/importers.js');

const board = {
  name: 'SkyArena sprint',
  lists: [{ id: 'L2', name: 'Doing', pos: 2 }, { id: 'L1', name: 'To do', pos: 1 }, { id: 'L3', name: 'Old', closed: true, pos: 3 }],
  cards: [
    { id: 'c1', name: 'Parry window', desc: 'Frames 6 to 11', idList: 'L1', pos: 2, due: '2027-01-05T17:00:00.000Z', dueComplete: false, labels: [{ name: 'combat' }, { name: '' }] },
    { id: 'c2', name: 'Stagger reset', desc: '', idList: 'L1', pos: 1, due: null, labels: [] },
    { id: 'c3', name: 'Archived', idList: 'L1', closed: true },
    { id: 'c4', name: 'In an old list', idList: 'L3' },
    { id: 'c5', name: 'Done thing', idList: 'L2', due: '2026-12-01T09:00:00.000Z', dueComplete: true },
    { id: 'c6', name: '', idList: 'L2', desc: 'x\u0007y' },
  ],
  checklists: [{ idCard: 'c1', checkItems: [{ name: 'Tune', state: 'complete', pos: 2 }, { name: 'Test', state: 'incomplete', pos: 1 }, { name: '  ' }] }],
};

test('a Trello export: open lists in order, open cards in order, checklists, due dates, labels; archived left out', () => {
  const r = I.trello(board);
  assert.strictEqual(r.name, 'SkyArena sprint');
  assert.deepStrictEqual(r.lists.map((l) => l.name), ['To do', 'Doing']);
  assert.deepStrictEqual(r.cards.map((c) => c.title), ['Stagger reset', 'Parry window', 'Done thing', '(No title)'], 'list by list, then by position');
  const parry = r.cards[1];
  assert.strictEqual(parry.list, 'L1');
  assert.strictEqual(parry.notes, 'Frames 6 to 11');
  assert.strictEqual(parry.due.toISOString(), '2027-01-05T17:00:00.000Z');
  assert.deepStrictEqual(parry.checklist, [{ text: 'Test', done: false }, { text: 'Tune', done: true }]);
  assert.deepStrictEqual(parry.labels, ['combat']);
  assert.strictEqual(r.cards[2].done, true);
  assert.strictEqual(r.cards[3].notes, 'xy', 'control characters dropped');
  assert.deepStrictEqual(r.skipped, { lists: 1, cards: 2 });
});

test('anything that is not a Trello export is refused with a reason', () => {
  for (const bad of [null, {}, { name: 'x', lists: [] }, [], 'text', { name: 1, lists: [], cards: [] }]) {
    assert.throws(() => I.trello(bad), /not a Trello board export/);
  }
});

test('Markdown: headings, emphasis, lists, task lists, quotes, code, tables, links; HTML in the text is escaped', () => {
  const md = [
    '---', 'title: Combat notes', 'tags: [a]', '---',
    '# Parry', '## Window', '#### Deep heading',
    'Some **bold**, *italic*, _also italic_, ~~gone~~, ==marked== and `code <b>`.',
    'Second line of the same paragraph.',
    '',
    '- one', '- [ ] todo', '- [x] done', '',
    '1. first', '2. second', '',
    '> quoted', '> still', '',
    '```lua', 'local x = 1 < 2', '```',
    '| A | B |', '|---|:-:|', '| 1 | **2** |',
    '---',
    'A [site](https://example.com) and a [bad one](javascript:alert(1)) and <script>alert(1)</script>.',
    '![a cat](cat.png) and ![[diagram.png]]',
  ].join('\n');
  const { html, pictures } = I.markdown(md);
  assert.ok(!html.includes('title: Combat notes'), 'front matter is dropped');
  assert.ok(html.includes('<h1>Parry</h1>') && html.includes('<h2>Window</h2>') && html.includes('<h3>Deep heading</h3>'));
  assert.ok(html.includes('<p>Some <b>bold</b>, <i>italic</i>, <i>also italic</i>, <s>gone</s>, <mark>marked</mark> and <code>code &lt;b&gt;</code>.<br>Second line of the same paragraph.</p>'), html);
  assert.ok(html.includes('<ul><li>one</li><li>☐ todo</li><li>☑ done</li></ul>'));
  assert.ok(html.includes('<ol><li>first</li><li>second</li></ol>'));
  assert.ok(html.includes('<blockquote>quoted<br>still</blockquote>'));
  assert.ok(html.includes('<pre><code>local x = 1 &lt; 2</code></pre>'));
  assert.ok(html.includes('<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td><b>2</b></td></tr></tbody></table>'));
  assert.ok(html.includes('<hr>'));
  assert.ok(html.includes('<a href="https://example.com">site</a>'));
  assert.ok(!html.includes('javascript:') || !/href="javascript/.test(html), 'only http(s) and mailto links become links');
  assert.ok(!html.includes('<script>') && html.includes('&lt;script&gt;'));
  assert.strictEqual(pictures, 2);
  assert.ok(html.includes('[picture not copied: a cat]') && html.includes('[picture not copied: diagram.png]'));
});

test('wiki links: resolved to a Library item, or left as text', () => {
  const ids = { 'State machine': 'abc-123', 'Odd "name"': 'q1' };
  const { html } = I.markdown('See [[State machine]], [[State machine|the states]], [[State machine#Parry]], [[Unknown note]] and [[Odd "name"]].', (n) => ids[n] || '');
  assert.ok(html.includes('<a href="#lib:abc-123">State machine</a>'));
  assert.ok(html.includes('<a href="#lib:abc-123">the states</a>'));
  assert.strictEqual((html.match(/#lib:abc-123/g) || []).length, 3);
  assert.ok(html.includes('Unknown note') && !html.includes('[[Unknown'));
  assert.ok(html.includes('<a href="#lib:q1">Odd &quot;name&quot;</a>'));
  const { html: evil } = I.markdown('[[x]]', () => '"><img src=x onerror=alert(1)>');
  assert.ok(!evil.includes('<img') && !evil.includes('<a '), 'an id that is not an id is not used');
  assert.deepStrictEqual(I.wikiTargets('[[A]] [[B|b]] [[C#h]] [[A]] [[not\nlink]]'), ['A', 'B', 'C']);
});

test('note titles', () => {
  assert.strictEqual(I.noteTitle('x.md', '---\ntitle: "From front matter"\n---\n# Heading'), 'From front matter');
  assert.strictEqual(I.noteTitle('x.md', 'text\n# The heading\n'), 'The heading');
  assert.strictEqual(I.noteTitle('Daily 2026-12-18.md', 'just text'), 'Daily 2026-12-18');
  assert.strictEqual(I.markdown('').html, '');
});
