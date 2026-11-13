// 그림을 자리에 맞추는 계산. three.js 에 의존하지 않는다.

export interface Area {
  width: number;
  height: number;
}

/**
 * 비율(가로 ÷ 세로)을 지킨 채 자리 안에 들어가는 가장 큰 크기. margin 은 네 변에 남기는 가장자리다.
 * 그림은 자르거나 늘이지 않는다. 쓸 수 없는 값이면 크기 0 을 돌려준다.
 */
export function fitInside(aspect: number, area: Area, margin = 0): Area {
  const width = area.width - margin * 2;
  const height = area.height - margin * 2;
  if (!(aspect > 0) || !Number.isFinite(aspect) || !(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  return width / height > aspect ? { width: height * aspect, height } : { width, height: width / aspect };
}

/**
 * 그림을 받칠 바탕 화폭의 폭: 그림이 자리의 높이를 채우도록 넓히되, area.width(구운 습작을 덮는 폭)보다 좁지 않고 widest 를 넘지 않는다.
 */
export function mountWidth(aspect: number, area: Area, widest: number, margin = 0): number {
  const wanted = (area.height - margin * 2) * aspect + margin * 2;
  if (!Number.isFinite(wanted)) return area.width;
  return Math.max(area.width, Math.min(Math.max(widest, area.width), wanted));
}
