import test from 'node:test';
import assert from 'node:assert/strict';
import { INNER_Y, INNER_YAW, LOOP_END, LOOP_START, SHRINK, cameraAt } from './journey.js';

const unturn = ([x, y, z]) => {
  const [s, c] = [Math.sin(INNER_YAW), Math.cos(INNER_YAW)];
  return [x * c - z * s, y, x * s + z * c];
};
const intoInnerHeart = ([x, y, z]) => unturn([x * SHRINK, (y - INNER_Y) * SHRINK, z * SHRINK]);
const near = (a, b, eps) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < eps, `${a} vs ${b}`));

test('the loop has no seam: the end over the inner heart is the start', () => {
  for (const front of [6.4, 9.5, 14]) {
    const end = cameraAt(LOOP_END, front);
    const start = cameraAt(LOOP_START, front);
    near(intoInnerHeart(end.position), start.position, 1e-6);
    near(unturn(end.up), start.up, 1e-9);
    // and the speed carries over too
    const dt = 1e-4;
    const before = intoInnerHeart(cameraAt(LOOP_END - dt, front).position)[1];
    const after = cameraAt(LOOP_START + dt, front).position[1];
    near([start.position[1] - before], [after - start.position[1]], 1e-4);
  }
});

test('the camera passes through the open mouth of the aorta', () => {
  for (const front of [6.4, 9.5, 14]) {
    for (let q = 11; q <= LOOP_END; q += 0.01) {
      const [x, y, z] = cameraAt(q, front).position;
      if (y < 2.3) assert.ok(Math.hypot(x, z) < 0.15, `off axis at q=${q}`);
    }
  }
});
