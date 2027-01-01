/* The endless fall, timed from the reference video. One loop runs q = 3 .. 12.6,
 * which is the video's clock: it loops at 9.6 s, so 10.6 is its 1.0 s mark.
 *
 * A far smaller heart waits inside each heart. At the end of a loop the camera
 * stands over that small heart exactly as it stood over the big one at the
 * start, so the fall never ends. */

export const LOOP_START = 3;
export const LOOP_SECONDS = 9.6;
export const LOOP_END = LOOP_START + LOOP_SECONDS;
export const SHRINK = 72;
export const INNER_Y = -0.45; // where the next heart sits inside this one
export const INNER_YAW = -1.1; // and how far it is turned

const REFERENCE_FRONT = 9.5; // viewing distance the distances below were measured at
const END_DISTANCE = 1.75;
const END_SPEED = -0.48; // d(log distance)/dt across the seam

const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const ramp = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// [time, distance, how much the distance adapts to the screen shape]
const DISTANCE = [
  [3, END_DISTANCE * SHRINK, 0], [3.4, 104, 0], [3.6, 82, 0], [3.8, 57, 0], [4, 37, 0],
  [4.2, 24.5, 0.2], [4.4, 17.5, 0.5], [4.6, 14, 0.8], [4.8, 12, 1], [5, 11, 1], [5.4, 10.1, 1],
  [6, 9.6, 1], [7, 9.5, 1], [9.6, 9.5, 1], [10, 9, 1], [10.2, 8.4, 1], [10.4, 7.6, 1],
  [10.6, 6.7, 0.9], [10.8, 5.5, 0.7], [11, 4.7, 0.45], [11.2, 4.65, 0.2], [11.4, 4.5, 0],
  [11.6, 4, 0], [11.8, 3.4, 0], [12, 2.75, 0], [12.2, 2.25, 0], [12.4, 1.95, 0],
  [12.6, END_DISTANCE, 0],
];
const ELEVATION = [
  [3, 90], [3.8, 90], [4, 88], [4.2, 80], [4.4, 62], [4.6, 42], [4.8, 28], [5, 19], [5.2, 13],
  [5.6, 7], [6, 5], [7, 4], [9.6, 3], [10, 5], [10.2, 11], [10.4, 22], [10.6, 38], [10.8, 53],
  [11, 69], [11.2, 83], [11.4, 89], [11.6, 90], [12.6, 90],
];
const YAW = [
  [3, 1], [5, 0.95], [6.2, 0.85], [7, 0.68], [7.4, 0.42], [7.8, 0.25], [8.2, 0.12], [9, -0.02],
  [9.6, -0.1], [12.6, 1 + INNER_YAW],
];
const TARGET_Y = [
  [3, 0], [3.8, 0.4], [4.2, 1.5], [4.6, 1.7], [5, 1.4], [5.4, 1.1], [6, 0.8], [6.6, 0.55],
  [9.6, 0.55], [10.2, 0.7], [10.6, 1.3], [10.8, 1.5], [11, 1.25], [11.2, 0.35], [11.4, INNER_Y],
  [12.6, INNER_Y],
];

/** Monotone cubic through [time, value] keys, with a fixed slope at both ends. */
function track(keys, q, endSlope = 0) {
  let i = 0;
  while (i < keys.length - 2 && q > keys[i + 1][0]) i += 1;
  const secant = (k) => (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0]);
  const slope = (k) => {
    if (k === 0 || k === keys.length - 1) return endSlope;
    const [a, b] = [secant(k - 1), secant(k)];
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  };
  const [t0, v0] = keys[i];
  const [t1, v1] = keys[i + 1];
  const h = t1 - t0;
  const t = (q - t0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * v0 +
    (t3 - 2 * t2 + t) * h * slope(i) +
    (3 * t2 - 2 * t3) * v1 +
    (t3 - t2) * h * slope(i + 1)
  );
}

export const cameraYaw = (q) => track(YAW, q);

/** Camera pose at time q. `front` is the distance that frames the whole heart. */
export function cameraAt(q, front, yawOffset = 0, pitchOffset = 0) {
  const fit = Math.log(front / REFERENCE_FRONT);
  const distances = DISTANCE.map(([t, d, adapt]) => [t, Math.log(d) + adapt * fit]);
  const distance = Math.exp(track(distances, q, END_SPEED));
  const e = (Math.min(90, track(ELEVATION, q)) * Math.PI) / 180;
  const elevation = Math.min(Math.PI / 2, e + pitchOffset);
  const yaw = track(YAW, q) + yawOffset;
  const [s, c, sy, cy] = [
    Math.sin(elevation),
    Math.cos(elevation),
    Math.sin(yaw),
    Math.cos(yaw),
  ];
  // the heart leans to one side of the aorta; centre it while it faces us
  const x = 0.08 * ramp(6, 7, q) * (1 - ramp(9.8, 10.8, q));
  const y = track(TARGET_Y, q);
  return {
    target: [x, y, 0],
    position: [x + distance * c * sy, y + distance * s, distance * c * cy],
    up: [-s * sy, c, -s * cy],
  };
}

/* Inside the heart time runs on past the seam as `v`, so a stop can lie on
 * either side of it, and heights are measured in the heart we are inside. */
const FIRST_EYE = 1.47;
const LAST_EYE = 0.38;

function eyeAt(v) {
  return v < LOOP_END
    ? cameraAt(v, REFERENCE_FRONT).position[1]
    : cameraAt(v - LOOP_SECONDS, REFERENCE_FRONT).position[1] / SHRINK + INNER_Y;
}

/** One pause per message, evenly spaced on the way down: its time and eye height. */
export function messageStops(count) {
  return Array.from({ length: count }, (_, i) => {
    const eye = FIRST_EYE + ((LAST_EYE - FIRST_EYE) * i) / Math.max(1, count - 1);
    let [early, late] = [12, 13.6];
    for (let n = 0; n < 30; n += 1) {
      const middle = (early + late) / 2;
      if (eyeAt(middle) > eye) early = middle;
      else late = middle;
    }
    return { v: early, eye };
  });
}

/** `slots[k]` is the lily floating at stop k; the first `read` of them are read.
 * A lily picked out of turn trades places with the nearest unread one, which
 * drifts down into the gap, so going deeper never leaves an unread lily behind. */
export function afterReading({ slots, read }, lily) {
  const next = [...slots];
  next[slots.indexOf(lily)] = slots[read];
  next[read] = lily;
  return { slots: next, read: read + 1 };
}
