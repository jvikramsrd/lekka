import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server.js';
import { toWav } from '../public/js/segment.js';
import { createBook, decide, entriesOf, unsure } from '../public/js/book.js';

const up = (s) => new Promise((r) => { s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)); });
const roster = [{ id: 'padma', name: 'Padma', native: 'పద్మ' }, { id: 'saroja', name: 'Saroja', native: 'సరోజ' }];

// A stand-in for Sarvam that answers from the request, so shapes are checked too.
const seen = [];
const fake = http.createServer(async (req, res) => {
  const parts = []; for await (const p of req) parts.push(p); const raw = Buffer.concat(parts).toString('latin1');
  seen.push({ path: req.url, raw, key: req.headers['api-subscription-key'] }); let out = {};
  if (req.url === '/speech-to-text') out = raw.includes('verbatim') ? { transcript: 'పద్మ పొదుపు నూట ఇరవై' } : { transcript: 'పద్మ పొదుపు 20', words: [] };
  if (req.url === '/v2/systemone') { const q = JSON.parse(Buffer.from(raw, 'latin1').toString()).questions; out = { answers: Object.fromEntries(Object.entries(q).map(([k, v]) => [k, { probabilities: { [k.startsWith('who') ? 'padma' : k.startsWith('what') ? 'saving' : Object.keys(v.criteria)[0]]: 0.95 } }])) }; }
  if (req.url === '/v2/chat/completions') out = { choices: [{ finish_reason: 'stop', message: { content: '{"name":"పద్మ","about":"owes","english":"x"}' } }] };
  if (req.url === '/text-to-speech') out = { audios: ['QUJD'] };
  res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out));
});
const app = createApp({ key: 'k', base: await up(fake), backoff: 1 }); const url = await up(app);
const bare = createApp({}); const bareUrl = await up(bare);
test.after(() => { [fake, app, bare].forEach((s) => { s.close(); s.closeAllConnections(); }); });
const post = async (name, data, at = url) => { const r = await fetch(`${at}/api/${name}`, { method: 'POST', body: JSON.stringify(data) }); return { status: r.status, body: await r.json() }; };
const audio = Buffer.from(toWav(new Float32Array(16000))).toString('base64');

test('a piece is heard twice, and the two amounts stay apart', async () => {
  const { body } = await post('hear', { lang: 'te', roster, audio });
  const { body: l } = await post('label', { lang: 'te', roster, want: 1, lines: [{ n: 1, ...body }] });
  assert.equal(l.slots.length, 1); assert.equal(l.slots[0].amount, 20); assert.equal(l.slots[0].second, 120); assert.equal(l.slots[0].kind, 'saving');
  const book = createBook({ lang: 'te', opening: 0, roster }); book.slots = l.slots;
  const [e] = entriesOf(book); assert.equal(e.member, 'padma'); assert.equal(unsure([e]).length, 0);
  decide(book, e.id, { amount: 120 }); assert.equal(entriesOf(book)[0].sure, 120); assert.equal(entriesOf(book)[0].heard, 20);
});
test('a spoken answer picks one of the offered amounts', async () => {
  const { body } = await post('answer', { lang: 'te', audio, options: [20, 120], question: 'q' });
  assert.equal(body.amount, 20);
});
test('a question about the book returns what to read, not an answer', async () => {
  assert.deepEqual((await post('ask', { lang: 'te', audio, roster })).body, { heard: 'పద్మ పొదుపు 20', member: 'padma', facts: ['owes'] });
});
test('bad input is refused before it costs anything', async () => {
  const n = seen.length;
  assert.equal((await post('hear', { lang: 'xx', roster, audio })).status, 400);
  assert.equal((await post('hear', { lang: 'te', roster, audio: 'AAAA' })).status, 400);
  assert.equal((await post('label', { lang: 'te', roster: [], want: 1, lines: [{ n: 1 }] })).status, 400);
  assert.equal((await post('label', { lang: 'te', roster: [{ id: 'a b', name: 'x', native: 'x' }], want: 1, lines: [{ n: 1 }] })).status, 400);
  assert.equal((await post('constructor', {})).status, 404);
  assert.equal(seen.length, n);
});
test('files outside the public folder are not served', async () => {
  for (const p of ['/..%2f.env', '/%2e%2e/server.js', '/../package.json']) assert.equal((await fetch(url + p)).status, 404);
  assert.equal((await fetch(`${url}/`)).status, 200);
});
test('without a key the sample still loads and live calls explain why not', async () => {
  assert.equal((await post('hear', { lang: 'te', roster, audio }, bareUrl)).status, 503);
  assert.equal((await fetch(`${bareUrl}/sample/meeting.json`)).status, 200);
});
test('the daily limit stops spending', async () => {
  const s = createApp({ key: 'k', base: `http://127.0.0.1:${fake.address().port}`, daily: 1, backoff: 1 }); const u = await up(s);
  await post('speak', { lang: 'te', text: 'ఒకటి' }, u); const r = await post('speak', { lang: 'te', text: 'రెండు' }, u);
  assert.equal(r.status, 503); assert.match(r.body.error, /budget/); s.close(); s.closeAllConnections();
});

