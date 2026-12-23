// 박물관 지구: 거리를 걷다가 박물관에 들어가고, 층을 오르내리며 유물을 살펴본다.
// 거리와 박물관 실내는 따로 만든다. 실내는 들어간 박물관 하나만 올리고, 나오면 치운다.
// 여기서는 앱을 조립하고 시작하기만 한다. 하는 일은 src/app 의 모듈에 나뉘어 있다.
import * as THREE from 'three';
import scriptEn from '../data/docent.en.json';
import scriptKo from '../data/docent.ko.json';
import paintingRooms from '../data/painting-rooms.json';
import { startAnalytics } from './analytics';
import { loadArtStreet } from './app/artStreetLoad';
import { createAtmosphere } from './app/atmosphere';
import { createCurrentPlace } from './app/currentPlace';
import { installDebugHook } from './app/debugHook';
import { createDocentHost, createModelBounds } from './app/docentHost';
import { createDoorWalker } from './app/doorWalk';
import { createEffects } from './app/effects';
import { createEntry } from './app/entry';
import { startFrameLoop } from './app/frameLoop';
import { createGallery } from './app/gallery';
import { createInteraction } from './app/interaction';
import { createMuseumDoor } from './app/museumDoor';
import { openAddress } from './app/openAddress';
import { createPaintings } from './app/paintingKit';
import { createPassage } from './app/passage';
import { createPassageView } from './app/passageView';
import { createPlaces } from './app/places';
import { createPointing } from './app/pointing';
import { createPreferences } from './app/preferences';
import { createSalon } from './app/salon';
import { createScreens } from './app/screens';
import { listenShortcuts } from './app/shortcuts';
import { createStage } from './app/stage';
import { createState } from './app/state';
import { createTransit } from './app/transit';
import { createTravel } from './app/travel';
import { createTweens } from './app/tweens';
import { createWalkMarker } from './app/walkMarker';
import { createAudio } from './audio/audio';
import { applyDocumentLang, lang, t } from './i18n/lang';
import { catalog } from './data/catalog';
import { MUSEUMS, museumOf, salonCount, type MuseumId } from './data/museums';
import { createDocent, type Docent } from './docent/controller';
import './docent/docent.css';
import type { DocentScript } from './docent/script';
import { createExhibits } from './exhibits/exhibits';
import { createInspect } from './inspect/inspect';
import { createControls } from './player/controls';
import './style.css';
import { createStart } from './ui/start';
import { applyPageTheme, loadTheme } from './ui/theme';
import { buildDistrict } from './world/district';
import { buildDistrictPlan } from './world/districtPlan';
import { setAssetQuality } from './world/kit';
import { createPortal } from './world/portal';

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

