// Three members and what they say, so that anybody can try Lekka in any language
// without setting up a group first.
import { LANGS } from './langs.js';
import { HEAD } from './phrases.js';

const NAMES = {
  te: 'లక్ష్మి సరోజ పద్మ', hi: 'लक्ष्मी सरोज पद्मा', ta: 'லட்சுமி சரோஜா பத்மா', kn: 'ಲಕ್ಷ್ಮಿ ಸರೋಜಾ ಪದ್ಮಾ', ml: 'ലക്ഷ്മി സരോജ പത്മ', mr: 'लक्ष्मी सरोज पद्मा',
  bn: 'লক্ষ্মী সরোজা পদ্মা', gu: 'લક્ષ્મી સરોજ પદ્મા', pa: 'ਲਕਸ਼ਮੀ ਸਰੋਜ ਪਦਮਾ', od: 'ଲକ୍ଷ୍ମୀ ସରୋଜ ପଦ୍ମା', en: 'Lakshmi Saroja Padma',
};
const PAID = [{ saving: 100 }, { saving: 200 }, { saving: 100, repayment: 500, interest: 20 }];
export function example(lang) {
  const names = NAMES[lang].split(' ');
  const roster = ['Lakshmi', 'Saroja', 'Padma'].map((name, i) => ({
    id: name.toLowerCase(), name, native: names[i], usual: PAID[i].saving, saved: [2400, 5200, 4800][i], owes: i === 2 ? 5000 : 0, ...(i === 2 && { instalment: 500 }),
  }));
  const rupees = LANGS[lang].hints[6];
  const lines = roster.map((m, i) => ({ name: m.name, words: `${m.native} ${Object.entries(PAID[i]).map(([k, v]) => `${HEAD[lang][k]} ${v} ${rupees}`).join(', ')}.`, english: `${m.name}: ${Object.entries(PAID[i]).map(([k, v]) => `${HEAD.en[k]} ${v}`).join(', ')}` }));
  return { lang, opening: 1000, roster, lines, right: 1920 };
}
