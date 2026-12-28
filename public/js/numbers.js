// How rupee amounts sound, so the app knows which mistakes are likely. In Telugu
// 20 (iravai) and 60 (aravai) differ by one sound, and 120 (noota iravai) turns
// into 20 when the first word is lost in the noise.
import { numberTable } from './langs.js';

const TE_ONES = ['', 'okati', 'rendu', 'moodu', 'nalugu', 'aidu', 'aaru', 'edu', 'enimidi', 'tommidi', 'padi', 'padakondu', 'pannendu', 'padamoodu', 'padnalugu', 'padihenu', 'padahaaru', 'padihedu', 'paddenimidi', 'pandommidi'];
const TE_TENS = ['', '', 'iravai', 'muppai', 'nalabai', 'yaabai', 'aravai', 'debbai', 'enabai', 'tombai'];
const HI = ('_ ek do teen chaar paanch chhah saat aath nau das gyaarah baarah terah chaudah pandrah solah satrah athaarah unnees '
  + 'bees ikkees baaees teis chaubees pachchees chhabbees sattaees athaaees untees tees ikattees battees taintees chauntees paintees chhattees saintees adtees untaalees '
  + 'chaalees iktaalees bayaalees taintaalees chauvaalees paintaalees chhiyaalees saintaalees adtaalees unchaas pachaas ikyaavan baavan tirpan chauvan pachpan chhappan sattaavan athaavan unsath '
  + 'saath iksath baasath tirsath chaunsath painsath chhiyaasath sadsath adsath unhattar sattar ikhattar bahattar tihattar chauhattar pachhattar chhihattar satattar athhattar unaasi '
  + 'assi ikyaasi bayaasi tiraasi chauraasi pachaasi chhiyaasi sataasi athaasi navaasi nabbe ikyaanve baanve tiraanve chauraanve pachaanve chhiyaanve sattaanve athaanve ninyaanve').split(' ');

const te99 = (n) => (n < 20 ? (n ? [TE_ONES[n]] : []) : [TE_TENS[Math.floor(n / 10)], ...(n % 10 ? [TE_ONES[n % 10]] : [])]);
function te999(n) {
  if (n < 100) return te99(n);
  const h = Math.floor(n / 100); const rest = te99(n % 100);
  if (h === 1) return rest.length ? ['noota', ...rest] : ['vanda'];
  return [TE_ONES[h], rest.length ? 'vandala' : 'vandalu', ...rest];
}
function telugu(n) {
  if (n < 1000) return n === 100 ? [['vanda'], ['nooru']] : [te999(n)];
  const k = Math.floor(n / 1000); const rest = te999(n % 1000);
  const forms = [k === 1 ? ['veyyi', ...rest] : [...te99(k), rest.length ? 'vela' : 'velu', ...rest]];
  if (n < 2000 && n >= 1100) forms.push([TE_ONES[Math.floor(n / 100)], n % 100 ? 'vandala' : 'vandalu', ...te99(n % 100)]);
  return forms;
}
const hi99 = (n) => (n ? [HI[n]] : []);
function hindi(n) {
  const h = Math.floor((n % 1000) / 100); const k = Math.floor(n / 1000);
  const forms = [[...(k ? [...hi99(k), 'hazaar'] : []), ...(h ? [HI[h], 'sau'] : []), ...hi99(n % 100)]];
  if (n >= 100 && n < 200) forms.push(['sau', ...hi99(n % 100)]);
  for (const [unit, word] of [[100, 'sau'], [1000, 'hazaar']]) {
    const x = n / unit;
    if (x === 1.5) forms.push(['dedh', word]);
    else if (x === 2.5) forms.push(['dhaai', word]);
    else if (x % 1 === 0.5 && x > 3 && x < 10) forms.push(['saadhe', HI[Math.floor(x)], word]);
  }
  return forms;
}

