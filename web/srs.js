// Spaced repetition for flashcards: the SM-2 method (Wozniak, 1990), with the four answer
// buttons most apps use. Pure, so it can be unit-tested. Due dates are calendar days
// ('YYYY-MM-DD', local), so "in 3 days" means three midnights from today whatever the clocks do.
(function (root) {
  'use strict';

  const START_EASE = 2.5; // SM-2's starting ease factor
  const MIN_EASE = 1.3; // SM-2 never lets a card get harder than this
  const MAX_INTERVAL = 3650; // days: nothing is pushed more than ten years out
  const GRADES = { again: 1, hard: 3, good: 4, easy: 5 }; // the SM-2 quality each button stands for
  const EASY_BONUS = 1.3; // Easy stretches the interval a little further than Good
  const LAPSE_PENALTY = 0.2; // ease lost when a card is forgotten
  const HARD_FACTOR = 1.2; // Hard grows the interval slowly instead of by the ease

  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function addDays(key, n) {
    const [y, m, d] = key.split('-').map(Number);
    return dayKey(new Date(y, m - 1, d + n)); // calendar arithmetic: safe across clock changes
  }
  const validDay = (key) => /^\d{4}-\d{2}-\d{2}$/.test(key || '') && addDays(key, 0) === key;

  // A new card's scheduling fields: due straight away.
  const fresh = (today) => ({ ease: START_EASE, interval: 0, reps: 0, lapses: 0, due: today });

  // The card's fields after an answer. `button` is again | hard | good | easy; `today` is a day key.
  function review(card, button, today) {
    const q = GRADES[button];
    if (!q) throw new Error(`unknown answer: ${button}`);
    let ease = Number.isFinite(card.ease) ? card.ease : START_EASE;
    let reps = Number.isInteger(card.reps) && card.reps > 0 ? card.reps : 0;
    let interval = Number.isFinite(card.interval) && card.interval > 0 ? card.interval : 0;
    let lapses = Number.isInteger(card.lapses) && card.lapses > 0 ? card.lapses : 0;
    // SM-2's ease update for a remembered card. A forgotten card loses a flat 0.2 instead:
    // the raw formula would take 0.54 off for one slip, which buries a card after two.
    ease = Math.max(MIN_EASE, ease + (button === 'again' ? -LAPSE_PENALTY : 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    if (button === 'again') {
      // forgotten: start the steps again and see it again today
      if (reps > 0) lapses += 1;
      reps = 0;
      interval = 0;
    } else {
      reps += 1;
      if (reps === 1) interval = button === 'easy' ? 4 : 1;
      else if (reps === 2) interval = button === 'easy' ? 8 : button === 'hard' ? 3 : 6;
      else if (button === 'hard') interval = Math.max(interval + 1, Math.round(interval * HARD_FACTOR));
      else interval = Math.max(interval + 1, Math.round(interval * ease * (button === 'easy' ? EASY_BONUS : 1)));
      interval = Math.min(MAX_INTERVAL, interval);
    }
    return { ease: Math.round(ease * 1000) / 1000, interval, reps, lapses, due: addDays(today, interval) };
  }

  // "today", "tomorrow", "in 6 days", "in 3 months": what a button will do, for its label
  function intervalText(days) {
    if (days <= 0) return 'today';
    if (days === 1) return 'tomorrow';
    if (days < 31) return `${days} days`;
    if (days < 365) return `${Math.round(days / 30.4)} months`.replace(/^1 months$/, '1 month');
    return `${(days / 365).toFixed(1).replace(/\.0$/, '')} years`.replace(/^1 years$/, '1 year');
  }
  const isDue = (card, today) => !validDay(card.due) || card.due <= today;

  const api = { START_EASE, MIN_EASE, MAX_INTERVAL, BUTTONS: Object.keys(GRADES), dayKey, addDays, validDay, fresh, review, intervalText, isDue };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Srs = api;
})(typeof window !== 'undefined' ? window : globalThis);
