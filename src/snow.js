import * as THREE from 'three';

const TAU = Math.PI * 2;

const pointFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float soft = 1.0 - smoothstep(0.02, 0.5, d);
    float core = pow(soft, 2.4);
    float alpha = core * vAlpha;

    gl_FragColor = vec4(vColor * (0.85 + core * 0.35), alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const starVertex = /* glsl */ `
  uniform float uTime;
  uniform float uDPR;

  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float twinkle = 0.52 + 0.48 * sin(uTime * aSpeed + aPhase);
    vColor = aColor;
    vAlpha = 0.35 + 0.65 * twinkle;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uDPR * 460.0 / max(0.001, -mvPosition.z), 0.8, 7.0 * uDPR);
  }
`;

export function createStarfield({ count = 1600, pixelRatio = 1 } = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const color = new THREE.Color();

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const y = Math.random() * 2 - 1;
    const angle = Math.random() * TAU;
    const planar = Math.sqrt(1 - y * y);
    const radius = 90 + Math.random() * 42;

    positions[i3] = planar * Math.cos(angle) * radius;
    positions[i3 + 1] = y * radius;
    positions[i3 + 2] = planar * Math.sin(angle) * radius;

    const roll = Math.random();
    if (roll < 0.68) {
      color.setHSL(0.58, 0.18, 0.72 + Math.random() * 0.2, THREE.SRGBColorSpace);
    } else if (roll < 0.9) {
      color.setHSL(0.11, 0.38, 0.7 + Math.random() * 0.22, THREE.SRGBColorSpace);
    } else {
      color.setHSL(0.55, 0.55, 0.72 + Math.random() * 0.2, THREE.SRGBColorSpace);
    }

    const brightness = 0.55 + Math.random() * 1.1;
    colors[i3] = color.r * brightness;
    colors[i3 + 1] = color.g * brightness;
    colors[i3 + 2] = color.b * brightness;

    sizes[i] = Math.random() < 0.06 ? 0.9 + Math.random() * 0.7 : 0.22 + Math.random() * 0.55;
    phases[i] = Math.random() * TAU;
    speeds[i] = 0.25 + Math.random() * 1.2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uDPR: { value: pixelRatio },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: starVertex,
    fragmentShader: pointFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 0;
  points.rotation.z = 0.12;

  function update(elapsed) {
    uniforms.uTime.value = elapsed;
    points.rotation.y = elapsed * 0.006;
  }

  function setPixelRatio(value) {
    uniforms.uDPR.value = value;
  }

  return { points, update, setPixelRatio };
}

const snowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uDPR;
  uniform float uRange;

  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aOpacity;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float y = mod(position.y - uTime * aSpeed, uRange);
    float driftX = sin(uTime * 0.32 + aPhase + position.y * 0.15) * 0.85;
    float driftZ = cos(uTime * 0.25 + aPhase * 1.3) * 0.6;

    vec3 pos = vec3(position.x + driftX, y, position.z + driftZ);

    float edgeIn = smoothstep(0.0, 1.4, y);
    float edgeOut = 1.0 - smoothstep(uRange - 3.0, uRange, y);
    vAlpha = aOpacity * edgeIn * edgeOut;
    vColor = aColor;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uDPR * 520.0 / max(0.001, -mvPosition.z), 1.0, 8.0 * uDPR);
  }
`;

export function createSnow({ count = 1800, pixelRatio = 1, range = 28, area = 28 } = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const opacities = new Float32Array(count);
  const color = new THREE.Color();

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const angle = Math.random() * TAU;
    const radius = Math.sqrt(Math.random()) * area;
    const layer = Math.random();

    positions[i3] = Math.cos(angle) * radius;
    positions[i3 + 1] = Math.random() * range;
    positions[i3 + 2] = Math.sin(angle) * radius;

    if (Math.random() < 0.18) {
      color.setHSL(0.1, 0.35, 0.86, THREE.SRGBColorSpace);
    } else {
      color.setHSL(0.58, 0.2, 0.88 + Math.random() * 0.1, THREE.SRGBColorSpace);
    }
    colors[i3] = color.r;
    colors[i3 + 1] = color.g;
    colors[i3 + 2] = color.b;

    sizes[i] = 0.085 + layer * 0.16 + Math.random() * 0.05;
    speeds[i] = 0.55 + layer * 1.7 + Math.random() * 0.4;
    phases[i] = Math.random() * TAU;
    opacities[i] = 0.36 + Math.random() * 0.42;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1));

  const uniforms = {
    uTime: { value: 0 },
    uDPR: { value: pixelRatio },
    uRange: { value: range },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: snowVertex,
    fragmentShader: pointFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;

  function update(elapsed) {
    uniforms.uTime.value = elapsed;
  }

  function setPixelRatio(value) {
    uniforms.uDPR.value = value;
  }

  return { points, update, setPixelRatio };
}
