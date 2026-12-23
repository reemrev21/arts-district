// 가리키기: 화면의 한 점이나 가까운 자리에서 쓸 수 있는 것을 찾아, 이름과 안내를 보이고 E 키로 할 일을 정한다.
import * as THREE from 'three';
import { catalog, type ExhibitInfo } from '../data/catalog';
import { TAP_DISTANCE, type Exhibits } from '../exhibits/exhibits';
import { inspectLabel } from '../i18n/words';
import type { Controls } from '../player/controls';
import type { Hud } from '../ui/hud';
import type { Interactable } from '../world/types';
import type { CurrentPlace } from './currentPlace';
import type { AppState } from './state';
import type { WalkMarker } from './walkMarker';

/** 이 거리 안의 유물은 조준하지 않아도 살펴볼 수 있다 */
const NEAR_EXHIBIT = 3.2;

/** E 키나 안내를 눌렀을 때 할 일 */
export type PointedAction = { kind: 'exhibit'; id: string } | { kind: 'thing'; thing: Interactable };

export interface Pointing {
  readonly action: PointedAction | null;
  /** 화면의 한 점이 가리키는 것: 유물이거나, 건물·거리의 한 지점 */
  lookAt(point: THREE.Vector2): { info: ExhibitInfo; wall: null } | { info: null; wall: THREE.Intersection | null };
  /** 프레임마다: 가리키는 유물을 밝히고 이름과 안내를 맞춘다 */
  update(): void;
  /** 장소를 옮기거나 살펴보기를 열 때: 표시와 안내를 모두 지운다 */
  clear(): void;
}

export const flatDistance = (a: [number, number, number], x: number, z: number) => Math.hypot(a[0] - x, a[2] - z);

export function createPointing(deps: {
  state: AppState;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  controls: Controls;
  exhibits: Exhibits;
  hud: Hud;
  marker: WalkMarker;
  place: CurrentPlace;
}): Pointing {
  const { state, canvas, camera, controls, exhibits, hud, marker, place } = deps;
  const raycaster = new THREE.Raycaster();
  const center = new THREE.Vector2(0, 0);
  let targetId: string | null = null;
  /** E 키나 안내를 눌렀을 때 할 일 */
  let action: PointedAction | null = null;

  const opaque = (hit: THREE.Intersection) => {
    const material = (hit.object as THREE.Mesh).material as THREE.Material | THREE.Material[];
    return !(Array.isArray(material) ? material[0] : material)?.transparent;
  };
  const lookAt = (point: THREE.Vector2): ReturnType<Pointing['lookAt']> => {
    raycaster.setFromCamera(point, camera);
    raycaster.far = state.inside ? 60 : 120;
    const wall = raycaster.intersectObject(place.worldGroup(), true).find(opaque) ?? null;
    const exhibit = state.inside ? exhibits.pickHit(raycaster, TAP_DISTANCE) : null;
    if (exhibit && (!wall || wall.distance > exhibit.distance)) return { info: exhibit.info, wall: null };
    return { info: null, wall };
  };

  /** 가까이 있어서 쓸 수 있는 것 가운데 가장 가까운 것 */
  const nearestThing = (): { thing: Interactable; distance: number } | null => {
    const { x, y, z } = controls.position;
    let best: { thing: Interactable; distance: number } | null = null;
    for (const thing of place.interactables()) {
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
    if (state.inside && !exhibitId) {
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

  /** 마우스가 가리키는 유물을 밝히고 이름을 보여 준다 */
  const update = () => {
    const hover = controls.hover;
    const info = hover && state.inside ? lookAt(hover).info : null;
    if ((info?.id ?? null) !== targetId) {
      targetId = info?.id ?? null;
      hud.setTarget(info ? info.titleLocal : null);
      canvas.classList.toggle('is-pointing', Boolean(info));
    }
    updateAction(targetId);
    if (state.quiet) hud.setPrompt(null);
    exhibits.highlight(!state.quiet && action?.kind === 'exhibit' ? action.id : null);
  };

  const clearPointing = () => {
    marker.hide();
    targetId = null;
    exhibits.highlight(null);
    hud.setTarget(null);
    hud.setPrompt(null);
    canvas.classList.remove('is-pointing');
  };
  return {
    get action() {
      return action;
    },
    lookAt,
    update,
    clear: clearPointing,
  };
}
