// How often is the whole book right? Speaks made-up meetings with known amounts, adds
// crowd noise, and runs the same path the page does. A simulated member answers each
// question truthfully.
//   npm run eval -- 6 1,2,3    (noise level in dB, meeting numbers)
import { createSarvam } from '../lib/sarvam.js';
import { nextQuestion, valueOf } from '../public/js/balance.js';
import { decide, entriesOf, forSolver, silent, tellLine, unsure } from '../public/js/book.js';
import { heardMeeting } from './heard.js';
import { label, pool } from './pipeline.js';
import { pairUp } from '../public/js/amounts.js';

const sarvam = createSarvam({ key: process.env.SARVAM_API_KEY, backoff: 1000 });
const snr = Number(process.argv[2] ?? 6); const seeds = (process.argv[3] ?? '1,2,3,4,5').split(',').map(Number);
const verbose = process.argv.includes('-v');

const key = (e) => `${e.member} ${e.kind}`;
function wrong(entries, truth) {
  const want = new Map(); truth.forEach((t) => want.set(key(t), [...(want.get(key(t)) ?? []), t.amount]));
  const bad = [];
  for (const e of entries.filter((x) => valueOf(x) > 0)) { const l = want.get(key(e)); const i = l?.indexOf(valueOf(e)) ?? -1; if (i >= 0) l.splice(i, 1); else bad.push(`${key(e)} ${valueOf(e)}`); }
  for (const [k, l] of want) for (const v of l) bad.push(`not in book: ${k} ${v}`);
  return bad;
}

const done = await pool(seeds, 2, async (seed) => {
  const { meeting, lines } = await heardMeeting(sarvam, seed, snr);
  const book = await label(sarvam, meeting, lines, 3);
  book.counted = meeting.counted;
  const first = wrong(entriesOf(book), meeting.truth);
  // What each amount really was, found by lining the meeting up with its script. A
  // request is in the script too, but it is not a payment.
  const script = meeting.truth.flatMap((t) => (t.kind === 'loan' ? [{ member: t.member, kind: 'none', value: t.amount }, { ...t, value: t.amount }] : [{ ...t, value: t.amount }]));
  const real = new Map(pairUp(book.slots.map((x) => ({ ...x, value: x.amount })), script).filter(([x]) => x).map(([x, t]) => [x.id, t]));
  const correct = (e) => {
    if (e.missing) return { amount: meeting.truth.find((t) => t.member === e.member && t.kind === e.kind)?.amount ?? 0 };
    const t = real.get(e.id); return t && t.kind !== 'none' ? { member: t.member, kind: t.kind } : { kind: 'none' };
  };
  let names = 0;
  for (; names < 12; names++) { const e = unsure(entriesOf(book))[0]; if (!e) break; decide(book, e.id, { kind: e.kind, ...correct(e) }); }
  const named = wrong(entriesOf(book), meeting.truth);
  // Members nothing was heard from say their line again.
  const again = silent(book);
  for (const m of again) tellLine(book, m.id, Object.fromEntries(['saving', 'repayment', 'interest'].map((k) => [k, meeting.truth.find((t) => t.member === m.id && t.kind === k)?.amount ?? 0])));
  const repeated = wrong(entriesOf(book), meeting.truth);
  let asked = 0; let end;
  for (;; asked++) {
    end = nextQuestion({ ...forSolver(book), asked }); if (!end.ask) break;
    const e = entriesOf(book).find((x) => x.id === end.ask.id); decide(book, e.id, { ...correct(e), ...(real.has(e.id) && { amount: real.get(e.id)?.value ?? 0 }) });
  }
  return { seed, first, names, named, again: again.length, repeated, asked, end: end.done ? 'balanced' : 'recount', last: wrong(entriesOf(book), meeting.truth), size: meeting.truth.length };
});
for (const d of done) {
  console.log(`meeting ${d.seed}: ${d.size} payments | wrong at first ${d.first.length} | ${d.names} name checks -> ${d.named.length} | ${d.again} repeats -> ${d.repeated.length} | ${d.asked} cash questions -> ${d.last.length} | ${d.end}`);
  if (verbose) { if (d.first.length) console.log('    first:', d.first.join('; ')); if (d.last.length) console.log('    left: ', d.last.join('; ')); }
}
const right = (k) => done.filter((d) => !d[k].length).length;
const total = done.reduce((s, d) => s + d.size, 0); const n = done.length;
console.log(`${snr} dB, ${n} meetings, ${total} payments: whole book right ${right('first')} -> ${right('named')} after names -> ${right('repeated')} after repeats -> ${right('last')} after cash. Name checks ${(done.reduce((s, d) => s + d.names, 0) / n).toFixed(1)}, repeats ${(done.reduce((s, d) => s + d.again, 0) / n).toFixed(1)}, cash questions ${(done.reduce((s, d) => s + d.asked, 0) / n).toFixed(1)} per meeting. Balanced but wrong: ${done.filter((d) => d.end === 'balanced' && d.last.length).length}`);
