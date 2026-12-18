// 살펴보기 화면의 키보드 조작: 방향키로 돌리거나(유물) 옮기고(그림), + − 로 확대·축소하고, 0 · Home 으로 처음 위치로 돌아온다.

export type InspectKey =
  | { kind: 'turn'; x: -1 | 0 | 1; y: -1 | 0 | 1 }
  | { kind: 'zoom'; dir: 1 | -1 }
  | { kind: 'reset' };

const KEYS: Record<string, InspectKey> = {
  ArrowLeft: { kind: 'turn', x: -1, y: 0 },
  ArrowRight: { kind: 'turn', x: 1, y: 0 },
  ArrowUp: { kind: 'turn', x: 0, y: -1 },
  ArrowDown: { kind: 'turn', x: 0, y: 1 },
  Equal: { kind: 'zoom', dir: 1 },
  NumpadAdd: { kind: 'zoom', dir: 1 },
  Minus: { kind: 'zoom', dir: -1 },
  NumpadSubtract: { kind: 'zoom', dir: -1 },
  Digit0: { kind: 'reset' },
  Numpad0: { kind: 'reset' },
  Home: { kind: 'reset' },
};

export function inspectKey(code: string): InspectKey | null {
  return KEYS[code] ?? null;
}

/** 한 번 누를 때 도는 각 (라디안) */
export const TURN_STEP = Math.PI / 18;
/** 한 번 누를 때의 확대 배율 */
export const ZOOM_STEP = 1.2;
/** 그림을 한 번에 옮기는 거리 (화면 픽셀) */
export const PAN_STEP = 60;

type Vec = { x: number; y: number; z: number };

/**
 * 카메라를 보는 점(target) 둘레로 돌리고 거리를 바꾼 새 자리를 준다.
 * theta 는 좌우(위에서 볼 때), phi 는 위아래로 도는 각이고, scale 은 거리에 곱한다(작을수록 가깝다).
 * 위아래는 꼭대기와 바닥을 넘지 않고, 거리는 min–max 를 벗어나지 않는다.
 */
export function orbitStep(position: Vec, target: Vec, theta: number, phi: number, scale: number, min: number, max: number): Vec {
  const dx = position.x - target.x;
  const dy = position.y - target.y;
  const dz = position.z - target.z;
  const radius = Math.hypot(dx, dy, dz);
  if (radius === 0) return { ...position };
  const EDGE = 0.05;
  const nextPhi = Math.min(Math.PI - EDGE, Math.max(EDGE, Math.acos(Math.min(1, Math.max(-1, dy / radius))) + phi));
  const nextTheta = Math.atan2(dx, dz) + theta;
  const nextRadius = Math.min(max, Math.max(min, radius * scale));
  const flat = Math.sin(nextPhi) * nextRadius;
  return {
    x: target.x + flat * Math.sin(nextTheta),
    y: target.y + Math.cos(nextPhi) * nextRadius,
    z: target.z + flat * Math.cos(nextTheta),
  };
}
