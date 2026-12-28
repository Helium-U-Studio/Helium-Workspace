// What comes from phone.rs (web/phone.js): messages, the pieces of a picture, and what a decoder has to know.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../web/phone.js');

const SPS = [0x67, 0x64, 0x00, 0x2a, 0xac, 0x00], PPS = [0x68, 0xee, 0x3c], IDR = [0x65, 9, 0, 0, 3, 1];
const pic = Uint8Array.from([0, 0, 0, 1, ...SPS, 0, 0, 0, 1, ...PPS, 0, 0, 1, ...IDR]);

test('a message is a picture or a word about the session, and rubbish is nothing', () => {
  const m = P.read(Uint8Array.from([3, 0xff, 0, 0, 1, 7, 8]));
  assert.deepStrictEqual([m.key, m.lost, m.time, [...m.data]], [true, true, 0xff000001, [7, 8]]);
  assert.deepStrictEqual(P.read(Uint8Array.from([0x80, ...Buffer.from('ended')])), { words: 'ended' });
  for (const bad of [null, new Uint8Array(), Uint8Array.from([1, 0, 0, 0, 0])]) assert.strictEqual(P.read(bad), null);
});

test('the parameter sets give the name of the codec, and are kept for later', () => {
  // the sets end in a zero of their own: only the start code is taken off
  assert.deepStrictEqual(P.pieces(pic).map((x) => x.type), [7, 8, 5]);
  const s = P.start(pic);
  assert.strictEqual(s.codec, 'avc1.64002A');
  assert.deepStrictEqual([...s.sets.subarray(4, 8)], SPS.slice(0, 4));
  assert.strictEqual(P.start(Uint8Array.from([0, 0, 0, 1, ...IDR])), null);
  assert.strictEqual(P.start(Uint8Array.from([0, 0, 1, 0x67])), null);
  assert.ok(P.same(s.sets, P.start(pic).sets) && !P.same(s.sets, pic) && !P.same(null, null));
});

test('the time goes on over the end of its counter, and never back below nothing', () => {
  const c = P.clock();
  assert.strictEqual(c(0xffffffff - 89999), 0);
  assert.strictEqual(c(0), 1000000);
  assert.strictEqual(c(90000), 2000000);
});

test('the picture keeps its shape', () => {
  assert.deepStrictEqual(P.fit(1179, 2556, 400, 800), { w: 369, h: 800 });
  assert.deepStrictEqual(P.fit(2556, 1179, 400, 800), { w: 400, h: 185 });
});
