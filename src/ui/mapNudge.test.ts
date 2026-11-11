// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NUDGE_WALK, createMapNudge } from './mapNudge';

beforeEach(() => {
  localStorage.clear();
});

describe('createMapNudge', () => {
  it('지도를 쓰지 않고 멀리 걸으면 한 번 알린다', () => {
    const onShow = vi.fn();
    const nudge = createMapNudge(onShow);
    nudge.walk(NUDGE_WALK - 1);
    expect(onShow).not.toHaveBeenCalled();
    nudge.walk(1);
    nudge.walk(NUDGE_WALK);
    expect(onShow).toHaveBeenCalledTimes(1);
  });

  it('지도로 옮겨 간 사람에게는 알리지 않는다', () => {
    const onShow = vi.fn();
    const nudge = createMapNudge(onShow);
    nudge.used();
    nudge.walk(NUDGE_WALK * 2);
    expect(onShow).not.toHaveBeenCalled();
  });

  it('한 번 알렸거나 지도를 써 본 사람에게는 다음 방문에도 알리지 않는다', () => {
    createMapNudge(vi.fn()).walk(NUDGE_WALK);
    const onShow = vi.fn();
    createMapNudge(onShow).walk(NUDGE_WALK);
    expect(onShow).not.toHaveBeenCalled();
  });
});
