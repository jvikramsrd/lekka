import { decode, fromBase64, hush, listen, openEar, playPart, playSamples, playSpeech, shortAnswer, toBase64 } from './audio.js';
import { KINDS, bookTotal, nextQuestion, valueOf } from './balance.js';
import { createBook, decide, entriesOf, forSolver, rows, silent, tellLine, unsure } from './book.js';
import { example } from './examples.js';
import { LANGS, inScript, tidy } from './langs.js';
import { roman, spoken } from './numbers.js';
import { checkColumn } from './page.js';
import { HEAD, LABEL, SAY } from './phrases.js';
import { split, toWav } from './segment.js';

const $ = (id) => document.getElementById(id);
const rs = (v) => `₹${v.toLocaleString('en-IN')}`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
}
const KIND = {
  saving: ['Saving', 'saving'], repayment: ['Instalment', 'loan instalment'], interest: ['Interest', 'interest'],
  fine: ['Fine', 'fine'], loan: ['Loan given', 'new loan'], withdrawal: ['Taken back', 'savings taken back'],
};
const SAMPLE = '/sample/meeting.mp3';

// ---- State -------------------------------------------------------------------
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem(`lekka.${k}`)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`lekka.${k}`, JSON.stringify(v)); } catch { /* Private window: the book lasts until the tab closes. */ } } };
const blankGroup = { lang: 'te', opening: 0, roster: [] };
const S = {
  live: false, group: store.get('group') ?? blankGroup, sample: null, preview: blankGroup, book: null, lines: [], audio: new Map(),
  stage: 'start', time: 0, busy: 0, failed: [], ask: null, solved: null, fresh: null, note: '', skipNames: new Set(), trial: null,
};
let rec = null; let tape = null; let talk = null;

// A button in the group's language, with the English under it.
const lang = () => (S.book ?? (S.group.roster.length ? S.group : S.preview)).lang;
const both = (key, english) => { const own = LABEL[lang()]?.[key]; return own ? [h('span', { class: 'own', lang: lang() }, own), h('small', {}, english)] : english; };
const nameOf = (id) => S.book.roster.find((m) => m.id === id);
const say = (text) => { S.note = text; $('note').textContent = text; };
async function api(name, data) {
  const r = await fetch(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null);
  if (!r) throw new Error('No connection to the server. Check the network and try again.');
  const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error ?? 'The server did not answer.');
  return b;
}
function keep() {
  if (!S.sample && !S.trial && S.book) store.set('meeting', { book: S.book, lines: S.lines, stage: S.stage });
}

// ---- Hearing the meeting -----------------------------------------------------
function begin(book, sample, trial = null) {
  stopTalking(); hush(); Object.assign(S, { book, sample, trial, lines: [], time: 0, failed: [], ask: null, solved: null, fresh: null, stage: 'meeting' });
  S.audio.clear(); S.skipNames.clear();
}

async function openSample(play) {
  const s = await (await fetch('/sample/meeting.json')).json();
  begin(createBook(s), s); say('A made-up meeting with computer voices and crowd noise. What Saaras heard is real, mistakes included.');
  if (!play) return endSample();
  tape = new Audio(SAMPLE);
  tape.ontimeupdate = () => { S.time = tape?.currentTime ?? 0; showUpTo(S.time); };
  tape.onended = endSample;
  await tape.play().catch(() => endSample());
  render();
}
const spokenAt = (slot) => { const l = (S.sample ?? S).lines.find((x) => x.n === slot.line); return l ? l.start + (wordAt(l, slot.from)?.start ?? 0) : 0; };
function showUpTo(t) {
  const { slots, lines } = S.sample; const n = S.book.slots.length;
  S.book.slots = slots.filter((s) => spokenAt(s) <= t); S.lines = lines.filter((l) => l.start <= t);
  if (n !== S.book.slots.length) render(); else renderStart();
}
function endSample() {
  if (tape) { tape.onended = null; tape.ontimeupdate = null; tape.pause(); tape = null; }
  S.book.slots = S.sample.slots; S.lines = S.sample.lines; next();
}

// Pieces are heard two at a time. Each is labelled once the piece after it is known,
// because "write it under Padma" can come just after a cut.
const queue = []; let working = 0;
function addPiece({ start, samples }) {
  const line = { n: S.lines.length + 1, start, a: null, b: '', words: [] };
  S.lines.push(line); S.audio.set(line.n, samples); queue.push(line); S.busy++; pump(); render();
}
async function pump() {
  while (working < 2 && queue.length) {
    const line = queue.shift(); const { book } = S; working++;
    api('hear', { lang: book.lang, audio: toBase64(toWav(S.audio.get(line.n))), roster: book.roster.map(({ id, name, native }) => ({ id, name, native })) })
      .then((r) => Object.assign(line, r), (e) => { line.a = ''; S.failed.push(line.n); say(e.message); })
      .finally(() => { working--; if (S.book === book) { labelReady(); pump(); render(); } });
  }
}
function labelReady() {
  const { book } = S; const over = S.stage !== 'meeting';
  S.lines.forEach((l, i) => {
    const after = S.lines[i + 1];
    if (l.a == null || l.asked || !(after ? after.a != null : over)) return;
    l.asked = true;
    api('label', { lang: book.lang, want: l.n, roster: book.roster.map(({ id, name, native }) => ({ id, name, native })), lines: S.lines.slice(Math.max(0, i - 2), i + 2).map(({ n, a, b }) => ({ n, a, b })) })
      .then(({ slots }) => book.slots.push(...slots), (e) => { S.failed.push(l.n); say(e.message); })
      .finally(() => { if (S.book !== book) return; S.busy--; keep(); if (S.stage === 'working' && !S.busy) next(); else render(); });
  });
}
async function record(trial) {
  if (!trial?.lines && !S.group.roster.length) return editGroup(() => record());
  begin(createBook(trial?.lines ? trial : S.group), null, trial?.lines ? trial : null); S.busy = 0;
  try {
    rec = await listen({ onpiece: addPiece, ontime: (t) => { if (Math.floor(t) !== Math.floor(S.time)) { S.time = t; renderStart(); } } });
    say('Listening. Put the phone in the middle of the group.');
  } catch { S.stage = 'start'; say('Lekka needs the microphone. Allow it in the browser, then try again.'); }
  render();
}
async function stopRecording() { const r = rec; rec = null; await r.stop(); finish(); }
function finish() { S.stage = 'working'; say(''); labelReady(); if (!S.busy) next(); else render(); }
function fromFile() {
  if (!S.group.roster.length) return editGroup(fromFile);
  const pick = h('input', { type: 'file', accept: 'audio/*' });
  pick.onchange = async () => {
    const f = pick.files[0]; if (!f) return;
    begin(createBook(S.group), null); S.busy = 0; say(`Reading ${f.name}`); render();
    try { split(await decode(await f.arrayBuffer())).forEach(addPiece); finish(); } catch { S.stage = 'start'; say('That file could not be read as audio. Try an MP3, M4A or WAV file.'); render(); }
  };
  pick.click();
}
function retry() {
  const again = [...new Set(S.failed)]; S.failed = []; S.stage = 'working';
  for (const n of again) { const l = S.lines.find((x) => x.n === n); S.busy++; if (l.a) { l.asked = false; } else { l.a = null; l.asked = false; queue.push(l); } }
  labelReady(); pump(); render();
}

