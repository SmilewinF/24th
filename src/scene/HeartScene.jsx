import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { messages } from '../messages';
import { buildHeart, messageSpots } from './heart';
import {
  INNER_Y,
  INNER_YAW,
  LOOP_END,
  LOOP_SECONDS,
  SHRINK,
  cameraAt,
  messageStops,
  ramp,
} from './journey';
import { createBackdropMaterial, createFloraMaterial } from './materials';
import { Backdrop, Dust } from './Atmosphere';

const FOV = 45;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Camera distance that frames the whole heart, crown to apex, on any screen. */
function frontDistance(aspect) {
  const visibleHeight = Math.max(5.3, 3.5 / aspect);
  return visibleHeight / (2 * Math.tan((FOV * Math.PI) / 360));
}

/** pulse(t - 0.12) + 0.5 * pulse(t - 0.36), sixty times a minute. */
function beatAt(time) {
  const t = time % 1;
  const pulse = (x) => Math.exp(-((x / 0.06) ** 2));
  return pulse(t - 0.12) + 0.5 * pulse(t - 0.36);
}

function detectQuality() {
  if (typeof window === 'undefined') return 1;
  const override = new URLSearchParams(window.location.search).get('quality');
  if (override === 'low') return 0.65;
  if (override === 'high') return 1;

  const mobile = window.innerWidth < 900;
  const cores = navigator.hardwareConcurrency || 8;
  if (mobile) return 0.72;
  if (cores <= 4) return 0.82;
  return 1;
}

/* ------------------------------------------------------------------ *
 *  One heart. Two are mounted: the current one, and either the larger
 *  one we just fell out of or the smaller one waiting inside.
 * ------------------------------------------------------------------ */

function createHeartMaterials() {
  return {
    skin: createFloraMaterial({ tint: [0.07, 0.006, 0.012], side: THREE.FrontSide }),
    veins: createFloraMaterial({ vertexColors: true, tint: [1.1, 1.1, 1.1] }),
    lilies: createFloraMaterial(),
    adrift: createFloraMaterial({ self: 1, tint: [0.7, 0.7, 0.7], edge: [0.08, 0.008, 0.01] }),
    crown: createFloraMaterial({ self: 0.55, tint: [0.72, 0.72, 0.8], edge: [0.02, 0.05, 0.14] }),
    read: createFloraMaterial({ self: 1, tint: [0.42, 0.012, 0.022], edge: [0.08, 0.008, 0.01] }),
    message: createFloraMaterial({ self: 1, tint: [1.7, 0.26, 0.2], edge: [0.9, 0.3, 0.16] }),
  };
}

/** A round glow that fades to nothing at its edge. */
function createGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  [1, 0.55, 0.24, 0.07, 0].forEach((alpha, i) =>
    gradient.addColorStop(i / 4, `rgba(255,255,255,${alpha})`),
  );
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

const createGlowMaterial = (map, color) =>
  new THREE.SpriteMaterial({
    map,
    color,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });

/** The lilies that carry a message: brighter than the rest, each in a halo. */
function MessageLilies({ spots, geometry, material, glow, lilyRefs }) {
  return spots.map(({ tilt, size }, i) => (
    <group
      key={i}
      ref={(group) => {
        lilyRefs.current[i] = group;
      }}
    >
      <mesh geometry={geometry} material={material} rotation={tilt} scale={size} />
      <sprite material={glow} scale={size * 4.6} />
    </group>
  ));
}

/** Let the message lilies drift to their places and bob, and put out the read ones. */
function applyLilies(lilyRefs, places, materials, slots, read, t) {
  slots.forEach((lily, slot) => {
    const group = lilyRefs.current[lily];
    if (!group) return;
    const { x, y, z } = places[lily];
    group.position.set(
      x + 0.006 * Math.sin(t * 0.7 + lily * 2.1),
      y + 0.008 * Math.sin(t * 0.9 + lily * 1.3),
      z + 0.006 * Math.cos(t * 0.6 + lily * 1.7),
    );
    const [flower, halo] = group.children;
    flower.material = slot < read ? materials.read : materials.message;
    halo.visible = slot >= read;
  });
}

function Flowers({ plot, material }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    plot.matrices.forEach((matrix, i) => ref.current.setMatrixAt(i, matrix));
    plot.colors.forEach((color, i) => ref.current.setColorAt(i, color));
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor.needsUpdate = true;
    material.needsUpdate = true;
  }, [plot, material]);
  return (
    <instancedMesh
      ref={ref}
      args={[plot.geometry, material, plot.matrices.length]}
      frustumCulled={false}
    />
  );
}

