// What Saaras heard in a made-up meeting, kept on disk so that later steps can be
// measured again without paying to listen again.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { makeMeeting, mix, speakAll } from './meetings.js';
import { hearTwice, pool } from './pipeline.js';
import { split, toWav } from '../public/js/segment.js';

export async function heardMeeting(sarvam, seed, snr) {
  const meeting = makeMeeting(seed); const file = new URL(`../.cache/hints-${seed}-${snr}.json`, import.meta.url);
  const kept = await readFile(file, 'utf8').catch(() => null);
  if (kept) return { meeting, lines: JSON.parse(kept) };
  const { samples } = mix(await speakAll(sarvam, meeting.lines, 3), snr, seed);
  const parts = split(samples);
  const lines = (await pool(parts, 2, (p) => hearTwice(sarvam, toWav(p.samples), meeting.lang, meeting.roster))).map((h, i) => ({ n: i + 1, start: parts[i].start, ...h }));
  await mkdir(new URL('../.cache/', import.meta.url), { recursive: true });
  await writeFile(file, JSON.stringify(lines));
  return { meeting, lines };
}
