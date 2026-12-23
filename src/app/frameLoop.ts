// 프레임마다 하는 일: 움직임 → 걷기 → 장소 바꾸기 → 지도·발소리 → 실내 → 가리키기 → 그리기. 이 차례를 지킨다.
import { Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Audio } from '../audio/audio';
import type { Exhibits } from '../exhibits/exhibits';
import { t } from '../i18n/lang';
import type { Inspect } from '../inspect/inspect';
import type { Controls } from '../player/controls';
import type { Lighting } from '../world/lighting';
import { floorAt, roomAt } from '../world/plan';
import type { Atmosphere } from './atmosphere';
import { renderBeyond, type Beyond } from './beyond';
import type { DoorWalker } from './doorWalk';
import type { Effects } from './effects';
import type { Gallery } from './gallery';
import type { Passage } from './passage';
import type { Pointing } from './pointing';
import type { Salon } from './salon';
import type { Screens } from './screens';
import type { AppState } from './state';
import type { Tweens } from './tweens';
import type { WalkMarker } from './walkMarker';

/** 이만큼(m) 걸을 때마다 발소리를 낸다 */
const STRIDE = 1.5;

export interface FrameLoop {
  /** 최근 120프레임의 프레임 시간(밀리초)의 평균 */
  averageMs(): number;
}

export function startFrameLoop(deps: {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  lighting: Lighting;
  state: AppState;
  controls: Controls;
  exhibits: Exhibits;
  audio: Audio;
  inspect: Inspect;
  screens: Screens;
  marker: WalkMarker;
  tweens: Tweens;
  atmosphere: Atmosphere;
  effects: Effects;
  pointing: Pointing;
  salon: Salon;
  gallery: Gallery;
  passage: Passage;
  doorWalker: DoorWalker;
  /** 통로 너머를 그려야 하면 그 내용 */
  passageBeyond: () => Beyond | null;
  /** 주소로 고른 유물이 다 왔으면 살펴보기를 열고 true */
  openPending: () => boolean;
  /** 프레임 수를 화면에 보일지 (?fps) */
  showFps: boolean;
}): FrameLoop {
  const { renderer, state, controls, exhibits, audio, inspect, screens, marker, tweens, lighting, effects, pointing, salon, gallery, passage, doorWalker, passageBeyond, openPending, showFps } = deps;
  const { hud, minimap, mapNudge, floorMap, showPlace } = screens;
  const frameTimes: number[] = [];
  const lastFeet = new Vector3().copy(controls.position);
  let walked = 0;
  let last = performance.now();
  let frames = 0;
  let fpsTime = 0;

  const countFps = (dt: number) => {
    frames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      hud.setFps(t(
        `${Math.round(frames / fpsTime)} fps · 그리기 ${renderer.info.render.calls}회 · 모델 ${exhibits.loadedCount}개`,
        `${Math.round(frames / fpsTime)} fps · ${renderer.info.render.calls} draw calls · ${exhibits.loadedCount} models`,
      ));
      frames = fpsTime = 0;
    }
  };

  /** 지도의 내 자리와, 예술의 거리에서 듣는 자리 */
  const updateMaps = () => {
    if (!state.inside && !state.street) minimap.update(controls.position.x, controls.position.z, controls.yaw);
    if (state.street) {
      // 갤러리의 방은 지도 밖이라, 방 안에서는 내 자리 표시를 들어온 문 앞에 둔다.
      const [mx, mz] = state.gallery ? [state.gallery.door.stand.position[0], state.gallery.door.stand.position[2]] : [controls.position.x, controls.position.z];
      for (const map of [state.street.maps.small, state.street.maps.large]) map.update(mx, mz, controls.yaw);
      audio.setListener(controls.position.x, controls.position.z, controls.yaw);
    }
  };

  /** 걸은 만큼 발소리를 내고, 지도로 옮겨 가는 법을 알릴 때를 잰다 */
  const countSteps = () => {
    const moved = Math.hypot(controls.position.x - lastFeet.x, controls.position.z - lastFeet.z);
    lastFeet.copy(controls.position);
    if (!state.busy && moved < 1) {
      walked += moved;
      if (!state.inside && !state.street) mapNudge.walk(moved);
      if (walked > STRIDE) {
        walked = 0;
        audio.step();
      }
    }
  };

  /** 박물관 안: 지금 층과 전시실을 맞추고, 가까운 유물을 불러온다 */
  const updateInterior = (dt: number) => {
    if (!state.inside) return;
    const { plan, museum } = state.inside;
    const nextFloor = floorAt(plan, controls.position.y);
    if (nextFloor !== state.floor) {
      state.floor = nextFloor;
      showPlace();
    }
    const nextRoom = roomAt(plan, controls.position.x, controls.position.z, controls.position.y);
    if (nextRoom && nextRoom !== state.room) {
      // 전시실에 들어서면 제목을 잠깐 보여 준다.
      if (state.room && nextRoom.title && nextRoom.kind !== 'core' && !state.busy) {
        hud.showRoom(nextRoom.title, nextRoom.subtitle || `${museum.name} · ${museum.floors[nextRoom.floor]?.title ?? ''}`);
      }
      state.room = nextRoom;
      salon.enterRoom(nextRoom);
    }
    floorMap.update(controls.position.x, controls.position.z, controls.yaw, state.floor, state.room?.id ?? null);
    exhibits.update(controls.position, dt);
  };

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    frameTimes.push(now - last);
    if (frameTimes.length > 120) frameTimes.shift();
    last = now;
    // 그리기 횟수는 지난 프레임의 것이라, 비우기 전에 읽는다.
    if (showFps) countFps(dt);
    renderer.info.reset();
    if (inspect.isOpen) {
      inspect.render();
      return;
    }
    tweens.update(dt);
    const lastX = controls.position.x;
    controls.update(dt);
    passage.watch(lastX);
    gallery.sync();
    lighting.follow(controls.position);
    updateMaps();
    countSteps();
    updateInterior(dt);
    if (!controls.walkTarget) marker.hide();
    if (controls.enabled && !state.busy) pointing.update();

    if (openPending()) return;
    // 건너편 장소를 같은 눈으로 따로 그려 둔다 (문틀이나 통로의 판이 이 그림을 비춘다).
    const through = doorWalker.beyond ?? passageBeyond();
    if (through) renderBeyond(through, dt, deps);
    effects.render(now);
  });
  return {
    averageMs: () => (frameTimes.length ? frameTimes.reduce((sum, one) => sum + one, 0) / frameTimes.length : 0),
  };
}
