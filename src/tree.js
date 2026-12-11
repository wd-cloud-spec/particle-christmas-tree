import * as THREE from 'three';

const TAU = Math.PI * 2;

function randomUnitVector(target) {
  const y = Math.random() * 2 - 1;
  const angle = Math.random() * TAU;
  const radius = Math.sqrt(1 - y * y);
  return target.set(radius * Math.cos(angle), y, radius * Math.sin(angle));
}

function smoothstep01(value) {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uReveal;
  uniform float uDPR;
  uniform float uTreeHeight;

  attribute vec3 aStart;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aDelay;

  varying vec3 vColor;
  varying float vAlpha;

  vec3 bezier(vec3 a, vec3 b, vec3 c, float t) {
    float s = 1.0 - t;
    return s * s * a + 2.0 * s * t * b + t * t * c;
  }

  void main() {
    float span = max(1.0 - aDelay, 0.0001);
    float p = clamp((uProgress - aDelay) / span, 0.0, 1.0);
    p = p * p * (3.0 - 2.0 * p);

    vec3 mid = mix(aStart, position, 0.5) + vec3(0.0, 5.0, 0.0);
    vec3 pos = bezier(aStart, mid, position, p);

    float arrived = smoothstep(0.55, 1.0, p);
    float sway = arrived * (0.035 + 0.02 * sin(aPhase * 3.0));
    pos.x += sin(uTime * 0.55 + position.y * 0.9 + aPhase) * sway;
    pos.z += cos(uTime * 0.47 + position.y * 0.75 + aPhase) * sway;

    float yNorm = clamp(position.y / uTreeHeight, 0.0, 1.0);
    float reveal = smoothstep(0.0, 0.075, uReveal * 1.12 - yNorm);
    float settled = smoothstep(0.72, 1.0, p);
    float twinkle = 0.62 + 0.38 * sin(uTime * aSpeed + aPhase);

    vAlpha = twinkle * mix(1.0, reveal, settled) * mix(0.32, 1.0, p);
    vColor = aColor * (0.8 + 0.5 * twinkle);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uDPR * 480.0 / max(0.001, -mvPosition.z), 1.0, 30.0 * uDPR);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = pow(1.0 - smoothstep(0.0, 0.5, d), 2.1);
    float halo = pow(max(0.0, 1.0 - d * 1.9), 3.0);
    float alpha = (core * 0.92 + halo * 0.32) * vAlpha;

    vec3 color = vColor * (0.7 + core * 0.75);
    gl_FragColor = vec4(color, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTree({
  count = 16000,
  height = 12,
  radius = 4.2,
  pixelRatio = 1,
  reducedMotion = false,
} = {}) {
  const safeCount = Math.max(300, Math.floor(count));
  const positions = new Float32Array(safeCount * 3);
  const starts = new Float32Array(safeCount * 3);
  const colors = new Float32Array(safeCount * 3);
  const sizes = new Float32Array(safeCount);
  const phases = new Float32Array(safeCount);
  const speeds = new Float32Array(safeCount);
  const delays = new Float32Array(safeCount);

  const color = new THREE.Color();
  const direction = new THREE.Vector3();
  const gold = new THREE.Color('#ffd27a');
  const red = new THREE.Color('#e0524d');
  const ice = new THREE.Color('#fff0c7');
  const apexCount = Math.min(30, Math.floor(safeCount * 0.003));

  for (let i = 0; i < safeCount; i += 1) {
    const i3 = i * 3;
    const isApex = i >= safeCount - apexCount;
    const isGold = !isApex && Math.random() < 0.016;
    const isRed = !isApex && !isGold && Math.random() < 0.008;

    let y;
    let yNorm;
    let theta;
    let r;

    if (isApex) {
      yNorm = 1;
      y = height - Math.random() * 0.55;
      theta = Math.random() * TAU;
      r = Math.random() * 0.34;
    } else {
      // Uniform coverage of the cone's lateral surface: denser near the base.
      yNorm = 1 - Math.sqrt(1 - Math.random());
      y = height * yNorm + (Math.random() - 0.5) * 0.18;

      const arm = i % 5;
      theta =
        (arm * TAU) / 5 +
        yNorm * Math.PI * 14 +
        (Math.random() - 0.5) * 0.18 +
        (Math.random() - 0.5) * 0.08;

      const taper = 1 - yNorm;
      const branch = 0.86 + 0.14 * Math.sqrt(Math.random());
      r = Math.max(0, radius * taper * branch + (Math.random() - 0.5) * radius * 0.16);
    }

    positions[i3] = Math.cos(theta) * r;
    positions[i3 + 1] = y;
    positions[i3 + 2] = Math.sin(theta) * r;

    randomUnitVector(direction);
    const startRadius = 15 + Math.random() * 19;
    starts[i3] = direction.x * startRadius;
    starts[i3 + 1] = 6 + direction.y * startRadius * 0.72;
    starts[i3 + 2] = direction.z * startRadius;

    if (isApex) {
      color.copy(ice);
      sizes[i] = 0.18 + Math.random() * 0.18;
    } else if (isGold) {
      color.copy(gold);
      sizes[i] = 0.24 + Math.random() * 0.14;
    } else if (isRed) {
      color.copy(red);
      sizes[i] = 0.22 + Math.random() * 0.12;
    } else {
      const hue = 0.33 + (Math.random() - 0.5) * 0.022;
      const saturation = 0.64 + Math.random() * 0.26;
      const lightness = 0.19 + yNorm * 0.26 + Math.random() * 0.07;
      color.setHSL(hue, saturation, lightness, THREE.SRGBColorSpace);
      sizes[i] = 0.08 + Math.random() * 0.085;
    }

    const brightness = isApex || isGold || isRed ? 1.35 + Math.random() * 0.45 : 1.0 + Math.random() * 0.6;
    colors[i3] = color.r * brightness;
    colors[i3 + 1] = color.g * brightness;
    colors[i3 + 2] = color.b * brightness;

    phases[i] = Math.random() * TAU;
    speeds[i] = 0.55 + Math.random() * 2.6;
    delays[i] = yNorm * 0.45 + Math.random() * 0.05;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aStart', new THREE.BufferAttribute(starts, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height * 0.5, 0), 80);

  const uniforms = {
    uTime: { value: 0 },
    uProgress: { value: reducedMotion ? 1 : 0 },
    uReveal: { value: reducedMotion ? 1 : 0 },
    uDPR: { value: pixelRatio },
    uTreeHeight: { value: height },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 1;

  function update(elapsed) {
    uniforms.uTime.value = elapsed;

    if (reducedMotion) {
      uniforms.uProgress.value = 1;
      uniforms.uReveal.value = 1;
      return;
    }

    uniforms.uProgress.value = smoothstep01((elapsed - 0.5) / 4.2);
    uniforms.uReveal.value = Math.min(1, Math.max(0, (elapsed - 0.9) / 3.9));
  }

  function setPixelRatio(value) {
    uniforms.uDPR.value = value;
  }

  return { points, update, setPixelRatio };
}
