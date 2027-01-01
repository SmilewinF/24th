/* A slow, warm piano piece in a gentle sway of six, written for this page and
 * played with Web Audio. Notes are MIDI numbers; melody notes are [step, note],
 * six steps to the bar. */

const STEP = 0.48;
export const BAR = STEP * 6;

// a bass note, then the notes that ripple above it
const D = [50, 57, 62, 66];
const A = [45, 57, 61, 64];
const AoverCs = [49, 57, 61, 64];
const Bm = [47, 59, 62, 66];
const G = [43, 59, 62, 67];

export const TUNE = [
  [D, [[0, 78], [3, 81]]],
  [AoverCs, [[0, 76], [2, 78], [3, 76]]],
  [Bm, [[0, 74], [3, 78]]],
  [G, [[0, 71], [3, 74]]],
  [D, [[0, 78], [2, 79], [3, 81]]],
  [G, [[0, 83], [3, 81]]],
  [A, [[0, 76], [2, 78], [3, 76], [5, 73]]],
  [D, [[0, 74]]],

  [D, [[0, 78], [3, 81], [5, 83]]],
  [AoverCs, [[0, 81], [2, 78], [3, 76]]],
  [Bm, [[0, 78], [2, 76], [3, 74]]],
  [G, [[0, 74], [3, 79], [5, 78]]],
  [D, [[0, 81], [3, 86]]],
  [G, [[0, 83], [2, 81], [3, 79]]],
  [A, [[0, 81], [2, 79], [3, 76], [5, 73]]],
  [D, [[0, 74]]],

  [G, [[0, 83], [3, 86]]],
  [A, [[0, 85], [2, 83], [3, 81]]],
  [D, [[0, 81], [2, 78], [3, 81]]],
  [Bm, [[0, 78], [2, 76], [3, 74]]],
  [G, [[0, 79], [2, 81], [3, 83]]],
  [A, [[0, 81], [3, 76], [5, 78]]],
  [D, [[0, 78], [2, 76], [3, 74]]],
  [D, [[5, 76]]],
];

export const pitch = (note) => 440 * 2 ** ((note - 69) / 12);
const keys = new Map();

/** One soft piano note: a few overtones, the high ones fading first, each from
 * two strings a hair out of tune with each other, which gives piano its warmth. */
function pianoNote(ctx, note) {
  const rate = ctx.sampleRate;
  const key = `${rate}:${note}`;
  if (keys.has(key)) return keys.get(key);

  const freq = pitch(note);
  const buffer = ctx.createBuffer(1, Math.floor(rate * 4), rate);
  const data = buffer.getChannelData(0);
  const ring = 7 * 2 ** ((48 - note) / 24); // seconds to fade; low strings ring longer
  for (let n = 1; n <= 8; n += 1) {
    const partial = freq * n * Math.sqrt(1 + 0.0004 * n * n); // stiff strings run slightly sharp
    if (partial > 6000) break;
    [-0.0003, 0.0003].forEach((detune, string) => {
      const turn = (2 * Math.PI * partial * (1 + detune)) / rate;
      const keep = 10 ** (-3 / (((ring * (string ? 1.4 : 0.7)) / (1 + 0.45 * (n - 1))) * rate));
      // a fading sine, each sample worked out from the two before it
      const next = 2 * keep * Math.cos(turn);
      let before = 0;
      let now = Math.sin(turn) / n ** 1.9;
      for (let i = 0; i < data.length; i += 1) {
        data[i] += now;
        const after = next * now - keep * keep * before;
        before = now;
        now = after;
      }
    });
  }
  const loudest = data.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
  const attack = rate * 0.012; // a felt hammer, not a hard one
  const fade = rate * 1.2;
  for (let i = 0; i < data.length; i += 1) {
    data[i] *= Math.min(1, i / attack, (data.length - 1 - i) / fade) / loudest;
  }
  keys.set(key, buffer);
  return buffer;
}

function strike(ctx, out, note, when, level) {
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = pianoNote(ctx, note);
  gain.gain.value = level;
  source.connect(gain).connect(out);
  source.start(when);
}

export function playBar(ctx, out, when, index) {
  const [chord, melody] = TUNE[index % TUNE.length];
  [0, 1, 2, 3, 2, 1].forEach((i, step) =>
    strike(ctx, out, chord[i], when + step * STEP, step ? 0.08 : 0.15),
  );
  // the melody leans back a touch, as a player would
  melody.forEach(([step, note]) => strike(ctx, out, note, when + step * STEP + 0.018, 0.22));
}
