// 화면 글자와 지도: HUD, 메뉴, 미니맵, 층 미니맵, 전체 화면을 만들고, 누른 것을 앱의 동작(ScreenActions)에 잇는다.
import type { Audio } from '../audio/audio';
import type { MuseumId } from '../data/museums';
import type { Lang } from '../i18n/lang';
import type { Inspect } from '../inspect/inspect';
import type { Controls } from '../player/controls';
import { standAt } from '../player/stepPlayer';
import { createFloorMap, type FloorMap } from '../ui/floorMap';
import { createFullscreen, type Fullscreen } from '../ui/fullscreen';
import { createHud, type Hud } from '../ui/hud';
import { createMapNudge, type MapNudge } from '../ui/mapNudge';
import { createMenu, type Menu, type MenuTab } from '../ui/menu';
import { createMinimap, type Minimap } from '../ui/minimap';
import type { Settings } from '../ui/settings';
import type { Theme } from '../ui/theme';
import type { DistrictPlan } from '../world/districtPlan';
import { districtMapData, streetPosition } from './districtMap';
import { audible, type AppState } from './state';

/** 버튼과 지도가 시키는 일. 화면보다 나중에 만들어지는 모듈이 맡는다 */
export interface ScreenActions {
  enterMuseum(id: MuseumId, walk: boolean): Promise<void>;
  exitMuseum(): Promise<void>;
  /** 그 박물관 문 앞(거리)으로 간다 */
  travel(id: MuseumId): Promise<void>;
  travelTo(x: number, z: number): Promise<void>;
  goArtStreet(): Promise<boolean>;
  goDistrict(): Promise<void>;
  goToFloor(index: number): Promise<void>;
  goToRoom(roomId: string): Promise<void>;
  goToSpot(x: number, z: number, roomId: string): Promise<void>;
  interact(): void;
  changeTheme(next: Theme): void;
  changeSound(on: boolean): void;
  changeLang(next: Lang): void;
  applySettings(next: Settings): void;
  /** 상단 도슨트 버튼을 눌렀다 */
  pressDocent(): void;
  /** 관람객이 메뉴를 열려고 했다 (도슨트가 투어를 멈춘다) */
  menuTouched(): void;
}

export interface Screens {
  hud: Hud;
  menu: Menu;
  minimap: Minimap;
  mapNudge: MapNudge;
  floorMap: FloorMap;
  fullscreen: Fullscreen;
  openMenu(tab: MenuTab): void;
  /** 지금 있는 곳(박물관, 층, 전시실, 거리)을 지도·메뉴·왼쪽 위 이름에 맞춘다 */
  showPlace(): void;
}

export function createScreens(deps: {
  state: AppState;
  /** 박물관별 유물 수 */
  counts: Record<MuseumId, number>;
  districtPlan: DistrictPlan;
  controls: Controls;
  audio: Audio;
  inspect: Inspect;
  /** 조작을 받아도 되는지 */
  free: () => boolean;
  actions: ScreenActions;
}): Screens {
  const { state, counts, districtPlan, controls, audio, inspect, free, actions } = deps;
  const openMenu = (tab: MenuTab) => {
    actions.menuTouched();
    if (!state.entered || state.busy || inspect.isOpen) return;
    controls.enabled = false;
    audio.setMuted(true);
    hud.setPrompt(null);
    menu.setPosition(...streetPosition(state, controls));
    // 방은 걸어 다니는 동안 바뀌므로, 열 때 지금 있는 전시실을 다시 알려 준다.
    menu.setPlace(state.inside?.museum ?? null, state.floor, state.inside?.rooms ?? [], state.room?.id ?? null);
    menu.open(tab);
  };

  const mapData = districtMapData(districtPlan);
  const minimap = createMinimap({
    map: mapData,
    onMuseum: (id) => {
      mapNudge.used();
      void actions.travel(id);
    },
    onSpot: (x, z) => {
      mapNudge.used();
      void actions.travelTo(x, z);
    },
    onArtStreet: () => {
      mapNudge.used();
      void actions.goArtStreet();
    },
    canStand: (x, z) => standAt(districtPlan.walkable, x, z) !== null,
  });
  // 지도나 바로가기를 쓰지 않고 거리를 계속 걷는 사람에게, 지도를 눌러 옮겨 갈 수 있다고 한 번 알린다.
  const mapNudge = createMapNudge(() => minimap.nudge());

  const floorMap = createFloorMap({
    onSpot: (x, z, roomId) => void actions.goToSpot(x, z, roomId),
    onFloor: (index) => void actions.goToFloor(index),
  });

  // 전체 화면: 상단 버튼과 F 키로 켜고 끈다. Esc 나 브라우저 메뉴로 끝나도 버튼이 따라 바뀐다.
  const fullscreen = createFullscreen((active) => hud.setFullscreen(active));
  const hud = createHud({
    onFullscreen: fullscreen.supported ? () => fullscreen.toggle() : undefined,
    minimap: minimap.element,
    floorMap: floorMap.element,
    theme: state.theme,
    onTheme: (next) => actions.changeTheme(next),
    sound: audible(state),
    onSound: (next) => actions.changeSound(next),
    onMenu: () => openMenu('map'),
    onMap: () => openMenu('map'),
    onGuide: () => openMenu('guide'),
    onDocent: () => actions.pressDocent(),
    counts,
    onEnter: (id) => {
      mapNudge.used();
      void actions.enterMuseum(id, false);
    },
    onTravel: (id) => {
      mapNudge.used();
      void actions.travel(id);
    },
    onExit: () => void (state.street ? actions.goDistrict() : actions.exitMuseum()),
    onArtStreet: () => void actions.goArtStreet(),
    onInteract: () => actions.interact(),
    onLang: (next) => actions.changeLang(next),
  });

  const menu = createMenu({
    map: mapData,
    counts,
    settings: state.settings,
    onSettings: (next) => actions.applySettings(next),
    onLang: (next) => actions.changeLang(next),
    onClose: () => {
      audio.setMuted(false);
      controls.enabled = free();
    },
    onTravel: (id) => {
      menu.close();
      mapNudge.used();
      void actions.travel(id);
    },
    onEnter: (id) => {
      menu.close();
      mapNudge.used();
      void actions.enterMuseum(id, false);
    },
    onArtStreet: () => {
      menu.close();
      mapNudge.used();
      void actions.goArtStreet();
    },
    onFloor: (index) => {
      menu.close();
      void actions.goToFloor(index);
    },
    onRoom: (roomId) => {
      menu.close();
      void actions.goToRoom(roomId);
    },
    onExit: () => {
      menu.close();
      void actions.exitMuseum();
    },
  });

  const showPlace = () => {
    // 같은 자리에서 거리에서는 지구 지도를, 박물관 안에서는 지금 층의 평면도를 보여 준다.
    minimap.setVisible(!state.inside && !state.street);
    if (state.art) state.art.maps.box.hidden = !state.street || Boolean(state.gallery);
    floorMap.setPlan(state.inside?.plan ?? null);
    if (state.inside) floorMap.update(controls.position.x, controls.position.z, controls.yaw, state.floor, state.room?.id ?? null);
    hud.setPlace(state.inside?.museum ?? null, state.floor, Boolean(state.street), state.gallery ?? undefined);
    menu.setPlace(state.inside?.museum ?? null, state.floor, state.inside?.rooms ?? [], state.room?.id ?? null);
  };
  return { hud, menu, minimap, mapNudge, floorMap, fullscreen, openMenu, showPlace };
}
