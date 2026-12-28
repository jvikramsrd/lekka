// Does Lekka understand every language it speaks? Bulbul says the lines from "Try it
// with your own voice", Saaras writes them down, and the names and amounts are compared
// with what was said. These are clean voices in a silent room, the easiest case there is.
//   npm run voices             (all languages: about 100 requests)
//   npm run voices -- ta,kn    (some of them)
import { namesIn } from '../lib/names.js';
import { SarvamError, createSarvam } from '../lib/sarvam.js';
import { findAmounts } from '../public/js/amounts.js';
import { example } from '../public/js/examples.js';
import { LANGS, forVoice, tidy } from '../public/js/langs.js';
import { SAY } from '../public/js/phrases.js';
import { voicesFor } from '../server.js';
import { hearTwice } from './pipeline.js';

const sarvam = createSarvam({ key: process.env.SARVAM_API_KEY, backoff: 1000 });
const langs = process.argv[2]?.split(',') ?? Object.keys(LANGS);
const amounts = (t, l) => findAmounts(tidy(t), l).map((x) => x.value).join(' ');
const table = [['Language', 'Voice', 'Amounts right (digits)', 'Amounts right (words)', 'Names right']]; const wrong = [];
for (const l of langs) {
  const { roster, lines } = example(l); const said = [...lines.map((x) => tidy(x.words)), SAY[l].today(roster[2].native, [['saving', 120], ['repayment', 1250], ['interest', 60]])];
  let voices = voicesFor(l, process.env); let digits = 0; let words = 0; let names = 0; let all = 0;
  for (const [i, text] of said.entries()) {
    let wav;
    while (!wav) try { wav = Buffer.from(await sarvam.speak(forVoice(text, l), { language: LANGS[l].code, ...voices[0], pace: 0.95, codec: 'wav', rate: 16000 }), 'base64'); } catch (e) { if (!(e instanceof SarvamError) || voices.length < 2) throw e; console.log(`${l}: ${voices[0].voice} was refused: ${e.message}`); voices = voices.slice(1); }
    const { a, b } = await hearTwice(sarvam, wav, l, roster); const want = amounts(text, l); const who = roster[Math.min(i, 2)].id;
    all++; digits += amounts(a, l) === want; words += amounts(b, l) === want; const named = namesIn(tidy(a), roster, l).some((n) => n.id === who); names += named;
    if (amounts(a, l) !== want || amounts(b, l) !== want || !named) wrong.push(`${l} said:  ${text}\n   digits: ${a}\n   words:  ${b}`);
  }
  table.push([LANGS[l].name, voices[0].voice, `${digits} of ${all}`, `${words} of ${all}`, `${names} of ${all}`]);
}
console.log(table.map((r, i) => `| ${r.join(' | ')} |${i ? '' : `\n|${'---|'.repeat(r.length)}`}`).join('\n'));
if (wrong.length) console.log(`\nWorth a look:\n${wrong.join('\n')}`);
