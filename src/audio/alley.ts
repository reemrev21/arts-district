// 예술의 거리의 골목 음악이 걷는 사람에게 얼마나 크게, 어느 쪽에서 들리는지.

/** 이 안에서는 가장 크게 들린다 (m) */
const NEAR = 3;
/** 이 밖에서는 들리지 않는다 (m) */
const FAR = 60;

/** 골목 음악의 크기(0~1): 3m 안에서 1, 멀수록 작아져 60m 밖은 0. 큰길에서는 희미하다 */
export function alleyLevel(distance: number): number {
  if (distance <= NEAR) return 1;
  if (distance >= FAR) return 0;
  // 거리에 따라 줄고, 끝에 가까울수록 한 번 더 줄여 60m 에서 끊김 없이 0 이 된다.
  const t = (distance - NEAR) / (FAR - NEAR);
  return (NEAR / distance) ** 0.7 * (1 - t * t);
}

/** 왼쪽 −1 ~ 오른쪽 1. 앞은 (−sin yaw, −cos yaw), 오른쪽은 (cos yaw, −sin yaw) 다. */
export function alleyPan(listener: { x: number; z: number; yaw: number }, source: { x: number; z: number }): number {
  const dx = source.x - listener.x;
  const dz = source.z - listener.z;
  const distance = Math.hypot(dx, dz);
  if (distance === 0) return 0;
  const side = (dx * Math.cos(listener.yaw) - dz * Math.sin(listener.yaw)) / distance;
  // 바로 곁에서는 고개를 조금만 돌려도 좌우가 뒤집히므로 가운데로 모은다.
  return side * Math.min(1, distance / 2) || 0;
}
