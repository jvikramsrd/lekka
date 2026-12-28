// The languages a meeting can be held in: every one that both Saaras hears and
// Bulbul speaks. What is here is what the code needs to read a transcript. What
// Lekka says aloud is in phrases.js.
import { WORDS } from './number-words.js';

const L = (name, own, code, script, words, rules) => ({ name, own, code, script, words, ...rules });
// words: what payments are called, as regular expressions on the transcript.
// under: what follows a name in "write it under Padma's name".
export const LANGS = {
  te: L('Telugu', 'తెలుగు', 'te-IN', 'Telugu',
    { saving: /పొదు/, repayment: /వాయిదా|కిస్తీ/, interest: /వడ్డీ|వడ్డి/, fine: /జరిమానా|ఫైన్/ },
    { under: /^(పేరున|పేరు|పేరుమీద|పేరిట)/, hints: ['పొదుపు', 'వాయిదా', 'అప్పు వాయిదా', 'వడ్డీ', 'జరిమానా', 'పేరున రాయండి', 'రూపాయలు'] }),
  hi: L('Hindi', 'हिन्दी', 'hi-IN', 'Devanagari',
    { saving: /बचत/, repayment: /किस्त|क़िस्त/, interest: /ब्याज/, fine: /जुर्माना|फाइन/ },
    { under: /^(के|नाम)/, hints: ['बचत', 'किस्त', 'लोन की किस्त', 'ब्याज', 'जुर्माना', 'के नाम पर लिखिए', 'रुपये'] }),
  ta: L('Tamil', 'தமிழ்', 'ta-IN', 'Tamil',
    { saving: /சேமிப்பு|சந்தா/, repayment: /தவணை/, interest: /வட்டி/, fine: /அபராத|ஃபைன்/ },
    { under: /^(பெயரில்|பெயர்|பேரில்|பேர்ல|பேருல)/, rupee: /^ரூபா|^ரூவா/, hints: ['சேமிப்பு', 'தவணை', 'கடன் தவணை', 'வட்டி', 'அபராதம்', 'பெயரில் எழுதுங்கள்', 'ரூபாய்'] }),
  kn: L('Kannada', 'ಕನ್ನಡ', 'kn-IN', 'Kannada',
    { saving: /ಉಳಿತಾಯ/, repayment: /ಕಂತು|ಕಂತಿ/, interest: /ಬಡ್ಡಿ/, fine: /ದಂಡ|ಫೈನ್/ },
    { under: /^ಹೆಸರ/, rupee: /^ರೂಪಾ|^ರೂಪಾಯಿ/, hints: ['ಉಳಿತಾಯ', 'ಕಂತು', 'ಸಾಲದ ಕಂತು', 'ಬಡ್ಡಿ', 'ದಂಡ', 'ಹೆಸರಿಗೆ ಬರೆಯಿರಿ', 'ರೂಪಾಯಿ'] }),
  ml: L('Malayalam', 'മലയാളം', 'ml-IN', 'Malayalam',
    { saving: /സമ്പാദ്യ|നിക്ഷേപ/, repayment: /തവണ|ഗഡു/, interest: /പലിശ/, fine: /പിഴ|ഫൈൻ/ },
    { under: /^പേരി/, rupee: /^രൂപ/, hints: ['സമ്പാദ്യം', 'തവണ', 'വായ്പാ തവണ', 'പലിശ', 'പിഴ', 'പേരിൽ എഴുതൂ', 'രൂപ'] }),
  mr: L('Marathi', 'मराठी', 'mr-IN', 'Devanagari',
    { saving: /बचत/, repayment: /हप्त/, interest: /व्याज/, fine: /दंड/ },
    { under: /^नावा/, rupee: /^रुप/, hints: ['बचत', 'हप्ता', 'कर्जाचा हप्ता', 'व्याज', 'दंड', 'नावावर लिहा', 'रुपये'] }),
  bn: L('Bengali', 'বাংলা', 'bn-IN', 'Bengali',
    { saving: /সঞ্চয়|জমা/, repayment: /কিস্তি/, interest: /সুদ/, fine: /জরিমানা|ফাইন/ },
    { under: /^নামে/, rupee: /^টাকা/, hints: ['সঞ্চয়', 'কিস্তি', 'ঋণের কিস্তি', 'সুদ', 'জরিমানা', 'নামে লিখুন', 'টাকা'] }),
  gu: L('Gujarati', 'ગુજરાતી', 'gu-IN', 'Gujarati',
    { saving: /બચત/, repayment: /હપ્ત/, interest: /વ્યાજ/, fine: /દંડ/ },
    { under: /^(ના|નામે|નામ)/, rupee: /^રૂપિ/, hints: ['બચત', 'હપ્તો', 'લોનનો હપ્તો', 'વ્યાજ', 'દંડ', 'ના નામે લખો', 'રૂપિયા'] }),
  pa: L('Punjabi', 'ਪੰਜਾਬੀ', 'pa-IN', 'Gurmukhi',
    { saving: /ਬੱਚਤ|ਬਚਤ/, repayment: /ਕਿਸ਼ਤ|ਕਿਸਤ/, interest: /ਵਿਆਜ|ਬਿਆਜ/, fine: /ਜੁਰਮਾਨਾ|ਫਾਈਨ/ },
    { under: /^(ਦੇ|ਨਾਂ|ਨਾਮ)/, rupee: /^ਰੁਪ/, hints: ['ਬੱਚਤ', 'ਕਿਸ਼ਤ', 'ਕਰਜ਼ੇ ਦੀ ਕਿਸ਼ਤ', 'ਵਿਆਜ', 'ਜੁਰਮਾਨਾ', 'ਦੇ ਨਾਂ ਲਿਖੋ', 'ਰੁਪਏ'] }),
  od: L('Odia', 'ଓଡ଼ିଆ', 'od-IN', 'Oriya',
    { saving: /ସଞ୍ଚୟ/, repayment: /କିସ୍ତି/, interest: /ସୁଧ/, fine: /ଜରିମାନା|ଫାଇନ/ },
    { under: /^(ନାମ|ନାଁ)/, rupee: /^ଟଙ୍କା/, hints: ['ସଞ୍ଚୟ', 'କିସ୍ତି', 'ଋଣ କିସ୍ତି', 'ସୁଧ', 'ଜରିମାନା', 'ନାମରେ ଲେଖନ୍ତୁ', 'ଟଙ୍କା'] }),
  en: L('English', 'English', 'en-IN', 'Latin',
    { saving: /\bsavings?\b/i, repayment: /\binstal?lments?\b|\bEMI\b/i, interest: /\binterest\b/i, fine: /\b(fine|penalty)\b/i },
    { under: /^(name|names)$/i, rupee: /^rupee/i, hints: ['saving', 'instalment', 'loan instalment', 'interest', 'fine', 'write it under', 'rupees'] }),
};
// The Unicode form every transcript and name is put in, so that places in one text
// mean the same everywhere. Bengali য় and Punjabi ਸ਼ can be written two ways.
export const tidy = (s) => String(s ?? '').normalize('NFC').replace(/[\u200b-\u200d\ufeff]/g, '');
for (const l of Object.values(LANGS)) {
  l.hints = l.hints.map(tidy);
  for (const k of Object.keys(l.words)) l.words[k] = new RegExp(l.words[k].source.normalize('NFC'), l.words[k].flags);
  for (const k of ['under', 'rupee']) if (l[k]) l[k] = new RegExp(l[k].source.normalize('NFC'), l[k].flags);
}
export const inScript = (text, lang) => new RegExp(`\\p{Script=${LANGS[lang].script}}`, 'u').test(text);