// ---- What to ask next --------------------------------------------------------
function next() {
  S.ask = null; S.solved = null; if (talk) { talk.ear.cancel(); hush(); }
  if (S.failed.length) S.stage = 'failed';
  else {
    const entries = entriesOf(S.book); const name = unsure(entries).find((e) => !S.skipNames.has(e.id)); const quiet = silent(S.book, entries)[0];
    if (name) { S.stage = 'names'; S.ask = name; }
    else if (quiet) { S.stage = 'again'; S.ask = { member: quiet.id, said: null }; }
    else if (S.book.counted == null) S.stage = 'count';
    else {
      const q = nextQuestion({ ...forSolver(S.book), asked: S.book.asked }); S.solved = q;
      if (q.done) S.stage = 'done'; else if (q.recount) S.stage = 'recount'; else { S.stage = 'ask'; S.ask = { ...entries.find((e) => e.id === q.ask.id), options: q.ask.options, huge: q.ask.huge }; }
    }
  }
  keep(); render();
}
function settle(id, what) { if (S.stage === 'ask') S.book.asked = (S.book.asked ?? 0) + 1; decide(S.book, id, what); S.fresh = id; next(); }

// ---- Playing back ------------------------------------------------------------
// The word at a place in the transcript, found by walking through it word by word.
function wordAt(line, at) {
  let i = 0;
  for (const w of line.words ?? []) { const p = line.a.indexOf(w.text, i); if (p < 0) continue; i = p + w.text.length; if (i > at) return w; }
  return null;
}
function moment(e) {
  const line = S.lines.find((l) => l.n === e.line); if (!line) return null;
  const w = wordAt(line, e.from); if (!w) return null;
  const from = Math.max(0, w.start - 2.6); const to = w.end + 1.4;
  if (S.sample) return () => playPart(SAMPLE, line.start + from, line.start + to);
  const samples = S.audio.get(e.line); return samples ? () => playSamples(samples, from, to) : null;
}
// Each member can be spoken to in her own language, if her name has been written in it.
const voiceOf = (m) => (m?.lang && m.lang !== S.book.lang && m.spelt?.[m.lang] ? { lang: m.lang, name: m.spelt[m.lang] } : { lang: S.book.lang, name: m?.native ?? '' });
async function speak(m, make) {
  const v = voiceOf(m);
  try { await playSpeech((await api('speak', { lang: v.lang, text: make(SAY[v.lang], v.name) })).audio); } catch (e) { say(e.message); }
}
const herLine = (m) => (p, name) => [p.today(name, m.entries.filter((e) => valueOf(e) > 0).map((e) => [e.kind, valueOf(e)])), p.saved(m.savedNow), p.owes(m.owesNow)].join(' ');
const readOut = (m) => speak(m, (p, name) => `${herLine(m)(p, name)} ${p.right}`);

