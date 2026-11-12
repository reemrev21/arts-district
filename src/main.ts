// 박물관 지구: 거리를 걷다가 박물관에 들어가고, 층을 오르내리며 유물을 살펴본다.
// 거리와 박물관 실내는 따로 만든다. 실내는 들어간 박물관 하나만 올리고, 나오면 치운다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import script from '../data/docent.ko.json';
import { createAudio } from './audio/audio';
import { catalog } from './data/catalog';
import { MUSEUMS, assignArtifacts, museumById, museumOf, type MuseumDef, type MuseumId } from './data/museums';
import { createDocent } from './docent/controller';
import './docent/docent.css';
import type { DocentScript } from './docent/script';
import type { ModelBounds } from './docent/view';
import { TAP_DISTANCE, createExhibits } from './exhibits/exhibits';
import { createInspect } from './inspect/inspect';
import { createControls } from './player/controls';
import { standAt } from './player/stepPlayer';
import './style.css';
import { createFloorMap } from './ui/floorMap';
import { createHud, floorFromKey } from './ui/hud';
import { createMenu, type GuideRoom, type MapData, type MenuTab } from './ui/menu';
import { createMapNudge } from './ui/mapNudge';
import { createMinimap } from './ui/minimap';
import { DEFAULT_VOLUME, loadSettings, loadSound, saveSettings, saveSound, type Settings } from './ui/settings';
import { createStart } from './ui/start';
import { PALETTES, applyPageTheme, loadTheme, saveTheme, type Theme } from './ui/theme';
import { buildDistrict, districtEnvironment } from './world/district';
import { BOUNDS, PLAZA, POOL, ROAD, SITES, arrival, buildDistrictPlan, doorOf } from './world/districtPlan';
import { buildInterior, interiorEnvironment, type InteriorView } from './world/interior';
import { loadInteriorKit } from './world/interiorKit';
import { loadStreetKit } from './world/streetKit';
import { setAssetQuality } from './world/kit';
import { loadSky, pickEnvironment, type Sky } from './world/sky';
import { createLighting, type Quality } from './world/lighting';
import { FLOOR_H, buildInteriorPlan, floorAt, roomAt, type InteriorPlan, type PlanRoom } from './world/plan';
import { placePoint, placeRect, yawToward, type Interactable, type Rect, type Walkable } from './world/types';

const TEXTURE_SIZE: Record<Quality, number> = { low: 512, medium: 1024, high: 2048 };
const SPOTS: Record<Quality, number> = { low: 0, medium: 2, high: 4 };
/** 이 거리 안의 유물은 조준하지 않아도 살펴볼 수 있다 */
const NEAR_EXHIBIT = 3.2;
const STRIDE = 1.5;

applyPageTheme(loadTheme());
const canvas = document.getElementById('view') as HTMLCanvasElement;
const params = new URLSearchParams(location.search);
const counts = Object.fromEntries(MUSEUMS.map((museum) => [museum.id, 0])) as Record<MuseumId, number>;
for (const info of catalog) counts[museumOf(info.floor).id]++;

let renderer: THREE.WebGLRenderer | null = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  console.warn('WebGL 을 시작하지 못했습니다.', error);
}

/** 3D 화면을 쓸 수 없을 때: 빈 화면 대신 안내를 보여 준다 */
const showUnsupported = () => {
  canvas.hidden = true;
  createStart({ counts, webgl: false, onEnter: () => {} }).show();
};
if (!renderer) {
  showUnsupported();
} else {
  try {
    run(renderer);
  } catch (error) {
    // 거리를 만들다 실패하면(오래된 브라우저, 그래픽 기능 부족) 검은 화면으로 남지 않게 한다.
    console.error('거리를 만들지 못했습니다.', error);
    renderer.setAnimationLoop(null);
    for (const node of [...document.body.children]) if (node !== canvas && node.tagName !== 'SCRIPT') node.remove();
    showUnsupported();
  }
}
// index.html 의 시작 확인 스크립트에게 화면이 떴음을 알린다.
(window as { __museumBooted?: boolean }).__museumBooted = true;
document.getElementById('boot-note')?.remove();

/** 들어가 있는 박물관 */
interface Inside {
  museum: MuseumDef;
  plan: InteriorPlan;
  view: InteriorView;
  rooms: GuideRoom[];
}

