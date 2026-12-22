process.env.TZ = 'Europe/London';
const assert = require('assert');
const S = require('../web/srs.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const run = (buttons, start = '2027-01-01') => {
  let card = S.fresh(start), day = start;
  const seen = [];
  for (const b of buttons) { card = S.review(card, b, day); seen.push(card.interval); day = card.due; }
  return { card, seen };
};

t('a new card is due at once', () => {
  const c = S.fresh('2027-01-01');
  assert.deepStrictEqual(c, { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: '2027-01-01' });
  assert.ok(S.isDue(c, '2027-01-01'));
  assert.ok(!S.isDue({ ...c, due: '2027-01-02' }, '2027-01-01'));
});
t('Good follows the SM-2 steps: 1 day, 6 days, then times the ease', () => {
  const { seen, card } = run(['good', 'good', 'good', 'good', 'good']);
  assert.deepStrictEqual(seen, [1, 6, 15, 38, 95]);
  assert.strictEqual(card.ease, 2.5, 'Good leaves the ease alone');
  assert.strictEqual(card.due, '2027-06-05'); // 1 + 6 + 15 + 38 + 95 = 155 days after 1 January
});
t('Easy goes further and raises the ease; Hard goes slower and lowers it', () => {
  assert.deepStrictEqual(run(['easy', 'easy', 'easy']).seen, [4, 8, 29]);
  assert.strictEqual(run(['easy']).card.ease, 2.6);
  assert.deepStrictEqual(run(['good', 'hard', 'hard']).seen, [1, 3, 4]);
  assert.strictEqual(run(['hard']).card.ease, 2.36);
});
t('Again resets the steps, counts a lapse, and shows the card again today', () => {
  const { card } = run(['good', 'good', 'good']);
  const lapsed = S.review(card, 'again', card.due);
  assert.strictEqual(lapsed.interval, 0);
  assert.strictEqual(lapsed.reps, 0);
  assert.strictEqual(lapsed.lapses, 1);
  assert.strictEqual(lapsed.due, card.due);
  assert.strictEqual(lapsed.ease, 2.3);
  assert.strictEqual(S.review(S.fresh('2027-01-01'), 'again', '2027-01-01').lapses, 0, 'failing a brand-new card is not a lapse');
  assert.strictEqual(S.review(lapsed, 'good', lapsed.due).interval, 1, 'then it relearns from one day');
});
t('the ease never drops below 1.3 and intervals never pass ten years', () => {
  let c = S.fresh('2027-01-01');
  for (let i = 0; i < 40; i++) c = S.review(c, 'again', '2027-01-01');
  assert.strictEqual(c.ease, 1.3);
  c = S.fresh('2027-01-01');
  for (let i = 0; i < 40; i++) c = S.review(c, 'easy', c.due);
  assert.strictEqual(c.interval, S.MAX_INTERVAL);
  assert.ok(S.validDay(c.due));
});
t('due dates are calendar days across clock changes, month ends and leap days', () => {
  assert.strictEqual(S.addDays('2027-03-27', 1), '2027-03-28'); // clocks go forward that night
  assert.strictEqual(S.addDays('2027-03-28', 1), '2027-03-29');
  assert.strictEqual(S.addDays('2027-10-30', 2), '2027-11-01'); // clocks go back on the 31st
  assert.strictEqual(S.addDays('2027-01-31', 1), '2027-02-01');
  assert.strictEqual(S.addDays('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(S.addDays('2027-02-28', 1), '2027-03-01');
  assert.strictEqual(S.addDays('2027-12-31', 1), '2028-01-01');
  assert.strictEqual(S.review(S.fresh('2027-03-27'), 'good', '2027-03-27').due, '2027-03-28');
  assert.strictEqual(S.dayKey(new Date(2027, 2, 28, 23, 59)), '2027-03-28');
});
t('damaged cards are treated as new instead of breaking the study session', () => {
  for (const bad of [{}, { ease: 'x', interval: -3, reps: 2.5, lapses: null, due: 'soon' }, { ease: NaN, interval: Infinity }]) {
    assert.ok(S.isDue(bad, '2027-01-01'));
    const r = S.review(bad, 'good', '2027-01-01');
    assert.ok(Number.isFinite(r.ease) && r.interval >= 1 && S.validDay(r.due), JSON.stringify(r));
  }
  assert.ok(!S.validDay('2027-02-30'));
  assert.ok(!S.validDay('2027-2-3'));
  assert.throws(() => S.review(S.fresh('2027-01-01'), 'perfect', '2027-01-01'), /unknown answer/);
});
t('button labels', () => {
  assert.deepStrictEqual([0, 1, 6, 30, 31, 61, 364, 365, 548, 3650].map(S.intervalText), ['today', 'tomorrow', '6 days', '30 days', '1 month', '2 months', '12 months', '1 year', '1.5 years', '10 years']);
});
t('any run of answers keeps every field sane', () => {
  let seed = 99;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 300; k++) {
    let c = S.fresh('2027-01-01'), day = '2027-01-01';
    for (let i = 0; i < 60; i++) {
      c = S.review(c, S.BUTTONS[Math.floor(rnd() * 4)], day);
      assert.ok(c.ease >= S.MIN_EASE && c.ease <= 6 && Number.isInteger(c.interval) && c.interval >= 0 && c.interval <= S.MAX_INTERVAL && c.due >= day && S.validDay(c.due), JSON.stringify(c));
      day = c.due;
    }
  }
});
console.log(`\n${n} flashcard tests passed`);