// ---- Talking it through -------------------------------------------------------
// Lekka finishes the book aloud: it asks, waits for the answer, says it back and goes
// on. Every step can also be tapped, and a tap moves the conversation along.
const turnId = () => `${S.stage} ${S.ask?.id ?? S.ask?.member ?? ''}`;
function stopTalking() { const t = talk; if (!t) return; talk = null; t.ear.close(); hush(); }
async function tell(me, m, make) {
  const v = voiceOf(m); const text = make(SAY[v.lang], v.name);
  me.log.push({ lang: v.lang, text, english: v.lang === 'en' ? '' : make(SAY.en, m?.name ?? '') }); me.phase = 'speaking'; renderSide();
  const { audio } = await api('speak', { lang: v.lang, text }); if (talk === me) await playSpeech(audio);
}
async function hearReply(me, m) {
  me.phase = 'listening'; renderSide();
  const wav = await me.ear.hear((level) => { const bar = document.querySelector('.level i'); if (bar) bar.style.transform = `scaleX(${Math.min(1, level * 9).toFixed(3)})`; });
  if (wav && talk === me) { me.phase = 'thinking'; renderSide(); }
  return wav && { audio: toBase64(wav), lang: voiceOf(m).lang };
}
async function reply(me, m, body) {
  const heard = await hearReply(me, m); if (!heard) return null;
  const r = await api('answer', { ...heard, ...body }); if (r.heard) me.log.push({ hers: true, lang: heard.lang, text: r.heard }); return r;
}
// Asks until there is an answer, twice at most. After that the answer has to be tapped.
async function untilAnswered(me, m, alive, make, body, use) {
  for (let i = 0; i < 2 && alive(); i++) {
    await tell(me, m, i ? (p) => p.sorry : make); if (!alive()) return true;
    const r = await reply(me, m, { ...body, question: make(SAY[voiceOf(m).lang], voiceOf(m).name) }); if (!alive()) return true;
    if (r && await use(r)) return true;
  }
  if (alive()) await tell(me, m, (p) => p.tap);
  return !alive();
}
const agrees = async (me, m, alive, make) => {
  for (let i = 0; i < 2 && alive(); i++) {
    await tell(me, m, i ? (p) => p.sorry : make); if (!alive()) return {};
    const r = await reply(me, m, { want: 'yesno', question: make(SAY[voiceOf(m).lang], voiceOf(m).name) }); if (r && r.yes != null) return r;
  }
  return {};
};
const shortRoster = () => S.book.roster.map(({ id, name, native }) => ({ id, name, native }));
const TURNS = {
  async names(me, alive) {
    const e = S.ask; const play = moment(e); if (play) { me.phase = 'speaking'; renderSide(); await play(); if (!alive()) return true; }
    return e.kindSure
      ? untilAnswered(me, null, alive, (p) => p.whose(e.kind, e.heard), { want: 'who', roster: shortRoster() }, async (r) => { if (!r.member) return false; settle(e.id, { member: r.member }); await tell(me, nameOf(r.member), (p, n) => p.noted[0](n)); return true; })
      : untilAnswered(me, null, alive, (p) => p.which(e.heard), { want: 'kind' }, async (r) => { if (!KINDS[r.kind] && r.kind !== 'none') return false; settle(e.id, { kind: r.kind }); return true; });
  },
  async again(me, alive) {
    const m = nameOf(S.ask.member);
    for (let i = 0; i < 2 && alive(); i++) {
      await tell(me, m, i ? (p) => p.sorry : (p, n) => p.again(n)); if (!alive()) return true;
      const heard = await hearReply(me, m); if (!alive()) return true; if (!heard) continue;
      const said = await lineFrom(heard.audio, heard.lang, m); if (!alive()) return true;
      if (said.heard) me.log.push({ hers: true, lang: heard.lang, text: said.heard });
      const list = Object.keys(KINDS).filter((k) => said[k]).map((k) => [k, said[k]]); if (!list.length) continue;
      const { yes } = await agrees(me, m, alive, (p, n) => `${p.today(n, list)} ${p.right}`); if (!alive()) return true;
      if (yes) { tellLine(S.book, m.id, Object.fromEntries(['saving', ...(m.owes > 0 ? ['repayment', 'interest'] : [])].map((k) => [k, said[k] ?? 0]).concat(list))); next(); await tell(me, m, (p, n) => p.noted[0](n)); return true; }
    }
    if (alive()) await tell(me, m, (p) => p.tap); return !alive();
  },
  async count(me, alive) {
    return untilAnswered(me, null, alive, (p) => (me.recounted ? p.recount : p.count), { want: 'cash' }, async (r) => {
      const maybe = [...(r.amounts ?? [])]; const tried = new Set();
      while (maybe.length && tried.size < 4) {
        const v = maybe.shift(); if (tried.has(v)) continue; tried.add(v);
        const a = await agrees(me, null, alive, (p) => p.counted(v)); if (!alive()) return true;
        if (a.yes) { S.book.counted = v; next(); return true; }
        maybe.unshift(...(a.amounts ?? []).filter((x) => x >= 50));
      }
      return false;
    });
  },
  async ask(me, alive) {
    const e = S.ask; const m = nameOf(e.member); const { offer } = choices(e); const gap = S.book.counted - bookTotal(S.book.opening, entriesOf(S.book));
    if (gap && me.gap !== S.book.counted) { me.gap = S.book.counted; await tell(me, null, (p) => p.gap(Math.abs(gap), gap > 0)); if (!alive()) return true; }
    const make = (p, n) => (e.missing ? p.paid(n, e.kind) : p.ask(n, e.kind, offer.filter(Boolean)));
    const settled = async (v) => { settle(e.id, { amount: v }); await tell(me, m, (p, n) => p.noted[v === e.heard ? 0 : 1](n)); return true; };
    if (e.missing) {
      return untilAnswered(me, m, alive, make, { want: 'yesno' }, async (r) => { const v = r.yes ? (r.amounts?.[0] ?? offer.find(Boolean)) : r.yes === false ? 0 : null; return v == null ? false : settled(v); });
    }
    return untilAnswered(me, m, alive, make, { want: 'amount', options: offer }, async (r) => (r.amount == null ? false : settled(r.amount)));
  },
  async recount(me) {
    if (me.recounted) { await tell(me, null, (p) => p.recount); return false; }
    me.recounted = true; S.book.counted = null; S.book.asked = 0; next(); return true;
  },
  async done(me) { await tell(me, null, (p) => p.match); return false; },
};
// On a phone the panel is below the cover, so bring it up.
const toPanel = () => { if (matchMedia('(max-width: 72rem)').matches) $('side').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
async function talkThrough() {
  if (talk) return; hush();
  let ear; try { ear = await openEar(); } catch { return say('Lekka needs the microphone. Allow it in the browser, then try again.'); }
  const me = { ear, log: [], phase: 'speaking' }; talk = me; say(''); render(); toPanel();
  try {
    while (talk === me && TURNS[S.stage]) { const at = turnId(); if (!await TURNS[S.stage](me, () => talk === me && turnId() === at)) break; }
  } catch (e) { say(e.message); }
  if (talk === me) stopTalking(); render();
}
function talkPanel() {
  if (!talk) return null;
  const status = { speaking: 'Lekka is speaking', listening: 'Your turn. Just speak.', thinking: 'One moment' }[talk.phase];
  return h('section', { class: `talk ${talk.phase}`, 'aria-label': 'Conversation' },
    h('p', { class: 'turn', role: 'status' }, status), h('div', { class: 'level', 'aria-hidden': 'true' }, h('i')),
    h('ol', {}, talk.log.slice(-3).map((l) => h('li', { class: l.hers ? 'hers' : '' }, h('span', { lang: l.lang }, l.text), l.english ? h('small', {}, l.english) : null))),
    h('div', { class: 'row' }, talk.phase === 'listening' && h('button', { onclick: () => talk?.ear.finish() }, 'I have finished'), h('button', { onclick: () => { stopTalking(); render(); } }, 'Stop talking')));
}

// ---- Drawing -----------------------------------------------------------------
function render() { renderStart(); renderSheet(); renderSide(); renderHeard(); }

function renderStart() {
  const el = $('start');
  if (S.stage === 'meeting' && tape) {
    if (!el.querySelector('progress')) el.replaceChildren(h('progress', { max: S.sample.seconds, 'aria-label': 'Sample meeting' }), h('span', { class: 'clock' }), h('button', { class: 'main', onclick: endSample }, 'Skip to the end'));
    el.querySelector('progress').value = S.time; el.querySelector('.clock').textContent = clock(S.time); return;
  }
  if (S.stage === 'meeting' && rec) return el.replaceChildren(h('button', { class: 'recording', onclick: stopRecording }, both('end', 'End the meeting')), h('span', { class: 'clock' }, clock(S.time)));
  if (S.stage === 'working') return el.replaceChildren(h('progress', { 'aria-label': 'Writing the book' }), h('span', {}, 'Writing the book'));
  el.replaceChildren(
    h('button', { class: S.sample ? '' : 'main', onclick: () => openSample(true) }, both('sample', S.sample ? 'Play the sample again' : 'Play the sample meeting')),
    ...(S.live ? [h('button', { onclick: tryIt }, 'Try it with your own voice', h('small', {}, `in ${Object.keys(LANGS).length} languages`)), h('button', { onclick: () => record() }, both('record', 'Record your meeting')), h('button', { onclick: fromFile }, 'Use a recording')] : []),
    h('button', { onclick: () => editGroup() }, both('group', S.group.roster.length ? 'Your group' : S.live ? 'Set up your group, or photograph its book' : 'Set up your group')),
    ...(past().length ? [h('button', { onclick: passbook }, 'Past meetings')] : []),
  );
}

function renderSheet() {
  const { book } = S; const el = $('sheet');
  const shown = book ?? createBook(S.group.roster.length ? S.group : S.preview);
  const entries = book ? entriesOf(book) : []; const lines = rows(shown, entries); const all = entries.filter((e) => valueOf(e) > 0 || e.sure != null);
  const kinds = Object.keys(KIND).filter((k) => k !== 'withdrawal' || all.some((e) => e.kind === k));
  const doubt = new Map(S.stage === 'ask' ? S.solved.entries.map((r) => { const e = entries.find((x) => x.id === r.id); return [r.id, e.sure != null ? 0 : 1 - (r.options.find((o) => o.v === valueOf(e))?.p ?? 0)]; }) : []);
  const cell = (e) => {
    const changed = e.sure != null && e.sure !== e.heard; const d = doubt.get(e.id) ?? 0;
    if (!valueOf(e) && !changed && d < 0.05) return null;
    const label = `${nameOf(e.member)?.name ?? 'Nobody yet'}, ${KIND[e.kind][1]}, ${rs(valueOf(e))}${changed ? `, corrected from ${rs(e.heard)}` : ''}`;
    return h('button', { class: `amount${S.ask?.id === e.id ? ' asked' : ''}${changed && S.fresh === e.id ? ' new' : ''}${(!e.whoSure || !e.kindSure) ? ' who-doubt' : ''}`, 'data-doubt': d > 0.04, style: d > 0.04 ? `--doubt:${Math.min(1, 0.2 + d).toFixed(2)}` : null, 'aria-label': label, onclick: () => fix(e) },
      changed ? [e.heard ? h('s', {}, e.heard.toLocaleString('en-IN')) : null, h('b', {}, e.sure.toLocaleString('en-IN'))] : valueOf(e) ? valueOf(e).toLocaleString('en-IN') : '–');
  };
  const total = (k) => all.filter((e) => e.kind === k).reduce((s, e) => s + valueOf(e), 0);
  const lost = entries.filter((e) => e.member === 'unknown');
  const done = S.stage === 'done';
  el.replaceChildren(
    lost.length ? h('div', { class: 'nobody' }, 'No name yet: ', lost.map(cell)) : '',
    h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', { class: 'who', scope: 'col' }, 'Member'), kinds.map((k) => h('th', { scope: 'col' }, h('small', { lang: shown.lang }, HEAD[shown.lang][k]), KIND[k][0])), h('th', { scope: 'col' }, 'Total saved'), h('th', { scope: 'col' }, 'Still owes'), done && S.live ? h('th', { scope: 'col' }, 'Her line, aloud') : null)),
      h('tbody', {}, lines.map((m) => h('tr', {}, h('th', { class: 'who', scope: 'row' }, m.name, m.native !== m.name ? h('small', { lang: shown.lang }, m.native) : null, m.lang && m.lang !== shown.lang ? h('small', {}, `speaks ${LANGS[m.lang].name}`) : null),
        kinds.map((k) => h('td', {}, m.entries.filter((e) => e.kind === k).map(cell))), h('td', { class: 'after' }, m.savedNow.toLocaleString('en-IN')), h('td', { class: 'after' }, m.owesNow ? m.owesNow.toLocaleString('en-IN') : ''),
        done && S.live ? h('td', { class: 'aloud' }, h('button', { class: 'say', onclick: () => readOut(m), 'aria-label': `Read ${m.name}’s line aloud` }, 'Play'), h('button', { class: 'say', onclick: () => slip(m), 'aria-label': `Send ${m.name} her line` }, 'Send')) : null))),
      h('tfoot', {}, h('tr', {}, h('th', { class: 'who', scope: 'row' }, 'Total'), kinds.map((k) => h('td', {}, total(k) ? total(k).toLocaleString('en-IN') : '')), h('td'), h('td'), done && S.live ? h('td') : null)))),
  );
}

