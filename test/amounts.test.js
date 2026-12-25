import test from 'node:test';
import assert from 'node:assert/strict';
import { findAmounts, pairUp } from '../public/js/amounts.js';
import { say } from '../scripts/meetings.js';
const v = (t, l = 'te') => findAmounts(t, l).map((x) => x.value);

test('every Telugu amount the meetings can say reads back the same', () => {
  for (let n = 5; n < 10_000; n += 5) assert.deepEqual(v(`పొదుపు ${say(n)} రూపాయలు`), [n], say(n));
});
test('lines Saaras really wrote', () => {
  assert.deepEqual(v('కమల పొదుపు రెండు వందలు అప్పు వాయిదా ఏడు వందల యాభై వడ్డీ డెబ్బై ఐదు'), [200, 750, 75]);
  assert.deepEqual(v('సరే, పద్మకి 3,500 ఇస్తున్నాం. జరిమానా ₹10.'), [3500, 10]);
  assert.deepEqual(v('నాడి వంద. గంగమ్మ పేరున రాయండి'), [100]);
});
test('a number word one letter off is understood after a payment word, and only there', () => {
  assert.deepEqual(v('నాగమణి పొదుపు మందా.'), [100]);
  assert.deepEqual(v('ఊళ్ళో మందా ఉంది'), []);
});
test('Hindi amounts', () => {
  assert.deepEqual(v('बचत एक सौ बीस रुपये और किस्त साढ़े सात सौ', 'hi'), [120, 750]);
  assert.deepEqual(v('डेढ़ हज़ार दे रही हूँ, ब्याज पचहत्तर', 'hi'), [1500, 75]);
  assert.deepEqual(v('तीन हज़ार पाँच सौ का लोन', 'hi'), [3500]);
});
test('two hearings line up even when one missed an amount', () => {
  const a = [200, 20, 75].map((value) => ({ value })); const b = [200, 120, 90, 75].map((value) => ({ value }));
  const p = pairUp(a, b).map(([x, y]) => [x?.value ?? null, y?.value ?? null]);
  assert.deepEqual(p[0], [200, 200]); assert.deepEqual(p.at(-1), [75, 75]); assert.equal(p.length, 4);
});
