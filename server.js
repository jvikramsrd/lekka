// Passes speech to Sarvam and back. It keeps nothing: the book stays in the browser.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS, listenFor, readAnswer, readKind, readLines, readQuestion, readWho, readYesNo } from './lib/ledger.js';
import { writeMinutes } from './lib/minutes.js';
import { PAGE, RULES, pageFrom } from './lib/paper.js';
import { SarvamError, createSarvam } from './lib/sarvam.js';
import { findAmounts } from './public/js/amounts.js';
import { forVoice, inScript, tidy } from './public/js/langs.js';

const PUBLIC = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.json': 'application/json',
};
const MAX_BODY = 2_000_000; // 30 s of 16 kHz speech is 1.3 MB as base64
// Bulbul v4 Flash has voices made for conversation in these languages. In the others,
// and whenever a voice is refused, Lekka speaks as Ishita of Bulbul v3, who can speak
// all eleven.
const TALKS = {
  te: 'kavitha_te_conversation', hi: 'roopa_hi_conversational', kn: 'chaitra_kn_conversation', mr: 'ishita_mr_conversational',
  bn: 'roopa_bn_conversational', gu: 'pooja_gu_conversational', en: 'ishita_en_customer',
};
export function voicesFor(lang, env = {}) {
  const own = env[`TTS_VOICE_${lang.toUpperCase()}`];
  return [
    own && { model: env.TTS_MODEL || 'bulbul:v3', voice: own },
    TALKS[lang] && { model: 'bulbul:v4-flash', voice: TALKS[lang] },
    { model: 'bulbul:v3', voice: 'ishita' },
  ].filter(Boolean);
}

class BadRequest extends Error {}
const need = (ok, message) => { if (!ok) throw new BadRequest(message); };
const text = (v, max) => { need(typeof v === 'string' && v.trim() && v.length <= max, 'Missing or too long text'); return v.trim(); };

