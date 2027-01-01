import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mulberry32 } from './heart';
import { createDustMaterial } from './materials';

/* Full-screen backdrop rendered as a clip-space quad behind everything. */
export function Backdrop({ material }) {
  return (
    <mesh frustumCulled={false} renderOrder={-1000} material={material}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

function buildDust(seed = 0xd057) {
  const random = mulberry32(seed);
  const r = (a = 0, b = 1) => a + (b - a) * random();
  const count = 150;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);

  const palette = ['#ff3b30', '#ff5a3c', '#5b6cff', '#7f9cff', '#dccdc6', '#a8b1cc'];

  for (let i = 0; i < count; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(r(0.08, 1)) * 5.5;
    positions[i * 3] = Math.cos(angle) * radius * 0.94;
    positions[i * 3 + 1] = r(-2.5, 2.5);
    positions[i * 3 + 2] = Math.sin(angle) * radius * 0.5 - r(0.4, 1.3);

    const c = new THREE.Color(palette[Math.floor(random() * palette.length)]);
    const big = random() < 0.1;
    c.multiplyScalar(big ? r(0.2, 0.36) : r(0.36, 0.88));
    colors.set([c.r, c.g, c.b], i * 3);
    sizes[i] = big ? r(1.0, 1.7) : r(0.28, 0.6);
    seeds[i] = random();
  }

  return { count, positions, colors, sizes, seeds };
}

/* Floating dust and bokeh motes around the sculpture. */
export function Dust({ position }) {
  const geometry = useMemo(() => {
    const data = buildDust();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(data.colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(data.sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(data.seeds, 1));
    return geo;
  }, []);

  const material = useMemo(() => createDustMaterial(), []);
  const pixelRatio = useThree((state) => state.viewport.dpr);

  useEffect(() => {
    material.uniforms.uPixelRatio.value = pixelRatio;
  }, [material, pixelRatio]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return <points geometry={geometry} material={material} position={position} scale={1.5} frustumCulled={false} />;
}