function run(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  // 거리 끝의 건물과 하늘까지 보이도록 멀리 그린다.
  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 900);
  const lighting = createLighting(scene, renderer);
  // 유리와 금속에 비칠 주변 (코드로 만든 방 하나를 흐리게 구운 것)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = roomEnv;
  pmrem.dispose();
  // 거리에서는 Blender 스크립트로 만든 하늘을 비춘다 (받아지면 바꾼다).
  let sky: Sky | null = null;
  renderer.info.autoReset = false;
  const controls = createControls(camera, canvas);
  const exhibits = createExhibits(scene, catalog);
  exhibits.uploadTexture = (texture) => renderer.initTexture(texture);
  const audio = createAudio();
  const assignItems = catalog.map((info) => ({ id: info.id, floor: info.floor, room: info.room, title: info.title }));

  const districtPlan = buildDistrictPlan();
  const district = buildDistrict(districtPlan);
  scene.add(district.group);
  controls.setWorld(districtPlan.walkable);
  controls.place(...districtPlan.spawn.position, districtPlan.spawn.yaw);

  let theme = loadTheme();
  let settings = loadSettings();
  /** 상단 소리 버튼: 끄면 음량 설정은 그대로 두고 소리만 멈춘다 */
  let soundOn = loadSound();
  let inside: Inside | null = null;
  let entered = false;
  /** 장소를 옮기는 중 (문이 열리고 화면이 덮였다 걷히는 동안) */
  let busy = false;
  let floor = 0;
  let room: PlanRoom | null = null;

  // 반정밀 실수 버퍼에 그릴 수 없는 그래픽 장치에서는 8비트 버퍼로 그린다 (그러지 않으면 거리가 검게 나온다).
  const floatTarget = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const target = new THREE.WebGLRenderTarget(1, 1, { type: floatTarget ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 });
  gtao.blendIntensity = 0.85;
  composer.addPass(gtao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.6, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const world = (): Walkable => (inside ? inside.plan.walkable : districtPlan.walkable);
  const worldGroup = (): THREE.Object3D => (inside ? inside.view.group : district.group);
  const interactables = (): Interactable[] => (inside ? inside.plan.interactables : districtPlan.interactables);
  const environment = () => (inside ? interiorEnvironment(inside.museum.id, theme) : districtEnvironment(theme));

  // ── 한 프레임씩 진행하는 움직임 (문 열림, 걸어 들어가기) ─────────────────────
  const tweens: { time: number; duration: number; step: (k: number) => void; done: () => void }[] = [];
  const tween = (seconds: number, step: (k: number) => void) =>
    new Promise<void>((done) => {
      tweens.push({ time: 0, duration: seconds, step, done });
    });
  const ease = (k: number) => k * k * (3 - 2 * k);

  // ── 화면 ────────────────────────────────────────────────────────────────────
  const changeTheme = (next: Theme) => {
    saveTheme(next);
    applyTheme(next);
  };
  /** 조작을 받아도 되는지: 옮기는 중이거나 메뉴·살펴보기·도슨트 처음 안내가 떠 있으면 막는다 */
  const free = () => !busy && !menu.isOpen && !inspect.isOpen && !docent.inviteOpen;
  const inspect = createInspect(
    renderer,
    () => {
      controls.enabled = free();
      hud.setVisible(true);
      docent.refresh();
    },
    changeTheme,
  );

  const showPlace = () => {
    // 같은 자리에서 거리에서는 지구 지도를, 박물관 안에서는 지금 층의 평면도를 보여 준다.
    minimap.setVisible(!inside);
    floorMap.setPlan(inside?.plan ?? null);
    if (inside) floorMap.update(controls.position.x, controls.position.z, controls.yaw, floor, room?.id ?? null);
    hud.setPlace(inside?.museum ?? null, floor);
    menu.setPlace(inside?.museum ?? null, floor, inside?.rooms ?? [], room?.id ?? null);
  };

  /** 실제로 소리가 나는지: 버튼이 꺼져 있거나 음량이 0 이면 꺼진 것으로 보인다 */
  const audible = () => soundOn && settings.volume > 0;
  const applyVolume = () => {
    audio.setVolume(soundOn ? settings.volume : 0);
    hud.setSound(audible());
    // 소리를 끄거나 음량을 0 으로 내리면 도슨트가 읽던 목소리도 멈춘다(그 문장 자막은 남은 시간만큼 둔다)
    docent.soundChanged();
  };
  const changeSound = (on: boolean) => {
    soundOn = on;
    saveSound(on);
    if (on && settings.volume === 0) {
      // 음량을 0 으로 내려 둔 채 켰으면 기본 크기로 되돌린다.
      menu.setVolume(DEFAULT_VOLUME);
      applySettings({ ...settings, volume: DEFAULT_VOLUME });
    } else applyVolume();
    if (on) audio.start();
  };

  const applySettings = (next: Settings) => {
    const qualityChanged = next.quality !== lighting.quality;
    // 꺼 둔 채 설정에서 음량을 올리면 소리를 듣겠다는 뜻이므로 다시 켠다.
    if (!soundOn && next.volume > 0 && next.volume !== settings.volume) {
      soundOn = true;
      saveSound(true);
    }
    settings = next;
    saveSettings(next);
    controls.sensitivity = next.sensitivity;
    controls.invertLook = next.invertLook;
    controls.autoRun = next.autoRun;
    controls.bob = next.bob;
    applyVolume();
    exhibits.maxTextureSize = TEXTURE_SIZE[next.quality];
    exhibits.spots = SPOTS[next.quality];
    if (qualityChanged) {
      lighting.setQuality(next.quality);
      setAssetQuality(next.quality);
      district.setQuality(next.quality);
      resize();
    }
  };

  const openMenu = (tab: MenuTab) => {
    docent.touched();
    if (!entered || busy || inspect.isOpen) return;
    controls.enabled = false;
    audio.setMuted(true);
    hud.setPrompt(null);
    menu.setPosition(...streetPosition());
    // 방은 걸어 다니는 동안 바뀌므로, 열 때 지금 있는 전시실을 다시 알려 준다.
    menu.setPlace(inside?.museum ?? null, floor, inside?.rooms ?? [], room?.id ?? null);
    menu.open(tab);
  };

  /** 지도에 찍을 자리: 실내에 있으면 그 박물관 문 앞 */
  const streetPosition = (): [number, number] => {
    if (!inside) return [controls.position.x, controls.position.z];
    const at = arrival(inside.museum.id).position;
    return [at[0], at[2]];
  };

  const siteRect = (id: MuseumId): Rect => {
    const site = SITES[id];
    const all = site.footprint.map((rect) => placeRect(site.placement, rect));
    return [Math.min(...all.map((r) => r[0])), Math.min(...all.map((r) => r[1])), Math.max(...all.map((r) => r[2])), Math.max(...all.map((r) => r[3]))];
  };
  const mapData: MapData = {
    bounds: BOUNDS,
    road: ROAD,
    plaza: PLAZA,
    pool: POOL,
    sites: MUSEUMS.map((museum) => {
      const { x, z } = SITES[museum.id].placement;
      return { id: museum.id, rect: siteRect(museum.id), round: museum.id === 'cosmos', door: [x, z] as [number, number] };
    }),
    lawns: districtPlan.lawns,
  };
  const minimap = createMinimap({
    map: mapData,
    onMuseum: (id) => {
      mapNudge.used();
      void travel(id);
    },
    onSpot: (x, z) => {
      mapNudge.used();
      void travelTo(x, z);
    },
    canStand: (x, z) => standAt(districtPlan.walkable, x, z) !== null,
  });
  // 지도나 바로가기를 쓰지 않고 거리를 계속 걷는 사람에게, 지도를 눌러 옮겨 갈 수 있다고 한 번 알린다.
  const mapNudge = createMapNudge(() => minimap.nudge());

  const floorMap = createFloorMap({
    onSpot: (x, z, roomId) => void goToSpot(x, z, roomId),
    onFloor: (index) => void goToFloor(index),
  });

  const hud = createHud({
    minimap: minimap.element,
    floorMap: floorMap.element,
    theme,
    onTheme: changeTheme,
    sound: audible(),
    onSound: changeSound,
    onMenu: () => openMenu('map'),
    onMap: () => openMenu('map'),
    onGuide: () => openMenu('guide'),
    onDocent: () => docent.press(),
    counts,
    onEnter: (id) => {
      mapNudge.used();
      void enterMuseum(id, false);
    },
    onTravel: (id) => {
      mapNudge.used();
      void travel(id);
    },
    onExit: () => void exitMuseum(),
    onInteract: () => interact(),
  });

  const menu = createMenu({
    map: mapData,
    counts,
    settings,
    onSettings: applySettings,
    onClose: () => {
      audio.setMuted(false);
      controls.enabled = free();
    },
    onTravel: (id) => {
      menu.close();
      mapNudge.used();
      void travel(id);
    },
    onEnter: (id) => {
      menu.close();
      mapNudge.used();
      void enterMuseum(id, false);
    },
    onFloor: (index) => {
      menu.close();
      void goToFloor(index);
    },
    onRoom: (roomId) => {
      menu.close();
      void goToRoom(roomId);
    },
    onExit: () => {
      menu.close();
      void exitMuseum();
    },
  });

  // 도슨트: 투어 로직은 src/docent 에 있고, 여기서는 이동·전환·살펴보기·소리와 잇기만 한다.
  /** 도슨트가 말하는 동안 "○○ 살펴보기" 안내와 조작 도움말을 숨긴다 */
  let quiet = false;
  /** 살펴보기에 열어 둔 유물 */
  let inspectedId: string | null = null;
  const look = new THREE.Euler(0, 0, 0, 'YXZ');
  const modelBox = new THREE.Box3();
  /** 불러온 유물 모델의 실제 경계(월드 좌표). 아직 없으면 null */
  const modelBounds = (id: string): ModelBounds | null => {
    const object = exhibits.getObject(id);
    if (!object || modelBox.setFromObject(object).isEmpty()) return null;
    const center = modelBox.getCenter(new THREE.Vector3()).toArray();
    return { center, size: modelBox.getSize(new THREE.Vector3()).toArray() };
  };
  const docent = createDocent(
    {
      museum: () => inside?.museum.id ?? null,
      roomId: () => room?.id ?? null,
      busy: () => busy,
      slotOf: (id) => exhibits.slotOf(id),
      slots: () => inside?.plan.slots ?? [],
      roomRect: (id) => inside?.plan.rooms.find((one) => one.id === id)?.rect ?? null,
      colliders: () => inside?.plan.colliders ?? [],
      bounds: modelBounds,
      info: (id) => catalog.find((one) => one.id === id) ?? null,
      camera: () => ({ fov: camera.fov, aspect: camera.aspect }),
      position: () => controls.position.clone(),
      yaw: () => controls.yaw,
      pitch: () => look.setFromQuaternion(camera.quaternion, 'YXZ').x,
      walkTo: (x, z) => controls.walkTo(x, z),
      walking: () => controls.walkTarget !== null,
      place: (x, y, z, yaw, pitch) => controls.place(x, y, z, yaw, pitch),
      jump: (spot) =>
        transit(() => {
          controls.place(spot.x, spot.y, spot.z, spot.yaw, spot.pitch);
          if (inside) floor = floorAt(inside.plan, spot.y);
        }, 320),
      tween: (seconds, step) => {
        let stopped = false;
        const guarded = (k: number) => !stopped && step(k);
        const done = tween(seconds, guarded);
        // 멈추면 다음 프레임에 목록에서 빠지고 done 도 끝난다(step 은 더 부르지 않는다)
        const stop = () => {
          stopped = true;
          const one = tweens.find((each) => each.step === guarded);
          if (one) one.time = one.duration;
        };
        return { done, stop };
      },
      openInspect: (id) => openInspect(id),
      inspecting: () => inspect.isOpen,
      inspected: () => (inspect.isOpen ? inspectedId : null),
      duck: (on) => audio.setDucked(on),
      audible: () => audible(),
      volume: () => settings.volume,
      reducedMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      setButton: (state) => hud.setDocent(state),
      setQuiet: (on) => {
        quiet = on;
        if (!on) return;
        hud.setHint(false);
        hud.setPrompt(null);
      },
      inviteClosed: () => (controls.enabled = free()),
    },
    script as DocentScript,
  );
  document.body.append(docent.root);
  /** 확인·촬영용 주소로 들어왔으면 처음 안내를 띄우지 않는다 */
  const invite = !['debug', 'shot', 'museum', 'floor', 'open', 'fps'].some((key) => params.has(key));

  const start = createStart({
    counts,
    webgl: true,
    onEnter: () => {
      entered = true;
      start.hide();
      hud.setVisible(true);
      hud.setHint(true);
      // 소리를 꺼 둔 사람에게는 권하지 않는다.
      if (audible()) hud.showSound();
      controls.enabled = true;
      audio.start();
    },
  });
  controls.enabled = false;
  canvas.addEventListener('pointerdown', () => audio.start());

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

  // 걸어갈 자리 표시
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.26, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false, fog: false }),
  );
  marker.visible = false;
  scene.add(marker);

  const applyEnvironment = () => {
    const env = environment();
    lighting.setEnvironment(env);
    scene.environment = pickEnvironment(sky, roomEnv, theme, env.indoor);
    // 하늘 환경은 방 환경보다 밝아 세기를 따로 둔다.
    scene.environmentIntensity = env.indoor ? 0.22 : sky ? (theme === 'dark' ? 0.55 : 0.5) : theme === 'dark' ? 0.14 : 0.4;
    exhibits.setTheme(theme, env.spot, env.spotLevel, env.poolLevel);
    hud.setTone(theme === 'dark' || inside?.museum.id === 'cosmos');
    lighting.follow(controls.position);
  };
  function applyTheme(next: Theme) {
    theme = next;
    applyPageTheme(next);
    district.setTheme(next);
    applyEnvironment();
    inspect.setTheme(next);
    hud.setTheme(next);
    (marker.material as THREE.MeshBasicMaterial).color.set(PALETTES[next].accent);
  }

  // ── 장소 옮기기 ─────────────────────────────────────────────────────────────
  const clearPointing = () => {
    marker.visible = false;
    targetId = null;
    exhibits.highlight(null);
    hud.setTarget(null);
    hud.setPrompt(null);
    canvas.classList.remove('is-pointing');
  };

  /** 화면을 덮은 동안 장소를 바꾼다 */
  const transit = async (change: () => void, ms = 420) => {
    busy = true;
    controls.enabled = false;
    clearPointing();
    await hud.fade(true, ms);
    change();
    showPlace();
    // 새 장소가 한 번 그려진 뒤에 걷는다.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await hud.fade(false, ms);
    busy = false;
    controls.enabled = free();
  };

  const unloadInterior = () => {
    if (!inside) return;
    scene.remove(inside.view.group);
    inside.view.dispose();
    exhibits.setPlan(null);
    inside = null;
    room = null;
    floor = 0;
  };
  const loadInterior = (museum: MuseumDef) => {
    unloadInterior();
    district.group.visible = false;
    const plan = buildInteriorPlan(museum, assignArtifacts(museum, assignItems));
    const view = buildInterior(plan, loadInteriorKit(), loadStreetKit);
    scene.add(view.group);
    const rooms = plan.rooms
      .filter((one) => one.kind !== 'core' && one.title)
      .map((one) => ({ id: one.id, floor: one.floor, title: one.title, subtitle: one.subtitle, count: one.artifactIds.length }));
    inside = { museum, plan, view, rooms };
    exhibits.setPlan(plan, view.style);
    controls.setWorld(plan.walkable);
    controls.place(...plan.spawn.position, plan.spawn.yaw);
    floor = plan.spawn.floor;
    room = null;
    audio.setPlace('indoor', museum.id);
    applyEnvironment();
    // 새로 올린 재질이 지금 품질(그림자)에 맞게 만들어지도록 한다.
    lighting.setQuality(settings.quality);
    setAssetQuality(settings.quality);
  };
  const showStreet = (id: MuseumId, facingDoor: boolean) => {
    unloadInterior();
    district.group.visible = true;
    controls.setWorld(districtPlan.walkable);
    if (facingDoor) {
      // 계단 아래에서 건물을 올려다보는 자리
      const site = SITES[id];
      const [x, z] = placePoint(site.placement, 0, site.podium.depth + site.podium.stairDepth + 5);
      controls.place(x, districtPlan.walkable.groundHeightAt(x, z, 4), z, yawToward(0, site.placement.flip ? 1 : -1), 0.08);
    } else {
      const at = arrival(id);
      controls.place(...at.position, at.yaw);
    }
    audio.setPlace('street');
    applyEnvironment();
  };

  /** 박물관에 들어간다. walk 면 문이 열리고 걸어 들어가는 모습을 보여 준다. */
  async function enterMuseum(id: MuseumId, walk: boolean) {
    const museum = museumById(id);
    if (!museum || busy || inside?.museum.id === id) return;
    docent.left();
    // 실내로 바뀐 뒤에는 걸어 들어가는 움직임이 더 끼어들지 않게 한다.
    let arrived = false;
    if (walk && !inside) {
      busy = true;
      controls.enabled = false;
      clearPointing();
      audio.door();
      const door = doorOf(id);
      const from = controls.position.clone();
      const fromYaw = controls.yaw;
      const toYaw = yawToward(...door.inward);
      // 가까운 쪽으로 돈다.
      const turn = Math.atan2(Math.sin(toYaw - fromYaw), Math.cos(toYaw - fromYaw));
      void tween(1.5, (k) => {
        if (!arrived) district.setDoor(id, ease(Math.min(1, k * 1.6)));
      });
      void tween(1.5, (k) => {
        if (arrived) return;
        const e = ease(k);
        const reach = 0.82; // 문턱 바로 앞까지
        controls.place(
          from.x + (door.position[0] - from.x) * e * reach,
          from.y + (door.position[1] - from.y) * e,
          from.z + (door.position[2] - from.z) * e * reach,
          fromYaw + turn * Math.min(1, e * 1.8),
        );
      });
      await new Promise((resolve) => window.setTimeout(resolve, 950));
    }
    await transit(() => {
      arrived = true;
      loadInterior(museum);
      district.setDoor(id, 0);
    }, 520);
    const first = roomAt(inside!.plan, controls.position.x, controls.position.z, controls.position.y);
    hud.showRoom(`${museum.no} ${museum.name}`, `${museum.title} · ${museum.theme}`);
    room = first;
    docent.entered({ invite });
    controls.enabled = free();
  }

  async function exitMuseum() {
    if (!inside || busy) return;
    docent.left();
    const id = inside.museum.id;
    audio.door();
    await transit(() => {
      showStreet(id, false);
      district.setDoor(id, 1);
    }, 520);
    void tween(1.4, (k) => district.setDoor(id, 1 - ease(k)));
  }

  /** 지도에서 고른 박물관 앞으로 간다 */
  async function travel(id: MuseumId) {
    if (busy) return;
    docent.left();
    await transit(() => showStreet(id, true));
  }

  /** 미니맵에서 고른 거리의 한 자리로 간다. 설 수 없는 자리면 가지 않는다. */
  async function travelTo(x: number, z: number) {
    if (busy || inside || !entered || !controls.enabled) return;
    const spot = standAt(districtPlan.walkable, x, z);
    if (!spot) return;
    const yaw = controls.yaw;
    await transit(() => controls.place(...spot, yaw), 260);
  }

  async function goToFloor(index: number) {
    docent.touched();
    if (!inside || busy) return;
    const stop = inside.plan.stops.find((one) => one.floor === index);
    if (!stop) return;
    await transit(() => {
      controls.place(...stop.position, stop.yaw);
      floor = index;
    }, 260);
  }

  /** 전시실 문 안쪽에 선다 */
  async function goToRoom(roomId: string) {
    docent.touched();
    if (!inside || busy) return;
    const { plan } = inside;
    const goal = plan.rooms.find((one) => one.id === roomId);
    if (!goal) return;
    const door = plan.doors.find((one) => one.rooms.includes(roomId));
    await transit(() => {
      floor = goal.floor;
      if (!door) {
        const cx = (goal.rect[0] + goal.rect[2]) / 2;
        const cz = (goal.rect[1] + goal.rect[3]) / 2;
        const stop = plan.stops.find((one) => one.floor === goal.floor);
        if (goal.kind === 'gallery' || !stop) controls.place(cx, goal.y, cz, 0);
        else controls.place(...stop.position, stop.yaw);
        return;
      }
      // 문에서 방 안쪽으로 한 걸음 들어가 방 안을 본다.
      const into = door.rooms[0] === roomId ? -1 : 1;
      const at = door.at + into * 1.4;
      if (door.line === 'z') controls.place(door.center, door.y, at, yawToward(0, into));
      else controls.place(at, door.y, door.center, yawToward(into, 0));
    }, 260);
  }

  /** 층 미니맵에서 고른 자리로 간다. 설 수 없는 자리(진열대 위 등)면 그 전시실 문 안쪽에 선다. */
  async function goToSpot(x: number, z: number, roomId: string) {
    docent.touched();
    if (!inside || busy || !entered || !controls.enabled) return;
    const level = floor * FLOOR_H;
    const spot = standAt(inside.plan.walkable, x, z, level);
    if (spot && Math.abs(spot[1] - level) < 0.01) {
      const yaw = controls.yaw;
      await transit(() => controls.place(...spot, yaw), 260);
      return;
    }
    // 계단 중간에는 세우지 않는다.
    if (inside.plan.rooms.find((one) => one.id === roomId)?.kind !== 'core') await goToRoom(roomId);
  }

  // ── 가리키기와 쓰기 ─────────────────────────────────────────────────────────
  const raycaster = new THREE.Raycaster();
  const center = new THREE.Vector2(0, 0);
  let targetId: string | null = null;
  /** E 키나 안내를 눌렀을 때 할 일 */
  let action: { kind: 'exhibit'; id: string } | { kind: 'thing'; thing: Interactable } | null = null;

  const opaque = (hit: THREE.Intersection) => {
    const material = (hit.object as THREE.Mesh).material as THREE.Material | THREE.Material[];
    return !(Array.isArray(material) ? material[0] : material)?.transparent;
  };
  /** 화면의 한 점이 가리키는 것: 유물이거나, 건물·거리의 한 지점 */
  const lookAt = (point: THREE.Vector2) => {
    raycaster.setFromCamera(point, camera);
    raycaster.far = inside ? 60 : 120;
    const wall = raycaster.intersectObject(worldGroup(), true).find(opaque) ?? null;
    const exhibit = inside ? exhibits.pickHit(raycaster, TAP_DISTANCE) : null;
    if (exhibit && (!wall || wall.distance > exhibit.distance)) return { info: exhibit.info, wall: null };
    return { info: null, wall };
  };

  const openInspect = (id: string) => {
    // 해설을 읽는 중이면 끊지 않고, 살펴보면서 이어 듣게 한다
    docent.moved();
    const info = catalog.find((one) => one.id === id);
    if (!info) return;
    inspectedId = id;
    controls.enabled = false;
    hud.setVisible(false);
    hud.setHint(false);
    clearPointing();
    inspect.open(info, exhibits.getObject(id));
    docent.refresh();
  };

  const use = (thing: Interactable) => {
    hud.setHint(false);
    if (thing.kind === 'enter' && thing.museum) void enterMuseum(thing.museum as MuseumId, true);
    else if (thing.kind === 'exit') void exitMuseum();
    else if (thing.kind === 'bench' && thing.seat) {
      docent.moved();
      controls.sit(thing.seat);
      marker.visible = false;
    } else if (thing.kind === 'elevator') openMenu('guide');
    else if (thing.kind === 'sign') openMenu(inside ? 'guide' : 'map');
  };
  function interact() {
    if (!entered || busy || !controls.enabled || !action) return;
    if (action.kind === 'exhibit') openInspect(action.id);
    else use(action.thing);
  }

  const flatDistance = (a: [number, number, number], x: number, z: number) => Math.hypot(a[0] - x, a[2] - z);
  /** 가까이 있어서 쓸 수 있는 것 가운데 가장 가까운 것 */
  const nearestThing = (): { thing: Interactable; distance: number } | null => {
    const { x, y, z } = controls.position;
    let best: { thing: Interactable; distance: number } | null = null;
    for (const thing of interactables()) {
      if (Math.abs(thing.position[1] - 1.5 - y) > 2.6) continue;
      if (thing.kind === 'bench' && controls.sitting) continue;
      const distance = flatDistance(thing.position, x, z);
      if (distance <= thing.radius && (!best || distance < best.distance)) best = { thing, distance };
    }
    return best;
  };

  const updateAction = (pointed: string | null) => {
    const thing = nearestThing();
    let exhibitId = pointed;
    if (inside && !exhibitId) {
      raycaster.setFromCamera(center, camera);
      exhibitId = exhibits.pick(raycaster)?.id ?? exhibits.nearest(controls.position, NEAR_EXHIBIT)?.id ?? null;
    }
    const slot = exhibitId ? exhibits.slotOf(exhibitId) : null;
    const exhibitDistance = slot ? flatDistance(slot.position, controls.position.x, controls.position.z) : Infinity;
    if (exhibitId && (pointed || !thing || exhibitDistance < thing.distance)) {
      const info = catalog.find((one) => one.id === exhibitId);
      action = { kind: 'exhibit', id: exhibitId };
      hud.setPrompt(info ? `${info.titleKo} 살펴보기` : '살펴보기');
    } else if (thing) {
      action = { kind: 'thing', thing: thing.thing };
      hud.setPrompt(thing.thing.label);
    } else {
      action = null;
      hud.setPrompt(null);
    }
  };

  controls.onUserInput(() => docent.moved());
  controls.onTap((point) => {
    if (inspect.isOpen || busy) return;
    // 걷기·앉기 목표를 정하기 전에 도슨트가 시킨 걷기를 먼저 지우게 한다.
    docent.moved();
    const { info, wall } = lookAt(point);
    if (info) {
      openInspect(info.id);
      return;
    }
    if (!wall) return;
    const feet = controls.position.y;
    const { x, y, z } = wall.point;
    // 누른 곳에 쓸 수 있는 것(문, 벤치, 안내판, 엘리베이터)이 있으면 쓴다. 멀면 그쪽으로 걸어간다.
    const thing = interactables().find((one) => flatDistance(one.position, x, z) < 1.3 && Math.abs(one.position[1] - 1.5 - feet) < 2.6);
    if (thing) {
      if (flatDistance(thing.position, controls.position.x, controls.position.z) <= thing.radius) {
        use(thing);
        return;
      }
      hud.setHint(false);
      controls.walkTo(thing.position[0], thing.position[2]);
      return;
    }
    // 다른 층(뚫린 자리 너머로 보이는 바닥)은 걸어갈 수 없다.
    if (y < feet - 3.5 || y > feet + 5) return;
    const onFloor = Math.abs(world().groundHeightAt(x, z, y + 0.2) - y) < 0.35;
    marker.visible = onFloor;
    if (onFloor) marker.position.set(x, y + 0.03, z);
    hud.setHint(false);
    controls.walkTo(x, z);
  });

  window.addEventListener('keydown', (event) => {
    if (!entered || inspect.isOpen || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    // 도슨트 처음 안내가 떠 있는 동안은 단축키를 받지 않는다(Esc 는 안내가 먼저 받아 닫는다).
    if (docent.inviteOpen) return;
    if (!menu.isOpen && docent.key(event.code, event.target)) {
      event.preventDefault();
      return;
    }
    if (event.code === 'Escape') {
      event.preventDefault();
      if (menu.isOpen) menu.close();
      else openMenu('map');
      return;
    }
    if (event.code === 'KeyM') {
      event.preventDefault();
      if (menu.isOpen) menu.close();
      else openMenu('map');
      return;
    }
    if (event.code === 'KeyG' && !(event.target as HTMLElement | null)?.closest?.('input, select, textarea')) {
      event.preventDefault();
      if (menu.isOpen) menu.close();
      else openMenu('guide');
      return;
    }
    if (menu.isOpen || busy || !controls.enabled) return;
    const typing = (event.target as HTMLElement | null)?.closest?.('input, select, textarea');
    if (typing) return;
    if (event.code === 'KeyE' || event.code === 'Enter') {
      if (!action) return;
      event.preventDefault();
      interact();
      return;
    }
    const index = inside ? floorFromKey(event.code, inside.plan.floors) : null;
    if (index === null) return;
    event.preventDefault();
    void goToFloor(index);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) docent.touched();
  });

  // ── 시작 ────────────────────────────────────────────────────────────────────
  lighting.setQuality(settings.quality);
  setAssetQuality(settings.quality);
  district.setQuality(settings.quality);
  loadSky(renderer, settings.quality).then(
    (loaded) => {
      sky = loaded;
      district.setSky(loaded.dome);
      applyEnvironment();
    },
    (error) => console.warn('하늘을 받지 못해 단순한 하늘로 보입니다.', error),
  );
  applySettings(settings);
  applyTheme(theme);
  resize();
  showPlace();

  // 확인용 주소: ?museum=<id>[&floor=n] (바로 그 박물관 안), ?shot=x,y,z,yaw,pitch (그 자리에서 보기),
  // ?open=<유물 id> (그 유물 살펴보기), ?fps=1
  let pendingOpen = params.get('open');
  const openInfo = pendingOpen ? catalog.find((one) => one.id === pendingOpen) : undefined;
  const debugMuseum = museumById(params.get('museum') ?? '') ?? (openInfo ? museumOf(openInfo.floor) : undefined);
  const shot = params.get('shot');
  if (debugMuseum || shot) {
    entered = true;
    hud.setVisible(true);
    controls.enabled = true;
    if (debugMuseum) {
      loadInterior(debugMuseum);
      const stop = inside!.plan.stops.find((one) => one.floor === Number(params.get('floor') ?? 1) - 1);
      if (stop && stop.floor > 0) {
        controls.place(...stop.position, stop.yaw);
        floor = stop.floor;
      }
      const slot = pendingOpen ? exhibits.slotOf(pendingOpen) : null;
      if (slot) {
        const [fx, fz] = slot.facing;
        controls.place(slot.position[0] + fx * 2.6, slot.position[1], slot.position[2] + fz * 2.6, yawToward(-fx, -fz));
        floor = floorAt(inside!.plan, slot.position[1]);
      }
      showPlace();
      docent.entered({ invite: false });
    }
    if (shot) {
      const [x = 0, y = 0, z = 0, yaw = 0, pitch = 0] = shot.split(',').map(Number);
      controls.place(x, y, z, yaw, pitch);
    }
  } else {
    start.show();
  }
  if (params.has('debug')) {
    // 자동 확인용: 주요 동선을 스크립트로 따라갈 수 있게 한다.
    Object.assign(window, {
      __museum: {
        enter: (id: MuseumId, walk = false) => enterMuseum(id, walk),
        exit: exitMuseum,
        travel,
        floor: goToFloor,
        room: goToRoom,
        open: openInspect,
        close: () => inspect.close(),
        menu: openMenu,
        interact,
        place: (x: number, y: number, z: number, yaw = 0, pitch = 0) => controls.place(x, y, z, yaw, pitch),
        docent: {
          start: () => docent.start(),
          press: () => docent.press(),
          next: () => docent.next(),
          prev: () => docent.prev(),
          end: () => docent.end(),
          state: () => docent.state,
          bounds: modelBounds,
        },
        state: () => ({
          museum: inside?.museum.id ?? null,
          floor,
          room: room?.id ?? null,
          busy,
          position: controls.position.toArray(),
          yaw: controls.yaw,
          loaded: exhibits.loadedCount,
          inspecting: inspect.isOpen,
          near: exhibits.nearest(controls.position, 40)?.id ?? null,
          action: action ? (action.kind === 'exhibit' ? action.id : action.thing.id) : null,
          rooms: inside?.rooms ?? [],
          slots: inside?.plan.slots.length ?? 0,
          warnings: inside?.plan.warnings ?? [],
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          effects: !effectsBroken,
        }),
      },
    });
  }
  const showFps = params.has('fps');

  // 후처리(블룸·AO)를 거친 그림이 실제로 화면에 찍혔는지 가끔 확인한다.
  // 일부 그래픽 장치에서는 후처리 결과가 통째로 비어(투명하게) 나와 거리가 보이지 않는다. 그러면 후처리 없이 그린다.
  const gl = renderer.getContext();
  const probe = new Uint8Array(4);
  const PROBE_AT: [number, number][] = [[0.5, 0.5], [0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]];
  /** 방금 그린 화면이 비어 있는지: 배경이 늘 불투명하므로, 제대로 그렸다면 완전히 빈 점이 없다 */
  const drewNothing = () => {
    if (gl.isContextLost()) return false;
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    for (const [u, v] of PROBE_AT) {
      gl.readPixels(Math.floor(width * u), Math.floor(height * v), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
      if (probe[0] || probe[1] || probe[2] || probe[3]) return false;
    }
    return true;
  };
  let effectsBroken = false;
  let blankChecks = 0;
  let checks = 0;
  let nextCheck = 0;
  let warned = false;

  const lastFeet = new THREE.Vector3().copy(controls.position);
  let walked = 0;
  let last = performance.now();
  let frames = 0;
  let fpsTime = 0;
  renderer.setAnimationLoop(() => {
    renderer.info.reset();
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (showFps) {
      frames++;
      fpsTime += dt;
      if (fpsTime >= 0.5) {
        hud.setFps(`${Math.round(frames / fpsTime)} fps · 그리기 ${renderer.info.render.calls}회 · 모델 ${exhibits.loadedCount}개`);
        frames = fpsTime = 0;
      }
    }
    if (inspect.isOpen) {
      inspect.render();
      return;
    }
    for (let i = tweens.length - 1; i >= 0; i--) {
      const one = tweens[i];
      one.time += dt;
      const k = Math.min(1, one.time / one.duration);
      one.step(k);
      if (k >= 1) {
        tweens.splice(i, 1);
        one.done();
      }
    }
    controls.update(dt);
    lighting.follow(controls.position);
    if (!inside) minimap.update(controls.position.x, controls.position.z, controls.yaw);

    // 발소리
    const moved = Math.hypot(controls.position.x - lastFeet.x, controls.position.z - lastFeet.z);
    lastFeet.copy(controls.position);
    if (!busy && moved < 1) {
      walked += moved;
      if (!inside) mapNudge.walk(moved);
      if (walked > STRIDE) {
        walked = 0;
        audio.step();
      }
    }

    if (inside) {
      const { plan, museum } = inside;
      const nextFloor = floorAt(plan, controls.position.y);
      if (nextFloor !== floor) {
        floor = nextFloor;
        showPlace();
      }
      const nextRoom = roomAt(plan, controls.position.x, controls.position.z, controls.position.y);
      if (nextRoom && nextRoom !== room) {
        // 전시실에 들어서면 제목을 잠깐 보여 준다.
        if (room && nextRoom.title && nextRoom.kind !== 'core' && !busy) {
          hud.showRoom(nextRoom.title, nextRoom.subtitle || `${museum.name} · ${museum.floors[nextRoom.floor]?.title ?? ''}`);
        }
        room = nextRoom;
      }
      floorMap.update(controls.position.x, controls.position.z, controls.yaw, floor, room?.id ?? null);
      exhibits.update(controls.position, dt);
    }
    if (!controls.walkTarget) marker.visible = false;

    if (controls.enabled && !busy) {
      // 마우스가 가리키는 유물을 밝히고 이름을 보여 준다.
      const hover = controls.hover;
      const info = hover && inside ? lookAt(hover).info : null;
      if ((info?.id ?? null) !== targetId) {
        targetId = info?.id ?? null;
        hud.setTarget(info ? info.titleKo : null);
        canvas.classList.toggle('is-pointing', Boolean(info));
      }
      updateAction(targetId);
      if (quiet) hud.setPrompt(null);
      exhibits.highlight(!quiet && action?.kind === 'exhibit' ? action.id : null);
    }

    if (pendingOpen && exhibits.getObject(pendingOpen)) {
      openInspect(pendingOpen);
      pendingOpen = null;
      return;
    }
    const glow = lighting.bloom;
    gtao.enabled = lighting.ao;
    bloom.enabled = glow > 0;
    bloom.strength = glow;
    const effects = !effectsBroken && (gtao.enabled || bloom.enabled);
    if (effects) composer.render();
    else renderer.render(scene, camera);
    if (now >= nextCheck) {
      // 처음 몇 번은 자주 보고, 그 뒤로는 드물게 본다.
      nextCheck = now + (checks++ < 8 ? 200 : 1500);
      blankChecks = drewNothing() ? blankChecks + 1 : 0;
      if (blankChecks >= 2) {
        blankChecks = 0;
        if (effects) {
          effectsBroken = true;
          console.warn('후처리 결과가 비어 있어 후처리 없이 그립니다.');
        } else if (!warned) {
          warned = true;
          console.warn('화면에 아무것도 그려지지 않습니다.');
          hud.showRoom('3D 화면을 그리지 못하고 있습니다', '브라우저를 다시 시작하거나 다른 브라우저에서 열어 주세요');
        }
      }
    }
  });
}