// ---- How amounts are said ----------------------------------------------------
// Telugu and Hindi have their own hand-written tables in amounts.js and numbers.js,
// which the published measurements were made with. The rest are built here.
const EN = ('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen').split(' ');
const EN_TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const english = Array.from({ length: 99 }, (_, i) => { const n = i + 1; return [n < 20 ? EN[n - 1] : EN_TENS[Math.floor(n / 10) - 2] + (n % 10 ? ` ${EN[(n % 10) - 1]}` : '')]; });

const each = (list, f) => list.flatMap(f);
// hundred(h, one): how h hundreds are said, alone and before more. one: words for h.
// half: "one and a half hundred" and so on, where a language says that.
const separate = (word, { first = [], bare = [], two = [], sep = ' ', join = word } = {}) => (h, w) => {
  const withUnit = (unit) => [...(h === 2 ? two : []), ...each(w, (x) => [].concat(unit).map((y) => `${x}${sep}${y}`)), ...(h === 1 ? bare : [])];
  return { alone: [...(h === 1 ? first : []), ...withUnit(word)], before: withUnit(join) };
};
const listed = (names, before) => (h) => ({ alone: names[h].split('/'), before: each(names[h].split('/'), before) });
const SAID = {
  ta: {
    hundred: listed(['', 'நூறு/ஒரு நூறு', 'இருநூறு/எரநூறு/இரண்டு நூறு', 'முந்நூறு/முன்னூறு', 'நானூறு', 'ஐநூறு/ஐந்நூறு/அஞ்சு நூறு', 'அறுநூறு', 'எழுநூறு', 'எண்ணூறு/எண்நூறு', 'தொள்ளாயிரம்'],
      (x) => (x.endsWith('ம்') ? [x.replace(/ம்$/, 'த்து'), x.replace(/ம்$/, 'த்தி')] : ['ூற்று', 'ூத்தி', 'ூற்றி'].map((e) => x.replace(/ூறு$/, e)))),
    thousand: (k, w) => {
      const own = { 1: ['ஆயிரம்', 'ஒரு ஆயிரம்'], 3: ['மூவாயிரம்'], 5: ['ஐயாயிரம்'] }[k] ?? [];
      const alone = [...own, ...each(w, (x) => (x.endsWith('ு') ? [`${x.slice(0, -1)}ாயிரம்`, `${x} ஆயிரம்`] : [`${x} ஆயிரம்`]))];
      return { alone, before: each(alone, (x) => [x.replace(/ம்$/, 'த்து'), x.replace(/ம்$/, 'த்தி')]) };
    },
  },
  ml: {
    hundred: listed(['', 'നൂറ്/ഒരുനൂറ്', 'ഇരുന്നൂറ്/ഇരുനൂറ്', 'മുന്നൂറ്', 'നാനൂറ്/നാന്നൂറ്', 'അഞ്ഞൂറ്', 'അറുനൂറ്/അറുന്നൂറ്', 'എഴുനൂറ്/എഴുന്നൂറ്', 'എണ്ണൂറ്', 'തൊള്ളായിരം'],
      (x) => (x.endsWith('ം') ? [x.replace(/ം$/, 'ത്തി')] : [x.replace(/ൂറ്$/, 'ൂറ്റി'), x.replace(/ൂറ്$/, 'ൂറ്റ')])),
    thousand: (k, w) => {
      const own = { 1: ['ആയിരം', 'ഒരായിരം'], 5: ['അയ്യായിരം'], 8: ['എണ്ണായിരം'], 9: ['ഒമ്പതിനായിരം'], 10: ['പതിനായിരം'] }[k] ?? [];
      const alone = [...own, ...each(w, (x) => [`${x.replace(/[്ു]$/, '')}ായിരം`, `${x} ആയിരം`])];
      return { alone, before: each(alone, (x) => [x.replace(/ം$/, 'ത്തി'), x.replace(/ം$/, 'ത്ത')]) };
    },
  },
  kn: {
    hundred: listed(['', 'ನೂರು/ಒಂದು ನೂರು', 'ಇನ್ನೂರು/ಎರಡು ನೂರು', 'ಮುನ್ನೂರು/ಮೂರು ನೂರು', 'ನಾನ್ನೂರು/ನಾನೂರು', 'ಐನೂರು/ಐದು ನೂರು', 'ಆರುನೂರು/ಆರ್ನೂರು', 'ಏಳುನೂರು/ಏಳ್ನೂರು', 'ಎಂಟುನೂರು/ಎಂಟ್ನೂರು', 'ಒಂಬೈನೂರು/ಒಂಬತ್ತು ನೂರು'],
      (x) => [x.replace(/ು$/, ''), x.replace(/ು$/, 'ಾ'), x]),
    thousand: (k, w) => { const n = [...(k === 1 ? [''] : []), ...w.map((x) => `${x} `)]; return { alone: n.map((x) => `${x}ಸಾವಿರ`), before: each(n, (x) => [`${x}ಸಾವಿರದ`, `${x}ಸಾವಿರ`]) }; },
  },
  mr: { hundred: separate('शे', { first: ['शंभर'], bare: ['शे', 'शंभर'], sep: '' }), thousand: separate('हजार', { bare: ['हजार'] }), half: ['दीड', 'अडीच', 'साडे', 'शे', 'हजार'] },
  bn: { hundred: separate(['শো', 'শ'], { bare: ['শো', 'শ'], two: ['দুশো', 'দুশ'], sep: '' }), thousand: separate('হাজার', { bare: ['হাজার'] }), half: ['দেড়', 'আড়াই', 'সাড়ে', 'শো', 'হাজার'] },
  gu: { hundred: separate('સો', { bare: ['સો'], two: ['બસો', 'બસ્સો'] }), thousand: separate('હજાર', { bare: ['હજાર'] }), half: ['દોઢ', 'અઢી', 'સાડા', 'સો', 'હજાર'] },
  pa: { hundred: separate('ਸੌ', { bare: ['ਸੌ'] }), thousand: separate('ਹਜ਼ਾਰ', { bare: ['ਹਜ਼ਾਰ'] }), half: ['ਡੇਢ', 'ਢਾਈ', 'ਸਾਢੇ', 'ਸੌ', 'ਹਜ਼ਾਰ'] },
  od: { hundred: separate(['ଶହ', 'ଶହେ'], { bare: ['ଶହେ', 'ଶହ'] }), thousand: separate('ହଜାର', { bare: ['ହଜାର'] }), half: ['ଦେଢ଼', 'ଅଢ଼େଇ', 'ସାଢ଼େ', 'ଶହ', 'ହଜାର'] },
  en: { hundred: separate('hundred', { bare: ['a hundred'], join: ['hundred', 'hundred and'] }), thousand: separate('thousand', { bare: ['a thousand'], join: ['thousand', 'thousand and'] }) },
};

