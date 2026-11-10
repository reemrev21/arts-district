import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { catalog } from './data/catalog';
import type { FloorNo } from './data/types';
import { TAP_DISTANCE, createExhibits } from './exhibits/exhibits';
import { createInspect } from './inspect/inspect';
import { createControls } from './player/controls';
import './style.css';
import { renderCredits } from './ui/credits';
import { createHud, floorFromKey, loadQuality } from './ui/hud';
import { createStart } from './ui/start';
import { PALETTES, applyPageTheme, loadTheme, saveTheme, type Theme } from './ui/theme';
import { createBuilding } from './world/building';
import { arrivalPoint, buildLayout, groundHeightAt } from './world/layout';
import { createLighting, type Quality } from './world/lighting';

const TEXTURE_SIZE: Record<Quality, number> = { low: 512, medium: 1024, high: 2048 };

applyPageTheme(loadTheme());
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
  if (event.code !== 'Escape' || creditsScreen.hidden) return;
  creditsScreen.hidden = true;
  event.preventDefault();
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
  const building = createBuilding(layout);
  scene.add(building);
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
  });

  const setMenu = (open: boolean) => {
    hud.setPaused(open);
    controls.enabled = !open;
  };

  // 층 선택: 그 층 남관 통로로 옮긴다.
  const goToFloor = (floor: FloorNo) => {
    const { position, yaw } = arrivalPoint(floor);
    controls.place(position[0], position[1], position[2], yaw);
    marker.visible = false;
    setMenu(false);
  };
  window.addEventListener('keydown', (event) => {
    if (!entered || inspect.isOpen || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      setMenu(controls.enabled);
      return;
    }
    const floor = floorFromKey(event.code);
    if (!floor || !controls.enabled) return;
    event.preventDefault();
    goToFloor(floor);
  });

  const hud = createHud({
    quality,
    onQuality: applyQuality,
    onResume: () => setMenu(false),
    onCredits: openCredits,
    onFloor: goToFloor,
    onMenu: () => setMenu(true),
    theme: loadTheme(),
    onTheme: (theme) => {
      saveTheme(theme);
      applyTheme(theme);
    },
  });
  const start = createStart({
    counts,
    webgl: true,
    onEnter: () => {
      entered = true;
      start.hide();
      hud.setVisible(true);
      hud.setHint(true);
      controls.enabled = true;
    },
    onCredits: openCredits,
  });
  controls.enabled = false;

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
  raycaster.far = 60;
  let targetId: string | null = null;

  // 걸어갈 자리 표시
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.26, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false }),
  );
  marker.visible = false;
  scene.add(marker);

  function applyTheme(theme: Theme) {
    applyPageTheme(theme);
    lighting.setTheme(theme);
    building.setTheme(theme);
    exhibits.setTheme(theme);
    inspect.setTheme(theme);
    hud.setTheme(theme);
    (marker.material as THREE.MeshBasicMaterial).color.set(PALETTES[theme].accent);
  }
  applyTheme(loadTheme());

  /** 화면의 한 점이 가리키는 것: 유물이거나, 건물의 한 지점 */
  const lookAt = (point: THREE.Vector2) => {
    raycaster.setFromCamera(point, camera);
    const wall = raycaster.intersectObject(building, true).find((hit) => {
      const material = (hit.object as THREE.Mesh).material as THREE.Material | THREE.Material[];
      return !(Array.isArray(material) ? material[0] : material)?.transparent;
    });
    const exhibit = exhibits.pickHit(raycaster, TAP_DISTANCE);
    if (exhibit && (!wall || wall.distance > exhibit.distance)) return { info: exhibit.info, wall: null };
    return { info: null, wall: wall ?? null };
  };

  const openInspect = (id: string) => {
    const info = catalog.find((one) => one.id === id);
    if (!info) return;
    controls.enabled = false;
    hud.setVisible(false);
    hud.setTarget(null);
    exhibits.highlight(null);
    marker.visible = false;
    targetId = null;
    inspect.open(info, exhibits.getObject(id));
  };
  controls.onTap((point) => {
    if (inspect.isOpen) return;
    const { info, wall } = lookAt(point);
    if (info) {
      hud.setHint(false);
      openInspect(info.id);
      return;
    }
    if (!wall) return;
    const feet = controls.position.y;
    const { x, y, z } = wall.point;
    // 다른 층(아트리움 너머로 보이는 바닥)은 걸어갈 수 없다.
    if (y < feet - 4.5 || y > feet + 7) return;
    const onFloor = Math.abs(groundHeightAt(x, z, y + 0.2) - y) < 0.35;
    marker.visible = onFloor;
    if (onFloor) marker.position.set(x, y + 0.03, z);
    hud.setHint(false);
    controls.walkTo(x, z);
  });

  // 확인용 주소: ?shot=x,y,z,yaw,pitch (시작 화면 없이 그 자리에서 보기), ?open=<id>, ?fps=1
  const shot = params.get('shot');
  if (shot) {
    const [x = 0, y = 0, z = 29, yaw = 0, pitch = 0] = shot.split(',').map(Number);
    controls.place(x, y, z, yaw, pitch);
    entered = true;
    hud.setVisible(true);
    controls.enabled = true;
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
    if (!controls.walkTarget) marker.visible = false;
    // 마우스가 가리키는 유물을 밝히고 이름을 보여 준다.
    const hover = controls.hover;
    const info = hover ? lookAt(hover).info : null;
    if ((info?.id ?? null) !== targetId) {
      targetId = info?.id ?? null;
      exhibits.highlight(targetId);
      hud.setTarget(info ? info.titleKo : null);
      canvas.classList.toggle('is-pointing', Boolean(info));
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
