// A sheet's cells and a chosen test to a result people can read: a sentence, tables and notes.
// Pure, like stats.js (which does the arithmetic) and plot.js (which says what a group is).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Sheet = node ? require('./sheet.js') : root.Sheet, Stats = node ? require('./stats.js') : root.Stats, Plot = node ? require('./plot.js') : root.Plot;

  // needs: which extra choices the panel shows for it
  const TESTS = [
    ['Start here', [['auto', 'Suggest a test', []], ['describe', 'Summary numbers', []], ['normal', 'Is it a normal curve? (Shapiro–Wilk)', []], ['outliers', 'Outliers (Grubbs)', []]]],
    ['Two groups', [['welch', 't test (Welch)', ['ab']], ['student', 't test (equal spread)', ['ab']], ['paired', 'Paired t test', ['ab']], ['one', 'One group against a number', ['a', 'mu']], ['mw', 'Mann–Whitney U', ['ab']], ['signed', 'Wilcoxon signed rank (paired)', ['ab']], ['ks', 'Kolmogorov–Smirnov', ['ab']], ['fvar', 'F test of spread', ['ab']]]],
    ['Several groups', [['anova', 'One-way ANOVA', ['post', 'ctl']], ['welchA', 'Welch ANOVA', ['ctl']], ['kruskal', 'Kruskal–Wallis', ['ctl']], ['twoway', 'Two-way ANOVA', []], ['rm', 'Repeated measures ANOVA', ['ctl']], ['friedman', 'Friedman', []], ['levene', 'Equal spread? (Levene, Bartlett)', []]]],
    ['Counts', [['fisher', 'Fisher’s exact test', []], ['chi', 'Chi-square: are they linked?', []], ['gof', 'Chi-square: does it fit?', []], ['mcnemar', 'McNemar (before and after)', []], ['binom', 'Binomial: a share against a number', ['share']]]],
    ['Do they go together?', [['pearson', 'Correlation (Pearson)', []], ['spearman', 'Correlation (Spearman)', []], ['kendall', 'Correlation (Kendall)', []], ['regress', 'Linear regression', ['y']], ['curve', 'Fit a curve', ['model']]]],
    ['Biology', [['growth', 'Growth curve numbers', ['win']], ['ec50', 'EC50 / IC50', []], ['survival', 'Survival (log-rank)', []], ['pca', 'Principal components', []]]],
    ['Planning', [['power', 'How many samples do I need?', ['d', 'target', 'kind']]]],
  ];
  const TEST = new Map(TESTS.flatMap(([, l]) => l.map(([id, name, needs]) => [id, { id, name, needs }])));
  const POST_ANOVA = ['tukey', 'dunnett', 'holm', 'bonferroni', 'bh', 'none'];
  const ALPHA = 0.05;

  function clean(o) {
    const s = o && typeof o === 'object' ? o : {}, out = { test: TEST.has(s.test) ? s.test : 'auto' };
    if (Sheet.parseRef(s.from || '') && Sheet.parseRef(s.to || '')) { out.from = s.from; out.to = s.to; }
    for (const k of ['a', 'b', 'ctl', 'y']) if (typeof s[k] === 'string' && s[k]) out[k] = s[k].slice(0, 60);
    for (const [k, lo, hi] of [['mu', -1e15, 1e15], ['share', 0.0001, 0.9999], ['win', 3, 50], ['d', 0.01, 20], ['target', 0.1, 0.999]]) if (Stats.isNum(s[k]) && s[k] >= lo && s[k] <= hi) out[k] = s[k];
    if (POST_ANOVA.includes(s.post)) out.post = s.post;
    if (Object.hasOwn(Stats.MODELS, String(s.model))) out.model = s.model;
    if (s.kind === 'paired') out.kind = 'paired';
    if (s.by === 'rows') out.by = 'rows';
    return out;
  }

  // ---------- numbers in words ----------
  const n3 = (v, d = 4) => (!Stats.isNum(v) ? (v === Infinity ? '∞' : '–') : Plot.show(Number(v.toPrecision(d))));
  const pv = (p) => (!Stats.isNum(p) ? '–' : p < 0.0001 ? '< 0.0001' : String(Number(p.toPrecision(p < 0.001 ? 2 : 3))));
  const span = (lo, hi) => (Stats.isNum(lo) || Stats.isNum(hi) ? `${n3(lo)} to ${n3(hi)}` : '–');
  const NOT = 'That does not show that they are the same: with few values, only large differences are found.';
  const sizeWord = (d) => { const a = Math.abs(d); return a < 0.2 ? 'very small' : a < 0.5 ? 'small' : a < 0.8 ? 'medium' : 'large'; };
  const P = (name, stat, df, p) => `${name}: ${stat}${df ? `, ${df}` : ''}, ${Stats.showP(p)}`;

  /* { title, lead, tables: [{ name, head, rows }], notes, graph? }. graph: settings that show the same on a graph.
     Throws Stats.StatsError with a sentence for the person when it cannot be done. */
  function run(raw, values) {
    const o = clean(raw), T = TEST.get(o.test), notes = [], tables = [], out = (lead, more = {}) => ({ test: o.test, title: T.name, lead: lead.charAt(0).toUpperCase() + lead.slice(1), tables, notes, ...more });
    const fail = (t) => { throw new Stats.StatsError(t); };
    if (o.test === 'power') return power();
    const cells = Plot.cellsOf(o, values); if (!cells) fail('Type some numbers first.');
    const base = { from: cells[0], to: cells[1], ...(o.by ? { by: o.by } : {}) };
    const groups = () => { const g = Plot.readGroups({ ...base, type: 'means' }, values); if (!g || !g.panels.length) fail('There are no numbers in the chosen cells.'); if (g.skipped) notes.push(`${g.skipped} is not a group, so it is left out.`); for (const p of g.panels) p.groups = p.groups.map((r) => ({ ...r, v: Stats.clean(r.raw) })).filter((r) => r.v.length); return g; };
    const lost = (g) => { const k = Stats.sum(g.panels.flatMap((p) => p.groups.map((r) => r.raw.filter((v) => typeof v === 'string').length))); if (k) notes.push(`${k} ${k === 1 ? 'cell holds' : 'cells hold'} words instead of a number and ${k === 1 ? 'is' : 'are'} left out.`); };
    const cols = () => { const t = Sheet.columns(values, cells[0], cells[1], { by: o.by || 'cols' }); if (!t || !t.cols.some((c) => c.numbers)) fail('There are no numbers in the chosen cells.'); return t; };
    // counts: a table with names in the first column when those are words
    const countTable = () => { const t = cols(), w = t.cols[0].words > t.cols[0].numbers, use = t.cols.slice(w ? 1 : 0).filter((c) => c.numbers); return { rows: use[0].raw.map((_, i) => use.map((c) => c.raw[i])).filter((r) => r.some((v) => v !== null)), names: w ? t.cols[0].raw.map(String) : null, heads: use.map((c) => c.name) }; };
    const pick = (p, key, i) => p.groups.find((r) => r.name === o[key]) || p.groups[i];

    switch (o.test) {
      case 'auto': return suggest();
      case 'describe': {
        const g = groups(); lost(g);
        for (const p of g.panels) tables.push({ name: p.name, head: ['Group', 'n', 'Mean', 'SD', 'SEM', '95% CI of the mean', 'Median', 'Quartiles', 'Lowest', 'Highest', 'CV %'], rows: p.groups.map((r) => { const d = Stats.describe(r.raw); return [r.name, String(d.n), n3(d.mean), n3(d.sd), n3(d.sem), span(d.ciLow, d.ciHigh), n3(d.median), span(d.q1, d.q3), n3(d.min), n3(d.max), n3(d.cv, 3)]; }) });
        return out(`${g.panels[0].groups.length} ${g.panels[0].groups.length === 1 ? 'group' : 'groups'}${g.panels.length > 1 ? ` in ${g.panels.length} measurements` : ''}.`);
      }
      case 'normal': {
        const g = groups(); lost(g); let odd = 0, all = 0;
        for (const p of g.panels) tables.push({ name: p.name, head: ['Group', 'n', 'W', 'p', 'Verdict'], rows: p.groups.map((r) => { try { const s = Stats.shapiro(r.v); all++; if (s.p < ALPHA) odd++; return [r.name, String(s.n), n3(s.stat), pv(s.p), s.p < ALPHA ? 'Not like a normal curve' : 'Nothing against it']; } catch (e) { return [r.name, String(r.v.length), '–', '–', e.message]; } }) });
        notes.push('With very few values this test finds almost nothing, and with very many it finds differences too small to matter. The Q–Q graph shows it better.');
        return out(!all ? 'No group could be tested.' : odd ? `${odd} of ${all} groups do not look like a normal curve.` : 'No group speaks against a normal curve.', { graph: { type: 'qq', panels: true } });
      }
      case 'outliers': {
        const g = groups(); lost(g); let hit = 0;
        for (const p of g.panels) tables.push({ name: p.name, head: ['Group', 'n', 'Furthest value', 'G', 'p', 'Outside the box plot’s whiskers'], rows: p.groups.map((r) => { try { const s = Stats.grubbs(r.v), [a, b] = Stats.tukeyFence(r.v), far = r.v.filter((v) => v < a || v > b); if (s.p < ALPHA) hit++; return [r.name, String(s.n), n3(s.value), n3(s.stat), pv(s.p), far.length ? far.slice(0, 6).map((v) => n3(v)).join(', ') : 'none']; } catch (e) { return [r.name, String(r.v.length), '–', '–', '–', e.message]; } }) });
        notes.push('An outlier is not a mistake by itself. Leave a value out only for a reason you can write down, and say so in your report.');
        return out(hit ? `${hit} ${hit === 1 ? 'group has' : 'groups have'} a value further out than chance explains.` : 'No value is further out than chance explains.', { graph: { type: 'box' } });
      }
      case 'welch': case 'student': case 'paired': case 'mw': case 'signed': case 'ks': case 'fvar': {
        const g = groups(); lost(g); const rows = [], leads = [];
        for (const p of g.panels) {
          if (p.groups.length < 2) fail('This needs two groups with numbers.');
          const a = pick(p, 'a', 0), b = [pick(p, 'b', 1), ...p.groups].find((r) => r !== a), at = p.name ? `${p.name}: ` : '';
          if (['welch', 'student', 'paired'].includes(o.test)) {
            const r = Stats.tTest(o.test === 'paired' ? a.raw : a.v, o.test === 'paired' ? b.raw : b.v, { kind: o.test });
            rows.push([...(p.name ? [p.name] : []), `${a.name} − ${b.name}`, r.n.join(' and '), n3(r.estimate), span(...r.ci), n3(r.stat), n3(r.df, 3), pv(r.p), n3(r.d, 3)]);
            leads.push(`${at}${a.name} ${r.p < ALPHA ? `is ${r.estimate > 0 ? 'higher' : 'lower'} than ${b.name} by ${n3(Math.abs(r.estimate), 3)}` : `and ${b.name} do not clearly differ`} (${T.name}, t(${n3(r.df, 3)}) = ${n3(r.stat, 3)}, ${Stats.showP(r.p)}).${r.p < ALPHA ? ` The effect is ${sizeWord(r.d)} (d = ${n3(Math.abs(r.d), 2)}).` : ` ${NOT}`}`);
          } else if (o.test === 'mw' || o.test === 'signed') {
            const r = o.test === 'mw' ? Stats.mannWhitney(a.v, b.v) : Stats.wilcoxonSigned(a.raw, b.raw), ma = Stats.median(a.v), mb = Stats.median(b.v);
            rows.push([...(p.name ? [p.name] : []), `${a.name}, ${b.name}`, r.n.join(' and '), `${n3(ma)} and ${n3(mb)}`, n3(r.stat), pv(r.p), r.exact ? 'exact' : 'normal curve']);
            leads.push(`${at}${a.name} and ${b.name} ${r.p < ALPHA ? 'differ' : 'do not clearly differ'} (${T.name}, ${o.test === 'mw' ? 'U' : 'V'} = ${n3(r.stat)}, ${Stats.showP(r.p)}).${r.p < ALPHA ? '' : ` ${NOT}`}`);
            if (!r.exact) notes.push(`${at}some values are equal or there are many, so p comes from the normal curve.`);
          } else { const r = o.test === 'ks' ? Stats.ksTwo(a.v, b.v) : Stats.fVariances(a.v, b.v); rows.push([...(p.name ? [p.name] : []), `${a.name}, ${b.name}`, n3(r.stat), pv(r.p)]); leads.push(`${at}the ${o.test === 'ks' ? 'values' : 'spreads'} of ${a.name} and ${b.name} ${r.p < ALPHA ? 'differ' : 'do not clearly differ'} (${Stats.showP(r.p)}).`); }
        }
        const lead0 = g.panels.length > 1 ? ['Measurement'] : [];
        tables.push({ name: '', head: [...lead0, ...({ mw: ['Groups', 'n', 'Medians', 'U', 'p', 'How'], signed: ['Groups', 'Pairs', 'Medians', 'V', 'p', 'How'], ks: ['Groups', 'D', 'p'], fvar: ['Groups', 'F', 'p'] }[o.test] || ['Difference', 'n', 'Mean difference', '95% CI', 't', 'df', 'p', 'Cohen’s d'])], rows });
        if (g.panels.some((p) => p.groups.length > 2)) notes.push('There are more than two groups. Testing pair after pair finds differences by chance; one test for several groups is safer.');
        notes.push({ welch: 'Assumes: the values are independent, and roughly a normal curve in each group. Does not need equal spread.', student: 'Assumes: independent values, roughly normal, with the same spread in both groups. Welch’s test does not need the last one.', paired: 'Compares row by row: each row has to be the same subject. The differences should be roughly normal.', mw: 'Compares ranks, so it needs no normal curve. It compares medians only when both groups have the same shape.', signed: 'Compares row by row, by rank: each row has to be the same subject.', ks: 'Finds any kind of difference: in height, spread or shape.', fvar: 'Very sensitive to values that are not a normal curve. Levene’s test is safer.' }[o.test]);
        return out(leads.join(' '), { graph: { type: o.test === 'paired' || o.test === 'signed' ? 'paired' : 'means', ...(o.test === 'mw' ? { sig: 'mw' } : ['welch', 'student'].includes(o.test) ? { sig: o.test === 'welch' ? 'welch' : 'holm' } : {}) } });
      }
      case 'one': {
        const g = groups(); lost(g); const mu = o.mu || 0, rows = [], leads = [];
        for (const p of g.panels) for (const a of o.a ? [pick(p, 'a', 0)] : p.groups) { const r = Stats.tTest(a.v, null, { kind: 'one', mu }); rows.push([p.name ? `${p.name}: ${a.name}` : a.name, String(r.n[0]), n3(r.estimate), span(...r.ci), n3(r.stat), String(r.df), pv(r.p)]); leads.push(`${a.name} ${r.p < ALPHA ? `is ${r.estimate > mu ? 'above' : 'below'}` : 'is not clearly different from'} ${n3(mu)} (${Stats.showP(r.p)}).`); }
        tables.push({ name: '', head: ['Group', 'n', 'Mean', '95% CI', 't', 'df', 'p'], rows }); if (rows.length > 1) notes.push('Each group is tested by itself; p is not adjusted for their number.');
        return out(leads.join(' '), { graph: { type: 'dots', err: 'ci95', ...(mu ? { ref: mu } : {}) } });
      }
      case 'anova': case 'welchA': case 'kruskal': case 'rm': {
        const g = groups(); lost(g); const rows = [], leads = [], post = { anova: o.post || 'tukey', welchA: 'games', kruskal: 'dunn', rm: 'paired' }[o.test], pairRows = [];
        for (const p of g.panels) {
          const v = p.groups.map((r) => (o.test === 'rm' ? r.raw : r.v)), at = p.name ? `${p.name}: ` : '', r = { anova: Stats.anova, welchA: Stats.welchAnova, kruskal: Stats.kruskal, rm: Stats.repeated }[o.test](v);
          const stat = o.test === 'kruskal' ? `H(${r.df}) = ${n3(r.stat, 3)}` : `F(${r.df[0]}, ${n3(r.df[1], 3)}) = ${n3(r.stat, 3)}`, p1 = o.test === 'rm' ? r.pGG : r.p;
          rows.push([...(g.panels.length > 1 ? [p.name] : []), String(p.groups.length), n3(r.stat), Array.isArray(r.df) ? `${r.df[0]}, ${n3(r.df[1], 3)}` : String(r.df), pv(p1), o.test === 'welchA' ? '–' : n3(o.test === 'kruskal' ? r.epsilon2 : r.eta2, 3)]);
          let found = [];
          if (p.groups.length > 1) {
            const c = o.ctl ? p.groups.findIndex((q) => q.name === o.ctl) : -1, list = Stats.posthoc(v, post, { control: c >= 0 ? c : null }); found = list.filter((q) => q.p < ALPHA);
            for (const q of list) pairRows.push([...(g.panels.length > 1 ? [p.name] : []), `${p.groups[q.b].name} − ${p.groups[q.a].name}`, n3(q.diff), q.lo === undefined ? '–' : span(q.lo, q.hi), pv(q.p), Stats.stars(q.p)]);
          }
          leads.push(`${at}${p1 < ALPHA ? 'at least one group differs from the others' : 'no clear difference between the groups'} (${T.name}, ${stat}, ${Stats.showP(p1)}).${p1 < ALPHA ? (found.length ? ` ${found.length <= 4 ? found.map((q) => `${p.groups[q.b].name} is ${q.diff > 0 ? 'higher' : 'lower'} than ${p.groups[q.a].name}`).join('; ') : `${found.length} pairs differ`}.` : ' No single pair stands out.') : ` ${NOT}`}`);
          if (o.test === 'anova') { try { const l = Stats.levene(v); if (l.p < ALPHA) notes.push(`${at}the spread is not the same in every group (Levene ${Stats.showP(l.p)}). Welch’s ANOVA does not need that.`); } catch { /* too few values to say */ } }
          if (o.test === 'rm') notes.push(`${at}p is corrected for unequal spread of the differences (Greenhouse–Geisser, ε = ${n3(r.eps, 3)}). ${r.n} complete rows.`);
        }
        const first = g.panels.length > 1 ? ['Measurement'] : [];
        tables.push({ name: T.name, head: [...first, 'Groups', o.test === 'kruskal' ? 'H' : 'F', 'df', 'p', o.test === 'kruskal' ? 'ε²' : 'η²'], rows }); if (pairRows.length) tables.push({ name: `Which groups differ: ${Stats.POST[post]}`, head: [...first, 'Pair', 'Difference of means', '95% CI', 'p (adjusted)', ''], rows: pairRows });
        if (g.panels.length > 1) notes.push(`${g.panels.length} measurements are tested one by one; p is not adjusted for their number.`);
        notes.push({ anova: 'Assumes: independent values, roughly a normal curve in each group, with the same spread.', welchA: 'Assumes: independent, roughly normal values. Does not need the same spread.', kruskal: 'Compares ranks, so it needs no normal curve.', rm: 'Each row has to be the same subject, measured once in every column.' }[o.test]);
        return out(leads.join(' '), { graph: { type: o.test === 'rm' ? 'paired' : 'means', sig: post, over: true, ...(o.ctl ? { ctl: o.ctl } : {}) } });
      }
      case 'friedman': { const g = groups(), r = Stats.friedman(g.panels[0].groups.map((q) => q.raw)); tables.push({ name: '', head: ['Rows', 'Q', 'df', 'p', 'Kendall’s W'], rows: [[String(r.n), n3(r.stat), String(r.df), pv(r.p), n3(r.w, 3)]] }); notes.push('Compares ranks within each row, so each row has to be the same subject.'); return out(`${r.p < ALPHA ? 'At least one column differs from the others' : 'No clear difference between the columns'} (Friedman, Q(${r.df}) = ${n3(r.stat, 3)}, ${Stats.showP(r.p)}).${r.p < ALPHA ? '' : ` ${NOT}`}`, { graph: { type: 'paired' } }); }
      case 'levene': { const g = groups(); lost(g); const rows = g.panels.map((p) => { const l = Stats.levene(p.groups.map((r) => r.v)), b = Stats.bartlett(p.groups.map((r) => r.v)); return [p.name || 'All groups', n3(l.stat), pv(l.p), n3(b.stat), pv(b.p), l.p < ALPHA]; }); tables.push({ name: '', head: ['', 'Levene F', 'p', 'Bartlett K²', 'p'], rows: rows.map((r) => r.slice(0, 5)) }); notes.push('Levene’s test uses the medians (Brown–Forsythe) and copes with values that are not a normal curve; Bartlett’s does not.'); return out(rows.some((r) => r[5]) ? 'The spread is not the same in every group.' : 'Nothing speaks against the same spread in every group.', { graph: { type: 'box' } }); }
      case 'twoway': {
        const t = cols(), num = t.cols.filter((c) => c.numbers > c.words), fac = t.cols.filter((c) => c.words >= c.numbers && c.words); let A, B, y, unit;
        if (fac.length >= 2 && num.length) { [A, B] = fac; y = num[0].raw; unit = num[0].name; A = { name: A.name, v: A.raw }; B = { name: B.name, v: B.raw }; if (num.length > 1) notes.push(`Only ${unit} is tested.`); } else if (fac.length === 1 && num.length >= 2) { // rows hold one factor, columns the other (with replicate columns)
          const fam = Plot.families(num.map((c) => c.name)); A = { name: fac[0].name, v: [] }; B = { name: 'Column', v: [] }; y = []; unit = 'the values'; fam.forEach((f) => f.cols.forEach((k) => num[k].raw.forEach((v, i) => { y.push(v); A.v.push(fac[0].raw[i]); B.v.push(f.name); })));
        } else fail('Two-way ANOVA needs two factors. Either two columns of words and one of numbers, or words in the first column and a group in each further column.');
        const r = Stats.twoWay(y, A.v, B.v), names = [A.name, B.name, `${A.name} × ${B.name}`], hit = r.rows.map((q, i) => [names[i], q]).filter(([, q]) => q.p < ALPHA);
        tables.push({ name: '', head: ['Effect', 'Sum of squares', 'df', 'F', 'p', 'Partial η²'], rows: [...r.rows.map((q, i) => [names[i], n3(q.ss), String(q.df), n3(q.stat), pv(q.p), n3(q.eta2, 3)]), ['Left over', n3(r.error.ss), String(r.error.df), '', '', '']] });
        if (r.rows.length < 3) notes.push('There is one value for each combination, so whether the two act together (the interaction) cannot be tested.'); else if (r.rows[2].p < ALPHA) notes.push('The two act together: the effect of one depends on the other, so read them together and not one by one.');
        notes.push('Type II sums of squares. Assumes: independent values, roughly normal, with the same spread.');
        return out(hit.length ? `${hit.map(([k]) => k).join(' and ')} ${hit.length > 1 ? 'have' : 'has'} an effect on ${unit} (${hit.map(([, q]) => Stats.showP(q.p)).join(', ')}).` : `No clear effect on ${unit}. ${NOT}`, { graph: { type: 'bar' } });
      }
      case 'fisher': case 'chi': {
        const t = countTable(), f = o.test === 'fisher' ? Stats.fisher(t.rows) : null, c = Stats.chiSquare(t.rows), r = f || c, two = f && f.or !== undefined;
        if (f) tables.push({ name: '', head: ['n', 'p', ...(two ? ['Odds ratio', '95% CI'] : []), 'How'], rows: [[String(f.n), pv(f.p), ...(two ? [n3(f.or), span(...f.ci)] : []), f.exact ? 'exact' : `${f.simulated.toLocaleString('en-GB')} random tables`]] });
        else { tables.push({ name: '', head: ['n', 'χ²', 'df', 'p', 'Cramér’s V'], rows: [[String(c.n), n3(c.stat), String(c.df), pv(c.p), n3(c.v, 3)]] }); tables.push({ name: 'Expected if there were no link', head: t.heads, rows: c.expected.map((q) => q.map((v) => n3(v, 3))) }); if (c.yates) notes.push('With Yates’ correction, as R does for two by two.'); }
        if (!f && c.small) notes.push(`${c.small} expected ${c.small === 1 ? 'count is' : 'counts are'} below 5, where chi-square is unreliable. Use Fisher’s exact test.`);
        notes.push('For counts of separate things: each one is counted once, in one cell.');
        return out(`${r.p < ALPHA ? 'Rows and columns are linked' : 'No clear link between rows and columns'} (${f ? 'Fisher’s exact test' : `χ²(${c.df}) = ${n3(c.stat, 3)}`}, ${Stats.showP(r.p)}).${two && r.p < ALPHA && Stats.isNum(f.or) ? ` Odds ratio ${n3(f.or, 3)}.` : ''}`, { graph: { type: 'share', nums: true } });
      }
      case 'gof': { const t = countTable(), one = t.heads.length < 2, r = Stats.goodness(t.rows.map((q) => q[0]), one ? null : t.rows.map((q) => q[1])); tables.push({ name: '', head: ['', 'Counted', 'Expected'], rows: t.rows.map((q, i) => [t.names ? t.names[i] : String(i + 1), n3(q[0]), n3(r.expected[i])]) }); if (r.small) notes.push(`${r.small} expected ${r.small === 1 ? 'count is' : 'counts are'} below 5, so p is rough.`); notes.push(one ? 'Compared with equal shares. A second column can hold the expected shares, such as 9, 3, 3, 1.' : 'The second column holds the expected shares.'); return out(`The counts ${r.p < ALPHA ? 'do not fit' : 'fit'} what was expected (χ²(${r.df}) = ${n3(r.stat, 3)}, ${Stats.showP(r.p)}).`, { graph: { type: 'bar' } }); }
      case 'mcnemar': { const t = countTable(), r = Stats.mcnemar(t.rows); tables.push({ name: '', head: ['n', 'χ²', 'df', 'p', 'p (exact)'], rows: [[String(r.n), n3(r.stat), '1', pv(r.p), pv(r.exactP)]] }); notes.push('Two by two: before in the rows, after in the columns, of the same subjects.'); return out(`${r.exactP < ALPHA ? 'More changed one way than the other' : 'No clear change'} (${P('McNemar', `χ² = ${n3(r.stat, 3)}`, '', r.p)}).`); }
      case 'binom': { const t = cols(), v = t.cols.flatMap((c) => c.raw.filter(Stats.isNum)), p0 = o.share || 0.5; if (v.length < 2) fail('This needs two numbers: how many, and out of how many.'); const [x, n] = v[0] <= v[1] ? v : [v[1], v[0]], r = Stats.binomial(x, n, p0); tables.push({ name: '', head: ['Share', '95% CI', 'Against', 'p'], rows: [[`${n3(100 * r.estimate, 3)}%`, `${n3(100 * r.ci[0], 3)}% to ${n3(100 * r.ci[1], 3)}%`, `${n3(100 * p0, 3)}%`, pv(r.p)]] }); return out(`${x} of ${n} is ${n3(100 * r.estimate, 3)}%, ${r.p < ALPHA ? 'different from' : 'not clearly different from'} ${n3(100 * p0, 3)}% (${Stats.showP(r.p)}).`); }
      case 'pearson': case 'spearman': case 'kendall': {
        const c = cols().cols.filter((k) => k.numbers > k.words), rows = [], sym = { pearson: 'r', spearman: 'ρ', kendall: 'τ' }[o.test]; if (c.length < 2) fail('This needs at least two columns of numbers.');
        for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { const r = Stats[o.test](c[i].raw, c[j].raw); rows.push({ a: c[i].name, b: c[j].name, r }); }
        tables.push({ name: '', head: ['Columns', 'n', sym, ...(o.test === 'pearson' ? ['95% CI', 'r²'] : []), 'p'], rows: rows.map(({ a, b, r }) => [`${a}, ${b}`, String(r.n), n3(r.r, 3), ...(o.test === 'pearson' ? [span(...r.ci), n3(r.r ** 2, 3)] : []), pv(r.p)]) });
        if (rows.length > 1) notes.push('p is not adjusted for the number of pairs.'); notes.push(`${o.test === 'pearson' ? 'Measures how close the points lie to a straight line.' : 'Measures whether one rises when the other does, in a straight line or not.'} Going together does not show that one causes the other.`);
        const [q] = rows, near = Math.abs(q.r.r) > 0.7 ? 'strongly' : Math.abs(q.r.r) > 0.4 ? 'clearly' : 'weakly';
        return out(rows.length > 1 ? `${rows.filter((x) => x.r.p < ALPHA).length} of ${rows.length} pairs go together.` : q.r.p < ALPHA ? `${q.a} and ${q.b} go together ${near}: when one is higher, the other tends to be ${q.r.r > 0 ? 'higher' : 'lower'} (${sym} = ${n3(q.r.r, 3)}, ${Stats.showP(q.r.p)}).` : `No clear link between ${q.a} and ${q.b} (${sym} = ${n3(q.r.r, 3)}, ${Stats.showP(q.r.p)}).`, { graph: rows.length > 1 ? { type: 'corr' } : { type: 'scatter', fit: 'linear', band: true } });
      }
      case 'regress': {
        const c = cols().cols.filter((k) => k.numbers > k.words); if (c.length < 2) fail('This needs at least two columns of numbers: what might explain, and what is explained.');
        const y = c.find((k) => k.name === o.y) || c[c.length - 1], xs = c.filter((k) => k !== y), r = Stats.regression(xs.map((k) => k.raw), y.raw, { names: xs.map((k) => k.name) });
        tables.push({ name: `${y.name}, explained by ${xs.map((k) => k.name).join(', ')}`, head: ['', 'Value', 'Standard error', '95% CI', 't', 'p'], rows: r.coef.map((q) => [q.name, n3(q.value), n3(q.se), span(q.lo, q.hi), n3(q.t, 3), pv(q.p)]) }); tables.push({ name: 'The whole model', head: ['Rows', 'R²', 'Adjusted R²', 'F', 'df', 'p', 'Typical miss'], rows: [[String(r.n), n3(r.r2, 3), n3(r.adjR2, 3), n3(r.stat), r.df.join(', '), pv(r.p), n3(r.s, 3)]] });
        if (r.dropped) notes.push(`${r.dropped} ${r.dropped === 1 ? 'row is' : 'rows are'} not complete and left out.`);
        try { const w = Stats.shapiro(r.residuals); if (w.p < ALPHA) notes.push(`What is left over is not a normal curve (Shapiro–Wilk ${Stats.showP(w.p)}), so p and the intervals are rough.`); } catch { /* too few to say */ }
        notes.push('Assumes a straight-line link and the same scatter everywhere. Look at the graph.');
        const s = r.coef[1]; return out(xs.length === 1 ? `${y.name} ${s.p < ALPHA ? `${s.value > 0 ? 'rises' : 'falls'} by ${n3(Math.abs(s.value), 3)} for each 1 of ${xs[0].name}` : `does not clearly change with ${xs[0].name}`} (${Stats.showP(s.p)}). The line explains ${n3(100 * r.r2, 3)}% of the variation.` : `Together they explain ${n3(100 * r.r2, 3)}% of the variation in ${y.name} (${Stats.showP(r.p)}).`, { graph: { type: 'scatter', fit: 'linear', band: true, eq: true } });
      }
      case 'curve': case 'ec50': {
        const model = o.test === 'ec50' ? 'dose' : o.model || 'growth', d = Plot.readXY({ ...base, type: o.test === 'ec50' ? 'dose' : 'line' }, values); if (!d || !d.xs) fail('This needs numbers in the first column, such as time or dose.');
        const rows = []; let last = null;
        for (const g of d.groups) { const x = [], y = []; g.reps.forEach((q) => q.forEach((v, i) => { x.push(d.xs[i]); y.push(v); })); try { const f = Stats.curve(model, x, y); last = f; rows.push([g.name, ...f.coef.map((c) => (Stats.isNum(c.se) ? `${n3(c.value)} (${span(c.lo, c.hi)})` : n3(c.value))), n3(f.r2, 4), String(f.n)]); if (!f.certain || f.coef.some((c) => Math.abs(c.se) > 5 * Math.abs(c.value))) notes.push(`${g.name}: the numbers do not pin the curve down, for example because it never levels off. Do not rely on these values.`); } catch (e) { rows.push([g.name, ...Stats.MODELS[model].pars.map(() => '–'), '–', String(y.filter(Stats.isNum).length)]); notes.push(`${g.name}: ${e.message}`); } }
        if (!last) fail(notes[notes.length - 1]);
        tables.push({ name: `${last.name}: ${last.text}`, head: ['', ...last.coef.map((c) => (o.test === 'ec50' && c.name === 'EC50' ? 'EC50 / IC50' : c.name)), 'R²', 'Points'], rows }); notes.push('In brackets: the 95% confidence interval.');
        const at = rows.filter((r) => r[1] !== '–'); return out(o.test === 'ec50' ? at.map((r) => `${r[0]}: half of the effect at ${r[3].split(' (')[0]}.`).join(' ') : `${last.name} fitted to ${at.length} of ${rows.length} ${rows.length === 1 ? 'curve' : 'curves'}.`, { graph: { type: o.test === 'ec50' ? 'dose' : 'line', fit: model, band: true } });
      }
      case 'growth': {
        const d = Plot.readXY({ ...base, type: 'line', x: 'first', rep: 'sep' }, values); if (!d || !d.xs) fail('This needs time in the first column and a column of readings for each well.');
        const fam = Plot.families(d.series.map((s) => s.name)), win = Math.round(o.win || 5), wells = [];
        for (const f of fam) for (const k of f.cols) { try { wells.push({ group: f.name, name: d.series[k].name, g: Stats.growth(d.xs, d.series[k].values, { window: win }) }); } catch { notes.push(`${d.series[k].name}: too few readings.`); } }
        if (!wells.length) fail('No column has three readings or more.');
        const M = [['Final', 'final'], ['Highest', 'max'], ['Area under the curve', 'auc'], ['Growth rate (per unit of time)', 'rate'], ['Doubling time', 'doubling'], ['Lag', 'lag']], several = fam.some((f) => f.cols.length > 1);
        const cell = (v) => { const q = Stats.clean(v); return !q.length ? '–' : q.length > 1 ? `${n3(Stats.mean(q))} ± ${n3(Stats.sd(q), 2)}` : n3(q[0]); };
        if (several) tables.push({ name: 'Mean ± SD of the replicates', head: ['Group', 'n', ...M.map((m) => m[0])], rows: fam.map((f) => { const w = wells.filter((x) => x.group === f.name); return [f.name, String(w.length), ...M.map(([, k]) => cell(w.map((x) => x.g[k])))]; }) });
        tables.push({ name: several ? 'Each well' : '', head: ['Column', ...M.map((m) => m[0])], rows: wells.map((w) => [w.name, ...M.map(([, k]) => n3(w.g[k]))]) });
        notes.push(`Growth rate: the steepest rise of ln(reading) over ${win} readings in a row. Lag: where that line meets the first readings. Subtract the blank before, or the rate comes out too low.`);
        const none = wells.filter((w) => !(w.g.rate > 0)); if (none.length) notes.push(`${none.length} ${none.length === 1 ? 'well does' : 'wells do'} not grow, so there is no doubling time or lag.`);
        // the same numbers as a sheet that the graphs and tests can read: one row for each well
        const sheet = { name: 'Growth numbers', rows: [['Group', ...M.map((m) => m[0])], ...wells.map((w) => [w.group, ...M.map(([, k]) => (Stats.isNum(w.g[k]) ? String(Number(w.g[k].toPrecision(8))) : ''))])], chart: { type: 'means', sig: several ? 'tukey' : undefined, over: several || undefined, title: 'Growth curve metrics' } };
        const top = wells.reduce((a, b) => (b.g.rate > (a.g.rate || -Infinity) ? b : a)); return out(`${wells.length} wells in ${fam.length} ${fam.length === 1 ? 'group' : 'groups'}. The fastest is ${top.name}${Stats.isNum(top.g.doubling) ? `, doubling every ${n3(top.g.doubling, 3)}` : ''}.`, { sheet });
      }
      case 'survival': {
        const t = cols(), num = t.cols.filter((c) => c.numbers > c.words), who = t.cols.find((c) => c.words > c.numbers); if (num.length < 2) fail('Survival needs a column of times and a column of 1 (it happened) or 0 (it had not).'); const [tm, ev] = num; if (ev.raw.some((v) => Stats.isNum(v) && v !== 0 && v !== 1)) fail(`${ev.name} should hold 1 (it happened) or 0 (it had not).`);
        const names = who ? [...new Set(who.raw.filter((v) => v !== null).map(String))] : ['All'], sets = names.map((name) => { const at = tm.raw.map((_, i) => i).filter((i) => !who || String(who.raw[i]) === name); return { name, time: at.map((i) => tm.raw[i]), event: at.map((i) => ev.raw[i]) }; });
        tables.push({ name: '', head: ['Group', 'n', 'Happened', 'Median time'], rows: sets.map((s) => { const k = Stats.survival(s.time, s.event); return [s.name, String(k.n), String(k.events), Number.isNaN(k.median) ? 'not reached' : n3(k.median)]; }) }); notes.push('Assumes that leaving early has nothing to do with the outcome.');
        if (sets.length < 2) return out('One group, so there is nothing to compare it with.', { graph: { type: 'survival', band: true } });
        const r = Stats.logRank(sets); return out(`Survival ${r.p < ALPHA ? 'differs' : 'does not clearly differ'} between the groups (log-rank, χ²(${r.df}) = ${n3(r.stat, 3)}, ${Stats.showP(r.p)}).${r.p < ALPHA ? '' : ` ${NOT}`}`, { graph: { type: 'survival', band: true } });
      }
      case 'pca': { const c = cols().cols.filter((k) => k.numbers > k.words), r = Stats.pca(c.map((k) => k.raw)), k = Math.min(5, c.length); tables.push({ name: 'How much each explains', head: ['', ...Array.from({ length: k }, (_, i) => `PC${i + 1}`)], rows: [['Share', ...r.share.slice(0, k).map((v) => `${n3(100 * v, 3)}%`)], ...c.map((q, j) => [q.name, ...r.loadings.slice(0, k).map((v) => n3(v[j], 3))])] }); notes.push(`${r.n} complete rows. Every column was scaled to the same spread first.`); return out(`The first two components hold ${n3(100 * (r.share[0] + r.share[1]), 3)}% of the variation.`, { graph: { type: 'pca' } }); }
      default: return fail('Pick a test.');
    }

    function power() {
      const d = o.d || 0.8, target = o.target || 0.8, kind = o.kind || 'two', n = Stats.sampleSize(d, { target, kind });
      tables.push({ name: 'Chance of finding it', head: [kind === 'two' ? 'In each group' : 'Pairs', ...[0.5, 0.8, 1, 1.5, 2].map((v) => `d = ${v}`)], rows: [3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 100].map((k) => [String(k), ...[0.5, 0.8, 1, 1.5, 2].map((v) => `${Math.round(100 * Stats.power(v, k, { kind }))}%`)]) });
      notes.push('d is the difference divided by the SD: 0.2 small, 0.5 medium, 0.8 large. In the lab it is often well above 1. Two-sided, p < 0.05.');
      return out(`To find a difference of ${n3(d, 3)} SDs with a chance of ${Math.round(target * 100)}%, you need ${n} ${kind === 'two' ? 'in each group' : 'pairs'}.`);
    }
    // which tests fit what is on the sheet, and why. A starting point: the design of the experiment decides
    function suggest() {
      const g = groups(), t = cols(), p = g.panels[0], k = p.groups.length, small = p.groups.filter((r) => r.v.length < 2).length, rows = [], add = (id, why) => rows.push([TEST.get(id).name, why, id]);
      const num = t.cols.filter((c) => c.numbers > c.words), whole = num.length > 1 && num.every((c) => c.raw.filter(Stats.isNum).every((v) => v >= 0 && Number.isInteger(v))) && num[0].raw.length <= 6, timeLike = /^(time|hours?|hrs?|min|days?|t)\b/i.test(t.cols[0].name) && num.length > 1 && t.header;
      if (timeLike) { add('growth', 'The first column is time: growth rate, lag and doubling time for each column.'); add('curve', 'Fit a growth model to each column.'); }
      if (/\b(dose|conc|µm|um|nm|mg)\b/i.test(t.cols[0].name)) add('ec50', 'The first column looks like a dose.');
      if (whole) { add('fisher', 'Small whole numbers: if they are counts of separate things, test whether rows and columns are linked.'); add('chi', 'The same question, for larger counts.'); }
      if (!timeLike && k >= 2 && small < k) {
        const bad = p.groups.filter((r) => { try { return Stats.shapiro(r.v).p < ALPHA; } catch { return false; } }).length;
        let uneven = false; try { uneven = Stats.levene(p.groups.map((r) => r.v)).p < ALPHA; } catch { /* too few to say */ }
        const why = `${k} groups${bad ? `, ${bad} of them not like a normal curve` : ''}${uneven ? ', with unequal spread' : ''}.`;
        if (k === 2) { add(bad ? 'mw' : 'welch', `${why} ${bad ? 'Ranks need no normal curve.' : 'Safe with unequal spread.'}`); add('paired', 'Only if each row is the same subject in both columns.'); } else { add(bad ? 'kruskal' : uneven ? 'welchA' : 'anova', `${why} One test for all of them, then which pairs differ.`); add('rm', 'Only if each row is the same subject in every column.'); }
      }
      if (num.length >= 2 && !whole && !timeLike) add('pearson', 'If each row is one subject and the columns are different measurements: do they go together?');
      if (!rows.length) add('describe', 'One column: its mean, spread and range.');
      tables.push({ name: '', head: ['Test', 'Why'], rows: rows.map((r) => r.slice(0, 2)), picks: rows.map((r) => r[2]) }); notes.push('This looks only at the numbers. What was measured on what decides which test is right; choose before looking at p.');
      return out(rows.length > 1 ? 'These could fit. Press one to run it.' : 'This could fit. Press it to run it.');
    }
  }
  // as text for pasting: tabs between cells, so that Excel and Word make a table of it
  const toText = (r) => [`${r.title}`, r.lead, ...r.tables.flatMap((t) => ['', ...(t.name ? [t.name] : []), t.head.join('\t'), ...t.rows.map((q) => q.join('\t'))]), '', ...r.notes].join('\n');
  // as a table for notes, documents and cards. All text escaped
  const toHtml = (r) => `<p><b>${Plot.esc(r.title)}.</b> ${Plot.esc(r.lead)}</p>${r.tables.map((t) => `${t.name ? `<p>${Plot.esc(t.name)}</p>` : ''}<table><tbody><tr>${t.head.map((h) => `<th>${Plot.esc(h)}</th>`).join('')}</tr>${t.rows.map((q) => `<tr>${q.map((c) => `<td>${Plot.esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}<p>${r.notes.map(Plot.esc).join(' ')}</p>`;

  const api = { TESTS, TEST, POST_ANOVA, clean, run, toText, toHtml };
  if (node) module.exports = api; else root.Analyse = api;
})(typeof window !== 'undefined' ? window : globalThis);
