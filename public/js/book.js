// The book. It is worked out afresh from two lists: what was heard, and what people
// decided. So a decision is never lost, and nothing is changed behind anyone's back.
import { KINDS, valueOf } from './balance.js';

export function createBook({ roster, opening, lang }) {
  return { lang, opening, counted: null, roster: roster.map((m) => ({ ...m })), slots: [], decided: {}, extra: [], skipped: [] };
}

const SURE = 1.2; // two of the three name votes agree
const rank = (votes) => Object.entries(votes).filter(([m]) => m !== 'unknown').sort((a, b) => b[1] - a[1]);

// Amounts said in one breath belong to one woman, so their votes are added together.
function groups(slots) {
  const out = [];
  for (const s of slots) {
    const last = out.at(-1);
    // Nobody says two different instalments in one breath, so a second one is a new turn.
    const again = last?.slots.some((x) => x.kind === s.kind && x.amount !== s.amount);
    if (last && !again && !s.named && !['saving', 'fine', 'loan', 'withdrawal'].includes(s.kind) && !['fine', 'loan'].includes(last.slots[0].kind)) last.slots.push(s);
    else out.push({ slots: [s] });
  }
  for (const g of out) {
    g.votes = {};
    for (const s of g.slots) for (const [m, p] of Object.entries(s.votes)) g.votes[m] = (g.votes[m] ?? 0) + p / g.slots.length;
    g.saves = g.slots[0].kind === 'saving';
    // A new turn in which no name was understood. In a loud room this is mostly the next
    // woman, so it must not slide onto the line of whoever was named before her.
    g.nameless = !g.slots[0].named && ['saving', 'repayment', 'interest'].includes(g.slots[0].kind);
  }
  return out;
}

export function entriesOf(book) {
  const heard = book.slots.map((s) => ({ ...s, kind: book.decided[s.id]?.kind ?? s.kind }))
    .filter((s) => s.kind !== 'none' && s.kind !== 'count' && s.kind !== 'request').sort((a, b) => a.line - b.line || a.from - b.from);
  const gs = groups(heard); const saved = new Map();
  // Each member saves once a meeting. The surest groups choose first. A weaker claim
  // to a member who has already saved goes to its next best guess, or to nobody.
  for (const g of [...gs].sort((a, b) => (rank(b.votes)[0]?.[1] ?? 0) - (rank(a.votes)[0]?.[1] ?? 0))) {
    const told = g.slots.map((s) => book.decided[s.id]?.member).find(Boolean);
    const order = rank(g.votes); const [best, score] = order[0] ?? ['unknown', 0];
    g.member = told ?? (g.nameless ? 'unknown' : best); g.sure = Boolean(told) || (score >= SURE && !g.nameless);
    if (g.nameless && !told) continue;
    if (g.saves && !told && !g.sure && saved.has(best)) g.member = order.find(([m, p]) => !saved.has(m) && p > 0.15)?.[0] ?? 'unknown';
    if (g.saves && !saved.has(g.member)) saved.set(g.member, g);
  }
  const out = [];
  for (const [n, g] of gs.entries()) for (const s of g.slots) {
    const member = book.decided[s.id]?.member ?? g.member; const again = s.second ? [s.second] : [];
    // The leader often says a payment back. That is a second hearing, not more money.
    const twin = member !== 'unknown' && out.find((e) => e.member === member && e.kind === s.kind && (s.kind === 'saving' || e.heard === s.amount || s.line - e.line <= 1));
    if (twin) { twin.again.push(s.amount, ...again); twin.sure ??= book.decided[s.id]?.amount; continue; }
    const m = book.roster.find((x) => x.id === member);
    out.push({
      id: s.id, group: n, line: s.line, from: s.from, said: s.said, member, kind: s.kind, heard: s.amount, again, whoSure: g.sure, kindSure: s.kindSure || Boolean(book.decided[s.id]?.kind),
      usual: s.kind === 'saving' ? m?.usual : s.kind === 'repayment' ? m?.instalment : undefined, sure: book.decided[s.id]?.amount,
    });
  }
  // Money that may have changed hands without being heard: a member's saving, or the
  // instalment of someone who owes one.
  for (const m of book.roster) for (const [kind, usual] of [['saving', m.usual], ['repayment', m.owes > 0 && m.instalment]]) {
    if (!usual || out.some((e) => e.member === m.id && e.kind === kind)) continue;
    const id = `missing-${kind}-${m.id}`;
    out.push({ id, member: m.id, kind, heard: 0, again: [], missing: true, usual, sure: book.decided[id]?.amount, whoSure: true, kindSure: true });
  }
  // An instalment normally comes with interest, so one without it is worth asking about.
  for (const m of book.roster) if (m.owes > 0 && out.some((e) => e.member === m.id && e.kind === 'repayment' && valueOf(e) > 0) && !out.some((e) => e.member === m.id && e.kind === 'interest') && !book.extra.some((x) => x.member === m.id && x.kind === 'interest')) {
    const id = `missing-interest-${m.id}`;
    out.push({ id, member: m.id, kind: 'interest', heard: 0, again: [], missing: true, sure: book.decided[id]?.amount, whoSure: true, kindSure: true });
  }
  // Payments a person wrote in by hand.
  for (const x of book.extra) out.push({ ...x, heard: x.amount, sure: x.amount, again: [], byHand: true, whoSure: true, kindSure: true });
  return out;
}

// Members whose saving, instalment or interest was expected and never heard. They are asked to say
// their line again, close to the phone.
export const silent = (book, entries = entriesOf(book)) => book.roster.filter((m) => !book.skipped?.includes(m.id) && entries.some((e) => e.missing && e.member === m.id && e.sure == null));
// Her whole line, as she said it again. It replaces what was heard from her.
export function tellLine(book, member, amounts) {
  book.extra = book.extra.filter((x) => !x.id.startsWith(`said-${member}-`));
  const mine = entriesOf(book).filter((e) => e.member === member);
  for (const [kind, amount] of Object.entries(amounts)) {
    const [first, ...rest] = mine.filter((e) => e.kind === kind && !e.byHand);
    if (first) { decide(book, first.id, { amount }); rest.forEach((e) => decide(book, e.id, { amount: 0 })); } else if (amount > 0) book.extra.push({ id: `said-${member}-${kind}`, member, kind, amount });
  }
}

export const decide = (book, id, what) => { book.decided[id] = { ...book.decided[id], ...what }; };
export const forSolver = (book) => ({ opening: book.opening, counted: book.counted, lang: book.lang, entries: entriesOf(book) });
// Names and kinds the cash cannot check, for a person to settle. One question covers
// everything a woman said in one breath, so only its first amount is asked about.
export function unsure(entries) {
  const seen = new Set();
  return entries.filter((e) => {
    if (e.whoSure && e.kindSure && e.member !== 'unknown') return false;
    if (!e.kindSure) return true;
    if (seen.has(e.group)) return false;
    seen.add(e.group); return true;
  });
}

export function rows(book, entries = entriesOf(book)) {
  return book.roster.map((m) => {
    const mine = entries.filter((e) => e.member === m.id && KINDS[e.kind]);
    const sum = (k) => mine.filter((e) => e.kind === k).reduce((s, e) => s + valueOf(e), 0);
    return { ...m, entries: mine, savedNow: (m.saved ?? 0) + sum('saving') - sum('withdrawal'), owesNow: Math.max(0, (m.owes ?? 0) + sum('loan') - sum('repayment')) };
  });
}
