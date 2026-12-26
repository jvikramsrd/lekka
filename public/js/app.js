import { decode, hush, listen, playPart, playSamples, playSpeech, shortAnswer, toBase64 } from './audio.js';
import { KINDS, bookTotal, nextQuestion, valueOf } from './balance.js';
import { createBook, decide, entriesOf, forSolver, rows, silent, tellLine, unsure } from './book.js';
import { spoken } from './numbers.js';
import { HEAD, SAY } from './phrases.js';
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
  stage: 'start', time: 0, busy: 0, failed: [], ask: null, solved: null, fresh: null, note: '', skipNames: new Set(),
};
let rec = null; let tape = null;

const nameOf = (id) => S.book.roster.find((m) => m.id === id);
const say = (text) => { S.note = text; $('note').textContent = text; };
async function api(name, data) {
  const r = await fetch(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null);
  if (!r) throw new Error('No connection to the server. Check the network and try again.');
  const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error ?? 'The server did not answer.');
  return b;
}
function keep() {
  if (!S.sample && S.book) store.set('meeting', { book: S.book, lines: S.lines, stage: S.stage });
}

// ---- Hearing the meeting -----------------------------------------------------
function begin(book, sample) {
  hush(); Object.assign(S, { book, sample, lines: [], time: 0, failed: [], ask: null, solved: null, fresh: null, stage: 'meeting' });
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
async function record() {
  if (!S.group.roster.length) return editGroup(record);
  begin(createBook(S.group), null); S.busy = 0;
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
  S.ask = null; S.solved = null;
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
async function speak(text) {
  try { await playSpeech((await api('speak', { lang: S.book.lang, text })).audio); } catch (e) { say(e.message); }
}
function readOut(m) {
  const p = SAY[S.book.lang]; const parts = m.entries.filter((e) => valueOf(e) > 0).map((e) => [e.kind, valueOf(e)]);
  return speak([p.today(m.native, parts), p.saved(m.savedNow), p.owes(m.owesNow), p.right].join(' '));
}

// ---- Drawing -----------------------------------------------------------------
function render() { renderStart(); renderSheet(); renderSide(); renderHeard(); }

function renderStart() {
  const el = $('start');
  if (S.stage === 'meeting' && tape) {
    if (!el.querySelector('progress')) el.replaceChildren(h('progress', { max: S.sample.seconds, 'aria-label': 'Sample meeting' }), h('span', { class: 'clock' }), h('button', { class: 'main', onclick: endSample }, 'Skip to the end'));
    el.querySelector('progress').value = S.time; el.querySelector('.clock').textContent = clock(S.time); return;
  }
  if (S.stage === 'meeting' && rec) return el.replaceChildren(h('button', { class: 'recording', onclick: stopRecording }, 'End the meeting'), h('span', { class: 'clock' }, clock(S.time)));
  if (S.stage === 'working') return el.replaceChildren(h('progress', { 'aria-label': 'Writing the book' }), h('span', {}, 'Writing the book'));
  el.replaceChildren(...[
    h('button', { class: S.sample ? '' : 'main', onclick: () => openSample(true) }, S.sample ? 'Play the sample again' : 'Play the sample meeting'),
    S.live && h('button', { onclick: record }, 'Record your meeting'), S.live && h('button', { onclick: fromFile }, 'Use a recording'),
    h('button', { onclick: () => editGroup() }, S.group.roster.length ? 'Your group' : 'Set up your group'),
  ].filter(Boolean));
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
      h('thead', {}, h('tr', {}, h('th', { class: 'who', scope: 'col' }, 'Member'), kinds.map((k) => h('th', { scope: 'col' }, h('small', { lang: shown.lang }, HEAD[shown.lang][k]), KIND[k][0])), h('th', { scope: 'col' }, 'Total saved'), h('th', { scope: 'col' }, 'Still owes'), done && S.live ? h('th', { scope: 'col' }, 'Read aloud') : null)),
      h('tbody', {}, lines.map((m) => h('tr', {}, h('th', { class: 'who', scope: 'row' }, m.name, m.native !== m.name ? h('small', { lang: shown.lang }, m.native) : null),
        kinds.map((k) => h('td', {}, m.entries.filter((e) => e.kind === k).map(cell))), h('td', { class: 'after' }, m.savedNow.toLocaleString('en-IN')), h('td', { class: 'after' }, m.owesNow ? m.owesNow.toLocaleString('en-IN') : ''),
        done && S.live ? h('td', {}, h('button', { class: 'say', onclick: () => readOut(m), 'aria-label': `Read ${m.name}’s line aloud` }, 'Play')) : null))),
      h('tfoot', {}, h('tr', {}, h('th', { class: 'who', scope: 'row' }, 'Total'), kinds.map((k) => h('td', {}, total(k) ? total(k).toLocaleString('en-IN') : '')), h('td'), h('td'), done && S.live ? h('td') : null)))),
  );
}