function Heart({ heart, materials, glows, spots, groupRef, bodyRef, adriftRef, lilyRefs }) {
  return (
    <group ref={groupRef}>
      <group ref={bodyRef}>
        <mesh geometry={heart.skin} material={materials.skin} frustumCulled={false} />
        <mesh geometry={heart.veins} material={materials.veins} frustumCulled={false} />
        <Flowers plot={heart.lilies} material={materials.lilies} />
      </group>
      <group ref={adriftRef}>
        <Flowers plot={heart.adrift} material={materials.adrift} />
        <MessageLilies
          spots={spots}
          geometry={heart.messageLily}
          material={materials.message}
          glow={glows.message}
          lilyRefs={lilyRefs}
        />
      </group>
      <Flowers plot={heart.crown} material={materials.crown} />
      <Flowers plot={heart.stems} material={materials.crown} />
      <sprite material={glows.crown} position={[0, 1.78, 0]} scale={[2.5, 1.9, 1]} />
    </group>
  );
}

const useHeartRefs = () => ({
  groupRef: useRef(null),
  bodyRef: useRef(null),
  adriftRef: useRef(null),
  lilyRefs: useRef([]),
});

function applyHeart(refs, materials, { scale, y, yaw, wave, level, inside, grow, pulse }) {
  refs.groupRef.current.scale.setScalar(scale);
  refs.groupRef.current.position.y = y;
  refs.groupRef.current.rotation.y = yaw;
  refs.bodyRef.current.visible = (level > 0 || inside > 0) && wave < 2.4;
  refs.adriftRef.current.visible = grow > 0;
  Object.entries(materials).forEach(([name, { uniforms }]) => {
    uniforms.uWave.value = wave;
    uniforms.uPulse.value = pulse;
    uniforms.uInside.value = inside;
    uniforms.uLevel.value = ['crown', 'adrift', 'read', 'message'].includes(name) ? 1 : level;
  });
  materials.adrift.uniforms.uGrow.value = grow;
  materials.read.uniforms.uGrow.value = grow;
  materials.message.uniforms.uGrow.value = grow;
}

const projected = new THREE.Vector3();
const DARK = 2.3;
const PACE = 0.6; // 1 is the speed of the reference video
const HOLD_AT = 9.5; // the heart faces us here until we are invited in
const TURN = Math.PI * 2;

const FALLEN = 4.6; // by now the heart we fell out of is out of sight
const stops = messageStops(messages.length);