const compare = () => {
  const total = bookTotal(S.book.opening, entriesOf(S.book)); const gap = S.book.counted - total;
  return h('dl', { class: 'compare' }, h('dt', {}, both('book', 'The book says')), h('dd', {}, rs(total)), h('dt', {}, both('box', 'The box has')), h('dd', {}, rs(S.book.counted)),
    gap ? [h('dt', { class: 'gap' }, gap > 0 ? both('extra', 'Extra in the box') : both('missing', 'Missing from the box')), h('dd', { class: 'gap' }, rs(Math.abs(gap)))] : null);
};
const listenTo = (e) => { const play = moment(e); return play && h('button', { onclick: play }, both('hear', 'Hear that moment')); };
const talkButton = () => (S.live && !talk ? h('button', { class: 'talk-start', onclick: talkThrough }, both('talk', 'Talk it through with Lekka')) : null);
const choices = (ask) => ({ offer: [...new Set([...ask.options.slice(0, 3).filter((o) => o.p > 0.03).map((o) => o.v), ask.heard])].sort((a, b) => a - b), best: ask.options.find((o) => o.v !== ask.heard)?.v });

function renderSide() {
  const el = $('side'); el.hidden = !S.book; if (!S.book) return;
  const { ask } = S; const L = S.book.lang; const parts = {
    meeting: () => [h('h2', {}, `${S.book.slots.length} ${S.book.slots.length === 1 ? 'amount' : 'amounts'} heard so far`), S.trial ? [h('p', {}, 'Read these aloud, one after another, as if you were at the meeting. Then end the meeting.'), h('ol', { class: 'script' }, S.trial.lines.map((l) => h('li', {}, h('span', { lang: L }, l.words), L === 'en' ? null : h('small', {}, l.words.replace(/[\p{L}\p{M}]+/gu, (w) => roman(tidy(w), L)), h('br'), l.english))))]
      : h('p', {}, 'Nobody has to stop and dictate. When the meeting ends, count the cash.')].flat(),
    working: () => [h('h2', {}, 'Writing the last lines'), h('p', {}, `${S.busy} ${S.busy === 1 ? 'piece' : 'pieces'} of the meeting left.`)],
    failed: () => [h('h2', {}, `${new Set(S.failed).size} ${new Set(S.failed).size === 1 ? 'piece was' : 'pieces were'} not heard`), h('p', {}, S.note), h('button', { class: 'big', onclick: retry }, 'Try them again')],
    names: () => {
      const known = ask.member !== 'unknown'; const m = nameOf(ask.member);
      // Whoever has not been heard yet is the likeliest owner of a payment with no name.
      const quiet = new Set(silent(S.book).map((x) => x.id));
      const others = S.book.roster.filter((x) => x.id !== ask.member).sort((a, b) => quiet.has(b.id) - quiet.has(a.id));
      return [h('h2', {}, !ask.kindSure ? `${known ? `${m.name}’s` : 'This'} ${rs(ask.heard)}: what was it for?` : `Whose ${KIND[ask.kind][1]} is this ${rs(ask.heard)}?`),
        h('p', {}, 'The cash total can’t show a wrong name or column, so please check.'), talkButton(), listenTo(ask),
        !ask.kindSure ? h('div', { class: 'choices names' }, Object.keys(KIND).map((k) => h('button', { class: k === ask.kind ? 'big' : '', onclick: () => settle(ask.id, { kind: k }) }, KIND[k][0])), h('button', { onclick: () => settle(ask.id, { kind: 'none' }) }, 'Not a payment'))
          : h('div', { class: 'choices names' }, known && h('button', { class: 'big', onclick: () => settle(ask.id, { member: ask.member }) }, m.name), others.map((x) => h('button', { class: !known && quiet.has(x.id) ? 'big' : '', onclick: () => settle(ask.id, { member: x.id }) }, x.name)), h('button', { onclick: () => settle(ask.id, { kind: 'none' }) }, 'Not a payment'))];
    },
    again: () => {
      const m = nameOf(ask.member); const mine = entriesOf(S.book).filter((e) => e.member === m.id); const kinds = ['saving', ...(m.owes > 0 ? ['repayment', 'interest'] : [])];
      const inputs = kinds.map((k) => [k, h('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, id: `say-${k}`, value: ask.said?.[k] ?? (mine.filter((e) => e.kind === k).reduce((s, e) => s + valueOf(e), 0) || null) })]);
      const none = mine.every((e) => e.missing);
      return [h('h2', {}, none ? `${m.name} was not heard` : `Part of ${m.name}’s line was not heard`), h('p', {}, 'Ask her to say it once more, close to the phone.'), talkButton(),
        h('div', { class: 'row' }, S.live && h('button', { onclick: () => speak(m, (p, n) => p.again(n)) }, 'Ask her aloud'), S.live && h('button', { class: ask.said ? '' : 'big', onclick: (ev) => sayAgain(ev.currentTarget) }, 'Record her line')),
        ask.said && h('p', { class: 'why' }, `Heard: “${ask.said.heard}”. Check the amounts with her before writing them in.`),
        h('form', { class: 'line', onsubmit: (ev) => { ev.preventDefault(); tellLine(S.book, m.id, Object.fromEntries(inputs.map(([k, i]) => [k, Math.max(0, Math.round(Number(i.value) || 0))]))); next(); } },
          inputs.map(([k, i]) => [h('label', { for: i.id }, KIND[k][0]), i]).flat(), h('button', { class: ask.said || !S.live ? 'big' : '' }, 'Write in her line')),
        h('div', { class: 'row' }, h('button', { onclick: () => { (S.book.skipped ??= []).push(m.id); next(); } }, 'She is not here'))];
    },
    count: () => {
      const input = h('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, id: 'cash', value: S.sample?.counted ?? null });
      return [h('h2', {}, both('count', 'Now count the cash')), h('p', {}, S.trial ? `If you read the lines as written, the box should have ${rs(S.trial.right)}. Say or type ${rs(S.trial.right + 100)} instead to watch Lekka look for a mistake.` : S.sample ? 'The sample group counted this much. Change it to see what Lekka makes of a different count.' : `The box started with ${rs(S.book.opening)}.`), talkButton(),
        h('form', { onsubmit: (ev) => { ev.preventDefault(); const v = Number(input.value); if (input.value !== '' && v >= 0) { S.book.counted = Math.round(v); next(); } } }, h('label', { for: 'cash' }, 'Cash in the box, in rupees'), input, h('button', { class: 'big' }, both('compare', 'Compare with the book')))];
    },
    ask: () => {
      const m = nameOf(ask.member); const { offer, best } = choices(ask); const question = (p, n) => (ask.missing ? p.paid(n, ask.kind) : p.ask(n, ask.kind, offer.filter(Boolean)));
      const sound = (v) => spoken(v, L)[0].join(' ');
      return [compare(), h('h2', {}, ask.missing ? `${m.name}, did you pay your ${KIND[ask.kind][1]} today?` : `${m.name}, was your ${KIND[ask.kind][1]} ${offer.filter(Boolean).map(rs).join(' or ')}?`),
        h('p', { class: 'why' }, ask.missing ? `No ${KIND[ask.kind][1]} was heard from her, and ${rs(best || ask.usual)} would explain the gap.`
          : ask.huge ? `Lekka wrote ${rs(ask.heard)}, which is far more than a usual payment. Noise can add zeros to an amount.`
          : `Lekka wrote ${rs(ask.heard)}, but ${best ? `“${sound(best)}” (${best}) can sound like “${sound(ask.heard)}” (${ask.heard})` : 'the money may not have been paid'}. The shaded amounts could explain the gap too, and her answer would settle the most.`),
        h('div', { class: 'choices' }, offer.map((v) => h('button', { class: 'big', onclick: () => settle(ask.id, { amount: v }) }, v ? rs(v) : both('nopay', 'She did not pay')))),
        talkButton(), h('div', { class: 'row' }, listenTo(ask), S.live && !talk && h('button', { onclick: () => speak(m, question) }, 'Ask her aloud'), S.live && !talk && h('button', { onclick: (ev) => hearAnswer(ev.currentTarget, offer, question(SAY[voiceOf(m).lang], voiceOf(m).name), voiceOf(m).lang) }, 'Answer by voice'), h('button', { onclick: () => fix(ask) }, 'Something else'))];
    },
    recount: () => [compare(), h('h2', {}, S.solved.explained ? 'Still no match after six answers' : 'No misheard amount explains this'), h('p', {}, 'Count the cash once more. If it is the same, something was paid or taken without being said. Lekka won’t force the book to match.'),
      h('div', { class: 'choices' }, h('button', { class: 'big', onclick: () => { S.book.counted = null; S.book.asked = 0; next(); } }, both('recount', 'Count again')), h('button', { onclick: addByHand }, 'Write in a missed payment'))],
    done: () => {
      const fixed = entriesOf(S.book).filter((e) => e.sure != null && e.sure !== e.heard && !e.byHand).length;
      // A payment written under the wrong name leaves its real owner's line empty.
      const silent = entriesOf(S.book).filter((e) => e.missing && e.sure == null).map((e) => `${nameOf(e.member).name} (${KIND[e.kind][1]})`);
      return [compare(), h('h2', {}, 'The book and the box agree'), h('p', {}, fixed ? `${fixed} misheard ${fixed === 1 ? 'amount was' : 'amounts were'} corrected in red. ` : 'Nothing had to be corrected. ', 'The cash can’t show a wrong name, so let each member check her own line.'),
        silent.length ? h('p', {}, h('strong', {}, 'Check these first. '), `Nothing was heard from ${silent.join(', ')}. If she did pay, it is under someone else’s name.`) : null,
        h('div', { class: 'choices' }, S.live && h('button', { onclick: (ev) => askBook(ev.currentTarget) }, 'Ask the book a question'), S.live && h('button', { onclick: (ev) => minutes(ev.currentTarget) }, 'Write the minutes'), h('button', { onclick: download }, 'Download as a spreadsheet'), !S.sample && !S.trial && h('button', { class: 'big', onclick: close }, 'Close the book'))];
    },
  };
  const typed = el.contains(document.activeElement) ? document.activeElement.id : '';
  el.replaceChildren(...[talkPanel(), ...(parts[S.stage]?.() ?? [])].flat(2).filter(Boolean));
  if (typed) document.getElementById(typed)?.focus();
}

function renderHeard() {
  $('heardbox').hidden = !S.lines.length;
  $('heard').replaceChildren(...S.lines.map((l) => h('li', { lang: S.book?.lang }, l.a == null ? 'Listening…' : l.a || 'Nothing heard here')));
}

// ---- Speaking to the book ----------------------------------------------------
let stopAnswer = null;
async function byVoice(button, then) {
  if (stopAnswer) {
    const stop = stopAnswer; stopAnswer = null; button.disabled = true; button.textContent = 'Listening back';
    try { const wav = await stop(); if (wav) await then(toBase64(wav)); else { say('That was too short. Press, speak, then press again.'); render(); } } catch (e) { say(e.message); render(); }
    return;
  }
  hush();
  try { stopAnswer = await shortAnswer(); button.classList.add('recording'); button.textContent = 'Done speaking'; } catch { say('Lekka needs the microphone. Allow it in the browser, then try again.'); }
}
const hearAnswer = (button, options, question, spoke) => byVoice(button, async (audio) => {
  const id = S.ask.id; const r = await api('answer', { lang: spoke, audio, options, question });
  if (r.amount != null) { say(`She said: ${r.heard}`); settle(id, { amount: r.amount }); } else { say(r.heard ? `Heard “${r.heard}”, which doesn’t settle it. Tap the amount instead.` : 'Nothing was heard. Try again, closer to the phone.'); render(); }
});
// What one member said on her own, as { heard, saving, repayment, interest }.
async function lineFrom(audio, spoke, m) {
  const roster = [{ id: m.id, name: m.name, native: voiceOf(m).name }]; const l = await api('hear', { lang: spoke, audio, roster }); if (!l.a) return {};
  const { slots } = await api('label', { lang: spoke, want: 1, roster, lines: [{ n: 1, a: l.a, b: l.b }] });
  const said = { heard: l.a }; slots.forEach((x) => { if (KINDS[x.kind]) said[x.kind] = x.amount; }); return said;
}
// Her line again, from close by. It only fills in the boxes: she still has to agree.
const sayAgain = (button) => byVoice(button, async (audio) => {
  const { ask } = S; const m = nameOf(ask.member); const said = await lineFrom(audio, voiceOf(m).lang, m); if (S.ask !== ask) return;
  if (!said.heard) { say('Nothing was heard. Try again, closer to the phone.'); return render(); }
  S.ask = { ...ask, said }; say(''); render();
});
const askBook = (button) => byVoice(button, async (audio) => {
  const r = await api('ask', { lang: S.book.lang, audio, roster: S.book.roster.map(({ id, name, native }) => ({ id, name, native })) });
  const m = rows(S.book).find((x) => x.id === r.member); const p = SAY[S.book.lang];
  const lines = r.facts.map((f) => (f === 'cash' ? p.cash(S.book.counted) : !m ? null : f === 'saved' ? `${m.native}, ${p.saved(m.savedNow)}` : f === 'owes' ? `${m.native}, ${p.owes(m.owesNow)}` : p.today(m.native, m.entries.filter((e) => valueOf(e) > 0).map((e) => [e.kind, valueOf(e)])))).filter(Boolean);
  render(); say(lines.length ? `“${r.heard}” ${lines.join(' ')}` : `Heard “${r.heard}”. Say a member’s name and ask what she paid, has saved or still owes.`);
  if (lines.length) await speak(null, () => lines.join(' '));
});

// ---- Dialogs -----------------------------------------------------------------
const field = (label, input) => { input.id = `f-${label.replace(/\W/g, '')}`; return [h('label', { for: input.id }, label), input]; };
function dialog(...kids) { const d = $('dialog'); d.replaceChildren(...kids.flat().filter(Boolean)); d.showModal(); return d; }
const cancel = () => h('button', { type: 'button', onclick: () => $('dialog').close() }, 'Cancel');

function payment(title, e, save, extra) {
  const amount = h('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, value: e ? valueOf(e) : '', required: true });
  const member = h('select', {}, S.book.roster.map((m) => h('option', { value: m.id, selected: e?.member === m.id }, m.name)));
  const kind = h('select', {}, Object.entries(KIND).map(([k, [n]]) => h('option', { value: k, selected: e?.kind === k }, n)));
  dialog(h('form', { onsubmit: (ev) => { ev.preventDefault(); $('dialog').close(); save({ amount: Math.round(Number(amount.value)), member: member.value, kind: kind.value }); } },
    h('h2', {}, title), field('Amount in rupees', amount), field('Member', member), field('What for', kind), h('div', { class: 'row' }, h('button', { class: 'main' }, 'Write it in'), extra, cancel())));
}
function fix(e) {
  if (S.stage === 'meeting' || S.stage === 'working') return;
  const play = moment(e);
  payment(e.missing ? 'Was this paid?' : `Heard as ${rs(e.heard)}`, e, (v) => {
    if (e.byHand) { Object.assign(S.book.extra.find((x) => x.id === e.id), v); return next(); }
    settle(e.id, e.missing ? { amount: v.amount } : v);
  }, [play && h('button', { type: 'button', onclick: play }, 'Hear that moment'), !e.missing && h('button', { type: 'button', onclick: () => { $('dialog').close(); if (e.byHand) { S.book.extra = S.book.extra.filter((x) => x.id !== e.id); next(); } else settle(e.id, { kind: 'none' }); } }, 'Not a payment')]);
}
const addByHand = () => payment('Write in a missed payment', null, (v) => { S.book.extra.push({ id: `hand-${Date.now()}`, ...v }); next(); });

// Pick a language, read three lines aloud, and see what Lekka makes of them.
function tryIt() {
  const pick = h('select', {}, Object.entries(LANGS).map(([k, l]) => h('option', { value: k, selected: k === lang() }, l.own === l.name ? l.name : `${l.own} (${l.name})`)));
  dialog(h('form', { onsubmit: (ev) => { ev.preventDefault(); $('dialog').close(); record(example(pick.value)); } },
    h('h2', {}, 'Try it with your own voice'), h('p', {}, 'You play three members of a savings group. Lekka shows you what to say, writes the book, and then talks it through with you.'),
    field('Language', pick), h('p', {}, 'Your voice goes to Sarvam to be written down. Lekka saves no recording.'), h('div', { class: 'row' }, h('button', { class: 'main' }, 'Start speaking'), cancel())));
}

// A photo made small enough to send, but large enough to read handwriting.
async function shrink(blob) {
  const pic = await createImageBitmap(blob, { imageOrientation: 'from-image' }); let long = Math.min(2200, Math.max(pic.width, pic.height));
  for (;; long *= 0.8) {
    const k = long / Math.max(pic.width, pic.height); const c = h('canvas'); c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height);
    const jpg = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.88)); if (jpg.size < 1_400_000) return jpg;
  }
}
// Document AI reads the photo. Resolves to what it read, or throws with a reason to show.
async function readPage(blob, lang) {
  const jpg = await shrink(blob).catch(() => { throw new Error('That file could not be opened as a photo.'); });
  const { job } = await api('photo', { lang, photo: toBase64(new Uint8Array(await jpg.arrayBuffer())) });
  for (let i = 0; i < 60; i++) {
    await new Promise((ok) => setTimeout(ok, 2500)); const p = await api('page', { lang, job });
    if (p.status === 'failed') break;
    if (p.status === 'done') { if (p.members.length) return p; throw new Error('No members were found in that photo. Take it straight from above, with the whole table in it.'); }
  }
  throw new Error('That page could not be read. Take the photo again in good light, straight from above.');
}

function editGroup(then) {
  const g = structuredClone(S.group); const body = h('tbody');
  const cols = [['name', 'Name', 'text'], ['native', 'Name in the group’s script', 'text'], ['lang', 'Speaks', 'lang'], ['usual', 'Usual saving', 'number'], ['saved', 'Saved so far', 'number'], ['owes', 'Still owes', 'number'], ['instalment', 'Instalment', 'number']];
  const row = (m) => {
    const tr = h('tr', { 'data-id': m.id ?? '' }, cols.map(([k, label, type]) => h('td', {}, type === 'lang'
      ? h('select', { 'data-k': k, 'aria-label': label }, h('option', { value: '' }, 'Same as the group'), Object.entries(LANGS).map(([v, l]) => h('option', { value: v, selected: m.lang === v }, l.name)))
      : h('input', { 'data-k': k, type, min: type === 'number' ? 0 : null, value: m[k] ?? '', 'aria-label': label })))); body.append(tr); return tr;
  };
  (g.roster.length ? g.roster : [{}, {}, {}, {}]).forEach(row);
  // The paper book, read from a photo. Its own totals are used to check what was read.
  let page = null; const paper = h('div', { class: 'paper', 'aria-live': 'polite' });
  const COLUMN = { saved: 'savings', owes: 'loans' };
  const cellOf = (tr, k) => tr.querySelector(`[data-k=${k}]`);
  function checkPage() {
    if (!page) return;
    const trs = [...body.children]; trs.forEach((tr) => tr.querySelectorAll('input').forEach((i) => i.classList.remove('gap')));
    const lines = Object.entries(COLUMN).map(([k, word]) => {
      const c = checkColumn(trs.map((tr) => { const v = cellOf(tr, k).value; return v === '' ? null : Math.round(Number(v)); }), page.totals[k]);
      if (c.state === 'none') return h('p', {}, `The ${word} add up to ${rs(c.sum)}. Lekka did not find a total for them on the page.`);
      if (c.state === 'right') return h('p', { class: 'right' }, `The ${word} add up to ${rs(c.sum)}, the same as the total on the page.`);
      c.rows.forEach((i) => cellOf(trs[i], k).classList.add('gap'));
      return h('p', { class: 'wrong' }, `The ${word} add up to ${rs(c.sum)}, but the page says ${rs(c.total)}. ${c.rows.length ? 'One of the outlined amounts could explain it.' : 'Check every amount in that column.'}${c.foot ? ' The total may also have been misread,' : ' If they are all right, the page itself was'}${c.foot ? ' or the page added up wrongly.' : ' added up wrongly.'}`);
    });
    paper.replaceChildren(h('p', {}, `Lekka read ${page.members.length} members. Check each line against your book before you save.${page.members.some((m) => Object.entries(m.sure).some(([k, v]) => m[k] && v < 0.8)) ? ' It is less sure of the shaded ones.' : ''}`), ...lines);
  }
  body.addEventListener('input', (ev) => { ev.target.classList.remove('faint'); checkPage(); });
  async function fromPage(blob) {
    page = null; paper.replaceChildren(h('p', {}, h('progress', { 'aria-label': 'Reading the page' }), ' Reading the page. This can take half a minute.')); buttons.forEach((b) => { b.disabled = true; });
    try {
      const got = await readPage(blob, pick.value); if (!body.isConnected) return;
      page = got; body.replaceChildren();
      for (const m of got.members) {
        const tr = row(Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)));
        for (const [k, v] of Object.entries(m.sure)) if (m[k] && v < 0.8) cellOf(tr, k === 'name' && m.native ? 'native' : k).classList.add('faint');
      }
      if (got.cash != null) opening.value = got.cash;
      checkPage();
    } catch (e) { paper.replaceChildren(h('p', { class: 'wrong' }, e.message)); } finally { buttons.forEach((b) => { b.disabled = false; }); }
  }
  const choose = () => { const f = h('input', { type: 'file', accept: 'image/*' }); f.onchange = () => f.files[0] && fromPage(f.files[0]); f.click(); };
  const samplePage = async () => { pick.value = 'te'; fromPage(await (await fetch('/sample/page.jpg')).blob()); };
  const buttons = [h('button', { type: 'button', onclick: choose }, 'Read a photo of your book'), h('button', { type: 'button', onclick: samplePage }, 'Try a sample page')];
  const pick = h('select', {}, Object.entries(LANGS).map(([v, l]) => h('option', { value: v, selected: g.lang === v }, l.name)));
  const opening = h('input', { type: 'number', min: 0, step: 1, value: g.opening });
  const problem = h('p', { role: 'alert' }); const save = h('button', { class: 'main' }, 'Save the group');
  // Fills in names that are not in the group's script yet. A person checks them before saving.
  const spell = async (rows) => {
    const { names } = await api('spell', { names: rows.map((r) => ({ name: r.m.name, lang: pick.value })) });
    rows.forEach((r, i) => { r.tr.querySelector('[data-k=native]').value = names[i]; }); return names.every(Boolean);
  };
  dialog(h('form', { onsubmit: async (ev) => {
    ev.preventDefault(); if (save.disabled) return;
    const all = [...body.children].map((tr) => ({ tr, m: Object.fromEntries([...tr.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.type === 'number' ? Math.round(Number(i.value) || 0) : i.value.trim()]).concat([['id', tr.dataset.id]])) }))
      .filter(({ m }) => m.name || m.native).map(({ tr, m }, i) => ({ tr, m: { ...m, name: m.name || m.native, native: tidy(m.native || (pick.value === 'en' ? m.name : '')), lang: m.lang || undefined, spelt: g.roster.find((x) => x.id === m.id && x.name === m.name)?.spelt, id: m.id || `m${Date.now().toString(36)}${i}` } }));
    const L = LANGS[pick.value]; const bad = all.filter(({ m }) => !inScript(m.native, pick.value));
    if (!all.length) { problem.textContent = 'Add at least one member.'; return; }
    if (all.length > 25) { problem.textContent = 'A group can have up to 25 members.'; return; }
    save.disabled = true;
    try {
      if (bad.length) {
        const ask = `Write ${bad[0].m.name}’s name in ${L.name} script too, so Lekka knows it when it hears it.`;
        if (!S.live) { problem.textContent = ask; return; }
        problem.textContent = `Writing the names in ${L.name}`;
        problem.textContent = await spell(bad) ? `Lekka wrote ${bad.length === 1 ? 'a name' : `${bad.length} names`} in ${L.name} script. Check ${bad.length === 1 ? 'it' : 'them'}, then save.` : ask; return;
      }
      // A member who speaks another language is spoken to in it, so her name is needed in that script too.
      const others = all.filter(({ m }) => m.lang && m.lang !== pick.value && !m.spelt?.[m.lang]);
      if (others.length && S.live) { const { names } = await api('spell', { names: others.map(({ m }) => ({ name: m.name, lang: m.lang })) }); others.forEach(({ m }, i) => { if (names[i]) m.spelt = { [m.lang]: names[i] }; }); }
    } catch (e) { problem.textContent = e.message; return; } finally { save.disabled = false; }
    S.group = { lang: pick.value, opening: Math.round(Number(opening.value) || 0), roster: all.map(({ m }) => m) }; store.set('group', S.group); $('dialog').close();
    if (typeof then === 'function') then(); else { if (!S.sample && S.stage === 'start') render(); say('Your group is saved in this browser.'); renderStart(); }
  } }, h('h2', {}, 'Your group'), h('div', { class: 'pair' }, h('div', {}, field('Language of the meeting', pick)), h('div', {}, field('Cash in the box before the meeting', opening))),
  S.live ? h('div', { class: 'row photo' }, buttons, h('a', { href: '/sample/page.jpg', target: '_blank' }, 'See the sample page')) : null, paper,
  h('div', { class: 'scroll' }, h('table', { class: 'roster' }, h('thead', {}, h('tr', {}, cols.map(([, l]) => h('th', { scope: 'col' }, l)))), body)), problem,
  h('div', { class: 'row' }, save, h('button', { type: 'button', onclick: () => row({}).querySelector('input').focus() }, 'Add a member'), cancel())));
}