const compare = () => {
  const total = bookTotal(S.book.opening, entriesOf(S.book)); const gap = S.book.counted - total;
  return h('dl', { class: 'compare' }, h('dt', {}, 'The book says'), h('dd', {}, rs(total)), h('dt', {}, 'The box has'), h('dd', {}, rs(S.book.counted)),
    gap ? [h('dt', { class: 'gap' }, gap > 0 ? 'Extra in the box' : 'Missing from the box'), h('dd', { class: 'gap' }, rs(Math.abs(gap)))] : null);
};
const listenTo = (e) => { const play = moment(e); return play && h('button', { onclick: play }, 'Hear that moment'); };

function renderSide() {
  const el = $('side'); el.hidden = !S.book; if (!S.book) return;
  const { ask } = S; const L = S.book.lang; const parts = {
    meeting: () => [h('h2', {}, `${S.book.slots.length} ${S.book.slots.length === 1 ? 'amount' : 'amounts'} heard so far`), h('p', {}, 'Nobody has to stop and dictate. When the meeting ends, count the cash.')],
    working: () => [h('h2', {}, 'Writing the last lines'), h('p', {}, `${S.busy} ${S.busy === 1 ? 'piece' : 'pieces'} of the meeting left.`)],
    failed: () => [h('h2', {}, `${new Set(S.failed).size} ${new Set(S.failed).size === 1 ? 'piece was' : 'pieces were'} not heard`), h('p', {}, S.note), h('button', { class: 'big', onclick: retry }, 'Try them again')],
    names: () => {
      const known = ask.member !== 'unknown'; const m = nameOf(ask.member);
      // Whoever has not been heard yet is the likeliest owner of a payment with no name.
      const quiet = new Set(silent(S.book).map((x) => x.id));
      const others = S.book.roster.filter((x) => x.id !== ask.member).sort((a, b) => quiet.has(b.id) - quiet.has(a.id));
      return [h('h2', {}, !ask.kindSure ? `${known ? `${m.name}’s` : 'This'} ${rs(ask.heard)}: what was it for?` : `Whose ${KIND[ask.kind][1]} is this ${rs(ask.heard)}?`),
        h('p', {}, 'The cash total can’t show a wrong name or column, so please check.'), listenTo(ask),
        !ask.kindSure ? h('div', { class: 'choices names' }, Object.keys(KIND).map((k) => h('button', { class: k === ask.kind ? 'big' : '', onclick: () => settle(ask.id, { kind: k }) }, KIND[k][0])), h('button', { onclick: () => settle(ask.id, { kind: 'none' }) }, 'Not a payment'))
          : h('div', { class: 'choices names' }, known && h('button', { class: 'big', onclick: () => settle(ask.id, { member: ask.member }) }, m.name), others.map((x) => h('button', { class: !known && quiet.has(x.id) ? 'big' : '', onclick: () => settle(ask.id, { member: x.id }) }, x.name)), h('button', { onclick: () => settle(ask.id, { kind: 'none' }) }, 'Not a payment'))];
    },
    again: () => {
      const m = nameOf(ask.member); const mine = entriesOf(S.book).filter((e) => e.member === m.id); const kinds = ['saving', ...(m.owes > 0 ? ['repayment', 'interest'] : [])];
      const inputs = kinds.map((k) => [k, h('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, id: `say-${k}`, value: ask.said?.[k] ?? (mine.filter((e) => e.kind === k).reduce((s, e) => s + valueOf(e), 0) || null) })]);
      const none = mine.every((e) => e.missing);
      return [h('h2', {}, none ? `${m.name} was not heard` : `Part of ${m.name}’s line was not heard`), h('p', {}, 'Ask her to say it once more, close to the phone.'),
        h('div', { class: 'row' }, S.live && h('button', { onclick: () => speak(SAY[L].again(m.native)) }, 'Ask her aloud'), S.live && h('button', { class: ask.said ? '' : 'big', onclick: (ev) => sayAgain(ev.target) }, 'Record her line')),
        ask.said && h('p', { class: 'why' }, `Heard: “${ask.said.heard}”. Check the amounts with her before writing them in.`),
        h('form', { class: 'line', onsubmit: (ev) => { ev.preventDefault(); tellLine(S.book, m.id, Object.fromEntries(inputs.map(([k, i]) => [k, Math.max(0, Math.round(Number(i.value) || 0))]))); next(); } },
          inputs.map(([k, i]) => [h('label', { for: i.id }, KIND[k][0]), i]).flat(), h('button', { class: ask.said || !S.live ? 'big' : '' }, 'Write in her line')),
        h('div', { class: 'row' }, h('button', { onclick: () => { (S.book.skipped ??= []).push(m.id); next(); } }, 'She is not here'))];
    },
    count: () => {
      const input = h('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, id: 'cash', value: S.sample?.counted ?? null });
      return [h('h2', {}, 'Now count the cash'), h('p', {}, S.sample ? 'The sample group counted this much. Change it to see what Lekka makes of a different count.' : `The box started with ${rs(S.book.opening)}.`),
        h('form', { onsubmit: (ev) => { ev.preventDefault(); const v = Number(input.value); if (input.value !== '' && v >= 0) { S.book.counted = Math.round(v); next(); } } }, h('label', { for: 'cash' }, 'Cash in the box, in rupees'), input, h('button', { class: 'big' }, 'Compare with the book'))];
    },
    ask: () => {
      const m = nameOf(ask.member); const offer = [...new Set([...ask.options.slice(0, 3).filter((o) => o.p > 0.03).map((o) => o.v), ask.heard])].sort((a, b) => a - b);
      const best = ask.options.find((o) => o.v !== ask.heard)?.v; const question = ask.missing ? SAY[L].paid(m.native, ask.kind) : SAY[L].ask(m.native, ask.kind, offer.filter(Boolean));
      const sound = (v) => spoken(v, L)[0].join(' ');
      return [compare(), h('h2', {}, ask.missing ? `${m.name}, did you pay your ${KIND[ask.kind][1]} today?` : `${m.name}, was your ${KIND[ask.kind][1]} ${offer.filter(Boolean).map(rs).join(' or ')}?`),
        h('p', { class: 'why' }, ask.missing ? `No ${KIND[ask.kind][1]} was heard from her, and ${rs(best || ask.usual)} would explain the gap.`
          : ask.huge ? `Lekka wrote ${rs(ask.heard)}, which is far more than a usual payment. Noise can add zeros to an amount.`
          : `Lekka wrote ${rs(ask.heard)}, but ${best ? `“${sound(best)}” (${best}) can sound like “${sound(ask.heard)}” (${ask.heard})` : 'the money may not have been paid'}. The shaded amounts could explain the gap too, and her answer would settle the most.`),
        h('div', { class: 'choices' }, offer.map((v) => h('button', { class: 'big', onclick: () => settle(ask.id, { amount: v }) }, v ? rs(v) : 'She did not pay'))),
        h('div', { class: 'row' }, listenTo(ask), S.live && h('button', { onclick: () => speak(question) }, 'Ask her aloud'), S.live && h('button', { onclick: (ev) => hearAnswer(ev.target, offer, question) }, 'Answer by voice'), h('button', { onclick: () => fix(ask) }, 'Something else'))];
    },
    recount: () => [compare(), h('h2', {}, S.solved.explained ? 'Still no match after six answers' : 'No misheard amount explains this'), h('p', {}, 'Count the cash once more. If it is the same, something was paid or taken without being said. Lekka won’t force the book to match.'),
      h('div', { class: 'choices' }, h('button', { class: 'big', onclick: () => { S.book.counted = null; S.book.asked = 0; next(); } }, 'Count again'), h('button', { onclick: addByHand }, 'Write in a missed payment'))],
    done: () => {
      const fixed = entriesOf(S.book).filter((e) => e.sure != null && e.sure !== e.heard && !e.byHand).length;
      // A payment written under the wrong name leaves its real owner's line empty.
      const silent = entriesOf(S.book).filter((e) => e.missing && e.sure == null).map((e) => `${nameOf(e.member).name} (${KIND[e.kind][1]})`);
      return [compare(), h('h2', {}, 'The book and the box agree'), h('p', {}, fixed ? `${fixed} misheard ${fixed === 1 ? 'amount was' : 'amounts were'} corrected in red. ` : 'Nothing had to be corrected. ', 'The cash can’t show a wrong name, so let each member check her own line.'),
        silent.length ? h('p', {}, h('strong', {}, 'Check these first. '), `Nothing was heard from ${silent.join(', ')}. If she did pay, it is under someone else’s name.`) : null,
        h('div', { class: 'choices' }, S.live && h('button', { onclick: (ev) => askBook(ev.target) }, 'Ask the book a question'), h('button', { onclick: download }, 'Download as a spreadsheet'), !S.sample && h('button', { class: 'big', onclick: close }, 'Close the book'))];
    },
  };
  el.replaceChildren(...(parts[S.stage]?.() ?? []).flat().filter(Boolean));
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
const hearAnswer = (button, options, question) => byVoice(button, async (audio) => {
  const id = S.ask.id; const r = await api('answer', { lang: S.book.lang, audio, options, question });
  if (r.amount != null) { say(`She said: ${r.heard}`); settle(id, { amount: r.amount }); } else { say(r.heard ? `Heard “${r.heard}”, which doesn’t settle it. Tap the amount instead.` : 'Nothing was heard. Try again, closer to the phone.'); render(); }
});
// Her line again, from close by. It only fills in the boxes: she still has to agree.
const sayAgain = (button) => byVoice(button, async (audio) => {
  const { ask, book } = S; const roster = book.roster.map(({ id, name, native }) => ({ id, name, native }));
  const l = await api('hear', { lang: book.lang, audio, roster }); if (S.ask !== ask) return;
  if (!l.a) { say('Nothing was heard. Try again, closer to the phone.'); return render(); }
  const { slots } = await api('label', { lang: book.lang, want: 1, roster, lines: [{ n: 1, a: l.a, b: l.b }] });
  if (S.ask !== ask) return;
  const said = { heard: l.a }; slots.forEach((x) => { if (KINDS[x.kind]) said[x.kind] = x.amount; });
  S.ask = { ...ask, said }; say(''); render();
});
const askBook = (button) => byVoice(button, async (audio) => {
  const r = await api('ask', { lang: S.book.lang, audio, roster: S.book.roster.map(({ id, name, native }) => ({ id, name, native })) });
  const m = rows(S.book).find((x) => x.id === r.member); const p = SAY[S.book.lang];
  const lines = r.facts.map((f) => (f === 'cash' ? p.cash(S.book.counted) : !m ? null : f === 'saved' ? `${m.native}, ${p.saved(m.savedNow)}` : f === 'owes' ? `${m.native}, ${p.owes(m.owesNow)}` : p.today(m.native, m.entries.filter((e) => valueOf(e) > 0).map((e) => [e.kind, valueOf(e)])))).filter(Boolean);
  render(); say(lines.length ? `“${r.heard}” ${lines.join(' ')}` : `Heard “${r.heard}”. Say a member’s name and ask what she paid, has saved or still owes.`);
  if (lines.length) await speak(lines.join(' '));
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

function editGroup(then) {
  const g = structuredClone(S.group); const body = h('tbody');
  const cols = [['name', 'Name', 'text'], ['native', 'Name in her script', 'text'], ['usual', 'Usual saving', 'number'], ['saved', 'Saved so far', 'number'], ['owes', 'Still owes', 'number'], ['instalment', 'Instalment', 'number']];
  const row = (m) => { const tr = h('tr', { 'data-id': m.id ?? '' }, cols.map(([k, label, type]) => h('td', {}, h('input', { 'data-k': k, type, min: type === 'number' ? 0 : null, value: m[k] ?? '', 'aria-label': label })))); body.append(tr); return tr; };
  (g.roster.length ? g.roster : [{}, {}, {}, {}]).forEach(row);
  const lang = h('select', {}, [['te', 'Telugu'], ['hi', 'Hindi']].map(([v, n]) => h('option', { value: v, selected: g.lang === v }, n)));
  const opening = h('input', { type: 'number', min: 0, step: 1, value: g.opening });
  const problem = h('p', { role: 'alert' });
  dialog(h('form', { onsubmit: (ev) => {
    ev.preventDefault();
    const roster = [...body.children].map((tr) => Object.fromEntries([...tr.querySelectorAll('input')].map((i) => [i.dataset.k, i.type === 'number' ? Math.round(Number(i.value) || 0) : i.value.trim()]).concat([['id', tr.dataset.id]])))
      .filter((m) => m.name || m.native).map((m, i) => ({ ...m, name: m.name || m.native, id: m.id || `m${Date.now().toString(36)}${i}` }));
    const script = lang.value === 'te' ? /\p{Script=Telugu}/u : /\p{Script=Devanagari}/u; const bad = roster.find((m) => !script.test(m.native));
    if (!roster.length) { problem.textContent = 'Add at least one member.'; return; }
    if (bad) { problem.textContent = `Write ${bad.name}’s name in ${lang.value === 'te' ? 'Telugu' : 'Hindi'} script too, so Lekka knows it when it hears it.`; return; }
    if (roster.length > 25) { problem.textContent = 'A group can have up to 25 members.'; return; }
    S.group = { lang: lang.value, opening: Math.round(Number(opening.value) || 0), roster }; store.set('group', S.group); $('dialog').close();
    if (typeof then === 'function') then(); else { if (!S.sample && S.stage === 'start') render(); say('Your group is saved in this browser.'); renderStart(); }
  } }, h('h2', {}, 'Your group'), h('div', { class: 'pair' }, h('div', {}, field('Language of the meeting', lang)), h('div', {}, field('Cash in the box before the meeting', opening))),
  h('div', { class: 'scroll' }, h('table', { class: 'roster' }, h('thead', {}, h('tr', {}, cols.map(([, l]) => h('th', { scope: 'col' }, l)))), body)), problem,
  h('div', { class: 'row' }, h('button', { class: 'main' }, 'Save the group'), h('button', { type: 'button', onclick: () => row({}).querySelector('input').focus() }, 'Add a member'), cancel())));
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
  const now = rows(S.book);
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
