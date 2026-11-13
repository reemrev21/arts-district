// 박물관 지구와 예술의 거리를 잇는 통로: 지구 좌표로 본 자리와, 두 장소의 좌표를 오가는 계산 (순수 계산).
// 거리의 좌표는 통로를 나선 자리가 원점이다(artStreetPlan.ts). 지구에서는 차도 동쪽 끝의 건물 밑으로 통로가 난다.
import type { Box, Rect } from './types';

/** 지구 좌표의 통로. swapX 는 장소가 바뀌는 면(거리 좌표로는 x = −6) */
export const PASSAGE = { x0: 92, x1: 104, z0: 32, z1: 37, height: 4.5, swapX: 98, building: [92, 23, 104, 45] as Rect, buildingHeight: 16 };
/** 거리의 원점이 놓이는 지구 좌표 */
export const STREET_OFFSET: [number, number, number] = [104, 0, 34.5];
export const toStreet = (x: number, z: number): [number, number] => [x - STREET_OFFSET[0], z - STREET_OFFSET[2]];
export const toDistrict = (x: number, z: number): [number, number] => [x + STREET_OFFSET[0], z + STREET_OFFSET[2]];

/** 입구에서 30m 안이면 에셋을 받기 시작한다 */
export function nearPassage(x: number, z: number): boolean {
  return Math.hypot(x - PASSAGE.x0, z - (PASSAGE.z0 + PASSAGE.z1) / 2) <= 30;
}

/** 면을 넘었는가: 지난 프레임과 이번 프레임의 x 로 본다. 'east' 는 지구→거리, 'west' 는 거리→지구 */
export function crossing(prevX: number, x: number, swapX: number): 'east' | 'west' | null {
  if (prevX < swapX && x >= swapX) return 'east';
  if (prevX >= swapX && x < swapX) return 'west';
  return null;
}

/** 철문의 충돌 상자를 열거나(땅 밑으로 내린다) 닫는다. 상자는 걷는 계획의 충돌 목록에 든 그것을 그대로 고친다 */
export function setGateBox(gate: Box, open: boolean): void {
  gate.min[1] = open ? -20 : 0;
  gate.max[1] = open ? -20 + PASSAGE.height : PASSAGE.height;
}
