/* A small music-box tune over soft chords, written for this page and played
 * with Web Audio. Notes are MIDI numbers; melody notes are [beat, note]. */

const BEAT = 60 / 72;
export const BAR = BEAT * 4;

const C = [48, 60, 64, 67];
const Am = [45, 60, 64, 69];
const F = [41, 60, 65, 69];
const G = [43, 59, 62, 67];
const Em = [40, 59, 64, 67];

export const TUNE = [
  [C, [[0, 76], [2, 79]]],
  [Am, [[0, 84], [1.5, 83], [2, 79]]],
  [F, [[0, 81], [1.5, 79], [2.5, 77]]],
  [G, [[0, 74], [2, 79]]],
  [C, [[0, 76], [1, 79], [2, 84]]],
  [Am, [[0, 83], [1.5, 81], [2.5, 76]]],
  [F, [[0, 77], [1, 76], [2, 72]]],
  [G, [[0, 74]]],
  [F, [[0, 81], [2, 84]]],
  [G, [[0, 83], [1.5, 79]]],
  [Em, [[0, 79], [1.5, 76], [2.5, 71]]],
  [Am, [[0, 72], [2, 76]]],
  [F, [[0, 77], [1, 81], [2, 79]]],
  [G, [[0, 74], [1.5, 76], [2.5, 79]]],
  [C, [[0, 76], [2, 72]]],
  [C, []],
];

const pitch = (note) => 440 * 2 ** ((note - 69) / 12);

function tone(ctx, out, { type = 'sine', freq, when, attack, length, peak }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(peak, when + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + length);
  osc.connect(gain).connect(out);
  osc.start(when);
  osc.stop(when + length + 0.05);
}

/** A plucked music-box note: a pure tone with a quick, bright ping on top. */
function pluck(ctx, out, note, when, peak) {
  const freq = pitch(note);
  tone(ctx, out, { freq, when, attack: 0.006, length: 2.4, peak });
  tone(ctx, out, { freq: freq * 4, when, attack: 0.003, length: 0.5, peak: peak * 0.14 });
}

/** Where the notes go: straight out, plus a soft echo for a sense of space. */
export function createRoom(ctx, out) {
  const room = ctx.createGain();
  const echo = ctx.createDelay(1);
  const again = ctx.createGain();
  const soften = ctx.createBiquadFilter();
  echo.delayTime.value = BEAT * 0.75;
  again.gain.value = 0.32;
  soften.type = 'lowpass';
  soften.frequency.value = 2200;
  room.connect(out);
  room.connect(echo).connect(soften).connect(again).connect(out);
  again.connect(echo);
  return room;
}

export function playBar(ctx, room, when, index) {
  const [chord, melody] = TUNE[index % TUNE.length];
  // the chord swells in under the bar and overlaps the next one
  chord.forEach((note, i) =>
    tone(ctx, room, {
      type: i ? 'sine' : 'triangle',
      freq: pitch(note),
      when,
      attack: BEAT,
      length: BAR * 1.35,
      peak: i ? 0.045 : 0.075,
    }),
  );
  // a slow ripple through the chord, an octave up
  [1, 2, 3, 2, 1, 2, 3, 2].forEach((i, step) =>
    pluck(ctx, room, chord[i] + 12, when + (step * BEAT) / 2, step % 4 ? 0.035 : 0.05),
  );
  melody.forEach(([beat, note]) => pluck(ctx, room, note, when + beat * BEAT, 0.16));
}
