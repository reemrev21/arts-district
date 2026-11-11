// 풀 포기를 뿌릴 자리를 정한다: 잔디밭 가장자리 띠와 나무 밑동 둘레.
// 잔디밭이 포장과 만나는 곧은 선과, 나무 줄기가 땅에 꽂힌 자리를 풀이 가려 준다.
import type { Rect } from './types';

export interface TuftSpot {
  x: number;
  z: number;
  /** 크기 배율 */
  s: number;
}

export const MAX_TUFTS = 2500;
/** 잔디밭 가장자리에서 안쪽으로 띠가 놓이는 거리 (m) */
const BAND: [number, number] = [0.3, 1.2];
/** 가장자리 1 m 마다의 포기 수 */
const PER_METRE = 2.4;
const PER_TREE = 7;

export function tuftSpots(lawns: Rect[], trees: { x: number; z: number }[], rand: () => number): TuftSpot[] {
  const spots: TuftSpot[] = [];
  const size = () => 0.6 + rand() * 0.6;
  for (const tree of trees) {
    for (let i = 0; i < PER_TREE; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.25 + rand() * 0.4;
      spots.push({ x: tree.x + Math.cos(a) * r, z: tree.z + Math.sin(a) * r, s: size() });
    }
  }
  const edges: TuftSpot[] = [];
  for (const [x0, z0, x1, z1] of lawns) {
    const w = x1 - x0;
    const d = z1 - z0;
    if (Math.min(w, d) < BAND[1] * 2) continue;
    const perimeter = (w + d) * 2;
    const count = Math.round(perimeter * PER_METRE);
    for (let i = 0; i < count; i++) {
      // 둘레를 따라 한 점을 잡고 안쪽으로 들인다. 가장자리에 가까울수록 촘촘하다.
      let at = rand() * perimeter;
      const inset = BAND[0] + rand() ** 1.6 * (BAND[1] - BAND[0]);
      let x: number;
      let z: number;
      if (at < w) [x, z] = [x0 + at, z0 + inset];
      else if ((at -= w) < d) [x, z] = [x1 - inset, z0 + at];
      else if ((at -= d) < w) [x, z] = [x1 - at, z1 - inset];
      else [x, z] = [x0 + inset, z1 - (at - w)];
      // 모서리에서는 옆 변의 띠 밖으로 나가지 않게 한다.
      x = Math.min(x1 - BAND[0], Math.max(x0 + BAND[0], x));
      z = Math.min(z1 - BAND[0], Math.max(z0 + BAND[0], z));
      edges.push({ x, z, s: size() });
    }
  }
  // 한도를 넘으면 고르게 솎는다 (한 잔디밭만 비지 않게).
  const room = Math.max(0, MAX_TUFTS - spots.length);
  if (edges.length > room) {
    const step = edges.length / room;
    for (let i = 0; i < room; i++) spots.push(edges[Math.floor(i * step)]);
  } else spots.push(...edges);
  return spots.slice(0, MAX_TUFTS);
}
