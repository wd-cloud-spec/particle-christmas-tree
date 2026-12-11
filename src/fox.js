import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import foxUrl from './assets/fox.glb?url';

const FOX_POSITION = new THREE.Vector3(4.8, 0, 5.8);
const FOX_SCALE = 1.4;
const FOX_YAW = -0.5;

function createGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(
    size / 2, size / 2, 0,
    size / 2, size / 2, size / 2,
  );
  gradient.addColorStop(0, 'rgba(255, 214, 165, 0.22)');
  gradient.addColorStop(0.4, 'rgba(255, 190, 130, 0.08)');
  gradient.addColorStop(1, 'rgba(255, 170, 110, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addLights(group) {
  const hemisphere = new THREE.HemisphereLight('#b9d2ff', '#321d14', 0.5);
  group.add(hemisphere);

  const key = new THREE.DirectionalLight('#ffe0b6', 0.85);
  key.position.set(6, 8, 9);
  key.target.position.set(0, 1.1, 0);
  group.add(key, key.target);

  const rim = new THREE.DirectionalLight('#86b6ff', 0.65);
  rim.position.set(-7, 5, -6);
  rim.target.position.set(0, 1.2, 0);
  group.add(rim, rim.target);

  const fill = new THREE.PointLight('#ffb37c', 1.5, 8, 2);
  fill.position.set(0, 0.8, 3.4);
  group.add(fill);
}

export function createFox({ reducedMotion = false } = {}) {
  const group = new THREE.Group();
  group.position.copy(FOX_POSITION);
  group.rotation.y = FOX_YAW;

  addLights(group);

  // 雪地上的暖色反光，把悬空的小狐狸“钉”在地面附近
  const glowMaterial = new THREE.MeshBasicMaterial({
    map: createGlowTexture(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), glowMaterial);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.02;
  group.add(glow);

  let model = null;
  let reveal = 0;

  const loader = new GLTFLoader();
  loader.load(
    foxUrl,
    (gltf) => {
      model = gltf.scene;

      // 保证脚底贴地（导出的原点不一定在脚底）
      const box = new THREE.Box3().setFromObject(model);
      model.position.y -= box.min.y;

      group.add(model);
    },
    undefined,
    (error) => console.error('小狐狸模型加载失败:', error),
  );

  function update(dt, elapsed) {
    if (model && reveal < 1) {
      reveal = Math.min(1, reveal + dt / 0.9);
    }

    const ease = 1 - Math.pow(1 - reveal, 3);
    const bob = model && !reducedMotion ? Math.sin(elapsed * 1.4) * 0.05 * ease : 0;

    group.scale.setScalar(FOX_SCALE * (0.88 + 0.12 * ease));
    group.position.y = FOX_POSITION.y + bob + (1 - ease) * 0.25;
    glowMaterial.opacity = ease * 0.85;

    if (model && !reducedMotion) {
      group.rotation.y = FOX_YAW + Math.sin(elapsed * 0.7) * 0.03;
    }
  }

  return { group, update };
}
