import { LANGS } from '../public/js/langs.js';

// The plain rule a person would use: the last member named before the amount, unless
// she says straight after it whose name to write it under. One vote among three.
const near = (a, b) => {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j - 1] + (a[i - 1] !== b[j - 1]), row[j] + 1, next[j - 1] + 1); row = next; }
  return row[b.length];
};
export function namesIn(text, roster, code) {
  const { under } = LANGS[code]; const words = [...text.matchAll(/[\p{L}\p{M}]+/gu)].map((m) => ({ w: m[0].toLowerCase(), at: m.index }));
  const out = [];
  words.forEach(({ w, at }, i) => {
    let best = null; let score = 9;
    for (const m of roster) {
      const native = m.native.toLowerCase();
      // Endings such as -ని and -కి are joined to the name in Telugu, and in most others.
      const d = Math.min(near(w, native), w.length > native.length ? near(w.slice(0, native.length), native) : 9);
      if (d < score) { score = d; best = m; }
    }
    if (best && score <= (best.native.length > 5 ? 2 : best.native.length > 3 ? 1 : 0)) {
      const after = words[i + 1]?.w ?? '';
      // English says it the other way round: "write it under Padma".
      const said = code === 'en' ? /^(under|for)$/.test(words[i - 1]?.w ?? '') : under.test(after);
      out.push({ id: best.id, at, under: said });
    }
  });
  return out;
}

export function byRule(text, at, roster, code) {
  const names = namesIn(text, roster, code);
  const next = names.find((n) => n.at > at); const last = names.filter((n) => n.at < at).at(-1);
  if (next?.under && !/\[/.test(text.slice(at + 1, next.at)) && next.at - at < 60) return { id: next.id, after: true };
  return { id: last?.id ?? null, after: false };
}

// The last payment word before the amount in the same sentence, if there is one.
export function kindByRule(text, at, code) {
  const sentence = text.slice(Math.max(text.lastIndexOf('.', at), text.lastIndexOf('?', at), text.lastIndexOf('।', at)) + 1, at);
  let best = null; let where = -1;
  for (const [kind, re] of Object.entries(LANGS[code].words)) { const i = [...sentence.matchAll(new RegExp(re.source, `gu${re.flags}`))].at(-1)?.index ?? -1; if (i > where) { where = i; best = kind; } }
  return best;
}
