import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOP_END, cameraYaw } from './journey.js';

/* The heart: a signed distance field of a few rooms and a few roads, with
 * spider lilies planted on its skin and a blue lily crowning the open aorta. */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/* ---------- shape ---------- */

// tapered capsules: region, from, to, start radius, end radius
const PARTS = [
  // right ventricle, wrapping across the front
  ['body', [-0.38, 0.32, 0.08], [-0.04, -0.32, 0.2], 0.8, 0.64],
  ['body', [-0.04, -0.32, 0.2], [0.4, -0.9, 0.14], 0.64, 0.38],
  // left ventricle: the full outer curve and the blunt apex
  ['body', [0.4, 0.3, -0.1], [0.5, -0.36, -0.04], 0.76, 0.7],
  ['body', [0.5, -0.36, -0.04], [0.56, -0.98, 0.06], 0.7, 0.4],
  ['aorta', [-0.02, 0.5, 0.0], [0, 1.65, 0], 0.36, 0.32],
  ['violet', [0.2, 0.78, 0.55], [0.42, 1.18, 0.48], 0.3, 0.33],
  ['violet', [0.42, 1.18, 0.48], [0.74, 1.46, 0.2], 0.33, 0.32],
  ['violet', [0.74, 1.46, 0.2], [1.0, 1.5, -0.16], 0.32, 0.27],
  ['violet', [-0.66, 0.7, -0.05], [-0.7, 1.32, -0.08], 0.24, 0.21],
  ['ear', [0.95, 0.62, -0.1], [1.3, 0.76, -0.15], 0.3, 0.22],
];
const BLEND = 0.1;
const BOUNDS = { min: [-1.45, -1.65, -1.15], max: [1.75, 2.05, 1.2] };
const MOUTH_Y = 1.68; // the aorta is cut open here

function partDistance([, a, b, ra, rb], x, y, z) {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - lerp(ra, rb, h);
}

export function heartDistance(x, y, z) {
  let d = 1e9;
  for (const part of PARTS) {
    const e = partDistance(part, x, y, z);
    const h = Math.max(BLEND - Math.abs(d - e), 0) / BLEND;
    d = Math.min(d, e) - h * h * BLEND * 0.25;
  }
  return d;
}

function heartNormal(x, y, z) {
  const h = 0.01;
  return new THREE.Vector3(
    heartDistance(x + h, y, z) - heartDistance(x - h, y, z),
    heartDistance(x, y + h, z) - heartDistance(x, y - h, z),
    heartDistance(x, y, z + h) - heartDistance(x, y, z - h),
  ).normalize();
}

function regionAt(x, y, z) {
  let best = 1e9;
  let region = 'body';
  for (const part of PARTS) {
    const d = partDistance(part, x, y, z);
    if (d < best) {
      best = d;
      region = part[0];
    }
  }
  return region;
}

const inMouth = (x, y, z) => y > MOUTH_Y && Math.hypot(x, z) < 0.5;

