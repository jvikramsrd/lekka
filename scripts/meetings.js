// Makes meetings whose true amounts are known: written here, spoken by Bulbul, mixed
// with crowd noise. Used for the sample meeting and to measure accuracy.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { RATE, fromWav } from '../public/js/segment.js';

const ONES = ['', 'ఒకటి', 'రెండు', 'మూడు', 'నాలుగు', 'అయిదు', 'ఆరు', 'ఏడు', 'ఎనిమిది', 'తొమ్మిది', 'పది', 'పదకొండు', 'పన్నెండు', 'పదమూడు', 'పద్నాలుగు', 'పదిహేను', 'పదహారు', 'పదిహేడు', 'పద్దెనిమిది', 'పంతొమ్మిది'];
const TENS = ['', '', 'ఇరవై', 'ముప్పై', 'నలభై', 'యాభై', 'అరవై', 'డెబ్బై', 'ఎనభై', 'తొంభై'];
const two = (n) => (n < 20 ? ONES[n] : [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join(' '));
export function say(n) {
  const k = Math.floor(n / 1000); const h = Math.floor((n % 1000) / 100); const r = n % 100; const out = [];
  if (n >= 1100 && n < 2000 && !r) return `${ONES[n / 100]} వందలు`;
  if (k) out.push(k === 1 ? 'వెయ్యి' : `${two(k)} ${n % 1000 ? 'వేల' : 'వేలు'}`);
  if (h) out.push(h === 1 ? (r ? 'నూట' : 'వంద') : `${ONES[h]} ${r ? 'వందల' : 'వందలు'}`);
  if (r) out.push(two(r));
  return out.join(' ');
}

export const PEOPLE = [
  ['lakshmi', 'Lakshmi', 'లక్ష్మి', 'ishita'], ['saroja', 'Saroja', 'సరోజ', 'priya'], ['padma', 'Padma', 'పద్మ', 'neha'],
  ['ramadevi', 'Ramadevi', 'రమాదేవి', 'kavitha'], ['gangamma', 'Gangamma', 'గంగమ్మ', 'roopa'], ['nagamani', 'Nagamani', 'నాగమణి', 'simran'],
  ['kamala', 'Kamala', 'కమల', 'shreya'], ['anasuya', 'Anasuya', 'అనసూయ', 'priya'], ['yellamma', 'Yellamma', 'ఎల్లమ్మ', 'neha'], ['sujatha', 'Sujatha', 'సుజాత', 'kavitha'],
].map(([id, name, native, voice]) => ({ id, name, native, voice }));

export function random(seed) { let r = (seed * 7919 + 11) % 2147483647; const f = () => (r = (r * 48271) % 2147483647) / 2147483647; f(); f(); return f; }

export function makeMeeting(seed, size = 10) {
  const rnd = random(seed); const pick = (a) => a[Math.floor(rnd() * a.length)];
  const roster = PEOPLE.slice(0, size).map((p) => ({ ...p, usual: pick([100, 200]), saved: pick([2400, 3600, 4800, 5200]), owes: 0 }));
  const lines = []; const truth = []; const lead = roster[0].voice;
  const pay = (m, kind, amount) => { truth.push({ member: m.id, kind, amount }); return say(amount); };
  lines.push([lead, 'అందరూ వచ్చారా? సరే, ఒక్కొక్కరుగా డబ్బులు ఇవ్వండి.']);
  for (const m of roster) {
    const s = pay(m, 'saving', rnd() < 0.8 ? m.usual : pick([50, 120, 150, 160]));
    if (rnd() < 0.5) {
      m.instalment = pick([500, 650, 750, 1000, 1200]); m.owes = m.instalment * pick([3, 5, 8]);
      const r = pay(m, 'repayment', rnd() < 0.8 ? m.instalment : pick([300, 400, 600])); const i = pay(m, 'interest', pick([40, 60, 75, 90, 120]));
      lines.push(pick([
        [m.voice, `${m.native} పొదుపు ${s}, అప్పు వాయిదా ${r}, వడ్డీ ${i}.`],
        [m.voice, `నేను ${m.native}ని. పొదుపు ${s} రూపాయలు. వాయిదా ${r}, ఇంకా వడ్డీ ${i} రూపాయలు.`],
      ]));
    } else lines.push(pick([[m.voice, `${m.native} పొదుపు ${s} రూపాయలు.`], [m.voice, `ఇదిగో అక్కా, ${m.native} పొదుపు ${s}.`], [m.voice, `నాది ${s}, ${m.native} పేరున రాయండి.`]]));
  }
  const late = pick(roster.slice(1)); const f = pay(late, 'fine', pick([10, 20, 50]));
  lines.push([lead, `${late.native}, పోయిన వారం రాలేదు కదా, జరిమానా ${f} రూపాయలు కట్టు.`], [late.voice, 'సరే అక్కా, ఇదిగో తీసుకోండి.']);
  const needy = pick(roster.slice(1).filter((m) => m !== late && !m.owes).concat(roster[1])); const l = pay(needy, 'loan', pick([2000, 2500, 3000, 3500]));
  lines.push([needy.voice, `నాకు పిల్లల ఫీజుకి ${l} రూపాయలు అప్పు కావాలి.`], [lead, `సరే, ${needy.native}కి ${l} రూపాయలు అప్పు ఇస్తున్నాం.`]);
  lines.push([lead, 'అయితే ఇప్పుడు పెట్టెలో డబ్బులు లెక్కపెడదాం.']);
  const opening = pick([4000, 4500, 5250, 6100]);
  const counted = truth.reduce((s, t) => s + (t.kind === 'loan' ? -1 : 1) * t.amount, opening);
  return { lang: 'te', roster, lines, truth, opening, counted };
}

const CACHE = new URL('../.cache/', import.meta.url);
export async function speakAll(sarvam, lines, workers = 5) {
  await mkdir(CACHE, { recursive: true });
  const out = []; const queue = lines.map((l, i) => [i, ...l]);
  await Promise.all(Array.from({ length: workers }, async () => {
    for (let job; (job = queue.shift());) {
      const [i, voice, text] = job; const file = new URL(`${createHash('sha1').update(voice + text).digest('hex')}.wav`, CACHE);
      let bytes = await readFile(file).catch(() => null);
      if (!bytes) { bytes = Buffer.from(await sarvam.speak(text, { language: 'te-IN', voice, model: 'bulbul:v3', codec: 'wav', rate: RATE }), 'base64'); await writeFile(file, bytes); }
      out[i] = fromWav(bytes);
    }
  }));
  return out;
}

const loud = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
// Joins the lines with pauses, then adds five other voices talking at once and a low
// rumble. snr is how many decibels louder the speaker is than the crowd.
export function mix(clips, snr, seed) {
  const rnd = random(seed + 99); const gaps = clips.map(() => Math.floor(RATE * (0.4 + rnd() * 0.5)));
  const out = new Float32Array(clips.reduce((n, c, i) => n + c.length + gaps[i], 0));
  let at = 0; const times = clips.map((c, i) => { out.set(c, at); const t = [at / RATE, (at + c.length) / RATE]; at += c.length + gaps[i]; return t; });
  if (snr != null) {
    const crowd = new Float32Array(out.length);
    for (let k = 0; k < 5; k++) { const c = clips[Math.floor(rnd() * clips.length)]; const off = Math.floor(rnd() * c.length); for (let i = 0; i < crowd.length; i++) crowd[i] += c[(i + off) % c.length]; }
    let hum = 0; for (let i = 0; i < crowd.length; i++) { hum = hum * 0.98 + (rnd() - 0.5) * 0.02; crowd[i] += hum; }
    const g = loud(out) / loud(crowd) / 10 ** (snr / 20); let peak = 0;
    for (let i = 0; i < out.length; i++) { out[i] += crowd[i] * g; peak = Math.max(peak, Math.abs(out[i])); }
    if (peak > 0.97) for (let i = 0; i < out.length; i++) out[i] *= 0.97 / peak;
  }
  return { samples: out, times };
}
