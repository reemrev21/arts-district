// 마우스·터치 조작의 순수 계산: 탭 판정과, 눌러 둔 자리로 걸어가기 위한 입력.

const TAP_MOVE = 8;
const TAP_MS = 500;
const ARRIVE = 0.25;

/** 누른 뒤 뗄 때까지의 이동(px)과 시간(ms)으로 탭인지 끌기인지 가른다 */
export function isTap(dx: number, dy: number, ms: number): boolean {
  return Math.hypot(dx, dy) <= TAP_MOVE && ms <= TAP_MS;
}

/** pos 에서 target 으로 가기 위한 stepPlayer 입력 (x, z 평면). 다 왔으면 null */
export function steerToward(pos: [number, number], target: [number, number], yaw: number): { forward: number; right: number } | null {
  const dx = target[0] - pos[0];
  const dz = target[1] - pos[1];
  const distance = Math.hypot(dx, dz);
  if (distance < ARRIVE) return null;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { forward: (-sin * dx - cos * dz) / distance, right: (cos * dx - sin * dz) / distance };
}