// ---- What members take home --------------------------------------------------
// Her line as a voice message, for a phone that is not in the room.
async function slip(m) {
  const v = voiceOf(m); const text = herLine(m)(SAY[v.lang], v.name); say('');
  let audio; try { ({ audio } = await api('speak', { lang: v.lang, text })); } catch (e) { return say(e.message); }
  const file = new File([fromBase64(audio)], `lekka-${m.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.mp3`, { type: 'audio/mpeg' }); const url = URL.createObjectURL(file);
  const problem = h('p', { role: 'alert' });
  const send = navigator.canShare?.({ files: [file] }) && h('button', { type: 'button', class: 'main', onclick: () => navigator.share({ files: [file], text }).catch((e) => { if (e.name !== 'AbortError') problem.textContent = 'This phone would not share it. Save the sound and send that.'; }) }, both('send', 'Send it to her'));
  const d = dialog(h('h2', {}, `${m.name}’s line`), h('p', { class: 'words', lang: v.lang }, text), v.lang === 'en' ? null : h('p', { class: 'english' }, herLine(m)(SAY.en, m.name)),
    h('audio', { controls: true, src: url }), problem, h('div', { class: 'row' }, send, h('a', { class: 'button', href: url, download: file.name }, 'Save the sound'), h('button', { type: 'button', onclick: () => d.close() }, 'Close')));
  d.addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
}
const day = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const sums = (list) => Object.keys(KIND).map((k) => [k, list.flatMap((m) => m.entries).filter((e) => e.kind === k).reduce((s, e) => s + valueOf(e), 0)]).filter(([, v]) => v);

