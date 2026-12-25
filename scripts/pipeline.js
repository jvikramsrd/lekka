// The same path the page takes, for scripts: cut, hear twice, write entries.
import { listenFor, readLines, LANGS } from '../lib/ledger.js';
import { createBook } from '../public/js/book.js';

export async function pool(items, workers, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: workers }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

export async function hearTwice(sarvam, wav, lang, roster) {
  const keyterms = listenFor(roster, lang);
  const [a, b] = await Promise.all([
    sarvam.hear(wav, { language: LANGS[lang].code, timings: true, keyterms }),
    sarvam.hear(wav, { language: LANGS[lang].code, mode: 'verbatim', keyterms }).catch(() => ({ text: '' })),
  ]);
  return { a: a.text, b: b.text, words: a.words };
}

export async function label(sarvam, meeting, lines, workers = 5) {
  // Each piece is labelled with the two before it and the one after, for context.
  const found = await pool(lines, workers, (l, i) => readLines(sarvam, {
    lang: LANGS[meeting.lang], code: meeting.lang, roster: meeting.roster, want: [l.n], lines: lines.slice(Math.max(0, i - 2), i + 2),
  }));
  const book = createBook(meeting);
  book.slots = found.flat();
  return book;
}
