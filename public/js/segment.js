// Saaras takes up to 30 seconds at a time. This cuts a long meeting at its quietest
// moments, so an amount is not split in two.
export const RATE = 16000;
const MIN = 8 * RATE; const MAX = 18 * RATE; const FRAME = RATE / 50;

// Where to cut what has been recorded so far, or 0 to keep listening.
export function cutAt(samples, ending = false) {
  if (samples.length < MAX) return ending ? samples.length : 0;
  const energy = [];
  for (let i = 0; i + FRAME <= MAX; i += FRAME) {
    let s = 0; for (let k = i; k < i + FRAME; k++) s += samples[k] * samples[k];
    energy.push(s);
  }
  const span = 15; // 0.3 seconds
  let best = Infinity; let at = 0;
  for (let i = MIN / FRAME; i + span <= energy.length; i++) {
    let s = 0; for (let k = 0; k < span; k++) s += energy[i + k];
    if (s <= best) { best = s; at = i + (span >> 1); }
  }
  return at * FRAME;
}

export function split(samples) {
  const out = []; let from = 0;
  while (from < samples.length) {
    const cut = cutAt(samples.subarray(from), true);
    if (cut > RATE / 2) out.push({ start: from / RATE, samples: samples.subarray(from, from + cut) });
    from += cut;
  }
  return out;
}

export function toWav(samples) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const put = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); put(8, 'WAVEfmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
  put(36, 'data'); b.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(b.buffer);
}

export function fromWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 12;
  while (o + 8 < bytes.length && v.getUint32(o) !== 0x64617461) o += 8 + v.getUint32(o + 4, true);
  const n = Math.min(v.getUint32(o + 4, true), bytes.length - o - 8) >> 1;
  return Float32Array.from({ length: n }, (_, i) => v.getInt16(o + 8 + i * 2, true) / 32768);
}
