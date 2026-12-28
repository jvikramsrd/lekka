// Recording a long meeting, and playing back single moments of it.
import { RATE, cutAt, toWav } from './segment.js';
import { turnTaker } from './turn.js';

export function toBase64(bytes) {
  let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
export const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// Any audio file, as 16 kHz mono samples.
export async function decode(buffer) {
  const ctx = new AudioContext();
  try {
    const d = await ctx.decodeAudioData(buffer);
    const off = new OfflineAudioContext(1, Math.ceil(d.duration * RATE), RATE);
    const src = off.createBufferSource(); src.buffer = d; src.connect(off.destination); src.start();
    return (await off.startRendering()).getChannelData(0);
  } finally { ctx.close(); }
}

// Listens until stopped, handing over each piece as soon as it can be cut.
export async function listen({ onpiece, ontime }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext({ sampleRate: RATE });
  await ctx.audioWorklet.addModule('/js/tap.js');
  const node = new AudioWorkletNode(ctx, 'tap'); ctx.createMediaStreamSource(stream).connect(node);
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  let held = new Float32Array(0); let total = 0; let from = 0;
  const take = (ending) => { for (let cut; held.length && (cut = cutAt(held, ending));) { onpiece({ start: from / RATE, samples: held.slice(0, cut) }); held = held.slice(cut); from += cut; } };
  node.port.onmessage = ({ data }) => { const n = new Float32Array(held.length + data.length); n.set(held); n.set(data, held.length); held = n; total += data.length; ontime(total / RATE); take(false); };
  return { async stop() { stream.getTracks().forEach((t) => t.stop()); node.port.onmessage = null; await ctx.close(); lock?.release(); take(true); } };
}

// A short answer, up to 12 seconds.
export async function shortAnswer() {
  const pieces = []; const l = await listen({ onpiece: (p) => pieces.push(p.samples), ontime() {} });
  return async () => {
    await l.stop(); const n = pieces.reduce((s, p) => s + p.length, 0); const all = new Float32Array(n); let at = 0;
    pieces.forEach((p) => { all.set(p, at); at += p.length; });
    return n > RATE * 0.4 ? toWav(all.subarray(0, RATE * 25)) : null;
  };
}

// Keeps the microphone open for a whole conversation, and listens only when asked to.
// Echo cancelling is on, because Lekka's own voice comes out of the same phone.
export async function openEar() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext({ sampleRate: RATE }); let end = null; let push = null;
  try { await ctx.audioWorklet.addModule('/js/tap.js'); } catch (e) { stream.getTracks().forEach((t) => t.stop()); ctx.close(); throw e; }
  const node = new AudioWorkletNode(ctx, 'tap'); ctx.createMediaStreamSource(stream).connect(node);
  node.port.onmessage = ({ data }) => push?.(data);
  return {
    // What was said, or null if nobody spoke or the listening was cut short.
    hear: (onlevel) => new Promise((done) => {
      const pieces = []; const turn = turnTaker(); let begun = false;
      end = (keep) => { push = null; end = null; if (!keep || !pieces.length) return done(null); const all = new Float32Array(pieces.length * pieces[0].length); pieces.forEach((p, i) => all.set(p, i * p.length)); done(toWav(all)); };
      push = (piece) => { pieces.push(piece); const t = turn(piece); begun = t.begun; onlevel(t.level, begun); if (t.state === 'done') end(true); else if (t.state === 'nothing') end(false); };
    }),
    finish: () => end?.(true), cancel: () => end?.(false),
    close() { end?.(false); stream.getTracks().forEach((t) => t.stop()); node.port.onmessage = null; ctx.close().catch(() => {}); },
  };
}

let player;
export function hush() { player?.pause(); player = null; }
function start(url, from, to, own) {
  hush(); const a = new Audio(url); player = a;
  return new Promise((done) => {
    const end = () => { if (own) URL.revokeObjectURL(url); done(); };
    a.onended = end; a.onerror = end; a.onpause = end;
    if (to) a.ontimeupdate = () => { if (a.currentTime >= to) a.pause(); };
    a.onloadedmetadata = () => { if (from) a.currentTime = from; a.play().catch(end); };
  });
}
export const playPart = (url, from, to) => start(url, Math.max(0, from), to);
export const playSamples = (samples, from, to) => start(URL.createObjectURL(new Blob([toWav(samples.subarray(Math.max(0, Math.floor(from * RATE)), Math.ceil(to * RATE)))], { type: 'audio/wav' })), 0, 0, true);
export const playSpeech = (base64) => start(URL.createObjectURL(new Blob([fromBase64(base64)], { type: 'audio/mpeg' })), 0, 0, true);