// The minutes book. 105B writes what was talked about. Who came and every figure are
// taken from the account book.
async function minutes(button) {
  const { book } = S;
  if (!book.points) {
    button.disabled = true; button.textContent = 'Writing';
    try { book.points = (await api('minutes', { lang: book.lang, roster: shortRoster(), lines: S.lines.map((l) => l.a || '').filter(Boolean) })).points; keep(); } catch (e) { say(e.message); return render(); }
    render(); if (S.book !== book) return;
  }
  const list = rows(book); const here = list.filter((m) => m.entries.some((e) => valueOf(e) > 0)); const points = h('ol', { class: 'points' });
  const draw = () => points.replaceChildren(...book.points.map((p, i) => h('li', {}, ['native', 'english'].filter((k) => k === 'native' || book.lang !== 'en').map((k) => h('p', { lang: k === 'native' ? book.lang : 'en', class: k, contenteditable: 'plaintext-only', onblur: (ev) => { p[k] = ev.target.textContent.trim(); keep(); } }, p[k])), h('button', { type: 'button', class: 'noprint', onclick: () => { book.points.splice(i, 1); keep(); draw(); } }, 'Remove'))));
  draw();
  dialog(h('article', { class: 'minutes' }, h('h2', {}, 'Minutes of the meeting'), h('p', {}, day(Date.now())),
    h('h3', {}, `Members who paid or borrowed (${here.length} of ${list.length})`), h('p', {}, here.map((m) => (m.native === m.name ? m.name : `${m.name} (${m.native})`)).join(', ') || 'Nobody'),
    h('h3', {}, 'Money'), h('dl', { class: 'money' }, h('dt', {}, 'Cash at the start'), h('dd', {}, rs(book.opening)), sums(list).map(([k, v]) => [h('dt', {}, KIND[k][0]), h('dd', {}, rs(v))]).flat(), h('dt', {}, 'Cash counted at the end'), h('dd', {}, rs(book.counted))),
    h('h3', {}, 'Discussed and decided'), book.points.length ? points : h('p', {}, 'Nothing besides payments was heard.'),
    h('p', { class: 'noprint' }, 'Sarvam 105B wrote these points from what was heard, so read them before anyone signs. Click a line to correct it. The figures come from the book.'), h('p', { class: 'sign' }, 'Signed')),
  h('div', { class: 'row noprint' }, h('button', { type: 'button', class: 'main', autofocus: true, onclick: () => print() }, 'Print'), h('button', { type: 'button', onclick: () => $('dialog').close() }, 'Close')));
}