function run(renderer: THREE.WebGLRenderer) {
  // ── 장면과 상태 ─────────────────────────────────────────────────────────────
  const stage = createStage(renderer);
  const { scene, camera, lighting, roomEnv } = stage;
  renderer.info.autoReset = false;
  const controls = createControls(camera, canvas);
  const exhibits = createExhibits(scene, catalog);
  exhibits.uploadTexture = (texture) => renderer.initTexture(texture);
  const audio = createAudio();
  const districtPlan = buildDistrictPlan();
  const district = buildDistrict(districtPlan);
  scene.add(district.group);
  controls.setWorld(districtPlan.walkable);
  controls.place(...districtPlan.spawn.position, districtPlan.spawn.yaw);
  const state = createState();
  const paintings = createPaintings(renderer);
  const place = createCurrentPlace(state, districtPlan, district);
  const tweens = createTweens();
  const effects = createEffects(renderer, stage, () =>
    screens.hud.showRoom(
      t('3D 화면을 그리지 못하고 있습니다', 'The 3D view is not drawing'),
      t('브라우저를 다시 시작하거나 다른 브라우저에서 열어 주세요', 'Please restart your browser or open the site in another browser'),
    ),
  );
  /** 문을 드나드는 동안 문틀 안에 비출 건너편 장소 */
  const portal = createPortal(effects.floatTarget);

  // ── 화면 글자와 도슨트 ──────────────────────────────────────────────────────
  // 서로를 부르는 모듈은 나중에 만들어지는 쪽을 함수로 감싸 넘긴다. 아래 함수들은 모두 만들어진 뒤에만 불린다.
  /** 조작을 받아도 되는지: 옮기는 중이거나 메뉴·살펴보기·도슨트 처음 안내가 떠 있으면 막는다 */
  const free = (): boolean => !state.busy && !screens.menu.isOpen && !inspect.isOpen && !docent.inviteOpen;
  const inspect = createInspect(
    renderer,
    () => {
      controls.enabled = free();
      screens.hud.setVisible(true);
      docent.refresh();
    },
    (next) => preferences.changeTheme(next),
  );
  const screens = createScreens({
    state,
    counts,
    districtPlan,
    controls,
    audio,
    inspect,
    free,
    actions: {
      enterMuseum: (id, walk) => museumDoor.enterMuseum(id, walk),
      exitMuseum: () => museumDoor.exitMuseum(),
      travel: (id) => travel.travel(id),
      travelTo: (x, z) => travel.travelTo(x, z),
      goArtStreet: () => passage.goArtStreet(),
      goDistrict: () => passage.goDistrict(),
      goToFloor: (index) => travel.goToFloor(index),
      goToRoom: (roomId) => travel.goToRoom(roomId),
      goToSpot: (x, z, roomId) => travel.goToSpot(x, z, roomId),
      interact: () => interaction.interact(),
      changeTheme: (next) => preferences.changeTheme(next),
      changeSound: (on) => preferences.changeSound(on),
      changeLang: (next) => entry.changeLang(next),
      applySettings: (next) => preferences.applySettings(next),
      pressDocent: () => docent.press(),
      menuTouched: () => docent.touched(),
    },
  });
  const { hud, menu, minimap, showPlace } = screens;
  const modelBounds = createModelBounds(exhibits);
  const docent: Docent = createDocent(
    createDocentHost({
      state,
      camera,
      controls,
      exhibits,
      audio,
      hud,
      inspect,
      paintings,
      tweens,
      modelBounds,
      free,
      transit: (change, ms) => transit(change, ms),
      openInspect: (id) => interaction.openInspect(id),
      openPicture: (id) => interaction.openPicture(id),
      inspectedId: () => interaction.inspectedId,
    }),
    script as DocentScript,
  );
  document.body.append(docent.root);
  /** 확인·촬영용 주소로 들어왔으면 처음 안내를 띄우지 않는다 */
  const invite = !['debug', 'shot', 'museum', 'floor', 'open', 'fps'].some((key) => params.has(key));

  // ── 장소와 이동 ─────────────────────────────────────────────────────────────
  const marker = createWalkMarker(scene);
  const pointing = createPointing({ state, canvas, camera, controls, exhibits, hud, marker, place });
  const transit = createTransit({ state, controls, screens, pointing, free });
  const atmosphere = createAtmosphere({ renderer, scene, lighting, roomEnv, state, controls, exhibits, district, hud });
  const salon = createSalon({ state, controls, paintings });
  const gallery = createGallery({ state, controls, screens, pointing, transit });
  const places = createPlaces({ state, scene, lighting, controls, exhibits, audio, districtPlan, district, menu, atmosphere, paintings, salon, gallery });
  const passage = createPassage({
    state,
    controls,
    district,
    inspect,
    docent,
    screens,
    place,
    places,
    gallery,
    transit,
    load: (onProgress) => loadArtStreet({ renderer, scene, state, paintings, minimap, menu, travelTo: (x, z) => travel.travelTo(x, z) }, onProgress),
  });
  const passageBeyond = createPassageView({ renderer, scene, camera, state, controls, district, atmosphere, floatTarget: effects.floatTarget, portal });
  const doorWalker = createDoorWalker({ renderer, scene, state, controls, audio, exhibits, district, atmosphere, tweens, portal });
  const museumDoor = createMuseumDoor({
    state,
    scene,
    controls,
    audio,
    docent,
    screens,
    pointing,
    districtPlan,
    district,
    paintings,
    salon,
    places,
    doorWalker,
    portal,
    tweens,
    transit,
    free,
    invite,
  });
  const travel = createTravel({ state, controls, docent, districtPlan, places, gallery, passage, transit });

  // ── 조작과 설정 ─────────────────────────────────────────────────────────────
  const interaction = createInteraction({ renderer, state, controls, exhibits, inspect, docent, screens, pointing, marker, place, paintings, salon, gallery, museumDoor });
  const preferences = createPreferences({ state, lighting, controls, exhibits, audio, district, inspect, docent, screens, marker, atmosphere, resize });
  const entry = createEntry({ state, canvas, camera, controls, audio, docent, screens, counts, paintings, salon, gallery, places, passage, travel: (id) => travel.travel(id), free });
  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    effects.resize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    doorWalker.resize();
    inspect.resize();
    entry.resize();
  }
  window.addEventListener('resize', resize);
  listenShortcuts({ state, controls, inspect, docent, screens, pointing, interaction, travel });

  // ── 시작 ────────────────────────────────────────────────────────────────────
  lighting.setQuality(state.settings.quality);
  setAssetQuality(state.settings.quality);
  district.setQuality(state.settings.quality);
  atmosphere.receiveSky();
  preferences.applySettings(state.settings);
  preferences.applyTheme(state.theme);
  resize();
  showPlace();

  const openPending = openAddress({ params, state, controls, exhibits, docent, screens, paintings, places, passage, entry, openInspect: (id) => interaction.openInspect(id) });
  if (params.has('debug')) {
    installDebugHook({
      renderer,
      state,
      controls,
      exhibits,
      inspect,
      docent,
      modelBounds,
      screens,
      effects,
      paintings,
      salon,
      gallery,
      passage,
      museumDoor,
      travel,
      pointing,
      interaction,
      frameMs: () => frames.averageMs(),
    });
  }
  const frames = startFrameLoop({
    renderer,
    scene,
    camera,
    lighting,
    state,
    controls,
    exhibits,
    audio,
    inspect,
    screens,
    marker,
    tweens,
    atmosphere,
    effects,
    pointing,
    salon,
    gallery,
    passage,
    doorWalker,
    passageBeyond,
    openPending,
    showFps: params.has('fps'),
  });
}
