const test = require('node:test');
const assert = require('node:assert');
const Refs = require('../web/refs.js');

const paper = { id: 'p1', title: '  Phage therapy\n revisited ', origin: { source: 'europepmc', authors: 'Ada Lovelace, Bo K. Ng; Çelik Öz', year: '2019 Aug', venue: 'The Lancet', doi: '10.1016/x_1', url: 'https://doi.org/10.1016/x_1' },
  notes: [{ where: 'p. 4', text: 'Dose table\nis here' }, { where: '', text: 'Check 50% claim' }] };
const book = { id: 'b1', title: 'On the Origin of Species', origin: { source: 'openlibrary', authors: 'Charles Darwin', year: '1859', venue: 'Open Library', doi: '', url: 'javascript:alert(1)' } };
const bare = { id: 'x1', title: '' };

test('entries are read from what the Library holds', () => {
  const e = Refs.entryOf(paper);
  assert.deepStrictEqual(e.authors, ['Ada Lovelace', 'Bo K. Ng', 'Çelik Öz']);
  assert.strictEqual(e.title, 'Phage therapy revisited');
  assert.strictEqual(e.year, '2019');
  assert.deepStrictEqual(e.notes, ['p. 4: Dose table is here', 'Check 50% claim']);
  assert.strictEqual(Refs.entryOf(book).url, '', 'only web addresses are exported');
  assert.deepStrictEqual(Refs.entryOf(bare), { id: 'x1', title: 'Untitled', authors: [], year: '', venue: '', doi: '', url: '', book: false, notes: [] });
  assert.strictEqual(Refs.entryOf({ title: 'T', origin: { year: 'n.d.' } }).year, '');
});

test('RIS has one record per item, typed, with CRLF line ends', () => {
  const ris = Refs.toRis([paper, book, bare]);
  assert.strictEqual(ris, [
    'TY  - JOUR', 'TI  - Phage therapy revisited', 'AU  - Ada Lovelace', 'AU  - Bo K. Ng', 'AU  - Çelik Öz', 'PY  - 2019', 'JO  - The Lancet', 'DO  - 10.1016/x_1', 'UR  - https://doi.org/10.1016/x_1',
    'N1  - p. 4: Dose table is here', 'N1  - Check 50% claim', 'ER  - ', '',
    'TY  - BOOK', 'TI  - On the Origin of Species', 'AU  - Charles Darwin', 'PY  - 1859', 'PB  - Open Library', 'ER  - ', '',
    'TY  - GEN', 'TI  - Untitled', 'ER  - ', ''].join('\r\n'));
  assert.strictEqual(Refs.toRis([]), '');
});

test('BibTeX escapes special characters and keeps keys unique', () => {
  const bib = Refs.toBibtex([paper, paper, book, bare, { id: 't', title: 'Cost & {risk} of 100% _x_ \\ ~ ^ #1 $5' }]);
  assert.match(bib, /^@article\{lovelace2019phage,\n {2}title = \{Phage therapy revisited\},\n {2}author = \{Ada Lovelace and Bo K\. Ng and Çelik Öz\},\n {2}year = \{2019\},\n {2}journal = \{The Lancet\},\n {2}doi = \{10\.1016\/x_1\},\n {2}url = \{https:\/\/doi\.org\/10\.1016\/x_1\},\n {2}note = \{p\. 4: Dose table is here \/ Check 50\\% claim\}\n\}\n/);
  assert.match(bib, /@article\{lovelace2019phagea,/, 'a second copy gets its own key');
  assert.match(bib, /@book\{darwin1859origin,\n {2}title = \{On the Origin of Species\},\n {2}author = \{Charles Darwin\},\n {2}year = \{1859\},\n {2}publisher = \{Open Library\}\n\}/);
  assert.match(bib, /@misc\{untitled,\n {2}title = \{Untitled\}\n\}/);
  assert.ok(bib.includes('title = {Cost \\& \\{risk\\} of 100\\% \\_x\\_ \\textbackslash{} \\textasciitilde{} \\textasciicircum{} \\#1 \\$5}'));
  const many = Refs.toBibtex(Array.from({ length: 30 }, () => bare));
  assert.strictEqual(new Set([...many.matchAll(/@misc\{([^,]+),/g)].map((m) => m[1])).size, 30, 'thirty identical items, thirty keys');
});

test('links between items are found, and nothing else passes as one', () => {
  assert.strictEqual(Refs.linkHref('0b9c-12ab'), '#lib:0b9c-12ab');
  assert.strictEqual(Refs.linkHref('a b'), '');
  assert.strictEqual(Refs.linkHref('x'.repeat(65)), '');
  assert.strictEqual(Refs.linkId('#lib:abc-1'), 'abc-1');
  for (const bad of ['#lib:', '#lib:a/b', '#lib:a"onclick', 'https://x.org/#lib:abc', '#other', '', null]) assert.strictEqual(Refs.linkId(bad), '');
  const html = '<p>See <a href="#lib:one">One</a>, <a href="https://x.org">web</a>, <a href="#lib:two">Two</a> and <a href="#lib:one">One again</a>. Plain text #lib:three.</p>';
  assert.deepStrictEqual(Refs.linksIn(html), ['one', 'two']);
  assert.deepStrictEqual(Refs.linksIn(''), []);
  const items = [{ id: 'a', written: true, html }, { id: 'one', written: true, html: '<a href="#lib:one">me</a> <a href="#lib:a">A</a>' }, { id: 'f', file: 'x.pdf', html }, null];
  assert.deepStrictEqual(Refs.backlinks(items, 'one').map((i) => i.id), ['a'], 'a document does not count as linking to itself; files have no text');
  assert.deepStrictEqual(Refs.backlinks(items, 'a').map((i) => i.id), ['one']);
  assert.deepStrictEqual(Refs.backlinks(items, 'nobody'), []);
});
