// "Find in this playlist": which songs of an already-read YouTube playlist match what was typed.
// Pure, so it can be unit-tested. Works only on titles Helium already holds; it never asks
// YouTube for anything. Matching ignores case and accents ("cafe" finds "Café"), and treats any
// run of spaces as one, so a title copied from somewhere else still matches.
(function (root) {
  'use strict';

  const MAX_QUERY = 120; // characters of the search kept; nobody types a longer title
  const DEFAULT_CAP = 200; // matches listed at once, the same page size as the playlist itself

  // lower case, accents removed, "ß" as "ss", spaces collapsed: the form both sides are compared in
  function fold(s) {
    return String(s == null ? '' : s)
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/ß/g, 'ss')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // the search as it will be compared; '' means "no search: show the whole list"
  const clean = (q) => fold(String(q == null ? '' : q).slice(0, MAX_QUERY));

  // rows: [{ pos, title, ref }] in list order. `pos` is the song's real position (shown as is),
  // `title` its title or '' when not known yet, `ref` whatever the caller needs to play it.
  // Returns { query, hits, total, untitled, capped }: `hits` holds at most `cap` rows in list
  // order, `total` counts every match, `untitled` counts rows that could not be searched.
  function search(rows, q, cap = DEFAULT_CAP) {
    const query = clean(q);
    const list = Array.isArray(rows) ? rows : [];
    const limit = Number.isInteger(cap) && cap > 0 ? cap : DEFAULT_CAP;
    const hits = [];
    let total = 0, untitled = 0;
    for (const r of list) {
      if (!r || typeof r !== 'object') continue;
      const t = fold(r.title);
      if (!t) { untitled++; continue; }
      if (query && !t.includes(query)) continue;
      total++;
      if (hits.length < limit) hits.push(r);
    }
    return { query, hits, total, untitled, capped: total > hits.length };
  }

  const api = { MAX_QUERY, DEFAULT_CAP, fold, clean, search };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlFind = api;
})(typeof window !== 'undefined' ? window : globalThis);
