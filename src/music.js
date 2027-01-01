/* A bright, skipping tune for bells, strummed strings and a bouncing bass,
 * written for this page and played with Web Audio. Major chords only.
 * Notes are MIDI numbers; melody notes are [beat, note]. */

const BEAT = 60 / 116;
export const BAR = BEAT * 4;

// [bass, the bass a fifth away, strummed notes]
const C = [48, 55, [64, 67, 72]];
const F = [53, 48, [65, 69, 72]];
const G = [55, 50, [62, 67, 71]];

export const TUNE = [
  [C, [[0, 79], [0.5, 76], [1, 79], [2, 84], [3, 79]]],
  [C, [[0, 81], [1, 79], [2, 76]]],
  [F, [[0, 77], [0.5, 81], [1, 84], [2, 81], [3, 77]]],
  [C, [[0, 79], [1, 76], [2, 79]]],
  [C, [[0, 79], [0.5, 76], [1, 79], [2, 84], [3, 79]]],
  [F, [[0, 81], [1, 84], [2, 81], [3, 77]]],
  [G, [[0, 79], [0.5, 81], [1, 83], [2, 79], [3, 74]]],
  [C, [[0, 84], [1, 79], [2, 84]]],
  [F, [[0, 81], [1, 81], [1.5, 84], [2.5, 81]]],
  [C, [[0, 79], [1, 79], [1.5, 84], [2.5, 79]]],
  [G, [[0, 74], [1, 79], [1.5, 83], [2.5, 79]]],
  [C, [[0, 76], [1, 79], [2, 84]]],
  [F, [[0, 84], [1, 81], [1.5, 84], [2.5, 89]]],
  [C, [[0, 88], [1, 84], [2, 79]]],
  [G, [[0, 83], [0.5, 81], [1, 79], [2, 81], [3, 83]]],
  [C, [[0, 84], [1, 79], [2, 84]]],
];

const pitch = (note) => 440 * 2 ** ((note - 69) / 12);
// off-beats land a little late, which makes it skip
const swing = (beat) => (beat % 1 ? beat + 0.12 : beat) * BEAT;

function pluck(ctx, out, type, freq, when, length, peak) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(peak, when + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + length);
  osc.connect(gain).connect(out);
  osc.start(when);
  osc.stop(when + length + 0.02);
}

export function playBar(ctx, out, when, index) {
  const [[low, fifth, strings], melody] = TUNE[index % TUNE.length];
  pluck(ctx, out, 'triangle', pitch(low), when, 0.42, 0.2);
  pluck(ctx, out, 'triangle', pitch(fifth), when + 2 * BEAT, 0.42, 0.17);
  [1, 1.5, 3, 3.5].forEach((beat) =>
    strings.forEach((note, i) =>
      pluck(ctx, out, 'triangle', pitch(note), when + swing(beat) + i * 0.012, 0.26, beat % 1 ? 0.04 : 0.065),
    ),
  );
  melody.forEach(([beat, note]) => {
    const at = when + swing(beat);
    pluck(ctx, out, 'sine', pitch(note), at, 0.9, 0.2);
    pluck(ctx, out, 'sine', pitch(note) * 3, at, 0.3, 0.035);
  });
}