function World({
  reducedMotion,
  quality,
  inside,
  progress,
  onInside,
  onLoop,
  spotRefs,
  setDpr,
  onReady,
  pointerRef,
  dragRef,
}) {
  const { slots, read, phase } = progress;
  const places = useRef([]);
  const heart = useMemo(() => buildHeart(quality), [quality]);
  const currentMaterials = useMemo(createHeartMaterials, []);
  const otherMaterials = useMemo(createHeartMaterials, []);
  const backdrop = useMemo(createBackdropMaterial, []);
  const glows = useMemo(() => {
    const map = createGlowTexture();
    return { crown: createGlowMaterial(map, '#1c48ff'), message: createGlowMaterial(map, '#ff6a3c') };
  }, []);
  const current = useHeartRefs();
  const other = useHeartRefs();

  const { size, camera, gl, scene } = useThree();
  const aspect = size.width / size.height;
  const front = frontDistance(aspect);
  const spots = useMemo(
    () => messageSpots(stops, aspect),
    [aspect],
  );

  useLayoutEffect(() => {
    backdrop.uniforms.uAspect.value = aspect;
  }, [aspect, backdrop]);

  useEffect(() => {
    gl.setClearColor('#020102', 1);
    // prepare every shader now, so nothing stutters the first time it appears
    gl.compile(scene, camera);
    const id = requestAnimationFrame(() => onReady?.());
    return () => cancelAnimationFrame(id);
  }, [gl, scene, camera, onReady]);

  // the reference video's clock; open on the blue flower alone in the dark
  const clockRef = useRef({ q: FALLEN, speed: 1, wrapped: false });
  const loadRef = useRef({ time: 0, frames: 0 });
  const lookRef = useRef({ x: 0, y: 0 });
  const swayRef = useRef({ yaw: 0, pitch: 0 });

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    // smoothness first: give up a little resolution whenever the frame rate slips below 60
    const load = loadRef.current;
    if (t > 2 && delta < 0.25) {
      load.time += delta;
      load.frames += 1;
    }
    if (load.time > 1.5) {
      if (load.frames / load.time < 57) setDpr((value) => Math.max(1, value - 0.25));
      load.time = 0;
      load.frames = 0;
    }

    const clock = clockRef.current;
    const stop = phase === 'skipped' ? undefined : stops[read]; // none left once every message is read
    if (reducedMotion) {
      const v = inside && stop ? stop.v : HOLD_AT;
      clock.q = v < LOOP_END ? v : v - LOOP_SECONDS;
    } else {
      // ease to a halt facing the heart, then at each message lily until it is read
      const v = clock.q < FALLEN ? clock.q + LOOP_SECONDS : clock.q;
      const halt = phase === 'front' ? HOLD_AT : stop?.v;
      const goal = halt ? clamp((halt - v) / 0.4, 0, 1) : 1;
      clock.speed = goal < clock.speed ? goal : clock.speed + (goal - clock.speed) * (1 - Math.exp(-dt * 2.5));
      clock.q += dt * PACE * clock.speed;
      if (clock.q >= LOOP_END) {
        clock.q -= LOOP_SECONDS;
        clock.wrapped = true;
      }
      if (stop && !inside && Math.abs(stop.v - v) < 0.015) onInside(true);
      if (clock.wrapped && clock.q >= FALLEN) {
        clock.wrapped = false;
        dragRef.current = { yaw: 0, pitch: 0 };
        onLoop();
      }
    }
    const q = clock.q;

    const pulse = beatAt(t) * (reducedMotion ? 0.3 : 1);

    // dragging and the pointer steer only while the heart is in front of us
    const steer = ramp(6, 7, q) * (1 - ramp(9.8, 11, q));
    const follow = 1 - Math.exp(-dt * 4.4);
    const sway = swayRef.current;
    if (phase === 'falling') {
      // forget whole turns, so the view does not unwind them on the way in
      const turns = Math.round(dragRef.current.yaw / TURN) * TURN;
      dragRef.current.yaw -= turns;
      sway.yaw -= turns;
    }
    sway.yaw += (dragRef.current.yaw + pointerRef.current.x * 0.15 - sway.yaw) * follow;
    sway.pitch += (dragRef.current.pitch + pointerRef.current.y * 0.06 - sway.pitch) * follow;
    const pose = cameraAt(q, front, -sway.yaw * steer, sway.pitch * steer);
    camera.position.set(...pose.position);
    camera.up.set(...pose.up);
    camera.lookAt(...pose.target);
    // among the lilies, the view leans gently towards the pointer
    const look = lookRef.current;
    const among = q > 12 || q < 3.6 ? 1 : 0;
    look.x += (among * pointerRef.current.x - look.x) * follow * 0.5;
    look.y += (among * pointerRef.current.y - look.y) * follow * 0.5;
    camera.rotateY(-look.x * 0.07);
    camera.rotateX(look.y * 0.05);

    applyHeart(current, currentMaterials, {
      scale: 1 + 0.018 * pulse * steer,
      y: 0,
      yaw: 0,
      // the light runs down the heart in just over a second
      wave: THREE.MathUtils.lerp(DARK, -1.9, Math.min(1, Math.max(0, (q - 6) / 1.4))),
      level: q > 4.3 ? 1 - 0.62 * ramp(11.4, 12, q) : 0,
      inside: ramp(11.3, 11.9, q),
      grow: q > 10 ? 1 : 0,
      pulse,
    });
    const fallenOutOf = q < 8;
    applyHeart(
      other,
      otherMaterials,
      fallenOutOf
        ? {
            scale: SHRINK,
            y: -INNER_Y * SHRINK,
            yaw: -INNER_YAW,
            wave: -3,
            level: 0.38 * (1 - ramp(3.6, 4.4, q)),
            inside: 1 - ramp(3.9, 4.5, q),
            grow: 1 - ramp(4.15, 4.6, q),
            pulse,
          }
        : {
            scale: 1 / SHRINK,
            y: INNER_Y,
            yaw: INNER_YAW,
            wave: DARK,
            level: 0,
            inside: 0,
            grow: 0,
            pulse,
          },
    );
    other.groupRef.current.visible = q < 4.6 || q > 10;

    backdrop.uniforms.uWarm.value = ramp(6.2, 7.3, q) * (1 - 0.7 * ramp(11, 12, q));
    backdrop.uniforms.uInside.value = q > 8 ? ramp(11.3, 11.9, q) : 1 - ramp(3.9, 4.6, q);

    // the crown's halo steps aside as we look down through it
    glows.crown.opacity = 0.6 * (1 - ramp(10.2, 10.9, q)) * (0.9 + 0.25 * pulse);
    // many halos on a narrow screen add up to a blur, so each one dims
    const crowd = Math.max(1, (slots.length - read) / (20 * Math.min(aspect, 1)));
    glows.message.opacity = ((0.5 + 0.14 * Math.sin(t * 2.2)) / crowd) * (q > 8 ? 1 : 1 - ramp(4.15, 4.5, q));

    slots.forEach((lily, slot) => {
      const place = new THREE.Vector3(...spots[slot].position);
      places.current[lily] = places.current[lily]?.lerp(place, 1 - Math.exp(-dt * 1.8)) ?? place;
    });
    applyLilies(current.lilyRefs, places.current, currentMaterials, slots, read, t);
    applyLilies(other.lilyRefs, places.current, otherMaterials, slots, read, t);
    if (inside) {
      camera.updateMatrixWorld();
      const around = fallenOutOf ? other : current;
      slots.slice(read).forEach((lily) => {
        const button = spotRefs.current[lily];
        const group = around.lilyRefs.current[lily];
        if (!button || !group) return;
        group.getWorldPosition(projected);
        const distance = projected.distanceTo(camera.position) / around.groupRef.current.scale.x;
        projected.project(camera);
        const x = ((projected.x + 1) / 2) * size.width;
        const y = ((1 - projected.y) / 2) * size.height;
        // as big as the lily looks, but never too small for a finger
        const across = Math.max(40, (2 * spots[lily].size * size.height) / distance);
        button.style.width = `${across}px`;
        button.style.height = `${across}px`;
        button.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      });
    }
  });

  return (
    <>
      <Backdrop material={backdrop} />
      <Dust position={[0, 0.4, 0]} />
      <Heart heart={heart} materials={currentMaterials} glows={glows} spots={spots} {...current} />
      <Heart heart={heart} materials={otherMaterials} glows={glows} spots={spots} {...other} />
    </>
  );
}

