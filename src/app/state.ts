// 앱의 여러 모듈이 함께 보는 상태: 지금 어디에 있고, 무엇을 하는 중이며, 설정이 어떤지.
// main.ts 가 하나를 만들어 필요한 모듈에 넘긴다. 한 모듈만 쓰는 상태는 그 모듈 안에 둔다.
import type { MuseumDef } from '../data/museums';
import type { GuideRoom } from '../ui/menu';
import { loadSettings, loadSound, type Settings } from '../ui/settings';
import { loadTheme, type Theme } from '../ui/theme';
import type { ArtStreetView } from '../world/artStreet';
import type { StreetPictures } from '../world/artStreetPictures';
import type { ArtStreetPlan } from '../world/artStreetPlan';
import type { GalleryRoom } from '../world/galleryPlan';
import type { GalleryRoomsView } from '../world/galleryRoom';
import type { InteriorView } from '../world/interior';
import type { InteriorPlan, PlanRoom } from '../world/plan';
import type { Environment } from '../world/types';

/** 들어가 있는 박물관 */
export interface Inside {
  museum: MuseumDef;
  plan: InteriorPlan;
  view: InteriorView;
  rooms: GuideRoom[];
}

type StreetMap = ReturnType<typeof import('../ui/streetMap').createStreetMap>;

/** 받아 둔 예술의 거리 */
export interface ArtStreet {
  plan: ArtStreetPlan;
  view: ArtStreetView;
  env: Environment;
  /** 거리 지도: 미니맵 자리의 작은 것(box 에 담긴다)과 메뉴의 큰 것 */
  maps: { box: HTMLElement; small: StreetMap; large: StreetMap };
  /** 거리에 건 그림과 그 정보. 그림 목록을 받지 못했으면 null(구운 습작만 보인다) */
  pictures: { hung: StreetPictures; hangRoom: (room: GalleryRoom) => StreetPictures } | null;
  /** 작은 갤러리의 방들과, (x, z) 가 든 방을 찾는 함수 */
  rooms: GalleryRoomsView;
  roomAt: (x: number, z: number) => GalleryRoom | null;
}

export interface AppState {
  theme: Theme;
  settings: Settings;
  /** 상단 소리 버튼: 끄면 음량 설정은 그대로 두고 소리만 멈춘다 */
  soundOn: boolean;
  /** 시작 화면을 지나 거리에 들어섰는지 */
  entered: boolean;
  /** 장소를 옮기는 중 (문이 열리고 화면이 덮였다 걷히는 동안) */
  busy: boolean;
  inside: Inside | null;
  floor: number;
  room: PlanRoom | null;
  /** 받아 둔 예술의 거리. 한 번 받으면 박물관 지구로 돌아와도 버리지 않는다. */
  art: ArtStreet | null;
  /** 지금 예술의 거리에 있으면 그곳(art 와 같은 것). 있으면 박물관 지구 대신 이곳을 걷는다. */
  street: ArtStreet | null;
  /** 지금 들어와 있는 작은 갤러리의 방 */
  gallery: GalleryRoom | null;
  /** 도슨트가 말하는 동안 "○○ 살펴보기" 안내와 조작 도움말을 숨긴다 */
  quiet: boolean;
}

export const createState = (): AppState => ({
  theme: loadTheme(),
  settings: loadSettings(),
  soundOn: loadSound(),
  entered: false,
  busy: false,
  inside: null,
  floor: 0,
  room: null,
  art: null,
  street: null,
  gallery: null,
  quiet: false,
});

/** 실제로 소리가 나는지: 버튼이 꺼져 있거나 음량이 0 이면 꺼진 것으로 보인다 */
export const audible = (state: AppState): boolean => state.soundOn && state.settings.volume > 0;