/** The dark membrane beneath the flowers, meshed with surface nets. */
function buildSkin() {
  const step = 0.06;
  const inset = 0.05;
  const { min, max } = BOUNDS;
  const [nx, ny, nz] = min.map((m, i) => Math.ceil((max[i] - m) / step) + 1);
  const at = (i, j, k) => i + nx * (j + ny * k);
  const field = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k += 1)
    for (let j = 0; j < ny; j += 1)
      for (let i = 0; i < nx; i += 1)
        field[at(i, j, k)] =
          heartDistance(min[0] + i * step, min[1] + j * step, min[2] + k * step) + inset;

  const positions = [];
  const normals = [];
  const cell = new Int32Array(field.length).fill(-1);
  for (let k = 0; k < nz - 1; k += 1)
    for (let j = 0; j < ny - 1; j += 1)
      for (let i = 0; i < nx - 1; i += 1) {
        const sum = [0, 0, 0];
        let n = 0;
        for (let c = 0; c < 8; c += 1) {
          const p = [c & 1, (c >> 1) & 1, c >> 2];
          for (let axis = 0; axis < 3; axis += 1) {
            if (p[axis]) continue;
            const o = [...p];
            o[axis] = 1;
            const a = field[at(i + p[0], j + p[1], k + p[2])];
            const b = field[at(i + o[0], j + o[1], k + o[2])];
            if (a < 0 === b < 0) continue;
            p.forEach((v, q) => {
              sum[q] += v + (q === axis ? a / (a - b) : 0);
            });
            n += 1;
          }
        }
        if (!n) continue;
        const x = min[0] + (i + sum[0] / n) * step;
        const y = min[1] + (j + sum[1] / n) * step;
        const z = min[2] + (k + sum[2] / n) * step;
        cell[at(i, j, k)] = positions.length / 3;
        positions.push(x, y, z);
        normals.push(...heartNormal(x, y, z).toArray());
      }

  const indices = [];
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const vn = new THREE.Vector3();
  const tri = (a, b, c) => {
    va.fromArray(positions, a * 3);
    vb.fromArray(positions, b * 3);
    vc.fromArray(positions, c * 3);
    if (inMouth(va.x, va.y, va.z)) return;
    vn.fromArray(normals, a * 3);
    const outward = vb.sub(va).cross(vc.sub(va)).dot(vn) > 0;
    indices.push(a, outward ? b : c, outward ? c : b);
  };
  const strides = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k += 1)
    for (let j = 1; j < ny - 1; j += 1)
      for (let i = 1; i < nx - 1; i += 1) {
        const o = at(i, j, k);
        for (let axis = 0; axis < 3; axis += 1) {
          if (field[o] < 0 === field[o + strides[axis]] < 0) continue;
          const u = strides[(axis + 1) % 3];
          const v = strides[(axis + 2) % 3];
          const [a, b, c, d] = [cell[o], cell[o - u], cell[o - u - v], cell[o - v]];
          tri(a, b, c);
          tri(a, c, d);
        }
      }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return flat(geometry);
}

/* ---------- flower geometry ----------
 * aMix = (edge highlight 0..1, tone, gold 0..1) */

function paint(geometry, fn) {
  const pos = geometry.getAttribute('position');
  const mix = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) mix.set(fn(i, pos), i * 3);
  geometry.setAttribute('aMix', new THREE.BufferAttribute(mix, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}
const flat = (geometry) => paint(geometry, () => [0, 1, 0]);

/** A strip petal. `shape(t)` gives [outward, height]; it runs along +X. */
function petal(shape, width, segments, ruffle = 0) {
  const geometry = new THREE.PlaneGeometry(1, 1, segments > 10 ? 8 : segments > 4 ? 4 : 2, segments);
  const pos = geometry.getAttribute('position');
  const info = [];
  for (let i = 0; i < pos.count; i += 1) {
    const u = pos.getX(i) * 2;
    const t = pos.getY(i) + 0.5;
    const [out, up] = shape(t);
    const half = width * (0.12 + 0.88 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.8));
    const wave = ruffle * u * u * Math.sin(t * 21 + u * 1.3) * Math.sin(Math.PI * t);
    pos.setXYZ(i, out, u * half * (1 - 0.35 * Math.pow(t, 6)), up + wave + 0.25 * half * u * u);
    info.push([Math.pow(Math.abs(u), 10), 0.18 + 0.95 * t, 0]);
  }
  geometry.computeVertexNormals();
  return paint(geometry, (i) => info[i]);
}

function filament(points, radius, segments, tip, gold = 1) {
  const curve = new THREE.QuadraticBezierCurve3(...points);
  const end = points[2];
  const tube = paint(new THREE.TubeGeometry(curve, segments, radius, 3), () => [0.35, 1.05, 0]);
  const anther = paint(
    new THREE.OctahedronGeometry(1).scale(tip, tip * 0.6, tip * 0.45).translate(end.x, end.y, end.z),
    () => [0, 1, gold],
  );
  // octahedra come without an index, tubes with one
  return [tube.toNonIndexed(), anther];
}

