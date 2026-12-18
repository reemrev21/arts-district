// 박물관 지구: 거리를 걷다가 박물관에 들어가고, 층을 오르내리며 유물을 살펴본다.
// 거리와 박물관 실내는 따로 만든다. 실내는 들어간 박물관 하나만 올리고, 나오면 치운다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import scriptEn from '../data/docent.en.json';
import scriptKo from '../data/docent.ko.json';
import paintingRooms from '../data/painting-rooms.json';
import { startAnalytics } from './analytics';
import { createAudio } from './audio/audio';
import { applyDocumentLang, lang, switchLang, t, type Lang } from './i18n/lang';
import { inspectLabel, streetText } from './i18n/words';
import { catalog } from './data/catalog';
import { MUSEUMS, assignArtifacts, assignPaintings, museumById, museumOf, salonCount, type DistrictId, type MuseumDef, type MuseumId } from './data/museums';
import { createDocent } from './docent/controller';
import './docent/docent.css';
import type { DocentScript } from './docent/script';
import type { ModelBounds } from './docent/view';
import { TAP_DISTANCE, createExhibits } from './exhibits/exhibits';
import { modelUrl } from './data/modelUrl';
import type { PaintingInfo } from './data/paintings';
import { createInspect } from './inspect/inspect';
import { createControls } from './player/controls';
import { standAt } from './player/stepPlayer';
import './style.css';
import { createFloorMap } from './ui/floorMap';
import { createFullscreen, isFullscreenKey } from './ui/fullscreen';
import { ART_STREET_NAME, createHud, floorFromKey } from './ui/hud';
import { createMenu, type GuideRoom, type MapData, type MenuTab } from './ui/menu';
import { createMapNudge } from './ui/mapNudge';
import { MAP_HINT, createMinimap } from './ui/minimap';
import { DEFAULT_VOLUME, loadSettings, loadSound, saveSettings, saveSound, type Settings } from './ui/settings';
import { createStart } from './ui/start';
import { DISTRICT_PATH, isDistrictPath, saveResume, takeResume, type Resume } from './route';
import { PALETTES, applyPageTheme, loadTheme, saveTheme, type Theme } from './ui/theme';
import type { ArtStreetView } from './world/artStreet';
import type { ArtStreetPlan } from './world/artStreetPlan';
import { buildDistrict, districtEnvironment } from './world/district';
import { BOUNDS, PLAZA, POOL, ROAD, SITES, arrival, buildDistrictPlan, doorOf, titleView } from './world/districtPlan';
import { buildInterior, interiorEnvironment, type InteriorView } from './world/interior';
import { loadInteriorKit } from './world/interiorKit';
import { loadStreetKit } from './world/streetKit';
import { setAssetQuality } from './world/kit';
import { loadSky, pickEnvironment, type Sky } from './world/sky';
import { createLighting, type Quality } from './world/lighting';
import type { Environment } from './world/types';
import { DOOR_TIME, LOBBY_PLANE, STREET_PLANE, SWAP_AT, createPortal, planDoorWalk, type Portal } from './world/portal';
import { PASSAGE, STREET_OFFSET, crossing, nearPassage, toDistrict, toStreet } from './world/passagePlan';
import { createGate, jumpStands, loadFollowing } from './artStreetGate';
import { FLOOR_H, buildInteriorPlan, floorAt, hungBounds, hungSlots, roomAt, type InteriorPlan, type PlanRoom } from './world/plan';
import { exitTarget, roomsToKeep } from './world/salonFlow';
import { placePoint, placeRect, yawToward, type Interactable, type Rect, type Walkable } from './world/types';

const TEXTURE_SIZE: Record<Quality, number> = { low: 512, medium: 1024, high: 2048 };
const SPOTS: Record<Quality, number> = { low: 0, medium: 2, high: 4 };
/** 이 거리 안의 유물은 조준하지 않아도 살펴볼 수 있다 */
const NEAR_EXHIBIT = 3.2;
const STRIDE = 1.5;

