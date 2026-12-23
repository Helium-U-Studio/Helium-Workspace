// What an assistant asked for, checked and worked out (3.3, decision 048). describe, find and get
// answer questions; plan applies a list of changes to a draft copy of the data and says, in words,
// what each one does, so the person can be shown exactly that before anything is kept. All or
// nothing: the first thing wrong stops the whole list. Pure; the page supplies the draft and `ctx`:
//   can(area, level), shared(kind, item, draft), uid(), now, ms, today, clean, markdown, pictures,
//   swap, validZone, parseMusic, settings, colours, noteColours, centre, eventMinutes, eventReminder, taskReminder
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const T = node ? require('./assist-text.js') : root.AssistText;
  const { KINDS, AREAS } = node ? require('./assist-kinds.js') : root.AssistKinds;

  const CHANGES_MAX = 100; // in one question
  const FIND_MAX = 200;
  const FIND_DEFAULT = 50;
  const CHOICES_MAX = 200; // names listed for one field by describe
  const READ_TEXT_MAX = 200000; // characters of one text given out
  const SHOWN_TEXT = 600; // characters of a new text shown in the question
  const SHOWN_VALUE = 160;
  const SETTLED = new Set(['updated']); // not a difference worth asking about
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const ACTIONS = { add: 'create', create: 'create', update: 'update', change: 'update', edit: 'update', delete: 'delete', remove: 'delete' };
  const VERB = { create: 'Add', update: 'Change', delete: 'Delete' };

  const refuse = (m) => { throw new Error(m); };
  const realDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number(s.slice(0, 4)) >= 1900 && !Number.isNaN(Date.parse(`${s}T00:00Z`)) && new Date(`${s}T00:00Z`).toISOString().slice(0, 10) === s;
  const realTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  const isNone = (v) => v === null || v === '' || (typeof v === 'string' && /^none$/i.test(v.trim()));
  const kindOf = (name) => { const k = typeof name === 'string' && Object.prototype.hasOwnProperty.call(KINDS, name) ? KINDS[name] : null; if (!k) refuse(`There is no kind called “${T.line(String(name), 40)}”. The kinds are: ${Object.keys(KINDS).join(', ')}.`); return k; };
  const idOf = (k, it) => (k.id ? k.id(it) : it.id);
  const areaName = (a) => (AREAS.find((x) => x[0] === a) || [a, a])[1];
  // a kind other areas use too (categories) may be read when any of them may
  const mayRead = (ctx, k) => [k.area, ...(k.also || [])].some((a) => ctx.can(a, 'read'));
  const wantRead = (ctx, k) => { if (!mayRead(ctx, k)) refuse(`“${areaName(k.area)}” is not shared with assistants (the MCP button in Helium › Permissions).`); };
  const wantWrite = (ctx, area, level, why) => { if (!ctx.can(area, level)) refuse(why || `Helium does not let assistants ${level === 'edit' ? 'change or delete' : 'add'} things in “${areaName(area)}” (the MCP button in Helium › Permissions).`); };
  const rowsOf = (ctx, d, name) => { const k = KINDS[name]; return k.rows(d, ctx).filter((it) => ctx.shared(name, it, d)); };

  // ----- reading a value the assistant gave -----
  const one = (list, v, what) => {
    const id = list.find((x) => x.id === v);
    if (id) return id.id;
    const t = String(v).trim().toLowerCase();
    let hits = list.filter((x) => String(x.name).trim().toLowerCase() === t);
    if (!hits.length) hits = list.filter((x) => x.also && x.also.toLowerCase() === t);
    if (hits.length === 1) return hits[0].id;
    if (hits.length) refuse(`more than one ${what} is called “${T.line(v, 60)}”: use its id (${hits.slice(0, 6).map((x) => `${x.also || x.name}: ${x.id}`).join('; ')}).`);
    return refuse(list.length ? `there is no ${what} called “${T.line(v, 60)}”. There is: ${list.slice(0, 20).map((x) => x.also || x.name).join(', ')}${list.length > 20 ? ', …' : ''}.` : `there is no ${what} to choose from.`);
  };
  const str = (v) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : refuse('has to be text.'));
  const listIn = (v, max) => { if (!Array.isArray(v)) refuse('has to be a list.'); if (v.length > max) refuse(`holds at most ${max}.`); return v; };
  const dayIn = (v) => (realDay(String(v)) ? String(v) : refuse('has to be a real date, YYYY-MM-DD.'));
  // `deep`: this.d the draft, ctx, item (null for a new one), g the fields read so far
  function read(f, v, deep, name) {
    const { d, ctx, it, g } = deep;
    if (f.clear && isNone(v)) return null;
    switch (f.t) {
      case 'text': { const s = T.line(str(v), Infinity); if (!s) refuse('cannot be empty.'); if ([...s].length > f.max) refuse(`holds at most ${f.max} characters.`); return s; }
      case 'long': { const s = T.block(str(v), Infinity).trim(); if (!s) refuse('cannot be empty.'); if (s.length > f.max) refuse(`holds at most ${f.max} characters.`); return s; }
      case 'rich': { const s = T.block(str(v), Infinity); if (s.length > f.max) refuse(`holds at most ${f.max} characters.`); return s; }
      case 'bool': if (typeof v === 'boolean') return v; return /^(yes|true|on)$/i.test(v) ? true : /^(no|false|off)$/i.test(v) ? false : refuse('has to be true or false.');
      case 'int': case 'num': { const n = typeof v === 'string' && v.trim() ? Number(v) : v; if (typeof n !== 'number' || !Number.isFinite(n) || (f.t === 'int' && !Number.isInteger(n)) || n < f.min || n > f.max) refuse(`has to be a ${f.t === 'int' ? 'whole ' : ''}number from ${f.min} to ${f.max}.`); return n; }
      case 'day': return dayIn(v);
      case 'when': { const s = String(v).replace(' ', 'T').replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}):00$/, '$1'); if (realDay(s) && !f.timed) return s; if (/^.{10}T.{5}$/.test(s) && realDay(s.slice(0, 10)) && realTime(s.slice(11))) return s; return refuse(f.timed ? 'has to be YYYY-MM-DDTHH:MM.' : 'has to be YYYY-MM-DD or YYYY-MM-DDTHH:MM (local time, no time zone at the end).'); }
      case 'time': return realTime(String(v)) ? String(v) : refuse('has to be HH:MM, 00:00 to 23:59.');
      case 'colour': return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : refuse('has to be a colour like #3ec3d6.');
      case 'choice': {
        const t = v === null ? 'none' : String(v).trim().toLowerCase();
        const hit = f.opts.find(([x]) => x === v) || f.opts.find(([x, l]) => l.toLowerCase() === t || String(x).toLowerCase() === t) || (t === '' ? f.opts.find(([, l]) => l === 'None') : null);
        return hit ? hit[0] : refuse(`has to be one of: ${f.opts.map((o) => o[1]).join(', ')}.`);
      }
      case 'pick': return one(f.from(d, ctx, it, g), deep.ref(v), name);
      case 'picks': { const list = f.from(d, ctx, it, g); return [...new Set(listIn(v, f.max).map((x) => one(list, deep.ref(x), 'one')))]; }
      case 'tags': return [...new Set(listIn(typeof v === 'string' ? v.split(',') : v, 200).map((x) => T.line(str(x), 40).toLowerCase()).filter(Boolean))].slice(0, f.max);
      case 'names': return listIn(v, f.max).map((x) => T.line(str(x), 200)).filter(Boolean);
      case 'weekdays': return [...new Set(listIn(v, 7).map((x) => { const n = Number.isInteger(x) ? x : DAYS.findIndex((w) => typeof x === 'string' && x.trim().length >= 3 && w.startsWith(x.trim().toLowerCase())); return n >= 0 && n <= 6 ? n : refuse('has to be a list of weekdays, such as ["monday", "friday"].'); }))];
      case 'days': return [...new Set(listIn(v, f.max).map(dayIn))].sort();
      case 'checklist': return listIn(v, f.max).map((x) => { const o = typeof x === 'string' ? { text: x } : x && typeof x === 'object' ? x : refuse('has to be a list of { "text", "done" }.'); const text = T.line(str(o.text), 500); if (!text) refuse('has a line with no text.'); return { text, done: o.done === true }; });
      case 'swaps': { const l = listIn(v, 50).map((x) => { if (!x || typeof x !== 'object' || typeof x.find !== 'string' || !x.find.trim() || typeof x.with !== 'string') refuse('has to be a list of { "find", "with" }.'); return { find: T.block(x.find, 5000), with: T.block(x.with, 20000) }; }); if (!l.length) refuse('is empty.'); return l; }
      case 'cells': { if (!v || typeof v !== 'object' || Array.isArray(v)) refuse('has to be { "A1": "text", … }.'); const out = {}; for (const [k, x] of Object.entries(v)) { if (!/^[a-z]{1,2}[1-9]\d{0,3}$/i.test(k) || !deep.cell(k)) refuse(`has “${T.line(k, 20)}”, which is not a cell.`); if (x !== null && typeof x !== 'string' && typeof x !== 'number' && typeof x !== 'boolean') refuse(`${k} has to be text or a number.`); const s = x === null ? '' : T.block(String(x), 2000); out[k.toUpperCase()] = s; } if (!Object.keys(out).length) refuse('is empty.'); return out; }
      case 'object': { if (!v || typeof v !== 'object' || Array.isArray(v)) refuse('has to be an object.'); const out = {}; for (const [k, x] of Object.entries(v)) { if (!Object.prototype.hasOwnProperty.call(f.shape, k)) refuse(`has no “${T.line(k, 30)}”.`); out[k] = read({ ...f.shape[k], clear: false }, x, deep, k); } return out; }
      case 'setting': return readSetting(it, v);
      default: return refuse('cannot be set.');
    }
  }
  function readSetting(s, v) {
    if (s.type === 'cities') { const l = listIn(v, 12).map((x) => one(s.cities, String(x), 'city')); if (!l.length) refuse('needs at least one city.'); return [...new Set(l)]; }
    if (s.type === 'toggle') return read({ t: 'bool' }, v, {}, 'value');
    if (s.options) return read({ t: 'choice', opts: s.options }, v, {}, 'value');
    if (s.none && isNone(v)) return '';
    return read({ t: 'colour' }, v, {}, 'value');
  }

  // ----- showing an item -----
  const outOf = (f, name, it, d, ctx) => {
    if (f.only === 'write') return undefined;
    const v = f.get ? f.get(it, d, ctx) : it[name];
    if (v === undefined) return undefined;
    if (f.t === 'choice') { const o = f.opts.find(([x]) => x === v); return o ? o[1] : v == null ? undefined : String(v); }
    if (f.t === 'weekdays') return (v || []).map((n) => DAYS[n]);
    return v;
  };
  function view(name, it, d, ctx, only) {
    const k = KINDS[name], out = {};
    for (const [fn, f] of Object.entries(k.fields)) {
      if (only && !only.includes(fn)) continue;
      const v = outOf(f, fn, it, d, ctx);
      if (v !== undefined && !(Array.isArray(v) && !v.length)) out[fn] = v;
    }
    return out;
  }
  const say = (v) => {
    if (v === undefined || v === null || v === '') return 'none';
    if (v === true) return 'yes';
    if (v === false) return 'no';
    if (Array.isArray(v)) return v.length ? T.line(v.map((x) => (x && typeof x === 'object' ? `${x.done ? '☑' : '☐'} ${x.text}` : String(x))).join(', '), SHOWN_VALUE * 3) : 'none';
    if (typeof v === 'object') { const e = Object.entries(v); return T.line(e.slice(0, 40).map(([a, b]) => `${a} = ${b === '' || b == null ? '(empty)' : b}`).join(', '), SHOWN_VALUE * 5) + (e.length > 40 ? ` and ${e.length - 40} more` : ''); }
    return T.line(String(v), SHOWN_VALUE);
  };
  const clip = (t, n = SHOWN_TEXT) => { const s = T.block(t, Infinity).replace(/\n{2,}/g, '\n').trim(); return s.length > n ? `${s.slice(0, n)}… (${s.length.toLocaleString('en-GB')} characters in all)` : s; };

  // ----- the questions -----
  function describe(ctx, d, a = {}) {
    const open = Object.entries(KINDS).filter(([, k]) => mayRead(ctx, k));
    if (!a.kind) {
      return { kinds: open.map(([name, k]) => ({ kind: name, what: k.one, area: areaName(k.area), you_may: ctx.can(k.area, 'edit') ? 'read, add, change, delete' : ctx.can(k.area, 'write') ? 'read, add' : 'read', fields: Object.keys(k.fields) })),
        how: 'Ask again with one kind to see what each field may hold, including the choices of its drop-down list. Then use find_items, get_item and change_items.',
        never: 'Internet, the Vault, the lock, Gmail, passwords and tokens, privacy settings, program paths, files, and anything the person marked private cannot be read or changed from here.' };
    }
    const k = kindOf(a.kind); wantRead(ctx, k);
    const fields = {};
    for (const [fn, f] of Object.entries(k.fields)) {
      const x = { type: { long: 'text, several lines', rich: 'Markdown', pick: 'one of these, by name or id', picks: 'a list of ids', choice: 'one of these', bool: 'true or false', int: 'whole number', num: 'number', day: 'date', when: 'date, or date and time', time: 'HH:MM', colour: 'colour, #rrggbb', tags: 'list of tags', names: 'list of names', weekdays: 'list of weekdays', days: 'list of dates', swaps: 'list of { find, with }' }[f.t] || f.t };
      if (f.need) x.needed_to_add = true;
      if (f.only) x.only = { read: 'cannot be set', create: 'only when adding', write: 'only to write' }[f.only];
      if (f.clear) x.null_clears_it = true;
      if (f.max && ['text', 'long'].includes(f.t)) x.at_most = `${f.max} characters`;
      if (f.t === 'choice') x.choices = f.opts.map((o) => o[1]);
      if (f.t === 'pick') { const l = f.from(d, ctx, null, {}); x.choices = l.slice(0, CHOICES_MAX).map((c) => (c.also ? { name: c.also, id: c.id } : { name: c.name, id: c.id })); if (l.length > CHOICES_MAX) x.more_choices = l.length - CHOICES_MAX; }
      if (f.help) x.help = f.help;
      fields[fn] = x;
    }
    const may = k.fixed ? (ctx.can(k.area, 'edit') ? ['update'] : []) : [...(ctx.can(k.area, 'write') || ctx.can(k.area, 'edit') ? ['create'] : []), ...(ctx.can(k.area, 'edit') ? ['update', 'delete'] : [])];
    return { kind: a.kind, what: k.one, actions: may, fields };
  }
  function find(ctx, d, a = {}) {
    const k = kindOf(a.kind); wantRead(ctx, k);
    const q = T.line(a.query == null ? '' : str(a.query), 200).toLowerCase().split(' ').filter(Boolean);
    const inside = a.inside == null || a.inside === '' ? null : String(a.inside);
    for (const x of ['from', 'to']) if (a[x] != null && !realDay(String(a[x]))) refuse(`${x} has to be a date, YYYY-MM-DD.`);
    if ((a.from || a.to) && !k.day) refuse(`A ${k.one} has no date to look by.`);
    const hit = rowsOf(ctx, d, a.kind).filter((it) => {
      if (inside && !(k.inside && k.inside(it, d).includes(inside))) return false;
      if (a.from || a.to) { const day = (k.day(it) || '').slice(0, 10); if (!day || (a.from && day < a.from) || (a.to && day > a.to)) return false; }
      if (!q.length) return true;
      const t = `${k.label(it)} ${k.text ? k.text(it) : ''} ${it.desc ? T.words(it.desc) : it.notes || ''}`.toLowerCase();
      return q.every((w) => t.includes(w));
    });
    const limit = Math.min(FIND_MAX, Math.max(1, Number.isInteger(a.limit) ? a.limit : FIND_DEFAULT)), at = Math.max(0, Number.isInteger(a.offset) ? a.offset : 0);
    return { kind: a.kind, total: hit.length, items: hit.slice(at, at + limit).map((it) => ({ id: idOf(k, it), title: k.label(it), ...view(a.kind, it, d, ctx, k.brief) })), next_offset: at + limit < hit.length ? at + limit : undefined };
  }
  const itemOf = (ctx, d, name, id) => { const k = KINDS[name]; return rowsOf(ctx, d, name).find((it) => idOf(k, it) === id) || null; };
  const missing = (k) => refuse(`There is no ${k.one} with that id that is shared.`); // the same answer for hidden and missing
  function get(ctx, d, a = {}) {
    const k = kindOf(a.kind); wantRead(ctx, k);
    const it = itemOf(ctx, d, a.kind, String(a.id == null ? '' : a.id)) || missing(k);
    const out = { kind: a.kind, id: idOf(k, it), ...view(a.kind, it, d, ctx) };
    if (typeof out.text === 'string' && out.text.length > READ_TEXT_MAX) { out.text = out.text.slice(0, READ_TEXT_MAX); out.text_cut_short = true; }
    return out;
  }

  // ----- the changes -----
  function plan(ctx0, d, changes) {
    if (!Array.isArray(changes) || !changes.length) refuse('Give changes as a list with at least one change.');
    if (changes.length > CHANGES_MAX) refuse(`Ask for at most ${CHANGES_MAX} changes at once.`);
    const refs = new Map(), fresh = new Set(), keys = new Set(), lines = [], results = [];
    let deletes = 0, real = 0;
    const ref = (v) => { if (typeof v !== 'string' || !/^\$[\w-]{1,40}$/.test(v)) return typeof v === 'number' ? String(v) : typeof v === 'string' ? v : refuse('has to be a name or an id.'); const id = refs.get(v.slice(1)); return id || refuse(`uses ${v}, which no earlier change here made.`); };
    changes.forEach((c, i) => {
      let where = `Change ${i + 1}`;
      try {
        if (!c || typeof c !== 'object' || Array.isArray(c)) refuse('is not a change.');
        const action = Object.prototype.hasOwnProperty.call(ACTIONS, c.action) ? ACTIONS[c.action] : refuse('needs an action: create, update or delete.');
        const k = kindOf(c.kind), F = k.fields;
        where = `Change ${i + 1} (${action} ${k.one})`;
        for (const x of Object.keys(c)) if (!['action', 'kind', 'id', 'ref', 'fields'].includes(x)) refuse(`“${T.line(x, 40)}” does not belong here: put what to set in "fields".`);
        const warned = [];
        let id = action === 'create' ? '' : ref(c.id);
        const level = action === 'create' || fresh.has(`${c.kind} ${id}`) ? 'write' : 'edit';
        wantWrite(ctx0, k.area, level);
        const ctx = { ...ctx0, warn: (m) => warned.push(m), need: (area, l = level, why) => wantWrite(ctx0, area, l, why) };
        if (k.fixed && action !== 'update') refuse('Settings can only be changed.');
        for (const x of k.keys) keys.add(x);
        let it = action === 'create' ? null : itemOf(ctx, d, c.kind, id) || missing(k);
        if (action === 'delete') {
          if (c.fields !== undefined) refuse('Deleting takes no fields.');
          const title = k.label(it);
          const more = k.drop(d, it, ctx) || '';
          lines.push(`Delete ${k.one} “${T.line(title, 120)}”${more}`);
          results.push({ action, kind: c.kind, id, title });
          deletes++; real++;
          return;
        }
        // the fields, in the order the kind lists them (a list is chosen from the board named with it)
        const given = c.fields === undefined ? {} : c.fields;
        if (!given || typeof given !== 'object' || Array.isArray(given)) refuse('fields has to be an object.');
        for (const x of Object.keys(given)) {
          if (!Object.prototype.hasOwnProperty.call(F, x)) refuse(`a ${k.one} has no “${T.line(x, 40)}”. It has: ${Object.keys(F).filter((n) => F[n].only !== 'read').join(', ')}.`);
          if (F[x].only === 'read') refuse(`“${x}” cannot be set.`);
          if (F[x].only === 'create' && it) refuse(`“${x}” can only be set when adding a ${k.one}.`);
        }
        if (action === 'update' && !Object.keys(given).length) refuse('gives no fields to change.');
        const g = {};
        const deep = { d, ctx, it, g, ref, cell: (x) => !!cellOk(x) };
        for (const [n, f] of Object.entries(F)) {
          if (given[n] === undefined) { if (!it && f.need) refuse(`needs “${n}”.`); continue; }
          try { g[n] = read(f, given[n], deep, n.replace(/_/g, ' ')); } catch (e) { refuse(`“${n}” ${e.message}`); }
        }
        const names = Object.keys(g);
        const before = it ? view(c.kind, it, d, ctx, names) : {}, was = it && JSON.stringify(k.names ? it : k.fixed ? d.settings[it.key] : it, (x, v) => (SETTLED.has(x) ? undefined : v));
        const oldTitle = it ? k.label(it) : '';
        if (k.write) it = k.write(d, it, g);
        else {
          if (!it) it = k.make(d, g, ctx);
          const put = (late) => { for (const n of Object.keys(F)) if (n in g && F[n].set && !!F[n].late === late) { try { F[n].set(it, g[n], d, ctx); } catch (e) { refuse(`“${n}”: ${e.message}`); } } };
          put(false);
          if (k.apply) k.apply(it, g, d, ctx);
          put(true);
        }
        id = idOf(k, it);
        if (action === 'create') { fresh.add(`${c.kind} ${id}`); if (c.ref !== undefined) { if (typeof c.ref !== 'string' || !/^[\w-]{1,40}$/.test(c.ref) || refs.has(c.ref)) refuse('ref has to be a short word used once.'); refs.set(c.ref, id); } }
        const same = action === 'update' && JSON.stringify(k.names ? it : k.fixed ? d.settings[it.key] : it, (x, v) => (SETTLED.has(x) ? undefined : v)) === was && !names.some((n) => ['board', 'position', 'project', 'bookcase'].includes(n));
        const after = view(c.kind, it, d, ctx, names), title = k.label(it);
        const text = names.filter((n) => ['rich', 'swaps', 'long'].includes(F[n].t) || (F[n].only === 'write'));
        const plain = names.filter((n) => !text.includes(n) && !(action === 'create' && ['title', 'name', 'text', 'front', 'label'].includes(n) && say(after[n]) === T.line(title, SHOWN_VALUE)));
        // ids mean nothing to the person (and new ones differ each time): show the names
        const named = (n, v) => { if (F[n].t !== 'picks' || !Array.isArray(v)) return v; const l = F[n].from(d, ctx, it, g); return v.map((x) => (l.find((o) => o.id === x) || { name: 'something deleted' }).name); };
        const told = plain.map((n) => { const a = say(named(n, before[n])), b = F[n].only === 'create' && after[n] === undefined ? say(named(n, g[n])) : F[n].t === 'cells' ? say(g[n]) : say(named(n, after[n])); return action === 'create' ? `${n.replace(/_/g, ' ')}: ${b}` : F[n].t === 'cells' ? `cells: ${b}` : a === b ? '' : `${n.replace(/_/g, ' ')}: ${a} → ${b}`; }).filter(Boolean);
        for (const n of text) {
          if (F[n].t === 'swaps') for (const s of g[n]) told.push(`“${clip(s.find, 200)}” → “${clip(s.with, 200)}”`);
          else if (n === 'append_text' || n === 'mark_done') told.push(`adds: ${n === 'mark_done' ? say(g[n]) : clip(g[n])}`);
          else if (action === 'create') told.push(`${n}: ${clip(g[n] || '') || 'none'}`);
          else if (String(before[n] || '') !== String(after[n] || '')) told.push(`${n} replaced (it had ${String(before[n] || '').length.toLocaleString('en-GB')} characters): ${clip(g[n] || '') || 'nothing'}`);
        }
        for (const w of warned) told.push(`⚠ ${w}`);
        if (same || (action === 'update' && !told.length)) results.push({ action, kind: c.kind, id, title, unchanged: true });
        else {
          real++;
          lines.push(`${VERB[action]} ${k.one} “${T.line(action === 'create' ? title : oldTitle, 120)}”${told.length ? `\n${told.map((t) => `   ${t.replace(/\n/g, '\n   ')}`).join('\n')}` : ''}`);
          results.push({ action, kind: c.kind, id, title });
        }
      } catch (e) { const err = new Error(`${where} ${/^(is|needs|gives|“)/.test(e.message) ? '' : ': '}${e.message} Nothing was changed.`.replace(' : ', ': ')); throw err; }
    });
    return { lines, results, deletes, real, keys: [...keys] };
  }
  const cellOk = node ? require('./sheet.js').parseRef : (x) => root.Sheet.parseRef(x);

  const api = { describe, find, get, plan, CHANGES_MAX };
  if (node) module.exports = api;
  else root.Assist = api;
})(typeof window !== 'undefined' ? window : globalThis);