/* ------------------------------------------------------------------ *
 *  React wrapper — pointer choreography around the canvas
 * ------------------------------------------------------------------ */

export default function HeartScene({
  reducedMotion = false,
  inside,
  progress,
  onInside,
  onLoop,
  onDoubleTap,
  spotRefs,
  onReady,
}) {
  const containerRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef({ yaw: 0, pitch: 0 });
  const gestureRef = useRef({
    id: null,
    startX: 0,
    startY: 0,
    baseYaw: 0,
    basePitch: 0,
  });
  const lastTapRef = useRef({ at: -1000, x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const quality = useMemo(() => detectQuality(), []);
  const [dpr, setDpr] = useState(() => clamp(window.devicePixelRatio, 1.5, 2));

  const handlePointerMove = useCallback((event) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      pointerRef.current.x = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      pointerRef.current.y = clamp(-(((event.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
    }

    const gesture = gestureRef.current;
    if (gesture.id !== null && gesture.id === event.pointerId) {
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      // let you look down from above and up from below; pitch clamped so you
      // can't roll completely upside down
      dragRef.current.yaw = gesture.baseYaw + dx * 0.0062;
      dragRef.current.pitch = clamp(gesture.basePitch + dy * 0.004, -1.3, 1.3);
    }
  }, []);

  const handlePointerDown = useCallback((event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    gestureRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseYaw: dragRef.current.yaw,
      basePitch: dragRef.current.pitch,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragging(true);
  }, []);

  const endGesture = (event) => {
    const gesture = gestureRef.current;
    if (gesture.id !== event.pointerId) return;
    gesture.id = null;
    setDragging(false);

    // counted by hand, because not every phone sends dblclick
    const { clientX: x, clientY: y, timeStamp: at } = event;
    const near = (a, b, reach) => Math.hypot(a - x, b - y) < reach;
    if (event.type !== 'pointerup' || !near(gesture.startX, gesture.startY, 10)) return;
    const last = lastTapRef.current;
    const double = at - last.at < 400 && near(last.x, last.y, 40);
    lastTapRef.current = { at: double ? -1000 : at, x, y };
    if (double) onDoubleTap();
  };

  const handlePointerLeave = useCallback(() => {
    if (gestureRef.current.id === null) {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
    }
  }, []);

  return (
    <div
      ref={containerRef}
      className={`stage${dragging ? ' is-dragging' : ''}`}
      role="img"
      aria-label="A three-dimensional anatomical heart made of thousands of red and violet spider lilies with a glowing blue crown. The camera falls into it and finds a smaller heart inside, without end."
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onPointerLeave={handlePointerLeave}
    >
      <Canvas
        dpr={dpr}
        gl={{
          antialias: true,
          alpha: false,
          stencil: false,
          powerPreference: 'high-performance',
        }}
        camera={{ fov: FOV, near: 0.02, far: 300 }}
      >
        <World
          reducedMotion={reducedMotion}
          quality={quality}
          inside={inside}
          progress={progress}
          onInside={onInside}
          onLoop={onLoop}
          spotRefs={spotRefs}
          setDpr={setDpr}
          onReady={onReady}
          pointerRef={pointerRef}
          dragRef={dragRef}
        />
      </Canvas>
    </div>
  );
}
