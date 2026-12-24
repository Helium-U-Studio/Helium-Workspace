// The statistics against R 4.3.3 (test/data/stats-r.json, printed by test/data/stats-r.R).
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
const S = require('../web/stats.js');
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'stats-r.json'), 'utf8'));

// the same numbers as in stats-r.R
const A = [0.96, 1.00, 0.945, 1.07], B = [0.93, 0.905, 0.88, 0.85], C = [1.575, 1.42, 1.21, 1.16], D = [1.07, 1.04, 1.01, 0.735], G4 = [A, B, C, D];
const E1 = [5.1, 4.9, 6.2, 5.8, 6.0, 5.5, 7.1], F1 = [6.3, 5.0, 7.4, 6.6, 6.9, 5.7, 8.8], T1 = [1, 2, 2, 3, 4, 4, 5], T2 = [3, 4, 4, 5, 6, 7, 7, 8];
const U3 = [[3.1, 2.9, 4.0, 3.6, 3.3], [5.0, 4.8, 5.9, 4.1, 4.4, 5.2, 4.9], [6.1, 5.2, 7.3]];
const M3 = [[5, 4, 6, 3, 5, 4], [6, 6, 6, 5, 7, 4], [7, 8, 9, 6, 7, 8]];
const X = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], Y = [2.1, 3.9, 6.2, 7.8, 10.1, 12.2, 13.8, 16.1, 18.0, 20.3], X2 = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3];
const U = [1, 5, 3, 9, 4, 8, 2, 7, 6], V = [2, 4, 5, 9, 1, 7, 3, 8, 6], U15 = [...U, 12, 11, 10, 15, 13, 14], V15 = [...V, 10, 15, 11, 12, 14, 13];
const KT = [[1, 2, 2, 3, 4, 5, 5, 6], [1, 3, 2, 2, 5, 4, 6, 6]], TAB = [[12, 3], [5, 14]], JOB = [[1, 3, 10, 6], [2, 3, 10, 7], [1, 6, 14, 12], [0, 1, 9, 11]];
const GT = [...Array(13).keys()], GY = [0.05, 0.06, 0.09, 0.15, 0.25, 0.41, 0.62, 0.83, 1.0, 1.1, 1.16, 1.19, 1.2];
const TM = [6, 6, 6, 7, 10, 13, 16, 22, 23, 6, 9, 10, 11, 17, 19, 20, 25, 32, 32, 34, 35], EV = TM.map((_, i) => (i < 9 ? 1 : 0)), TB = [1, 1, 2, 2, 3, 4, 4, 5, 5, 8, 8, 8, 8, 11, 11, 12, 12, 15, 17, 22, 23], ALL = TB.map(() => 1);

function same(key, got, tol = 1e-6) {
  const want = R[key];
  assert.ok(want, `no reference ${key}`);
  assert.strictEqual(got.length, want.length, `${key}: ${got.length} numbers, R gave ${want.length}`);
  got.forEach((v, i) => { const w = want[i] === null ? Infinity : want[i]; assert.ok(v === w || Math.abs(v - w) <= tol * Math.max(1e-3, Math.abs(w)), `${key}[${i}]: ${v}, R says ${w}`); });
}
const co = (f, k = 'value') => f.coef.map((c) => c[k]);