applyPageTheme(loadTheme());
// index.html 에는 기본 언어(영어)로 적혀 있다.
applyDocumentLang(
  lang === 'ko'
    ? {
        description:
          '브라우저에서 걸어 다니는 가상의 예술 동네. 공개된 3D 스캔 유물과 CC0 그림으로 만든 박물관·화랑·회화관. 스미스소니언 협회나 국가유산청의 공식 서비스가 아닙니다.',
      }
    : undefined,
);
startAnalytics();
const script = lang === 'en' ? scriptEn : scriptKo;
const canvas = document.getElementById('view') as HTMLCanvasElement;
canvas.setAttribute('aria-label', t('3D 박물관 화면. 방향키로 걷고, G 로 전시 안내를, M 으로 메뉴와 조작법을 엽니다', '3D museum view. Walk with the arrow keys; press G for the exhibition guide and M for the menu and controls'));
const params = new URLSearchParams(location.search);
const counts = { ...Object.fromEntries(MUSEUMS.map((museum) => [museum.id, 0])), salon: salonCount(paintingRooms) } as Record<MuseumId, number>;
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
  /** 시작 화면이 떠 있는 동안: ATELIER 앞 광장에서 입구를 비스듬히 보고, 창 크기가 바뀌면 그 방향을 다시 잡는다 */
  let titled = false;
  const placeTitle = () => {
    const view = titleView(window.innerWidth / Math.max(1, window.innerHeight), camera.fov);
    controls.place(...view.position, view.yaw, view.pitch);
  };

  let theme = loadTheme();
  let settings = loadSettings();
  /** 상단 소리 버튼: 끄면 음량 설정은 그대로 두고 소리만 멈춘다 */
  let soundOn = loadSound();
  let inside: Inside | null = null;
  /** 받아 둔 예술의 거리. 한 번 받으면 박물관 지구로 돌아와도 버리지 않는다. */
  type ArtStreet = {
    plan: ArtStreetPlan;
    view: ArtStreetView;
    env: Environment;
    /** 거리 지도: 미니맵 자리의 작은 것(box 에 담긴다)과 메뉴의 큰 것 */
    maps: { box: HTMLElement; small: StreetMap; large: StreetMap };
    /** 거리에 건 그림과 그 정보. 그림 목록을 받지 못했으면 null(구운 습작만 보인다) */
    pictures: { hung: StreetPictures; hangRoom: (room: GalleryRoom) => StreetPictures } | null;
    /** 작은 갤러리의 방들과, (x, z) 가 든 방을 찾는 함수 */
    rooms: import('./world/galleryRoom').GalleryRoomsView;
    roomAt: (x: number, z: number) => GalleryRoom | null;
  };
  type GalleryRoom = import('./world/galleryPlan').GalleryRoom;
  type StreetPictures = import('./world/artStreetPictures').StreetPictures;
  type StreetMap = ReturnType<typeof import('./ui/streetMap').createStreetMap>;
  /** 그림을 거는 데 쓰는 것: 그림 목록, 거는 함수, 한 장을 받는 함수. 거리와 회화관이 함께 쓴다. */
  type PaintingKit = {
    infos: PaintingInfo[];
    anisotropy: number;
    hang: typeof import('./world/artStreetPictures').hangPictures;
    load: (url: string) => Promise<THREE.Texture>;
  };
  let paintings: PaintingKit | null = null;
  let kitLoading: Promise<PaintingKit | null> | null = null;
  /** 그림 목록과 거는 모듈을 받는다. 예술의 거리에 오거나 회화관에 들어가는 사람만 받고, 받지 못하면 null(다음에 다시 받는다). */
  const paintingKit = (): Promise<PaintingKit | null> =>
    (kitLoading ??= Promise.all([import('./data/paintingCatalog'), import('./world/artStreetPictures')])
      .then(([{ paintingCatalog }, picturesModule]) => {
        const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        paintings = { infos: paintingCatalog, anisotropy, hang: picturesModule.hangPictures, load: (url) => picturesModule.loadPicture(url, anisotropy) };
        return paintings;
      })
      .catch((error: unknown) => {
        console.warn('그림 목록을 받지 못했습니다', error);
        kitLoading = null;
        return null;
      }));
  /** 회화관의 그림 방마다 건 그림(방 id → 건 것)과 바로 앞에 있던 그림 방 */
  const salonHung = new Map<string, StreetPictures>();
  let salonRoom: string | null = null;
  let art: ArtStreet | null = null;
  /** 지금 예술의 거리에 있으면 그곳(art 와 같은 것). 있으면 박물관 지구 대신 이곳을 걷는다. */
  let street: ArtStreet | null = null;
  /** 지금 들어와 있는 작은 갤러리의 방과 그 벽에 건 그림. 방을 나가면 그림을 치운다. */
  let gallery: GalleryRoom | null = null;
  let roomPictures: StreetPictures | null = null;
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
  // 음영 패스는 깊이와 법선을 재질 하나로 통째로 그려서, 잎 판처럼 그림의 투명한 곳을 오려 내는 재질도 네모난 판 그대로 찍힌다.
  // 그러면 나무 둘레에 네모난 그늘이 생기므로, 그 패스를 그리는 동안에는 오려 내는 재질의 물체를 감춘다.
  const cutouts: THREE.Object3D[] = [];
  scene.onBeforeRender = () => {
    if (scene.overrideMaterial !== gtao.normalMaterial) return;
    scene.traverseVisible((object) => {
      const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!material) return;
      if ((Array.isArray(material) ? material : [material]).some((one) => one.alphaTest > 0)) cutouts.push(object);
    });
    for (const object of cutouts) object.visible = false;
  };
  scene.onAfterRender = () => {
    for (const object of cutouts) object.visible = true;
    cutouts.length = 0;
  };
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.6, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /** 문을 드나드는 동안 문틀 안에 비출 건너편 장소 */
  const portal = createPortal(floatTarget);
  /** 따로 그려 둘 건너편 장소. show(true) 는 건너편만 보이게 하고 show(false) 는 되돌린다 */
  interface Beyond {
    portal: Portal;
    toOther: THREE.Matrix4;
    env: Environment;
    show(other: boolean, dt: number): void;
  }
  let beyond: Beyond | null = null;
  const exhibitGroup = scene.getObjectByName('exhibits')!;

  const world = (): Walkable => (street ? street.plan.walkable : inside ? inside.plan.walkable : districtPlan.walkable);
  const worldGroup = (): THREE.Object3D => (street ? (gallery ? street.rooms.group : street.view.group) : inside ? inside.view.group : district.group);
  const interactables = (): Interactable[] =>
    street ? street.plan.interactables : inside ? inside.plan.interactables : districtPlan.interactables;
  // 예술의 거리의 빛은 구워 둔 저녁 하나뿐이라 화면 모드와 관계없다.
  const environment = () => (street ? street.env : inside ? interiorEnvironment(inside.museum.id, theme) : districtEnvironment(theme));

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
    minimap.setVisible(!inside && !street);
    if (art) art.maps.box.hidden = !street || Boolean(gallery);
    floorMap.setPlan(inside?.plan ?? null);
    if (inside) floorMap.update(controls.position.x, controls.position.z, controls.yaw, floor, room?.id ?? null);
    hud.setPlace(inside?.museum ?? null, floor, Boolean(street), gallery ?? undefined);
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
      art?.view.setQuality(next.quality).catch((error) => console.warn('예술의 거리의 품질을 바꾸지 못했습니다:', error));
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
    // 회화관은 예술의 거리에 있으므로 지구 지도에서는 거리로 가는 통로 입구에 찍는다.
    if (!isDistrict(inside.museum)) return [PASSAGE.x0 - 6, (PASSAGE.z0 + PASSAGE.z1) / 2];
    const at = arrival(inside.museum.id).position;
    return [at[0], at[2]];
  };

  const isDistrict = (museum: MuseumDef): museum is MuseumDef & { id: DistrictId } => !museum.paintings;
  const siteRect = (id: DistrictId): Rect => {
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
    // 차도 동쪽 끝(입구 건물 앞)의 "예술의 거리 →" 표시
    artStreet: [BOUNDS[2] - 40, ROAD[1], BOUNDS[2], ROAD[3]],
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
    onArtStreet: () => {
      mapNudge.used();
      void goArtStreet();
    },
    canStand: (x, z) => standAt(districtPlan.walkable, x, z) !== null,
  });
  // 지도나 바로가기를 쓰지 않고 거리를 계속 걷는 사람에게, 지도를 눌러 옮겨 갈 수 있다고 한 번 알린다.
  const mapNudge = createMapNudge(() => minimap.nudge());

  const floorMap = createFloorMap({
    onSpot: (x, z, roomId) => void goToSpot(x, z, roomId),
    onFloor: (index) => void goToFloor(index),
  });

  // 전체 화면: 상단 버튼과 F 키로 켜고 끈다. Esc 나 브라우저 메뉴로 끝나도 버튼이 따라 바뀐다.
  const fullscreen = createFullscreen((active) => hud.setFullscreen(active));
  const hud = createHud({
    onFullscreen: fullscreen.supported ? () => fullscreen.toggle() : undefined,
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
    onExit: () => void (street ? goDistrict() : exitMuseum()),
    onArtStreet: () => void goArtStreet(),
    onInteract: () => interact(),
    onLang: changeLang,
  });

  const menu = createMenu({
    map: mapData,
    counts,
    settings,
    onSettings: applySettings,
    onLang: changeLang,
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
    onArtStreet: () => {
      menu.close();
      mapNudge.used();
      void goArtStreet();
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
  /** 도슨트가 찾는 자리: 유물의 전시대, 회화관에서는 벽에 건 그림의 자리 */
  const stopSlot = (id: string) => exhibits.slotOf(id) ?? inside?.plan.slots.find((slot) => slot.display === 'hung' && slot.artifactId === id) ?? null;
  const docent = createDocent(
    {
      museum: () => inside?.museum.id ?? null,
      roomId: () => room?.id ?? null,
      busy: () => busy,
      slotOf: stopSlot,
      slots: () => inside?.plan.slots ?? [],
      roomRect: (id) => inside?.plan.rooms.find((one) => one.id === id)?.rect ?? null,
      colliders: () => inside?.plan.colliders ?? [],
      // 회화관에서는 벽에 건 그림의 판과 그림 목록으로 답한다
      bounds: (id) => {
        const slot = stopSlot(id);
        return (slot && hungBounds(slot)) ?? modelBounds(id);
      },
      info: (id) => catalog.find((one) => one.id === id) ?? paintings?.infos.find((one) => one.id === id) ?? null,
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
      openInspect: (id) => (inside?.museum.paintings ? openPicture(id) : openInspect(id)),
      closeInspect: () => inspect.close(),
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

  /** 주소가 거리(/district)를 가리키는지. 뒤로·앞으로 가기로 주소만 바뀌면 다시 열어 그 화면을 보인다 */
  let atDistrictPath = isDistrictPath(location.pathname);
  /** 거리에 들어선다. again 이면 언어를 바꾸느라 다시 연 것이라 처음 안내(조작법, 소리 권하기)를 띄우지 않는다 */
  const enterStreet = (again = false) => {
    entered = true;
    titled = false;
    start.hide();
    hud.setVisible(true);
    if (!again) {
      hud.setHint(true);
      // 소리를 꺼 둔 사람에게는 권하지 않는다.
      if (audible()) hud.showSound();
    }
    controls.enabled = true;
    audio.start();
    if (!atDistrictPath) {
      history.pushState(null, '', `${DISTRICT_PATH}${location.search}${location.hash}`);
      atDistrictPath = true;
    }
  };
  /**
   * 거리 주소(/district)로 열었다: 시작 화면 없이 ATELIER 앞 광장의 그 자리에서 걷기 시작한다.
   * 언어를 바꾸느라 다시 연 것이면 서 있던 곳(거리, 예술의 거리, 박물관 안)의 그 자리로 돌아간다.
   */
  const openDistrict = async (at: Resume | null) => {
    placeTitle();
    enterStreet(Boolean(at));
    if (!at) return;
    const [x, y, z] = at.position;
    const museum = museumById(at.place);
    if (at.place === 'district') {
      controls.place(x, y, z, at.yaw, at.pitch);
      showPlace();
      return;
    }
    if (at.place !== 'artstreet' && !museum) return;
    // 받는 동안에는 걷지 못하게 하고, 받지 못했으면 거리의 처음 자리에 그대로 둔다.
    busy = true;
    controls.enabled = false;
    try {
      if (at.place === 'artstreet') {
        gate.want();
        showBand();
        if (!(await gate.whenReady()) || !art) return;
        showArtStreet();
        controls.place(x, y, z, at.yaw, at.pitch);
        syncGallery();
      } else if (museum) {
        // 회화관은 그림 목록을 받은 뒤에 연다(받지 못하면 빈 벽).
        if (museum.paintings) await paintingKit();
        loadInterior(museum);
        controls.place(x, y, z, at.yaw, at.pitch);
        floor = floorAt(inside!.plan, y);
        room = roomAt(inside!.plan, x, z, y);
        syncSalon(room);
        docent.entered({ invite: false });
      }
      showPlace();
    } finally {
      busy = false;
      controls.enabled = free();
      showBand();
    }
  };
  /**
   * 거리 안에서 언어를 바꾼다: 서 있는 곳과 자리를 적어 두고 다시 연다.
   * 주소가 /district 이므로 다시 열어도 시작 화면이 아니라 그 자리로 돌아온다.
   */
  function changeLang(next: Lang) {
    if (next === lang) return;
    if (entered) {
      const { x, y, z } = controls.position;
      saveResume({ place: inside?.museum.id ?? (street ? 'artstreet' : 'district'), position: [x, y, z], yaw: controls.yaw, pitch: controls.pitch });
    }
    switchLang(next);
  }
  window.addEventListener('popstate', () => {
    if (isDistrictPath(location.pathname) !== atDistrictPath) location.reload();
  });
  const start = createStart({
    counts,
    webgl: true,
    onEnter: enterStreet,
    // 안내에서 박물관을 고르면 거리에 들어서며 바로 그 앞으로 간다.
    onVisit: (id) => {
      enterStreet();
      void travel(id);
    },
  });
  /** 시작 화면을 연다: ATELIER 앞 광장에서 입구를 비스듬히 보는 자리에 서고, 들어가면 거기서 걷기 시작한다 */
  const showStart = () => {
    titled = true;
    placeTitle();
    start.show();
  };
  controls.enabled = false;
  canvas.addEventListener('pointerdown', () => audio.start());
  // 거리 주소로 바로 열었으면 누르기 전에는 소리를 낼 수 없다(브라우저가 막는다). 걷기 키를 눌러도 소리가 나게 한다.
  window.addEventListener('keydown', () => {
    if (entered) audio.start();
  });

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (beyond) portal.fit(renderer);
    inspect.resize();
    if (titled) placeTitle();
  }
  window.addEventListener('resize', resize);

  // 걸어갈 자리 표시
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.26, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false, fog: false }),
  );
  marker.visible = false;
  scene.add(marker);

  /** 빛과 공기만 바꾼다 (문 너머를 따로 그릴 때도 쓴다) */
  const setLight = (env: Environment) => {
    lighting.setEnvironment(env);
    if (art && env === art.env) {
      // 예술의 거리의 재질은 제 반사 그림을 따로 들고 있다. 장면의 환경도 같은 것으로 맞춘다.
      scene.environment = art.view.environment;
      scene.environmentIntensity = 1;
      return;
    }
    scene.environment = pickEnvironment(sky, roomEnv, theme, env.indoor);
    // 하늘 환경은 방 환경보다 밝아 세기를 따로 둔다.
    scene.environmentIntensity = env.indoor ? 0.22 : sky ? (theme === 'dark' ? 0.55 : 0.5) : theme === 'dark' ? 0.14 : 0.4;
  };
  const applyEnvironment = () => {
    const env = environment();
    setLight(env);
    exhibits.setTheme(theme, env.spot, env.spotLevel, env.poolLevel);
    hud.setTone(theme === 'dark' || Boolean(street) || inside?.museum.id === 'cosmos');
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
    try {
      change();
      showPlace();
      // 새 장소가 한 번 그려진 뒤에 걷는다.
      await new Promise((resolve) => requestAnimationFrame(resolve));
    } finally {
      // 옮기다 잘못돼도 화면이 어두운 채 멈춰 있지 않게 한다.
      await hud.fade(false, ms);
      busy = false;
      controls.enabled = free();
    }
  };

  const unloadInterior = () => {
    if (!inside) return;
    for (const hung of salonHung.values()) hung.dispose();
    salonHung.clear();
    salonRoom = null;
    scene.remove(inside.view.group);
    inside.view.dispose();
    exhibits.setPlan(null);
    inside = null;
    room = null;
    floor = 0;
  };
  /** 실내를 지어 장면에 올리되 아직 보이지 않게 둔다 */
  const buildInside = (museum: MuseumDef): Inside => {
    // 회화관의 벽에는 그림 목록의 그림을 건다. 목록을 받지 못했으면 빈 벽으로 연다.
    const plan = buildInteriorPlan(museum, museum.paintings ? assignPaintings(museum, paintings?.infos ?? []) : assignArtifacts(museum, assignItems));
    if (museum.paintings && paintings) {
      const infoOf = new Map(paintings.infos.map((one) => [one.id, one]));
      for (const slot of hungSlots(plan)) {
        const info = infoOf.get(slot.id);
        if (info) plan.interactables.push({ id: `salon-picture-${slot.id}`, kind: 'picture', position: slot.reach, radius: slot.radius, label: inspectLabel(info.titleLocal), picture: info.id });
      }
    }
    const view = buildInterior(plan, loadInteriorKit(), loadStreetKit);
    view.group.visible = false;
    scene.add(view.group);
    const rooms = plan.rooms
      .filter((one) => one.kind !== 'core' && one.title)
      .map((one) => ({ id: one.id, floor: one.floor, title: one.title, subtitle: one.subtitle, count: one.artifactIds.length }));
    exhibits.setPlan(plan, view.style);
    const env = interiorEnvironment(museum.id, theme);
    exhibits.setTheme(theme, env.spot, env.spotLevel, env.poolLevel);
    // 새로 올린 재질이 지금 품질(그림자)에 맞게 만들어지도록 한다.
    lighting.setQuality(settings.quality);
    setAssetQuality(settings.quality);
    return { museum, plan, view, rooms };
  };
  /** 지어 둔 실내로 장소를 바꾼다 (서 있는 자리는 부르는 쪽이 정한다) */
  const goInside = (next: Inside) => {
    district.group.visible = false;
    next.view.group.visible = true;
    exhibitGroup.visible = true;
    inside = next;
    controls.setWorld(next.plan.walkable);
    floor = next.plan.spawn.floor;
    room = null;
    audio.setPlace('indoor', next.museum.id);
    applyEnvironment();
  };
  const loadInterior = (museum: MuseumDef) => {
    unloadInterior();
    const next = buildInside(museum);
    goInside(next);
    controls.place(...next.plan.spawn.position, next.plan.spawn.yaw);
  };
  const showStreet = (id: DistrictId, facingDoor: boolean) => {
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

  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  // ── 예술의 거리: 받기, 통로로 걸어 드나들기, 안내 바로 가기 ─────────────────
  const PASSAGE_MID = (PASSAGE.z0 + PASSAGE.z1) / 2;
  const FAILED_TEXT = t('지금은 예술의 거리에 들어갈 수 없습니다', 'Art Street cannot be entered right now');
  /** 안내 바에서 눌러 받기를 기다리는 중 */
  let jumpWanted = false;
  let bandText = '';
  /** 받는 동안의 띠: 통로 안에서 기다리거나 안내 바에서 눌렀을 때만 보인다 */
  const showBand = () => {
    const at = controls.position;
    const inPassage = !inside && !street && at.x >= PASSAGE.x0 && at.z > PASSAGE.z0 && at.z < PASSAGE.z1;
    const text = gate.state === 'loading' && (jumpWanted || inPassage) ? t(`예술의 거리를 준비하는 중 · ${Math.round(gate.progress * 100)}%`, `Preparing Art Street · ${Math.round(gate.progress * 100)}%`) : '';
    if (text === bandText) return;
    bandText = text;
    hud.setLoading(text || null, gate.progress);
  };
  const gate = createGate(
    async (onProgress) => {
      // 박물관 지구만 다니는 사람은 이 모듈과 파일을 받지 않는다.
      const [planModule, viewModule, filesModule, mapModule, roomModule, galleryModule] = await Promise.all([
        import('./world/artStreetPlan'),
        import('./world/artStreet'),
        import('./world/artStreetFiles'),
        import('./ui/streetMap'),
        import('./world/galleryRoom'),
        import('./world/galleryPlan'),
      ]);
      const plan = planModule.buildArtStreetPlan();
      // 받는 사이에 메뉴에서 품질을 바꿨으면(아직 거리가 없어 그 요청은 닿지 않는다) 받은 뒤에 맞춘다.
      const view = await loadFollowing(
        () => settings.quality,
        (quality) => viewModule.loadArtStreet(renderer, quality, onProgress),
        (loaded, quality) => loaded.setQuality(quality),
      );
      view.addSigns(plan.signBoards);
      view.group.visible = false;
      scene.add(view.group);
      // 작은 갤러리의 방: 거리와 떨어진 자리에 따로 있고, 들어가 있을 때만 보인다.
      const rooms = roomModule.buildGalleryRoomsView(plan.galleries);
      scene.add(rooms.group);
      // 그림: 목록과 파일은 거리에 온 사람만 받는다. 목록을 받지 못해도 거리는 연다(구운 습작이 보인다).
      const pictures = await paintingKit()
        .then((kit) => {
          if (!kit) return null;
          const { infos, anisotropy } = kit;
          const pairs = planModule.assignPictures(planModule.pictureSlots(plan.layout), infos.filter((one) => one.place === 'street'));
          // 거리의 그림은 폭이 1m 안팎이라 작은 파일(1024px)로 건다. 살펴볼 때 큰 파일을 따로 받는다.
          const hung = kit.hang(
            pairs.map(({ slot, picture }) => ({ slot, picture, url: modelUrl(picture.imageSmall, import.meta.env.VITE_MODEL_BASE_URL) })),
            { anisotropy, from: { x: plan.arrival.position[0], z: plan.arrival.position[2] } },
          );
          view.group.add(hung.group);
          for (const { slot, picture } of pairs)
            plan.interactables.push({ id: `artstreet-picture-${slot.id}`, kind: 'picture', position: slot.reach, radius: slot.radius, label: inspectLabel(picture.titleLocal), picture: picture.id });
          // 갤러리의 그림: 그림 목록의 차례대로 벽 자리에 건다. 파일은 그 방에 들어갈 때 받는다.
          const onWalls = new Map(
            plan.galleries.map((room) => {
              const list = infos.filter((one) => one.place === room.id).slice(0, room.slots.length);
              return [room.id, list.map((picture, i) => ({ slot: room.slots[i], picture }))] as const;
            }),
          );
          for (const pairs of onWalls.values())
            for (const { slot, picture } of pairs)
              plan.interactables.push({ id: `artstreet-picture-${slot.id}`, kind: 'picture', position: slot.reach, radius: slot.radius, label: inspectLabel(picture.titleLocal), picture: picture.id });
          const hangRoom = (room: GalleryRoom) =>
            kit.hang(
              // 벽의 그림은 폭이 1.5m 까지라 2048px 파일로 건다. 낮음 품질에서는 1024px.
              (onWalls.get(room.id) ?? []).map(({ slot, picture }) => ({ slot, picture, url: modelUrl(settings.quality === 'low' ? picture.imageSmall : picture.image, import.meta.env.VITE_MODEL_BASE_URL) })),
              { anisotropy, from: { x: room.entry.position[0], z: room.entry.position[2] } },
            );
          return { hung, hangRoom };
        })
        .catch((error: unknown) => {
          // 거는 중에 잘못돼도 거리는 연다.
          console.warn('그림을 걸지 못했습니다', error);
          return null;
        });
      // 거리 지도: 미니맵 자리에 작은 것, 메뉴의 지도에 큰 것. 누른 자리로 옮겨 준다.
      const mapData = mapModule.streetMapData(plan);
      const small = mapModule.createStreetMap(mapData, { size: 248, onSpot: (x, z) => void travelTo(x, z) });
      const large = mapModule.createStreetMap(mapData, {
        size: 420,
        onSpot: (x, z) => {
          if (!standAt(plan.walkable, x, z)) return;
          menu.close();
          void travelTo(x, z);
        },
      });
      const box = document.createElement('div');
      box.className = 'hud-minimap hud-streetmap';
      box.hidden = true;
      const caption = document.createElement('p');
      caption.className = 'minimap-caption';
      caption.textContent = MAP_HINT;
      box.append(small.element, caption);
      minimap.element.after(box);
      art = { plan, view, env: filesModule.ART_STREET_ENV, maps: { box, small, large }, pictures, rooms, roomAt: (x, z) => galleryModule.roomAt(plan.galleries, x, z) };
    },
    (one) => {
      // 받았으면 철문이 열린다. 받지 못했으면 닫힌 채로 알린다.
      if (one.state === 'ready') district.setGate(true);
      if (one.state === 'failed') hud.showRoom(FAILED_TEXT);
      showBand();
    },
  );
  /**
   * 서 있는 자리가 갤러리의 방 안인지 보고 장면을 맞춘다: 방 안에서는 그 방만, 거리에서는 거리만 보인다.
   * 방의 그림은 들어설 때 받아 걸고 나가면 치운다. 자리를 옮긴 뒤와 매 프레임에 부른다.
   */
  const syncGallery = () => {
    const next = street ? street.roomAt(controls.position.x, controls.position.z) : null;
    if (next === gallery) return;
    roomPictures?.dispose();
    roomPictures = null;
    gallery = next;
    if (art) {
      art.rooms.show(next?.id ?? null);
      art.view.group.visible = Boolean(street) && !next;
      if (next && art.pictures) {
        roomPictures = art.pictures.hangRoom(next);
        art.rooms.group.add(roomPictures.group);
      }
    }
    clearPointing();
    showPlace();
  };
  /**
   * 회화관의 그림 방에 들어섰다: 그 방의 그림을 받아 걸고, 지금 방과 바로 앞 그림 방만 남긴다.
   * 그림이 없는 방(로비, 홀, 계단)에서는 아무것도 바꾸지 않는다.
   */
  const syncSalon = (next: PlanRoom | null) => {
    const kit = paintings;
    if (!inside?.museum.paintings || !kit || !next) return;
    const { plan, view } = inside;
    const mine = new Set(plan.slots.filter((slot) => slot.display === 'hung' && slot.roomId === next.id).map((slot) => slot.artifactId));
    if (!mine.size || salonRoom === next.id) return;
    const keep = roomsToKeep(salonRoom, next.id);
    salonRoom = next.id;
    for (const [id, hung] of salonHung) {
      if (keep.includes(id)) continue;
      hung.dispose();
      salonHung.delete(id);
    }
    if (salonHung.has(next.id)) return;
    const infoOf = new Map(kit.infos.map((one) => [one.id, one]));
    const list = hungSlots(plan)
      .filter((slot) => mine.has(slot.id) && infoOf.has(slot.id))
      .map((slot) => {
        const picture = infoOf.get(slot.id)!;
        // 벽의 그림은 폭이 2m 까지라 2048px 파일로 건다. 낮음 품질에서는 1024px.
        return { slot, picture, url: modelUrl(settings.quality === 'low' ? picture.imageSmall : picture.image, import.meta.env.VITE_MODEL_BASE_URL) };
      });
    const hung = kit.hang(list, { anisotropy: kit.anisotropy, from: { x: controls.position.x, z: controls.position.z } });
    view.group.add(hung.group);
    salonHung.set(next.id, hung);
  };
  /** 거리의 문에서 갤러리의 방으로 */
  const enterGallery = async (id: string) => {
    const room = street?.plan.galleries.find((one) => one.id === id);
    if (!room || busy) return;
    await transit(() => {
      controls.place(...room.entry.position, room.entry.yaw);
      syncGallery();
    });
    hud.showRoom(streetText(room.name), streetText(room.about));
  };
  /** 방의 문에서 거리의 그 갤러리 앞으로 */
  const leaveGallery = async () => {
    const room = gallery;
    if (!room || busy) return;
    await transit(() => {
      controls.place(...room.door.stand.position, room.door.stand.yaw);
      syncGallery();
    });
  };
  /** 박물관 지구 대신 예술의 거리를 보이고 걷게 한다 (서는 자리는 부르는 쪽이 정한다) */
  const showArtStreet = () => {
    if (!art) return;
    unloadInterior();
    street = art;
    street.view.group.visible = true;
    district.group.visible = false;
    controls.setWorld(street.plan.walkable);
    document.body.classList.add('is-artstreet');
    menu.setStreetMap(street.maps.large.element);
    audio.setPlace('artstreet');
    audio.setSource(street.plan.layout.music);
    applyEnvironment();
  };
  /** 예술의 거리를 접고 박물관 지구를 보인다. 거리에 있지 않으면 아무 일도 하지 않는다 */
  const hideArtStreet = () => {
    if (!street) return;
    street.view.group.visible = false;
    street = null;
    district.group.visible = true;
    controls.setWorld(districtPlan.walkable);
    document.body.classList.remove('is-artstreet');
    menu.setStreetMap(null);
    audio.setSource(null);
    audio.setPlace('street');
    syncGallery();
    applyEnvironment();
  };
  /** 통로의 면을 넘었다: 두 장소의 같은 자리로 옮겨 걷던 대로 이어 걷는다 */
  const crossPassage = (way: 'east' | 'west') => {
    // 눌러서 걸어가던 길은 어두워지는 동안 지워지므로 미리 적어 둔다.
    const { walkTarget } = controls;
    const change = () => {
      const { x, z } = controls.position;
      const { yaw, pitch } = controls;
      const move = way === 'east' ? toStreet : toDistrict;
      if (way === 'east') showArtStreet();
      else hideArtStreet();
      const [nx, nz] = move(x, z);
      controls.place(nx, world().groundHeightAt(nx, nz, 4), nz, yaw, pitch);
      // 눌러서 걸어가던 길이면 건너편에서도 그 자리까지 간다.
      if (walkTarget) controls.walkTo(...move(walkTarget[0], walkTarget[1]));
      showPlace();
    };
    // 낮은 품질에서는 건너편을 미리 비추지 않으므로 짧게 어두워졌다 밝아지며 바뀐다.
    if (settings.quality === 'low') void transit(change, 200);
    else change();
    if (way === 'east') hud.showRoom(ART_STREET_NAME);
  };
  let wasNear = false;
  /** 프레임마다: 입구에 다가오면 받기 시작하고, 통로의 면을 넘으면 장소를 바꾼다 */
  const watchPassage = (lastX: number) => {
    if (!entered || inside) return;
    const { x, z } = controls.position;
    if (!street) {
      // 받지 못했으면 한 번 멀어졌다가 다시 다가올 때 다시 받는다.
      const near = nearPassage(x, z);
      if (near && !wasNear) gate.want();
      wasNear = near;
    }
    showBand();
    if (busy) return;
    if (street) {
      if (crossing(lastX, x, street.plan.layout.passage.swapX) === 'west') crossPassage('west');
    } else if (art && z > PASSAGE.z0 && z < PASSAGE.z1 && crossing(lastX, x, PASSAGE.swapX) === 'east') crossPassage('east');
  };
  /** 안내 바의 "예술의 거리": 받은 뒤 거리의 도착 자리에 선다 (박물관 안이면 먼저 나온다) */
  async function goArtStreet(to?: (plan: ArtStreetPlan) => { position: [number, number, number]; yaw: number }): Promise<boolean> {
    // 갤러리 안에서 누르면 그 갤러리의 문 앞(거리)으로 나온다.
    if (gallery && !busy) {
      await leaveGallery();
      return true;
    }
    if (busy || street || jumpWanted) return false;
    jumpWanted = true;
    const sceneNow = () => ({ place: inside?.museum.id ?? null, inspecting: inspect.isOpen, menuOpen: menu.isOpen, touring: docent.active || docent.inviteOpen });
    const pressed = sceneNow();
    /** 기다리는 사이에 다른 일(박물관 드나들기, 살펴보기, 메뉴, 해설)을 시작했으면 끌어가지 않는다 */
    const stands = () => jumpStands(pressed, sceneNow());
    gate.want();
    showBand();
    const ready = await gate.whenReady();
    // 문을 지나는 중처럼 잠깐 바쁜 때에 끝났으면 그것이 끝나기를 기다린다 (누른 것이 말없이 사라지지 않게).
    while (ready && busy && !street && stands()) await nextFrame();
    jumpWanted = false;
    showBand();
    if (!ready || !art || busy || street || !stands()) return false;
    docent.left();
    await transit(() => {
      showArtStreet();
      const at = to ? to(art!.plan) : art!.plan.arrival;
      controls.place(...at.position, at.yaw);
    });
    hud.showRoom(ART_STREET_NAME);
    return true;
  }
  /** 예술의 거리에서 박물관 지구로: 입구 건물 앞에 선다 */
  async function goDistrict() {
    if (busy || !street) return;
    await transit(() => {
      hideArtStreet();
      standAtPassage(yawToward(-1, 0));
    });
  }
  /** 박물관 지구의 통로 입구(입구 건물) 앞에 선다 */
  const standAtPassage = (yaw: number) => {
    const x = PASSAGE.x0 - 6;
    controls.place(x, districtPlan.walkable.groundHeightAt(x, PASSAGE_MID, 4), PASSAGE_MID, yaw);
  };

  // 통로의 면에 건너편 장소를 비추는 판 둘(보통·높음 품질). 면을 넘기 전에 건너편이 보이고, 넘는 순간에도 그림이 그대로 이어진다.
  // 판은 장소가 바뀌는 면보다 조금 뒤에 둔다. 면에 딱 붙이면 넘는 순간 판이 카메라 앞면에 잘린다.
  const PREVIEW_REACH = 20;
  const paneEast = new THREE.Mesh(new THREE.PlaneGeometry(PASSAGE.z1 - PASSAGE.z0, PASSAGE.height).rotateY(-Math.PI / 2));
  paneEast.position.set(PASSAGE.swapX + 0.3, PASSAGE.height / 2, PASSAGE_MID);
  // 거리 쪽 판은 철문의 살(지구 x 97.8)보다 동쪽에 있어야 살이 잘리지 않는다.
  const paneWest = new THREE.Mesh(new THREE.PlaneGeometry(PASSAGE.z1 - PASSAGE.z0, PASSAGE.height).rotateY(Math.PI / 2));
  paneWest.position.set(PASSAGE.swapX - 0.14 - STREET_OFFSET[0], PASSAGE.height / 2, PASSAGE_MID - STREET_OFFSET[2]);
  for (const pane of [paneEast, paneWest]) {
    pane.visible = false;
    pane.geometry.computeBoundingSphere();
    scene.add(pane);
  }
  let passagePortal: Portal | null = null;
  const districtToStreet = new THREE.Matrix4().makeTranslation(-STREET_OFFSET[0], -STREET_OFFSET[1], -STREET_OFFSET[2]);
  const streetToDistrict = districtToStreet.clone().invert();
  const frustum = new THREE.Frustum();
  const viewMatrix = new THREE.Matrix4();
  const passageSide: Beyond = {
    portal,
    toOther: districtToStreet,
    env: districtEnvironment(theme),
    show: (other) => {
      // 건너편을 그릴 때는 그 장소만, 다 그리면 지금 있는 장소와 그 판만 보인다.
      const here = Boolean(street);
      const artVisible = other ? !here : here;
      if (art) art.view.group.visible = artVisible;
      district.group.visible = !artVisible;
      paneEast.visible = !other && !here;
      paneWest.visible = !other && here;
    },
  };
  /** 통로 너머를 그려야 하면 그 내용, 아니면 null (판도 숨긴다) */
  const passageBeyond = (): Beyond | null => {
    const at = controls.position;
    const pane = street ? paneWest : paneEast;
    const other = street ? paneEast : paneWest;
    other.visible = false;
    const distance = street ? Math.hypot(Math.max(0, at.x), at.z) : Math.hypot(Math.min(0, at.x - PASSAGE.x0), at.z - PASSAGE_MID);
    let shown = Boolean(art) && !inside && settings.quality !== 'low' && distance <= PREVIEW_REACH;
    if (shown) {
      // 판이 화면에 들지 않으면(등지고 있으면) 건너편을 그리지 않는다.
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      shown = frustum.intersectsObject(pane);
    }
    pane.visible = shown;
    if (!shown || !art) {
      passagePortal?.release();
      return null;
    }
    passagePortal ??= createPortal(floatTarget);
    paneEast.material = paneWest.material = passagePortal.material;
    const here = environment();
    passageSide.portal = passagePortal;
    passageSide.toOther = street ? streetToDistrict : districtToStreet;
    passageSide.env = street ? districtEnvironment(theme) : art.env;
    // 건너편 좌표에서 판이 놓인 면: 그보다 이쪽에 있는 것(통로의 이쪽 절반)은 그리지 않는다.
    if (street) passagePortal.clip.set(new THREE.Vector3(-1, 0, 0), paneWest.position.x + STREET_OFFSET[0]);
    else passagePortal.clip.set(new THREE.Vector3(1, 0, 0), -(paneEast.position.x - STREET_OFFSET[0]));
    passagePortal.fit(renderer);
    passagePortal.setGain(passageSide.env.exposure / here.exposure);
    passagePortal.setReveal(1);
    return passageSide;
  };
  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const point = new THREE.Vector3();

  /**
   * 문을 걸어서 지난다. 문틀 안에 건너편 장소를 비추고, 문턱(SWAP_AT)에서 swap 으로 장소를 바꾼 뒤 같은 걸음으로 이어 걷는다.
   * origin·forward: 지금 장소에서 문 판의 가운데(바닥)와 문 안쪽 방향. toOther: 지금 좌표 → 건너편 좌표.
   */
  const walkThrough = async (opts: {
    origin: THREE.Vector3;
    forward: [number, number];
    end: number;
    toOther: THREE.Matrix4;
    env: Environment;
    interior: InteriorView;
    glass: THREE.Mesh;
    tint: THREE.Color;
    door: (open: number) => void;
    /** 걸어가는 쪽 바닥 높이 */
    ground: (x: number, z: number) => number;
    /** 건너편에서 설 높이와 볼 방향 */
    otherY: number;
    otherYaw: number;
    swap: () => void;
  }) => {
    const { origin, forward, toOther } = opts;
    const [fx, fz] = forward;
    const from = controls.position;
    const s0 = Math.min(-0.05, (from.x - origin.x) * fx + (from.z - origin.z) * fz);
    const l0 = (from.x - origin.x) * -fz + (from.z - origin.z) * fx;
    const yawHere = yawToward(fx, fz);
    const turn0 = wrap(controls.yaw - yawHere);
    const pitch0 = controls.pitch;
    const walk = planDoorWalk(s0, l0, opts.end, Math.max(Math.abs(turn0), Math.abs(pitch0) * 2));

    // 문 너머를 비추기 시작한다. 유리는 닫힌 모습에서 차츰 걷힌다.
    const shown = opts.glass.material;
    const wasVisible = opts.glass.visible;
    const here = environment();
    portal.fit(renderer);
    portal.setGain(opts.env.exposure / here.exposure);
    portal.setTint(opts.tint);
    portal.setReveal(0);
    opts.glass.material = portal.material;
    opts.glass.visible = true;
    beyond = {
      portal,
      toOther,
      env: opts.env,
      show: (other, dt) => {
        // 걸어 들어갈 때는 실내가, 걸어 나올 때는 거리가 건너편이다.
        const indoors = Boolean(inside);
        const outdoors = other ? indoors : !indoors;
        district.group.visible = outdoors;
        opts.interior.group.visible = !outdoors;
        exhibitGroup.visible = !outdoors;
        if (other && !indoors) exhibits.update(portal.camera.position, dt);
      },
    };
    // 건너편이 처음 그려지며 재질이 준비되는 동안의 멈칫거림이 걸음에 섞이지 않게 두 프레임 기다린다.
    await nextFrame();
    await nextFrame();
    audio.door();

    let swapped = false;
    await tween(walk.duration, (k) => {
      const t = k * walk.duration;
      const { s, l, turn } = walk.at(t);
      opts.door(ease(Math.min(1, t / DOOR_TIME)));
      portal.setReveal(ease(Math.min(1, t / 0.5)));
      if (!swapped && s >= SWAP_AT) {
        swapped = true;
        beyond = null;
        opts.glass.material = shown;
        opts.glass.visible = wasVisible;
        opts.swap();
      }
      point.set(origin.x + fx * s - fz * l, 0, origin.z + fz * s + fx * l);
      if (swapped) {
        point.y = origin.y;
        point.applyMatrix4(toOther);
        controls.place(point.x, opts.otherY, point.z, opts.otherYaw + turn0 * turn, pitch0 * turn);
      } else {
        controls.place(point.x, opts.ground(point.x, point.z), point.z, yawHere + turn0 * turn, pitch0 * turn);
      }
    });
    portal.release();
  };

  /** 박물관에 들어간다. walk 면 문이 열리고, 문 너머로 보이는 로비로 그대로 걸어 들어간다. */
  async function enterMuseum(id: MuseumId, walk: boolean) {
    const museum = museumById(id);
    if (!museum || busy || inside?.museum.id === id) return;
    docent.left();
    if (!isDistrict(museum)) {
      // 회화관: 그림 목록을 먼저 받고(받지 못하면 빈 벽), 어두워졌다 밝아지며 들어간다.
      busy = true;
      controls.enabled = false;
      clearPointing();
      await paintingKit();
      audio.door();
      await transit(() => {
        hideArtStreet();
        loadInterior(museum);
      }, 520);
    } else if (walk && !inside && !street) {
      const id = museum.id;
      busy = true;
      controls.enabled = false;
      clearPointing();
      const next = buildInside(museum);
      exhibitGroup.visible = false;
      const { door, matrix, window: glassMat } = district.doorway(id);
      const [fx, fz] = doorOf(id).inward;
      const origin = new THREE.Vector3(0, door.y, door.z).applyMatrix4(matrix);
      // 건물 문의 유리판이 로비의 LOBBY_PLANE 에 오도록 겹친다. 그 앞(출구 문과 벽)은 잘라 낸다.
      const toOther = new THREE.Matrix4().makeTranslation(0, -door.y, LOBBY_PLANE - door.z).multiply(matrix.clone().invert());
      portal.clip.set(new THREE.Vector3(0, 0, -1), LOBBY_PLANE);
      const spawn = next.plan.spawn;
      await walkThrough({
        origin,
        forward: [fx, fz],
        end: LOBBY_PLANE - spawn.position[2],
        toOther,
        env: interiorEnvironment(id, theme),
        interior: next.view,
        glass: door.glass,
        tint: (glassMat as THREE.MeshStandardMaterial).color.clone().multiplyScalar(0.35),
        door: (open) => district.setDoor(id, open),
        // 문턱 가까이는 건물 바닥(기단 윗면)으로 친다.
        ground: (x, z) => Math.max(districtPlan.walkable.groundHeightAt(x, z, controls.position.y + 0.5), (x - origin.x) * fx + (z - origin.z) * fz > -1.2 ? door.y : -Infinity),
        otherY: spawn.position[1],
        otherYaw: spawn.yaw,
        swap: () => {
          goInside(next);
          district.setDoor(id, 0);
          showPlace();
        },
      });
      busy = false;
      controls.enabled = free();
    } else {
      // 예술의 거리에서 눌렀으면 그곳을 접고 들어간다.
      await transit(() => {
        hideArtStreet();
        loadInterior(museum);
      }, 520);
    }
    const first = roomAt(inside!.plan, controls.position.x, controls.position.z, controls.position.y);
    hud.showRoom(`${museum.no} ${museum.name}`, `${museum.title} · ${museum.theme}`);
    room = first;
    syncSalon(first);
    docent.entered({ invite });
    controls.enabled = free();
  }

  /** 거리로 나간다. walk 면 출구가 열리고, 문 너머로 보이는 거리로 그대로 걸어 나간다. */
  async function exitMuseum(walk = false) {
    if (!inside || busy) return;
    docent.left();
    if (!isDistrict(inside.museum)) {
      // 회화관: 거리를 받아 두었으면 앞마당의 문 앞으로, 아니면 박물관 지구의 통로 입구 앞으로 나간다.
      audio.door();
      const target = exitTarget(Boolean(art));
      await transit(() => {
        if (target === 'forecourt' && art) {
          showArtStreet();
          const { front } = art.plan.museum;
          controls.place(...front.position, front.yaw);
        } else leaveToPassage();
      }, 520);
      if (target === 'forecourt') hud.showRoom(ART_STREET_NAME);
      return;
    }
    const id = inside.museum.id;
    if (!walk || floor !== 0) {
      audio.door();
      await transit(() => {
        showStreet(id, false);
        district.setDoor(id, 1);
      }, 520);
      void tween(1.4, (k) => district.setDoor(id, 1 - ease(k)));
      return;
    }
    busy = true;
    controls.enabled = false;
    clearPointing();
    const { view } = inside;
    const { door, matrix } = district.doorway(id);
    const out = door.z + STREET_PLANE;
    // 출구 뒤의 판이 건물 문 앞 STREET_PLANE 에 오도록 겹친다. 그 뒤(건물 벽과 문)는 잘라 낸다.
    const toOther = matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, door.y, out - view.exit.z));
    portal.clip.set(new THREE.Vector3(0, 0, 1), -out).applyMatrix4(matrix);
    const at = arrival(id);
    const [ax, az] = [at.position[0], at.position[2]];
    const here = new THREE.Vector3(0, door.y, out).applyMatrix4(matrix);
    await walkThrough({
      origin: new THREE.Vector3(0, 0, view.exit.z),
      forward: [0, 1],
      end: Math.max(1.6, Math.hypot(ax - here.x, az - here.z)),
      toOther,
      env: districtEnvironment(theme),
      interior: view,
      glass: view.exit.glass,
      tint: new THREE.Color(0xdfe9f2).multiplyScalar(0.82),
      door: (open) => view.exit.setOpen(open),
      ground: () => 0,
      otherY: at.position[1],
      otherYaw: at.yaw,
      swap: () => {
        showStreet(id, false);
        showPlace();
      },
    });
    busy = false;
    controls.enabled = free();
  }

  /** 실내나 예술의 거리를 접고 박물관 지구의 통로 입구 앞에 선다 (거리 쪽을 본다) */
  const leaveToPassage = () => {
    unloadInterior();
    hideArtStreet();
    district.group.visible = true;
    controls.setWorld(districtPlan.walkable);
    standAtPassage(yawToward(1, 0));
    audio.setPlace('street');
    applyEnvironment();
  };

  /** 지도에서 고른 박물관 앞으로 간다 */
  async function travel(id: MuseumId) {
    if (busy) return;
    docent.left();
    if (id === 'salon') {
      // 회화관은 예술의 거리의 앞마당에 있다. 문을 바라보고 선다.
      const facing = (plan: ArtStreetPlan) => ({ position: plan.museum.front.position, yaw: plan.museum.front.yaw + Math.PI });
      if (street) {
        const at = facing(street.plan);
        await transit(() => {
          controls.place(...at.position, at.yaw);
          syncGallery();
        });
      } else if (!(await goArtStreet(facing)) && gate.state === 'failed' && !busy) {
        // 거리를 받지 못했으면 통로 입구 앞까지만 간다.
        await transit(leaveToPassage);
      }
      return;
    }
    await transit(() => {
      hideArtStreet();
      showStreet(id, true);
    });
  }

  /** 미니맵에서 고른 거리의 한 자리로 간다 (박물관 지구에서도 예술의 거리에서도). 설 수 없는 자리면 가지 않는다. */
  async function travelTo(x: number, z: number) {
    if (busy || inside || !entered || !controls.enabled) return;
    const spot = standAt((street?.plan ?? districtPlan).walkable, x, z);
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

  /** 거리나 갤러리에 걸린 그림을 크게 본다. 걸린 그림을 먼저 보이고, 큰 파일이 오면 바꿔 끼운다. 파일을 받지 못하면 정보만 보인다. */
  const openPicture = (id: string) => {
    const pictures = paintings;
    const info = pictures?.infos.find((one) => one.id === id);
    if (!pictures || !info) return;
    let hung = roomPictures?.textureOf(id) ?? art?.pictures?.hung.textureOf(id) ?? null;
    for (const one of salonHung.values()) hung ??= one.textureOf(id);
    docent.moved();
    // 회화관의 그림이면 도슨트가 그 그림의 해설을 이어 읽을 수 있게 적어 둔다
    inspectedId = inside?.museum.paintings ? id : null;
    controls.enabled = false;
    hud.setVisible(false);
    hud.setHint(false);
    clearPointing();
    // 낮음 품질이나 큰 그림을 올릴 수 없는 장치에서는 2048px 파일을 쓴다.
    const big = settings.quality === 'low' || renderer.capabilities.maxTextureSize < 4096 ? info.image : info.imageLarge;
    const large = pictures.load(modelUrl(big, import.meta.env.VITE_MODEL_BASE_URL)).catch(() => null);
    inspect.openPicture(info, hung, large);
    docent.refresh();
  };

  const use = (thing: Interactable) => {
    hud.setHint(false);
    if (thing.kind === 'enter' && thing.museum) void enterMuseum(thing.museum as MuseumId, true);
    else if (thing.kind === 'exit') void exitMuseum(true);
    else if (thing.kind === 'bench' && thing.seat) {
      docent.moved();
      controls.sit(thing.seat);
      marker.visible = false;
    } else if (thing.kind === 'picture' && thing.picture) openPicture(thing.picture);
    else if (thing.kind === 'gallery' && thing.gallery) void enterGallery(thing.gallery);
    else if (thing.kind === 'leave') void leaveGallery();
    else if (thing.kind === 'elevator') openMenu('guide');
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
      hud.setPrompt(inspectLabel(info?.titleLocal));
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

  // 전체 화면은 살펴보기나 메뉴가 열려 있어도 바꿀 수 있어서 따로 받는다.
  window.addEventListener('keydown', (event) => {
    if (!entered || event.defaultPrevented || !fullscreen.supported || !isFullscreenKey(event)) return;
    event.preventDefault();
    fullscreen.toggle();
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
      // 버튼이나 링크에 초점이 있으면 Enter 는 그것을 누르는 데 쓴다.
      if (event.code === 'Enter' && (event.target as HTMLElement | null)?.closest?.('button, a, summary, [role="button"]')) return;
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
  const placeShot = () => {
    if (!shot) return;
    const [x = 0, y = 0, z = 0, yaw = 0, pitch = 0] = shot.split(',').map(Number);
    controls.place(x, y, z, yaw, pitch);
  };
  /** 확인용 주소 ?artstreet=1: 바로 예술의 거리에 선다. 열지 못하면 false (그러면 평소처럼 박물관 지구로 시작한다). */
  const openArtStreet = async (): Promise<boolean> => {
    gate.want();
    if (!(await gate.whenReady()) || !art) return false;
    showArtStreet();
    showPlace();
    entered = true;
    hud.setVisible(true);
    controls.enabled = true;
    controls.place(...art.plan.arrival.position, art.plan.arrival.yaw);
    placeShot();
    return true;
  };
  if (params.has('artstreet')) {
    void openArtStreet().then((opened) => {
      if (!opened) showStart();
    });
  } else if (debugMuseum || shot) {
    entered = true;
    hud.setVisible(true);
    controls.enabled = true;
    const open = () => {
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
      placeShot();
    };
    // 회화관은 그림 목록을 받은 뒤에 연다(받지 못하면 빈 벽).
    if (debugMuseum?.paintings) void paintingKit().then(open);
    else open();
  } else if (atDistrictPath) {
    void openDistrict(takeResume());
  } else {
    showStart();
  }
  if (params.has('debug')) {
    // 자동 확인용: 주요 동선을 스크립트로 따라갈 수 있게 한다.
    Object.assign(window, {
      __museum: {
        enter: (id: MuseumId, walk = false) => enterMuseum(id, walk),
        exit: (walk = false) => exitMuseum(walk),
        travel,
        artstreet: () => goArtStreet(),
        district: () => goDistrict(),
        gallery: (id: string | null) => (id ? enterGallery(id) : leaveGallery()),
        roomPictures: () => (gallery ? gallery.slots.map((slot) => roomPictures?.group.getObjectByName(`picture-${slot.id}`) !== undefined) : []),
        walkTo: (x: number, z: number) => controls.walkTo(x, z),
        floor: goToFloor,
        room: goToRoom,
        open: openInspect,
        openPicture,
        pictures: () => (art?.pictures ? (paintings?.infos ?? []).filter((one) => one.place === 'street').map((one) => ({ id: one.id, loaded: Boolean(art?.pictures?.hung.textureOf(one.id)) })) : []),
        salonPictures: () => [...salonHung].map(([id, hung]) => ({ room: id, hung: hung.group.children.length })),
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
          place: street ? 'artstreet' : inside ? 'interior' : 'district',
          gallery: gallery?.id ?? null,
          gate: gate.state,
          frameMs: frameTimes.length ? frameTimes.reduce((sum, one) => sum + one, 0) / frameTimes.length : 0,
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
  /** 최근 120프레임의 프레임 시간(밀리초). 확인용 상태에서 평균을 낸다. */
  const frameTimes: number[] = [];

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
    frameTimes.push(now - last);
    if (frameTimes.length > 120) frameTimes.shift();
    last = now;
    if (showFps) {
      frames++;
      fpsTime += dt;
      if (fpsTime >= 0.5) {
        hud.setFps(t(
          `${Math.round(frames / fpsTime)} fps · 그리기 ${renderer.info.render.calls}회 · 모델 ${exhibits.loadedCount}개`,
          `${Math.round(frames / fpsTime)} fps · ${renderer.info.render.calls} draw calls · ${exhibits.loadedCount} models`,
        ));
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
    const lastX = controls.position.x;
    controls.update(dt);
    watchPassage(lastX);
    syncGallery();
    lighting.follow(controls.position);
    if (!inside && !street) minimap.update(controls.position.x, controls.position.z, controls.yaw);
    if (street) {
      // 갤러리의 방은 지도 밖이라, 방 안에서는 내 자리 표시를 들어온 문 앞에 둔다.
      const [mx, mz] = gallery ? [gallery.door.stand.position[0], gallery.door.stand.position[2]] : [controls.position.x, controls.position.z];
      for (const map of [street.maps.small, street.maps.large]) map.update(mx, mz, controls.yaw);
      audio.setListener(controls.position.x, controls.position.z, controls.yaw);
    }

    // 발소리
    const moved = Math.hypot(controls.position.x - lastFeet.x, controls.position.z - lastFeet.z);
    lastFeet.copy(controls.position);
    if (!busy && moved < 1) {
      walked += moved;
      if (!inside && !street) mapNudge.walk(moved);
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
        syncSalon(nextRoom);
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
        hud.setTarget(info ? info.titleLocal : null);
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
    // 건너편 장소를 같은 눈으로 따로 그려 둔다 (문틀이나 통로의 판이 이 그림을 비춘다).
    const through = beyond ?? passageBeyond();
    if (through) {
      const here = environment();
      through.portal.aim(camera, through.toOther);
      through.show(true, dt);
      setLight(through.env);
      lighting.follow(through.portal.camera.position);
      renderer.setRenderTarget(through.portal.target);
      renderer.clear();
      renderer.render(scene, through.portal.camera);
      renderer.setRenderTarget(null);
      through.show(false, dt);
      setLight(here);
      lighting.follow(controls.position);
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
          hud.showRoom(
            t('3D 화면을 그리지 못하고 있습니다', 'The 3D view is not drawing'),
            t('브라우저를 다시 시작하거나 다른 브라우저에서 열어 주세요', 'Please restart your browser or open the site in another browser'),
          );
        }
      }
    }
  });
}
