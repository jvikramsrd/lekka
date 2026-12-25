import test from 'node:test';
import assert from 'node:assert/strict';
import { nextQuestion } from '../public/js/balance.js';
import { createBook, decide, entriesOf, forSolver, silent, tellLine, unsure } from '../public/js/book.js';

const roster = [{ id: 'anasuya', native: 'అనసూయ', usual: 100, owes: 0 }, { id: 'yellamma', native: 'ఎల్లమ్మ', usual: 100, owes: 6000, instalment: 1200 }];
const slot = (line, from, kind, amount, who, named) => ({ id: `${line}:${from}`, line, from, said: String(amount), amount, second: amount, named, votes: { [who]: 1.8 }, kind, kindSure: true });
const make = (slots) => Object.assign(createBook({ lang: 'te', opening: 0, roster }), { slots });

// From a loud meeting: "Yellamma" was heard as another word, so every vote went to
// Anasuya, who had been named just before.
const slid = () => make([slot(1, 0, 'saving', 100, 'anasuya', true), slot(1, 20, 'saving', 100, 'anasuya', false), slot(1, 30, 'repayment', 1200, 'anasuya', false), slot(1, 40, 'interest', 90, 'anasuya', false)]);

test('a turn with no name in it does not slide onto the member before', () => {
  const book = slid(); const e = entriesOf(book).filter((x) => !x.missing);
  assert.deepEqual(e.map((x) => x.member), ['anasuya', 'unknown', 'unknown', 'unknown']);
  assert.equal(unsure(entriesOf(book)).length, 1, 'one question covers the whole turn');
  decide(book, unsure(entriesOf(book))[0].id, { member: 'yellamma' });
  assert.deepEqual(entriesOf(book).map((x) => `${x.member} ${x.kind} ${x.heard}`), ['anasuya saving 100', 'yellamma saving 100', 'yellamma repayment 1200', 'yellamma interest 90']);
  assert.equal(silent(book).length, 0);
});
test('interest said after a cut still belongs to the same member', () => {
  const book = make([slot(1, 0, 'saving', 100, 'yellamma', true), slot(1, 9, 'repayment', 1200, 'yellamma', false), slot(2, 0, 'interest', 90, 'yellamma', false)]);
  assert.ok(entriesOf(book).filter((x) => !x.missing).every((x) => x.member === 'yellamma' && x.whoSure));
});
test('a member nobody heard is asked for her line, and it is written in once', () => {
  const book = make([slot(1, 0, 'saving', 100, 'anasuya', true)]);
  assert.deepEqual(silent(book).map((m) => m.id), ['yellamma']);
  for (let i = 0; i < 2; i++) tellLine(book, 'yellamma', { saving: 100, repayment: 1200, interest: 90 });
  assert.equal(silent(book).length, 0);
  book.counted = 1490; assert.ok(nextQuestion(forSolver(book)).done);
});
test('saying her line again replaces a misheard amount, and nothing paid is a real answer', () => {
  const book = make([slot(1, 0, 'saving', 100, 'anasuya', true), slot(1, 9, 'saving', 600, 'yellamma', true)]);
  tellLine(book, 'yellamma', { saving: 100, repayment: 0, interest: 0 });
  assert.equal(silent(book).length, 0); book.counted = 200; assert.ok(nextQuestion(forSolver(book)).done);
});
test('an instalment with no interest heard is worth asking about, once', () => {
  const book = make([slot(1, 0, 'saving', 100, 'anasuya', true), slot(1, 9, 'saving', 100, 'yellamma', true), slot(1, 20, 'repayment', 1200, 'yellamma', false)]);
  assert.deepEqual(silent(book).map((m) => m.id), ['yellamma']);
  tellLine(book, 'yellamma', { saving: 100, repayment: 1200, interest: 0 });
  assert.equal(silent(book).length, 0, 'no interest is a real answer');
});
