// 도슨트와 앱을 잇는다: 투어 로직은 src/docent 에 있고, 여기서는 이동·전환·살펴보기·소리를 그쪽이 쓰는 모양(DocentHost)으로 내준다.
import * as THREE from 'three';
import type { Audio } from '../audio/audio';
import { catalog } from '../data/catalog';
import type { DocentHost } from '../docent/controller';
import type { ModelBounds } from '../docent/view';
import type { Exhibits } from '../exhibits/exhibits';
import type { Inspect } from '../inspect/inspect';
import type { Controls } from '../player/controls';
import type { Hud } from '../ui/hud';
import { floorAt, hungBounds } from '../world/plan';
import type { Paintings } from './paintingKit';
import { audible, type AppState } from './state';
import type { Tweens } from './tweens';

/** 불러온 유물 모델의 실제 경계(월드 좌표)를 재는 함수. 아직 없으면 null 을 준다 */
export function createModelBounds(exhibits: Exhibits): (id: string) => ModelBounds | null {
  const modelBox = new THREE.Box3();
  return (id) => {
    const object = exhibits.getObject(id);
    if (!object || modelBox.setFromObject(object).isEmpty()) return null;
    const center = modelBox.getCenter(new THREE.Vector3()).toArray();
    return { center, size: modelBox.getSize(new THREE.Vector3()).toArray() };
  };
}

export function createDocentHost(deps: {
  state: AppState;
  camera: THREE.PerspectiveCamera;
  controls: Controls;
  exhibits: Exhibits;
  audio: Audio;
  hud: Hud;
  inspect: Inspect;
  paintings: Paintings;
  tweens: Tweens;
  modelBounds: (id: string) => ModelBounds | null;
  /** 조작을 받아도 되는지 */
  free: () => boolean;
  /** 화면을 덮은 동안 장소를 바꾼다 */
  transit: (change: () => void, ms?: number) => Promise<void>;
  openInspect: (id: string) => void;
  openPicture: (id: string) => void;
  /** 살펴보기에 마지막으로 열어 둔 유물이나 회화관의 그림 */
  inspectedId: () => string | null;
}): DocentHost {
  const { state, camera, controls, exhibits, audio, hud, inspect, paintings, tweens, modelBounds, free, transit, openInspect, openPicture, inspectedId } = deps;
  const look = new THREE.Euler(0, 0, 0, 'YXZ');
  /** 도슨트가 찾는 자리: 유물의 전시대, 회화관에서는 벽에 건 그림의 자리 */
  const stopSlot = (id: string) => exhibits.slotOf(id) ?? state.inside?.plan.slots.find((slot) => slot.display === 'hung' && slot.artifactId === id) ?? null;
  return {
    museum: () => state.inside?.museum.id ?? null,
    roomId: () => state.room?.id ?? null,
    busy: () => state.busy,
    slotOf: stopSlot,
    slots: () => state.inside?.plan.slots ?? [],
    roomRect: (id) => state.inside?.plan.rooms.find((one) => one.id === id)?.rect ?? null,
    colliders: () => state.inside?.plan.colliders ?? [],
    // 회화관에서는 벽에 건 그림의 판과 그림 목록으로 답한다
    bounds: (id) => {
      const slot = stopSlot(id);
      return (slot && hungBounds(slot)) ?? modelBounds(id);
    },
    info: (id) => catalog.find((one) => one.id === id) ?? paintings.current?.infos.find((one) => one.id === id) ?? null,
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
        if (state.inside) state.floor = floorAt(state.inside.plan, spot.y);
      }, 320),
    tween: (seconds, step) => {
      let stopped = false;
      const guarded = (k: number) => !stopped && step(k);
      const done = tweens.tween(seconds, guarded);
      // 멈추면 다음 프레임에 목록에서 빠지고 done 도 끝난다(step 은 더 부르지 않는다)
      const stop = () => {
        stopped = true;
        tweens.finish(guarded);
      };
      return { done, stop };
    },
    openInspect: (id) => (state.inside?.museum.paintings ? openPicture(id) : openInspect(id)),
    closeInspect: () => inspect.close(),
    inspecting: () => inspect.isOpen,
    inspected: () => (inspect.isOpen ? inspectedId() : null),
    duck: (on) => audio.setDucked(on),
    audible: () => audible(state),
    volume: () => state.settings.volume,
    reducedMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
    setButton: (mode) => hud.setDocent(mode),
    setQuiet: (on) => {
      state.quiet = on;
      if (!on) return;
      hud.setHint(false);
      hud.setPrompt(null);
    },
    inviteClosed: () => (controls.enabled = free()),
  };
}
