const assert = require('assert');
const C = require('../web/calc.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const ev = (s, o) => C.format(C.evaluate(s, o));
const bad = (s, re, o) => assert.throws(() => C.evaluate(s, o), (e) => e instanceof C.CalcError && re.test(e.message), s);

t('arithmetic and precedence', () => {
  assert.strictEqual(ev('1 + 2 * 3'), '7');
  assert.strictEqual(ev('(1 + 2) * 3'), '9');
  assert.strictEqual(ev('10 / 4'), '2.5');
  assert.strictEqual(ev('2 - 3 - 4'), '-5');
  assert.strictEqual(ev('2 ^ 3 ^ 2'), '512', 'powers group from the right');
  assert.strictEqual(ev('-2 ^ 2'), '-4');
  assert.strictEqual(ev('(-2) ^ 2'), '4');
  assert.strictEqual(ev('2 ^ -1'), '0.5');
  assert.strictEqual(ev('7 mod 3'), '1');
  assert.strictEqual(ev('-7 mod 3'), '2');
  assert.strictEqual(ev('0.1 + 0.2'), '0.3');
  assert.strictEqual(ev('3 × 4 ÷ 2 − 1'), '5');
  assert.strictEqual(ev('1,000,000 / 4'), '250000');
});
t('numbers', () => {
  assert.strictEqual(ev('.5 + 1.'), '1.5');
  assert.strictEqual(ev('1.5e3'), '1500');
  assert.strictEqual(ev('2e-3'), '0.002');
  assert.strictEqual(ev('6.022e23 * 2'), '1.2044e24');
  assert.strictEqual(ev('1 / 3'), '0.333333333333');
  assert.strictEqual(ev('1e-12 * 1e-3'), '1e-15');
});
t('functions and constants', () => {
  assert.strictEqual(ev('sqrt(16)'), '4');
  assert.strictEqual(ev('√2'), '1.41421356237');
  assert.strictEqual(ev('cbrt(27)'), '3');
  assert.strictEqual(ev('root(-8, 3)'), '-2');
  assert.strictEqual(ev('ln(e)'), '1');
  assert.strictEqual(ev('log(1000)'), '3');
  assert.strictEqual(ev('log2(8)'), '3');
  assert.strictEqual(ev('logb(81, 3)'), '4');
  assert.strictEqual(ev('exp(0)'), '1');
  assert.strictEqual(ev('abs(-3.5)'), '3.5');
  assert.strictEqual(ev('pi'), '3.14159265359');
  assert.strictEqual(ev('max(2, 9) + min(2, 9)'), '11');
  assert.strictEqual(ev('SIN(0) + Cos(0)'), '1');
});
t('angles: radians by default, degrees on request', () => {
  assert.strictEqual(ev('sin(pi / 2)'), '1');
  assert.strictEqual(ev('sin(30)', { degrees: true }), '0.5');
  assert.strictEqual(ev('cos(60)', { degrees: true }), '0.5');
  assert.strictEqual(ev('tan(45)', { degrees: true }), '1');
  assert.strictEqual(ev('asin(0.5)', { degrees: true }), '30');
  assert.strictEqual(ev('atan(1)'), '0.785398163397');
  assert.strictEqual(ev('sin(180)', { degrees: true }), '0', 'rounding noise is not shown');
});
t('factorial, percent, combinations', () => {
  assert.strictEqual(ev('5!'), '120');
  assert.strictEqual(ev('0!'), '1');
  assert.strictEqual(ev('3!!'), '720');
  assert.strictEqual(ev('50%'), '0.5');
  assert.strictEqual(ev('200 * 15%'), '30');
  assert.strictEqual(ev('nCr(52, 5)'), '2598960');
  assert.strictEqual(ev('nPr(5, 2)'), '20');
  assert.strictEqual(ev('ncr(3, 5)'), '0');
  assert.strictEqual(ev('170!'), '7.2574156153e306');
});
t('implicit multiplication', () => {
  assert.strictEqual(ev('2pi'), '6.28318530718');
  assert.strictEqual(ev('3(4 + 1)'), '15');
  assert.strictEqual(ev('(1 + 1)(2 + 2)'), '8');
  assert.strictEqual(ev('2 sin(pi / 2)'), '2');
  assert.strictEqual(ev('2e'), '5.43656365692', '"2e" is 2 times e, not a broken exponent');
  assert.strictEqual(ev('2^2 3'), '12');
  assert.strictEqual(ev('sin 30 * 2', { degrees: true }), '1');
});
t('previous answer', () => {
  assert.strictEqual(ev('ans * 2', { ans: 21 }), '42');
  bad('ans + 1', /no previous answer/);
});
t('special results', () => {
  assert.strictEqual(ev('1 / 0'), '∞');
  assert.strictEqual(ev('-1 / 0'), '-∞');
  bad('0 / 0', /no real answer/);
  bad('sqrt(-1)', /no real answer/);
  bad('ln(-1)', /no real answer/);
});
t('mistakes get a plain message, never a crash', () => {
  bad('', /Type something/);
  bad('   ', /Type something/);
  bad('2 +', /unfinished/);
  bad('(1, 2)', /isn’t closed/);
  bad('2 + 3)', /closing bracket/);
  bad(')', /closing bracket/);
  bad('2 $ 3', /“\$”/);
  bad('foo(2)', /don’t know “foo”/);
  bad('sin()', /needs 1 value/);
  bad('ncr(1)', /needs 2 values/);
  bad('2.5!', /whole number/);
  bad('(-1)!', /whole number/);
  bad('171!', /too large/);
  bad('* 2', /odd place/);
  bad('('.repeat(200) + '1' + ')'.repeat(200), /Too many nested/);
});
t('nothing typed can run code', () => {
  for (const s of ['constructor', '__proto__', 'toString', 'alert(1)', 'process.exit()', 'this', 'window', '[1]', '{}', '"a"', 'a=1', '1;2']) {
    assert.throws(() => C.evaluate(s), C.CalcError, s);
  }
});
t('random input never throws anything but a calculator message', () => {
  let seed = 4242;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const bits = ['1', '2.5', '.', 'e', 'pi', '+', '-', '*', '/', '^', '(', ')', '!', '%', ',', 'sin', 'ln', 'sqrt', 'ncr', 'mod', 'ans', ' ', '√', '9e', 'x'];
  for (let i = 0; i < 5000; i++) {
    const s = Array.from({ length: 1 + Math.floor(rnd() * 9) }, () => bits[Math.floor(rnd() * bits.length)]).join('');
    try {
      const v = C.evaluate(s, { ans: 3, degrees: i % 2 === 0 });
      assert.strictEqual(typeof v, 'number', s);
      assert.strictEqual(typeof C.format(v), 'string', s);
    } catch (e) {
      assert.ok(e instanceof C.CalcError, `${s} -> ${e && e.stack}`);
    }
  }
});
t('brackets left open at the end close themselves', () => {
  assert.strictEqual(ev('sin(30', { degrees: true }), '0.5');
  assert.strictEqual(ev('2 * (3 + (4'), '14');
  assert.strictEqual(ev('sqrt(max(4, 16'), '4');
  bad('(2 + 3 * ', /unfinished/);
  bad('(2 + 3) 4)', /closing bracket/);
});
t('statistics take any number of values', () => {
  assert.strictEqual(ev('mean(2, 4, 9)'), '5');
  assert.strictEqual(ev('median(5, 1, 3)'), '3');
  assert.strictEqual(ev('median(5, 1, 3, 4)'), '3.5');
  assert.strictEqual(ev('sum(1, 2, 3, 4)'), '10');
  assert.strictEqual(ev('sd(2, 4, 4, 4, 5, 5, 7, 9)'), '2.1380899353');
  assert.strictEqual(ev('var(1, 2, 3, 4)'), '1.66666666667');
  assert.strictEqual(ev('max(3, 9, 2) - min(3, 9, 2)'), '7');
  assert.strictEqual(ev('hypot(3, 4)'), '5');
  bad('sd(4)', /at least two/);
  bad('mean()', /at least one/);
});
t('science constants and angle conversion', () => {
  assert.strictEqual(ev('avogadro'), '6.02214076e23');
  assert.strictEqual(ev('0.5 * avogadro'), '3.01107038e23');
  assert.strictEqual(ev('gasconst * 298.15'), '2478.95702956');
  assert.strictEqual(ev('planck * lightspeed / 500e-9'), '3.9728917143e-19');
  assert.strictEqual(ev('deg(pi)'), '180');
  assert.strictEqual(ev('rad(180)'), '3.14159265359');
  for (const [name] of C.SCIENCE) assert.ok(Number.isFinite(C.evaluate(name)), name);
});
t('named values', () => {
  const vars = {};
  const r = C.run('od = 0.42 * 10', { vars });
  assert.deepStrictEqual([r.name, C.format(r.value)], ['od', '4.2']);
  vars[r.name] = r.value;
  assert.strictEqual(C.format(C.run('od * 2 + 1', { vars }).value), '9.4');
  assert.strictEqual(C.format(C.run('2 od', { vars }).value), '8.4');
  assert.strictEqual(C.run('1 + 1').name, null);
  assert.throws(() => C.run('pi = 3'), (e) => e instanceof C.CalcError && /already means something/.test(e.message));
  assert.throws(() => C.run('sin = 3'), C.CalcError);
  assert.throws(() => C.run('ans = 3'), C.CalcError);
  assert.throws(() => C.run('x = '), (e) => e instanceof C.CalcError && /Type something/.test(e.message));
  assert.throws(() => C.run('y + 1', { vars }), (e) => /don’t know “y”/.test(e.message));
  // a name can never reach anything but a number the user stored
  for (const sneaky of ['constructor', '__proto__', 'tostring', 'hasownproperty']) assert.throws(() => C.run(sneaky, { vars }), C.CalcError, sneaky);
  assert.throws(() => C.run('bad', { vars: { bad: 'alert(1)' } }), C.CalcError);
});
t('formats for reading', () => {
  assert.strictEqual(C.format(1234567.891, { group: true }), '1\u2009234\u2009567.891');
  assert.strictEqual(C.format(999, { group: true }), '999');
  assert.strictEqual(C.format(-1234.5, { group: true }), '-1\u2009234.5');
  assert.strictEqual(C.format(1234567.891, { sci: true }), '1.234567891e6');
  assert.strictEqual(C.format(0.00012, { sci: true }), '1.2e-4');
  assert.strictEqual(C.format(6.02214076e23, { group: true }), '6.02214076e23');
});
console.log(`\n${n} calculator tests passed`);
