import test from 'node:test';
import assert from 'node:assert/strict';
import { turnTaker } from '../public/js/turn.js';

const tenth = (level) => Float32Array.from({ length: 1600 }, (_, i) => Math.sin(i / 3) * level * Math.SQRT2);
const run = (levels) => { const t = turnTaker(); for (let i = 0; i < levels.length; i++) { const { state } = t(tenth(levels[i])); if (state === 'done' || state === 'nothing') return [state, i + 1]; } return ['open', levels.length]; };
const many = (n, level) => Array(n).fill(level);

test('a turn ends about a second after she stops, and not at a short pause', () => {
  assert.deepEqual(run([...many(8, 0.003), ...many(12, 0.1), ...many(6, 0.003), ...many(8, 0.1), ...many(30, 0.003)]), ['done', 45]);
});
test('a noisy room is not taken for speech, and speech over it is', () => {
  assert.equal(run(many(90, 0.018))[0], 'nothing');
  assert.equal(run([...many(8, 0.015), ...many(15, 0.09), ...many(20, 0.015)])[0], 'done');
});
test('it gives up if nobody speaks, and stops someone who never pauses', () => {
  assert.deepEqual(run(many(100, 0.002)), ['nothing', 80]);
  assert.deepEqual(run([...many(5, 0.002), ...many(300, 0.1)]), ['done', 200]);
});
test('a knock is not speech', () => { assert.equal(run([...many(5, 0.002), 0.3, ...many(90, 0.002)])[0], 'nothing'); });
