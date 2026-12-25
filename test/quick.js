// For checks that something is quick. They are there to catch work that grows out of hand (a loop
// over a loop, a pattern that backtracks), not to measure a computer: GitHub's are shared and can be
// many times slower than a PC, so the limit is what a PC may take, times SLACK.
const assert = require('node:assert');
const SLACK = 10;

/** Fails when `since` (performance.now() from before the work) is longer ago than `ms` on a PC, with slack. */
module.exports = function quick(since, ms, what = '') {
  const took = performance.now() - since;
  assert.ok(took < ms * SLACK, `${what}${what ? ': ' : ''}${Math.round(took)} ms`);
};
