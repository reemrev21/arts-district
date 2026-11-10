export type Vec3 = [number, number, number];

/**
 * 임의 크기·위치의 모델을 전시대에 올리기 위한 변환을 구한다.
 * 가장 긴 변이 targetSize 가 되게 하고, 바닥 중심이 원점에 오게 한다 (p' = p * scale + offset).
 */
export function fitTransform(box: { min: Vec3; max: Vec3 }, targetSize: number): { scale: number; offset: Vec3 } {
  const longest = Math.max(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]);
  if (!Number.isFinite(longest) || ![...box.min, ...box.max].every(Number.isFinite)) return { scale: 1, offset: [0, 0, 0] };
  const scale = longest > 1e-9 ? targetSize / longest : 1;
  return {
    scale,
    offset: [(-(box.min[0] + box.max[0]) / 2) * scale, -box.min[1] * scale, (-(box.min[2] + box.max[2]) / 2) * scale],
  };
}
