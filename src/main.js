import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTree } from './tree.js';
import { createSnow, createStarfield } from './snow.js';
import { createFox } from './fox.js';
import { Fireworks } from './fireworks.js';
import { ChristmasAudio } from './audio.js';

const canvas = document.querySelector('#scene');
const loader = document.querySelector('#loader');
const heroName = document.querySelector('#name');
const hint = document.querySelector('#hint');
const musicBtn = document.querySelector('#musicBtn');
const rotateBtn = document.querySelector('#rotateBtn');
const fallback = document.querySelector('#fallback');

const isMobile = window.matchMedia('(max-width: 760px)').matches;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const cores = navigator.hardwareConcurrency || 8;
const memory = navigator.deviceMemory || 8;
const isLowEnd = isMobile && (cores <= 4 || memory <= 4);

const quality = {
  tree: isLowEnd ? 3500 : isMobile ? 6000 : 22000,
  stars: isMobile ? 900 : 1600,
  snow: isLowEnd ? 500 : isMobile ? 900 : 1800,
  fireworks: isMobile ? 5 : 8,
  fireworkParticles: isMobile ? 120 : 220,
  bloomStrength: isMobile ? 0.6 : 0.88,
  bloomRadius: isMobile ? 0.45 : 0.6,
  bloomThreshold: isMobile ? 0.26 : 0.2,
  dpr: Math.min(window.devicePixelRatio || 1, isLowEnd ? 1.5 : isMobile ? 1.75 : 2),
};

const FIREWORK_CENTER = new THREE.Vector3(0, 6, 0);
const TREE_HEIGHT = 12;
const TREE_RADIUS = 4.2;

function showFallback() {
  document.body.classList.add('has-fallback');
  if (fallback) fallback.hidden = false;
}

function setPressed(button, pressed) {
  button.setAttribute('aria-pressed', String(pressed));
}

