// 그림 살펴보기의 확대·이동 셈. 그림은 돌리지 않고, 끌어서 옮기고 확대만 한다.
// 길이는 모두 화면 픽셀(CSS px)이고, x·y 는 보이는 자리의 가운데에서 그림 가운데까지의 거리다.

export interface Size {
  w: number;
  h: number;
}

export interface PictureState {
  /** 기준 크기(picture)의 한 픽셀이 화면에서 차지하는 픽셀 수 */
  zoom: number;
  x: number;
  y: number;
}

/** 그림 전체가 보이는 가장 큰 배율. margin 은 가로·세로에서 각각 비워 둘 길이. */
export function fitZoom(picture: Size, view: Size, margin = 0): number {
  const w = Math.max(1, view.w - margin);
  const h = Math.max(1, view.h - margin);
  return Math.min(w / Math.max(1, picture.w), h / Math.max(1, picture.h));
}

/**
 * 가장 크게 볼 수 있는 배율: 받은 그림(너비 textureWidth)의 한 픽셀이 화면 두 픽셀이 될 때까지.
 * 그림이 작아서 맞춤 배율이 그보다 크면 맞춤 배율이다.
 */
export function maxZoom(picture: Size, textureWidth: number, fit: number): number {
  return Math.max(fit, (2 * textureWidth) / Math.max(1, picture.w));
}

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

/** 그림이 자리보다 작은 방향은 가운데에 두고, 큰 방향은 가장자리가 자리 안으로 들어오지 않게 한다. */
export function clampPan(state: PictureState, picture: Size, view: Size): PictureState {
  const overX = Math.max(0, (picture.w * state.zoom - view.w) / 2);
  const overY = Math.max(0, (picture.h * state.zoom - view.h) / 2);
  return { zoom: state.zoom, x: clamp(state.x, overX) + 0, y: clamp(state.y, overY) + 0 };
}

/** at(자리 가운데에서 잰 화면 위의 점) 아래의 그림이 그대로 있도록 factor 배 확대·축소한다. */
export function zoomAt(
  state: PictureState,
  factor: number,
  at: { x: number; y: number },
  picture: Size,
  view: Size,
  limits: { min: number; max: number },
): PictureState {
  if (!Number.isFinite(factor) || factor <= 0) return state;
  const zoom = Math.min(limits.max, Math.max(limits.min, state.zoom * factor));
  const ratio = zoom / state.zoom;
  return clampPan({ zoom, x: at.x - (at.x - state.x) * ratio, y: at.y - (at.y - state.y) * ratio }, picture, view);
}
