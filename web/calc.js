// Scientific calculator: turns typed maths into a number. Pure (no page, no eval), so it can
// be unit-tested. Grammar, loosest binding first:
//   sum   := term (('+' | '-') term)*
//   term  := unary (('*' | '/' | 'mod' | implicit) unary)*      "2pi", "3(4+1)", "2 sin(1)"
//   unary := ('-' | '+') unary | power
//   power := postfix ('^' unary)?                               right-associative; -2^2 = -4
//   postfix := primary ('!' | '%')*
//   primary := number | name | name '(' args ')' | '(' sum ')'
(function (root) {
  'use strict';

  const MAX_LENGTH = 500; // characters of input looked at
  const MAX_DEPTH = 100; // nested brackets/functions before giving up
  const MAX_FACTORIAL = 170; // 171! is beyond what a double holds

  class CalcError extends Error {}
  const fail = (msg) => { throw new CalcError(msg); };

  function factorial(n) {
    if (!Number.isInteger(n) || n < 0) fail('Factorial needs a whole number, 0 or more.');
    if (n > MAX_FACTORIAL) fail('That factorial is too large.');
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  function choose(n, k, ordered) {
    if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0) fail('nCr and nPr need whole numbers, 0 or more.');
    if (k > n) return 0;
    let r = 1;
    if (ordered) { for (let i = 0; i < k; i++) r *= n - i; return r; }
    k = Math.min(k, n - k);
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return Math.round(r);
  }

  // sin(180°) comes out as 1.2e-16 because π is not exact in binary; show that as 0
  const TRIG_NOISE = 1e-15;
  const snap = (v) => (Math.abs(v) < TRIG_NOISE ? 0 : v);

  const CONSTANTS = {
    pi: Math.PI, 'π': Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2,
    // physical constants, SI units (2019 exact definitions where they exist)
    avogadro: 6.02214076e23, boltzmann: 1.380649e-23, planck: 6.62607015e-34, lightspeed: 299792458,
    gasconst: 8.314462618, faraday: 96485.33212, echarge: 1.602176634e-19, gravity: 9.80665,
  };
  const SCIENCE = [['avogadro', 'Avogadro constant (per mol)'], ['gasconst', 'Gas constant R (J/mol/K)'], ['boltzmann', 'Boltzmann constant (J/K)'], ['planck', 'Planck constant (J s)'],
    ['lightspeed', 'Speed of light (m/s)'], ['faraday', 'Faraday constant (C/mol)'], ['echarge', 'Elementary charge (C)'], ['gravity', 'Standard gravity (m/s²)']];
  const sumOf = (a) => a.reduce((x, y) => x + y, 0);
  const meanOf = (a) => sumOf(a) / a.length;
  function varianceOf(a) {
    if (a.length < 2) fail('sd and var need at least two values.');
    const m = meanOf(a);
    return sumOf(a.map((x) => (x - m) ** 2)) / (a.length - 1); // sample variance (n - 1)
  }
  function medianOf(a) {
    const b = [...a].sort((x, y) => x - y), mid = b.length >> 1;
    return b.length % 2 ? b[mid] : (b[mid - 1] + b[mid]) / 2;
  }
  // [arity, fn]. Trig functions get the angle unit as a last argument.
  const FUNCTIONS = {
    sin: [1, (x, u) => snap(Math.sin(x * u))], cos: [1, (x, u) => snap(Math.cos(x * u))], tan: [1, (x, u) => snap(Math.tan(x * u))],
    asin: [1, (x, u) => Math.asin(x) / u], acos: [1, (x, u) => Math.acos(x) / u], atan: [1, (x, u) => Math.atan(x) / u],
    sinh: [1, Math.sinh], cosh: [1, Math.cosh], tanh: [1, Math.tanh],
    ln: [1, Math.log], log: [1, Math.log10], log10: [1, Math.log10], log2: [1, Math.log2], exp: [1, Math.exp],
    sqrt: [1, Math.sqrt], '√': [1, Math.sqrt], cbrt: [1, Math.cbrt], abs: [1, Math.abs],
    floor: [1, Math.floor], ceil: [1, Math.ceil], round: [1, Math.round], sign: [1, Math.sign],
    fact: [1, (x) => factorial(x)],
    ncr: [2, (n, k) => choose(n, k, false)], npr: [2, (n, k) => choose(n, k, true)],
    root: [2, (x, n) => (x < 0 && Number.isInteger(n) && n % 2 !== 0 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n))],
    logb: [2, (x, b) => Math.log(x) / Math.log(b)],
    // arity -1: any number of values, at least one
    min: [-1, (...a) => Math.min(...a)], max: [-1, (...a) => Math.max(...a)],
    sum: [-1, (...a) => sumOf(a)], mean: [-1, (...a) => meanOf(a)], median: [-1, (...a) => medianOf(a)],
    sd: [-1, (...a) => Math.sqrt(varianceOf(a))], var: [-1, (...a) => varianceOf(a)], hypot: [-1, (...a) => Math.hypot(...a)],
    deg: [1, (x) => (x * 180) / Math.PI], rad: [1, (x) => (x * Math.PI) / 180],
  };
  const TRIG = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan']);

  function tokenize(text) {
    const src = String(text).slice(0, MAX_LENGTH).replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/,(?=\d{3}(\D|$))/g, '');
    const out = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
      // "2e" must stay 2 * e: the exponent form needs digits after the e
      if (num) { out.push({ t: 'num', v: parseFloat(num[0]) }); i += num[0].length; continue; }
      const name = /^(?:[π√]|[A-Za-z][A-Za-z0-9]*)/.exec(src.slice(i)); // π and √ stand alone: "√2", "2π"
      if (name) { out.push({ t: 'name', v: name[0].toLowerCase() }); i += name[0].length; continue; }
      if ('+-*/^()!%,'.includes(c)) { out.push({ t: c }); i++; continue; }
      fail(`“${c}” isn’t something I can calculate.`);
    }
    return out;
  }

  // opts: { degrees: bool, ans: number }
  function evaluate(text, opts = {}) {
    const unit = opts.degrees ? Math.PI / 180 : 1;
    const toks = tokenize(text);
    if (!toks.length) fail('Type something to calculate.');
    let p = 0, depth = 0;
    const peek = () => toks[p] || { t: 'end' };
    const eat = (t) => (peek().t === t ? toks[p++] : null);
    const deeper = () => { if (++depth > MAX_DEPTH) fail('Too many nested brackets.'); };

    function sum() {
      let v = term();
      for (;;) {
        if (eat('+')) v += term();
        else if (eat('-')) v -= term();
        else return v;
      }
    }
    function term() {
      let v = unary();
      for (;;) {
        const k = peek();
        if (eat('*')) v *= unary();
        else if (eat('/')) v /= unary();
        else if (k.t === 'name' && k.v === 'mod') { p++; const d = unary(); v = ((v % d) + d) % d; }
        // implicit multiplication: a number, name or bracket straight after a value
        else if (k.t === 'num' || k.t === 'name' || k.t === '(') v *= power();
        else return v;
      }
    }
    function unary() {
      if (eat('-')) return -unary();
      if (eat('+')) return unary();
      return power();
    }
    function power() {
      const base = postfix();
      return eat('^') ? Math.pow(base, unary()) : base;
    }
    function postfix() {
      let v = primary();
      for (;;) {
        if (eat('!')) v = factorial(v);
        else if (eat('%')) v /= 100;
        else return v;
      }
    }
    function primary() {
      const k = peek();
      if (k.t === 'num') { p++; return k.v; }
      if (eat('(')) {
        deeper();
        const v = sum();
        if (!eat(')') && peek().t !== 'end') fail('A bracket isn’t closed.'); // brackets left open at the very end close themselves
        depth--;
        return v;
      }
      if (k.t === 'name') {
        p++;
        if (k.v === 'ans') {
          if (typeof opts.ans !== 'number') fail('There is no previous answer yet.');
          return opts.ans;
        }
        const fn = FUNCTIONS[k.v];
        if (fn) {
          deeper();
          const args = [];
          if (eat('(')) {
            if (peek().t !== ')') { do args.push(sum()); while (eat(',')); }
            if (!eat(')') && peek().t !== 'end') fail('A bracket isn’t closed.');
          } else args.push(unary()); // "sin 30", "√2"
          depth--;
          if (fn[0] === -1 ? args.length < 1 : args.length !== fn[0]) fail(fn[0] === -1 ? `${k.v} needs at least one value.` : `${k.v} needs ${fn[0]} value${fn[0] === 1 ? '' : 's'}.`);
          return TRIG.has(k.v) ? fn[1](args[0], unit) : fn[1](...args);
        }
        if (Object.prototype.hasOwnProperty.call(CONSTANTS, k.v)) return CONSTANTS[k.v];
        if (opts.vars && Object.prototype.hasOwnProperty.call(opts.vars, k.v) && typeof opts.vars[k.v] === 'number') return opts.vars[k.v];
        fail(`I don’t know “${k.v}”.`);
      }
      if (k.t === ')') fail('There is a closing bracket with no opening one.');
      fail(k.t === 'end' ? 'The sum is unfinished.' : `“${k.t}” is in an odd place.`);
    }

    const value = sum();
    if (p < toks.length) fail(peek().t === ')' ? 'There is a closing bracket with no opening one.' : 'I couldn’t read all of that.');
    if (Number.isNaN(value)) fail('That has no real answer.');
    return value;
  }

  // A result as people expect to read it: no 0.30000000000000004, tiny noise shown as 0.
  // opts: { sci: always scientific notation, group: thin spaces between thousands (for reading, not for copying) }
  function format(value, opts = {}) {
    if (value === Infinity) return '∞';
    if (value === -Infinity) return '-∞';
    if (value === 0 || Math.abs(value) < 1e-300) return '0';
    const abs = Math.abs(value);
    if (opts.sci || abs >= 1e15 || abs < 1e-9) return value.toExponential(10).replace(/\.?0+e/, 'e').replace('e+', 'e');
    const plain = String(parseFloat(value.toPrecision(12)));
    if (!opts.group || /e/.test(plain)) return plain;
    const [whole, frac] = plain.split('.');
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009') + (frac ? '.' + frac : '');
  }

  // One line as typed in the calculator: a sum, or "name = sum" to keep a value under a name.
  // Returns { value, name } (name is null for a plain sum). Names of built-in functions and
  // constants cannot be reused.
  const RESERVED = new Set(['ans', 'mod']);
  function run(text, opts = {}) {
    const m = /^\s*([A-Za-z][A-Za-z0-9]*)\s*=(?!=)([\s\S]*)$/.exec(String(text));
    if (!m) return { value: evaluate(text, opts), name: null };
    const name = m[1].toLowerCase();
    if (RESERVED.has(name) || FUNCTIONS[name] || Object.prototype.hasOwnProperty.call(CONSTANTS, name)) fail(`“${name}” already means something. Pick another name.`);
    return { value: evaluate(m[2], opts), name };
  }

  const api = { evaluate, run, format, CalcError, FUNCTIONS: Object.keys(FUNCTIONS), CONSTANTS: Object.keys(CONSTANTS), SCIENCE };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof window !== 'undefined' ? window : globalThis);