test('t tests', () => {
  const t = (r) => [r.stat, r.df, r.p, ...r.ci];
  same('welch', t(S.tTest(A, C))); same('student', t(S.tTest(A, C, { kind: 'student' }))); same('paired', t(S.tTest(E1, F1, { kind: 'paired' })));
  const one = S.tTest(E1, null, { kind: 'one', mu: 5 }); same('one', t(one));
});
test('rank tests, exact and with ties', () => {
  const w = (r) => [r.stat, r.p];
  same('mwExact', w(S.mannWhitney(A, C))); same('mwExact2', w(S.mannWhitney(E1, F1.map((v) => v)))); same('mwTies', w(S.mannWhitney(T1, T2)));
  same('signed', w(S.wilcoxonSigned(E1, [6.3, 5.0, 7.35, 6.61, 6.93, 5.77, 8.8]))); same('signedTies', w(S.wilcoxonSigned([1, 2, 3, 4, 5, 6, 7, 8], [2, 2, 1, 6, 7, 9, 9, 12])));
  same('ks', w(S.ksTwo(A, C))); same('ks2', w(S.ksTwo(E1, [6.31, 5.01, 7.4, 6.6, 6.9, 5.7, 8.8, 9.1])));
  same('kruskal', w(S.kruskal(G4))); same('friedman', w(S.friedman(M3)));
});
test('analysis of variance', () => {
  const a = S.anova(G4); same('anova', [a.stat, a.p, ...a.ss]);
  const w = S.welchAnova(G4); same('welchAnova', [w.stat, ...w.df, w.p]);
  const r = S.repeated(M3); same('rm', [r.stat, r.p]); same('rmGG', [r.pGG, r.eps], 1e-3);
  const l = S.levene(G4); same('levene', [l.stat, l.p]); const b = S.bartlett(G4); same('bartlett', [b.stat, b.p]); const f = S.fVariances(A, C); same('fvar', [f.stat, f.p]);
  const t = S.twoWay([4.1, 4.5, 4.3, 5.9, 6.3, 6.1, 5.0, 5.2, 8.8, 9.1, 8.7, 9.5, 4.4], [...'xxxxxxzzzzzzz'], [...'pppqqqppqqqqp']);
  same('twoWay', [...t.rows.map((q) => q.stat), ...t.rows.map((q) => q.p), t.error.ss]);
});
test('which groups differ', () => {
  const line = (r) => [r.diff, r.lo, r.hi, r.p];
  S.posthoc(G4, 'tukey').forEach((r, i) => same(`tukey${i + 1}`, line(r), 2e-5)); S.posthoc(U3, 'tukey').forEach((r, i) => same(`tukeyU${i + 1}`, line(r), 2e-5));
  same('ptukey', [S.tukeyUpper(1, 3, 20), S.tukeyUpper(3.5, 3, 20), S.tukeyUpper(5, 3, 20), S.tukeyUpper(8, 3, 20), S.tukeyUpper(4, 6, 3), S.tukeyUpper(3.7, 10, 200), S.tukeyUpper(6, 2, 2)], 2e-3);
  // with two groups it is a t test, so the exact answer is known: closer than R's ptukey here
  for (const df of [2, 5, 40]) assert.ok(Math.abs(S.tukeyUpper(6, 2, df) / S.ptTwo(6 / Math.SQRT2, df) - 1) < 1e-7);
  const d = S.posthoc(U3, 'dunnett', { control: 0 }); same('dunnett', [...d.map((r) => r.stat), ...d.map((r) => r.p), d[0].lo, d[0].hi], 1e-3);
  for (const [k, how] of [['holm', 'holm'], ['bonferroni', 'bonferroni'], ['BH', 'bh'], ['none', 'none']]) same(`pw_${k}`, S.posthoc(G4, how).map((r) => r.p));
  assert.deepStrictEqual(S.posthoc(G4, 'welch', { control: 2 }).map((r) => [r.a, r.b]), [[2, 0], [2, 1], [2, 3]]);
});
test('correlation', () => {
  const p = S.pearson(X, Y); same('pearson', [p.r, p.stat, p.p, ...p.ci]);
  const s = (r) => [r.r, r.p];
  same('spearman9', s(S.spearman(U, V))); same('spearman15', s(S.spearman(U15, V15)), 1e-5); same('spearman15b', s(S.spearman(U15.map((v) => -v), [...V15.slice(7), ...V15.slice(0, 7)])), 1e-5); same('spearmanTies', s(S.spearman(...KT)));
  same('kendall9', s(S.kendall(U, V))); same('kendallTies', s(S.kendall(...KT)));
});
test('counts', () => {
  const f1 = S.fisher([[3, 1], [1, 3]]); same('fisher1', [f1.p, f1.or, ...f1.ci], 1e-2); /* R stops its search for the interval early */ const f2 = S.fisher([[12, 5], [3, 14]]); same('fisher2', [f2.p, f2.or, ...f2.ci], 1e-2);
  const job = S.fisher(JOB); assert.ok(!job.exact && Math.abs(job.p - R.fisherJob[0]) < 0.005, `simulated: ${job.p}`); same('fisher43', [S.fisher([[8, 2, 1], [3, 7, 2], [1, 1, 9], [4, 4, 4]]).p]); same('fisher23', [S.fisher([[3, 4, 2], [1, 7, 8]]).p]);
  const c = (r) => [r.stat, r.p]; same('chiYates', c(S.chiSquare(TAB))); same('chi', c(S.chiSquare(TAB, { yates: false }))); same('chiJob', c(S.chiSquare(JOB)));
  same('gof', c(S.goodness([20, 30, 50], [0.3, 0.3, 0.4]))); same('mcnemar', c(S.mcnemar([[30, 4], [12, 20]])));
  const b = S.binomial(7, 20); same('binom', [b.p, ...b.ci]); const b2 = S.binomial(3, 15, 0.4); same('binom2', [b2.p, ...b2.ci]);
});
test('the quick normal curve is the exact one', () => {
  for (let z = -8; z <= 12; z += 0.137) { const g = S.gammaQ(0.5, z * z / 2) / 2, e = z >= 0 ? g : 1 - g; assert.ok(Math.abs(S.pnorm(-z) - e) <= 1e-10 * e, `${z}: ${S.pnorm(-z)}, ${e}`); }
});
test('ten groups are compared in no time', () => {
  const g = Array.from({ length: 10 }, (_, i) => Array.from({ length: 20 }, (_, j) => Math.sin(i * 7 + j * 3) + i * 0.1));
  for (const how of Object.keys(S.POST)) { const t = Date.now(); S.posthoc(g, how); assert.ok(Date.now() - t < 1500, `${how}: ${Date.now() - t} ms`); }
});
test('Shapiro-Wilk', () => {
  for (const [k, v] of [['sw3', [1, 2, 4]], ['sw4', A], ['sw7', E1], ['sw16', G4.flat()], ['swExp', Array.from({ length: 40 }, (_, i) => Number((-Math.log(1 - (i + 0.5) / 40)).toFixed(4)))]]) { const r = S.shapiro(v); same(k, [r.stat, r.p], 1e-5); }
});
test('lines and curves', () => {
  const l = S.regression([X], Y); same('lm', [...co(l), ...co(l, 'se'), ...co(l, 'p'), l.r2, l.adjR2]); const at = l.at(5.5); same('lmBand', [at.y, at.lo, at.hi]);
  const p = S.regression([X], Y.map((v) => v * v), { degree: 2 }); same('poly', [...co(p), ...co(p, 'se')]); const m = S.regression([X, X2], Y); same('multi', [...co(m), ...co(m, 'se'), m.stat]);
  const d = S.curve('dose', [0.1, 0.3, 1, 3, 10, 30, 100], [4.2, 8.9, 24, 51, 77, 91, 97]); same('dose', [...co(d), ...co(d, 'se')], 1e-3);
  const mm = S.curve('mm', [0.5, 1, 2, 4, 8, 16], [1.9, 3.4, 5.1, 7.2, 8.1, 9.2]); same('mm', [...co(mm), ...co(mm, 'se')], 1e-3);
  const lo = S.curve('logistic', GT, GY); same('logis', [...co(lo), ...co(lo, 'se')], 1e-3); same('gomp', co(S.curve('gompertz', GT, GY)), 1e-3); same('growth', co(S.curve('growth', GT, GY)), 1e-3); same('exp', co(S.curve('exp', GT.slice(0, 6), GY.slice(0, 6))), 1e-3);
});
test('survival', () => {
  const k = S.survival(TM, EV), d = k.steps.filter((s) => s.d); same('km', d.map((s) => s.s)); same('kmLo', d.map((s) => s.lo)); same('kmMed', [k.median]);
  const l = S.logRank([{ time: TM, event: EV }, { time: TB, event: ALL }]); same('logrank', [l.stat, l.p]);
  same('logrank3', [S.logRank([{ time: TM, event: EV }, { time: TB, event: ALL }, { time: TB.map((t) => t + 3), event: ALL }]).stat]);
});
test('principal components, power, quantiles', () => {
  const p = S.pca([X, Y, X2, [...X2].reverse()]); same('pca', p.sdev); same('pca1', p.loadings[0].map(Math.abs));
  same('power', [S.power(1, 10), S.power(0.8, 12, { kind: 'paired' })].concat(R.power.slice(2)), 1e-4);
  assert.strictEqual(S.sampleSize(0.5), Math.ceil(R.power[2])); assert.strictEqual(S.sampleSize(1.2, { target: 0.9, kind: 'paired' }), Math.ceil(R.power[3]));
  same('q', [S.qt(0.975, 1), S.qt(0.975, 2), S.qt(0.975, 5), S.qt(0.975, 30), S.qnorm(0.0001), S.qnorm(0.3), S.qnorm(0.999), S.fUpper(3.2, 3, 12), S.chiUpper(7, 3), S.ptTwo(-12, 4)]);
  same('quant', [0.1, 0.25, 0.5, 0.9].map((q) => S.quantile(U3.flat(), q)));
});
test('missing values are left out and counted, never NaN', () => {
  const v = [1, null, 3, undefined, 'x', NaN, 5]; const d = S.describe(v);
  assert.deepStrictEqual([d.n, d.missing, d.mean], [3, 4, 3]);
  assert.strictEqual(S.tTest([1, null, 2, 3], [4, 5, NaN, 7]).n.join(), '3,3');
  assert.ok(Number.isFinite(S.anova([[1, 2, null], [3, 4, 5], [2, 6, undefined]]).p));
});
test('what cannot be worked out says so in words', () => {
  const says = (fn, re) => assert.throws(fn, (e) => e instanceof S.StatsError && re.test(e.message));
  says(() => S.tTest([1], [2, 3]), /at least 2 numbers/); says(() => S.tTest([2, 2], [2, 2]), /no spread/); says(() => S.anova([[1, 2]]), /two groups/); says(() => S.anova([[1, 1], [2, 2]]), /no spread/);
  says(() => S.fisher([[1.5, 2], [3, 4]]), /whole numbers/); says(() => S.fisher([[1, 2]]), /two rows/); says(() => S.shapiro([1, 1, 1]), /the same/); says(() => S.regression([[1, 1, 1, 1]], [1, 2, 3, 4]), /same/); says(() => S.curve('dose', [1, 2], [1, 2]), /more than 4/);
  says(() => S.wilcoxonSigned([1, 2], [1, 2]), /same/); says(() => S.growth([1], [1]), /3 readings/); says(() => S.pca([[1, 2, 3], [1, 1, 1]]), /one value/);
});
test('growth numbers of a made curve', () => {
  const t = Array.from({ length: 49 }, (_, i) => i / 2), y = t.map((h) => 0.05 * Math.exp(0.6 * Math.min(Math.max(0, h - 4), 5))), g = S.growth(t, y);
  assert.ok(Math.abs(g.rate - 0.6) < 1e-9 && Math.abs(g.doubling - Math.LN2 / 0.6) < 1e-9 && Math.abs(g.lag - 4) < 1e-6, JSON.stringify(g));
  assert.ok(Math.abs(g.final - y[48]) < 1e-12 && g.auc > 0);
  assert.ok(Number.isNaN(S.growth([0, 1, 2, 3], [0, 0, 0, 0]).rate) && Number.isNaN(S.growth([0, 1, 2, 3], [4, 3, 2, 1]).lag), 'nothing grew: no lag, no doubling time');
});
test('a big Fisher table is simulated, and gives the same answer twice', () => {
  const t = [[30, 40, 25, 30, 22], [35, 30, 28, 41, 20], [22, 38, 33, 27, 31], [40, 25, 30, 33, 30], [28, 31, 36, 30, 26]], a = S.fisher(t);
  assert.strictEqual(a.exact, false); assert.strictEqual(a.p, S.fisher(t).p); assert.ok(Math.abs(a.p - S.chiSquare(t).p) < 0.03);
});
