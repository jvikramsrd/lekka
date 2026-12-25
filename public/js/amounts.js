// Finds every amount in what was heard, as digits or as spoken words. This is code
// and not a language model, so an amount can be misheard but never made up.
const TE = {
  'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5, 'అయిదు': 5, 'ఆరు': 6, 'ఏడు': 7, 'ఎనిమిది': 8, 'తొమ్మిది': 9, 'పది': 10,
  'పదకొండు': 11, 'పన్నెండు': 12, 'పదమూడు': 13, 'పద్నాలుగు': 14, 'పదిహేను': 15, 'పదహారు': 16, 'పదిహేడు': 17, 'పద్దెనిమిది': 18, 'పంతొమ్మిది': 19,
  'ఇరవై': 20, 'ముప్పై': 30, 'నలభై': 40, 'యాభై': 50, 'అరవై': 60, 'డెబ్బై': 70, 'డెబ్భై': 70, 'ఎనభై': 80, 'తొంభై': 90, 'నూట': 100,
};
const HI_LIST = ('_ एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस '
  + 'तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास '
  + 'पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर '
  + 'सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सतासी अठासी नवासी '
  + 'नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे').split(' ');
const HI = Object.fromEntries(HI_LIST.map((w, i) => [w, i]).slice(1));
Object.assign(HI, { 'पांच': 5, 'पाच': 5, 'छः': 6, 'छे': 6, 'पन्द्रह': 15, 'डेढ़': 1.5, 'ढाई': 2.5 });

function word(w, lang) {
  if (lang === 'hi') {
    if (HI[w]) return { n: HI[w] };
    if (w === 'साढ़े') return { half: true };
    if (/^सौ$/.test(w)) return { times: 100 };
    if (/^(हज़ार|हजार)$/.test(w)) return { times: 1000 };
    return null;
  }
  if (TE[w]) return { n: TE[w] };
  if (/^వంద(ా|లు|ల|లే)?$/.test(w)) return { times: 100 };
  if (/^(వెయ్యి|వెయ్యిన్ని|వేయి)$/.test(w)) return { times: 1000 };
  if (/^వేల(ు)?$/.test(w)) return { times: 1000 };
  return null;
}

// Straight after a payment word an amount is expected, so a word one letter away from
// a number is taken as that number: "పొదుపు మందా" is "పొదుపు వందా", saving 100.
const DUE = /(పొదుపు|వాయిదా|వడ్డీ|జరిమానా|बचत|किस्त|ब्याज|जुर्माना)$/;
const LONG = { te: [...Object.keys(TE), 'వంద', 'వందా', 'వెయ్యి'].filter((w) => w.length >= 4), hi: Object.keys(HI).filter((w) => w.length >= 4) };
function nearWord(w, lang) {
  const oneOff = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false; return d === 1; };
  const hit = LONG[lang].filter((x) => oneOff(w, x));
  return hit.length === 1 ? word(hit[0], lang) : null;
}

// Anything this big is a phone number or a date, not a payment.
const CRORE = 10_000_000;
const TOKEN = /\d[\d,]*(?:\.\d+)?|[\p{L}\p{M}]+/gu;
export function findAmounts(text, lang) {
  const out = []; let cur = null;
  const close = () => { if (cur) { const v = cur.total + cur.part; if (v >= 5 && v < CRORE && Number.isInteger(v)) out.push({ value: v, from: cur.from, to: cur.to }); } cur = null; };
  for (const m of text.normalize('NFC').matchAll(TOKEN)) {
    const [t] = m; const at = m.index; const end = at + t.length;
    // Words of one amount stand next to each other, with only a space between.
    if (cur && /[^\s]/.test(text.slice(cur.to, at))) close();
    if (/^\d/.test(t)) {
      const v = Number(t.replaceAll(',', ''));
      close(); cur = { total: 0, part: v, from: at, to: end, digits: true };
      continue;
    }
    const w = word(t, lang) ?? (DUE.test(text.slice(0, at).trimEnd()) ? nearWord(t, lang) : null);
    if (!w) { close(); continue; }
    if (w.half) { close(); cur = { total: 0, part: 0, half: true, from: at, to: end }; continue; }
    if (w.times) {
      if (cur && cur.part > 0 && cur.part < w.times) {
        if (cur.digits && cur.part >= 100) close();
        else { const v = cur.part * w.times; if (w.times === 1000) { cur.total += v; cur.part = 0; } else { cur.total += v; cur.part = 0; } cur.to = end; cur.digits = false; continue; }
      }
      if (cur && cur.total >= 1000 && w.times === 100) { cur.total += 100; cur.to = end; continue; }
      close(); cur = { total: w.times, part: 0, from: at, to: end };
      continue;
    }
    if (cur && !cur.digits) {
      if (cur.half) { cur.part = w.n + 0.5; cur.half = false; cur.to = end; continue; }
      const tens = cur.part >= 20 && cur.part % 10 === 0 && w.n < 10 && lang === 'te';
      if (cur.part === 0 || tens) { if (w.n === 100) { cur.total += 100; } else cur.part += w.n; cur.to = end; continue; }
    }
    close();
    cur = w.n === 100 ? { total: 100, part: 0, from: at, to: end } : { total: 0, part: w.n, from: at, to: end };
  }
  close();
  return out;
}

// Lines up the amounts of two hearings of the same sound, so each has a second opinion.
export function pairUp(a, b, far = (x, y) => (x === y ? 0 : 1)) {
  const GAP = 1.6; const cost = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? 0 : j * GAP) + (j ? 0 : i * GAP)));
  const step = (i, j) => (a[i - 1].value === b[j - 1].value ? 0 : 0.8 + 0.4 * Math.min(4, far(a[i - 1].value, b[j - 1].value)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) cost[i][j] = Math.min(cost[i - 1][j - 1] + step(i, j), cost[i - 1][j] + GAP, cost[i][j - 1] + GAP);
  const out = []; let i = a.length; let j = b.length;
  while (i || j) {
    if (i && j && Math.abs(cost[i][j] - cost[i - 1][j - 1] - step(i, j)) < 1e-9) out.push([a[--i], b[--j]]);
    else if (i && Math.abs(cost[i][j] - cost[i - 1][j] - GAP) < 1e-9) out.push([a[--i], null]);
    else out.push([null, b[--j]]);
  }
  return out.reverse();
}
