// Citations and reference lists for documents (3.7.3).
const test = require('node:test');
const assert = require('node:assert');
const Cite = require('../web/cite.js');

const A = Cite.source({ id: 'a', title: 'On the antibacterial action of cultures of a Penicillium', authors: 'Fleming, Alexander', year: '1929', venue: 'British Journal of Experimental Pathology', volume: '10', issue: '3', pages: '226-236' });
const B = Cite.source({ id: 'b', type: 'book', title: 'Brock Biology of Microorganisms', authors: 'Madigan, Michael T.; Bender, Kelly S.; Buckley, Daniel H.; Sattley, W. Matthew', year: '2021', publisher: 'Pearson', edition: '16' });
const C = Cite.source({ id: 'c', title: 'Molecular structure of nucleic acids', authors: 'Watson JD; Crick FHC', year: '1953', venue: 'Nature', volume: '171', pages: '737-738', doi: 'https://doi.org/10.1038/171737a0' });
const text = (runs) => runs.map((r) => r.text).join('');
const cite = (...items) => ({ items });

test('names are read the way they are usually written', () => {
  assert.deepEqual(Cite.person('Jane Mary Berg'), { family: 'Berg', given: 'Jane Mary' });
  assert.deepEqual(Cite.person('Berg JM'), { family: 'Berg', given: 'JM' });
  assert.deepEqual(Cite.person('Ludwig van Beethoven'), { family: 'van Beethoven', given: 'Ludwig' });
  assert.deepEqual(Cite.person('World Health Organization'), { family: 'World Health Organization', given: '' });
  assert.deepEqual(Cite.person('Plato'), { family: 'Plato', given: '' });
  assert.equal(Cite.person('  '), null);
  assert.deepEqual(Cite.initials('Jean-Paul M.'), ['J-P', 'M']);
});

test('Harvard: author and year in the text, the list by name', () => {
  const o = Cite.render([cite(C), cite(A, B), { items: [A], pages: '230' }, { items: [A], bare: true }], 'harvard');
  assert.deepEqual(o.texts.map((t) => t.text), ['(Watson and Crick, 1953)', '(Fleming, 1929; Madigan et al., 2021)', '(Fleming, 1929, p. 230)', '(1929)']);
  assert.deepEqual(o.list.map((e) => text(e.runs)), [
    'Fleming, A. (1929) ‘On the antibacterial action of cultures of a Penicillium’, British Journal of Experimental Pathology, 10(3), pp. 226–236.',
    'Madigan, M.T. et al. (2021) Brock Biology of Microorganisms. 16th edn. Pearson.',
    'Watson, J.D. and Crick, F.H.C. (1953) ‘Molecular structure of nucleic acids’, Nature, 171, pp. 737–738. Available at: https://doi.org/10.1038/171737a0.',
  ]);
  assert.ok(o.list[0].runs.some((r) => r.i && r.text.startsWith('British')), 'the journal is in italics');
});

test('APA', () => {
  const o = Cite.render([cite(C), cite(B, A)], 'apa');
  assert.deepEqual(o.texts.map((t) => t.text), ['(Watson & Crick, 1953)', '(Fleming, 1929; Madigan et al., 2021)']);
  assert.equal(text(o.list[1].runs), 'Madigan, M. T., Bender, K. S., Buckley, D. H., & Sattley, W. M. (2021). Brock Biology of Microorganisms (16th ed.). Pearson.');
  assert.equal(text(o.list[2].runs), 'Watson, J. D., & Crick, F. H. C. (1953). Molecular structure of nucleic acids. Nature, 171, 737–738. https://doi.org/10.1038/171737a0');
});

test('Vancouver: numbers by first mention, and a source moved earlier takes the lower number', () => {
  const o = Cite.render([cite(C), cite(A), cite(C, A, B)], 'vancouver');
  assert.deepEqual(o.texts.map((t) => t.text), ['[1]', '[2]', '[1–3]']);
  assert.equal(text(o.list[0].runs), '1.\tWatson JD, Crick FHC. Molecular structure of nucleic acids. Nature. 1953;171:737–738. doi:10.1038/171737a0');
  assert.deepEqual(Cite.render([cite(A), cite(C)], 'vancouver').list.map((e) => e.key), ['id:a', 'doi:10.1038/171737a0']);
  assert.deepEqual(Cite.render([cite(A)], 'raised').texts, [{ text: '1', raised: true }]);
  assert.equal(Cite.ranges([5, 1, 2, 3, 7, 8]), '1–3,5,7,8');
});

test('two works of one author and year are told apart', () => {
  const x = Cite.source({ id: 'x', title: 'Zinc', authors: 'Fleming, A', year: '1929' }), o = Cite.render([cite(x), cite(A)], 'harvard');
  assert.deepEqual(o.texts.map((t) => t.text), ['(Fleming, 1929b)', '(Fleming, 1929a)']);
  assert.ok(text(o.list[1].runs).includes('(1929b)'));
});

test('a source with little known still gives something honest', () => {
  const s = Cite.source({ id: 'n', title: 'Notes on growth', type: 'web', url: 'javascript:alert(1)' });
  assert.equal(s.url, undefined);
  assert.deepEqual(Cite.missing(s), ['author', 'year', 'address']);
  assert.equal(Cite.render([cite(s)], 'harvard').texts[0].text, '(Notes on growth, no date)');
  assert.doesNotThrow(() => Cite.render([{ items: [Cite.source(null)] }, {}], 'nonsense'));
});

test('the same work cited twice is one entry, with the latest details', () => {
  const again = { ...A, year: '1930' }, o = Cite.render([cite(A), cite(again)], 'harvard');
  assert.equal(o.list.length, 1);
  assert.deepEqual(o.texts.map((t) => t.text), ['(Fleming, 1930)', '(Fleming, 1930)']);
});
