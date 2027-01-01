import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { messageSpots } from './heart.js';
import { LOOP_END, afterReading, cameraAt, messageStops } from './journey.js';

test('each message lies deeper, on screen, and clear of the lilies in front of it', () => {
  const { up } = cameraAt(LOOP_END, 1);
  for (const aspect of [375 / 812, 1, 16 / 9]) {
    for (const count of [1, 8, 24]) {
      const stops = messageStops(count);
      const spots = messageSpots(stops, aspect);
      const camera = new THREE.PerspectiveCamera(45, aspect, 0.02, 300);
      stops.forEach(({ v, eye }, i) => {
        if (i) assert.ok(v > stops[i - 1].v && eye < stops[i - 1].eye);
        camera.position.set(0, eye, 0);
        camera.up.set(...up);
        camera.lookAt(0, eye - 1, 0);
        camera.updateMatrixWorld();
        const seen = spots.map((spot) => new THREE.Vector3(...spot.position).project(camera));
        const next = seen[i];
        assert.ok(Math.abs(next.x) < 0.85 && Math.abs(next.y) < 0.75, `off screen ${aspect} ${count} ${i}`);
        seen.slice(0, i).forEach((other, k) => {
          if (spots[k].position[1] > eye - 0.1) return; // behind us or about to be
          const gap = Math.hypot((next.x - other.x) * aspect, next.y - other.y);
          assert.ok(gap > 0.25, `covered ${aspect} ${count} ${i} ${gap}`);
        });
      });
    }
  }
});

test('lilies can be read in any order without leaving one behind', () => {
  let progress = { slots: [0, 1, 2, 3], read: 0 };
  [3, 1, 0, 2].forEach((lily, i, order) => {
    progress = afterReading(progress, lily);
    assert.equal(progress.read, i + 1);
    assert.deepEqual(progress.slots.slice(0, i + 1), order.slice(0, i + 1));
    assert.deepEqual([...progress.slots].sort(), [0, 1, 2, 3]);
  });
});
