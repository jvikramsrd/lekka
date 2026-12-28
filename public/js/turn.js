// Knows when somebody has finished speaking, so nobody has to press a button. It is
// given a tenth of a second at a time and compares it with how loud the room is.
const START = 3; const END = 11; const GIVE_UP = 80; const LONGEST = 200; // tenths of a second
export function turnTaker() {
  let room = null; let loud = 0; let quiet = 0; let n = 0; let begun = false;
  return (samples) => {
    let s = 0; for (const v of samples) s += v * v;
    const level = Math.sqrt(s / samples.length); n++;
    // The room's own level drops at once and creeps up slowly, so speech is not taken for it.
    room = room == null ? Math.min(level, 0.02) : level < room ? level : Math.min(room * 1.015, level);
    const speaking = level > Math.max(0.008, room * 2.6);
    if (speaking) { loud++; quiet = 0; } else { quiet++; if (!begun) loud = 0; }
    if (loud >= START) begun = true;
    const state = begun && quiet >= END ? 'done' : n >= LONGEST ? 'done' : !begun && n >= GIVE_UP ? 'nothing' : begun ? 'speaking' : 'waiting';
    return { state, level, begun };
  };
}