// Closed meetings, one member or the whole group at a time.
const past = () => store.get('past') ?? [];
function passbook() {
  const all = past(); const members = new Map(all.flatMap((p) => p.rows.map((m) => [m.id, m.name]))); const out = h('div', { class: 'scroll' });
  const pick = h('select', { onchange: () => draw() }, h('option', { value: '' }, 'Whole group'), [...members].map(([id, n]) => h('option', { value: id }, n)));
  const num = (v) => (v ? v.toLocaleString('en-IN') : '');
  const draw = () => {
    const kinds = Object.keys(KIND).filter((k) => all.some((p) => p.rows.some((m) => m.sums[k]))); const who = pick.value;
    out.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, h('th', { class: 'who', scope: 'col' }, 'Meeting'), kinds.map((k) => h('th', { scope: 'col' }, KIND[k][0])), who ? [h('th', { scope: 'col' }, 'Total saved'), h('th', { scope: 'col' }, 'Still owes')] : h('th', { scope: 'col' }, 'Cash in the box'))),
      h('tbody', {}, all.map((p) => { const list = who ? p.rows.filter((m) => m.id === who) : p.rows; return h('tr', {}, h('th', { class: 'who', scope: 'row' }, day(p.date)), kinds.map((k) => h('td', {}, num(list.reduce((s, m) => s + (m.sums[k] ?? 0), 0)))), who ? [h('td', {}, num(list[0]?.saved)), h('td', {}, num(list[0]?.owes))] : h('td', {}, num(p.counted))); }).reverse())));
  };
  draw();
  dialog(h('h2', {}, 'Past meetings'), field('Show', pick), out, h('div', { class: 'row noprint' }, h('button', { type: 'button', class: 'main', autofocus: true, onclick: () => print() }, 'Print'), h('button', { type: 'button', onclick: () => $('dialog').close() }, 'Close')));
}