// India's scripts sit in Unicode in the same order, so one table turns any of them
// into Latin letters, near enough to show how a word sounds.
const ROMAN = Object.fromEntries('05a 06aa 07i 08ee 09u 0aoo 0bri 0ee 0fe 10ai 12o 13o 14au 15k 16kh 17g 18gh 19n 1ach 1bchh 1cj 1djh 1en 1ft 20th 21d 22dh 23n 24t 25th 26d 27dh 28n 29n 2ap 2bph 2cb 2dbh 2em 2fy 30r 31r 32l 33l 34zh 35v 36sh 37sh 38s 39h 3eaa 3fi 40ee 41u 42oo 43ri 46e 47e 48ai 4ao 4bo 4cau'.split(' ').map((x) => [parseInt(x.slice(0, 2), 16), x.slice(2)]));
const EXTRA = { 'ం': 'm', 'ং': 'ng', 'ਂ': 'n', 'ੰ': 'n', 'ં': 'n', 'ଂ': 'n', 'ം': 'm', 'ಂ': 'm', 'ं': 'n', 'ൺ': 'n', 'ൻ': 'n', 'ർ': 'r', 'ൽ': 'l', 'ൾ': 'l' };
const KEEPS_A = new Set(['te', 'ta', 'kn', 'ml', 'od']); // languages that say the "a" at the end of a word
export function roman(word, lang) {
  if (lang === 'en') return word;
  let out = ''; let open = false; // a consonant still waiting for its vowel
  for (const c of word.normalize('NFD').normalize('NFC')) {
    const n = c.codePointAt(0) & 0x7f; const consonant = n >= 0x15 && n <= 0x39 && !EXTRA[c]; const mark = n >= 0x3e && n <= 0x4d && !EXTRA[c];
    if (open && !mark && n !== 0x3c && n !== 0x71) out += 'a';
    if (n !== 0x3c && n !== 0x71) open = consonant;
    out += EXTRA[c] ?? (n === 0x4d || n === 0x3c || n === 0x71 ? '' : ROMAN[n] ?? '');
  }
  out += open && KEEPS_A.has(lang) ? 'a' : '';
  return lang === 'ta' ? out.replace(/^ch(?!ch)/, 's') : out; // Tamil writes s and ch with one letter
}
const listed = new Map();
function fromTable(n, lang) {
  const id = `${lang}${n}`;
  if (!listed.has(id)) {
    const { small, thousands, halves } = numberTable(lang); const k = Math.floor(n / 1000); const r = n % 1000;
    const words = k ? (r ? [`${thousands[k].before[0]} ${small[r][0]}`] : [thousands[k].alone[0]]) : small[n].slice(0, 1);
    if (n > 100 && n < 200 && ['gu', 'pa', 'od', 'en'].includes(lang)) words.push(small[n].at(-1)); // the "one" is often dropped
    halves.forEach(([v, w]) => { if (v === n) words.push(w); });
    listed.set(id, words.map((w) => w.split(' ').map((x) => roman(x, lang))));
  }
  return listed.get(id);
}
const LAKH = 100_000;
// Every way an amount is said, up to a crore.
export function spoken(n, lang) {
  const say = lang === 'hi' ? hindi : lang === 'te' ? telugu : (x) => fromTable(x, lang); if (n < LAKH) return say(n);
  const k = Math.floor(n / LAKH); const lakhs = lang === 'hi' ? [...hi99(k), 'laakh'] : lang === 'te' ? [...te99(k), 'laksha'] : [...fromTable(k, lang)[0], 'lakh'];
  return n % LAKH ? say(n % LAKH).map((rest) => [...lakhs, ...rest]) : [lakhs];
}

function edits(a, b, swap, gone) {
  let row = [0];
  for (let j = 1; j <= b.length; j++) row[j] = row[j - 1] + gone(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    const next = [row[0] + gone(a[i - 1])];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j - 1] + swap(a[i - 1], b[j - 1]), row[j] + gone(a[i - 1]), next[j - 1] + gone(b[j - 1]));
    row = next;
  }
  return row[b.length];
}
const LOST = 1.8; // a whole word drowned out
const sounds = new Map();
function soundGap(a, b) {
  if (a === b) return 0;
  const id = a < b ? `${a} ${b}` : `${b} ${a}`;
  if (!sounds.has(id)) sounds.set(id, Math.min(2 * LOST, 0.9 * edits(a, b, (x, y) => (x === y ? 0 : 1), () => 1)));
  return sounds.get(id);
}

// 0 means they sound the same. About 1 is one sound, about 2 is one word.
export function distance(a, b, lang) {
  let best = Infinity;
  for (const x of spoken(a, lang)) for (const y of spoken(b, lang)) {
    if (Math.abs(x.length - y.length) * LOST < best) best = Math.min(best, edits(x, y, soundGap, () => LOST));
  }
  // Seen on the live API: "three thousand five hundred" written as 3005.
  const [lo, hi] = a < b ? [a, b] : [b, a];
  if (lo >= 1000 && Math.floor(lo / 1000) === Math.floor(hi / 1000) && lo % 1000 > 0 && lo % 1000 < 10 && hi % 1000 === (lo % 1000) * 100) best = Math.min(best, 1.5);
  return best;
}

const cache = new Map();
const TOP = 20_000;
// Every amount in fives that could be mistaken for this one, nearest first.
export function soundsLike(heard, lang, within = 3.8) {
  const id = `${lang}${heard}`;
  if (!cache.has(id)) {
    const out = [];
    for (let v = 5; v <= TOP; v += v < 1000 ? 5 : 50) {
      if (v === heard) continue;
      const d = distance(heard, v, lang);
      if (d <= within) out.push({ v, d });
    }
    cache.set(id, out.sort((a, b) => a.d - b.d).slice(0, 40));
  }
  return cache.get(id);
}
