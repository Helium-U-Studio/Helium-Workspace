// Statistics: distributions, tests, fits and growth numbers.
// Pure: nothing here touches the page, the disk or the clock, so it is unit-tested in Node, against
// numbers printed by R (test/stats.test.js). Every test gives { title, table, stat…, p, notes }.
// Missing values are left out before a test, never counted as zero, and `n` says what was used.
(function (root) {
  'use strict';

  class StatsError extends Error {} // its message is meant to be read by the person
  const fail = (t) => { throw new StatsError(t); };
  const EPS = 1e-15, TINY = 1e-300;

  // ---------- small helpers ----------
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const clean = (v) => (v || []).filter(isNum);
  const sum = (v) => { let s = 0, c = 0; for (const x of v) { const y = x - c, t = s + y; c = t - s - y; s = t; } return s; }; // Kahan
  const mean = (v) => (v.length ? sum(v) / v.length : NaN);
  const ss = (v, m = mean(v)) => sum(v.map((x) => (x - m) ** 2));
  const variance = (v) => (v.length > 1 ? ss(v) / (v.length - 1) : NaN);
  const sd = (v) => Math.sqrt(variance(v));
  const sem = (v) => sd(v) / Math.sqrt(v.length);
  const sorted = (v) => [...v].sort((a, b) => a - b);
  // R's type 7, also Excel's PERCENTILE.INC
  function quantile(v, p) {
    const s = sorted(v);
    if (!s.length) return NaN;
    const h = (s.length - 1) * p, i = Math.floor(h);
    return i + 1 < s.length ? s[i] + (h - i) * (s[i + 1] - s[i]) : s[i];
  }
  const median = (v) => quantile(v, 0.5);
  // ranks from 1, ties share the mean rank; `ties` holds the size of each tie
  function ranks(v) {
    const at = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), out = new Array(v.length), ties = [];
    for (let i = 0; i < at.length;) {
      let j = i;
      while (j + 1 < at.length && at[j + 1][0] === at[i][0]) j++;
      for (let k = i; k <= j; k++) out[at[k][1]] = (i + j) / 2 + 1;
      if (j > i) ties.push(j - i + 1);
      i = j + 1;
    }
    return { r: out, ties };
  }
  const tieSum = (ties) => ties.reduce((a, t) => a + t ** 3 - t, 0);
  const clamp01 = (p) => Math.min(1, Math.max(0, p));

  // ---------- special functions ----------
  const LG = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  function lgamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    let a = 0.9999999999998099; const y = x - 1, t = y + 7.5;
    for (let i = 0; i < 8; i++) a += LG[i] / (y + i + 1);
    return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(a);
  }
  const lfact = (() => { const memo = [0]; return (n) => { for (let i = memo.length; i <= n && i < 5000; i++) memo[i] = memo[i - 1] + Math.log(i); return n < memo.length ? memo[n] : lgamma(n + 1); }; })();
  const lchoose = (n, k) => (k < 0 || k > n ? -Infinity : lfact(n) - lfact(k) - lfact(n - k));
  // upper regularised incomplete gamma Q(a, x)
  function gammaQ(a, x) {
    if (x <= 0) return 1;
    const lead = Math.exp(-x + a * Math.log(x) - lgamma(a));
    if (x < a + 1) {
      let term = 1 / a, s = term;
      for (let n = 1; n < 10000; n++) { term *= x / (a + n); s += term; if (term < s * EPS) break; }
      return 1 - s * lead;
    }
    let b = x + 1 - a, c = 1 / TINY, d = 1 / b, h = d;
    for (let i = 1; i < 10000; i++) {
      const an = -i * (i - a); b += 2;
      d = an * d + b; if (Math.abs(d) < TINY) d = TINY;
      c = b + an / c; if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d; const k = d * c; h *= k;
      if (Math.abs(k - 1) < EPS) break;
    }
    return h * lead;
  }
  // regularised incomplete beta I_x(a, b)
  function ibeta(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    if (x > (a + 1) / (a + b + 2)) return 1 - ibeta(1 - x, b, a);
    const lead = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log1p(-x));
    let c = 1, d = 1 - (a + b) * x / (a + 1); if (Math.abs(d) < TINY) d = TINY; d = 1 / d;
    let h = d;
    for (let m = 1; m < 10000; m++) {
      const m2 = 2 * m;
      let k = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
      d = 1 + k * d; if (Math.abs(d) < TINY) d = TINY; c = 1 + k / c; if (Math.abs(c) < TINY) c = TINY; d = 1 / d; h *= d * c;
      k = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
      d = 1 + k * d; if (Math.abs(d) < TINY) d = TINY; c = 1 + k / c; if (Math.abs(c) < TINY) c = TINY; d = 1 / d;
      const step = d * c; h *= step;
      if (Math.abs(step - 1) < EPS) break;
    }
    return lead * h / a;
  }
  const phi = (z) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  // the upper tail of the normal curve: Cody's rational fits (1969), as in R's pnorm. Quick, because
  // Tukey and Dunnett ask for it tens of thousands of times; checked against gammaQ in the tests
  const ZA = [2.2352520354606837, 161.02823106855587, 1067.6894854603709, 18154.98125334356, 0.06568233791820745], ZB = [47.202581904688245, 976.0985517377767, 10260.932208618979, 45507.78933502673];
  const ZC = [0.39894151208813466, 8.883149794388377, 93.50665613217785, 597.2702763948002, 2494.5375852903726, 6848.190450536283, 11602.65143764735, 9842.714838383978, 1.0765576773720192e-8], ZD = [22.266688044328117, 235.387901782625, 1519.3775994075547, 6485.558298266761, 18615.571640885097, 34900.95272114598, 38912.00328609327, 19685.429676859992];
  const ZP = [0.215898534057957, 0.12740116116024736, 0.022235277870649807, 0.0014216191932278934, 2.9112874951168793e-5, 0.023073441764940174], ZQ = [1.284260096144911, 0.4682382124808651, 0.06598813786892856, 0.0037823963320275824, 7.297515550839662e-5];
  function upperZ(z) {
    const y = Math.abs(z);
    let n, d, t;
    if (y <= 0.67448975) {
      const q = y * y; n = ZA[4] * q; d = q;
      for (let i = 0; i < 3; i++) { n = (n + ZA[i]) * q; d = (d + ZB[i]) * q; }
      return 0.5 - z * (n + ZA[3]) / (d + ZB[3]);
    }
    if (y <= 5.656854249492381) { n = ZC[8] * y; d = y; for (let i = 0; i < 7; i++) { n = (n + ZC[i]) * y; d = (d + ZD[i]) * y; } t = (n + ZC[7]) / (d + ZD[7]); } else {
      const q = 1 / (y * y); n = ZP[5] * q; d = q;
      for (let i = 0; i < 4; i++) { n = (n + ZP[i]) * q; d = (d + ZQ[i]) * q; }
      t = (0.3989422804014327 - q * (n + ZP[4]) / (d + ZQ[4])) / y;
    }
    t *= Math.exp(-y * y / 2);
    return z > 0 ? t : 1 - t;
  }
  const pnorm = (z) => upperZ(-z);
  // x with f(x) = target, f rising on [lo, hi]
  function solve(f, target, lo, hi) {
    for (let i = 0; i < 200 && hi - lo > 1e-14 * Math.max(1, Math.abs(lo) + Math.abs(hi)); i++) { const m = (lo + hi) / 2; if (f(m) < target) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  // Acklam's formula, then one Halley step with the exact function
  function qnorm(p) {
    if (p <= 0) return -Infinity;
    if (p >= 1) return Infinity;
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    let x;
    const tail = (q) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    if (p < 0.02425) x = tail(Math.sqrt(-2 * Math.log(p)));
    else if (p > 1 - 0.02425) x = -tail(Math.sqrt(-2 * Math.log(1 - p)));
    else { const q = p - 0.5, r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    for (let i = 0; i < 2; i++) { const e = pnorm(x) - p, u = e / phi(x); x -= u / (1 + x * u / 2); }
    return x;
  }
  const t2 = (t, df) => (Number.isFinite(t) ? (df === Infinity ? 2 * upperZ(Math.abs(t)) : ibeta(df / (df + t * t), df / 2, 0.5)) : 0); // two-sided
  const ptUpper = (t, df) => (t >= 0 ? t2(t, df) / 2 : 1 - t2(t, df) / 2);
  const qt = (p, df) => (p === 0.5 ? 0 : p < 0.5 ? -qt(1 - p, df) : solve((x) => 1 - ptUpper(x, df), p, 0, 1e7 ** (df < 3 ? 1 : 0.6)));
  const fUpper = (f, a, b) => (f <= 0 ? 1 : Number.isFinite(f) ? ibeta(b / (b + a * f), b / 2, a / 2) : 0);
  const chiUpper = (x, df) => gammaQ(df / 2, x / 2);
  const qbeta = (p, a, b) => solve((x) => ibeta(x, a, b), p, 0, 1);

  // Gauss-Legendre, 16 points on each of `parts` pieces of [a, b]
  const GX = [0.0950125098376374, 0.2816035507792589, 0.4580167776572274, 0.6178762444026438, 0.755404408355003, 0.8656312023878318, 0.9445750230732326, 0.9894009349916499];
  const GW = [0.1894506104550685, 0.1826034150449236, 0.1691565193950025, 0.1495959888165767, 0.1246289712555339, 0.0951585116824928, 0.0622535239386479, 0.0271524594117541];
  function integrate(f, a, b, parts) {
    const h = (b - a) / parts / 2;
    let s = 0;
    for (let k = 0; k < parts; k++) { const m = a + h * (2 * k + 1); for (let i = 0; i < 8; i++) s += GW[i] * (f(m - h * GX[i]) + f(m + h * GX[i])); }
    return s * h;
  }
  // over s = chi_df / sqrt(df), the error of a pooled SD: the mean of f(s)
  function overSd(f, df) {
    if (df > 25000) return f(1);
    const c = Math.log(2) + (df / 2) * Math.log(df / 2) - lgamma(df / 2), w = Math.sqrt(1 / (2 * df));
    const lo = Math.max(1e-9, 1 - 9 * w), hi = 1 + (df < 5 ? 26 : 10) * w;
    return integrate((s) => Math.exp(c + (df - 1) * Math.log(s) - df * s * s / 2) * f(s), lo, hi, df < 5 ? 16 : 5);
  }
  // chance that the range of k means is at least q (Tukey)
  function tukeyUpper(q, k, df) {
    if (!(q > 0)) return 1;
    const inside = (w) => k * integrate((z) => phi(z) * (pnorm(z) - pnorm(z - w)) ** (k - 1), -8, 8, 6);
    return clamp01(1 - overSd((s) => inside(q * s), df));
  }
  // two-sided Dunnett: one of the comparisons with the control reaches |t|; l = correlation factors
  function dunnettUpper(t, l, df) {
    const at = Math.abs(t);
    const inside = (c) => integrate((z) => phi(z) * l.reduce((a, r) => { const v = Math.sqrt(1 - r * r); return a * (pnorm((r * z + c) / v) - pnorm((r * z - c) / v)); }, 1), -8, 8, 6);
    return clamp01(1 - overSd((s) => inside(at * s), df));
  }

  // where a tail that only falls (Tukey, Dunnett) reaches 0.05: a few looks instead of fifty
  function critical(upper) {
    let a = 0.5, b = 4; while (upper(b) > 0.05 && b < 4000) { a = b; b *= 2; }
    let fa = upper(a) - 0.05, fb = upper(b) - 0.05;
    for (let i = 0; i < 60 && b - a > 1e-7 * b; i++) { // Illinois: false position that cannot get stuck
      let m = (a * fb - b * fa) / (fb - fa); if (!(m > a && m < b)) m = (a + b) / 2;
      const fm = upper(m) - 0.05;
      if (Math.abs(fm) < 1e-9) return m;
      if (fm > 0) { a = m; fa = fm; fb /= 2; } else { b = m; fb = fm; fa /= 2; }
    }
    return (a + b) / 2;
  }

  // ---------- p values: adjusting for several comparisons ----------
  function adjust(p, how = 'holm') {
    const n = p.length, at = p.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), out = new Array(n);
    if (how === 'none') return [...p];
    if (how === 'bonferroni') return p.map((x) => Math.min(1, x * n));
    if (how === 'holm') { let m = 0; at.forEach(([x, i], k) => { m = Math.max(m, (n - k) * x); out[i] = Math.min(1, m); }); return out; }
    let m = 1; // Benjamini-Hochberg
    for (let k = n - 1; k >= 0; k--) { m = Math.min(m, (n / (k + 1)) * at[k][0]); out[at[k][1]] = m; }
    return out;
  }

  // ---------- describing ----------
  function describe(raw, level = 0.95) {
    const v = clean(raw), n = v.length, m = mean(v), s = sd(v), q1 = quantile(v, 0.25), q3 = quantile(v, 0.75);
    const half = n > 1 ? qt(1 - (1 - level) / 2, n - 1) * s / Math.sqrt(n) : NaN, m2 = n ? ss(v, m) / n : NaN;
    const mom = (k) => sum(v.map((x) => (x - m) ** k)) / n;
    return { n, missing: (raw || []).length - n, mean: m, sd: s, sem: s / Math.sqrt(n), ciLow: m - half, ciHigh: m + half, median: median(v), q1, q3, iqr: q3 - q1, min: n ? v.reduce((a, b) => Math.min(a, b)) : NaN, max: n ? v.reduce((a, b) => Math.max(a, b)) : NaN,
      cv: m ? (100 * s) / Math.abs(m) : NaN, skew: m2 > 0 ? mom(3) / m2 ** 1.5 : NaN, kurtosis: m2 > 0 ? mom(4) / m2 ** 2 - 3 : NaN, geomean: n && v.every((x) => x > 0) ? Math.exp(mean(v.map(Math.log))) : NaN };
  }
  // half the height of an error bar, as [down, up]
  function spread(raw, how) {
    const v = clean(raw);
    if (v.length < 2 || !how) return null;
    const m = mean(v);
    if (how === 'range') return [m - Math.min(...v), Math.max(...v) - m];
    const e = how === 'sem' ? sem(v) : how === 'ci95' ? qt(0.975, v.length - 1) * sem(v) : sd(v);
    return [e, e];
  }
  const need = (v, n, what = 'Each group') => { if (v.length < n) fail(`${what} needs at least ${n} numbers.`); return v; };
  const pairs = (a, b) => { const x = [], y = []; for (let i = 0; i < Math.min(a.length, b.length); i++) if (isNum(a[i]) && isNum(b[i])) { x.push(a[i]); y.push(b[i]); } return [x, y]; };

  // ---------- two groups ----------
  // kind: 'welch' (the usual), 'student' (equal variances), 'paired', 'one' (against mu)
  function tTest(a, b, { kind = 'welch', mu = 0, level = 0.95 } = {}) {
    let est, se, df, d, n;
    if (kind === 'one' || kind === 'paired') {
      let v;
      if (kind === 'paired') { const [x, y] = pairs(a, b); v = x.map((q, i) => q - y[i]); } else v = clean(a);
      need(v, 2, kind === 'paired' ? 'A paired test' : 'The test');
      est = mean(v) - mu; se = sem(v); df = v.length - 1; d = est / sd(v); n = [v.length];
    } else {
      const x = need(clean(a), 2), y = need(clean(b), 2), vx = variance(x), vy = variance(y), nx = x.length, ny = y.length;
      const pooled = ((nx - 1) * vx + (ny - 1) * vy) / (nx + ny - 2);
      est = mean(x) - mean(y) - mu; n = [nx, ny]; d = est / Math.sqrt(pooled);
      if (kind === 'student') { se = Math.sqrt(pooled * (1 / nx + 1 / ny)); df = nx + ny - 2; } else { const p = vx / nx, q = vy / ny; se = Math.sqrt(p + q); df = (p + q) ** 2 / (p ** 2 / (nx - 1) + q ** 2 / (ny - 1)); }
    }
    if (!(se > 0)) fail('All values are the same, so there is no spread to test against.');
    const t = est / se, h = qt(1 - (1 - level) / 2, df) * se;
    return { stat: t, df, p: t2(t, df), estimate: est + mu, ci: [est + mu - h, est + mu + h], d, n };
  }
  // how often each rank sum turns up: numbers of ways, for n of m+n values (no ties)
  function rankSumWays(m, n) {
    const top = m * n, w = Array.from({ length: m + 1 }, () => new Float64Array(top + 1));
    w[0][0] = 1;
    for (let k = 1; k <= m + n; k++) for (let i = Math.min(k, m); i >= 1; i--) for (let u = top; u >= 0; u--) { const from = u - (k - i); if (from >= 0) w[i][u] += w[i - 1][from]; }
    return w[m];
  }
  function mannWhitney(a, b) {
    const x = need(clean(a), 1), y = need(clean(b), 1), m = x.length, n = y.length, { r, ties } = ranks([...x, ...y]);
    const W = sum(r.slice(0, m)) - m * (m + 1) / 2, exact = m < 50 && n < 50 && !ties.length;
    let p;
    if (exact) {
      const w = rankSumWays(m, n), all = sum(w), lo = sum(w.slice(0, Math.floor(W) + 1)) / all, hi = sum(w.slice(Math.floor(W))) / all;
      p = Math.min(1, 2 * Math.min(lo, hi));
    } else {
      const N = m + n, s = Math.sqrt((m * n / 12) * (N + 1 - tieSum(ties) / (N * (N - 1)))), z = W - m * n / 2;
      if (!(s > 0)) fail('All values are the same.');
      p = 2 * upperZ(Math.max(0, Math.abs(z) - 0.5) / s);
    }
    return { stat: W, p: clamp01(p), exact, r: 2 * W / (m * n) - 1, n: [m, n] };
  }
  function wilcoxonSigned(a, b) {
    const [x, y] = pairs(a, b), all = x.map((v, i) => v - y[i]), d = all.filter((v) => v !== 0), n = d.length;
    if (!n) fail('Every pair is the same, so there is nothing to test.');
    const { r, ties } = ranks(d.map(Math.abs)), V = sum(r.filter((_, i) => d[i] > 0)), exact = n < 50 && !ties.length && d.length === all.length;
    let p;
    if (exact) {
      const top = n * (n + 1) / 2, w = new Float64Array(top + 1); w[0] = 1;
      for (let k = 1; k <= n; k++) for (let v = top; v >= k; v--) w[v] += w[v - k];
      const tot = 2 ** n, lo = sum(w.slice(0, V + 1)) / tot, hi = sum(w.slice(V)) / tot;
      p = Math.min(1, 2 * Math.min(lo, hi));
    } else {
      const z = V - n * (n + 1) / 4, s = Math.sqrt(n * (n + 1) * (2 * n + 1) / 24 - tieSum(ties) / 48);
      p = 2 * upperZ(Math.max(0, Math.abs(z) - 0.5) / s);
    }
    return { stat: V, p: clamp01(p), exact, n: [all.length], zeros: all.length - n };
  }
  function fVariances(a, b) {
    const x = need(clean(a), 2), y = need(clean(b), 2), f = variance(x) / variance(y), p = fUpper(f, x.length - 1, y.length - 1);
    return { stat: f, df: [x.length - 1, y.length - 1], p: 2 * Math.min(p, 1 - p) };
  }
  function ksTwo(a, b) {
    const x = sorted(need(clean(a), 1)), y = sorted(need(clean(b), 1)), m = x.length, n = y.length;
    let i = 0, j = 0, d = 0;
    while (i < m && j < n) { const v = Math.min(x[i], y[j]); while (i < m && x[i] === v) i++; while (j < n && y[j] === v) j++; d = Math.max(d, Math.abs(i / m - j / n)); }
    const tied = new Set([...x, ...y]).size < m + n, exact = !tied && m * n < 10000;
    let p;
    if (exact) { // the share of paths that stay inside d
      const q = (0.5 + Math.floor(d * m * n - 1e-7)) / (m * n), u = new Float64Array(n + 1);
      for (let c = 0; c <= n; c++) u[c] = c / n > q ? 0 : 1;
      for (let r = 1; r <= m; r++) { const w = r / (r + n); u[0] = r / m > q ? 0 : w * u[0]; for (let c = 1; c <= n; c++) u[c] = Math.abs(r / m - c / n) > q ? 0 : w * u[c] + u[c - 1]; }
      p = 1 - u[n];
    } else { const z = d * Math.sqrt(m * n / (m + n)); p = 0; for (let k = 1; k < 200; k++) p += 2 * (-1) ** (k - 1) * Math.exp(-2 * k * k * z * z); }
    return { stat: d, p: clamp01(p), exact, n: [m, n] };
  }

  // ---------- several groups ----------
  function groupsOf(list, least = 2) {
    const g = list.map(clean).filter((v) => v.length);
    if (g.length < 2) fail('This needs at least two groups with numbers.');
    if (g.some((v) => v.length < least)) fail(`Each group needs at least ${least} numbers.`);
    return g;
  }
  function anova(list) {
    const g = groupsOf(list, 1), all = g.flat(), N = all.length, k = g.length, m = mean(all);
    if (N <= k) fail('There are not enough numbers: at least one group needs two.');
    const between = sum(g.map((v) => v.length * (mean(v) - m) ** 2)), within = sum(g.map((v) => ss(v))), d1 = k - 1, d2 = N - k, ms = within / d2;
    if (!(within > 0)) fail('The values inside each group are all the same, so there is no spread to test against.');
    const f = between / d1 / ms;
    return { stat: f, df: [d1, d2], p: fUpper(f, d1, d2), ss: [between, within], ms: [between / d1, ms], eta2: between / (between + within), omega2: Math.max(0, (between - d1 * ms) / (between + within + ms)), n: g.map((v) => v.length) };
  }
  function welchAnova(list) {
    const g = groupsOf(list), k = g.length, w = g.map((v) => v.length / variance(v));
    if (w.some((x) => !Number.isFinite(x))) fail('One group has no spread (all values the same).');
    const W = sum(w), m = sum(g.map((v, i) => w[i] * mean(v))) / W, tmp = sum(g.map((v, i) => (1 - w[i] / W) ** 2 / (v.length - 1))) / (k * k - 1);
    const f = sum(g.map((v, i) => w[i] * (mean(v) - m) ** 2)) / ((k - 1) * (1 + 2 * (k - 2) * tmp)), d2 = 1 / (3 * tmp);
    return { stat: f, df: [k - 1, d2], p: fUpper(f, k - 1, d2) };
  }
  function kruskal(list) {
    const g = groupsOf(list, 1), all = g.flat(), N = all.length, { r, ties } = ranks(all);
    let at = 0;
    const h = sum(g.map((v) => { const s = sum(r.slice(at, at + v.length)); at += v.length; return s * s / v.length; })), H = (12 * h / (N * (N + 1)) - 3 * (N + 1)) / (1 - tieSum(ties) / (N ** 3 - N));
    if (!Number.isFinite(H)) fail('All values are the same.');
    return { stat: H, df: g.length - 1, p: chiUpper(H, g.length - 1), epsilon2: H / (N - 1) };
  }
  // rows that hold a number in every group: the same subject in each
  const fullRows = (list) => { const n = Math.min(...list.map((v) => v.length)), out = []; for (let i = 0; i < n; i++) if (list.every((v) => isNum(v[i]))) out.push(list.map((v) => v[i])); return out; };
  function friedman(list) {
    const rows = fullRows(list), n = rows.length, k = list.length;
    if (n < 2 || k < 2) fail('This needs at least two rows that are filled in every column.');
    const rk = rows.map((r) => ranks(r)), col = list.map((_, j) => sum(rk.map((x) => x.r[j]))), t = sum(rk.map((x) => tieSum(x.ties)));
    const q = 12 * sum(col.map((c) => (c - n * (k + 1) / 2) ** 2)) / (n * k * (k + 1) - t / (k - 1));
    return { stat: q, df: k - 1, p: chiUpper(q, k - 1), w: q / (n * (k - 1)), n };
  }
  function repeated(list) {
    const rows = fullRows(list), n = rows.length, k = list.length;
    if (n < 2 || k < 2) fail('This needs at least two rows that are filled in every column.');
    const all = rows.flat(), m = mean(all), cm = list.map((_, j) => mean(rows.map((r) => r[j]))), rm = rows.map(mean);
    const sc = n * sum(cm.map((x) => (x - m) ** 2)), sr = k * sum(rm.map((x) => (x - m) ** 2)), se = ss(all, m) - sc - sr, d1 = k - 1, d2 = (k - 1) * (n - 1), f = sc / d1 / (se / d2);
    // Greenhouse-Geisser: how far the differences are from equal spread
    const cov = cm.map((a, i) => cm.map((b, j) => sum(rows.map((r) => (r[i] - a) * (r[j] - b))) / (n - 1))), avg = mean(cov.flat()), rowM = cov.map(mean);
    const dc = cov.map((r, i) => r.map((x, j) => x - rowM[i] - rowM[j] + avg)), eps = Math.min(1, sum(dc.map((r, i) => r[i])) ** 2 / ((k - 1) * sum(dc.flat().map((x) => x * x))));
    return { stat: f, df: [d1, d2], p: fUpper(f, d1, d2), eps, pGG: fUpper(f, d1 * eps, d2 * eps), eta2: sc / (sc + se), n };
  }
  function levene(list, center = median) {
    const g = groupsOf(list), r = anova(g.map((v) => { const c = center(v); return v.map((x) => Math.abs(x - c)); }));
    return { stat: r.stat, df: r.df, p: r.p };
  }
  function bartlett(list) {
    const g = groupsOf(list), k = g.length, N = sum(g.map((v) => v.length)), v = g.map(variance), sp = sum(g.map((x, i) => (x.length - 1) * v[i])) / (N - k);
    const q = ((N - k) * Math.log(sp) - sum(g.map((x, i) => (x.length - 1) * Math.log(v[i])))) / (1 + (sum(g.map((x) => 1 / (x.length - 1))) - 1 / (N - k)) / (3 * (k - 1)));
    return { stat: q, df: k - 1, p: chiUpper(q, k - 1) };
  }
  const POST = { tukey: 'Tukey HSD', games: 'Games–Howell', dunnett: 'Dunnett', holm: 't tests, Holm', bonferroni: 't tests, Bonferroni', bh: 't tests, Benjamini–Hochberg', none: 't tests, not adjusted', welch: 'Welch t tests, Holm', dunn: 'Dunn, Holm', mw: 'Mann–Whitney, Holm', paired: 'Paired t tests, Holm' };
  /* Which groups differ. `control` (an index) keeps only the comparisons with that group; Dunnett needs one.
     Gives [{ a, b, diff, stat, p, lo, hi }], a and b indexes in `list`, diff = b − a. */
  function posthoc(list, how = 'tukey', { control = null } = {}) {
    const raw = list.map((v) => v || []), g = raw.map(clean), at = g.map((v, i) => i).filter((i) => g[i].length > 1);
    if (at.length < 2) fail('This needs at least two groups with two numbers or more.');
    if (how === 'dunnett' && control === null) control = at[0];
    const cmp = [];
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) { const a = at[i], b = at[j]; if (control === null) cmp.push([a, b]); else if (a === control) cmp.push([a, b]); else if (b === control) cmp.push([b, a]); }
    if (!cmp.length) fail('The group to compare with has too few numbers.');
    const used = at.map((i) => g[i]), k = used.length, N = sum(used.map((v) => v.length)), df = N - k, ms = sum(used.map((v) => ss(v))) / df;
    const basic = (a, b) => ({ a, b, diff: mean(g[b]) - mean(g[a]) });
    const adj = (rows, by) => { const p = adjust(rows.map((r) => r.p), by); return rows.map((r, i) => ({ ...r, p: p[i] })); };
    if (['tukey', 'dunnett', 'holm', 'bonferroni', 'bh', 'none'].includes(how) && !(ms > 0)) fail('The values inside each group are all the same.');
    const same = how === 'tukey' ? critical((x) => tukeyUpper(x, k, df)) : 0; // one for all pairs: they share the error
    if (how === 'tukey' || how === 'games') return cmp.map(([a, b]) => {
      const r = basic(a, b), na = g[a].length, nb = g[b].length, va = variance(g[a]) / na, vb = variance(g[b]) / nb;
      const se = how === 'tukey' ? Math.sqrt(ms / 2 * (1 / na + 1 / nb)) : Math.sqrt((va + vb) / 2), d = how === 'tukey' ? df : (va + vb) ** 2 / (va ** 2 / (na - 1) + vb ** 2 / (nb - 1));
      const q = Math.abs(r.diff) / se, crit = same || critical((x) => tukeyUpper(x, k, d));
      return { ...r, stat: q, p: tukeyUpper(q, k, d), lo: r.diff - crit * se, hi: r.diff + crit * se };
    });
    if (how === 'dunnett') {
      const n0 = g[control].length, l = cmp.map(([, b]) => Math.sqrt(g[b].length / (g[b].length + n0))), crit = critical((x) => dunnettUpper(x, l, df));
      return cmp.map(([a, b]) => { const r = basic(a, b), se = Math.sqrt(ms * (1 / n0 + 1 / g[b].length)), t = r.diff / se; return { ...r, stat: t, p: dunnettUpper(t, l, df), lo: r.diff - crit * se, hi: r.diff + crit * se }; });
    }
    if (how === 'dunn') {
      const { r: rk, ties } = ranks(used.flat()), mr = {}; let p = 0;
      at.forEach((i) => { mr[i] = mean(rk.slice(p, p + g[i].length)); p += g[i].length; });
      const v = N * (N + 1) / 12 - tieSum(ties) / (12 * (N - 1));
      return adj(cmp.map(([a, b]) => { const z = (mr[b] - mr[a]) / Math.sqrt(v * (1 / g[a].length + 1 / g[b].length)); return { ...basic(a, b), stat: z, p: 2 * upperZ(Math.abs(z)) }; }), 'holm');
    }
    if (how === 'mw') return adj(cmp.map(([a, b]) => { const r = mannWhitney(g[a], g[b]); return { ...basic(a, b), stat: r.stat, p: r.p }; }), 'holm');
    if (how === 'paired') return adj(cmp.map(([a, b]) => { const r = tTest(raw[b], raw[a], { kind: 'paired' }); return { a, b, diff: r.estimate, stat: r.stat, p: r.p, lo: r.ci[0], hi: r.ci[1] }; }), 'holm');
    if (how === 'welch') return adj(cmp.map(([a, b]) => { const r = tTest(g[b], g[a]); return { ...basic(a, b), stat: r.stat, p: r.p, lo: r.ci[0], hi: r.ci[1] }; }), 'holm');
    return adj(cmp.map(([a, b]) => { const r = basic(a, b), t = r.diff / Math.sqrt(ms * (1 / g[a].length + 1 / g[b].length)); return { ...r, stat: t, p: t2(t, df) }; }), how);
  }

  // ---------- linear models ----------
  // least squares by Householder reflections: X is rows of predictors, the first usually 1
  function ols(X, y) {
    const n = X.length, p = X[0].length, A = X.map((r) => Float64Array.from(r)), b = Float64Array.from(y), size = X[0].map((_, j) => Math.sqrt(sum(X.map((r) => r[j] ** 2))));
    for (let j = 0; j < p; j++) {
      let s = 0; for (let i = j; i < n; i++) s += A[i][j] ** 2;
      s = Math.sqrt(s);
      if (s <= 1e-10 * (size[j] || 1)) return null; // this column says nothing the others do not
      if (A[j][j] > 0) s = -s;
      const v0 = A[j][j] - s; A[j][j] = s;
      const v = new Float64Array(n); v[j] = v0; for (let i = j + 1; i < n; i++) { v[i] = A[i][j]; A[i][j] = 0; }
      const vv = v.reduce((a, x) => a + x * x, 0);
      const turn = (get, set) => { let d = 0; for (let i = j; i < n; i++) d += v[i] * get(i); d *= 2 / vv; for (let i = j; i < n; i++) set(i, get(i) - d * v[i]); };
      for (let c = j + 1; c < p; c++) turn((i) => A[i][c], (i, x) => { A[i][c] = x; });
      turn((i) => b[i], (i, x) => { b[i] = x; });
    }
    const beta = new Array(p).fill(0);
    for (let j = p - 1; j >= 0; j--) { let s = b[j]; for (let c = j + 1; c < p; c++) s -= A[j][c] * beta[c]; beta[j] = s / A[j][j]; }
    let rss = 0; for (let i = p; i < n; i++) rss += b[i] ** 2;
    // (X'X)^-1 = R^-1 R^-T
    const Ri = Array.from({ length: p }, () => new Array(p).fill(0));
    for (let j = 0; j < p; j++) { Ri[j][j] = 1 / A[j][j]; for (let i = j - 1; i >= 0; i--) { let s = 0; for (let c = i + 1; c <= j; c++) s += A[i][c] * Ri[c][j]; Ri[i][j] = -s / A[i][i]; } }
    const inv = Ri.map((r, i) => Ri.map((q, j) => { let s = 0; for (let c = Math.max(i, j); c < p; c++) s += r[c] * q[c]; return s; }));
    return { beta, rss, df: n - p, inv };
  }
  /* y from one or more x: xs is a list of columns. degree > 1 (with one x) is a polynomial. */
  function regression(xs, yRaw, { degree = 1, names = [] } = {}) {
    const keep = []; for (let i = 0; i < yRaw.length; i++) if (isNum(yRaw[i]) && xs.every((x) => isNum(x[i]))) keep.push(i);
    const y = keep.map((i) => yRaw[i]), n = y.length, one = xs.length === 1, p = one ? degree + 1 : xs.length + 1;
    if (n <= p) fail(`This needs more than ${p} complete rows.`);
    const row = (i) => (one ? Array.from({ length: degree + 1 }, (_, d) => xs[0][i] ** d) : [1, ...xs.map((x) => x[i])]), f = ols(keep.map(row), y);
    if (!f) fail(one ? 'All x values are the same.' : 'Two of the columns say the same thing, so their effects cannot be told apart.');
    const tss = ss(y), s2 = f.rss / f.df, r2 = tss > 0 ? 1 - f.rss / tss : NaN, F = ((tss - f.rss) / (p - 1)) / s2, crit = qt(0.975, f.df);
    const label = (j) => (j === 0 ? 'Intercept' : one ? (j === 1 ? names[0] || 'x' : `${names[0] || 'x'}^${j}`) : names[j - 1] || `x${j}`);
    const coef = f.beta.map((b, j) => { const se = Math.sqrt(s2 * f.inv[j][j]), t = b / se; return { name: label(j), value: b, se, t, p: t2(t, f.df), lo: b - crit * se, hi: b + crit * se }; });
    const at = (x) => { const v = one ? Array.from({ length: degree + 1 }, (_, d) => x ** d) : [1, ...x], m = sum(v.map((q, j) => q * f.beta[j])), h = crit * Math.sqrt(s2 * sum(v.map((q, i) => q * sum(v.map((w, j) => w * f.inv[i][j]))))); return { y: m, lo: m - h, hi: m + h }; };
    return { coef, r2, adjR2: 1 - (1 - r2) * (n - 1) / f.df, stat: F, df: [p - 1, f.df], p: fUpper(F, p - 1, f.df), s: Math.sqrt(s2), n, dropped: yRaw.length - n, at, residuals: keep.map((i, k) => y[k] - at(one ? xs[0][i] : xs.map((x) => x[i])).y), fitted: keep.map((i) => at(one ? xs[0][i] : xs.map((x) => x[i])).y) };
  }
  // two factors, each effect after the other (type II, as car::Anova does), with their interaction
  function twoWay(y0, a0, b0) {
    const keep = []; y0.forEach((v, i) => { if (isNum(v) && a0[i] !== '' && a0[i] != null && b0[i] !== '' && b0[i] != null) keep.push(i); });
    const y = keep.map((i) => y0[i]), a = keep.map((i) => String(a0[i])), b = keep.map((i) => String(b0[i])), A = [...new Set(a)], B = [...new Set(b)], n = y.length;
    if (A.length < 2 || B.length < 2) fail('Each of the two factors needs at least two different values.');
    const da = (i) => A.slice(1).map((l) => (a[i] === l ? 1 : 0)), db = (i) => B.slice(1).map((l) => (b[i] === l ? 1 : 0));
    const fit = (make) => ols(y.map((_, i) => [1, ...make(i)]), y), fa = fit(da), fb = fit(db), fab = fit((i) => [...da(i), ...db(i)]), full = fit((i) => { const p = da(i), q = db(i); return [...p, ...q, ...p.flatMap((u) => q.map((v) => u * v))]; });
    if (!full || !fab) fail('Some combinations of the two factors have no numbers, so they cannot be separated.');
    const inter = full.df > 0, err = inter ? full : fab, ms = err.rss / err.df;
    if (!(err.df > 0) || !(ms > 0)) fail('There are not enough repeated values to judge the spread.');
    const line = (name, s, df) => ({ name, ss: s, df, stat: s / df / ms, p: fUpper(s / df / ms, df, err.df), eta2: s / (s + err.rss) });
    return { rows: [line('A', fb.rss - fab.rss, A.length - 1), line('B', fa.rss - fab.rss, B.length - 1), ...(inter ? [line('A × B', fab.rss - full.rss, (A.length - 1) * (B.length - 1))] : [])], error: { ss: err.rss, df: err.df, ms }, n, levels: [A, B] };
  }

  // ---------- together: correlation ----------
  function pearson(a, b, level = 0.95) {
    const [x, y] = pairs(a, b), n = need(x, 3, 'A correlation').length, mx = mean(x), my = mean(y), sx = ss(x), sy = ss(y);
    if (!(sx > 0) || !(sy > 0)) fail('One of the columns has only one value, so it cannot go together with anything.');
    const r = Math.max(-1, Math.min(1, sum(x.map((v, i) => (v - mx) * (y[i] - my))) / Math.sqrt(sx * sy))), t = r * Math.sqrt((n - 2) / (1 - r * r)), z = Math.atanh(r), h = qnorm(1 - (1 - level) / 2) / Math.sqrt(n - 3);
    return { r, stat: t, df: n - 2, p: Math.abs(r) === 1 ? 0 : t2(t, n - 2), ci: n > 3 ? [Math.tanh(z - h), Math.tanh(z + h)] : [NaN, NaN], n };
  }
  // P(sum of squared rank differences >= s): counted for n up to 9, else the Edgeworth series R uses
  function spearmanUpper(s, n) {
    if (n <= 9) {
      let hit = 0, all = 0; const used = new Array(n).fill(false);
      const go = (i, d) => { if (i === n) { all++; if (d >= s) hit++; return; } for (let k = 0; k < n; k++) if (!used[k]) { used[k] = true; go(i + 1, d + (i - k) ** 2); used[k] = false; } };
      go(0, 0); return hit / all;
    }
    const b = 1 / n, x = (6 * (s - 1) * b / (n * n - 1) - 1) * Math.sqrt(1 / b - 1), y = x * x;
    const u = x * b * (0.2274 + b * (0.2531 + 0.1745 * b) + y * (-0.0758 + b * (0.1033 + 0.3932 * b) - y * b * (0.0879 + 0.0151 * b - y * (0.0072 - 0.0831 * b + y * b * (0.0131 - 4.6e-4 * y)))));
    return clamp01(u / Math.exp(y / 2) + upperZ(x));
  }
  function spearman(a, b) {
    const [x, y] = pairs(a, b), n = need(x, 3, 'A correlation').length, p = ranks(x), q = ranks(y), c = pearson(p.r, q.r), tied = p.ties.length || q.ties.length;
    if (tied || n > 1290) return { r: c.r, p: c.p, exact: false, n };
    const S = Math.round((n ** 3 - n) * (1 - c.r) / 6), mid = (n ** 3 - n) / 6;
    return { r: c.r, p: Math.min(1, 2 * (S > mid ? spearmanUpper(S, n) : 1 - spearmanUpper(S + 2, n))), exact: true, n };
  }
  function kendall(a, b) {
    const [x, y] = pairs(a, b), n = need(x, 3, 'A correlation').length, tx = ranks(x).ties, ty = ranks(y).ties;
    let s = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) s += Math.sign(x[i] - x[j]) * Math.sign(y[i] - y[j]);
    const n0 = n * (n - 1) / 2, c2 = (t) => sum(t.map((k) => k * (k - 1) / 2)), tau = s / Math.sqrt((n0 - c2(tx)) * (n0 - c2(ty)));
    if (!tx.length && !ty.length && n < 50) {
      const T = Math.round((tau + 1) * n0 / 2); let w = [1];
      for (let k = 2; k <= n; k++) { const v = new Array(w.length + k - 1).fill(0); for (let i = 0; i < w.length; i++) for (let j = 0; j < k; j++) v[i + j] += w[i] / k; w = v; }
      const lo = sum(w.slice(0, T + 1)), hi = sum(w.slice(T));
      return { r: tau, p: Math.min(1, 2 * Math.min(lo, hi)), exact: true, n };
    }
    const S3 = (t, f) => sum(t.map(f)), v0 = n * (n - 1) * (2 * n + 5), vt = S3(tx, (k) => k * (k - 1) * (2 * k + 5)), vu = S3(ty, (k) => k * (k - 1) * (2 * k + 5));
    const v = (v0 - vt - vu) / 18 + S3(tx, (k) => k * (k - 1)) * S3(ty, (k) => k * (k - 1)) / (2 * n * (n - 1)) + S3(tx, (k) => k * (k - 1) * (k - 2)) * S3(ty, (k) => k * (k - 1) * (k - 2)) / (9 * n * (n - 1) * (n - 2));
    return { r: tau, p: 2 * upperZ(Math.abs(s) / Math.sqrt(v)), exact: false, n };
  }

  // ---------- counts ----------
  const FISHER_MAX = 5e5; // steps before it is simulated instead: well under a second
  const FISHER_SIM = 200000;
  // the same numbers each time: a result must not change when it is worked out again
  function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function counts(tab) {
    const t = tab.filter((r) => r.some((v) => v > 0));
    if (t.flat().some((v) => !isNum(v) || v < 0 || Math.abs(v - Math.round(v)) > 1e-9)) fail('This test is for counts: whole numbers from 0 up, in every cell.');
    const keep = (t[0] || []).map((_, j) => t.some((r) => r[j] > 0)), out = t.map((r) => r.filter((_, j) => keep[j]).map(Math.round));
    if (out.length < 2 || out[0].length < 2) fail('This needs a table with at least two rows and two columns that are not all zero.');
    return out;
  }
  function fisher(tab) {
    const t = counts(tab), R = t.map(sum), C = t[0].map((_, j) => sum(t.map((r) => r[j]))), N = sum(R);
    if (t.length === 2 && t[0].length === 2) {
      const x = t[0][0], m = C[0], n = C[1], k = R[0], lo = Math.max(0, k - n), hi = Math.min(k, m), sup = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), ld = sup.map((v) => lchoose(m, v) + lchoose(n, k - v));
      const at = (or) => { const l = ld.map((v, i) => v + Math.log(or) * sup[i]), top = Math.max(...l), e = l.map((v) => Math.exp(v - top)), s = sum(e); return e.map((v) => v / s); };
      const d = at(1), px = d[x - lo], p = sum(d.filter((v) => v <= px * (1 + 1e-7)));
      const seek = (f, target) => Math.exp(solve((l) => f(Math.exp(l)), target, -40, 40)), up = (or) => sum(at(or).filter((_, i) => sup[i] >= x)), down = (or) => -sum(at(or).filter((_, i) => sup[i] <= x)), avg = (or) => sum(at(or).map((v, i) => v * sup[i]));
      const or = x === lo ? 0 : x === hi ? Infinity : seek(avg, x);
      return { p: clamp01(p), or, ci: [x === lo ? 0 : seek(up, 0.025), x === hi ? Infinity : seek(down, -0.025)], exact: true, n: N };
    }
    const fixed = sum(R.map(lfact)) + sum(C.map(lfact)) - lfact(N), obs = fixed - sum(t.flat().map(lfact)), limit = obs + 1e-7;
    // Column by column. What is still to come depends only on what is left in each row, so tables with
    // the same remainder go on together; and where every ending is rarer than the one seen, or none
    // is, the rest is known without looking (Mehta and Patel's network)
    const last = C.length - 1; let work = 0, over = false;
    const nextOf = (left, j) => { // [what is left after column j, how much this column adds to the log chance, how often]
      const out = new Map(), put = (i, want, rest, l) => {
        if (over) return;
        if (i === left.length - 1) { if (want > left[i]) return; if (++work > FISHER_MAX) { over = true; return; } const to = [...rest, left[i] - want].sort((a, b) => a - b), v = l - lfact(want), key = `${to.join()}|${v.toFixed(9)}`, was = out.get(key); if (was) was[2]++; else out.set(key, [to, v, 1]); return; }
        let after = 0; for (let k = i + 1; k < left.length; k++) after += left[k];
        for (let v = Math.max(0, want - after); v <= Math.min(left[i], want); v++) put(i + 1, want - v, [...rest, left[i] - v], l - lfact(v));
      };
      put(0, C[j], [], 0);
      return [...out.values()];
    };
    const memo = new Map();
    const node = (left, j) => { // its ways on, the likeliest and the rarest ending, and the sum of all endings
      const key = `${j}|${left.join()}`; if (memo.has(key)) return memo.get(key);
      const own = -sum(left.map(lfact)); let r;
      if (over) return { hi: 0, lo: 0, all: 0 };
      if (j === last) r = { hi: own, lo: own, all: own }; else {
        const go = nextOf(left, j).map(([to, l, k]) => ({ at: node(to, j + 1), l, k }));
        r = { go, hi: go.reduce((m, g) => Math.max(m, g.l + g.at.hi), -Infinity), lo: go.reduce((m, g) => Math.min(m, g.l + g.at.lo), Infinity), all: lfact(sum(left)) - sum(C.slice(j).map(lfact)) + own };
      }
      memo.set(key, r); return r;
    };
    const small = (r, l) => { // the chance of the endings from here that are as rare as the one seen
      if (l + r.hi <= limit) return Math.exp(l + r.all);
      if (l + r.lo > limit || !r.go) return 0;
      const key = l.toFixed(8); r.seen = r.seen || new Map(); if (r.seen.has(key)) return r.seen.get(key);
      if (++work > FISHER_MAX * 2) over = true;
      let q = 0; if (!over) for (const g of r.go) q += g.k * small(g.at, l + g.l);
      r.seen.set(key, q); return q;
    };
    const start = node([...R].sort((a, b) => a - b), 0), p = over ? 0 : small(start, fixed);
    if (!over) return { p: clamp01(p), exact: true, n: N };
    const sims = Math.min(FISHER_SIM, Math.ceil(3e7 / N));
    const rnd = dice(20261224), deck = C.flatMap((c, j) => new Array(c).fill(j)); let hit = 0;
    for (let k = 0; k < sims; k++) {
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), q = deck[i]; deck[i] = deck[j]; deck[j] = q; }
      let at = 0, l = fixed; for (const r of R) { const c = new Array(C.length).fill(0); for (let i = 0; i < r; i++) c[deck[at++]]++; for (const v of c) l -= lfact(v); }
      if (l <= limit) hit++;
    }
    return { p: (hit + 1) / (sims + 1), exact: false, simulated: sims, n: N };
  }
  function chiSquare(tab, { yates = true } = {}) {
    const t = counts(tab), R = t.map(sum), C = t[0].map((_, j) => sum(t.map((r) => r[j]))), N = sum(R), E = R.map((r) => C.map((c) => r * c / N)), two = t.length === 2 && t[0].length === 2;
    const y = two && yates ? Math.min(0.5, ...t.flatMap((r, i) => r.map((v, j) => Math.abs(v - E[i][j])))) : 0, q = sum(t.flatMap((r, i) => r.map((v, j) => (Math.abs(v - E[i][j]) - y) ** 2 / E[i][j]))), df = (R.length - 1) * (C.length - 1);
    const raw = sum(t.flatMap((r, i) => r.map((v, j) => (v - E[i][j]) ** 2 / E[i][j])));
    return { stat: q, df, p: chiUpper(q, df), expected: E, small: E.flat().filter((e) => e < 5).length, v: Math.sqrt(raw / (N * (Math.min(R.length, C.length) - 1))), yates: two && yates, n: N };
  }
  function goodness(obs, share) {
    const o = clean(obs), n = sum(o), w = share && clean(share).length === o.length ? clean(share) : o.map(() => 1), s = sum(w), e = w.map((v) => n * v / s);
    if (o.length < 2) fail('This needs at least two counts.');
    if (e.some((v) => !(v > 0))) fail('Every expected number has to be above zero.');
    const q = sum(o.map((v, i) => (v - e[i]) ** 2 / e[i]));
    return { stat: q, df: o.length - 1, p: chiUpper(q, o.length - 1), expected: e, small: e.filter((v) => v < 5).length, n };
  }
  function mcnemar(tab) {
    if (tab.length !== 2 || tab.some((r) => r.length !== 2)) fail('McNemar needs a table of two by two.');
    const b = tab[0][1], c = tab[1][0], n = b + c;
    if (!(n > 0)) fail('Nobody changed, so there is nothing to test.');
    const q = Math.max(0, Math.abs(b - c) - 1) ** 2 / n;
    return { stat: q, df: 1, p: chiUpper(q, 1), exactP: binomial(b, n, 0.5).p, n: sum(tab.flat()) };
  }
  function binomial(x, n, p0 = 0.5) {
    if (!(n > 0) || x < 0 || x > n || Math.round(x) !== x || Math.round(n) !== n) fail('This needs whole numbers: how many, out of how many.');
    if (!(p0 > 0 && p0 < 1)) fail('The expected share has to be between 0 and 1.');
    const d = Array.from({ length: n + 1 }, (_, k) => Math.exp(lchoose(n, k) + k * Math.log(p0) + (n - k) * Math.log1p(-p0)));
    return { estimate: x / n, p: clamp01(sum(d.filter((v) => v <= d[x] * (1 + 1e-7)))), ci: [x === 0 ? 0 : qbeta(0.025, x, n - x + 1), x === n ? 1 : qbeta(0.975, x + 1, n - x)], n };
  }

  // ---------- is it normal? are there outliers? ----------
  // Shapiro-Wilk, Royston 1995 (AS R94)
  function shapiro(raw) {
    const x = sorted(clean(raw)), n = x.length;
    if (n < 3 || n > 5000) fail('Shapiro–Wilk needs 3 to 5,000 numbers.');
    if (x[0] === x[n - 1]) fail('All values are the same.');
    const poly = (c, v) => c.reduceRight((a, k) => a * v + k, 0), half = Math.floor(n / 2), a = new Array(half + 1).fill(0);
    if (n === 3) a[1] = Math.SQRT1_2;
    else {
      const m = [0]; let s2 = 0; for (let i = 1; i <= half; i++) { m[i] = qnorm((i - 0.375) / (n + 0.25)); s2 += m[i] ** 2; }
      s2 *= 2; const rs = 1 / Math.sqrt(n), sq = Math.sqrt(s2), a1 = poly([0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056], rs) - m[1] / sq; let from, fac;
      if (n > 5) { const a2 = -m[2] / sq + poly([0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633], rs); from = 3; fac = Math.sqrt((s2 - 2 * m[1] ** 2 - 2 * m[2] ** 2) / (1 - 2 * a1 ** 2 - 2 * a2 ** 2)); a[2] = a2; } else { from = 2; fac = Math.sqrt((s2 - 2 * m[1] ** 2) / (1 - 2 * a1 ** 2)); }
      a[1] = a1; for (let i = from; i <= half; i++) a[i] = -m[i] / fac;
    }
    let top = 0; for (let i = 1; i <= half; i++) top += a[i] * (x[n - i] - x[i - 1]);
    const w = Math.min(1, top ** 2 / ss(x)), lw = Math.log(1 - w), ln = Math.log(n);
    if (n === 3) return { stat: w, p: clamp01(1.90985931710274 * (Math.asin(Math.sqrt(w)) - 1.0471975511966)), n };
    let z;
    if (n <= 11) { const g = poly([-2.273, 0.459], n); if (lw >= g) return { stat: w, p: 1e-99, n }; z = (-Math.log(g - lw) - poly([0.544, -0.39978, 0.025054, -6.714e-4], n)) / Math.exp(poly([1.3822, -0.77857, 0.062767, -0.0020322], n)); } else z = (lw - poly([-1.5861, -0.31082, -0.083751, 0.0038915], ln)) / Math.exp(poly([-0.4803, -0.082676, 0.0030302], ln));
    return { stat: w, p: upperZ(z), n };
  }
  function grubbs(raw) {
    const v = need(clean(raw), 3, 'Grubbs’ test'), m = mean(v), s = sd(v), n = v.length;
    if (!(s > 0)) fail('All values are the same.');
    const far = v.reduce((a, b) => (Math.abs(b - m) > Math.abs(a - m) ? b : a)), g = Math.abs(far - m) / s, q = g * g * n * (n - 2) / ((n - 1) ** 2 - n * g * g);
    return { value: far, stat: g, p: q > 0 ? Math.min(1, n * t2(Math.sqrt(q), n - 2)) : 0, n };
  }
  const tukeyFence = (raw) => { const v = clean(raw), a = quantile(v, 0.25), b = quantile(v, 0.75), i = 1.5 * (b - a); return [a - i, b + i]; };

  // ---------- curves ----------
  const guess = (x, y) => ({ lo: Math.min(...y), hi: Math.max(...y), x0: Math.min(...x), x1: Math.max(...x), near: (t) => { let b = 0; for (let i = 1; i < y.length; i++) if (Math.abs(y[i] - t) < Math.abs(y[b] - t)) b = i; return x[b]; } });
  const slopeGuess = (x, y) => { const f = ols(x.map((v) => [1, v]), y); return f ? f.beta : [mean(y), 0]; };
  const MODELS = {
    exp: { name: 'Exponential', text: 'y = A·e^(k·x)', pars: ['A', 'k'], f: ([a, k], x) => a * Math.exp(k * x), start: (x, y) => { const ok = y.every((v) => v > 0), b = ok ? slopeGuess(x, y.map(Math.log)) : [0, 0.1]; return ok ? [Math.exp(b[0]), b[1]] : [mean(y) || 1, 0.1 / (Math.max(...x) || 1)]; } },
    decay: { name: 'One-phase to a plateau', text: 'y = P + (Y0 − P)·e^(−k·x)', pars: ['Y0', 'Plateau', 'k'], f: ([a, p, k], x) => p + (a - p) * Math.exp(-k * x), start: (x, y) => { const g = guess(x, y); return [y[0], y[y.length - 1], 2 / (g.x1 - g.x0 || 1)]; } },
    logistic: { name: 'Logistic growth', text: 'y = K / (1 + e^(−r·(x − m)))', pars: ['K', 'r', 'm'], f: ([k, r, m], x) => k / (1 + Math.exp(-r * (x - m))), start: (x, y) => { const g = guess(x, y); return [g.hi * 1.05, 4 / (g.x1 - g.x0 || 1), g.near(g.hi / 2)]; } },
    growth: { name: 'Logistic growth with a base', text: 'y = B + (K − B) / (1 + e^(−r·(x − m)))', pars: ['B', 'K', 'r', 'm'], f: ([b, k, r, m], x) => b + (k - b) / (1 + Math.exp(-r * (x - m))), start: (x, y) => { const g = guess(x, y); return [g.lo, g.hi, 6 / (g.x1 - g.x0 || 1), g.near((g.lo + g.hi) / 2)]; } },
    gompertz: { name: 'Gompertz growth', text: 'y = K·e^(−e^(−r·(x − m)))', pars: ['K', 'r', 'm'], f: ([k, r, m], x) => k * Math.exp(-Math.exp(-r * (x - m))), start: (x, y) => { const g = guess(x, y); return [g.hi * 1.05, 3 / (g.x1 - g.x0 || 1), g.near(g.hi / Math.E)]; } },
    mm: { name: 'Michaelis–Menten', text: 'y = Vmax·x / (Km + x)', pars: ['Vmax', 'Km'], f: ([v, k], x) => v * x / (k + x), start: (x, y) => { const g = guess(x, y); return [g.hi * 1.2, Math.max(1e-9, g.near(g.hi / 2))]; } },
    dose: { name: 'Dose–response (four parameters)', text: 'y = Bottom + (Top − Bottom) / (1 + (EC50 / x)^Hill)', pars: ['Bottom', 'Top', 'EC50', 'Hill'], positive: true, inside: (p) => p[2] > 0, f: ([b, t, c, h], x) => b + (t - b) / (1 + (c / x) ** h), start: (x, y) => { const g = guess(x, y), up = slopeGuess(x.map(Math.log), y)[1] >= 0; return [g.lo, g.hi, Math.max(1e-300, g.near((g.lo + g.hi) / 2)), up ? 1 : -1]; } },
  };
  // Levenberg-Marquardt; standard errors from the curve's own slopes at the end
  function curve(id, xRaw, yRaw) {
    const M = MODELS[id], [x0, y0] = pairs(xRaw, yRaw), use = x0.map((v, i) => i).filter((i) => !M.positive || x0[i] > 0), order = use.sort((a, b) => x0[a] - x0[b]), x = order.map((i) => x0[i]), y = order.map((i) => y0[i]), k = M.pars.length, n = x.length;
    if (n <= k) fail(`${M.name} needs more than ${k} points${M.positive ? ' with x above zero' : ''}.`);
    const rssOf = (p) => { let s = 0; for (let i = 0; i < n; i++) s += (y[i] - M.f(p, x[i])) ** 2; return s; };
    const jac = (p) => { const base = x.map((v) => M.f(p, v)); return { base, J: x.map((v, i) => p.map((q, j) => { const h = Math.max(1e-7 * Math.abs(q), 1e-9), up = [...p]; up[j] += h; const dn = [...p]; dn[j] -= h; const d = (M.f(up, v) - M.f(dn, v)) / (2 * h); return Number.isFinite(d) ? d : (M.f(up, v) - base[i]) / h; })) }; };
    let best = null;
    const s0 = M.start(x, y), tries = [s0, s0.map((v) => v * 1.5), s0.map((v) => v * 0.6), s0.map((v, j) => (j === k - 1 || j === 1 ? v * 0.3 : v)), s0.map((v, j) => (j === 1 || j === 2 ? v * 3 : v))];
    for (const st of tries) {
      let p = [...st], r = rssOf(p), lam = 1e-3, done = false;
      if (!Number.isFinite(r)) continue;
      for (let it = 0; it < 400 && !done; it++) {
        const { base, J } = jac(p), res = y.map((v, i) => v - base[i]), scale = p.map((_, j) => Math.sqrt(sum(J.map((q) => q[j] ** 2))) || 1);
        let moved = false;
        for (let g = 0; g < 14; g++) {
          const rows = J.map((q) => q.map((v, j) => v / scale[j])), aug = [...rows, ...p.map((_, j) => p.map((__, c) => (c === j ? Math.sqrt(lam) : 0)))], f = ols(aug, [...res, ...p.map(() => 0)]);
          if (!f || !f.beta.every(Number.isFinite)) { lam *= 10; continue; }
          const q = p.map((v, j) => v + f.beta[j] / scale[j]), rq = !M.inside || M.inside(q) ? rssOf(q) : Infinity;
          if (rq < r) { done = (r - rq) <= 1e-14 * r; p = q; r = rq; lam = Math.max(1e-12, lam / 5); moved = true; break; }
          lam *= 4;
        }
        if (!moved) done = true;
      }
      if (!best || r < best.r * (1 - 1e-9)) best = { p, r };
    }
    if (!best || !best.p.every(Number.isFinite)) fail(`${M.name} does not fit these numbers.`);
    const { J } = jac(best.p), o = ols(J, y.map(() => 0)), df = n - k, s2 = best.r / df, crit = qt(0.975, df);
    const coef = M.pars.map((name, j) => { const se = o ? Math.sqrt(s2 * o.inv[j][j]) : NaN; return { name, value: best.p[j], se, lo: best.p[j] - crit * se, hi: best.p[j] + crit * se }; });
    const at = (v) => { const m = M.f(best.p, v); if (!o) return { y: m, lo: NaN, hi: NaN }; const g = best.p.map((q, j) => { const h = Math.max(1e-7 * Math.abs(q), 1e-9), up = [...best.p], dn = [...best.p]; up[j] += h; dn[j] -= h; return (M.f(up, v) - M.f(dn, v)) / (2 * h); }), h = crit * Math.sqrt(s2 * sum(g.map((a, i) => a * sum(g.map((b, j) => b * o.inv[i][j]))))); return { y: m, lo: m - h, hi: m + h }; };
    return { model: id, name: M.name, text: M.text, coef, r2: 1 - best.r / ss(y), s: Math.sqrt(s2), df, n, at, certain: !!o };
  }
  // a smooth line through points without a formula: local straight lines (tricube weights)
  function loess(xRaw, yRaw, xs, span = 0.5) {
    const [x, y] = pairs(xRaw, yRaw), n = x.length, k = Math.max(3, Math.min(n, Math.ceil(span * n)));
    if (n < 4) fail('A smooth line needs at least 4 points.');
    return xs.map((at) => {
      const d = x.map((v) => Math.abs(v - at)), h = sorted(d)[k - 1] || 1e-12, w = d.map((v) => (v < h ? (1 - (v / h) ** 3) ** 3 : v === 0 ? 1 : 0)), W = sum(w), mx = sum(w.map((v, i) => v * x[i])) / W, my = sum(w.map((v, i) => v * y[i])) / W, sxx = sum(w.map((v, i) => v * (x[i] - mx) ** 2));
      return my + (sxx > 1e-12 * (1 + mx * mx) ? sum(w.map((v, i) => v * (x[i] - mx) * (y[i] - my))) / sxx * (at - mx) : 0);
    });
  }

  // ---------- growth curves ----------
  const GROWTH_WINDOW = 5; // points in the steepest stretch
  /* One well: final and highest reading, area under it, the steepest rise of ln(reading) over `window`
     points in a row, the doubling time from it, and the lag: where that line meets the start. */
  function growth(t0, y0, { window = GROWTH_WINDOW } = {}) {
    const [t, y] = pairs(t0, y0), n = t.length;
    if (n < 3) fail('A growth curve needs at least 3 readings.');
    let auc = 0; for (let i = 1; i < n; i++) auc += (t[i] - t[i - 1]) * (y[i] + y[i - 1]) / 2;
    const w = Math.max(3, Math.min(window, n)), out = { n, final: y[n - 1], max: y.reduce((a, b) => Math.max(a, b)), auc, rate: NaN, doubling: NaN, lag: NaN, tMax: t[y.indexOf(Math.max(...y))] };
    let best = null;
    for (let i = 0; i + w <= n; i++) {
      const ys = y.slice(i, i + w), ts = t.slice(i, i + w);
      if (ys.some((v) => !(v > 0))) continue;
      const f = ols(ts.map((v) => [1, v]), ys.map(Math.log));
      if (f && (!best || f.beta[1] > best.b[1])) best = { b: f.beta, at: [ts[0], ts[w - 1]] };
    }
    if (best) {
      out.rate = best.b[1]; out.at = best.at;
      if (out.rate > 0) { out.doubling = Math.LN2 / out.rate; const first = y.slice(0, Math.min(3, n)).filter((v) => v > 0); if (first.length) out.lag = Math.max(0, (Math.log(Math.min(...first)) - best.b[0]) / out.rate - t[0]); }
    }
    return out;
  }

  // ---------- survival ----------
  // time, event (1 = it happened, 0 = left the study before). Kaplan-Meier with Greenwood's error
  function survival(time, event) {
    const at = time.map((t, i) => [t, event[i]]).filter(([t, e]) => isNum(t) && isNum(e) && t >= 0).sort((a, b) => a[0] - b[0]);
    if (!at.length) fail('This needs times, and 1 (it happened) or 0 (left before it did).');
    let s = 1, g = 0, i = 0, mid = NaN; const steps = [{ t: 0, s: 1, lo: 1, hi: 1, risk: at.length, d: 0, c: 0 }];
    while (i < at.length) {
      const t = at[i][0], risk = at.length - i; let d = 0, c = 0;
      while (i < at.length && at[i][0] === t) { if (at[i][1]) d++; else c++; i++; }
      if (d) { s *= 1 - d / risk; g += risk > d ? d / (risk * (risk - d)) : 0; if (Number.isNaN(mid) && s <= 0.5 + 1e-12) mid = t; }
      const h = 1.959963984540054 * Math.sqrt(g);
      steps.push({ t, s, lo: s > 0 ? s * Math.exp(-h) : 0, hi: s > 0 ? Math.min(1, s * Math.exp(h)) : 0, risk, d, c });
    }
    return { steps, n: at.length, events: at.filter((r) => r[1]).length, median: mid };
  }
  function logRank(groups) {
    const g = groups.map(({ time, event }) => time.map((t, i) => [t, event[i]]).filter(([t, e]) => isNum(t) && isNum(e))).filter((v) => v.length), k = g.length;
    if (k < 2) fail('This needs at least two groups.');
    const times = [...new Set(g.flat().filter((r) => r[1]).map((r) => r[0]))].sort((a, b) => a - b), O = new Array(k).fill(0), E = new Array(k).fill(0), V = Array.from({ length: k }, () => new Array(k).fill(0));
    for (const t of times) {
      const n = g.map((v) => v.filter((r) => r[0] >= t).length), d = g.map((v) => v.filter((r) => r[0] === t && r[1]).length), N = sum(n), D = sum(d);
      n.forEach((q, i) => { O[i] += d[i]; E[i] += D * q / N; if (N > 1) n.forEach((w, j) => { V[i][j] += D * (N - D) / (N - 1) * (q / N) * ((i === j ? 1 : 0) - w / N); }); });
    }
    const m = k - 1, z = O.slice(0, m).map((o, i) => o - E[i]), f = ols(V.slice(0, m).map((r) => r.slice(0, m)).map((r) => [...r]), z);
    if (!f) fail('Nothing happened in one of the groups, so they cannot be compared.');
    const q = sum(z.map((v, i) => v * f.beta[i]));
    return { stat: q, df: m, p: chiUpper(q, m), observed: O, expected: E };
  }

  // ---------- many columns ----------
  // eigenvalues and vectors of a symmetric table (Jacobi)
  function eigen(M) {
    const n = M.length, a = M.map((r) => [...r]), v = M.map((_, i) => M.map((__, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < 100; sweep++) {
      let off = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) off += a[i][j] ** 2;
      if (off < 1e-22 * (1 + sum(a.map((r, i) => r[i] ** 2)))) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
        for (let k = 0; k < n; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
        for (let k = 0; k < n; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
      }
    }
    const at = a.map((r, i) => [r[i], i]).sort((x, y) => y[0] - x[0]);
    return { values: at.map((x) => Math.max(0, x[0])), vectors: at.map(([, i]) => { const c = v.map((r) => r[i]), big = c.reduce((x, y) => (Math.abs(y) > Math.abs(x) ? y : x), 0); return c.map((x) => (big < 0 ? -x : x)); }) };
  }
  // principal components of the columns, each scaled to SD 1 (unless scale is false)
  function pca(cols, { scale = true } = {}) {
    const rows = fullRows(cols), n = rows.length;
    if (cols.length < 2 || n < 3) fail('This needs at least two columns and three complete rows.');
    const m = cols.map((_, j) => mean(rows.map((r) => r[j]))), s = cols.map((_, j) => (scale ? sd(rows.map((r) => r[j])) : 1));
    if (s.some((v) => !(v > 0))) fail('One of the columns has only one value. Leave it out.');
    const z = rows.map((r) => r.map((v, j) => (v - m[j]) / s[j])), cov = cols.map((_, i) => cols.map((__, j) => sum(z.map((r) => r[i] * r[j])) / (n - 1))), e = eigen(cov), all = sum(e.values);
    return { share: e.values.map((v) => v / all), sdev: e.values.map(Math.sqrt), loadings: e.vectors, scores: z.map((r) => e.vectors.map((v) => sum(r.map((x, j) => x * v[j])))), n, rows: (() => { const out = []; for (let i = 0; i < Math.min(...cols.map((c) => c.length)); i++) if (cols.every((c) => isNum(c[i]))) out.push(i); return out; })() };
  }

  // ---------- how many are needed ----------
  // P(T <= t) with the noncentral t: the mean over the error of the SD
  const nctCdf = (t, df, nc) => overSd((s) => pnorm(t * s - nc), df);
  // power of a two-sided t test: d = difference in SDs, n in each group (or pairs)
  function power(d, n, { kind = 'two', alpha = 0.05 } = {}) {
    const df = kind === 'two' ? 2 * n - 2 : n - 1, nc = Math.abs(d) * Math.sqrt(kind === 'two' ? n / 2 : n), c = qt(1 - alpha / 2, df);
    return clamp01(1 - nctCdf(c, df, nc) + nctCdf(-c, df, nc));
  }
  function sampleSize(d, { target = 0.8, kind = 'two', alpha = 0.05 } = {}) {
    if (!(Math.abs(d) > 0)) fail('The difference has to be above zero.');
    let hi = 2; while (power(d, hi, { kind, alpha }) < target) { hi *= 2; if (hi > 1e6) fail('This would take over a million samples in each group.'); }
    let lo = Math.max(2, hi / 2); while (lo < hi) { const m = Math.floor((lo + hi) / 2); if (power(d, m, { kind, alpha }) < target) lo = m + 1; else hi = m; }
    return hi;
  }

  // ---------- in words ----------
  const stars = (p) => (!isNum(p) ? '' : p < 0.0001 ? '****' : p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : 'ns');
  const showP = (p) => (!isNum(p) ? '–' : p < 0.0001 ? 'p < 0.0001' : `p = ${Number(p.toPrecision(p < 0.001 ? 2 : 3))}`);

  const api = { StatsError, gammaQ, isNum, clean, sum, mean, sd, sem, variance, median, quantile, ranks, describe, spread, adjust, lgamma, pnorm, qnorm, ptTwo: t2, qt, fUpper, chiUpper, tukeyUpper, dunnettUpper,
    tTest, mannWhitney, wilcoxonSigned, fVariances, ksTwo, anova, welchAnova, kruskal, friedman, repeated, levene, bartlett, POST, posthoc, ols, regression, twoWay, pearson, spearman, kendall, fisher, chiSquare, goodness, mcnemar, binomial,
    shapiro, grubbs, tukeyFence, MODELS, curve, loess, growth, survival, logRank, eigen, pca, power, sampleSize, stars, showP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Stats = api;
})(typeof window !== 'undefined' ? window : globalThis);
