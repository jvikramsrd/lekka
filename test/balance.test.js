import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, soundsLike, spoken } from '../public/js/numbers.js';
import { KINDS, bookTotal, candidates, nextQuestion, solve, valueOf } from '../public/js/balance.js';

const e = (id, kind, heard, more = {}) => ({ id, member: id, kind, heard, ...more });

test('amounts are spelt the way they are said', () => {
  assert.deepEqual(spoken(120, 'te'), [['noota', 'iravai']]);
  assert.deepEqual(spoken(3500, 'te'), [['moodu', 'vela', 'aidu', 'vandalu']]);
  assert.ok(spoken(1200, 'te').some((f) => f.join(' ') === 'pannendu vandalu'));
  assert.ok(spoken(1500, 'hi').some((f) => f.join(' ') === 'dedh hazaar'));
  assert.equal(spoken(99, 'hi')[0][0], 'ninyaanve');
});

test('the slips seen on the live API are near, and others are far', () => {
  assert.ok(distance(20, 60, 'te') < 1.5);
  assert.ok(distance(120, 20, 'te') < 2);
  assert.ok(distance(3005, 3500, 'te') < 2);
  assert.ok(distance(120, 750, 'te') > 3);
  assert.ok(soundsLike(20, 'te').some((c) => c.v === 120));
});

test('beliefs add up to one, and agreeing twice makes an amount surer', () => {
  const once = candidates(e('a', 'saving', 200), 'te');
  const twice = candidates(e('a', 'saving', 200, { again: [200] }), 'te');
  assert.ok(Math.abs(once.reduce((s, c) => s + c.p, 0) - 1) < 1e-9);
  assert.equal(once[0].v, 200);
  assert.ok(twice[0].p > once[0].p);
});

test('the exact answer matches trying every combination', () => {
  const entries = [e('a', 'saving', 20), e('b', 'saving', 100), e('c', 'loan', 3005)];
  const state = { opening: 5000, counted: 5000 + 120 + 100 - 3500, entries, lang: 'te' };
  const opts = entries.map((x) => candidates(x, 'te'));
  let z = 0; const sums = entries.map(() => new Map());
  for (const a of opts[0]) for (const b of opts[1]) for (const c of opts[2]) {
    if (5000 + a.v + b.v - c.v !== state.counted) continue;
    const p = a.p * b.p * c.p; z += p;
    [a, b, c].forEach((o, i) => sums[i].set(o.v, (sums[i].get(o.v) ?? 0) + p));
  }
  solve(state).entries.forEach((r, i) => r.options.forEach((o) => assert.ok(Math.abs(o.p - (sums[i].get(o.v) ?? 0) / z) < 1e-9, `${i} ${o.v}`)));
});

test('it asks about the misheard line first', () => {
  const entries = [e('saroja', 'saving', 200), e('padma', 'saving', 20), e('ramadevi', 'saving', 160), e('kamala', 'repayment', 750)];
  const q = nextQuestion({ opening: 1000, counted: 1000 + 200 + 120 + 160 + 750, entries, lang: 'te' });
  assert.equal(q.ask.id, 'padma');
  assert.equal(q.ask.options[0].v, 120);
});

test('a matching count ends the questions', () => {
  const entries = [e('a', 'saving', 200), e('b', 'loan', 500)];
  assert.ok(nextQuestion({ opening: 1000, counted: 700, entries, lang: 'te' }).done);
});

test('a gap nothing explains asks for a recount and changes nothing', () => {
  const entries = [e('a', 'saving', 200, { sure: 200 }), e('b', 'saving', 100, { sure: 100 })];
  const q = nextQuestion({ opening: 0, counted: 377, entries, lang: 'te' });
  assert.ok(q.recount); assert.equal(q.ask, undefined);
});

test('after six answers it asks for a recount instead of a seventh question', () => {
  const state = { opening: 0, counted: 320, entries: [e('a', 'saving', 200), e('b', 'interest', 20)], lang: 'te' };
  assert.ok(nextQuestion({ ...state, asked: 5 }).ask);
  const q = nextQuestion({ ...state, asked: 6 }); assert.ok(q.recount); assert.equal(q.ask, undefined);
  assert.ok(nextQuestion({ ...state, counted: 220, asked: 6 }).done);
});

test('a saving nobody heard can explain the gap', () => {
  const entries = [e('a', 'saving', 200), e('b', 'saving', 0, { missing: true, usual: 100 })];
  assert.equal(nextQuestion({ opening: 0, counted: 300, entries, lang: 'te' }).ask.id, 'b');
});

test('answering truthfully always ends balanced or in a recount, and it is quick', () => {
  let r = 7; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647; const pick = (a) => a[Math.floor(rnd() * a.length)];
  for (let n = 0; n < 25; n++) {
    const lang = pick(['te', 'hi']);
    const entries = Array.from({ length: 24 }, (_, i) => {
      const kind = i > 21 ? 'loan' : pick(['saving', 'repayment', 'interest']);
      const truth = pick({ saving: [100, 120, 160, 200], repayment: [500, 650, 750, 1200], interest: [60, 75, 90], loan: [2000, 3500] }[kind]);
      return { ...e(`m${i}`, kind, rnd() < 0.06 ? pick(soundsLike(truth, lang).slice(0, 8)).v : truth), truth };
    });
    const counted = 4000 + entries.reduce((s, x) => s + KINDS[x.kind] * x.truth, 0);
    const t = Date.now(); let q; let asked = 0;
    for (; asked <= entries.length; asked++) {
      q = nextQuestion({ opening: 4000, counted, entries, lang });
      if (!q.ask) break;
      const x = entries.find((y) => y.id === q.ask.id); assert.equal(x.sure, undefined); x.sure = x.truth;
    }
    assert.ok(q.done || q.recount);
    if (q.done) assert.equal(bookTotal(4000, entries), counted);
    assert.ok(Date.now() - t < 4000, `slow: ${Date.now() - t} ms for ${asked} questions`);
    assert.ok(entries.every((x) => x.sure === undefined || valueOf(x) === x.truth));
  }
});

test('an amount of a lakh is asked about first, without a long calculation', () => {
  const entries = Array.from({ length: 24 }, (_, i) => e(`m${i}`, 'saving', [100, 200, 750, 60][i % 4]));
  const counted = 6 * 1110; entries[5].heard = 200000; const t = performance.now();
  const q = nextQuestion({ opening: 0, counted, entries, lang: 'te' });
  assert.equal(q.ask.id, 'm5'); assert.ok(q.ask.options.some((o) => o.v === 200)); assert.ok(performance.now() - t < 200);
  entries[5].sure = 200; assert.ok(nextQuestion({ opening: 0, counted, entries, lang: 'te' }).done);
});
