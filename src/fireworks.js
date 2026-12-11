import * as THREE from 'three';

const TAU = Math.PI * 2;
const LIFE = 1.8;

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uBirth;
  uniform float uLife;
  uniform float uDPR;
  uniform float uGravity;
  uniform vec3 uOrigin;

  attribute vec3 aDir;
  attribute vec3 aColor;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aSeed;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float age = uTime - uBirth;
    float alive = step(0.0, age) * (1.0 - step(uLife, age));
    float lifeT = clamp(age / uLife, 0.0, 1.0);

    vec3 pos = uOrigin + aDir * aSpeed * age;
    pos.y -= 0.5 * uGravity * age * age;

    float flicker = 0.55 + 0.45 * sin(aSeed * 61.0 + age * 46.0);
    float fade = pow(1.0 - lifeT, 1.35) * flicker * alive;

    vAlpha = fade;
    vColor = aColor * (0.8 + (1.0 - lifeT) * 0.9);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uDPR * 240.0 / max(0.001, -mvPosition.z), 1.0, 14.0 * uDPR);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = pow(1.0 - smoothstep(0.0, 0.5, d), 2.4);
    float alpha = (core * 0.9 + pow(max(0.0, 1.0 - d * 2.0), 3.0) * 0.4) * vAlpha;

    gl_FragColor = vec4(vColor * (0.85 + core * 0.8), alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const PALETTE = ['#ffd27a', '#ff9a62', '#ff6d86', '#8ff0d4', '#9db8ff', '#f4dcff'];

function randomDirection(target) {
  const y = Math.random() * 2 - 1;
  const angle = Math.random() * TAU;
  const radius = Math.sqrt(1 - y * y);
  return target.set(radius * Math.cos(angle), y, radius * Math.sin(angle));
}

export class Fireworks {
  constructor(scene, { bursts = 8, particles = 140, pixelRatio = 1 } = {}) {
    this.scene = scene;
    this.time = 0;
    this.bursts = [];
    this.pixelRatio = pixelRatio;
    this.particles = particles;

    const palette = PALETTE.map((hex) => new THREE.Color(hex));
    const direction = new THREE.Vector3();
    const color = new THREE.Color();

    for (let b = 0; b < bursts; b += 1) {
      const positions = new Float32Array(particles * 3);
      const dirs = new Float32Array(particles * 3);
      const colors = new Float32Array(particles * 3);
      const speeds = new Float32Array(particles);
      const sizes = new Float32Array(particles);
      const seeds = new Float32Array(particles);

      for (let i = 0; i < particles; i += 1) {
        const i3 = i * 3;
        randomDirection(direction);
        dirs[i3] = direction.x;
        dirs[i3 + 1] = direction.y;
        dirs[i3 + 2] = direction.z;

        const slow = Math.random() < 0.12;
        speeds[i] = slow ? 0.4 + Math.random() * 1.3 : 3.0 + Math.pow(Math.random(), 0.65) * 5.6;
        sizes[i] = slow ? 1.1 + Math.random() * 1.2 : 0.42 + Math.random() * 0.9;
        seeds[i] = Math.random();

        color.copy(palette[Math.floor(Math.random() * palette.length)]);
        if (Math.random() < 0.16) color.setHSL(0.11, 0.35, 0.92, THREE.SRGBColorSpace);
        const brightness = 1.15 + Math.random() * 0.85;
        colors[i3] = color.r * brightness;
        colors[i3 + 1] = color.g * brightness;
        colors[i3 + 2] = color.b * brightness;
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
      geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
      geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

      const uniforms = {
        uTime: { value: 0 },
        uBirth: { value: -100 },
        uLife: { value: LIFE },
        uDPR: { value: pixelRatio },
        uGravity: { value: 3.6 },
        uOrigin: { value: new THREE.Vector3(0, 8, 0) },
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
      points.renderOrder = 3;
      scene.add(points);

      this.bursts.push({
        points,
        material,
        birth: -100,
        origin: uniforms.uOrigin.value,
      });
    }
  }

  fire(origin) {
    const now = this.time;
    let target = this.bursts.find((burst) => now - burst.birth > LIFE + 0.1);

    if (!target) {
      target = this.bursts.reduce((oldest, burst) => (burst.birth < oldest.birth ? burst : oldest));
    }

    target.birth = now;
    target.origin.copy(origin);
    target.material.uniforms.uBirth.value = now;
    target.material.uniforms.uOrigin.value.copy(origin);
  }

  update(elapsed) {
    this.time = elapsed;
    for (const burst of this.bursts) {
      burst.material.uniforms.uTime.value = elapsed;
    }
  }

  setPixelRatio(value) {
    this.pixelRatio = value;
    for (const burst of this.bursts) {
      burst.material.uniforms.uDPR.value = value;
    }
  }
}