function boot() {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
  });

  renderer.setPixelRatio(quality.dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.debug.onShaderError = (gl, program) => {
    console.error('Shader program failed:', gl.getProgramInfoLog(program));
    showFallback();
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#010208');

  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.1,
    300,
  );
  camera.position.set(0, 6.5, 26.5);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 6, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 11;
  controls.maxDistance = 38;
  controls.minPolarAngle = Math.PI * 0.18;
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.autoRotate = !prefersReducedMotion;
  controls.autoRotateSpeed = 0.6;
  controls.update();

  // Deep winter-night gradient behind everything.
  const backdrop = new THREE.Mesh(
    new THREE.SphereGeometry(160, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uBottom: { value: new THREE.Color('#010208') },
        uTop: { value: new THREE.Color('#071528') },
        uGlow: { value: new THREE.Color('#0d2740') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vPos;
        uniform vec3 uBottom;
        uniform vec3 uTop;
        uniform vec3 uGlow;

        void main() {
          vec3 dir = normalize(vPos);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 color = mix(uBottom, uTop, smoothstep(0.32, 0.95, h));

          float halo = pow(max(0.0, dot(dir, normalize(vec3(0.0, 0.12, -1.0)))), 7.0);
          color += uGlow * halo * 0.6;

          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  backdrop.renderOrder = -100;
  scene.add(backdrop);

  const stars = createStarfield({ count: quality.stars, pixelRatio: quality.dpr });
  scene.add(stars.points);

  const tree = createTree({
    count: quality.tree,
    height: TREE_HEIGHT,
    radius: TREE_RADIUS,
    pixelRatio: quality.dpr,
    reducedMotion: prefersReducedMotion,
  });
  scene.add(tree.points);

  const snow = createSnow({
    count: quality.snow,
    pixelRatio: quality.dpr,
    range: 28,
    area: 28,
  });
  scene.add(snow.points);

  const fox = createFox({ reducedMotion: prefersReducedMotion });
  scene.add(fox.group);

  const fireworks = new Fireworks(scene, {
    bursts: quality.fireworks,
    particles: quality.fireworkParticles,
    pixelRatio: quality.dpr,
  });

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(quality.dpr);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    quality.bloomStrength,
    quality.bloomRadius,
    quality.bloomThreshold,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const fireworkPlane = new THREE.Plane();
  const planeNormal = new THREE.Vector3();
  const fireworkPoint = new THREE.Vector3();
  let pointerDown = null;

  function fireAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    camera.getWorldDirection(planeNormal);
    fireworkPlane.setFromNormalAndCoplanarPoint(planeNormal, FIREWORK_CENTER);

    const hit = raycaster.ray.intersectPlane(fireworkPlane, fireworkPoint);
    if (!hit) {
      fireworkPoint.set(0, 9, 0);
    }

    fireworkPoint.y = THREE.MathUtils.clamp(fireworkPoint.y, 2, 14);
    const horizontal = Math.hypot(fireworkPoint.x, fireworkPoint.z);
    if (horizontal > 14) {
      const scale = 14 / horizontal;
      fireworkPoint.x *= scale;
      fireworkPoint.z *= scale;
    }

    fireworks.fire(fireworkPoint);
  }

  renderer.domElement.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerDown = { x: event.clientX, y: event.clientY, time: performance.now() };
    hideHint();
  });

  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!pointerDown) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    const moved = dx * dx + dy * dy > 36;
    const held = performance.now() - pointerDown.time > 400;
    pointerDown = null;

    if (moved || held) return;
    fireAt(event.clientX, event.clientY);
  });

  renderer.domElement.addEventListener('pointercancel', () => {
    pointerDown = null;
  });

  window.addEventListener('pointerup', () => {
    pointerDown = null;
  });

  window.addEventListener('blur', () => {
    pointerDown = null;
  });

  document.querySelectorAll('.controls button').forEach((button) => {
    button.addEventListener('pointerdown', (event) => event.stopPropagation());
  });

  let hintHidden = false;
  function hideHint() {
    if (hintHidden) return;
    hintHidden = true;
    hint.classList.add('is-faded');
  }

  hint.textContent = isMobile
    ? '拖拽旋转 · 双指缩放 · 点击放烟花'
    : '拖拽旋转 · 滚轮缩放 · 点击放烟花';

  window.setTimeout(hideHint, isMobile ? 9000 : 11000);

  const name = new URLSearchParams(window.location.search).get('name');
  if (name) {
    const clean = name.trim().slice(0, 40);
    if (clean) heroName.textContent = `— ${clean} —`;
  }

  setPressed(rotateBtn, controls.autoRotate);
  rotateBtn.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    setPressed(rotateBtn, controls.autoRotate);
  });

  const audio = new ChristmasAudio();
  let audioBusy = false;
  let audioUnavailable = false;

  musicBtn.addEventListener('click', async () => {
    if (audioBusy || audioUnavailable) return;
    audioBusy = true;

    try {
      const playing = await audio.toggle();
      setPressed(musicBtn, playing);
      musicBtn.querySelector('.ctrl-label').textContent = playing ? '音乐中' : '音乐';
      musicBtn.setAttribute('aria-label', playing ? '关闭背景音乐' : '开启背景音乐');
      musicBtn.title = playing ? '关闭背景音乐' : '开启背景音乐';
    } catch (error) {
      console.error('Audio failed:', error);
      audioUnavailable = true;
      musicBtn.disabled = true;
      musicBtn.querySelector('.ctrl-label').textContent = '音乐不可用';
    } finally {
      audioBusy = false;
    }
  });

  function onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(
      window.devicePixelRatio || 1,
      isLowEnd ? 1.5 : isMobile ? 1.75 : 2,
    );

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    tree.setPixelRatio(dpr);
    stars.setPixelRatio(dpr);
    snow.setPixelRatio(dpr);
    fireworks.setPixelRatio(dpr);
  }

  window.addEventListener('resize', onResize, { passive: true });

  const startTime = performance.now();
  let previousTime = startTime;

  function animate(now) {
    const dt = Math.min((now - previousTime) / 1000, 0.1);
    const elapsed = (now - startTime) / 1000;
    previousTime = now;

    controls.update(dt);
    tree.update(elapsed);
    stars.update(elapsed);
    snow.update(elapsed);
    fox.update(dt, elapsed);
    fireworks.update(elapsed);
    composer.render();

    requestAnimationFrame(animate);
  }

  composer.render();
  requestAnimationFrame(animate);

  window.setTimeout(() => {
    if (loader) {
      loader.classList.add('is-hidden');
      window.setTimeout(() => loader.remove(), 1000);
    }
  }, 120);

  window.setTimeout(() => {
    document.body.classList.add('is-ready');
  }, prefersReducedMotion ? 300 : isMobile ? 2400 : 2800);
}

try {
  boot();
} catch (error) {
  console.error(error);
  showFallback();
}
