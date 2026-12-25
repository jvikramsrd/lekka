// Makes the sample meeting: real speech recognition of a made-up meeting, mistakes
// and all, saved so the page can show it without a key.
//   npm run sample -- 5 6     (meeting number, noise level in dB)
import { execFileSync } from 'node:child_process';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createSarvam } from '../lib/sarvam.js';
import { toWav } from '../public/js/segment.js';
import { heardMeeting } from './heard.js';
import { mix, speakAll } from './meetings.js';
import { label } from './pipeline.js';

const sarvam = createSarvam({ key: process.env.SARVAM_API_KEY, backoff: 1000 });
const seed = Number(process.argv[2] ?? 5); const snr = Number(process.argv[3] ?? 6);
const { meeting, lines } = await heardMeeting(sarvam, seed, snr);
const book = await label(sarvam, meeting, lines);
const { samples } = mix(await speakAll(sarvam, meeting.lines), snr, seed);
const dir = new URL('../public/sample/', import.meta.url); await mkdir(dir, { recursive: true });
const wav = new URL('meeting.wav', dir);
await writeFile(wav, toWav(samples));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav.pathname, '-ac', '1', '-b:a', '48k', new URL('meeting.mp3', dir).pathname]);
await unlink(wav);
await writeFile(new URL('meeting.json', dir), JSON.stringify({
  lang: meeting.lang, opening: meeting.opening, counted: meeting.counted, seconds: samples.length / 16000,
  roster: meeting.roster.map(({ voice, ...m }) => m), lines: lines.map(({ n, start, a, b, words }) => ({ n, start, a, b, words })), slots: book.slots, truth: meeting.truth,
}));
console.log(`Sample ready: ${lines.length} pieces, ${book.slots.length} amounts, ${(samples.length / 16000).toFixed(0)} s`);