/** One spider lily facing +Z: six petals curled back, stamens thrown forward. */
function lilyGeometry(segments) {
  const detail = segments > 4;
  const pieces = [];
  const shape = (t) => [0.95 * Math.sin(1.9 * t), 0.5 * Math.sin(Math.PI * t * 0.8) - 0.62 * t * t * t];
  for (let i = 0; i < 6; i += 1) {
    const long = i % 2 ? 1 : 0.88;
    pieces.push(
      petal(shape, 0.17, segments, detail ? 0.07 : 0)
        .toNonIndexed()
        .scale(long, 1, long)
        .rotateZ((i * Math.PI) / 3),
    );
    if (!detail && i % 2) continue;
    const a = ((i + 0.5) * Math.PI) / 3;
    const dir = (r, z) => new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
    pieces.push(
      ...filament([dir(0.02, 0), dir(0.22, detail ? 0.9 : 0.6), dir(0.72, detail ? 1.25 : 0.8)], detail ? 0.013 : 0.016, Math.ceil(segments / 2), detail ? 0.06 : 0.04, segments > 10 ? 1 : 0.15),
    );
  }
  // sharing vertices more than halves the work per flower
  return mergeVertices(mergeGeometries(pieces));
}

/* ---------- planting ---------- */

const Z = new THREE.Vector3(0, 0, 1);
const PALETTE = {
  red: ['#ff2420', '#e8161a', '#c8101a', '#ff3a26', '#a80c18'],
  aorta: ['#c9302c', '#a82426', '#d9443a', '#8f1c24'],
  violet: ['#7a3796', '#5f2a80', '#9448ac', '#4a2070', '#87357f'],
  blue: ['#2142c8', '#2b55dc', '#1b2f9e', '#3a63d8', '#3b3fb4'],
  ear: ['#e0402c', '#c43024', '#f05a38'],
  gold: ['#b98a2a', '#94701f', '#d0a03a', '#7c5c1c'],
  silver: ['#b6c3e0', '#dbe4f7', '#8f9dc2'],
};

class Plot {
  constructor() {
    this.matrices = [];
    this.colors = [];
  }

  add(position, quaternion, scale, color) {
    this.matrices.push(new THREE.Matrix4().compose(position, quaternion, scale));
    this.colors.push(color);
  }
}

const px = (x, y) => [(x - 280) / 130, (400 - y) / 130]; // reference pixels -> heart

// colour, root radius, path. The long ones follow the groove between the
// ventricles and the right border; the rest branch off them.
const VEINS = [
  ['red', 0.016, [[332, 345], [344, 385], [340, 425], [348, 465], [352, 505], [364, 545]]],
  ['violet', 0.011, [[342, 352], [355, 390], [351, 430], [358, 470], [363, 508]]],
  ['red', 0.01, [[342, 378], [368, 400], [392, 430], [408, 468]]],
  ['red', 0.009, [[341, 424], [366, 448], [386, 480], [396, 512]]],
  ['red', 0.007, [[349, 470], [370, 492], [382, 522]]],
  ['red', 0.009, [[343, 395], [318, 412], [300, 438], [290, 468]]],
  ['red', 0.007, [[344, 450], [326, 468], [314, 492], [312, 515]]],
  ['red', 0.005, [[368, 400], [388, 404], [408, 418]]],
  ['red', 0.005, [[300, 438], [282, 446], [268, 462]]],
  ['red', 0.015, [[206, 360], [192, 390], [200, 424], [224, 456], [256, 486], [292, 520], [326, 546]]],
  ['violet', 0.01, [[197, 372], [202, 408], [222, 440], [250, 468], [282, 498]]],
  ['red', 0.008, [[199, 420], [226, 426], [250, 442], [264, 464]]],
  ['red', 0.006, [[236, 468], [262, 470], [284, 482]]],
  ['red', 0.006, [[193, 388], [176, 400], [168, 420]]],
];

/** Drop a point onto the front of the heart. */
function onFront(x, y, lift) {
  let z = 1.6;
  for (let i = 0; i < 60; i += 1) {
    const d = heartDistance(x, y, z) - lift;
    if (d < 0.003) break;
    z -= d * 0.8;
  }
  return new THREE.Vector3(x, y, z);
}

