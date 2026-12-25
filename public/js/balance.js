// Finds the misheard amount. Pure code, no model: the counted cash is a fact, the
// amounts are beliefs, and this works out exactly what the fact says about each one.
//
// entry: { id, member, kind, heard, again: [other hearings of the same money],
//          sure: amount a person agreed to, usual: what she normally pays, missing }
import { soundsLike } from './numbers.js';

export const KINDS = { saving: 1, repayment: 1, interest: 1, fine: 1, loan: -1, withdrawal: -1 };
export const valueOf = (e) => e.sure ?? e.heard;
export const bookTotal = (opening, entries) => entries.reduce((sum, e) => sum + KINDS[e.kind] * valueOf(e), opening);

const ERR = 0.09;      // how often a noisy amount is wrong, before other evidence
const FALLOFF = 1.15;  // how fast that drops as the two amounts sound less alike
const NOISE = 1e-7;    // chance per possible total of something not modelled here

const round = (v) => (v % 100 === 0 ? 1 : v % 50 === 0 ? 0.6 : v % 10 === 0 ? 0.35 : v % 5 === 0 ? 0.15 : 0.02);
const prior = (v, e) => round(v) * (e.usual && v === e.usual ? 5 : 1);

// Every amount this entry could really be, with how believable each one is.
export function candidates(e, lang) {
  if (e.sure != null) return [{ v: e.sure, p: 1 }];
  const w = new Map();
  const add = (v, x) => w.set(v, (w.get(v) ?? 0) + x);
  if (e.missing) {
    // She was there, but no saving was heard from her.
    add(0, 1);
    if (e.usual) add(e.usual, 0.3);
  } else {
    const agree = e.again?.filter((v) => v === e.heard).length ?? 0;
    const err = ERR * 0.15 ** agree;
    add(e.heard, prior(e.heard, e));
    for (const { v, d } of soundsLike(e.heard, lang)) add(v, prior(v, e) * err * Math.exp(-FALLOFF * d) * 3);
    for (const v of e.again ?? []) if (v !== e.heard && v > 0) add(v, prior(v, e) * 0.5);
    add(0, 0.004); // it was talked about, but no money moved
  }
  const total = [...w.values()].reduce((a, b) => a + b, 0);
  return [...w].map(([v, x]) => ({ v, p: x / total })).sort((a, b) => b.p - a.p);
}

const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return Math.abs(a); };

// The chance of every amount for every entry, given that opening cash plus the true
// amounts must equal the counted cash. Exact, by adding up entries from both ends.
export function solve({ opening, counted, entries, lang }) {
  const gap = counted - entries.reduce((s, e) => s + KINDS[e.kind] * valueOf(e), opening);
  const options = entries.map((e) => candidates(e, lang).map((c) => ({ ...c, d: KINDS[e.kind] * (c.v - valueOf(e)) })));
  const step = options.flat().reduce((g, o) => gcd(g, o.d), 0) || 1;
  if (gap % step !== 0) return { gap, explained: false, likely: 0, entries: entries.map((e, i) => ({ id: e.id, options: options[i].map(({ v, p }) => ({ v, p })) })) };

  const reach = Math.max(Math.abs(gap), ...options.flat().map((o) => Math.abs(o.d))) * 2;
  const mid = Math.ceil(reach / step); const size = mid * 2 + 1;
  const spread = (from, opts) => {
    const to = new Float64Array(size);
    for (const { d, p } of opts) {
      const shift = d / step;
      for (let s = Math.max(0, -shift); s < Math.min(size, size - shift); s++) if (from[s]) to[s + shift] += from[s] * p;
    }
    return to;
  };
  const start = () => { const a = new Float64Array(size); a[mid] = 1; return a; };
  const before = [start()]; options.forEach((o, i) => { before[i + 1] = spread(before[i], o); });
  const after = []; after[options.length] = start();
  for (let i = options.length - 1; i >= 0; i--) after[i] = spread(after[i + 1], options[i]);

  const z = before[options.length][mid + gap / step] ?? 0;
  const explained = z > NOISE;
  const result = entries.map((e, i) => {
    if (!explained) return { id: e.id, options: options[i].map(({ v, p }) => ({ v, p })) };
    const opts = options[i].map(({ v, p, d }) => {
      let sum = 0; const want = 2 * mid + (gap - d) / step;
      for (let s = Math.max(0, want - size + 1); s <= Math.min(size - 1, want); s++) sum += before[i][s] * after[i + 1][want - s];
      return { v, p: p * sum / z };
    }).sort((a, b) => b.p - a.p);
    return { id: e.id, options: opts };
  });
  const asHeard = entries.reduce((p, e, i) => p * (options[i].find((o) => o.v === valueOf(e))?.p ?? 0), 1);
  return { gap, explained, likely: gap === 0 && explained ? asHeard / z : 0, entries: result };
}

const doubt = (options) => options.reduce((h, { p }) => (p > 0 ? h - p * Math.log2(p) : h), 0);

// The one question whose answer is worth the most: once she answers, all doubt about
// her line is gone, so ask about the line with the most doubt left.
// After this many answers a recount is quicker than more questions.
export const PATIENCE = 6;

const LAKH = 100_000;
export function nextQuestion(state) {
  // A lakh or more is far beyond these payments, so ask about it before working out
  // anything else. Saaras has written "200" as "2,00,000".
  const gap = state.counted - bookTotal(state.opening, state.entries);
  const huge = gap !== 0 && (state.asked ?? 0) < PATIENCE && state.entries.find((e) => e.sure == null && e.heard >= LAKH);
  if (huge) {
    const values = [...new Set([huge.usual, huge.heard % 1000 ? null : huge.heard / 1000, ...(huge.again ?? []), huge.heard].filter((v) => v > 0))];
    const options = values.map((v) => ({ v, p: 1 / values.length }));
    return { gap, explained: true, likely: 0, entries: state.entries.map((e) => ({ id: e.id, options: e === huge ? options : [{ v: valueOf(e), p: 1 }] })), ask: { id: huge.id, options, huge: true } };
  }
  const s = solve(state);
  if (s.gap === 0) return { ...s, done: true };
  if (!s.explained || (state.asked ?? 0) >= PATIENCE) return { ...s, recount: true };
  const byId = new Map(state.entries.map((e) => [e.id, e]));
  // Two lines can be equally doubtful, when either one explains the gap. Then ask the
  // member whose line is more likely to be the wrong one.
  const open = s.entries.filter((r) => byId.get(r.id).sure == null)
    .map((r) => ({ ...r, doubt: doubt(r.options), wrong: 1 - (r.options.find((o) => o.v === valueOf(byId.get(r.id)))?.p ?? 0) }))
    .sort((a, b) => (Math.abs(b.doubt - a.doubt) > 1e-6 ? b.doubt - a.doubt : b.wrong - a.wrong));
  // With one explanation left there is no doubt at all, but she must still agree.
  const changed = open.find((r) => r.options[0].v !== valueOf(byId.get(r.id)));
  const ask = open[0]?.doubt > 0.05 ? open[0] : changed;
  return ask ? { ...s, ask } : { ...s, recount: true };
}
