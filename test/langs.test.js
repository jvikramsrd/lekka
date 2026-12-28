import test from 'node:test';
import assert from 'node:assert/strict';
import { byRule, kindByRule } from '../lib/names.js';
import { withoutAmounts, writeMinutes, besidesPayments } from '../lib/minutes.js';
import { findAmounts } from '../public/js/amounts.js';
import { nextQuestion } from '../public/js/balance.js';
import { example } from '../public/js/examples.js';
import { LANGS, inScript, numberTable, tidy, forVoice, sayNumber } from '../public/js/langs.js';
import { distance, roman, spoken } from '../public/js/numbers.js';
import { HEAD, LABEL, SAY } from '../public/js/phrases.js';

const all = Object.keys(LANGS); const added = all.filter((l) => l !== 'te' && l !== 'hi'); const kinds = ['saving', 'repayment', 'interest', 'fine'];
const v = (t, l) => findAmounts(t, l).map((x) => x.value);

test('every spelling of every amount to 999 reads back the same, joined or apart', () => {
  for (const l of added) numberTable(l).small.forEach((ws, n) => { if (n >= 5) for (const w of ws) for (const t of l === 'en' ? [w] : [w, w.replaceAll(' ', '')]) assert.deepEqual(v(`${t} ${LANGS[l].hints[6]}`, l), [n], `${l} ${t}`); });
});
test('thousands, and halves such as "two and a half hundred"', () => {
  for (const l of added) {
    const { thousands, small, halves } = numberTable(l);
    for (const k of [1, 2, 3, 5, 8, 12, 25]) { for (const w of thousands[k].alone) assert.deepEqual(v(w, l), [k * 1000], w); for (const r of [50, 120, 200, 750]) for (const w of thousands[k].before) assert.deepEqual(v(`${w} ${small[r][0]}`, l), [k * 1000 + r], w); }
    for (const [n, w] of halves) assert.deepEqual(v(w, l), [n], w);
  }
});
test('amounts as digits, in sentences, and not where there are none', () => {
  assert.deepEqual(v('லட்சுமி சேமிப்பு ₹100, தவணை 1,200.', 'ta'), [100, 1200]);
  assert.deepEqual(v('ਪਦਮਾ ਦੀ ਬੱਚਤ 5 ਹਜ਼ਾਰ', 'pa'), [5000]);
  assert.deepEqual(v('ஆறு பக்கத்தில் வீடு', 'ta'), [], 'the word for six is also the word for river');
  assert.deepEqual(v('ফোন 9876543210', 'bn'), []);
});
test('20 and 60 sound alike in Tamil and Malayalam, 20 and 70 in Kannada', () => {
  assert.ok(distance(20, 60, 'ta') < 1.5); assert.ok(distance(20, 60, 'ml') < 1.5); assert.ok(distance(20, 70, 'kn') < 1.5);
  for (const l of all) { assert.ok(distance(120, 20, l) < 2.5, l); assert.ok(distance(120, 750, l) > 3, l); assert.ok(spoken(1250, l)[0].every(Boolean)); assert.ok(Number.isFinite(distance(250000, 200, l))); }
  assert.equal(roman('ಇಪ್ಪತ್ತು', 'kn'), 'ippattu');
});
test('every phrase exists in every language, in its own script', () => {
  for (const l of all) {
    const p = SAY[l]; assert.deepEqual(Object.keys(p).sort(), Object.keys(SAY.en).sort(), l);
    const text = [p.ask('', 'saving', [20, 120]), ...kinds.map((k) => p.paid('', k)), p.again(''), p.today('', [['saving', 100]]), p.today('', []), p.saved(5), p.owes(0), p.owes(9), p.cash(1), p.right, p.count, p.counted(7), p.gap(5, true), p.gap(5, false), p.whose('saving', 5), p.which(5), ...p.noted.map((f) => f('')), p.sorry, p.tap, p.match, p.recount, ...Object.values(p.k), ...Object.values(LABEL[l] ?? {})].join(' ');
    assert.doesNotMatch(text, /undefined/, l); assert.match(text, new RegExp(`^[\\p{Script=${LANGS[l].script}}\\p{Script=Common}\\p{Script=Inherited}]*$`, 'u'), l);
    assert.notEqual(p.gap(5, true), p.gap(5, false));
  }
});
test('what Lekka asks members to say, it can also read', () => {
  for (const l of all) {
    const x = example(l); const expected = [[['saving', 100]], [['saving', 200]], [['saving', 100], ['repayment', 500], ['interest', 20]]];
    x.lines.forEach((line, i) => {
      const t = tidy(line.words); const found = findAmounts(t, l);
      assert.deepEqual(found.map((a) => [kindByRule(t, a.from, l), a.value]), expected[i], `${l}: ${t}`);
      assert.equal(byRule(t, found[0].from, x.roster.map((m) => ({ ...m, native: tidy(m.native) })), l).id, x.roster[i].id, l); assert.ok(inScript(x.roster[i].native, l));
    });
    assert.equal(x.right, x.opening + 920);
  }
});
test('"write it under her name" goes to the name that follows', () => {
  const roster = (l) => example(l).roster.map((m) => ({ ...m, native: tidy(m.native) }));
  for (const [l, t] of [['ta', 'என்னுடையது 100, பத்மா பெயரில் எழுதுங்கள்'], ['kn', 'ನನ್ನದು 100, ಪದ್ಮಾ ಹೆಸರಿಗೆ ಬರೆಯಿರಿ'], ['mr', 'माझे 100, पद्माच्या नावावर लिहा'], ['bn', 'আমার 100, পদ্মার নামে লিখুন'], ['en', 'Mine is 100, write it under Padma']]) assert.deepEqual(byRule(tidy(t), t.indexOf('100'), roster(l), l), { id: 'padma', after: true }, l);
});
test('the solver asks about the misheard amount in every language', () => {
  for (const lang of all) {
    const e = (id, heard) => ({ id, member: id, kind: 'interest', heard, again: [] });
    const q = nextQuestion({ opening: 0, counted: 2120, lang, entries: [e('a', 20), { ...e('b', 2000), again: [2000] }] });
    assert.equal(q.ask?.id, 'a', lang); assert.equal(q.ask.options[0].v, 120, lang);
  }
});
test('no amount reaches the model that writes the minutes, and none comes back', async () => {
  assert.doesNotMatch(withoutAmounts('నాకు మూడు వేల రూపాయలు, ₹3,000 అప్పు కావాలి', 'te'), /\d|మూడు|వేల/);
  let sent = ''; const fake = { ask: async (q) => { sent = q.user; return { points: [{ native: 'సరోజ అప్పు అడిగింది', english: 'Saroja asked for a loan' }, { native: 'అప్పు 3000', english: 'A loan' }, { native: 'అప్పు ఇచ్చారు', english: 'They gave three thousand' }] }; } };
  const points = await writeMinutes(fake, { lines: ['సరోజకి 3,000 అప్పు కావాలి'], roster: [{ name: 'Saroja', native: 'సరోజ' }], lang: LANGS.te, code: 'te' });
  assert.doesNotMatch(sent, /\d/); assert.deepEqual(points.map((p) => p.english), ['Saroja asked for a loan']);
});
test('short names of columns are there for every language', () => { for (const l of all) for (const k of [...kinds, 'loan', 'withdrawal']) assert.ok(HEAD[l][k]); });
test('Kannada numbers are spoken as words, and read back as the same number', () => {
  for (let n = 5; n < 100_000; n += n < 1000 ? 1 : 37) assert.deepEqual(findAmounts(`${sayNumber(n, 'kn')} ರೂಪಾಯಿ`, 'kn').map((a) => a.value), [n], sayNumber(n, 'kn'));
  assert.equal(forVoice('ಬಡ್ಡಿ 20 ರೂಪಾಯಿಯೇ, 1,250 ರೂಪಾಯಿಯೇ?', 'kn'), 'ಬಡ್ಡಿ ಇಪ್ಪತ್ತು ರೂಪಾಯಿಯೇ, ಸಾವಿರದ ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿಯೇ?');
  assert.equal(sayNumber(125_000, 'kn'), 'ಒಂದು ಲಕ್ಷದ ಇಪ್ಪತ್ತೈದು ಸಾವಿರ'); assert.equal(forVoice('వడ్డీ 120', 'te'), 'వడ్డీ 120');
});
test('spellings Saaras really wrote', () => {
  const v = (t, l) => findAmounts(tidy(t), l).map((a) => a.value);
  assert.deepEqual(v('തവണ ആയിരത്തി ഇരുനൂറ്റമ്പത് രൂപ പലിശ അറുപത് രൂപ', 'ml'), [1250, 60]);
  assert.deepEqual(v('two thousand and seventy five rupees seven thousand four hundred and ten rupees', 'en'), [2075, 7410]); assert.deepEqual(v('മുന്നൂറ്റമ്പത് രൂപ', 'ml'), [350]);
  assert.deepEqual(v('ಎಂಬತ್ತ್ಮೂರು ರೂಪಾಯಿ ಮುನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ', 'kn'), [83, 350]);
  assert.deepEqual(v('ଲକ୍ଷ୍ମୀ ସଞ୍ଚୟ ସହେ ଟଙ୍କା', 'od'), [100]); assert.deepEqual(v('ତାଙ୍କ ସହ ଆସିଲି', 'od'), []);
});
test('minutes are not written from payments alone', async () => {
  for (const l of all) {
    const { roster, lines } = example(l);
    lines.forEach((x) => assert.equal(besidesPayments(x.words, roster, l), false, `${l}: ${x.words}`));
    assert.deepEqual(await writeMinutes({ ask: () => assert.fail('105B was asked') }, { lines: lines.map((x) => x.words), roster, lang: LANGS[l], code: l }), []);
  }
  assert.ok(besidesPayments('సరోజకి మూడు వేల రూపాయలు అప్పు కావాలి, విత్తనాలకి', example('te').roster, 'te'));
  assert.ok(besidesPayments('లక్ష్మికి 3000 అప్పు కావాలి', example('te').roster, 'te'));
  assert.ok(besidesPayments('வரும் வெள்ளிக்கிழமை கூட்டம் நடத்தலாம்', example('ta').roster, 'ta'));
});
test('minutes with no words in them are asked for again, once', async () => {
  let n = 0; const dots = { points: [{ native: '...', english: '...' }] }; const good = { points: [{ native: 'ఒక సభ్యురాలు అప్పు అడిగింది', english: 'A member asked for a loan' }] };
  const run = (answers) => { n = 0; return writeMinutes({ ask: async () => answers[n++] }, { lines: ['నాకు పిల్లల ఫీజుకి 3000 అప్పు కావాలి'], roster: example('te').roster, lang: LANGS.te, code: 'te' }); };
  assert.equal((await run([dots, good])).length, 1); assert.equal(n, 2); assert.equal((await run([dots, dots])).length, 0); assert.equal(n, 2); await run([good]); assert.equal(n, 1); await run([{ points: [] }]); assert.equal(n, 1);
});
test('small talk and payments are kept out of the minutes', async () => {
  const p = (about, native) => ({ about, native, english: 'some words' }); const lines = ['నాకు పిల్లల ఫీజుకి 3000 అప్పు కావాలి'];
  const got = await writeMinutes({ ask: async () => ({ notes: [], points: [p('greeting', 'అందరూ వచ్చారా'), p('loan', 'సరోజ అప్పు అడిగింది'), p('payment', 'లక్ష్మి పొదుపు'), p('plan', 'వడ్డీ amounts గురించి')] }) }, { lines, roster: example('te').roster, lang: LANGS.te, code: 'te' });
  assert.deepEqual(got, [{ native: 'సరోజ అప్పు అడిగింది', english: 'some words' }]);
});
