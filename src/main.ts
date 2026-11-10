import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { catalog } from './data/catalog';
import type { FloorNo } from './data/types';
import { createExhibits } from './exhibits/exhibits';
import { createInspect } from './inspect/inspect';
import { createControls } from './player/controls';
import './style.css';
import { renderCredits } from './ui/credits';
import { createHud, loadQuality } from './ui/hud';
import { createStart } from './ui/start';
import { createBuilding } from './world/building';
import { buildLayout } from './world/layout';
import { createLighting, type Quality } from './world/lighting';

const TEXTURE_SIZE: Record<Quality, number> = { low: 512, medium: 1024, high: 2048 };

const canvas = document.getElementById('view') as HTMLCanvasElement;
const params = new URLSearchParams(location.search);
const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<FloorNo, number>;
for (const info of catalog) counts[info.floor]++;

// 출처 화면은 WebGL 이 없어도 열 수 있다.
const creditsScreen = document.createElement('div');
creditsScreen.className = 'credits-screen';
creditsScreen.hidden = true;
const creditsClose = document.createElement('button');
creditsClose.type = 'button';
creditsClose.textContent = '닫기';
creditsScreen.append(creditsClose, renderCredits(catalog));
document.body.append(creditsScreen);
const openCredits = () => {
  creditsScreen.hidden = false;
  creditsScreen.scrollTop = 0;
  creditsClose.focus();
};
creditsClose.addEventListener('click', () => (creditsScreen.hidden = true));
window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && !creditsScreen.hidden) creditsScreen.hidden = true;
});

let renderer: THREE.WebGLRenderer | null = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  console.warn('WebGL 을 시작하지 못했습니다.', error);
}

if (!renderer) {
  createStart({ counts, webgl: false, onEnter: () => {}, onCredits: openCredits }).show();
} else {
  run(renderer);
}

function run(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 220);
  // 전시실 이름표가 한국어로 나오도록 번역된 전시실 이름으로 묶는다.
  const layout = buildLayout(catalog.map((info) => ({ id: info.id, floor: info.floor, room: info.roomKo })));
  scene.add(createBuilding(layout));
  const lighting = createLighting(scene, renderer);
  const controls = createControls(camera, canvas, layout);
  const exhibits = createExhibits(scene, layout, catalog);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.6, 0.9));
  composer.addPass(new OutputPass());

  let entered = false;
  let quality = loadQuality();
  const applyQuality = (next: Quality) => {
    quality = next;
    lighting.setQuality(next);
    exhibits.maxTextureSize = TEXTURE_SIZE[next];
    resize();
  };

  const inspect = createInspect(renderer, () => {
    controls.enabled = true;
    hud.setVisible(true);
    controls.lock();
    // 브라우저가 다시 잠그지 못했으면 멈춤 화면에서 이어 가게 한다.
    setTimeout(() => {
      if (!controls.locked && !inspect.isOpen) hud.setPaused(true);
    }, 400);
  });

  const hud = createHud({
    quality,
    onQuality: applyQuality,
    onResume: () => controls.lock(),
    onCredits: openCredits,
  });
  const start = createStart({
    counts,
    webgl: true,
    onEnter: () => {
      entered = true;
      controls.lock();
    },
    onCredits: openCredits,
  });

  controls.onLockChange((locked) => {
    if (locked) {
      start.hide();
      hud.setVisible(true);
      hud.setPaused(false);
    } else if (entered && !inspect.isOpen) {
      hud.setTarget(null);
      exhibits.highlight(null);
      hud.setPaused(true);
    }
  });

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    inspect.resize();
  }
  window.addEventListener('resize', resize);
  applyQuality(quality);

  const raycaster = new THREE.Raycaster();
  const center = new THREE.Vector2(0, 0);
  let targetId: string | null = null;

  const openInspect = (id: string) => {
    const info = catalog.find((one) => one.id === id);
    if (!info) return;
    controls.enabled = false;
    hud.setVisible(false);
    hud.setTarget(null);
    exhibits.highlight(null);
    targetId = null;
    inspect.open(info, exhibits.getObject(id));
    if (controls.locked) controls.unlock();
  };
  canvas.addEventListener('click', () => {
    if (controls.locked && !inspect.isOpen && targetId) openInspect(targetId);
  });

  // 확인용 주소: ?shot=x,y,z,yaw,pitch (시작 화면 없이 그 자리에서 보기), ?open=<id>, ?fps=1
  const shot = params.get('shot');
  if (shot) {
    const [x = 0, y = 0, z = 29, yaw = 0, pitch = 0] = shot.split(',').map(Number);
    controls.place(x, y, z, yaw, pitch);
    hud.setVisible(true);
  } else {
    start.show();
  }
  let pendingOpen = params.get('open');
  const showFps = params.has('fps');

  let last = performance.now();
  let floor: FloorNo | null = null;
  let frames = 0;
  let fpsTime = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (showFps) {
      frames++;
      fpsTime += dt;
      if (fpsTime >= 0.5) {
        hud.setFps(`${Math.round(frames / fpsTime)} fps, 모델 ${exhibits.loadedCount}개`);
        frames = fpsTime = 0;
      }
    }
    if (inspect.isOpen) {
      inspect.render();
      return;
    }
    controls.update(dt);
    if (controls.floor !== floor) {
      floor = controls.floor;
      lighting.setFloor(floor);
      hud.setFloor(floor);
    }
    exhibits.update(controls.position, dt);
    if (controls.locked || shot) {
      raycaster.setFromCamera(center, camera);
      const info = exhibits.pick(raycaster);
      if ((info?.id ?? null) !== targetId) {
        targetId = info?.id ?? null;
        exhibits.highlight(targetId);
        hud.setTarget(info ? info.titleKo : null);
      }
    }
    if (pendingOpen && exhibits.getObject(pendingOpen)) {
      openInspect(pendingOpen);
      pendingOpen = null;
      return;
    }
    if (lighting.bloom) composer.render();
    else renderer.render(scene, camera);
  });
}
