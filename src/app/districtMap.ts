// 박물관 지구 지도: 메뉴와 미니맵이 함께 그리는 자료와, 지도에 찍을 자리.
import { MUSEUMS, type DistrictId, type MuseumDef } from '../data/museums';
import type { Controls } from '../player/controls';
import type { MapData } from '../ui/menu';
import { BOUNDS, PLAZA, POOL, ROAD, SITES, arrival, type DistrictPlan } from '../world/districtPlan';
import { PASSAGE } from '../world/passagePlan';
import { placeRect, type Rect } from '../world/types';
import type { AppState } from './state';

/** 박물관 지구에 건물이 있는 박물관인지 (회화관은 예술의 거리에 있다) */
export const isDistrict = (museum: MuseumDef): museum is MuseumDef & { id: DistrictId } => !museum.paintings;

const siteRect = (id: DistrictId): Rect => {
  const site = SITES[id];
  const all = site.footprint.map((rect) => placeRect(site.placement, rect));
  return [Math.min(...all.map((r) => r[0])), Math.min(...all.map((r) => r[1])), Math.max(...all.map((r) => r[2])), Math.max(...all.map((r) => r[3]))];
};

export const districtMapData = (districtPlan: DistrictPlan): MapData => ({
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
});

/** 지도에 찍을 자리: 실내에 있으면 그 박물관 문 앞 */
export const streetPosition = (state: AppState, controls: Controls): [number, number] => {
  if (!state.inside) return [controls.position.x, controls.position.z];
  // 회화관은 예술의 거리에 있으므로 지구 지도에서는 거리로 가는 통로 입구에 찍는다.
  if (!isDistrict(state.inside.museum)) return [PASSAGE.x0 - 6, (PASSAGE.z0 + PASSAGE.z1) / 2];
  const at = arrival(state.inside.museum.id).position;
  return [at[0], at[2]];
};
