import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  Flora — one shader for lilies, crown, veins and the skin beneath.
 *  `uWave` is a height: everything above it is lit, all below is dark.
 * ------------------------------------------------------------------ */

const floraVertex = /* glsl */ `
  attribute vec3 aMix;
  uniform float uGrow;
  uniform float uSelf;
  uniform float uInside;
  varying vec3 vColor;
  varying vec3 vMix;
  varying vec3 vNormalView;
  varying vec3 vFormView;
  varying vec3 vViewDir;
  varying float vHeight;

  void main() {
    #ifdef USE_INSTANCING
      mat4 im = instanceMatrix;
      vec3 form = mat3(im) * vec3(0.0, 0.0, 1.0);
    #else
      mat4 im = mat4(1.0);
      vec3 form = normal;
    #endif
    vColor = vec3(1.0);
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #endif
    #ifdef USE_COLOR
      vColor = color;
    #endif
    vec4 inHeart = im * vec4(position * uGrow, 1.0);
    vec4 mv = modelViewMatrix * inHeart;
    vNormalView = normalMatrix * mat3(im) * normal;
    vFormView = normalMatrix * form;
    vViewDir = -mv.xyz;
    vMix = aMix;
    vHeight = inHeart.y;
    gl_Position = projectionMatrix * mv;
    #ifdef USE_INSTANCING
      // flowers on the far side of the heart are hidden anyway: skip drawing them
      vec3 root = (modelViewMatrix * im * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      if (uSelf < 0.5 && uInside < 0.01 && dot(normalize(vFormView), normalize(root)) > 0.5) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    #endif
  }
`;

const floraFragment = /* glsl */ `
  uniform vec3 uTint;
  uniform vec3 uEdge;
  uniform float uSelf;
  uniform float uWave;
  uniform float uLevel;
  uniform float uInside;
  uniform float uPulse;
  varying vec3 vColor;
  varying vec3 vMix;
  varying vec3 vNormalView;
  varying vec3 vFormView;
  varying vec3 vViewDir;
  varying float vHeight;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(vec3(-0.5, 0.42, 0.76));
    float diffuse = abs(dot(N, L));
    float rim = pow(1.0 - abs(dot(N, V)), 2.0);
    // each flower is lit by where it grows on the heart
    float form = mix(pow(max(dot(normalize(vFormView), L), 0.0), 1.7), 0.75, uSelf);
    // a soft violet-red fill from the far side keeps the flank from going black
    form += 0.16 * max(dot(normalize(vFormView), normalize(vec3(0.9, 0.1, 0.35))), 0.0) * (1.0 - uSelf);
    // from inside, the walls are a dim red that sinks to black at the bottom
    form = mix(form, 0.45 * smoothstep(-1.1, 1.1, vHeight), uInside * (1.0 - uSelf));
    float lit = max(uSelf, smoothstep(-0.25, 0.25, vHeight - uWave));

    vec3 base = mix(vColor * uTint, vec3(1.0, 0.62, 0.22), vMix.z * 0.9);
    vec3 col = base * vMix.y * (0.04 + 1.05 * form) * (0.35 + 0.85 * diffuse + 0.4 * rim);
    col += uEdge * vMix.x * (0.35 + 0.65 * diffuse);
    col *= lit * (1.0 + 0.3 * uPulse);
    // the crown spills a little blue onto whatever is near it
    col += vec3(0.005, 0.012, 0.055) * smoothstep(0.7, 1.75, vHeight) * (0.3 + diffuse) * (1.0 - uSelf) * vMix.y;
    col *= uLevel;
    // wine-red air inside the heart, deepening towards the bottom
    vec3 air = vec3(0.1, 0.009, 0.019) * (0.45 + 0.55 * smoothstep(-1.0, 1.2, vHeight));
    col = mix(col, air + col * 0.5, uInside * (1.0 - uSelf));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createFloraMaterial({ tint = [1, 1, 1], edge = [0, 0, 0], self = 0, ...options } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: floraVertex,
    fragmentShader: floraFragment,
    uniforms: {
      uTint: { value: new THREE.Vector3(...tint) },
      uEdge: { value: new THREE.Vector3(...edge) },
      uSelf: { value: self },
      uWave: { value: -3 },
      uLevel: { value: 1 },
      uInside: { value: 0 },
      uPulse: { value: 0 },
      uGrow: { value: 1 },
    },
    side: THREE.DoubleSide,
    ...options,
  });
}

/* ------------------------------------------------------------------ *
 *  Backdrop — near black, blue in the dark, wine once the heart is lit
 * ------------------------------------------------------------------ */

export function createBackdropMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAspect;
      uniform float uWarm;
      uniform float uInside;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        vec3 col = vec3(0.0012, 0.0008, 0.002);
        col += vec3(0.034, 0.002, 0.009) * exp(-dot(p, p) * 5.0) * uWarm;
        col += vec3(0.05, 0.0045, 0.01) * uInside;
        p.y -= 0.22;
        col += vec3(0.002, 0.004, 0.022) * exp(-dot(p, p) * 9.0);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uAspect: { value: 1 },
      uWarm: { value: 1 },
      uInside: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
  });
}

/* ------------------------------------------------------------------ *
 *  Dust — slow drifting motes catching the light around the heart
 * ------------------------------------------------------------------ */

export function createDustMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aSeed;

      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec3 p = position;

        // slow upward drift with a seamless wrap
        p.y = mod(p.y + 2.5 + uTime * (0.014 + aSeed * 0.022), 5.0) - 2.5;
        p.x += sin(uTime * 0.11 + aSeed * 31.0) * 0.22;
        p.z += cos(uTime * 0.09 + aSeed * 17.0) * 0.16;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float twinkle = 0.72 + 0.28 * sin(uTime * (0.45 + aSeed * 1.1) + aSeed * 60.0);
        gl_PointSize = aSize * uPixelRatio * (25.0 / -mv.z) * (0.85 + 0.25 * twinkle);
        gl_Position = projectionMatrix * mv;

        vColor = aColor;
        vAlpha = twinkle;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        float halo = smoothstep(0.5, 0.02, d);
        float core = smoothstep(0.2, 0.0, d);
        vec3 col = vColor * (halo * 0.34 + core * 0.8) * vAlpha;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}