export function buildHeart(quality = 1) {
  const random = mulberry32(0x51c0a15);
  const r = (a, b) => lerp(a, b, random());
  const pick = (name, gain = 1) => {
    const list = PALETTE[name];
    return new THREE.Color(list[Math.floor(random() * list.length)]).multiplyScalar(r(0.75, 1.1) * gain);
  };
  const facing = (normal) =>
    new THREE.Quaternion()
      .setFromUnitVectors(Z, normal)
      .multiply(new THREE.Quaternion().setFromAxisAngle(Z, r(0, Math.PI * 2)));
  const jitter = (v, amount) =>
    v.clone().add(new THREE.Vector3(r(-amount, amount), r(-amount, amount), r(-amount, amount))).normalize();

  /* lilies on the skin */
  const lilies = new Plot();
  const { min, max } = BOUNDS;
  const total = Math.round(5736 * quality);
  while (lilies.matrices.length < total) {
    const p = new THREE.Vector3(r(min[0], max[0]), r(min[1], max[1]), r(min[2], max[2]));
    const d = heartDistance(p.x, p.y, p.z);
    if (Math.abs(d) > 0.06) continue;
    const n = heartNormal(p.x, p.y, p.z);
    p.addScaledVector(n, -d + r(-0.05, 0.03));
    if (inMouth(p.x, p.y, p.z)) continue;

    let name = regionAt(p.x, p.y, p.z);
    if (name === 'body') {
      // a golden garland in the groove, and a violet right flank
      const garland = Math.abs(p.y - (0.33 + 0.12 * p.x + 0.05 * Math.sin(p.x * 7)));
      const flank = smoothstep(p.x - p.z * 0.35, 0.62, 1.05);
      if (garland < 0.12 && random() < 0.75) name = 'gold';
      else if (random() < flank * 0.85) name = 'violet';
      else name = 'red';
    }
    // blue strays down from the crown so it grows out of the vessels
    if (random() < 0.75 * smoothstep(p.y, 1.15, 1.7)) name = 'blue';
    const size = r(0.062, 0.1);
    lilies.add(p, facing(jitter(n, 0.35)), new THREE.Vector3(size, size, size), pick(name));
  }

  /* silver lilies over the mouths of the smaller vessels */
  for (const [x, y, z, nx, ny, nz] of [
    [-0.7, 1.5, -0.08, -0.05, 1, 0.1],
    [1.16, 1.58, -0.3, 0.75, 0.45, -0.1],
  ]) {
    const axis = new THREE.Vector3(nx, ny, nz).normalize();
    for (let i = 0; i < 24; i += 1) {
      const n = jitter(axis, 0.9);
      const size = r(0.1, 0.16);
      lilies.add(
        new THREE.Vector3(x, y, z).addScaledVector(jitter(axis, 1.6), 0.1),
        facing(n),
        new THREE.Vector3(size, size, size),
        pick('silver', 0.6),
      );
    }
  }

  /* lilies adrift inside, around the path of the fall */
  const adrift = new Plot();
  for (let i = 0; i < 150; i += 1) {
    const a = r(0, Math.PI * 2);
    const radius = 0.12 + 0.6 * Math.sqrt(random());
    const y = lerp(0.95, -0.75, (i / 149) ** 0.8);
    const size = r(0.035, 0.07);
    adrift.add(
      new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius),
      facing(jitter(new THREE.Vector3(0, 0.3, 0), 1)),
      new THREE.Vector3(size, size, size),
      pick(random() < 0.2 ? 'silver' : 'red', 1.1),
    );
  }

  // the big one that sweeps past the camera just before the blue flower
  adrift.add(
    new THREE.Vector3(-0.1, -0.15, 0.11),
    facing(new THREE.Vector3(0.45, 0.35, 0.8).normalize()),
    new THREE.Vector3(0.075, 0.075, 0.075),
    new THREE.Color(PALETTE.red[0]),
  );

  /* the blue crown: the same lilies, massed in a ring around the open aorta */
  const crown = new Plot();
  for (let i = 0; i < 190; i += 1) {
    const a = r(0, Math.PI * 2);
    const b = r(-1.1, 2.5); // around the ring's own thickness: outside, top, lip
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const n = out.clone().multiplyScalar(Math.cos(b)).setY(Math.sin(b));
    const size = r(0.1, 0.16);
    crown.add(
      out.clone().multiplyScalar(0.47).setY(MOUTH_Y + 0.02).addScaledVector(n, r(0.1, 0.16)),
      facing(jitter(n, 0.3)),
      new THREE.Vector3(size, size, size),
      pick('blue'),
    );
  }

  /* short filaments standing inside the ring, modelled with +X outward, +Y up */
  const stems = new Plot();
  for (let i = 0; i < 80; i += 1) {
    const a = ((i + r(-0.35, 0.35)) / 80) * Math.PI * 2;
    const base = r(0.34, 0.5);
    stems.add(
      new THREE.Vector3(Math.cos(a) * base, MOUTH_Y + 0.1, -Math.sin(a) * base),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a),
      new THREE.Vector3(r(0.1, 0.85), r(0.42, 0.66), 1),
      pick('blue', 1.3),
    );
  }
  const v = (x, y) => new THREE.Vector3(x, y, 0);
  const stem = mergeGeometries(filament([v(0, 0), v(0.06, 0.55), v(0.36, 1)], 0.0042, 12, 0.018));

  const veins = mergeGeometries(
    VEINS.map(([name, radius, points]) => {
      const curve = new THREE.CatmullRomCurve3(
        points
          .map(([x, y]) => onFront(...px(x, y), 0.075))
          // points that miss the heart fall away behind it
          .filter((p) => heartDistance(p.x, p.y, p.z) < 0.1),
      );
      const tube = flat(new THREE.TubeGeometry(curve, 48, radius, 6));
      // taper each vein from its root to a fine tip
      const pos = tube.getAttribute('position');
      const centre = new THREE.Vector3();
      const vertex = new THREE.Vector3();
      for (let i = 0; i < pos.count; i += 1) {
        const t = Math.floor(i / 7) / 48; // 7 vertices per ring, 48 segments
        curve.getPointAt(t, centre);
        vertex.fromBufferAttribute(pos, i).sub(centre).multiplyScalar(1 - 0.75 * t).add(centre);
        pos.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
      const c = new THREE.Color(name === 'red' ? '#ff1626' : '#5a22ff');
      const colors = new Float32Array(tube.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
      return tube.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }),
  );

  return {
    skin: buildSkin(),
    veins,
    lilies: { geometry: lilyGeometry(4), ...lilies },
    adrift: { geometry: lilyGeometry(10), ...adrift },
    messageLily: lilyGeometry(18),
    crown: { geometry: lilyGeometry(10), ...crown },
    stems: { geometry: stem, ...stems },
  };
}

/** Where the message lilies float: scattered at random, each a little deeper. */
export function messageSpots(stops, aspect) {
  const random = mulberry32(21);
  const width = 0.33 * Math.min(aspect, 1.5);
  const yaw = cameraYaw(LOOP_END); // the same all the way down
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const spots = [];
  stops.forEach(({ eye }) => {
    let best = null;
    for (let n = 0; n < 200 && !(best?.gap > 0.24); n += 1) {
      const depth = 0.5 + 0.12 * random();
      const across = (random() * 2 - 1) * width * depth;
      const up = (random() * 2 - 1) * 0.3 * depth;
      const y = eye - depth;
      // stay off the centre line, where the camera falls, and clear of lilies in front
      const gap = Math.min(
        Math.hypot(across, up) < 0.07 ? 0 : 1,
        ...spots
          .filter((other) => eye - other.y > 0.1)
          .map((other) =>
            Math.hypot(
              across / depth - other.across / (eye - other.y),
              up / depth - other.up / (eye - other.y),
            ),
          ),
        // and apart when they are all seen together, from the first stop
        ...spots.map((other) => {
          const [near, far] = [stops[0].eye - other.y, stops[0].eye - y];
          return 5 * Math.hypot(across / far - other.across / near, up / far - other.up / near);
        }),
      );
      if (!best || gap > best.gap) best = { gap, across, up, y };
    }
    spots.push(best);
  });
  return spots.map(({ across, up, y }) => ({
    position: [across * c - up * s, y, -across * s - up * c],
    tilt: [-Math.PI / 2 + (random() - 0.5) * 1.1, (random() - 0.5) * 1.1, random() * 6],
    size: 0.034 + 0.01 * random(),
  }));
}