// ---- Answers by voice, other languages, and voices ----------------------------
const shaped = (reply) => new Promise((ready) => {
  const calls = []; const s = http.createServer(async (req, res) => { const parts = []; for await (const p of req) parts.push(p); const raw = Buffer.concat(parts); calls.push({ path: req.url, raw: raw.toString(), json: (() => { try { return JSON.parse(raw); } catch { return null; } })() }); const [status, out] = reply(calls.at(-1)); res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(out)); });
  s.listen(0, '127.0.0.1', async () => { const a = createApp({ key: 'k', base: `http://127.0.0.1:${s.address().port}`, backoff: 1 }); const at = await up(a); ready({ at, calls, close() { for (const x of [s, a]) { x.close(); x.closeAllConnections(); } } }); });
});
test('cash is heard twice, and both totals come back when they differ', async () => {
  const f = await shaped((c) => [200, { transcript: c.raw.includes('verbatim') ? 'ஆயிரத்து தொள்ளாயிரத்து இருபது ரூபாய்' : '1,120 ரூபாய்' }]);
  assert.deepEqual((await post('answer', { lang: 'ta', audio, want: 'cash' }, f.at)).body.amounts, [1120, 1920]); f.close();
});
test('a yes, a name and a purpose are understood, and an unsure one is asked again', async () => {
  let chance = 0.9; let transcript = 'ಹೌದು'; const f = await shaped((c) => (c.path === '/speech-to-text' ? [200, { transcript }] : [200, { answers: Object.fromEntries(Object.keys(c.json.questions).map((k) => [k, { probabilities: { yes: chance, no: 1 - chance } }])) }]));
  const ask = async (more) => (await post('answer', { lang: 'kn', audio, question: 'ಸರಿಯೇ?', ...more }, f.at)).body;
  assert.equal((await ask({ want: 'yesno' })).yes, true); chance = 0.55; assert.equal((await ask({ want: 'yesno' })).yes, null);
  transcript = 'ಅದು ಪದ್ಮಾಳದ್ದು'; const n = f.calls.length;
  assert.equal((await ask({ want: 'who', roster: [{ id: 'padma', name: 'Padma', native: 'ಪದ್ಮಾ' }, { id: 'saroja', name: 'Saroja', native: 'ಸರೋಜಾ' }] })).member, 'padma'); assert.equal(f.calls.length, n + 1, 'a plain name needs no model');
  transcript = 'ಬಡ್ಡಿ'; assert.equal((await ask({ want: 'kind' })).kind, 'interest'); assert.equal((await post('answer', { lang: 'kn', audio, want: 'x', question: 'q' }, f.at)).status, 400); f.close();
});
test('a refused voice is replaced once, and Lekka keeps talking', async () => {
  const f = await shaped((c) => (c.json.model === 'bulbul:v4-flash' ? [400, { error: { message: 'no such speaker' } }] : [200, { audios: ['QUJD'] }]));
  assert.equal((await post('speak', { lang: 'te', text: 'ఒకటి' }, f.at)).body.audio, 'QUJD'); assert.equal((await post('speak', { lang: 'te', text: 'రెండు' }, f.at)).body.audio, 'QUJD');
  assert.deepEqual(f.calls.map((c) => c.json.speaker), ['kavitha_te_conversation', 'ishita', 'ishita']); f.close();
});
test('names come back only in the script asked for', async () => {
  const f = await shaped((c) => [200, { transliterated_text: c.json.input === 'Padma' ? 'பத்மா' : c.json.input }]);
  assert.deepEqual((await post('spell', { names: [{ name: 'Padma', lang: 'ta' }, { name: 'Saroja', lang: 'ta' }, { name: 'Lakshmi', lang: 'en' }] }, f.at)).body.names, ['பத்மா', '', 'Lakshmi']); f.close();
});
