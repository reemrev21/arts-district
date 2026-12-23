// 거리에 들어서기: 시작 화면, 거리 주소(/district), 언어를 바꾸느라 다시 연 뒤 서 있던 자리로 돌아가기.
import type { PerspectiveCamera } from 'three';
import type { Audio } from '../audio/audio';
import { museumById, type MuseumId } from '../data/museums';
import type { Docent } from '../docent/controller';
import { lang, switchLang, type Lang } from '../i18n/lang';
import type { Controls } from '../player/controls';
import { DISTRICT_PATH, isDistrictPath, saveResume, type Resume } from '../route';
import { createStart } from '../ui/start';
import { titleView } from '../world/districtPlan';
import { floorAt, roomAt } from '../world/plan';
import type { Gallery } from './gallery';
import type { Paintings } from './paintingKit';
import type { Passage } from './passage';
import type { Places } from './places';
import type { Salon } from './salon';
import type { Screens } from './screens';
import { audible, type AppState } from './state';

export interface Entry {
  /** 주소가 거리(/district)를 가리키는지 */
  readonly atDistrictPath: boolean;
  /** 시작 화면을 연다: ATELIER 앞 광장에서 입구를 비스듬히 보는 자리에 서고, 들어가면 거기서 걷기 시작한다 */
  showStart(): void;
  openDistrict(at: Resume | null): Promise<void>;
  changeLang(next: Lang): void;
  /** 창 크기가 바뀌었다: 시작 화면이 떠 있으면 보는 방향을 다시 잡는다 */
  resize(): void;
}

export function createEntry(deps: {
  state: AppState;
  canvas: HTMLCanvasElement;
  camera: PerspectiveCamera;
  controls: Controls;
  audio: Audio;
  docent: Docent;
  screens: Screens;
  /** 박물관별 유물 수 */
  counts: Record<MuseumId, number>;
  paintings: Paintings;
  salon: Salon;
  gallery: Gallery;
  places: Places;
  passage: Passage;
  travel: (id: MuseumId) => Promise<void>;
  /** 조작을 받아도 되는지 */
  free: () => boolean;
}): Entry {
  const { state, canvas, camera, controls, audio, docent, screens, counts, paintings, salon, gallery, places, passage, travel, free } = deps;
  const { hud, showPlace } = screens;
  /** 시작 화면이 떠 있는 동안: ATELIER 앞 광장에서 입구를 비스듬히 보고, 창 크기가 바뀌면 그 방향을 다시 잡는다 */
  let titled = false;
  const placeTitle = () => {
    const view = titleView(window.innerWidth / Math.max(1, window.innerHeight), camera.fov);
    controls.place(...view.position, view.yaw, view.pitch);
  };
  /** 주소가 거리(/district)를 가리키는지. 뒤로·앞으로 가기로 주소만 바뀌면 다시 열어 그 화면을 보인다 */
  let atDistrictPath = isDistrictPath(location.pathname);
  /** 거리에 들어선다. again 이면 언어를 바꾸느라 다시 연 것이라 처음 안내(조작법, 소리 권하기)를 띄우지 않는다 */
  const enterStreet = (again = false) => {
    state.entered = true;
    titled = false;
    start.hide();
    hud.setVisible(true);
    if (!again) {
      hud.setHint(true);
      // 소리를 꺼 둔 사람에게는 권하지 않는다.
      if (audible(state)) hud.showSound();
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
    state.busy = true;
    controls.enabled = false;
    try {
      if (at.place === 'artstreet') {
        passage.gate.want();
        passage.showBand();
        if (!(await passage.gate.whenReady()) || !state.art) return;
        places.showArtStreet();
        controls.place(x, y, z, at.yaw, at.pitch);
        gallery.sync();
      } else if (museum) {
        // 회화관은 그림 목록을 받은 뒤에 연다(받지 못하면 빈 벽).
        if (museum.paintings) await paintings.load();
        places.loadInterior(museum);
        controls.place(x, y, z, at.yaw, at.pitch);
        state.floor = floorAt(state.inside!.plan, y);
        state.room = roomAt(state.inside!.plan, x, z, y);
        salon.enterRoom(state.room);
        docent.entered({ invite: false });
      }
      showPlace();
    } finally {
      state.busy = false;
      controls.enabled = free();
      passage.showBand();
    }
  };
  /**
   * 거리 안에서 언어를 바꾼다: 서 있는 곳과 자리를 적어 두고 다시 연다.
   * 주소가 /district 이므로 다시 열어도 시작 화면이 아니라 그 자리로 돌아온다.
   */
  function changeLang(next: Lang) {
    if (next === lang) return;
    if (state.entered) {
      const { x, y, z } = controls.position;
      saveResume({ place: state.inside?.museum.id ?? (state.street ? 'artstreet' : 'district'), position: [x, y, z], yaw: controls.yaw, pitch: controls.pitch });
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
    if (state.entered) audio.start();
  });
  return {
    get atDistrictPath() {
      return atDistrictPath;
    },
    showStart,
    openDistrict,
    changeLang,
    resize() {
      if (titled) placeTitle();
    },
  };
}
