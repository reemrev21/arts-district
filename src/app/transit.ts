// 화면을 덮은 동안 장소를 바꾸는 전환. 그동안에는 조작을 받지 않는다.
import type { Controls } from '../player/controls';
import type { Pointing } from './pointing';
import type { Screens } from './screens';
import type { AppState } from './state';

export type Transit = (change: () => void, ms?: number) => Promise<void>;

export function createTransit(deps: {
  state: AppState;
  controls: Controls;
  screens: Screens;
  pointing: Pointing;
  /** 조작을 받아도 되는지 */
  free: () => boolean;
}): Transit {
  const { state, controls, screens, pointing, free } = deps;
  const { hud, showPlace } = screens;
  return async (change: () => void, ms = 420) => {
    state.busy = true;
    controls.enabled = false;
    pointing.clear();
    await hud.fade(true, ms);
    try {
      change();
      showPlace();
      // 새 장소가 한 번 그려진 뒤에 걷는다.
      await new Promise((resolve) => requestAnimationFrame(resolve));
    } finally {
      // 옮기다 잘못돼도 화면이 어두운 채 멈춰 있지 않게 한다.
      await hud.fade(false, ms);
      state.busy = false;
      controls.enabled = free();
    }
  };
}
