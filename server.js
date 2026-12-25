// Passes speech to Sarvam and back. It keeps nothing: the book stays in the browser.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS, readAnswer, readLines, listenFor, readQuestion } from './lib/ledger.js';
import { SarvamError, createSarvam } from './lib/sarvam.js';

const PUBLIC = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.json': 'application/json',
};
const MAX_BODY = 2_000_000; // 30 s of 16 kHz speech is 1.3 MB as base64
const VOICE = { te: 'ishita', hi: 'ishita' };

class BadRequest extends Error {}
const need = (ok, message) => { if (!ok) throw new BadRequest(message); };
const text = (v, max) => { need(typeof v === 'string' && v.trim() && v.length <= max, 'Missing or too long text'); return v.trim(); };

export function createApp({ key, base, daily = 3000, perMinute = 120, backoff, env = {} } = {}) {
  const day = { date: '', used: 0 }; const hits = new Map(); const spoken = new Map();
  const sarvam = createSarvam({
    key, base, backoff,
    onRequest() {
      const today = new Date().toISOString().slice(0, 10);
      if (day.date !== today) Object.assign(day, { date: today, used: 0 });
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
    return b.roster.map((m) => { need(/^[\w-]{1,24}$/.test(m.id) && m.id !== 'unknown', 'Bad member id'); return { id: m.id, name: text(m.name, 40), native: text(m.native, 40) }; });
  };

  const api = {
    // Two hearings of the same sound: digits from one, spoken words from the other.
    async hear(b) {
      const { code } = langOf(b); const wav = wavOf(b); const keyterms = listenFor(rosterOf(b), b.lang);
      const [a, second] = await Promise.all([
        sarvam.hear(wav, { language: code, timings: true, keyterms }),
        sarvam.hear(wav, { language: code, mode: 'verbatim', keyterms }).catch(() => ({ text: '' })),
      ]);
      return { a: a.text, b: second.text, words: a.words };
    },
    async label(b) {
      const lang = langOf(b);
      need(Array.isArray(b.lines) && b.lines.length > 0 && b.lines.length <= 5, 'Bad lines');
      const lines = b.lines.map((l) => { need(Number.isInteger(l.n), 'Bad line'); return { n: l.n, a: String(l.a ?? '').slice(0, 1500), b: String(l.b ?? '').slice(0, 1500) }; });
      need(Number.isInteger(b.want), 'Bad line');
      return { slots: await readLines(sarvam, { lines, want: [b.want], roster: rosterOf(b), lang, code: b.lang }) };
    },
    // She answers a question by voice.
    async answer(b) {
      const { code } = langOf(b);
      need(Array.isArray(b.options) && b.options.length > 0 && b.options.length <= 5 && b.options.every((v) => Number.isInteger(v) && v >= 0), 'Bad options');
      const heard = (await sarvam.hear(wavOf(b), { language: code })).text;
      return heard ? { heard, ...await readAnswer(sarvam, { heard, options: b.options, question: text(b.question, 300), code: b.lang }) } : { heard: '', amount: null, said: [] };
    },
    // She asks about the book by voice.
    async ask(b) {
      const lang = langOf(b); const roster = rosterOf(b);
      const heard = (await sarvam.hear(wavOf(b), { language: lang.code, keyterms: roster.map((m) => m.native) })).text;
      return heard ? { heard, ...await readQuestion(sarvam, { heard, roster, lang }) } : { heard: '', member: null, facts: [] };
    },
    async speak(b) {
      const { code } = langOf(b); const words = text(b.text, 600); const id = `${b.lang} ${words}`;
      if (!spoken.has(id)) {
        const audio = await sarvam.speak(words, { language: code, voice: env[`TTS_VOICE_${b.lang.toUpperCase()}`] || VOICE[b.lang], model: 'bulbul:v3', pace: 0.9 });
        if (spoken.size >= 200) spoken.delete(spoken.keys().next().value);
        spoken.set(id, audio);
      }
      return { audio: spoken.get(id) };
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