const tables = new Map();
// Every way to say 1 to 999, and every number of thousands, for one language.
export function numberTable(lang) {
  if (tables.has(lang)) return tables.get(lang);
  const ones = [null, ...(lang === 'en' ? english : WORDS[lang].split(' ').map((ws) => ws.split('/').map((w) => w.replaceAll('_', ' '))))].map((ws) => ws?.map(tidy));
  const { hundred, thousand, half } = SAID[lang];
  const small = []; const thousands = [];
  for (let n = 1; n < 1000; n++) {
    const h = Math.floor(n / 100); const r = n % 100;
    if (!h) { small[n] = ones[n]; continue; }
    const f = hundred(h, ones[h]);
    small[n] = (r ? each(f.before, (a) => ones[r].map((b) => `${a} ${b}`)) : f.alone).map(tidy);
    if (lang === 'en' && r >= 10) small[n].push(`${ones[h][0]} ${ones[r][0]}`); // "one twenty"
  }
  for (let k = 1; k < 100; k++) { const f = thousand(k, ones[k]); thousands[k] = { alone: f.alone.map(tidy), before: f.before.map(tidy) }; }
  const halves = [];
  if (half) {
    const [one, two, more, hun, thou] = half.map(tidy);
    for (const [unit, word] of [[100, hun], [1000, thou]]) {
      halves.push([1.5 * unit, `${one} ${word}`], [2.5 * unit, `${two} ${word}`]);
      for (let x = 3; x < 10; x++) for (const w of ones[x]) halves.push([(x + 0.5) * unit, `${more} ${w} ${word}`]);
    }
  }
  const t = { small, thousands, halves }; tables.set(lang, t); return t;
}

// Given digits, Bulbul's Kannada voice drops the end of a number: it reads 120 as "one
// hundred" and 7410 as "seven thousand four hundred". Written as words it says them right.
const IN_WORDS = { kn: { lakh: ['ಲಕ್ಷ', 'ಲಕ್ಷದ'] } };
export function sayNumber(n, lang) {
  const { small, thousands } = numberTable(lang); const [alone, before] = IN_WORDS[lang].lakh; const out = [];
  const lakhs = Math.floor(n / 100_000); const k = Math.floor(n / 1000) % 100; const rest = n % 1000;
  if (lakhs) out.push(small[lakhs][0], n % 100_000 ? before : alone);
  if (k) out.push(thousands[k][rest ? 'before' : 'alone'][0]);
  if (rest) out.push(small[rest][0]);
  return out.join(' ');
}
export function forVoice(text, lang) {
  if (!IN_WORDS[lang]) return text;
  return text.replace(/\d[\d,]*\d|\d/g, (d) => { const n = Number(d.replaceAll(',', '')); return n > 0 && n < 10_000_000 ? sayNumber(n, lang) : d; });
}
