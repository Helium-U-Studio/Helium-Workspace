// Citations for documents (3.7.3): what stands in the text, and the list of references at the end, in
// the styles most often asked for. Pure: no page, no disk; the Office section puts the result in a file.
//
// A source: { id, type, title, authors: [{ family, given }], year, venue, volume, issue, pages,
//             publisher, edition, doi, url, accessed }
// A citation: { items: [source], pages, bare }   bare = only the year (or the number) in the brackets
(function (root) {
  'use strict';

  const STYLES = {
    harvard: { label: 'Harvard', heading: 'Reference list', hint: '(Fleming, 1929)' },
    apa: { label: 'APA 7', heading: 'References', hint: '(Fleming, 1929)' },
    vancouver: { label: 'Vancouver', heading: 'References', hint: '[1]' },
    raised: { label: 'Vancouver, raised numbers', heading: 'References', hint: '¹' },
  };
  const TYPES = { article: 'Journal article', book: 'Book', chapter: 'Chapter in a book', web: 'Web page', report: 'Report', thesis: 'Thesis' };
  const FIELDS = ['title', 'year', 'venue', 'volume', 'issue', 'pages', 'publisher', 'edition', 'doi', 'url', 'accessed'];
  const MAX_TEXT = 600, MAX_AUTHORS = 200;
  const PARTICLES = new Set(['van', 'von', 'der', 'den', 'de', 'del', 'della', 'da', 'di', 'du', 'la', 'le', 'ter', 'ten', 'bin', 'ibn', 'al', 'el', 'st', 'st.']);

  const line = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  const numbered = (style) => style === 'vancouver' || style === 'raised';
  const styleOf = (s) => (Object.hasOwn(STYLES, s) ? s : 'harvard');

  /** "Jane van der Berg", "Berg J", "Berg, Jane" and "World Health Organization" as { family, given }. */
  function person(text) {
    const t = line(text);
    if (!t) return null;
    if (t.includes(',')) { const [f, ...g] = t.split(','); return { family: f.trim(), given: g.join(',').trim() }; }
    const w = t.split(' ');
    if (w.length === 1) return { family: t, given: '' };
    if (/\b(organi[sz]ation|university|institute|society|association|agency|ministry|department|committee|council|group|consortium|centre|center|company|ltd|inc|foundation|college|hospital|nhs|commission)\b/i.test(t)) return { family: t, given: '' };
    const last = w[w.length - 1];
    if (/^\p{Lu}{1,4}$/u.test(last) && !/^\p{Lu}{2,}$/u.test(w[0])) return { family: w.slice(0, -1).join(' '), given: last }; // "Berg JM", as in PubMed
    let at = w.length - 1;
    while (at > 1 && PARTICLES.has(w[at - 1].toLowerCase())) at--;
    return { family: w.slice(at).join(' '), given: w.slice(0, at).join(' ') };
  }
  /** Names typed in one box: one a line, or with ";" between them. */
  const people = (text) => String(text || '').split(/\s*[;\n]\s*|\s+and\s+/).map(person).filter(Boolean).slice(0, MAX_AUTHORS);
  const peopleText = (list) => (list || []).map((a) => (a.given ? `${a.family}, ${a.given}` : a.family)).join('; ');
  /** "Jane Mary", "J.M." and "JM" → ["J", "M"] */
  const initials = (given) => (/^\p{Lu}{1,4}$/u.test(given || '') ? [...given] : String(given || '').split(/[\s.]+/).filter(Boolean).map((p) => p.split('-').filter(Boolean).map((x) => x[0].toUpperCase()).join('-')));

  /** Anything (a file, the Library, a form) as a source with only what a source may hold. */
  function source(o) {
    const s = { id: line(o && o.id).slice(0, 120), type: Object.hasOwn(TYPES, o && o.type) ? o.type : 'article' };
    for (const k of FIELDS) { const v = line(o && o[k]); if (v) s[k] = v; }
    s.title = s.title || 'Untitled';
    s.authors = (Array.isArray(o && o.authors) ? o.authors : people(o && o.authors)).slice(0, MAX_AUTHORS)
      .map((a) => (typeof a === 'string' ? person(a) : { family: line(a && a.family), given: line(a && a.given) })).filter((a) => a && a.family);
    if (s.doi) s.doi = s.doi.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '');
    if (s.url && !/^https?:\/\//i.test(s.url)) delete s.url;
    return s;
  }
  /** What the Library knows about one of its items (`e` from Refs.entryOf), and what was filled in by hand. */
  const fromEntry = (e, more = {}) => source({
    ...e, authors: (e.authors || []).map(person), type: e.book ? 'book' : e.venue ? 'article' : e.url ? 'web' : 'article',
    ...(e.book ? { publisher: e.venue, venue: '' } : {}), ...Object.fromEntries(Object.entries(more || {}).filter(([, v]) => v && v.length)), id: e.id,
  });
  /** What a source still lacks before a reference to it is complete. */
  const missing = (s) => [!s.authors.length && 'author', !s.year && 'year', s.type === 'article' && !s.venue && 'journal', s.type === 'book' && !s.publisher && 'publisher', s.type === 'web' && !s.url && 'address'].filter(Boolean);
  const keyOf = (s) => (s.doi ? `doi:${s.doi.toLowerCase()}` : s.id ? `id:${s.id}` : `t:${s.title.toLowerCase()}|${s.year || ''}`);

  // ---- the parts of a reference ----
  const r = (text, i) => (i ? { text, i: true } : { text });
  const dash = (p) => String(p || '').replace(/\s*[-–—]+\s*/g, '–');
  const pp = (p) => (/[–,]/.test(dash(p)) ? 'pp.' : 'p.');
  const and = (list, word) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')}${word}${list[list.length - 1]}`);
  const stop = (t) => (/[.!?]$/.test(t) ? t : `${t}.`);
  const dotted = (a) => (a.given ? `${a.family}, ${initials(a.given).map((x) => `${x}.`).join(' ')}` : a.family);
  const edition = (e) => (/^\d+$/.test(e) ? `${e}${['th', 'st', 'nd', 'rd'][(e % 100 > 10 && e % 100 < 14) || e % 10 > 3 ? 0 : e % 10]}` : String(e).replace(/\s*(edn?|edition)\.?$/i, ''));

  function short(style, s) { // who, in the text
    const f = s.authors.map((a) => a.family);
    if (!f.length) return s.title.length > 60 ? `${s.title.split(' ').slice(0, 5).join(' ')}…` : s.title;
    if (style === 'apa') return f.length > 2 ? `${f[0]} et al.` : f.join(' & ');
    return f.length > 3 ? `${f[0]} et al.` : and(f, ' and ');
  }

  const entry = {
    harvard(s, year) {
      const name = (a) => dotted(a).replace(/\. (?=\p{Lu}\.)/gu, '.');
      const who = s.authors.length > 3 ? `${name(s.authors[0])} et al.` : and(s.authors.map(name), ' and ');
      const out = [], article = s.type === 'article' || s.type === 'chapter';
      if (who) out.push(r(`${who} (${year}) `));
      if (article) out.push(r(`‘${s.title}’, `)); else out.push(r(s.title, true));
      if (!who) out.push(r(article ? `(${year}) ` : ` (${year})`));
      if (s.type === 'article') {
        out.push(r(s.venue || 'Journal', true));
        const v = `${s.volume ? `, ${s.volume}` : ''}${s.issue ? `(${s.issue})` : ''}`;
        out.push(r(`${v}${s.pages ? `, ${pp(s.pages)} ${dash(s.pages)}` : ''}.`));
      } else if (s.type === 'chapter') {
        out.push(r('in '), r(s.venue || 'Book', true), r(`.${s.publisher ? ` ${s.publisher}` : ''}${s.pages ? `, ${pp(s.pages)} ${dash(s.pages)}` : ''}.`));
      } else out.push(r(`.${s.edition ? ` ${edition(s.edition)} edn.` : ''}${s.type === 'thesis' ? ' Thesis.' : ''}${s.publisher || (s.type !== 'web' && s.venue) ? ` ${s.publisher || s.venue}.` : ''}`));
      if (s.doi) out.push(r(` Available at: https://doi.org/${s.doi}.`));
      else if (s.url) out.push(r(` Available at: ${s.url}${s.accessed ? ` (Accessed: ${s.accessed})` : ''}.`));
      return out;
    },
    apa(s, year) {
      const names = s.authors.map(dotted), n = names.length;
      const who = n > 20 ? `${names.slice(0, 19).join(', ')}, … ${names[n - 1]}` : n > 1 ? `${names.slice(0, -1).join(', ')}, & ${names[n - 1]}` : names[0] || '';
      const out = [], journal = s.type === 'article', part = journal || s.type === 'chapter';
      if (who) out.push(r(`${stop(who)} (${year}). `));
      out.push(r(s.title, !part), r(`${s.edition ? ` (${edition(s.edition)} ed.)` : ''}${/[.!?]$/.test(s.title) && !s.edition ? '' : '.'}`));
      if (!who) out.push(r(` (${year}).`));
      if (journal && s.venue) {
        out.push(r(' '), r(s.venue, true));
        if (s.volume) out.push(r(', '), r(s.volume, true));
        out.push(r(`${s.issue ? `(${s.issue})` : ''}${s.pages ? `, ${dash(s.pages)}` : ''}.`));
      } else if (s.type === 'chapter') out.push(r(' In '), r(s.venue || 'Book', true), r(`${s.pages ? ` (${pp(s.pages)} ${dash(s.pages)})` : ''}.${s.publisher ? ` ${stop(s.publisher)}` : ''}`));
      else if (s.publisher || s.venue) out.push(r(` ${stop(s.publisher || s.venue)}`));
      if (s.doi) out.push(r(` https://doi.org/${s.doi}`)); else if (s.url) out.push(r(` ${s.url}`));
      return out;
    },
    vancouver(s) {
      const names = s.authors.map((a) => `${a.family}${a.given ? ` ${initials(a.given).join('').replace(/-/g, '')}` : ''}`);
      const who = names.length > 6 ? `${names.slice(0, 6).join(', ')}, et al.` : names.length ? `${names.join(', ')}.` : '';
      const year = s.year || 'date unknown';
      let t = `${who ? `${who} ` : ''}${stop(s.title)}`;
      if (s.type === 'article') t += ` ${s.venue ? `${stop(s.venue)} ` : ''}${year}${s.volume || s.issue || s.pages ? ';' : ''}${s.volume || ''}${s.issue ? `(${s.issue})` : ''}${s.pages ? `:${dash(s.pages)}` : ''}.`;
      else if (s.type === 'chapter') t += ` In: ${stop(s.venue || 'Book')} ${s.publisher ? `${s.publisher}; ` : ''}${year}.${s.pages ? ` p. ${dash(s.pages)}.` : ''}`;
      else t += `${s.edition ? ` ${edition(s.edition)} ed.` : ''} ${s.publisher || s.venue ? `${s.publisher || s.venue}; ` : ''}${year}${s.type === 'web' && s.accessed ? ` [cited ${s.accessed}]` : ''}.`;
      if (s.doi) t += ` doi:${s.doi}`; else if (s.url) t += ` Available from: ${s.url}`;
      return [r(t)];
    },
  };

  /** [3,1,2,5] → "1–3,5" */
  function ranges(nums) {
    const n = [...new Set(nums)].sort((a, b) => a - b), out = [];
    for (let i = 0; i < n.length; i++) {
      let j = i; while (n[j + 1] === n[j] + 1) j++;
      out.push(j - i > 1 ? `${n[i]}–${n[j]}` : n.slice(i, j + 1).join(',')); i = j;
    }
    return out.join(',');
  }

  /**
   * Every citation of a document, in the order they stand in it, at once: numbers follow the first
   * mention, and two works of one author and year become 2020a and 2020b.
   * Returns { texts: [{ text, raised }], list: [{ key, runs }] }.
   */
  function render(cites, wanted) {
    const style = styleOf(wanted), all = new Map(); // key → source, by first mention; the latest details win
    for (const c of cites) for (const s of c.items || []) { const k = keyOf(s), had = all.has(k); if (had) Object.assign(all.get(k), s); else all.set(k, { ...s }); }
    const order = [...all.keys()], num = new Map(order.map((k, i) => [k, i + 1]));
    const cmp = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });
    const who = (s) => (s.authors.length ? s.authors.map((a) => `${a.family} ${initials(a.given).join('')}`).join(' ') : s.title.replace(/^(the|an?)\s+/i, ''));
    const sorted = [...order].sort((a, b) => cmp(who(all.get(a)), who(all.get(b))) || cmp(all.get(a).year || '9999', all.get(b).year || '9999') || cmp(all.get(a).title, all.get(b).title));
    const year = new Map(), same = new Map();
    for (const k of sorted) { const s = all.get(k), g = `${short(style, s)}|${s.year || ''}`; same.set(g, [...(same.get(g) || []), k]); }
    for (const [, ks] of same) ks.forEach((k, i) => { const y = all.get(k).year; year.set(k, `${y || (style === 'apa' ? 'n.d.' : 'no date')}${ks.length > 1 ? `${y ? '' : '-'}${String.fromCharCode(97 + (i % 26))}` : ''}`); });
    const texts = cites.map((c) => {
      const ks = (c.items || []).map(keyOf), page = line(c.pages);
      if (numbered(style)) { const n = ranges(ks.map((k) => num.get(k))); return style === 'raised' ? { text: n, raised: true } : { text: `[${n}${page ? `, ${pp(page)} ${dash(page)}` : ''}]` }; }
      const at = page ? `, ${pp(page)} ${dash(page)}` : '';
      if (c.bare) return { text: `(${ks.map((k) => year.get(k)).join('; ')}${at})` };
      const parts = [...new Set(ks)].map((k) => ({ k, t: `${short(style, all.get(k))}, ${year.get(k)}` }));
      if (style === 'apa') parts.sort((a, b) => cmp(a.t, b.t));
      return { text: `(${parts.map((p) => p.t).join('; ')}${at})` };
    });
    const list = (numbered(style) ? order : sorted).map((k) => {
      const runs = (numbered(style) ? entry.vancouver : entry[style])(all.get(k), year.get(k));
      return { key: k, runs: numbered(style) ? [r(`${num.get(k)}.\t`), ...runs] : runs };
    });
    return { style, numbered: numbered(style), heading: STYLES[style].heading, texts, list };
  }

  const api = { STYLES, TYPES, FIELDS, person, people, peopleText, initials, source, fromEntry, missing, keyOf, render, ranges, styleOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Cite = api;
})(typeof window !== 'undefined' ? window : globalThis);
