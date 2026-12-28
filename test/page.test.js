import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server.js';
import { pageFrom } from '../lib/paper.js';
import { checkColumn, oneDigit } from '../public/js/page.js';

test('a column that matches the total on the page is right', () => {
  assert.deepEqual(checkColumn([2400, 5200, 4800], 12400), { state: 'right', sum: 12400, total: 12400 });
  assert.equal(checkColumn([2400, null], null).state, 'none');
});
test('one misread digit is traced to the rows it could be in', () => {
  // 3600 was read as 8600, so the column is 5000 too much.
  const c = checkColumn([2400, 5200, 8600, 4800], 16000);
  assert.equal(c.state, 'wrong'); assert.equal(c.gap, -5000); assert.deepEqual(c.rows, [1, 2]); // 5200 to 0200 is one digit too
  assert.deepEqual(checkColumn([2400, 5200, null], 9000).rows, [2]); // an amount nobody could read
  assert.deepEqual(checkColumn([2400, 5200], 7611).rows, []); // no one digit explains 11
  assert.equal(checkColumn([2400, 5200], 1600).foot, true); // 7600 read as 1600 at the foot
  assert.ok(oneDigit(20, 70)); assert.ok(!oneDigit(20, 120)); assert.ok(!oneDigit(20, 20));
});
test('only names and whole rupees come through from Document AI', () => {
  const p = pageFrom({ result: { members: [{ name: ' పద్మ ', saved: 4800, owes: -5, usual: 1.5, instalment: '750' }, { name: '', saved: 1 }, null], total_saved: 'x', cash: 4500 }, annotations: { members: [{ saved: { confidence: 0.95 } }] } });
  assert.deepEqual(p, { members: [{ name: 'పద్మ', saved: 4800, owes: null, usual: null, instalment: null, sure: { name: 0, usual: 0, saved: 0.95, owes: 0, instalment: 0 } }], totals: { saved: null, owes: null }, cash: 4500 });
  assert.deepEqual(pageFrom({}).members, []);
});
test('a photo is started, waited for, and comes back with names in both scripts', async () => {
  let asked = 0; const seen = [];
  const fake = http.createServer(async (req, res) => {
    const parts = []; for await (const x of req) parts.push(x); const raw = Buffer.concat(parts).toString('latin1'); seen.push(`${req.method} ${req.url}`); let out = {};
    if (req.url.endsWith('/extract')) { assert.match(raw, /name="schema"/); assert.match(raw, /te-IN/); assert.match(raw, /page\.jpg/); out = { job_id: '20260707_6eb74174-e2c3' }; }
    if (req.url.endsWith('/status')) out = { status: asked++ ? 'completed' : 'processing' };
    if (req.url.endsWith('/results')) out = { status: 'completed', result: { members: [{ name: 'పద్మ', saved: 4800, owes: 6000 }, { name: 'Saroja', saved: 5200 }], total_saved: 10000 } };
    if (req.url === '/transliterate') { assert.deepEqual([JSON.parse(raw).source_language_code, JSON.parse(raw).target_language_code], ['te-IN', 'en-IN']); out = { transliterated_text: 'Padma' }; }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out));
  });
  const up = (s) => new Promise((r) => { s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)); });
  const app = createApp({ key: 'k', base: await up(fake), backoff: 1, photos: 1 }); const url = await up(app);
  const post = async (n, d) => { const r = await fetch(`${url}/api/${n}`, { method: 'POST', body: JSON.stringify(d) }); return { status: r.status, body: await r.json() }; };
  const photo = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(2000)]).toString('base64');
  try {
    assert.equal((await post('photo', { lang: 'te', photo: Buffer.alloc(2000).toString('base64') })).status, 400);
    assert.equal((await post('page', { lang: 'te', job: '../../x' })).status, 400); assert.equal(seen.length, 0);
    const { job } = (await post('photo', { lang: 'te', photo })).body;
    assert.deepEqual((await post('page', { lang: 'te', job })).body, { status: 'working' });
    const { body } = await post('page', { lang: 'te', job });
    assert.equal(body.status, 'done'); assert.deepEqual(body.members.map((m) => [m.name, m.native, m.saved]), [['Padma', 'పద్మ', 4800], ['Saroja', undefined, 5200]]); assert.equal(body.totals.saved, 10000);
    assert.equal((await post('photo', { lang: 'te', photo })).status, 503); // the day's photos are used up
  } finally { [fake, app].forEach((s) => { s.close(); s.closeAllConnections(); }); }
});