export function createApp({ key, base, daily = 3000, photos = 100, perMinute = 120, backoff, env = {} } = {}) {
  const day = { date: '', used: 0, photos: 0 }; const hits = new Map(); const spoken = new Map(); const refused = new Set();
  const sarvam = createSarvam({
    key, base, backoff,
    onRequest() {
      const today = new Date().toISOString().slice(0, 10);
      if (day.date !== today) Object.assign(day, { date: today, used: 0, photos: 0 });
      if (day.used >= daily) throw new SarvamError(402, 'daily limit', 'budget');
      day.used += 1;
    },
  });

  const langOf = (b) => { need(Object.hasOwn(LANGS, b.lang), 'Unknown language'); return LANGS[b.lang]; };
  const wavOf = (b) => {
    need(typeof b.audio === 'string' && b.audio, 'Missing audio');
    const wav = Buffer.from(b.audio, 'base64');
    need(wav.length > 1000 && wav.subarray(0, 4).toString() === 'RIFF', 'Audio must be WAV');
    return wav;
  };
  const rosterOf = (b) => {
    need(Array.isArray(b.roster) && b.roster.length > 0 && b.roster.length <= 25, 'A group has 1 to 25 members');
    return b.roster.map((m) => { need(/^[\w-]{1,24}$/.test(m.id) && m.id !== 'unknown', 'Bad member id'); return { id: m.id, name: text(m.name, 40), native: tidy(text(m.native, 40)) }; });
  };

  const api = {
    // Two hearings of the same sound: digits from one, spoken words from the other.
    async hear(b) {
      const { code } = langOf(b); const wav = wavOf(b); const keyterms = listenFor(rosterOf(b), b.lang);
      const [a, second] = await Promise.all([
        sarvam.hear(wav, { language: code, timings: true, keyterms }),
        sarvam.hear(wav, { language: code, mode: 'verbatim', keyterms }).catch(() => ({ text: '' })),
      ]);
      return { a: tidy(a.text), b: tidy(second.text), words: a.words.map((w) => ({ ...w, text: tidy(w.text) })) };
    },
    async label(b) {
      const lang = langOf(b);
      need(Array.isArray(b.lines) && b.lines.length > 0 && b.lines.length <= 5, 'Bad lines');
      const lines = b.lines.map((l) => { need(Number.isInteger(l.n), 'Bad line'); return { n: l.n, a: tidy(l.a).slice(0, 1500), b: tidy(l.b).slice(0, 1500) }; });
      need(Number.isInteger(b.want), 'Bad line');
      return { slots: await readLines(sarvam, { lines, want: [b.want], roster: rosterOf(b), lang, code: b.lang }) };
    },
    // Somebody answers a question by voice. want: what kind of answer it was.
    async answer(b) {
      const { code } = langOf(b); const want = b.want ?? 'amount'; const question = want === 'cash' || want === 'who' ? '' : text(b.question, 400);
      need(['amount', 'cash', 'yesno', 'who', 'kind'].includes(want), 'Bad question');
      if (want === 'amount') need(Array.isArray(b.options) && b.options.length > 0 && b.options.length <= 5 && b.options.every((v) => Number.isInteger(v) && v >= 0), 'Bad options');
      const roster = want === 'who' ? rosterOf(b) : null; const wav = wavOf(b);
      const listen = (mode) => sarvam.hear(wav, { language: code, mode, keyterms: roster ? roster.map((m) => m.native) : [] }).then((r) => tidy(r.text));
      if (want === 'cash') {
        // Heard twice, like a payment. If the two differ she is asked about both.
        const [a, second] = await Promise.all([listen('transcribe'), listen('verbatim').catch(() => '')]);
        const biggest = (t) => Math.max(0, ...findAmounts(t, b.lang).map((x) => x.value));
        const all = [...new Set([biggest(a), biggest(second)].filter(Boolean))];
        return { heard: a || second, amounts: all };
      }
      const heard = await listen('transcribe');
      if (!heard) return { heard: '', amount: null, said: [] };
      if (want === 'yesno') return { heard, yes: await readYesNo(sarvam, { heard, question }), amounts: findAmounts(heard, b.lang).map((x) => x.value) };
      if (want === 'who') return { heard, member: await readWho(sarvam, { heard, roster, code: b.lang }) };
      if (want === 'kind') return { heard, kind: await readKind(sarvam, { heard, question, code: b.lang }) };
      return { heard, ...await readAnswer(sarvam, { heard, options: b.options, question, code: b.lang }) };
    },
    // She asks about the book by voice.
    async ask(b) {
      const lang = langOf(b); const roster = rosterOf(b);
      const heard = tidy((await sarvam.hear(wavOf(b), { language: lang.code, keyterms: roster.map((m) => m.native) })).text);
      return heard ? { heard, ...await readQuestion(sarvam, { heard, roster, lang }) } : { heard: '', member: null, facts: [] };
    },
    async speak(b) {
      const { code } = langOf(b); const words = text(b.text, 600); const id = `${b.lang} ${words}`;
      if (!spoken.has(id)) {
        let audio;
        const voices = voicesFor(b.lang, env).filter((v) => !refused.has(v.voice));
        for (const [i, v] of voices.entries()) {
          try { audio = await sarvam.speak(forVoice(words, b.lang), { language: code, ...v, pace: 0.95 }); break; } catch (e) {
            if (i === voices.length - 1 || ![400, 404, 422].includes(e.status)) throw e;
            refused.add(v.voice); console.error(`Voice ${v.voice} was refused, so another is used: ${e.message}`);
          }
        }
        if (spoken.size >= 200) spoken.delete(spoken.keys().next().value);
        spoken.set(id, audio);
      }
      return { audio: spoken.get(id) };
    },
    // Names typed in Latin letters, written in the scripts they are needed in.
    async spell(b) {
      need(Array.isArray(b.names) && b.names.length > 0 && b.names.length <= 25, 'Bad names');
      const jobs = b.names.map((x) => { need(Object.hasOwn(LANGS, x.lang), 'Unknown language'); return { name: text(x.name, 40), lang: x.lang }; });
      const out = []; const queue = jobs.map((j, i) => [i, j]);
      await Promise.all([1, 2, 3].map(async () => {
        for (let q; (q = queue.shift());) {
          const [i, { name, lang }] = q;
          const s = lang === 'en' ? name : tidy(await sarvam.spell(name, { to: LANGS[lang].code })); out[i] = inScript(s, lang) ? s.slice(0, 40) : '';
        }
      }));
      return { names: out };
    },
    // A photo of the paper book. photo starts the reading, page fetches it when it is ready.
    async photo(b) {
      const { code } = langOf(b); need(typeof b.photo === 'string' && b.photo, 'Missing photo');
      const jpg = Buffer.from(b.photo, 'base64'); need(jpg.length > 1000 && jpg[0] === 0xff && jpg[1] === 0xd8, 'The photo must be a JPEG');
      if (day.date === new Date().toISOString().slice(0, 10) && day.photos >= photos) throw new SarvamError(402, 'daily limit', 'budget');
      const job = await sarvam.readPage(jpg, { language: code, schema: PAGE, rules: RULES }); day.photos += 1;
      return { job };
    },
    async page(b) {
      langOf(b); need(typeof b.job === 'string' && /^[\w-]{8,80}$/.test(b.job), 'Bad job');
      const r = await sarvam.pageRead(b.job); if (r.status !== 'done') return { status: r.status };
      const page = pageFrom(r); const named = page.members.filter((m) => inScript(m.name, b.lang) && b.lang !== 'en');
      // A name in the group's script is also written in English letters, for the page.
      const queue = [...named];
      await Promise.all([1, 2, 3].map(async () => { for (let m; (m = queue.shift());) { m.native = m.name; m.name = await sarvam.spell(m.native, { from: LANGS[b.lang].code, to: 'en-IN' }).catch(() => '') || m.native; } }));
      return { status: 'done', ...page };
    },
    async minutes(b) {
      const lang = langOf(b);
      need(Array.isArray(b.lines) && b.lines.length > 0 && b.lines.length <= 400, 'Bad lines');
      const lines = b.lines.map((l) => tidy(String(l ?? '')).slice(0, 1500)).filter(Boolean); need(lines.length, 'Nothing was heard');
      need(lines.join('').length <= 60_000, 'That meeting is too long for one set of minutes');
      return { points: await writeMinutes(sarvam, { lines, roster: rosterOf(b), lang, code: b.lang }) };
    },
  };

  function limited(ip) {
    const now = Date.now(); const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
    recent.push(now); hits.set(ip, recent);
    if (hits.size > 5000) hits.clear();
    return recent.length > perMinute;
  }
  async function body(req) {
    const parts = []; let size = 0;
    for await (const p of req) { size += p.length; need(size <= MAX_BODY, 'That recording is too long'); parts.push(p); }
    try { const b = JSON.parse(Buffer.concat(parts).toString()); need(b && typeof b === 'object', 'Bad JSON'); return b; } catch { throw new BadRequest('Bad JSON'); }
  }
  const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  // Render puts Cloudflare in front, which names the visitor itself.
  const ipOf = (req) => (env.RENDER && req.headers['cf-connecting-ip']) || req.headers['x-forwarded-for']?.split(',').at(-1).trim() || req.socket.remoteAddress;

  async function handle(req, res) {
    const path = new URL(req.url, 'http://x').pathname;
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'");
    if (path === '/api/status') return json(res, 200, { live: Boolean(key) });
    const name = path.match(/^\/api\/(\w+)$/)?.[1];
    if (name) {
      if (!Object.hasOwn(api, name) || req.method !== 'POST') return json(res, 404, { error: 'Not found' });
      if (!key) return json(res, 503, { error: 'This copy has no Sarvam key, so only the sample meeting works.' });
      if (limited(ipOf(req))) return json(res, 429, { error: 'Too many requests. Wait a minute.' });
      return json(res, 200, await api[name](await body(req)));
    }
    const file = normalize(join(PUBLIC, path === '/' ? '/index.html' : decodeURIComponent(path)));
    if (!file.startsWith(PUBLIC)) return json(res, 404, { error: 'Not found' });
    const data = await readFile(file).catch(() => null);
    if (!data) return json(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': extname(file) === '.woff2' ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(data);
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (res.headersSent) return res.end();
      if (e instanceof BadRequest || e instanceof URIError) return json(res, 400, { error: e.message });
      if (e instanceof SarvamError) {
        console.error(`Sarvam ${e.status} at ${e.where}: ${e.message}`);
        if (e.where === 'budget') return json(res, 503, { error: 'Today’s shared demo budget is used up. The sample meeting still works.' });
        if (e.status === 402) return json(res, 503, { error: 'The Sarvam account is out of credits.' });
        if (e.status === 401 || e.status === 403) return json(res, 503, { error: 'Sarvam did not accept this server’s key.' });
        return json(res, 502, { error: 'Sarvam did not answer. Try that again.' });
      }
      console.error(e); return json(res, 500, { error: 'Something broke on the server. Try that again.' });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.loadEnvFile(); } catch { /* No .env file: use the real environment. */ }
  const key = process.env.SARVAM_API_KEY; const port = Number(process.env.PORT) || 3000;
  createApp({ key, daily: Number(process.env.DAILY_REQUESTS) || 3000, env: process.env })
    .listen(port, () => console.log(`Lekka is on http://localhost:${port}${key ? '' : ' (no key: sample meeting only)'}`));
}
