// 키보드 단축키(전체 화면, 메뉴, 전시 안내, 쓰기, 층 이동)와, 탭이 가려졌을 때 도슨트를 멈추는 일.
import type { Docent } from '../docent/controller';
import type { Inspect } from '../inspect/inspect';
import type { Controls } from '../player/controls';
import { isFullscreenKey } from '../ui/fullscreen';
import { floorFromKey } from '../ui/hud';
import type { Interaction } from './interaction';
import type { Pointing } from './pointing';
import type { Screens } from './screens';
import type { AppState } from './state';
import type { Travel } from './travel';

export function listenShortcuts(deps: {
  state: AppState;
  controls: Controls;
  inspect: Inspect;
  docent: Docent;
  screens: Screens;
  pointing: Pointing;
  interaction: Interaction;
  travel: Travel;
}): void {
  const { state, controls, inspect, docent, screens, pointing, interaction, travel } = deps;
  const { menu, fullscreen, openMenu } = screens;
  // 전체 화면은 살펴보기나 메뉴가 열려 있어도 바꿀 수 있어서 따로 받는다.
  window.addEventListener('keydown', (event) => {
    if (!state.entered || event.defaultPrevented || !fullscreen.supported || !isFullscreenKey(event)) return;
    event.preventDefault();
    fullscreen.toggle();
  });

  window.addEventListener('keydown', (event) => {
    if (!state.entered || inspect.isOpen || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    // 도슨트 처음 안내가 떠 있는 동안은 단축키를 받지 않는다(Esc 는 안내가 먼저 받아 닫는다).
    if (docent.inviteOpen) return;
    if (!menu.isOpen && docent.key(event.code, event.target)) {
      event.preventDefault();
      return;
    }
    if (event.code === 'Escape') {
      event.preventDefault();
      if (menu.isOpen) menu.close();
      else openMenu('map');
      return;
    }
    if (event.code === 'KeyM') {
      event.preventDefault();
      if (menu.isOpen) menu.close();
      else openMenu('map');
      return;
    }
    if (event.code === 'KeyG' && !(event.target as HTMLElement | null)?.closest?.('input, select, textarea')) {
      event.preventDefault();
      if (menu.isOpen) menu.close();
      else openMenu('guide');
      return;
    }
    if (menu.isOpen || state.busy || !controls.enabled) return;
    const typing = (event.target as HTMLElement | null)?.closest?.('input, select, textarea');
    if (typing) return;
    if (event.code === 'KeyE' || event.code === 'Enter') {
      if (!pointing.action) return;
      // 버튼이나 링크에 초점이 있으면 Enter 는 그것을 누르는 데 쓴다.
      if (event.code === 'Enter' && (event.target as HTMLElement | null)?.closest?.('button, a, summary, [role="button"]')) return;
      event.preventDefault();
      interaction.interact();
      return;
    }
    const index = state.inside ? floorFromKey(event.code, state.inside.plan.floors) : null;
    if (index === null) return;
    event.preventDefault();
    void travel.goToFloor(index);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) docent.touched();
  });
}
