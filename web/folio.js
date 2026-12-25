// Portfolios (3.6): what one may hold, sums and dates, and the web page made of it. Pure: no page, no
// drawing. Loaded by the page (55-portfolio.js shows them) and by test/folio.test.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Folio = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const MAX = { folios: 60, parts: 30, items: 400, media: 40, links: 12, tags: 24, files: 20, html: 400000 };
  // what a new one starts with
  const KINDS = [
    ['work', 'Work', 'Projects and what you made', ['Projects', 'Experience', 'Skills and tools']],
    ['evidence', 'Evidence', 'For a course, a job or an application: hours, certificates, reflections', ['Work experience', 'Volunteering', 'Courses and certificates', 'Reflections', 'Achievements']],
    ['blank', 'Blank', 'Name the parts yourself', ['Entries']],
  ];
  const LAYOUTS = [['grid', 'Cards'], ['list', 'List'], ['time', 'Timeline']];
  const COLOURS = ['#6f8cff', '#4cc38a', '#f2994a', '#e5637a', '#a678f0', '#2fb8c6', '#e0b13c', '#7a8699'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const list = (v) => (Array.isArray(v) ? v : []);
  const idOk = (v) => typeof v === 'string' && v.length > 0 && v.length <= 80;
  const month = (v) => (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '');
  // only web and mail addresses; anything else is not a link
  function href(v) {
    const s = text(v, 2000).trim();
    if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
    if (/^mailto:[^\s"'<>]+@[^\s"'<>]+$/i.test(s)) return s;
    if (/^[^\s@"'<>/]+@[^\s@"'<>/]+\.[a-z]{2,}$/i.test(s)) return `mailto:${s}`;
    if (/^([a-z0-9-]+\.)+[a-z]{2,}([/?#][^\s"'<>]*)?$/i.test(s)) return `https://${s}`;
    return '';
  }
  const tags = (v) => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map((t) => text(String(t), 40).trim()).filter(Boolean))].slice(0, MAX.tags);
  function cleanItem(x, parts) {
    if (!x || typeof x !== 'object' || !idOk(x.id)) return null;
    const media = list(x.media).filter((m) => m && typeof m.file === 'string' && m.file && !/[\\/]/.test(m.file) && ['image', 'video', 'audio'].includes(m.kind)).slice(0, MAX.media).map((m) => ({ file: m.file, kind: m.kind, name: text(m.name, 200), ...(m.note ? { note: text(m.note, 300) } : {}) }));
    const hours = Number(x.hours);
    return { id: x.id, part: parts.some((p) => p.id === x.part) ? x.part : parts[0].id, title: text(x.title, 200), sub: text(x.sub, 200), from: month(x.from), to: x.to === 'now' ? 'now' : month(x.to), html: text(x.html, MAX.html), tags: tags(x.tags), media,
      links: list(x.links).map((l) => ({ label: text(l && l.label, 80), url: href(l && l.url) })).filter((l) => l.url).slice(0, MAX.links),
      files: list(x.files).filter((f) => f && idOk(f.id)).map((f) => ({ id: f.id, name: text(f.name, 200) })).slice(0, MAX.files),
      ...(hours > 0 && hours < 1e5 ? { hours: Math.round(hours * 10) / 10 } : {}), ...(x.star ? { star: true } : {}), ...(x.own ? { own: true } : {}) };
  }
  /** Portfolios as they were saved, with only what is understood. */
  function clean(v) {
    const seen = new Set();
    return list(v).filter((p) => p && typeof p === 'object' && idOk(p.id) && !seen.has(p.id) && seen.add(p.id)).slice(0, MAX.folios).map((p) => {
      const got = new Set(), parts = list(p.parts).filter((s) => s && idOk(s.id) && !got.has(s.id) && got.add(s.id)).slice(0, MAX.parts).map((s) => ({ id: s.id, name: text(s.name, 80) || 'Entries' }));
      if (!parts.length) parts.push({ id: 'p1', name: 'Entries' });
      return { id: p.id, name: text(p.name, 120) || 'Portfolio', line: text(p.line, 300), html: text(p.html, MAX.html), kind: KINDS.some(([k]) => k === p.kind) ? p.kind : 'blank', layout: LAYOUTS.some(([k]) => k === p.layout) ? p.layout : 'grid', colour: /^#[0-9a-f]{6}$/i.test(p.colour) ? p.colour : COLOURS[0],
        cover: typeof p.cover === 'string' && !/[\\/]/.test(p.cover) ? p.cover : '', links: list(p.links).map((l) => ({ label: text(l && l.label, 80), url: href(l && l.url) })).filter((l) => l.url).slice(0, MAX.links),
        parts, items: list(p.items).map((x) => cleanItem(x, parts)).filter(Boolean).slice(0, MAX.items), made: text(p.made, 40), updated: text(p.updated, 40), ...(p.hide ? { hide: true } : {}) };
    });
  }
  const when = (m) => (m === 'now' ? 'now' : m ? `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}` : '');
  /** "Sep 2024 – now", "May 2025", or nothing. */
  function dates(x) {
    if (x.from && x.to && x.from !== x.to) return `${when(x.from)} – ${when(x.to)}`;
    return when(x.from || (x.to === 'now' ? '' : x.to));
  }
  // the newest first: what goes on now, then by its end, then by its start; without a date last
  const end = (x) => (x.to === 'now' ? '9999-99' : x.to || x.from || '');
  const byTime = (items) => [...items].sort((a, b) => (end(b) < end(a) ? -1 : end(b) > end(a) ? 1 : (b.from || '') < (a.from || '') ? -1 : (b.from || '') > (a.from || '') ? 1 : 0));
  const year = (x) => { const e = x.to === 'now' ? 'Now' : (x.to || x.from || '').slice(0, 4); return e || 'No date'; };
  /** [[tag, how many entries have it], …], the most used first. */
  function skills(p) { const n = new Map(); for (const x of p.items) for (const t of x.tags) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); }
  const hours = (items) => Math.round(items.reduce((s, x) => s + (x.hours || 0), 0) * 10) / 10;
  /** The entries of a part that fit the words typed and the skill chosen. */
  function shown(p, partId, words, skill) {
    const ws = String(words || '').toLowerCase().split(/\s+/).filter(Boolean);
    return p.items.filter((x) => x.part === partId && (!skill || x.tags.includes(skill)) && ws.every((w) => `${x.title} ${x.sub} ${x.tags.join(' ')} ${x.html.replace(/<[^>]*>/g, ' ')}`.toLowerCase().includes(w)));
  }
  /** Moves entry `id` before entry `to` (null: to the end) in a part. Returns the new order of all. */
  function move(items, id, part, to) {
    const x = items.find((i) => i.id === id); if (!x || id === to) return items;
    const rest = items.filter((i) => i.id !== id), at = to ? rest.findIndex((i) => i.id === to) : -1; const y = { ...x, part };
    if (at < 0) return [...rest, y];
    return [...rest.slice(0, at), y, ...rest.slice(at)];
  }

  // ----- a share file (48-share.js) -----
  /** What of a portfolio goes to somebody else: nothing marked "own", no Library files (their ids mean nothing there). */
  function toShare(p) {
    const items = p.items.filter((x) => !x.own).map((x) => ({ ...structuredClone(x), files: [] }));
    return { name: p.name, line: p.line, html: p.html, kind: p.kind, layout: p.layout, colour: p.colour, cover: p.cover, links: structuredClone(p.links), parts: structuredClone(p.parts), items };
  }
  /** One entry as a portfolio of its own, to share only that. */
  function only(p, x) { return { ...p, name: x.title || 'Untitled', line: x.sub, html: '', cover: '', links: [], parts: p.parts.filter((s) => s.id === x.part), items: [x] }; }
  /**
   * A portfolio from a share file, or null. Nothing in it is trusted: every id is made anew (id()), rich text goes
   * through html(), and file(name) gives { file, kind } for what really came in with it; other media are dropped.
   */
  function fromShare(v, { id, html, file, now }) {
    if (!v || typeof v !== 'object' || !Array.isArray(v.items)) return null;
    const ids = new Map(), parts = list(v.parts).filter((s) => s && idOk(s.id)).slice(0, MAX.parts).map((s) => { if (!ids.has(s.id)) ids.set(s.id, id()); return { id: ids.get(s.id), name: s.name }; });
    const media = (ms) => list(ms).map((m) => { const got = m && file(m.file); return got && ['image', 'video', 'audio'].includes(got.kind) ? { ...m, file: got.file, kind: got.kind } : null; }).filter(Boolean);
    const cover = file(v.cover), items = v.items.filter((x) => x && typeof x === 'object').slice(0, MAX.items).map((x) => ({ ...x, id: id(), part: ids.get(x.part), html: html(x.html), media: media(x.media), files: [], own: false }));
    return clean([{ ...v, id: id(), html: html(v.html), cover: cover && cover.kind === 'image' ? cover.file : '', parts, items, made: now, updated: now, hide: false }])[0] || null;
  }
  /** A portfolio as plain text, for a chat or a mail. */
  function plain(p) {
    const out = [p.name, p.line].filter(Boolean);
    for (const s of p.parts) {
      const items = p.items.filter((x) => x.part === s.id && !x.own); if (!items.length) continue;
      out.push('', s.name); for (const x of items) { out.push(`• ${[x.title || 'Untitled', x.sub, dates(x), x.hours ? `${x.hours} hours` : ''].filter(Boolean).join(' · ')}`); for (const l of x.links) out.push(`  ${l.url.replace(/^mailto:/, '')}`); }
    }
    if (p.links.length) out.push('', ...p.links.map((l) => `${l.label ? `${l.label}: ` : ''}${l.url.replace(/^mailto:/, '')}`));
    return out.join('\n');
  }

  // ----- the web page -----
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // black or white, whichever is read better on a colour
  function ink(hex) { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36 ? '#10131c' : '#ffffff'; }
  const CSS = (c) => `*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1b1e27;background:#f5f6fa}a{color:${c}}main{max-width:1080px;margin:0 auto;padding:0 22px 70px}
header{position:relative;padding:86px 22px 52px;text-align:center;color:${ink(c)};background:linear-gradient(135deg,${c},color-mix(in srgb,${c} 55%,#1b1e27))}header.pic{color:#fff;background-size:cover;background-position:center}header.pic::before{content:"";position:absolute;inset:0;background:linear-gradient(#0003,#000a)}header>*{position:relative}
h1{font-size:clamp(30px,5vw,52px);margin:0;line-height:1.1;letter-spacing:-.02em}.line{font-size:19px;opacity:.94;margin:12px auto 0;max-width:640px}.go{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:20px}.go a{color:inherit;border:1px solid currentColor;border-radius:99px;padding:6px 16px;text-decoration:none;font-size:14.5px}
.about{max-width:720px;margin:36px auto 0;font-size:17px}h2{margin:52px 0 16px;font-size:25px;letter-spacing:-.01em}h2 small{font-weight:400;font-size:14px;color:#6b7180;margin-left:8px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:18px;align-items:start}.list,.time{display:flex;flex-direction:column;gap:16px}
.time{border-left:3px solid ${c};padding-left:22px;margin-left:8px}article{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 1px 2px #1b1e2714,0 8px 26px -14px #1b1e2733;break-inside:avoid}article>.in{padding:16px 18px 18px}article h3{margin:0;font-size:18.5px;line-height:1.3}.sub{color:#5c6272;font-size:14.5px}.text{font-size:15px;overflow-wrap:anywhere}.text :first-child{margin-top:8px}.text :last-child{margin-bottom:0}
.first{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:#e8eaf1}.more{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:12px}.more img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:9px}.more figure{margin:0}figcaption{font-size:12px;color:#6b7180}video,audio{width:100%;border-radius:10px;margin-top:10px}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.tags span{font-size:12.5px;background:color-mix(in srgb,${c} 13%,#fff);color:color-mix(in srgb,${c} 55%,#1b1e27);border-radius:99px;padding:2px 10px}.links{margin-top:12px;font-size:14.5px;display:flex;flex-wrap:wrap;gap:4px 16px}table{border-collapse:collapse}td,th{border:1px solid #d9dce5;padding:4px 9px;text-align:left}pre{background:#f0f1f6;border-radius:9px;padding:10px;overflow:auto;font-size:13.5px}footer{text-align:center;color:#6b7180;font-size:13px;margin-top:60px}
@media(prefers-color-scheme:dark){body{background:#12141b;color:#e7e9f0}article{background:#1b1e27;box-shadow:none;border:1px solid #2a2e3a}.sub,h2 small,footer,figcaption{color:#9aa1b2}a{color:color-mix(in srgb,${c} 70%,#fff)}.tags span{background:color-mix(in srgb,${c} 24%,#1b1e27);color:color-mix(in srgb,${c} 45%,#fff)}pre{background:#12141b}td,th{border-color:#343947}.first{background:#262a35}}
@media print{body{background:#fff;color:#000}header{padding:34px 22px}article{box-shadow:none;border:1px solid #d5d8e0}.grid{grid-template-columns:1fr 1fr}main{max-width:none}}`;
  /**
   * The whole portfolio as one page. html(text): the cleaner for rich text (it must give back only
   * safe HTML); src(media): where a picture, video or sound is, or '' to leave it out.
   */
  function page(p, { html, src }) {
    const links = (ls, cls) => (ls.length ? `<div class="${cls}">${ls.map((l) => `<a href="${esc(l.url)}" rel="noopener noreferrer">${esc(l.label || l.url.replace(/^(https?:\/\/|mailto:)/, '').replace(/\/$/, ''))}</a>`).join('')}</div>` : '');
    const one = (x) => {
      const have = x.media.map((m) => ({ ...m, at: src(m) })).filter((m) => m.at), first = have.find((m) => m.kind === 'image'), rest = have.filter((m) => m !== first), pics = rest.filter((m) => m.kind === 'image');
      return `<article>${first ? `<img class="first" src="${esc(first.at)}" alt="${esc(first.note || first.name || x.title)}">` : ''}<div class="in"><h3>${esc(x.title || 'Untitled')}</h3>${[x.sub, dates(x), x.hours ? `${x.hours} hours` : ''].filter(Boolean).length ? `<div class="sub">${[x.sub, dates(x), x.hours ? `${x.hours} hours` : ''].filter(Boolean).map(esc).join(' · ')}</div>` : ''}${x.html ? `<div class="text">${html(x.html)}</div>` : ''}${pics.length ? `<div class="more">${pics.map((m) => `<figure><img src="${esc(m.at)}" alt="${esc(m.note || m.name)}">${m.note ? `<figcaption>${esc(m.note)}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}${rest.filter((m) => m.kind !== 'image').map((m) => `<${m.kind} controls preload="metadata" src="${esc(m.at)}"></${m.kind}>`).join('')}${x.tags.length ? `<div class="tags">${x.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}${links(x.links, 'links')}</div></article>`;
    };
    const cover = p.cover ? src({ file: p.cover, kind: 'image', name: '' }) : '', out = p.items.filter((x) => !x.own);
    const parts = p.parts.map((s) => { const items = out.filter((x) => x.part === s.id), h = hours(items); return items.length ? `<section><h2>${esc(s.name)}${h ? `<small>${h} hours</small>` : ''}</h2><div class="${p.layout}">${(p.layout === 'time' ? byTime(items) : items).map(one).join('')}</div></section>` : ''; }).join('');
    return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(p.name)}</title>\n<style>${CSS(p.colour)}</style></head>\n<body><header${cover ? ` class="pic" style="background-image:url('${esc(cover)}')"` : ''}><h1>${esc(p.name)}</h1>${p.line ? `<p class="line">${esc(p.line)}</p>` : ''}${links(p.links, 'go')}</header>\n<main>${p.html ? `<div class="about">${html(p.html)}</div>` : ''}${parts}</main></body></html>\n`;
  }
  return { MAX, KINDS, LAYOUTS, COLOURS, clean, cleanItem, href, tags, dates, when, byTime, year, skills, hours, shown, move, ink, page, toShare, fromShare, only, plain };
});