// ---- Finishing ---------------------------------------------------------------
function download() {
  const safe = (v) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v); const q = (v) => `"${safe(String(v)).replaceAll('"', '""')}"`;
  const kinds = Object.keys(KIND);
  const out = [['Member', 'Name', ...kinds.map((k) => KIND[k][0]), 'Total saved', 'Still owes'], ...rows(S.book).map((m) => [m.name, m.native, ...kinds.map((k) => m.entries.filter((e) => e.kind === k).reduce((s, e) => s + valueOf(e), 0)), m.savedNow, m.owesNow])];
  out.push([], ['Cash at the start', '', S.book.opening], ['Cash at the end', '', S.book.counted]);
  const a = h('a', { href: URL.createObjectURL(new Blob([`\uFEFF${out.map((r) => r.map(q).join(',')).join('\n')}`], { type: 'text/csv' })), download: `lekka-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function close() {
  stopTalking(); const now = rows(S.book);
  store.set('past', [...past(), { date: Date.now(), counted: S.book.counted, rows: now.map((m) => ({ id: m.id, name: m.name, sums: Object.fromEntries(sums([m])), saved: m.savedNow, owes: m.owesNow })) }].slice(-120));
  S.group = { lang: S.book.lang, opening: S.book.counted, roster: now.map(({ entries, savedNow, owesNow, ...m }) => ({ ...m, saved: savedNow, owes: owesNow })) };
  store.set('group', S.group); store.set('meeting', null); Object.assign(S, { book: null, stage: 'start', lines: [] });
  say(`The book is closed. The next meeting starts with ${rs(S.group.opening)} in the box.`); render();
}

// ---- Start -------------------------------------------------------------------
S.live = await fetch('/api/status').then((r) => r.json()).then((r) => r.live, () => false);
// Until there is a group, the page is ruled with the sample group's names.
S.preview = await fetch('/sample/meeting.json').then((r) => r.json()).catch(() => blankGroup);
const left = store.get('meeting');
if (left?.book?.slots?.length) { Object.assign(S, { book: left.book, lines: left.lines.filter((l) => l.a != null) }); say('Your last meeting is still open. Its sound is gone, but the book is here.'); next(); }
if (!S.live) say('This copy has no Sarvam key, so only the sample meeting works.');
render();
export { S, KINDS };
