// 지금 걷고 있는 장소(박물관 지구, 예술의 거리, 갤러리의 방, 박물관 안)의 걷는 공간·물체·쓸 수 있는 것.
import type { Object3D } from 'three';
import type { DistrictView } from '../world/district';
import type { DistrictPlan } from '../world/districtPlan';
import type { Interactable, Walkable } from '../world/types';
import type { AppState } from './state';

export interface CurrentPlace {
  world(): Walkable;
  /** 화면을 눌렀을 때 맞았는지 볼 물체들 */
  worldGroup(): Object3D;
  interactables(): Interactable[];
}

export function createCurrentPlace(state: AppState, districtPlan: DistrictPlan, district: DistrictView): CurrentPlace {
  const world = (): Walkable => (state.street ? state.street.plan.walkable : state.inside ? state.inside.plan.walkable : districtPlan.walkable);
  const worldGroup = (): Object3D => (state.street ? (state.gallery ? state.street.rooms.group : state.street.view.group) : state.inside ? state.inside.view.group : district.group);
  const interactables = (): Interactable[] =>
    state.street ? state.street.plan.interactables : state.inside ? state.inside.plan.interactables : districtPlan.interactables;
  return { world, worldGroup, interactables };
}
